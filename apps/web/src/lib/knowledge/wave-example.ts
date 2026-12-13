// A self-contained teaching series. Published annotations refer to these fixed indices.
export const waveCaseId = "q-zigzag-flat";
export const casePath = `/knowledge/questions/${waveCaseId}`;
export const prices = [100, 88, 94, 70, 80, 60, 76, 69, 84, 69, 75, 49, 58, 36] as const;
export const exampleCount = { a: 5, b: 8 };
export type WaveCount = typeof exampleCount;
export const lows = [1, 3, 5, 7, 9, 11];
export function highsAfter(a: number) {
  return lows.map((point) => point + 1).filter((b) => b > a && prices[b] > prices[a]);
}
export function readCount(value: unknown): WaveCount | null {
  if (typeof value !== "string" || !/^\d{1,2}-\d{1,2}$/.test(value)) return null;
  const [a, b] = value.split("-").map(Number);
  return value === `${a}-${b}` && lows.includes(a) && highsAfter(a).includes(b) ? { a, b } : null;
}

export function discussionPath({ a, b }: WaveCount) {
  return `/community/question_answers/new?count=${a}-${b}`;
}

// Visible, editable plain text travels through the existing post and draft formats.
// Only the exact line for this teaching series can opt in to its inline diagram.
export function annotation({ a, b }: WaveCount) {
  return `【同图标浪】锯齿还是平台？A${a}（${prices[a]}）→ B${b}（${prices[b]}）→ C13（36）`;
}

export function postCount(body: string) {
  const line = body.split(/\r?\n/, 1)[0];
  const match = /^【同图标浪】锯齿还是平台？A(\d{1,2})（\d+）→ B(\d{1,2})（\d+）/.exec(line);
  const count = match && readCount(match[1] + "-" + match[2]);
  return count && line === annotation(count) ? count : null;
}
