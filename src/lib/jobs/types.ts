export type Job<Args extends unknown[], Result> = (...args: Args) => Promise<Result>;
