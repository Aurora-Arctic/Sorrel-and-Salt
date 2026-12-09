import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { format } from 'node:util';
import { http, HttpResponse } from 'msw/http';
import { server } from '../support/msw/server';
import { deliver, MailNotSent } from '@/lib/mail-transport';

// A caller tells a daily quota (try again tomorrow) from a monthly one (stop until a keeper resumes) by the status and error name, without the log.

const MESSAGE = {
  to: 'recipient@example.test',
  subject: 'The privacy policy has changed',
  text: 'Read it here.',
  html: '<p>Read it here.</p>',
};

beforeEach(() => {
  for (const name of [
    'VERCEL_ENV',
    'MAILTRAP_SANDBOX_TOKEN',
    'MAILTRAP_SANDBOX_ID',
    'MAILPIT_URL',
  ]) {
    vi.stubEnv(name, '');
  }
  vi.stubEnv('MAIL_TRANSPORT', 'resend');
  vi.stubEnv('RESEND_API_KEY', 're_test_key');
  vi.stubEnv('MAIL_FROM', 'Sorrel & Salt <noreply@sorrelandsalt.com>');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function resendAnswers(status: number, name: string) {
  server.use(
    http.post('https://api.resend.com/emails', () =>
      HttpResponse.json({ statusCode: status, name, message: 'Refused.' }, { status }),
    ),
  );
}

async function failureOf(promise: Promise<unknown>): Promise<MailNotSent> {
  const error = await promise.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  if (!(error instanceof MailNotSent))
    throw new Error(`expected MailNotSent, got ${String(error)}`);
  return error;
}

describe('deliver, when Resend refuses a message', () => {
  it.each([['daily_quota_exceeded'], ['monthly_quota_exceeded'], ['rate_limit_exceeded']])(
    'throws MailNotSent carrying status 429 and the name %s',
    async (name) => {
      resendAnswers(429, name);

      const error = await failureOf(deliver(MESSAGE));

      expect(error).toMatchObject({ name: 'MailNotSent', status: 429, code: name });
    },
  );

  it('carries any other status, and the name Resend gave it', async () => {
    resendAnswers(422, 'validation_error');

    expect(await failureOf(deliver(MESSAGE))).toMatchObject({
      status: 422,
      code: 'validation_error',
    });
  });

  it('carries a null name when the error body is not Resend’s JSON', async () => {
    server.use(
      http.post(
        'https://api.resend.com/emails',
        () => new HttpResponse('Bad gateway', { status: 502 }),
      ),
    );

    expect(await failureOf(deliver(MESSAGE))).toMatchObject({ status: 502, code: null });
  });

  it('carries a null status and name when the transport could not be reached', async () => {
    server.use(http.post('https://api.resend.com/emails', () => HttpResponse.error()));

    expect(await failureOf(deliver(MESSAGE))).toMatchObject({ status: null, code: null });
  });
});

describe('MailNotSent', () => {
  it('defaults its status and name to null when built with a message alone', () => {
    const error = new MailNotSent('mailpit answered 503');

    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({ message: 'mailpit answered 503', status: null, code: null });
  });

  it('takes the status and name as its second argument', () => {
    expect(
      new MailNotSent('resend answered 429', { status: 429, code: 'monthly_quota_exceeded' }),
    ).toMatchObject({ status: 429, code: 'monthly_quota_exceeded' });
  });
});

describe('deliver, logging in production', () => {
  const LINK = 'https://sorrelandsalt.test/reset-password?token=Tq9linkInTheBody';
  let info: MockInstance;
  let error: MockInstance;

  // Every argument every log call received, formatted the way the log prints it.
  function logged(): string {
    return [...info.mock.calls, ...error.mock.calls].map((args) => format(...args)).join('\n');
  }

  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
    info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('logs the subject but not the address or the body when no transport is set', async () => {
    vi.stubEnv('MAIL_TRANSPORT', '');
    const message = {
      ...MESSAGE,
      text: `Reset it here: ${LINK}`,
      html: `<a href="${LINK}">Reset it</a>`,
    };

    expect(await deliver(message)).toBe(true);

    const log = logged();
    expect(info).toHaveBeenCalled();
    expect(log).toContain(MESSAGE.subject);
    expect(log).not.toContain(LINK);
    expect(log).not.toContain(MESSAGE.to);
  });

  it('does not log the whole of the provider’s error answer', async () => {
    const answer = JSON.stringify({
      statusCode: 422,
      name: 'validation_error',
      message: `${'Refused. '.repeat(100)}${LINK}`,
    });
    server.use(
      http.post(
        'https://api.resend.com/emails',
        () =>
          new HttpResponse(answer, {
            status: 422,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    );

    expect(await failureOf(deliver(MESSAGE))).toMatchObject({
      status: 422,
      code: 'validation_error',
    });

    const log = logged();
    expect(error).toHaveBeenCalled();
    expect(log).toContain(MESSAGE.subject);
    expect(log).not.toContain(LINK);
  });
});
