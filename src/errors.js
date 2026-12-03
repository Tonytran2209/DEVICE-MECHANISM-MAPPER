export class AppError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}
export function invariant(ok, message) { if (!ok) throw new AppError('INVALID_AI_OUTPUT', message, 502); }
