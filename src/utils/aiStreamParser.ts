export interface AiSseEvent {
  type?: string;
  text?: string;
  error?: string;
}

export interface ParsedSseResult {
  events: AiSseEvent[];
  rest: string;
}

/**
 * Parses Server-Sent Events chunks from /api/ai-assistant cleanly across arbitrary
 * TCP/mobile chunk boundaries, CRLF line endings, and final stream flush.
 */
export function parseAiSseBuffer(rawBuffer: string, flush = false): ParsedSseResult {
  const normalized = rawBuffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const rest = flush ? '' : blocks.pop() ?? '';
  const events: AiSseEvent[] = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    const dataLines = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter(Boolean);

    if (dataLines.length === 0) continue;

    for (const rawJson of dataLines) {
      try {
        const parsed = JSON.parse(rawJson) as AiSseEvent;
        if (parsed && typeof parsed === 'object') {
          events.push(parsed);
        }
      } catch {
        // Ignore incomplete/malformed JSON fragments cleanly
      }
    }
  }

  return { events, rest };
}
