import { ProposedEdit } from '../types';

export interface EditApplicationResult {
  content: string;
  appliedCount: number;
  failedEdits: Array<{ edit: ProposedEdit; reason: string }>;
}

/**
 * Deterministic single-match search-and-replace patch engine.
 * Throws when oldText is missing, not found, or matches ambiguously.
 */
export function applyEdit(
  content: string,
  edit: { oldText: string; newText: string }
): string {
  const { oldText, newText } = edit;
  if (!oldText) {
    throw new Error('Empty search text; provide exact existing context.');
  }
  const normalizedContent = content.replace(/\r\n/g, '\n');
  const normalizedOld = oldText.replace(/\r\n/g, '\n');
  const normalizedNew = newText.replace(/\r\n/g, '\n');

  const first = normalizedContent.indexOf(normalizedOld);
  if (first === -1) {
    throw new Error('Text not found; re-read the file or include exact matching lines.');
  }
  if (normalizedContent.indexOf(normalizedOld, first + 1) !== -1) {
    throw new Error('Text matches more than once; add more surrounding context.');
  }
  return (
    normalizedContent.slice(0, first) +
    normalizedNew +
    normalizedContent.slice(first + normalizedOld.length)
  );
}

export function applyEditList(
  content: string,
  edits: ProposedEdit[]
): EditApplicationResult {
  let working = content.replace(/\r\n/g, '\n');
  let appliedCount = 0;
  const failedEdits: Array<{ edit: ProposedEdit; reason: string }> = [];

  for (const edit of edits) {
    try {
      working = applyEdit(working, {
        oldText: edit.oldText,
        newText: edit.newText,
      });
      appliedCount += 1;
    } catch (err) {
      failedEdits.push({
        edit,
        reason: err instanceof Error ? err.message : 'Unable to apply edit.',
      });
    }
  }

  return { content: working, appliedCount, failedEdits };
}

export function computeLineStats(
  original: string,
  proposed: string
): { added: number; removed: number } {
  const a = original.replace(/\r\n/g, '\n').split('\n');
  const b = proposed.replace(/\r\n/g, '\n').split('\n');
  const aCounts = new Map<string, number>();
  const bCounts = new Map<string, number>();
  for (const line of a) aCounts.set(line, (aCounts.get(line) ?? 0) + 1);
  for (const line of b) bCounts.set(line, (bCounts.get(line) ?? 0) + 1);

  let common = 0;
  for (const [line, count] of aCounts.entries()) {
    const matchCount = bCounts.get(line) ?? 0;
    common += Math.min(count, matchCount);
  }
  return {
    added: Math.max(0, b.length - common),
    removed: Math.max(0, a.length - common),
  };
}

export function stripOuterCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```[\w.-]*\r?\n([\s\S]*?)\r?\n```$/);
  return match ? match[1] : trimmed;
}

export interface ParsedBridgeReply {
  mode: 'edits' | 'full-file';
  targetPath: string;
  edits: ProposedEdit[];
  fullContent: string;
  summary: string;
}

/**
 * Parses a pasted reply from an external AI tool (ChatGPT, Claude, Copilot, etc.)
 * into either structured search-and-replace edits or a full file replacement.
 */
export function parseBridgeReply(
  rawReply: string,
  fallbackTargetPath: string
): ParsedBridgeReply {
  const cleaned = stripOuterCodeFence(rawReply);

  // Attempt structured JSON patch parsing first
  if (cleaned.startsWith('{') && cleaned.includes('"edits"')) {
    try {
      const parsed = JSON.parse(cleaned) as {
        targetPath?: string;
        summary?: string;
        edits?: Array<{
          path?: string;
          oldText?: string;
          newText?: string;
          rationale?: string;
        }>;
      };
      if (Array.isArray(parsed.edits) && parsed.edits.length > 0) {
        const validEdits: ProposedEdit[] = parsed.edits
          .filter((e) => typeof e?.oldText === 'string' && typeof e?.newText === 'string')
          .map((e) => ({
            path: typeof e.path === 'string' && e.path.trim() ? e.path.trim() : fallbackTargetPath,
            oldText: e.oldText ?? '',
            newText: e.newText ?? '',
            rationale:
              typeof e.rationale === 'string' && e.rationale.trim()
                ? e.rationale.trim()
                : 'External AI proposed edit',
          }));
        if (validEdits.length > 0) {
          return {
            mode: 'edits',
            targetPath: validEdits[0].path || fallbackTargetPath,
            edits: validEdits,
            fullContent: '',
            summary: parsed.summary || `Parsed ${validEdits.length} search-and-replace edit(s).`,
          };
        }
      }
    } catch {
      // Fall through to full-file extraction
    }
  }

  return {
    mode: 'full-file',
    targetPath: fallbackTargetPath,
    edits: [],
    fullContent: cleaned.replace(/\r\n/g, '\n'),
    summary: `Staged full file content for ${fallbackTargetPath}. Review the diff before accepting.`,
  };
}
