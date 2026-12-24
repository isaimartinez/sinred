// The arithmetic of one reply. Pure functions: they are given times, they never read a clock.

export type Marks = {
  /** When the message was sent, in milliseconds. */
  sentAt: number;
  /** When the first text arrived. null if none did. */
  firstTextAt: number | null;
  /** When the model finished. */
  endedAt: number;
  /** The tokens mlx_lm.server counted. null if it did not send them. */
  completionTokens: number | null;
};

export type ReplyMetrics = {
  firstTextMs: number | null;
  totalMs: number;
  tokens: number | null;
  tokensPerSecond: number | null;
};

/**
 * The first token arrives with the first text, so the time after it produced only
 * the others: that is why the rate uses (tokens - 1). With fewer than two tokens
 * there is no rate to report, and the answer is null instead of a number.
 */
export function replyMetrics(marks: Marks): ReplyMetrics {
  const { sentAt, firstTextAt, endedAt, completionTokens } = marks;
  const generationMs = firstTextAt === null ? 0 : endedAt - firstTextAt;
  const canRate = completionTokens !== null && completionTokens > 1 && generationMs > 0;
  return {
    firstTextMs: firstTextAt === null ? null : firstTextAt - sentAt,
    totalMs: endedAt - sentAt,
    tokens: completionTokens,
    tokensPerSecond: canRate ? (completionTokens - 1) / (generationMs / 1000) : null,
  };
}

const number = (digits: number) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function formatMs(ms: number): string {
  return `${number(0).format(ms)} ms`;
}

export function formatSeconds(ms: number): string {
  return `${number(1).format(ms / 1000)} s`;
}

export function formatRate(tokensPerSecond: number): string {
  return number(1).format(tokensPerSecond);
}

/** Memory in base 1024, like Activity Monitor and the way RAM is sold. */
export function formatBytes(bytes: number): string {
  const gb = bytes / 1024 ** 3;
  return gb >= 1 ? `${number(gb >= 10 ? 0 : 2).format(gb)} GB` : `${number(0).format(bytes / 1024 ** 2)} MB`;
}
