export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface CompactedHistory {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  compactedCount: number;
}

/**
 * Deterministic context-window auto-compaction.
 * Keeps recent turns verbatim and summarizes older turns into a single compact system block
 * when the total character budget exceeds `maxChars`.
 */
export function compactHistory(
  history: HistoryTurn[],
  maxChars = 16_000,
  keepLast = 8
): CompactedHistory {
  const totalChars = history.reduce((sum, m) => sum + m.content.length, 0);
  if (totalChars <= maxChars || history.length <= keepLast) {
    return { messages: history, compactedCount: 0 };
  }

  const cut = Math.max(1, history.length - keepLast);
  const older = history.slice(0, cut);
  const recent = history.slice(cut);

  const summaryLines = older.map((m) => {
    const oneLine = m.content.replace(/\s+/g, ' ').trim();
    const clipped = oneLine.length > 160 ? `${oneLine.slice(0, 160)}…` : oneLine;
    return `- ${m.role}: ${clipped}`;
  });
  const summaryBudget = Math.max(600, Math.floor(maxChars * 0.25));
  let body = summaryLines.join('\n');
  if (body.length > summaryBudget) {
    body = `${body.slice(0, summaryBudget)}\n- …(${older.length} earlier turn(s) compacted)`;
  }

  return {
    compactedCount: older.length,
    messages: [
      {
        role: 'system',
        content: `[Earlier conversation summary — ${older.length} turn(s) auto-compacted to stay within context budget]\n${body}`,
      },
      ...recent,
    ],
  };
}
