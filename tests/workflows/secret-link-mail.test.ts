import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import postgres from 'postgres';
import { jwtVerify } from 'jose';
import { getRun, start } from 'workflow/api';
import { waitForSleep } from '@workflow/vitest';
import { hashToken } from '@/db/repository';
import { BOOTSTRAP_USER_ID } from '@/db/bootstrap';
import { verificationSigningSecret } from '@/lib/auth-secrets';
import { secretLinkMail } from '@/modules/identity/jobs/secret-link-mail';
import { placeholderEmail } from '@/modules/identity';
import type { SecretLink } from '@/modules/identity';
import { useTestDatabase } from '../support/db/database';
import {
  deleteVerificationsOf,
  verificationRowsOf,
  verificationsHold,
} from '../support/db/verification-rows';
import { resetTokenIn } from '../support/password';
import { MAILPIT_URL, ORIGIN } from '../support/constants';
import { requiredDelay } from '../support/waits';

const DOMAIN = '@secret-link-run.test';
const AUTH_BASE = `${ORIGIN}/api/auth`;

let sql: ReturnType<typeof postgres>;

useTestDatabase((client) => {
  sql = client;
});

let failNext = 0;
const attempts: string[] = [];
const attemptedTexts: string[] = [];
const received: { to: string; subject: string; text: string }[] = [];

// The stand-in answers fetch itself, not on a port: the local world finds its queue by this process's port, so a second listener would take its deliveries.
const realFetch = globalThis.fetch;
async function mailpit(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = input instanceof Request ? input.url : String(input);
  if (!url.startsWith(MAILPIT_URL)) return realFetch(input, init);
  const mail = JSON.parse(String(init?.body)) as {
    To: { Email: string }[];
    Subject: string;
    Text: string;
  };
  attempts.push(mail.To[0]!.Email);
  attemptedTexts.push(mail.Text);
  if (failNext > 0) {
    failNext -= 1;
    return new Response('down', { status: 503 });
  }
  received.push({ to: mail.To[0]!.Email, subject: mail.Subject, text: mail.Text });
  return Response.json({ ID: 'stand-in' });
}

beforeAll(() => {
  vi.stubGlobal('fetch', mailpit);
  vi.stubEnv('MAIL_TRANSPORT', 'mailpit');
  vi.stubEnv('MAILPIT_URL', MAILPIT_URL);
  vi.stubEnv('VERCEL_ENV', '');
});

afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

beforeEach(async () => {
  failNext = 0;
  attempts.length = 0;
  attemptedTexts.length = 0;
  received.length = 0;
  await deleteVerificationsOf(sql, DOMAIN);
});

let made = 0;
async function account(verified: boolean): Promise<{ id: string; email: string }> {
  made += 1;
  const email = `holder${made}${DOMAIN}`;
  const [{ id }] = await sql`
    insert into users (name, email, email_verified, created_by, updated_by)
    values (${`Testwort Holder ${made}`}, ${email}, ${verified}, ${BOOTSTRAP_USER_ID}, ${BOOTSTRAP_USER_ID})
    returning id
  `;
  return { id: id as string, email };
}

async function askForChange(userId: string, pending: string): Promise<Date> {
  const [{ at }] = await sql`
    update users set pending_email = ${pending}, verification_sent_at = now() where id = ${userId}
    returning verification_sent_at as at
  `;
  return at as Date;
}

const pendingOf = async (userId: string) =>
  (await sql`select pending_email from users where id = ${userId}`)[0]!.pending_email as
    string | null;

async function wake(run: Awaited<ReturnType<typeof start>>): Promise<void> {
  const sleepId = await waitForSleep(run);
  await getRun(run.runId).wakeUp({ correlationIds: [sleepId] });
}

const linkIn = (text: string, path: string) =>
  text.match(new RegExp(`https?://\\S+${path}[^\\s\\]]+`))?.[0];

