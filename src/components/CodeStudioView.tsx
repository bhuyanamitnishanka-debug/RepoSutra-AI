import { useEffect, useMemo, useRef, useState } from 'react';
import Editor, { DiffEditor } from '@monaco-editor/react';
import {
  Check,
  Download,
  FileCode2,
  FileImage,
  FileText,
  FileVideo,
  Plus,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AgentRole,
  FileKind,
  PatchProposal,
  RepoFileEntry,
} from '../types';
import { detectMonacoLanguage, formatBytes } from '../lib/github';
import { computeLineStats } from '../lib/patchEngine';

interface CodeStudioViewProps {
  theme: 'dark' | 'light';
  entries: RepoFileEntry[];
  openTabs: string[];
  activeFile: string;
  fileContents: Map<string, string>;
  originalContents: Map<string, string>;
  loadingPath: string | null;
  pendingProposal: PatchProposal | null;
  editorMode: 'edit' | 'diff';
  onEditorModeChange: (mode: 'edit' | 'diff') => void;
  onSelectFile: (path: string) => void;
  onCloseTab: (path: string) => void;
  onCreateFile: (path: string) => void;
  onUpdateFileContent: (path: string, content: string) => void;
  onDownloadFile: (path: string) => void;
  onRunQuickAnalyze: () => void;
  onRunQuickSecurity: () => void;
  onRunAgentTask: (agentRole: AgentRole, task: string) => Promise<void>;
  agentRunning: boolean;
  lastAgentSummary: {
    plan: string;
    summary: string;
    agentsUsed: string[];
    warnings: string[];
  } | null;
  onAcceptProposal: () => void;
  onRejectProposal: () => void;
  onOpenVisualAsset: (path: string) => void;
}

const AGENT_OPTIONS: Array<{ id: AgentRole; label: string; desc: string }> = [
  { id: 'orchestrator', label: 'Orchestrator', desc: 'Plans and coordinates specialized roles' },
  { id: 'repository', label: 'Repository Agent', desc: 'Structure, dependencies, architecture' },
  { id: 'developer', label: 'Developer Agent', desc: 'Code edits and refactoring patches' },
  { id: 'debugging', label: 'Debugging Agent', desc: 'Root-cause analysis and bug fixes' },
  { id: 'security', label: 'Security Agent', desc: 'Secret leaks and vulnerability checks' },
  { id: 'testing', label: 'Testing Agent', desc: 'Test coverage and validation strategy' },
  { id: 'review', label: 'Review Agent', desc: 'Diff quality and regression risks' },
];

