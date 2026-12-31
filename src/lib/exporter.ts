import JSZip from 'jszip';
import { ToolVersionMap, TraceEntry } from '../types';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportSingleFile(filePath: string, content: string): void {
  const name = filePath.split('/').pop() || 'file.txt';
  triggerDownload(new Blob([content], { type: 'text/plain;charset=utf-8' }), name);
}

export async function exportWorkspaceZip(
  repoName: string,
  files: Map<string, string>,
  options?: {
    branch?: string;
    modifiedPaths?: string[];
    toolVersions?: ToolVersionMap;
  }
): Promise<number> {
  const zip = new JSZip();
  let count = 0;
  const exportedPaths: string[] = [];

  for (const [filePath, content] of files.entries()) {
    const safePath = filePath.replace(/^\/+/, '').replace(/\.\.\//g, '');
    if (!safePath) continue;
    zip.file(safePath, content);
    exportedPaths.push(safePath);
    count += 1;
  }

  if (count === 0) {
    throw new Error('No text files are loaded to export. Open or create a file first.');
  }

  // Include a clean project manifest preserving repository metadata and structure
  const manifest = {
    generator: 'RepoSutra AI',
    schema: 'reposutra-project-manifest-v1',
    repository: repoName,
    branch: options?.branch ?? 'main',
    exportedAt: new Date().toISOString(),
    fileCount: exportedPaths.length,
    modifiedFiles: options?.modifiedPaths ?? [],
    toolVersions: options?.toolVersions ?? null,
    files: exportedPaths.sort(),
    note: 'Binary media files from GitHub remain in your repository; text/code drafts preserve full folder paths.',
  };
  zip.file('project-manifest.json', JSON.stringify(manifest, null, 2));

  const blob = await zip.generateAsync({ type: 'blob' });
  const slug = repoName.replace(/[^\w.-]+/g, '-');
  triggerDownload(blob, `${slug}-reposutra-export.zip`);
  return count;
}

export function exportChangedFilesJson(
  repoName: string,
  branch: string,
  changedFiles: Array<{ path: string; content: string }>
): void {
  if (changedFiles.length === 0) {
    throw new Error('No modified or newly created files to export yet.');
  }
  const payload = {
    exportedAt: new Date().toISOString(),
    repository: repoName,
    branch,
    schema: 'reposutra-changes-v1',
    note: 'Backup of changed and new draft files only. Use Export ZIP for a full extractable project archive.',
    files: Object.fromEntries(changedFiles.map((f) => [f.path, f.content])),
  };
  const slug = repoName.replace(/[^\w.-]+/g, '-');
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    `${slug}-changes.json`
  );
}

export function exportTracesJson(traces: TraceEntry[]): void {
  const sanitized = traces.map((t) => ({
    runId: t.runId,
    timestamp: t.timestamp,
    agentId: t.agentId,
    agentVersion: t.agentVersion,
    tool: t.tool,
    ok: t.ok,
    errorCode: t.errorCode,
    error: t.error,
    durationMs: t.durationMs,
    summary: t.summary,
    feedback: t.feedback ?? null,
  }));

  const payload = {
    exportedAt: new Date().toISOString(),
    schema: 'reposutra-trace-v1',
    note: 'Sanitized execution trace log (no API keys, tokens, or raw private source bodies included).',
    count: sanitized.length,
    traces: sanitized,
  };

  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    `reposutra-traces-${new Date().toISOString().slice(0, 10)}.json`
  );
}