describe('the secret-link mail run', () => {
  it('retries a verification mail the transport refused twice, signing a link Better Auth accepts for the address the row holds then', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const holder = await account(false);
    const link: SecretLink = {
      kind: 'verification',
      userId: holder.id,
      authBase: AUTH_BASE,
      next: '/compendium',
    };
    // The address changes before the run sends, so the mail can only go where the row says when the step runs.
    const later = `renamed${made}${DOMAIN}`;
    await sql`update users set email = ${later} where id = ${holder.id}`;
    failNext = 2;

    const run = await start(secretLinkMail, [link]);

    await expect(run.returnValue).resolves.toBe(true);
    // Precondition: the first two attempts really failed, so the mail is a retry's.
    expect(attempts).toHaveLength(3);
    expect(received).toHaveLength(1);
    expect(received[0]!.to).toBe(later);
    const url = linkIn(received[0]!.text, '/verify-email\\?token=');
    if (!url) throw new Error(`no verification link in: ${received[0]!.text}`);
    expect(url.startsWith(`${AUTH_BASE}/verify-email?token=`)).toBe(true);
    const token = new URL(url).searchParams.get('token')!;
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(verificationSigningSecret()),
    );
    expect(payload.email).toBe(later);
    expect(new URL(url).searchParams.get('callbackURL')).toContain(
      encodeURIComponent('/compendium'),
    );
    expect(JSON.stringify(link)).not.toContain(DOMAIN);
    expect(JSON.stringify(link)).not.toContain(token);
    errors.mockRestore();
  });

  it('mails a reset token it makes as the step runs, storing it only as a hash that lives 15 minutes from then', async () => {
    const holder = await account(true);
    const link: SecretLink = { kind: 'reset', userId: holder.id, authBase: AUTH_BASE };
    const started = Date.now();

    const run = await start(secretLinkMail, [link]);

    await expect(run.returnValue).resolves.toBe(true);
    const sent = Date.now();
    expect(received).toHaveLength(1);
    expect(received[0]!.to).toBe(holder.email);
    const token = resetTokenIn(received[0]!.text);
    // Precondition: the mail carries a token, so its absence from the table is meaningful.
    expect(token).toBeTruthy();
    expect(linkIn(received[0]!.text, '/reset-password/')).toBe(
      `${AUTH_BASE}/reset-password/${token}?callbackURL=%2Freset-password`,
    );
    expect(await verificationsHold(sql, token!)).toBe(false);
    const rows = await verificationRowsOf(sql, holder.id);
    expect(
      rows.filter(
        (row) =>
          row.expires_at.getTime() >= started + 15 * 60_000 - 1_000 &&
          row.expires_at.getTime() <= sent + 15 * 60_000 + 1_000,
      ),
    ).not.toEqual([]);
    expect(JSON.stringify(link)).not.toContain(token);
  });

  it('mints the lockout mail reset link as it sends, storing only its hash', async () => {
    const holder = await account(true);

    const run = await start(secretLinkMail, [
      { kind: 'lockout', userId: holder.id, authBase: AUTH_BASE, minutes: 15 },
    ]);

    await expect(run.returnValue).resolves.toBe(true);
    expect(received).toHaveLength(1);
    expect(received[0]!.to).toBe(holder.email);
    const token = received[0]!.text.match(/\/reset-password\/(lock\.[^\s\]?]+)/)?.[1];
    expect(token).toBeTruthy();
    const rows = await sql`select identifier from verifications where value = ${holder.id}`;
    expect(rows).toHaveLength(1);
    expect(String(rows[0]!.identifier)).toBe(`reset-password:lock.${hashToken(token!)}`);
  });

  it('logs and returns false when every attempt fails', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const holder = await account(true);
    failNext = 99;

    const run = await start(secretLinkMail, [
      { kind: 'reset', userId: holder.id, authBase: AUTH_BASE },
    ]);

    await expect(run.returnValue).resolves.toBe(false);
    // Precondition: the step was retried, so false follows the last retry and not the first refusal.
    expect(attempts.length).toBeGreaterThan(1);
    expect(received).toHaveLength(0);
    const tokens = attemptedTexts.map(resetTokenIn);
    // Precondition: each refused attempt carried a token, so its absence from the log is meaningful.
    expect(tokens.length).toBeGreaterThan(1);
    expect(tokens.every(Boolean)).toBe(true);
    const logged = errors.mock.calls.map((call) => String(call[0])).join('\n');
    expect(logged).toContain(`the reset mail to user ${holder.id} was not sent`);
    for (const token of tokens) expect(logged).not.toContain(token);
    errors.mockRestore();
  });

  it('sends nothing when there is nothing left to verify, or no proved address to reset', async () => {
    const verified = await account(true);
    const unverified = await account(false);
    const placeholder = await account(true);
    await sql`update users set email = ${placeholderEmail('google', placeholder.id)} where id = ${placeholder.id}`;

    const runs = await Promise.all([
      start(secretLinkMail, [
        { kind: 'verification', userId: verified.id, authBase: AUTH_BASE, next: null },
      ]),
      start(secretLinkMail, [{ kind: 'reset', userId: unverified.id, authBase: AUTH_BASE }]),
      start(secretLinkMail, [{ kind: 'reset', userId: placeholder.id, authBase: AUTH_BASE }]),
    ]);

    for (const run of runs) await expect(run.returnValue).resolves.toBe(false);
    expect(attempts).toHaveLength(0);
  });

  it("sends a change link to the pending address, signed as the change from the row's own, then clears the address once the link has expired", async () => {
    const holder = await account(true);
    const pending = `moving${made}${DOMAIN}`;
    await askForChange(holder.id, pending);
    const link: SecretLink = {
      kind: 'change',
      userId: holder.id,
      authBase: AUTH_BASE,
      next: '/grimoire',
    };

    const run = await start(secretLinkMail, [link]);

    await waitForSleep(run);
    expect(received).toHaveLength(1);
    expect(received[0]!.to).toBe(pending);
    const url = linkIn(received[0]!.text, '/verify-email\\?token=');
    if (!url) throw new Error(`no change link in: ${received[0]!.text}`);
    const { payload } = await jwtVerify(
      new URL(url).searchParams.get('token')!,
      new TextEncoder().encode(verificationSigningSecret()),
    );
    expect(payload).toMatchObject({
      email: holder.email,
      updateTo: pending,
      requestType: 'change-email-verification',
    });
    expect(new URL(url).searchParams.get('callbackURL')).toContain(encodeURIComponent('/grimoire'));
    // Precondition: the address is still pending while the link lasts.
    expect(await pendingOf(holder.id)).toBe(pending);
    expect(JSON.stringify(link)).not.toContain(DOMAIN);

    await wake(run);

    await expect(run.returnValue).resolves.toBe(true);
    expect(await pendingOf(holder.id)).toBeNull();
    // The row's own address and its verified state are as they were: a lapse undoes the request, nothing else.
    const [row] = await sql`select email, email_verified from users where id = ${holder.id}`;
    expect(row).toEqual({ email: holder.email, email_verified: true });
  });

  it("leaves the pending address of a later change alone when the first change's link expires", async () => {
    const holder = await account(true);
    await askForChange(holder.id, `first${made}${DOMAIN}`);
    const run = await start(secretLinkMail, [
      { kind: 'change', userId: holder.id, authBase: AUTH_BASE, next: null },
    ]);
    await waitForSleep(run);
    const later = `second${made}${DOMAIN}`;
    await requiredDelay(5, 'the later change must carry a later Postgres timestamp than the first');
    await askForChange(holder.id, later);

    await wake(run);

    await expect(run.returnValue).resolves.toBe(true);
    expect(await pendingOf(holder.id)).toBe(later);
  });

  it('sends nothing, and leaves the row alone, when a verified account holds the pending address by the time the step runs', async () => {
    const holder = await account(true);
    const taker = await account(true);
    await askForChange(holder.id, taker.email);

    const run = await start(secretLinkMail, [
      { kind: 'change', userId: holder.id, authBase: AUTH_BASE, next: null },
    ]);

    await expect(run.returnValue).resolves.toBe(false);
    expect(attempts).toHaveLength(0);
    expect(await pendingOf(holder.id)).toBe(taker.email);
  });
});
