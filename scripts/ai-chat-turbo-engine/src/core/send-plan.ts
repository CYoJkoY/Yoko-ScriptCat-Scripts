export interface PlanFile {
  name: string;
  lineCount: number;
  size: number;
  content: string;
}

export interface SendPlan {
  parts: readonly string[];
  split: boolean;
  refused: boolean;
}

export const MAX_SEND_PARTS = 12;
/**
 * Safety margin reserved on every part. Later parts need it for the numbered
 * header; the first part needs it too, because the editor's block element adds
 * a trailing newline to the text the host counts, so a part sized to the exact
 * cap arrives one character over and trips the limit warning.
 */
const PART_HEADER_BUDGET = 48;

function fileBlock(file: PlanFile): string {
  return `\n\n\x60\x60\x60text\n[[TURBO_VFILE_START:${
    file.name
  }|${file.lineCount}|${file.size}:TURBO_VFILE_END]]\n${file.content}\n\x60\x60\x60`;
}

export function buildFusedPrompt(
  userText: string,
  files: readonly PlanFile[],
): string {
  return (
    (userText ? userText : "请查阅并分析以下文本内容：") +
    files.map((file) => fileBlock(file)).join("\n")
  );
}

function splitAtBoundary(payload: string, budget: number): number {
  const hardCut = Math.min(budget, payload.length);
  const searchFrom = Math.max(0, Math.floor(hardCut / 2));
  const newlineIndex = payload.lastIndexOf("\n", hardCut - 1);
  let cut =
    newlineIndex >= searchFrom ? newlineIndex + 1 : hardCut;
  // A surrogate pair must never be separated across parts.
  while (cut > 0) {
    const previous = payload.charCodeAt(cut - 1);
    if (previous < 0xd800 || previous > 0xdfff) break;
    cut--;
  }
  return Math.max(1, cut);
}

export function planSendParts(
  payload: string,
  limit: number | null,
): SendPlan {
  if (
    limit === null ||
    !Number.isFinite(limit) ||
    limit <= 0 ||
    payload.length <= limit
  ) {
    return { parts: [payload], split: false, refused: false };
  }

  const budget = Math.max(1, limit - PART_HEADER_BUDGET);
  const parts: string[] = [];
  let remaining = payload;
  while (remaining.length > 0) {
    // Every part stays inside the reserved budget: the later ones so the
    // numbered header still fits, the first one so the host's own readback
    // overhead cannot push it past the cap.
    if (remaining.length <= budget) {
      parts.push(remaining);
      break;
    }
    const cut = splitAtBoundary(remaining, budget);
    parts.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut);
  }

  if (parts.length > MAX_SEND_PARTS) {
    return { parts: [], split: false, refused: true };
  }

  if (parts.length === 1) {
    return { parts, split: false, refused: false };
  }

  const total = parts.length;
  const splitParts = parts.map((part, index) => {
    if (index === 0) return part;
    return `【第 ${index + 1}/${total} 段 · 接上文】\n\n${part}`;
  });
  return { parts: splitParts, split: true, refused: false };
}
