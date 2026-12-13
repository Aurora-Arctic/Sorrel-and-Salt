/** Awaits `call` and answers the error it throws, or `undefined` when it resolves. */
export async function failureOf(call: Promise<unknown>): Promise<unknown> {
  try {
    await call;
    return undefined;
  } catch (error) {
    return error;
  }
}