export function CodeStudioView({
  theme,
  entries,
  openTabs,
  activeFile,
  fileContents,
  originalContents,
  loadingPath,
  pendingProposal,
  editorMode,
  onEditorModeChange,
  onSelectFile,
  onCloseTab,
  onCreateFile,
  onUpdateFileContent,
  onDownloadFile,
  onRunQuickAnalyze,
  onRunQuickSecurity,
  onRunAgentTask,
  agentRunning,
  lastAgentSummary,
  onAcceptProposal,
  onRejectProposal,
  onOpenVisualAsset,
}: CodeStudioViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | FileKind>('all');
  const [newFileInput, setNewFileInput] = useState('');
  const [showNewFile, setShowNewFile] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<AgentRole>('orchestrator');
  const [taskInput, setTaskInput] = useState('');

  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const codeEditorRef = useRef<{ layout: () => void } | null>(null);
  const diffEditorRef = useRef<{ layout: () => void } | null>(null);

  useEffect(() => {
    const container = editorContainerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    let rafId = 0;

    const scheduleLayout = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (editorMode === 'diff') {
          diffEditorRef.current?.layout();
        } else {
          codeEditorRef.current?.layout();
        }
      });
    };

    const observer = new ResizeObserver(scheduleLayout);
    observer.observe(container);
    scheduleLayout();

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [editorMode, activeFile, pendingProposal]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (kindFilter !== 'all' && entry.kind !== kindFilter) return false;
      if (q && !entry.path.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [entries, searchQuery, kindFilter]);

  const activeEntry = entries.find((e) => e.path === activeFile);
  const activeContent = fileContents.get(activeFile) ?? '';
  const isActiveModified =
    originalContents.has(activeFile) &&
    originalContents.get(activeFile) !== activeContent;

  const diffStats = useMemo(() => {
    if (!pendingProposal) return null;
    return computeLineStats(
      pendingProposal.originalContent,
      pendingProposal.proposedContent
    );
  }, [pendingProposal]);

  const handleAddFile = () => {
    const trimmed = newFileInput.trim().replace(/^\/+/, '');
    if (!trimmed) return;
    onCreateFile(trimmed);
    setNewFileInput('');
    setShowNewFile(false);
  };

  const handleAgentSubmit = async () => {
    const trimmed = taskInput.trim();
    if (!trimmed || agentRunning) return;
    await onRunAgentTask(selectedAgent, trimmed);
  };

  const renderFileIcon = (kind: FileKind) => {
    if (kind === 'image') return <FileImage className="w-3.5 h-3.5 shrink-0 text-[#0969DA] dark:text-[#58A6FF]" aria-hidden="true" />;
    if (kind === 'video') return <FileVideo className="w-3.5 h-3.5 shrink-0 text-[#D97706] dark:text-[#D29922]" aria-hidden="true" />;
    if (kind === 'doc') return <FileText className="w-3.5 h-3.5 shrink-0 text-[#656D76] dark:text-[#8B949E]" aria-hidden="true" />;
    return <FileCode2 className="w-3.5 h-3.5 shrink-0 text-[#656D76] dark:text-[#8B949E]" aria-hidden="true" />;
  };

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_340px]">
      {/* Left Rail: Repository Explorer */}
      <aside className="flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-[#D0D7DE] dark:border-[#30363D] bg-[#F6F8FA] dark:bg-[#161B22]">
        <div className="p-3 border-b border-[#E5E9EE] dark:border-[#21262D] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
              Repository Explorer
            </h2>
            <button
              type="button"
              onClick={() => setShowNewFile((prev) => !prev)}
              aria-label="Create new file"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D] rounded-md transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              New
            </button>
          </div>

          {showNewFile && (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newFileInput}
                onChange={(e) => setNewFileInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddFile();
                }}
                placeholder="src/helper.js"
                aria-label="New file path"
                className="flex-1 min-w-0 px-2 py-1 text-xs font-mono bg-white dark:bg-[#0D1117] border border-[#D0D7DE] dark:border-[#30363D] rounded text-[#1F2328] dark:text-[#E6EDF3] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
              />
              <button
                type="button"
                onClick={handleAddFile}
                className="px-2.5 py-1 text-xs font-semibold text-white bg-[#0969DA] dark:bg-[#2F81F7] rounded hover:opacity-90 cursor-pointer"
              >
                Add
              </button>
            </div>
          )}

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[#656D76] dark:text-[#8B949E] absolute left-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter files..."
              aria-label="Search repository files"
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white dark:bg-[#0D1117] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] placeholder:text-[#656D76] dark:placeholder:text-[#8B949E] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-[#EAEFF4] dark:bg-[#0D1117] rounded-md">
            {(['all', 'code', 'image', 'doc'] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setKindFilter(filter)}
                className={`flex-1 py-1 text-xs font-medium rounded transition-colors capitalize whitespace-nowrap cursor-pointer ${
                  kindFilter === filter
                    ? 'bg-white dark:bg-[#161B22] text-[#1F2328] dark:text-[#E6EDF3]'
                    : 'text-[#656D76] dark:text-[#8B949E] hover:text-[#1F2328] dark:hover:text-[#E6EDF3]'
                }`}
              >
                {filter === 'image' ? 'Media' : filter}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5 max-h-[260px] lg:max-h-none">
          {filteredEntries.length === 0 ? (
            <p className="px-2 py-6 text-xs text-center text-[#656D76] dark:text-[#8B949E]">
              No matching files found.
            </p>
          ) : (
            filteredEntries.map((entry) => {
              const isSelected = entry.path === activeFile;
              const isModified =
                originalContents.has(entry.path) &&
                originalContents.get(entry.path) !== fileContents.get(entry.path);
              return (
                <button
                  key={entry.path}
                  type="button"
                  onClick={() => {
                    if (entry.kind === 'image' || entry.kind === 'video') {
                      onOpenVisualAsset(entry.path);
                    } else {
                      onSelectFile(entry.path);
                    }
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0969DA]/10 dark:bg-[#2F81F7]/15 text-[#0969DA] dark:text-[#58A6FF] font-semibold'
                      : 'text-[#1F2328] dark:text-[#E6EDF3] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {renderFileIcon(entry.kind)}
                    <span className="truncate font-mono">{entry.path}</span>
                  </span>
                  {isModified && (
                    <span className="text-[11px] font-sans font-medium text-[#D97706] dark:text-[#D29922] shrink-0">
                      M
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Center Panel: Live Monaco Editor & Diff Viewer */}
      <section className="flex flex-col min-w-0 min-h-[420px] lg:min-h-0 bg-white dark:bg-[#0D1117]">
        {/* Open File Tabs & Mode Switch */}
        <div className="h-10 px-2 flex items-center justify-between gap-2 border-b border-[#D0D7DE] dark:border-[#30363D] bg-[#F6F8FA] dark:bg-[#161B22] shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto min-w-0 h-full py-1">
            {openTabs.map((tabPath) => {
              const active = tabPath === activeFile && editorMode === 'edit';
              const modified =
                originalContents.has(tabPath) &&
                originalContents.get(tabPath) !== fileContents.get(tabPath);
              const label = tabPath.split('/').pop() ?? tabPath;
              return (
                <div
                  key={tabPath}
                  className={`group flex items-center gap-1.5 h-full px-2.5 rounded-t text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
                    active
                      ? 'bg-white dark:bg-[#0D1117] text-[#1F2328] dark:text-[#E6EDF3] border-[#0969DA] dark:border-[#2F81F7]'
                      : 'text-[#656D76] dark:text-[#8B949E] border-transparent hover:text-[#1F2328] dark:hover:text-[#E6EDF3]'
                  }`}
                  onClick={() => {
                    onSelectFile(tabPath);
                    onEditorModeChange('edit');
                  }}
                >
                  <span>{label}</span>
                  {modified && (
                    <span className="text-[#D97706] dark:text-[#D29922]" title="Modified locally">
                      *
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Close ${label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tabPath);
                    }}
                    className="p-0.5 rounded hover:bg-[#D0D7DE]/50 dark:hover:bg-[#30363D] text-[#656D76] dark:text-[#8B949E]"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onEditorModeChange('edit')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                editorMode === 'edit'
                  ? 'bg-white dark:bg-[#0D1117] text-[#1F2328] dark:text-[#E6EDF3] border border-[#D0D7DE] dark:border-[#30363D]'
                  : 'text-[#656D76] dark:text-[#8B949E] hover:text-[#1F2328] dark:hover:text-[#E6EDF3]'
              }`}
            >
              Editor
            </button>
            <button
              type="button"
              onClick={() => onEditorModeChange('diff')}
              disabled={!pendingProposal}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-default ${
                editorMode === 'diff' && pendingProposal
                  ? 'bg-[#0969DA]/10 dark:bg-[#2F81F7]/15 text-[#0969DA] dark:text-[#58A6FF] border border-[#0969DA]/40 dark:border-[#2F81F7]/40'
                  : 'text-[#656D76] dark:text-[#8B949E] hover:text-[#1F2328] dark:hover:text-[#E6EDF3]'
              }`}
            >
              Diff Review{pendingProposal ? ' (1)' : ''}
            </button>
          </div>
        </div>

        {/* Context Action Bar or Pending Diff Approval Strip */}
        {editorMode === 'diff' && pendingProposal ? (
          <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#0969DA]/30 dark:border-[#2F81F7]/30 bg-[#0969DA]/5 dark:bg-[#2F81F7]/10 shrink-0">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#1F2328] dark:text-[#E6EDF3] truncate">
                {pendingProposal.title}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-[#656D76] dark:text-[#8B949E]">
                <span>{pendingProposal.targetPath}</span>
                {diffStats && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#16A34A] dark:text-[#3FB950]">+{diffStats.added}</span>
                    <span className="text-[#DC2626] dark:text-[#F85149]">-{diffStats.removed}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-sans">Human approval required</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRejectProposal}
                className="px-3 py-1.5 text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3] bg-white dark:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D] rounded-md transition-colors cursor-pointer"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={onAcceptProposal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0969DA] hover:bg-[#0550AE] dark:bg-[#2F81F7] dark:hover:bg-[#58A6FF] rounded-md transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                {pendingProposal.isToolUpgrade ? 'Approve Upgrade' : 'Accept & Apply'}
              </button>
            </div>
          </div>
        ) : (
          <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E9EE] dark:border-[#21262D] text-xs shrink-0">
            <div className="flex items-center gap-2 text-[#656D76] dark:text-[#8B949E] font-mono tabular-nums min-w-0">
              <span className="text-[#1F2328] dark:text-[#E6EDF3] truncate">
                {activeFile || 'No file open'}
              </span>
              {activeEntry && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatBytes(activeEntry.size)}</span>
                  <span aria-hidden="true">·</span>
                  <span>SHA {activeEntry.sha.slice(0, 7)}</span>
                </>
              )}
              {isActiveModified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans text-[#D97706] dark:text-[#D29922]">
                    Unsaved draft
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRunQuickAnalyze}
                className="px-2.5 py-1 text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3] hover:bg-[#F6F8FA] dark:hover:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded transition-colors cursor-pointer"
              >
                Analyze Code
              </button>
              <button
                type="button"
                onClick={onRunQuickSecurity}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3] hover:bg-[#F6F8FA] dark:hover:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Security Scan
              </button>
              <button
                type="button"
                onClick={() => activeFile && onDownloadFile(activeFile)}
                disabled={!activeFile}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3] hover:bg-[#F6F8FA] dark:hover:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Save File
              </button>
            </div>
          </div>
        )}

        {/* Monaco Surface */}
        <div
          ref={editorContainerRef}
          className="flex-1 min-h-0 min-w-0 overflow-hidden relative"
        >
          {loadingPath && loadingPath === activeFile ? (
            <div className="h-full flex items-center justify-center text-sm text-[#656D76] dark:text-[#8B949E]">
              Loading {loadingPath}...
            </div>
          ) : editorMode === 'diff' && pendingProposal ? (
            <DiffEditor
              height="100%"
              language={detectMonacoLanguage(pendingProposal.targetPath)}
              original={pendingProposal.originalContent}
              modified={pendingProposal.proposedContent}
              theme={theme === 'dark' ? 'vs-dark' : 'vs'}
              onMount={(editor) => {
                diffEditorRef.current = editor;
                requestAnimationFrame(() => editor.layout());
              }}
              options={{
                readOnly: true,
                renderSideBySide: true,
                minimap: { enabled: false },
                fontSize: 13,
                fontFamily: 'JetBrains Mono, ui-monospace, monospace',
                scrollBeyondLastLine: false,
                automaticLayout: false,
              }}
            />
          ) : !activeFile ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 p-8 text-center">
              <p className="text-sm font-medium text-[#1F2328] dark:text-[#E6EDF3]">
                Select a source file to start editing
              </p>
              <p className="text-xs text-[#656D76] dark:text-[#8B949E] max-w-sm">
                Choose a file from the Repository Explorer, create a new draft file, or sync any public GitHub repository above.
              </p>
            </div>
          ) : (
            <Editor
              height="100%"
              path={activeFile}
              language={detectMonacoLanguage(activeFile)}
              value={activeContent}
              onChange={(val) => onUpdateFileContent(activeFile, val ?? '')}
              theme={theme === 'dark' ? 'vs-dark' : 'vs'}
              onMount={(editor) => {
                codeEditorRef.current = editor;
                requestAnimationFrame(() => editor.layout());
              }}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                lineHeight: 21,
                fontFamily: 'JetBrains Mono, ui-monospace, monospace',
                tabSize: 2,
                scrollBeyondLastLine: false,
                automaticLayout: false,
                wordWrap: 'on',
                padding: { top: 12 },
              }}
            />
          )}
        </div>
      </section>

      {/* Right Panel: AI Engineering Console */}
      <aside className="flex flex-col min-h-0 border-t lg:border-t-0 lg:border-l border-[#D0D7DE] dark:border-[#30363D] bg-[#F6F8FA] dark:bg-[#161B22]">
        <div className="p-4 border-b border-[#E5E9EE] dark:border-[#21262D] space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
              AI Engineering Console
            </h2>
            <p className="text-xs text-[#656D76] dark:text-[#8B949E] mt-0.5">
              Server-side Gemini proposes exact patches; you approve in Diff Review.
            </p>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="agent-role-select"
              className="block text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3]"
            >
              Specialized Agent
            </label>
            <select
              id="agent-role-select"
              value={selectedAgent}
              onChange={(e) => setSelectedAgent(e.target.value as AgentRole)}
              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0D1117] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
            >
              {AGENT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} — {opt.desc}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="engineering-task-input"
              className="block text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3]"
            >
              Engineering Task
            </label>
            <textarea
              id="engineering-task-input"
              rows={4}
              value={taskInput}
              onChange={(e) => setTaskInput(e.target.value)}
              placeholder="Describe the change, bug fix, refactor, or review task for the active file..."
              className="w-full px-2.5 py-2 text-xs bg-white dark:bg-[#0D1117] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] placeholder:text-[#656D76] dark:placeholder:text-[#8B949E] resize-none focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              'Fix null check bug in active file',
              'Audit active file for security risks',
              'Summarize repository architecture',
            ].map((starter) => (
              <button
                key={starter}
                type="button"
                onClick={() => setTaskInput(starter)}
                className="px-2 py-1 text-[11px] font-medium text-[#656D76] dark:text-[#8B949E] hover:text-[#1F2328] dark:hover:text-[#E6EDF3] bg-white dark:bg-[#0D1117] border border-[#D0D7DE] dark:border-[#30363D] rounded transition-colors cursor-pointer"
              >
                {starter}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAgentSubmit}
            disabled={agentRunning || !taskInput.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0969DA] hover:bg-[#0550AE] dark:bg-[#2F81F7] dark:hover:bg-[#58A6FF] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            {agentRunning ? 'Running Agent...' : 'Run Agent'}
          </button>
        </div>

        {/* Agent Response & Proposal Status */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!lastAgentSummary && !pendingProposal && (
            <div className="py-6 text-xs text-[#656D76] dark:text-[#8B949E] space-y-2 leading-relaxed">
              <p className="font-medium text-[#1F2328] dark:text-[#E6EDF3]">
                Proposal workflow
              </p>
              <p>
                1. Assign a task above. The Orchestrator inspects the file tree and open file.
              </p>
              <p>
                2. Search-and-replace edits are staged through the deterministic patch engine.
              </p>
              <p>
                3. Review the side-by-side Monaco diff before accepting any change.
              </p>
              <p>
                4. Every execution is recorded in the Control Plane trace log.
              </p>
            </div>
          )}

          {lastAgentSummary && (
            <div className="space-y-3 pb-4 border-b border-[#E5E9EE] dark:border-[#21262D]">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                <span className="font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                  Last Agent Run
                </span>
                {lastAgentSummary.agentsUsed.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{lastAgentSummary.agentsUsed.join(', ')}</span>
                  </>
                )}
              </div>

              <div>
                <div className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E] mb-1">
                  Summary
                </div>
                <p className="text-xs text-[#1F2328] dark:text-[#E6EDF3] leading-relaxed">
                  {lastAgentSummary.summary}
                </p>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E] mb-1">
                  Engineering Plan
                </div>
                <p className="text-xs text-[#656D76] dark:text-[#8B949E] leading-relaxed whitespace-pre-wrap">
                  {lastAgentSummary.plan}
                </p>
              </div>

              {lastAgentSummary.warnings.length > 0 && (
                <div className="pt-1 space-y-1">
                  <div className="text-[11px] font-semibold text-[#D97706] dark:text-[#D29922]">
                    Notes & Warnings
                  </div>
                  <ul className="space-y-1 text-xs text-[#656D76] dark:text-[#8B949E] list-disc pl-4">
                    {lastAgentSummary.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {pendingProposal && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                Staged Patch Ready
              </div>
              <p className="text-xs font-mono text-[#656D76] dark:text-[#8B949E] break-all">
                {pendingProposal.targetPath}
              </p>
              <p className="text-xs text-[#656D76] dark:text-[#8B949E] leading-relaxed">
                {pendingProposal.summary}
              </p>
              <button
                type="button"
                onClick={() => onEditorModeChange('diff')}
                className="w-full py-1.5 text-xs font-medium text-[#0969DA] dark:text-[#58A6FF] border border-[#0969DA]/40 dark:border-[#2F81F7]/40 hover:bg-[#0969DA]/10 dark:hover:bg-[#2F81F7]/15 rounded-md transition-colors cursor-pointer"
              >
                Open Side-by-Side Diff
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
