import { useMemo, useState } from 'react';
import {
  Check,
  Circle,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FolderPlus,
  GitPullRequest,
  ShieldAlert,
} from 'lucide-react';
import { RepoMeta, ToolVersionMap } from '../types';
import {
  openGitHubPullRequest,
  PullRequestResult,
} from '../lib/github';
import {
  COPILOT_SAMPLE_ISSUE,
  COPILOT_STARTER_PROMPT,
  GITHUB_KIT_TEMPLATES,
  GitHubKitTemplate,
  V21_SETUP_CHECKLIST,
  V21_TESTING_CHECKLIST,
  V21_VERIFICATION_STATUS,
} from '../lib/githubKit';

interface PublishViewProps {
  meta: RepoMeta;
  fileContents: Map<string, string>;
  originalContents: Map<string, string>;
  toolVersions: ToolVersionMap;
  onExportZip: () => Promise<void>;
  exportingZip: boolean;
  onExportChangedJson: () => void;
  onAddTemplateToWorkspace: (template: GitHubKitTemplate) => void;
  onAddAllTemplatesToWorkspace: (templates: GitHubKitTemplate[]) => void;
  onCopyText: (text: string, label: string) => void;
  onRecordPrTrace: (result: {
    ok: boolean;
    durationMs: number;
    summary: string;
    error?: string;
    details?: string;
  }) => Promise<void>;
}

