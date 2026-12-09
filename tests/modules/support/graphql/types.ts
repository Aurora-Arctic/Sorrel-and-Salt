export type Arg = {
  name: string;
  type: { kind: string; name: string | null; ofType: { name: string } | null };
};

export type TimedOut = { timeOutSupportSender: { id: string } | null };
