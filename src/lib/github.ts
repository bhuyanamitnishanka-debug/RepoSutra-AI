import { FileKind, RepoFileEntry, RepoMeta } from '../types';

const IMG_RE = /\.(png|jpe?g|webp)$/i;
const VID_RE = /\.(mp4|webm|mov)$/i;
const DOC_RE = /\.(md|txt|rst|license)$/i;
const CODE_RE =
  /\.(py|js|mjs|cjs|jsx|ts|tsx|html?|css|scss|json|ya?ml|toml|java|c|h|cc|cpp|hpp|rs|go|rb|php|sh|sql|v|sv|xml|ini|cfg)$/i;

export function classifyFileKind(filePath: string): FileKind | null {
  if (IMG_RE.test(filePath)) return 'image';
  if (VID_RE.test(filePath)) return 'video';
  if (DOC_RE.test(filePath) || /^readme$/i.test(filePath.split('/').pop() ?? '')) return 'doc';
  if (CODE_RE.test(filePath) || /(^|\/)(dockerfile|makefile|gitignore)$/i.test(filePath)) {
    return 'code';
  }
  return null;
}

export function encodeRepoPath(filePath: string): string {
  return filePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function buildGitHubRawUrl(
  repoName: string,
  branch: string,
  filePath: string
): string {
  return `https://raw.githubusercontent.com/${repoName}/${encodeURIComponent(branch)}/${encodeRepoPath(filePath)}`;
}

export function parseRepoSlug(rawInput: string): string {
  const cleaned = rawInput
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/(\.git)?\/*$/, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) {
    throw new Error('Enter the repository as owner/repo (for example: octocat/Hello-World).');
  }
  const slug = `${parts[0]}/${parts[1]}`;
  if (!/^[\w.-]+\/[\w.-]+$/.test(slug)) {
    throw new Error('Repository name contains invalid characters. Use owner/repo format.');
  }
  return slug;
}

async function fetchJsonStrict<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) {
    if (res.status === 403 && /rate limit/i.test(data.message ?? '')) {
      throw new Error('GitHub public API rate limit reached. Try again in a few minutes.');
    }
    if (res.status === 404) {
      throw new Error('Repository or branch not found (ensure it is public and spelled correctly).');
    }
    throw new Error(`GitHub API error (${res.status}): ${data.message || res.statusText}`);
  }
  return data as T;
}

export async function fetchGitHubRepository(
  rawInput: string,
  branchOverride?: string,
  signal?: AbortSignal
): Promise<{ meta: RepoMeta; entries: RepoFileEntry[] }> {
  const slug = parseRepoSlug(rawInput);

  let branch = (branchOverride ?? '').trim();
  if (!branch) {
    const repoInfo = await fetchJsonStrict<{ default_branch: string }>(
      `https://api.github.com/repos/${slug}`,
      signal
    );
    branch = repoInfo.default_branch;
  }

  const treeData = await fetchJsonStrict<{
    truncated?: boolean;
    tree?: Array<{ path: string; type: string; sha: string; size?: number }>;
  }>(
    `https://api.github.com/repos/${slug}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    signal
  );

  if (!Array.isArray(treeData.tree)) {
    throw new Error(`Branch "${branch}" returned no readable file tree.`);
  }

  const entries: RepoFileEntry[] = [];
  for (const item of treeData.tree) {
    if (item.type !== 'blob') continue;
    const kind = classifyFileKind(item.path);
    if (!kind) continue;
    entries.push({
      path: item.path,
      sha: item.sha,
      size: item.size ?? 0,
      kind,
    });
  }

  entries.sort((a, b) => a.path.localeCompare(b.path));

  return {
    meta: {
      name: slug,
      branch,
      truncated: Boolean(treeData.truncated),
      isSample: false,
      syncedAt: new Date().toISOString(),
    },
    entries,
  };
}

export async function fetchGitHubFileText(
  repoName: string,
  branch: string,
  filePath: string,
  signal?: AbortSignal
): Promise<string> {
  const url = buildGitHubRawUrl(repoName, branch, filePath);
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Could not load ${filePath} (HTTP ${res.status}).`);
  }
  const text = await res.text();
  return text.replace(/\r\n/g, '\n');
}

export function detectMonacoLanguage(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'jsx':
      return 'javascript';
    case 'py':
      return 'python';
    case 'html':
    case 'htm':
      return 'html';
    case 'css':
    case 'scss':
      return 'css';
    case 'json':
      return 'json';
    case 'md':
      return 'markdown';
    case 'yml':
    case 'yaml':
      return 'yaml';
    case 'sh':
      return 'shell';
    case 'sql':
      return 'sql';
    case 'xml':
      return 'xml';
    case 'java':
      return 'java';
    case 'c':
    case 'h':
      return 'c';
    case 'cpp':
    case 'cc':
    case 'hpp':
      return 'cpp';
    case 'rs':
      return 'rust';
    case 'go':
      return 'go';
    default:
      return 'plaintext';
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface PullRequestFileChange {
  path: string;
  originalContent: string;
  newContent: string;
}

export interface PullRequestResult {
  prNumber: number;
  prUrl: string;
  branchName: string;
  committedPaths: string[];
}

function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBase64ToUtf8(b64: string): string {
  const cleaned = b64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

async function githubAuthedJson<T>(
  url: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error('GitHub rejected the token (401). Verify it has not expired.');
    }
    if (res.status === 403) {
      throw new Error(
        `GitHub permission denied (403): ${data.message || 'Ensure Contents and Pull requests read/write access.'}`
      );
    }
    throw new Error(`GitHub API error (${res.status}): ${data.message || res.statusText}`);
  }
  return data as T;
}

/**
 * Safely publishes one or more changed text files to a brand-new feature branch
 * and opens a Pull Request for human review. Never pushes directly to the base branch.
 * Token is used solely in memory for this request and never persisted or logged.
 */
export async function openGitHubPullRequest(params: {
  repoName: string;
  baseBranch: string;
  token: string;
  files: PullRequestFileChange[];
  prTitle: string;
  prBody: string;
  commitMessage: string;
}): Promise<PullRequestResult> {
  const slug = parseRepoSlug(params.repoName);
  const token = params.token.trim();
  const baseBranch = params.baseBranch.trim();

  if (!token) {
    throw new Error('Enter a fine-grained GitHub token scoped to this repository.');
  }
  if (!baseBranch) {
    throw new Error('Target base branch is missing.');
  }
  if (params.files.length === 0) {
    throw new Error('Select at least one changed file to publish.');
  }

  const apiBase = `https://api.github.com/repos/${slug}`;
  const refData = await githubAuthedJson<{ object: { sha: string } }>(
    `${apiBase}/git/ref/heads/${encodeRepoPath(baseBranch)}`,
    token,
    { cache: 'no-store' }
  );
  const baseSha = refData.object.sha;

  // Step 1: Verify every selected file on GitHub still matches our edited baseline
  const prepared: Array<{
    path: string;
    sha?: string;
    encodedContent: string;
  }> = [];

  for (const file of params.files) {
    const cleanPath = file.path.replace(/^\/+/, '');
    if (!cleanPath || cleanPath.includes('..')) {
      throw new Error(`Invalid repository file path: ${file.path}`);
    }

    const checkRes = await fetch(
      `${apiBase}/contents/${encodeRepoPath(cleanPath)}?ref=${encodeURIComponent(baseSha)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        cache: 'no-store',
      }
    );

    if (!checkRes.ok && checkRes.status !== 404) {
      const errBody = (await checkRes.json().catch(() => ({}))) as { message?: string };
      throw new Error(
        `Could not check ${cleanPath} on GitHub (${checkRes.status}): ${errBody.message || checkRes.statusText}`
      );
    }

    let remoteSha: string | undefined;
    let remoteText = '';
    if (checkRes.ok) {
      const remoteData = (await checkRes.json()) as { sha?: string; content?: string };
      remoteSha = remoteData.sha;
      remoteText = remoteData.content ? decodeBase64ToUtf8(remoteData.content) : '';
    }

    const normalizedRemote = remoteText.replace(/\r\n/g, '\n');
    const normalizedOriginal = file.originalContent.replace(/\r\n/g, '\n');
    if (checkRes.ok && normalizedRemote !== normalizedOriginal) {
      throw new Error(
        `Conflict on "${cleanPath}": the file on GitHub differs from the copy you edited. Export your changes and re-sync first.`
      );
    }

    const finalText = remoteText.includes('\r\n')
      ? file.newContent.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n')
      : file.newContent.replace(/\r\n/g, '\n');

    prepared.push({
      path: cleanPath,
      sha: remoteSha,
      encodedContent: encodeUtf8ToBase64(finalText),
    });
  }

  // Step 2: Create a dedicated feature branch
  const branchName = `reposutra-${Date.now()}`;
  await githubAuthedJson(`${apiBase}/git/refs`, token, {
    method: 'POST',
    body: JSON.stringify({
      ref: `refs/heads/${branchName}`,
      sha: baseSha,
    }),
  });

  // Step 3: Commit each verified file to the feature branch
  for (const item of prepared) {
    await githubAuthedJson(`${apiBase}/contents/${encodeRepoPath(item.path)}`, token, {
      method: 'PUT',
      body: JSON.stringify({
        message: params.commitMessage.trim() || `Update ${item.path} via RepoSutra AI`,
        content: item.encodedContent,
        branch: branchName,
        ...(item.sha ? { sha: item.sha } : {}),
      }),
    });
  }

  // Step 4: Open a Pull Request for human review
  const pull = await githubAuthedJson<{ number: number; html_url: string }>(
    `${apiBase}/pulls`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        title: params.prTitle.trim() || `RepoSutra AI update (${prepared.length} file${prepared.length > 1 ? 's' : ''})`,
        body: params.prBody.trim() || 'Proposed changes created in RepoSutra AI for human review.',
        head: branchName,
        base: baseBranch,
      }),
    }
  );

  const prUrl =
    typeof pull.html_url === 'string' && pull.html_url.startsWith('https://github.com/')
      ? pull.html_url
      : `https://github.com/${slug}/pull/${pull.number}`;

  return {
    prNumber: pull.number,
    prUrl,
    branchName,
    committedPaths: prepared.map((p) => p.path),
  };
}

