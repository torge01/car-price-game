export const PID_COOKIE = 'pid';
export const PID_MAX_AGE = 60 * 60 * 24 * 365 * 2; // 2 years

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidPid(value: string | undefined | null): value is string {
  return typeof value === 'string' && UUID_V4_RE.test(value);
}