export function PublishView({
  meta,
  fileContents,
  originalContents,
  onExportZip,
  exportingZip,
  onExportChangedJson,
  onAddTemplateToWorkspace,
  onAddAllTemplatesToWorkspace,
  onCopyText,
  onRecordPrTrace,
}: PublishViewProps) {
  // Strictly held in React component memory only (never persisted or logged)
  const [ghToken, setGhToken] = useState('');
  const [prTitle, setPrTitle] = useState('Update files via RepoSutra AI');
  const [commitMessage, setCommitMessage] = useState('Update via RepoSutra AI');
  const [prBody, setPrBody] = useState(
    'Proposed changes staged and reviewed inside RepoSutra AI. Verify CI checks and previews before merging.'
  );
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());
  const [publishing, setPublishing] = useState(false);
  const [prResult, setPrResult] = useState<PullRequestResult | null>(null);
  const [prError, setPrError] = useState<string | null>(null);
  const [previewTemplateId, setPreviewTemplateId] = useState<string>(
    GITHUB_KIT_TEMPLATES[0].id
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const changedFiles = useMemo(() => {
    const list: Array<{ path: string; originalContent: string; newContent: string; isNew: boolean }> = [];
    for (const [filePath, content] of fileContents.entries()) {
      const orig = originalContents.get(filePath);
      if (orig !== undefined && orig !== content) {
        list.push({
          path: filePath,
          originalContent: orig,
          newContent: content,
          isNew: orig === '',
        });
      }
    }
    return list.sort((a, b) => a.path.localeCompare(b.path));
  }, [fileContents, originalContents]);

  const effectiveSelected = useMemo(() => {
    const valid = new Set(changedFiles.map((f) => f.path));
    const filtered = [...selectedPaths].filter((p) => valid.has(p));
    if (filtered.length > 0) return new Set(filtered);
    return valid;
  }, [changedFiles, selectedPaths]);

  const activeTemplate = useMemo(
    () =>
      GITHUB_KIT_TEMPLATES.find((t) => t.id === previewTemplateId) ??
      GITHUB_KIT_TEMPLATES[0],
    [previewTemplateId]
  );

  const togglePath = (filePath: string) => {
    setSelectedPaths((prev) => {
      const base = prev.size === 0 ? new Set(changedFiles.map((f) => f.path)) : new Set(prev);
      if (base.has(filePath)) base.delete(filePath);
      else base.add(filePath);
      return base;
    });
  };

  const handleOpenPr = async () => {
    setPrError(null);
    setPrResult(null);
    if (meta.isSample) {
      setPrError(
        'Sync a real GitHub repository (owner/repo) above before opening a pull request.'
      );
      return;
    }
    const chosen = changedFiles.filter((f) => effectiveSelected.has(f.path));
    if (chosen.length === 0) {
      setPrError('Select at least one modified or new file to include in the pull request.');
      return;
    }
    if (!ghToken.trim()) {
      setPrError('Enter a fine-grained GitHub token scoped to this repository.');
      return;
    }

    const startMs = performance.now();
    setPublishing(true);
    try {
      const result = await openGitHubPullRequest({
        repoName: meta.name,
        baseBranch: meta.branch,
        token: ghToken,
        files: chosen.map((c) => ({
          path: c.path,
          originalContent: c.originalContent,
          newContent: c.newContent,
        })),
        prTitle,
        prBody,
        commitMessage,
      });
      setPrResult(result);
      await onRecordPrTrace({
        ok: true,
        durationMs: Math.round(performance.now() - startMs),
        summary: `Opened PR #${result.prNumber} on ${meta.name} (${result.committedPaths.length} file(s)).`,
        details: `Branch: ${result.branchName}\nFiles: ${result.committedPaths.join(', ')}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open pull request.';
      setPrError(msg);
      await onRecordPrTrace({
        ok: false,
        durationMs: Math.round(performance.now() - startMs),
        summary: `Failed to open pull request on ${meta.name}.`,
        error: msg,
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleCopyKit = (id: string, text: string, label: string) => {
    onCopyText(text, label);
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-white dark:bg-[#0D1117]">
      <div className="max-w-7xl mx-auto px-6 py-8 space-y-10">
        {/* Top Row: PR Publishing + Project Export */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] gap-8">
          {/* Left: Pull Request Publisher */}
          <section className="space-y-4">
            <div className="space-y-1">
              <h1 className="text-lg font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                Open GitHub Pull Request
              </h1>
              <p className="text-xs text-[#656D76] dark:text-[#8B949E] leading-relaxed">
                Changes always commit to a new feature branch and open a pull request for human review—never pushed directly to <code className="font-mono">{meta.branch}</code>. Remote file conflicts are checked before creating the branch.
              </p>
            </div>

            <div className="p-3 rounded-md border border-[#D97706]/30 bg-[#D97706]/10 text-xs text-[#1F2328] dark:text-[#E6EDF3] flex items-start gap-2.5">
              <ShieldAlert
                className="w-4 h-4 text-[#D97706] dark:text-[#D29922] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1 leading-relaxed">
                <span className="font-semibold">Use a fine-grained token only.</span>{' '}
                Scope it to one repository with short expiry and read/write access to <strong>Contents</strong> and <strong>Pull requests</strong> only. The token stays strictly in browser memory for this session and is cleared on reload.
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="gh-pat-input"
                  className="text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3]"
                >
                  Fine-Grained GitHub Token (In-Memory Only)
                </label>
                {ghToken && (
                  <button
                    type="button"
                    onClick={() => setGhToken('')}
                    className="text-[11px] font-medium text-[#656D76] dark:text-[#8B949E] hover:text-[#1F2328] dark:hover:text-[#E6EDF3] cursor-pointer"
                  >
                    Clear Token
                  </button>
                )}
              </div>
              <input
                id="gh-pat-input"
                type="password"
                autoComplete="off"
                value={ghToken}
                onChange={(e) => setGhToken(e.target.value)}
                placeholder="github_pat_... (never saved to storage)"
                className="w-full px-3 py-2 text-xs font-mono bg-[#F6F8FA] dark:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] placeholder:text-[#656D76] dark:placeholder:text-[#8B949E] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="pr-title-input"
                  className="text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3]"
                >
                  Pull Request Title
                </label>
                <input
                  id="pr-title-input"
                  type="text"
                  value={prTitle}
                  onChange={(e) => setPrTitle(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-[#F6F8FA] dark:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="pr-commit-msg"
                  className="text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3]"
                >
                  Commit Message
                </label>
                <input
                  id="pr-commit-msg"
                  type="text"
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-[#F6F8FA] dark:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pr-body-input"
                className="text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3]"
              >
                Pull Request Notes
              </label>
              <textarea
                id="pr-body-input"
                rows={2}
                value={prBody}
                onChange={(e) => setPrBody(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F6F8FA] dark:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
              />
            </div>

            {/* Changed files checklist */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#1F2328] dark:text-[#E6EDF3]">
                  Changed &amp; New Files ({changedFiles.length})
                </span>
                <span className="font-mono text-[#656D76] dark:text-[#8B949E]">
                  Target: {meta.name} → {meta.branch}
                </span>
              </div>
              <div className="border border-[#D0D7DE] dark:border-[#30363D] rounded-md divide-y divide-[#E5E9EE] dark:divide-[#21262D] bg-[#F6F8FA] dark:bg-[#161B22] max-h-44 overflow-y-auto">
                {changedFiles.length === 0 ? (
                  <p className="p-4 text-xs text-[#656D76] dark:text-[#8B949E] text-center">
                    No edited or new files yet. Modify a file in Code Studio, add a starter kit template below, or accept a Visual Lab output.
                  </p>
                ) : (
                  changedFiles.map((file) => {
                    const checked = effectiveSelected.has(file.path);
                    return (
                      <label
                        key={file.path}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-[#EAEFF4] dark:hover:bg-[#21262D]"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePath(file.path)}
                            className="accent-[#0969DA] dark:accent-[#2F81F7]"
                          />
                          <span className="font-mono truncate text-[#1F2328] dark:text-[#E6EDF3]">
                            {file.path}
                          </span>
                        </span>
                        <span className="text-[11px] font-medium text-[#656D76] dark:text-[#8B949E] shrink-0">
                          {file.isNew ? 'New' : 'Modified'}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleOpenPr}
                disabled={publishing || changedFiles.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0969DA] hover:bg-[#0550AE] dark:bg-[#2F81F7] dark:hover:bg-[#58A6FF] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
              >
                <GitPullRequest className="w-3.5 h-3.5" aria-hidden="true" />
                {publishing ? 'Opening Pull Request...' : 'Open Pull Request'}
              </button>
              <span className="text-[11px] text-[#656D76] dark:text-[#8B949E]">
                Live Preview ≠ GitHub Pages. Merge the PR on GitHub to deploy via Pages.
              </span>
            </div>

            {prError && (
              <p className="text-xs font-medium text-[#DC2626] dark:text-[#F85149]">
                {prError}
              </p>
            )}

            {prResult && (
              <div className="p-3.5 rounded-md border border-[#16A34A]/40 bg-[#16A34A]/10 text-xs space-y-1.5">
                <div className="font-semibold text-[#16A34A] dark:text-[#3FB950]">
                  Pull Request #{prResult.prNumber} opened on branch {prResult.branchName}
                </div>
                <p className="text-[#1F2328] dark:text-[#E6EDF3]">
                  Committed {prResult.committedPaths.length} file(s):{' '}
                  <span className="font-mono">{prResult.committedPaths.join(', ')}</span>
                </p>
                <a
                  href={prResult.prUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#0969DA] dark:text-[#58A6FF] hover:underline"
                >
                  Review &amp; merge on GitHub
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            )}
          </section>

          {/* Right: Export Engine */}
          <section className="space-y-4 lg:border-l lg:border-[#E5E9EE] lg:dark:border-[#21262D] lg:pl-8">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                Project Bundle Export
              </h2>
              <p className="text-xs text-[#656D76] dark:text-[#8B949E] leading-relaxed">
                Download your work without any GitHub token. Every export preserves real directory paths instead of concatenating into plain text.
              </p>
            </div>

            <div className="divide-y divide-[#E5E9EE] dark:divide-[#21262D] border border-[#D0D7DE] dark:border-[#30363D] rounded-md bg-[#F6F8FA] dark:bg-[#161B22]">
              <div className="p-4 space-y-2.5">
                <div>
                  <div className="text-xs font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                    Full Extractable ZIP Archive
                  </div>
                  <p className="text-xs text-[#656D76] dark:text-[#8B949E] mt-0.5 leading-relaxed">
                    Bundles all loaded and edited project files with their original folder layout plus a <code className="font-mono">project-manifest.json</code> summary.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onExportZip}
                  disabled={exportingZip}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0969DA] hover:bg-[#0550AE] dark:bg-[#2F81F7] dark:hover:bg-[#58A6FF] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {exportingZip ? 'Building ZIP...' : 'Download Project ZIP'}
                </button>
              </div>

              <div className="p-4 space-y-2.5">
                <div>
                  <div className="text-xs font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                    Changed Files Backup (JSON)
                  </div>
                  <p className="text-xs text-[#656D76] dark:text-[#8B949E] mt-0.5 leading-relaxed">
                    Lightweight JSON backup containing only modified and newly created draft files ({changedFiles.length} file(s)).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onExportChangedJson}
                  disabled={changedFiles.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3] bg-white dark:bg-[#0D1117] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D] border border-[#D0D7DE] dark:border-[#30363D] rounded-md transition-colors disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Export Changed JSON
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Bottom: GitHub-Native Starter Kit */}
        <section className="pt-8 border-t border-[#E5E9EE] dark:border-[#21262D] space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                GitHub-Native Automation Kit (V2.1)
              </h2>
              <p className="text-xs text-[#656D76] dark:text-[#8B949E] max-w-2xl leading-relaxed">
                Copilot-supervised GitHub Actions workflows, hardened Python agents (magic-byte check, 4 MB cap, repo-root containment, <code className="font-mono">x-goog-api-key</code> header, strict JSON wrapper), and multilingual Issue Templates. Add individual files or bundle the 4 core V2.1 files into a ZIP or Pull Request.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onAddAllTemplatesToWorkspace(
                    GITHUB_KIT_TEMPLATES.filter((t) => t.coreV21)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0969DA] hover:bg-[#0550AE] dark:bg-[#2F81F7] dark:hover:bg-[#58A6FF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                Add All V2.1 Core Files
              </button>
              <button
                type="button"
                onClick={() =>
                  handleCopyKit(
                    'copilot-prompt',
                    COPILOT_STARTER_PROMPT,
                    'Copied GitHub Copilot V2.1 starter prompt.'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3] bg-[#F6F8FA] dark:bg-[#161B22] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D] border border-[#D0D7DE] dark:border-[#30363D] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedId === 'copilot-prompt' ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Copied Prompt
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy Copilot Prompt
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-6 items-start">
            <div className="divide-y divide-[#E5E9EE] dark:divide-[#21262D] border border-[#D0D7DE] dark:border-[#30363D] rounded-md bg-[#F6F8FA] dark:bg-[#161B22]">
              {GITHUB_KIT_TEMPLATES.map((tpl) => {
                const active = tpl.id === activeTemplate.id;
                const alreadyInRepo = fileContents.has(tpl.path);
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setPreviewTemplateId(tpl.id)}
                    className={`w-full p-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0969DA]/10 dark:bg-[#2F81F7]/15'
                        : 'hover:bg-[#EAEFF4] dark:hover:bg-[#21262D]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          active
                            ? 'text-[#0969DA] dark:text-[#58A6FF]'
                            : 'text-[#1F2328] dark:text-[#E6EDF3]'
                        }`}
                      >
                        {tpl.title}
                      </span>
                      {alreadyInRepo ? (
                        <span className="text-[11px] font-medium text-[#16A34A] dark:text-[#3FB950] shrink-0">
                          Added
                        </span>
                      ) : tpl.coreV21 ? (
                        <span className="text-[11px] font-medium text-[#656D76] dark:text-[#8B949E] shrink-0">
                          Core
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] font-mono text-[#656D76] dark:text-[#8B949E] truncate mt-0.5">
                      {tpl.path}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="border border-[#D0D7DE] dark:border-[#30363D] rounded-md overflow-hidden bg-[#F6F8FA] dark:bg-[#161B22]">
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#D0D7DE] dark:border-[#30363D]">
                <div className="min-w-0">
                  <div className="text-xs font-mono font-semibold text-[#1F2328] dark:text-[#E6EDF3] truncate">
                    {activeTemplate.path}
                  </div>
                  <p className="text-[11px] text-[#656D76] dark:text-[#8B949E] mt-0.5">
                    {activeTemplate.description}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyKit(
                        activeTemplate.id,
                        activeTemplate.content,
                        `Copied ${activeTemplate.path}.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3] bg-white dark:bg-[#0D1117] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D] border border-[#D0D7DE] dark:border-[#30363D] rounded transition-colors cursor-pointer"
                  >
                    {copiedId === activeTemplate.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddTemplateToWorkspace(activeTemplate)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0969DA] hover:bg-[#0550AE] dark:bg-[#2F81F7] dark:hover:bg-[#58A6FF] rounded transition-colors cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Add to Workspace
                  </button>
                </div>
              </div>
              <pre className="p-4 text-[11px] font-mono leading-relaxed text-[#1F2328] dark:text-[#E6EDF3] bg-white dark:bg-[#0D1117] overflow-auto max-h-[380px] whitespace-pre">
                {activeTemplate.content}
              </pre>
            </div>
          </div>
        </section>

        {/* Bottom: V2.1 Setup, Testing & Honest Verification Status */}
        <section className="pt-8 border-t border-[#E5E9EE] dark:border-[#21262D] space-y-6">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
              V2.1 Secure Setup &amp; Testing Checklist
            </h2>
            <p className="text-xs text-[#656D76] dark:text-[#8B949E] max-w-3xl leading-relaxed">
              Follow these repository steps before triggering GitHub Actions. No workflow in this kit auto-merges code or automatically assigns GitHub Copilot Coding Agent.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Setup Checklist */}
            <div className="border border-[#D0D7DE] dark:border-[#30363D] rounded-md bg-[#F6F8FA] dark:bg-[#161B22] divide-y divide-[#E5E9EE] dark:divide-[#21262D]">
              <div className="px-4 py-2.5 text-xs font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                GitHub Repository Setup
              </div>
              {V21_SETUP_CHECKLIST.map((item, idx) => (
                <div key={item.id} className="px-4 py-3 space-y-1.5">
                  <div className="text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3]">
                    {idx + 1}. {item.title}
                  </div>
                  <p className="text-[11px] text-[#656D76] dark:text-[#8B949E] leading-relaxed">
                    {item.detail}
                  </p>
                  {item.command && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-white dark:bg-[#0D1117] border border-[#E5E9EE] dark:border-[#21262D]">
                      <code className="text-[11px] font-mono text-[#1F2328] dark:text-[#E6EDF3] overflow-x-auto whitespace-nowrap">
                        {item.command}
                      </code>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyKit(
                            `setup-${item.id}`,
                            item.command!,
                            'Copied command.'
                          )
                        }
                        className="text-[#656D76] dark:text-[#8B949E] hover:text-[#1F2328] dark:hover:text-[#E6EDF3] shrink-0 cursor-pointer"
                        aria-label={`Copy command for ${item.title}`}
                      >
                        {copiedId === `setup-${item.id}` ? (
                          <Check className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#3FB950]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Testing Checklist + Sample Copilot Issue */}
            <div className="space-y-6">
              <div className="border border-[#D0D7DE] dark:border-[#30363D] rounded-md bg-[#F6F8FA] dark:bg-[#161B22] divide-y divide-[#E5E9EE] dark:divide-[#21262D]">
                <div className="px-4 py-2.5 text-xs font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                  Verification Tests to Run
                </div>
                {V21_TESTING_CHECKLIST.map((item) => (
                  <div key={item.id} className="px-4 py-3 space-y-1.5">
                    <div className="text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3]">
                      {item.title}
                    </div>
                    <p className="text-[11px] text-[#656D76] dark:text-[#8B949E] leading-relaxed">
                      {item.detail}
                    </p>
                    {item.command && (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-white dark:bg-[#0D1117] border border-[#E5E9EE] dark:border-[#21262D]">
                        <code className="text-[11px] font-mono text-[#1F2328] dark:text-[#E6EDF3] overflow-x-auto whitespace-nowrap">
                          {item.command}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyKit(
                              `test-${item.id}`,
                              item.command!,
                              'Copied test command.'
                            )
                          }
                          className="text-[#656D76] dark:text-[#8B949E] hover:text-[#1F2328] dark:hover:text-[#E6EDF3] shrink-0 cursor-pointer"
                          aria-label={`Copy test command for ${item.title}`}
                        >
                          {copiedId === `test-${item.id}` ? (
                            <Check className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#3FB950]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="border border-[#D0D7DE] dark:border-[#30363D] rounded-md overflow-hidden bg-[#F6F8FA] dark:bg-[#161B22]">
                <div className="px-4 py-2.5 flex items-center justify-between gap-2 border-b border-[#D0D7DE] dark:border-[#30363D]">
                  <span className="text-xs font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                    Sample Issue Body (reposutra-copilot)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyKit(
                        'sample-issue',
                        COPILOT_SAMPLE_ISSUE,
                        'Copied sample Copilot issue body.'
                      )
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1F2328] dark:text-[#E6EDF3] hover:text-[#0969DA] dark:hover:text-[#58A6FF] cursor-pointer"
                  >
                    {copiedId === 'sample-issue' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#3FB950]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 text-[11px] font-mono leading-relaxed text-[#1F2328] dark:text-[#E6EDF3] bg-white dark:bg-[#0D1117] overflow-x-auto whitespace-pre-wrap">
                  {COPILOT_SAMPLE_ISSUE}
                </pre>
              </div>
            </div>
          </div>

          {/* Honest Verification Status */}
          <div className="border border-[#D0D7DE] dark:border-[#30363D] rounded-md bg-[#F6F8FA] dark:bg-[#161B22] divide-y divide-[#E5E9EE] dark:divide-[#21262D]">
            <div className="px-4 py-2.5 text-xs font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
              Honest Verification Status
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#E5E9EE] dark:divide-[#21262D]">
              <div className="divide-y divide-[#E5E9EE] dark:divide-[#21262D]">
                {V21_VERIFICATION_STATUS.filter((s) => s.verified).map((status) => (
                  <div key={status.label} className="px-4 py-3 flex items-start gap-2.5">
                    <Check
                      className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#3FB950] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <div className="text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3]">
                        {status.label}
                      </div>
                      <p className="text-[11px] text-[#656D76] dark:text-[#8B949E]">
                        {status.note}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="divide-y divide-[#E5E9EE] dark:divide-[#21262D]">
                {V21_VERIFICATION_STATUS.filter((s) => !s.verified).map((status) => (
                  <div key={status.label} className="px-4 py-3 flex items-start gap-2.5">
                    <Circle
                      className="w-3.5 h-3.5 text-[#D97706] dark:text-[#D29922] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <div className="text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3]">
                        {status.label}
                      </div>
                      <p className="text-[11px] text-[#656D76] dark:text-[#8B949E]">
                        {status.note}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
