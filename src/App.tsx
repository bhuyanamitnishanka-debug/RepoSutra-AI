import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  AgentRole,
  AiTargetPlatform,
  ImprovementProposal,
  PatchProposal,
  RepoFileEntry,
  RepoMeta,
  SubjectDomain,
  ToolVersionMap,
  TraceEntry,
  TraceFeedback,
  WorkspaceView,
} from './types';
import {
  clearAllTraces,
  loadAllTraces,
  loadThemePreference,
  loadToolVersions,
  loadWorkspaceDrafts,
  saveThemePreference,
  saveToolVersions,
  saveTrace,
  saveWorkspaceDrafts,
  updateTraceFeedback,
} from './lib/db';
import {
  classifyFileKind,
  fetchGitHubFileText,
  fetchGitHubRepository,
} from './lib/github';
import { applyEditList, parseBridgeReply } from './lib/patchEngine';
import {
  exportChangedFilesJson,
  exportSingleFile,
  exportTracesJson,
  exportWorkspaceZip,
} from './lib/exporter';
import { GitHubKitTemplate } from './lib/githubKit';
import {
  SAMPLE_ENTRIES,
  SAMPLE_FILES_CONTENT,
  SAMPLE_META,
  SAMPLE_SKETCH_PATH,
} from './lib/sampleWorkspace';
import {
  analyzeSourceSummary,
  checkDependencyCompatibilityV01,
  checkDependencyCompatibilityV02,
  DEP_TOOL_V01_CODE_PREVIEW,
  runTestsV01,
  runTestsV02,
  scanSecurityIssues,
  TOOL_V01_CODE_PREVIEW,
} from './lib/validators';
import { TopHeader } from './components/TopHeader';
import { RepoToolbar } from './components/RepoToolbar';
import { CodeStudioView } from './components/CodeStudioView';
import { VisualLabView } from './components/VisualLabView';
import { PromptBridgeView } from './components/PromptBridgeView';
import { ControlPlaneView } from './components/ControlPlaneView';
import { PublishView } from './components/PublishView';

interface BannerNotice {
  kind: 'info' | 'success' | 'error';
  text: string;
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadThemePreference());
  const [activeView, setActiveView] = useState<WorkspaceView>('code');
  const [notice, setNotice] = useState<BannerNotice | null>(null);

  // Repository & Editor State
  const [repoInput, setRepoInput] = useState(SAMPLE_META.name);
  const [branchInput, setBranchInput] = useState('');
  const [meta, setMeta] = useState<RepoMeta>(SAMPLE_META);
  const [entries, setEntries] = useState<RepoFileEntry[]>(SAMPLE_ENTRIES);
  const [openTabs, setOpenTabs] = useState<string[]>([
    'README.md',
    'src/github-api.js',
    'end_product.html',
  ]);
  const [activeFile, setActiveFile] = useState('src/github-api.js');
  const [fileContents, setFileContents] = useState<Map<string, string>>(
    () => new Map(Object.entries(SAMPLE_FILES_CONTENT))
  );
  const [originalContents, setOriginalContents] = useState<Map<string, string>>(
    () => new Map(Object.entries(SAMPLE_FILES_CONTENT))
  );
  const [syncing, setSyncing] = useState(false);
  const [loadingPath, setLoadingPath] = useState<string | null>(null);
  const [exportingZip, setExportingZip] = useState(false);

  // Diff Review & AI Console State
  const [pendingProposal, setPendingProposal] = useState<PatchProposal | null>(null);
  const [editorMode, setEditorMode] = useState<'edit' | 'diff'>('edit');
  const [agentRunning, setAgentRunning] = useState(false);
  const [lastAgentSummary, setLastAgentSummary] = useState<{
    plan: string;
    summary: string;
    agentsUsed: string[];
    warnings: string[];
  } | null>(null);

  // Visual Lab State
  const [selectedMediaPath, setSelectedMediaPath] = useState(SAMPLE_SKETCH_PATH);
  const [subject, setSubject] = useState<SubjectDomain>('Engineering drawing');
  const [transcription, setTranscription] = useState('');
  const [verified, setVerified] = useState(false);
  const [targetOutputPath, setTargetOutputPath] = useState('end_product.html');
  const [proposedCode, setProposedCode] = useState('');
  const [visualInstructions, setVisualInstructions] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [generatingCode, setGeneratingCode] = useState(false);

  // Control Plane State
  const [traces, setTraces] = useState<TraceEntry[]>([]);
  const [toolVersions, setToolVersions] = useState<ToolVersionMap>(() =>
    loadToolVersions()
  );
  const [runningTool, setRunningTool] = useState<string | null>(null);
  const [improvingTool, setImprovingTool] = useState(false);
  const [latestImprovement, setLatestImprovement] =
    useState<ImprovementProposal | null>(null);

  const syncGenRef = useRef(0);
  const draftSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback(
    (kind: BannerNotice['kind'], text: string) => {
      setNotice({ kind, text });
    },
    []
  );

  // Sync Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveThemePreference(theme);
  }, [theme]);

  // Hydrate traces + sample drafts from IndexedDB on initial load
  useEffect(() => {
    let active = true;
    (async () => {
      const savedTraces = await loadAllTraces();
      if (active) setTraces(savedTraces);

      const savedSampleDrafts = await loadWorkspaceDrafts(
        SAMPLE_META.name,
        SAMPLE_META.branch
      );
      if (active && savedSampleDrafts?.drafts) {
        setFileContents((prev) => {
          const next = new Map(prev);
          for (const [k, v] of Object.entries(savedSampleDrafts.drafts)) {
            next.set(k, v);
          }
          return next;
        });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist modified drafts to IndexedDB (debounced)
  useEffect(() => {
    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    draftSaveTimerRef.current = setTimeout(() => {
      const changed: Record<string, string> = {};
      for (const [p, content] of fileContents.entries()) {
        if (originalContents.get(p) !== content) {
          changed[p] = content;
        }
      }
      saveWorkspaceDrafts({
        repoName: meta.name,
        branch: meta.branch,
        drafts: changed,
        savedAt: new Date().toISOString(),
      });
    }, 500);
    return () => {
      if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    };
  }, [fileContents, originalContents, meta.name, meta.branch]);

  const recordTrace = useCallback(
    async (
      partial: Omit<TraceEntry, 'runId' | 'timestamp'>
    ): Promise<TraceEntry> => {
      const entry: TraceEntry = {
        ...partial,
        runId: `r-${Date.now().toString(36).slice(-5)}-${Math.random().toString(36).slice(2, 4)}`,
        timestamp: new Date().toISOString(),
      };
      setTraces((prev) => [entry, ...prev]);
      await saveTrace(entry);
      return entry;
    },
    []
  );

  const modifiedCount = useMemo(() => {
    let count = 0;
    for (const [path, content] of fileContents.entries()) {
      if (originalContents.has(path) && originalContents.get(path) !== content) {
        count += 1;
      }
    }
    return count;
  }, [fileContents, originalContents]);

  const mediaEntries = useMemo(
    () => entries.filter((e) => e.kind === 'image' || e.kind === 'video'),
    [entries]
  );

  const textEntryPaths = useMemo(
    () => entries.filter((e) => e.kind === 'code' || e.kind === 'doc').map((e) => e.path),
    [entries]
  );

  const loadSampleWorkspace = useCallback(() => {
    syncGenRef.current += 1;
    setMeta({ ...SAMPLE_META, syncedAt: new Date().toISOString() });
    setRepoInput(SAMPLE_META.name);
    setBranchInput('');
    setEntries(SAMPLE_ENTRIES);
    setFileContents(new Map(Object.entries(SAMPLE_FILES_CONTENT)));
    setOriginalContents(new Map(Object.entries(SAMPLE_FILES_CONTENT)));
    setOpenTabs(['README.md', 'src/github-api.js', 'end_product.html']);
    setActiveFile('src/github-api.js');
    setSelectedMediaPath(SAMPLE_SKETCH_PATH);
    setPendingProposal(null);
    setEditorMode('edit');
    setLastAgentSummary(null);
    showNotice('info', 'Loaded the built-in cooling controller sample workspace.');
  }, [showNotice]);

  const ensureFileLoaded = useCallback(
    async (filePath: string): Promise<string> => {
      if (fileContents.has(filePath)) {
        return fileContents.get(filePath) ?? '';
      }
      if (meta.isSample) {
        return '';
      }
      const startGen = syncGenRef.current;
      const startMs = performance.now();
      setLoadingPath(filePath);
      try {
        const text = await fetchGitHubFileText(meta.name, meta.branch, filePath);
        if (syncGenRef.current !== startGen) {
          throw new Error('Repository changed while loading file.');
        }
        setFileContents((prev) => {
          if (prev.has(filePath)) return prev;
          const next = new Map(prev);
          next.set(filePath, text);
          return next;
        });
        setOriginalContents((prev) => {
          if (prev.has(filePath)) return prev;
          const next = new Map(prev);
          next.set(filePath, text);
          return next;
        });
        await recordTrace({
          agentId: 'repository',
          agentVersion: '0.1.0',
          tool: 'read_file',
          ok: true,
          durationMs: Math.round(performance.now() - startMs),
          summary: `Loaded ${filePath} (${text.length} chars) from ${meta.name}.`,
        });
        return text;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load file.';
        await recordTrace({
          agentId: 'repository',
          agentVersion: '0.1.0',
          tool: 'read_file',
          ok: false,
          errorCode: 'FETCH_FAILED',
          error: msg,
          durationMs: Math.round(performance.now() - startMs),
          summary: `Failed to read ${filePath}.`,
        });
        throw err;
      } finally {
        setLoadingPath((cur) => (cur === filePath ? null : cur));
      }
    },
    [fileContents, meta, recordTrace]
  );

  const handleSyncGitHub = useCallback(async () => {
    const startMs = performance.now();
    const currentGen = ++syncGenRef.current;
    setSyncing(true);
    setNotice(null);
    try {
      const { meta: newMeta, entries: newEntries } = await fetchGitHubRepository(
        repoInput,
        branchInput
      );
      if (syncGenRef.current !== currentGen) return;

      const savedDrafts = await loadWorkspaceDrafts(newMeta.name, newMeta.branch);
      const nextDrafts = new Map<string, string>();
      if (savedDrafts?.drafts) {
        for (const [k, v] of Object.entries(savedDrafts.drafts)) {
          nextDrafts.set(k, v);
        }
      }

      setMeta(newMeta);
      setEntries(newEntries);
      setFileContents(nextDrafts);
      setOriginalContents(new Map());
      setPendingProposal(null);
      setEditorMode('edit');
      setLastAgentSummary(null);

      const firstMedia = newEntries.find((e) => e.kind === 'image' || e.kind === 'video');
      setSelectedMediaPath(firstMedia?.path ?? '');
      setTranscription('');
      setVerified(false);

      const firstReadme = newEntries.find((e) => /^readme\.md$/i.test(e.path));
      const firstCode = newEntries.find((e) => e.kind === 'code' || e.kind === 'doc');
      const initialPath = firstReadme?.path ?? firstCode?.path ?? '';

      if (initialPath) {
        setOpenTabs([initialPath]);
        setActiveFile(initialPath);
        try {
          const text = await fetchGitHubFileText(newMeta.name, newMeta.branch, initialPath);
          if (syncGenRef.current === currentGen) {
            setOriginalContents(new Map([[initialPath, text]]));
            setFileContents((prev) => {
              const copy = new Map(prev);
              if (!copy.has(initialPath)) copy.set(initialPath, text);
              return copy;
            });
          }
        } catch {
          // Non-fatal: user can re-click the file
        }
      } else {
        setOpenTabs([]);
        setActiveFile('');
      }

      await recordTrace({
        agentId: 'repository',
        agentVersion: '0.1.0',
        tool: 'list_files',
        ok: true,
        durationMs: Math.round(performance.now() - startMs),
        summary: `Synced ${newEntries.length} files from ${newMeta.name} (${newMeta.branch}).`,
        details: newMeta.truncated
          ? 'Note: GitHub truncated the recursive tree response.'
          : 'Complete recursive tree loaded.',
      });

      showNotice(
        'success',
        `Synced ${newEntries.length} file(s) from ${newMeta.name} (${newMeta.branch}).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub sync failed.';
      await recordTrace({
        agentId: 'repository',
        agentVersion: '0.1.0',
        tool: 'list_files',
        ok: false,
        errorCode: 'GITHUB_SYNC_ERROR',
        error: msg,
        durationMs: Math.round(performance.now() - startMs),
        summary: `Failed to sync ${repoInput}.`,
      });
      showNotice('error', msg);
    } finally {
      if (syncGenRef.current === currentGen) setSyncing(false);
    }
  }, [repoInput, branchInput, recordTrace, showNotice]);

  const handleSelectFile = useCallback(
    async (filePath: string) => {
      setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
      setActiveFile(filePath);
      setEditorMode('edit');
      try {
        await ensureFileLoaded(filePath);
      } catch (err) {
        showNotice('error', err instanceof Error ? err.message : 'Could not open file.');
      }
    },
    [ensureFileLoaded, showNotice]
  );

  const handleCloseTab = useCallback(
    (tabPath: string) => {
      setOpenTabs((prev) => {
        const next = prev.filter((p) => p !== tabPath);
        if (activeFile === tabPath) {
          setActiveFile(next[next.length - 1] ?? '');
        }
        return next;
      });
    },
    [activeFile]
  );

  const handleCreateFile = useCallback(
    (newPath: string) => {
      const kind = classifyFileKind(newPath) ?? 'code';
      setEntries((prev) => {
        if (prev.some((e) => e.path === newPath)) return prev;
        return [
          ...prev,
          { path: newPath, sha: 'draft-local', size: 0, kind },
        ].sort((a, b) => a.path.localeCompare(b.path));
      });
      setFileContents((prev) => {
        const next = new Map(prev);
        if (!next.has(newPath)) next.set(newPath, '');
        return next;
      });
      setOriginalContents((prev) => {
        const next = new Map(prev);
        if (!next.has(newPath)) next.set(newPath, '');
        return next;
      });
      setOpenTabs((prev) => (prev.includes(newPath) ? prev : [...prev, newPath]));
      setActiveFile(newPath);
      setEditorMode('edit');
      showNotice('info', `Created draft file ${newPath}.`);
    },
    [showNotice]
  );

  const handleUpdateFileContent = useCallback((filePath: string, content: string) => {
    setFileContents((prev) => {
      const next = new Map(prev);
      next.set(filePath, content);
      return next;
    });
  }, []);

  const handleDownloadFile = useCallback(
    (filePath: string) => {
      const content = fileContents.get(filePath);
      if (content === undefined) {
        showNotice('error', 'Open the file first before saving.');
        return;
      }
      exportSingleFile(filePath, content);
      showNotice('success', `Downloaded ${filePath.split('/').pop()}.`);
    },
    [fileContents, showNotice]
  );

  const handleExportZip = useCallback(async () => {
    setExportingZip(true);
    try {
      const modifiedPaths = [...fileContents.entries()]
        .filter(([p, content]) => originalContents.has(p) && originalContents.get(p) !== content)
        .map(([p]) => p);
      const count = await exportWorkspaceZip(meta.name, fileContents, {
        branch: meta.branch,
        modifiedPaths,
        toolVersions,
      });
      showNotice('success', `Exported ${count} file(s) plus project-manifest.json as a ZIP archive.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'ZIP export failed.');
    } finally {
      setExportingZip(false);
    }
  }, [meta.name, meta.branch, fileContents, originalContents, toolVersions, showNotice]);

  const handleExportChangedJson = useCallback(() => {
    try {
      const changed = [...fileContents.entries()]
        .filter(([p, content]) => originalContents.has(p) && originalContents.get(p) !== content)
        .map(([path, content]) => ({ path, content }));
      exportChangedFilesJson(meta.name, meta.branch, changed);
      showNotice('success', `Exported ${changed.length} changed file(s) as JSON backup.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Export failed.');
    }
  }, [meta.name, meta.branch, fileContents, originalContents, showNotice]);

  const handleAddTemplateToWorkspace = useCallback(
    (template: GitHubKitTemplate) => {
      const kind = classifyFileKind(template.path) ?? 'code';
      setEntries((prev) => {
        if (prev.some((e) => e.path === template.path)) return prev;
        return [
          ...prev,
          {
            path: template.path,
            sha: 'draft-local',
            size: template.content.length,
            kind,
          },
        ].sort((a, b) => a.path.localeCompare(b.path));
      });
      setOriginalContents((prev) => {
        if (prev.has(template.path)) return prev;
        const next = new Map(prev);
        next.set(template.path, '');
        return next;
      });
      setFileContents((prev) => {
        const next = new Map(prev);
        next.set(template.path, template.content);
        return next;
      });
      setOpenTabs((prev) => (prev.includes(template.path) ? prev : [...prev, template.path]));
      setActiveFile(template.path);
      showNotice(
        'success',
        `Added ${template.path} to your workspace. It is now included in ZIP exports and Pull Requests.`
      );
    },
    [showNotice]
  );

  const handleAddAllTemplatesToWorkspace = useCallback(
    (templates: GitHubKitTemplate[]) => {
      if (templates.length === 0) return;
      setEntries((prev) => {
        const existing = new Set(prev.map((e) => e.path));
        const additions = templates
          .filter((tpl) => !existing.has(tpl.path))
          .map((tpl) => ({
            path: tpl.path,
            sha: 'draft-local',
            size: tpl.content.length,
            kind: classifyFileKind(tpl.path) ?? ('code' as const),
          }));
        if (additions.length === 0) return prev;
        return [...prev, ...additions].sort((a, b) => a.path.localeCompare(b.path));
      });
      setOriginalContents((prev) => {
        const next = new Map(prev);
        for (const tpl of templates) {
          if (!next.has(tpl.path)) next.set(tpl.path, '');
        }
        return next;
      });
      setFileContents((prev) => {
        const next = new Map(prev);
        for (const tpl of templates) {
          next.set(tpl.path, tpl.content);
        }
        return next;
      });
      setOpenTabs((prev) => {
        const next = [...prev];
        for (const tpl of templates) {
          if (!next.includes(tpl.path)) next.push(tpl.path);
        }
        return next;
      });
      setActiveFile(templates[0].path);
      showNotice(
        'success',
        `Added ${templates.length} V2.1 starter file(s) to your workspace for ZIP export or Pull Request.`
      );
    },
    [showNotice]
  );

  const handleRunQuickAnalyze = useCallback(async () => {
    const startMs = performance.now();
    const res = analyzeSourceSummary(fileContents, activeFile);
    await recordTrace({
      agentId: 'repository',
      agentVersion: '0.1.0',
      tool: 'analyze_source_code',
      ok: res.ok,
      durationMs: Math.round(performance.now() - startMs),
      summary: res.summary,
      details: res.details,
    });
    showNotice('info', res.summary);
  }, [fileContents, activeFile, recordTrace, showNotice]);

  const handleRunQuickSecurity = useCallback(async () => {
    const startMs = performance.now();
    const res = scanSecurityIssues(fileContents);
    await recordTrace({
      agentId: 'security',
      agentVersion: '0.1.0',
      tool: 'check_security_status',
      ok: res.ok,
      errorCode: res.errorCode,
      error: res.error,
      durationMs: Math.round(performance.now() - startMs),
      summary: res.summary,
      details: res.details,
    });
    showNotice(res.ok ? 'success' : 'error', res.summary);
  }, [fileContents, recordTrace, showNotice]);

  const handleRunAgentTask = useCallback(
    async (agentRole: AgentRole, task: string) => {
      const startMs = performance.now();
      setAgentRunning(true);
      setNotice(null);

      try {
        let activeContent = '';
        if (activeFile) {
          activeContent = await ensureFileLoaded(activeFile);
        }

        const extraFiles: Array<{ path: string; content: string }> = [];
        for (const [p, c] of fileContents.entries()) {
          if (p === activeFile) continue;
          if (extraFiles.length >= 2) break;
          if (p === 'package.json' || p === 'README.md') {
            extraFiles.push({ path: p, content: c });
          }
        }

        const response = await fetch('/api/ai/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agentId: agentRole,
            task,
            repoName: meta.name,
            branch: meta.branch,
            fileTree: entries.map((e) => e.path),
            activeFile,
            activeContent,
            additionalFiles: extraFiles,
          }),
        });

        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
          plan?: string;
          summary?: string;
          agentsUsed?: string[];
          warnings?: string[];
          edits?: Array<{
            path: string;
            oldText: string;
            newText: string;
            rationale: string;
          }>;
        };

        if (!response.ok) {
          throw new Error(data.error || `Server error (${response.status})`);
        }

        setLastAgentSummary({
          plan: data.plan ?? '',
          summary: data.summary ?? '',
          agentsUsed: data.agentsUsed ?? [agentRole],
          warnings: data.warnings ?? [],
        });

        const proposedEdits = Array.isArray(data.edits) ? data.edits : [];
        let traceSummary = data.summary || 'Agent analysis completed.';

        if (proposedEdits.length > 0) {
          const targetPath = proposedEdits[0].path || activeFile;
          const targetEdits = proposedEdits.filter((e) => e.path === targetPath);
          const baseContent =
            fileContents.get(targetPath) ??
            (await ensureFileLoaded(targetPath).catch(() => ''));
          const baseEntry = entries.find((e) => e.path === targetPath);
          const result = applyEditList(baseContent, targetEdits);

          if (result.appliedCount === 0) {
            traceSummary = `Patch engine rejected ${result.failedEdits.length} non-matching edit(s) on ${targetPath}.`;
            showNotice(
              'error',
              `AI returned edits that did not uniquely match ${targetPath}. Inspect the trace log or retry.`
            );
          } else {
            const proposal: PatchProposal = {
              id: `p-${Date.now()}`,
              targetPath,
              baseSha: baseEntry?.sha ?? 'draft-local',
              originalContent: baseContent,
              proposedContent: result.content,
              edits: targetEdits,
              source: 'gemini',
              title: `${agentRole} proposed ${result.appliedCount} edit(s)`,
              summary: data.summary ?? 'Review proposed changes carefully.',
              plan: data.plan,
              agentsUsed: data.agentsUsed,
              warnings:
                result.failedEdits.length > 0
                  ? [
                      ...(data.warnings ?? []),
                      `${result.failedEdits.length} hunk(s) skipped due to unmatched context.`,
                    ]
                  : data.warnings,
              status: 'pending',
              createdAt: new Date().toISOString(),
            };
            setPendingProposal(proposal);
            setEditorMode('diff');
            traceSummary = `Staged ${result.appliedCount} search-and-replace edit(s) for ${targetPath}.`;
            showNotice(
              'info',
              `Staged ${result.appliedCount} edit(s) for ${targetPath}. Review side-by-side diff before accepting.`
            );
          }
        } else {
          showNotice('success', traceSummary);
        }

        await recordTrace({
          agentId: agentRole,
          agentVersion: '0.1.0',
          tool: proposedEdits.length > 0 ? 'propose_edit' : 'analyze_source_code',
          ok: true,
          durationMs: Math.round(performance.now() - startMs),
          summary: traceSummary,
          details: data.plan,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Agent request failed.';
        await recordTrace({
          agentId: agentRole,
          agentVersion: '0.1.0',
          tool: 'propose_edit',
          ok: false,
          errorCode: 'AGENT_ERROR',
          error: msg,
          durationMs: Math.round(performance.now() - startMs),
          summary: `Agent task failed: ${task.slice(0, 60)}`,
        });
        showNotice('error', msg);
      } finally {
        setAgentRunning(false);
      }
    },
    [activeFile, ensureFileLoaded, entries, fileContents, meta, recordTrace, showNotice]
  );

  const handleAcceptProposal = useCallback(async () => {
    if (!pendingProposal) return;

    // Special path for Continuous Improvement tool upgrade
    if (pendingProposal.isToolUpgrade && pendingProposal.upgradeToolName) {
      const toolName = pendingProposal.upgradeToolName;
      const nextVersions: ToolVersionMap = {
        ...toolVersions,
        [toolName]: '0.2.0',
      };
      setToolVersions(nextVersions);
      saveToolVersions(nextVersions);
      setPendingProposal(null);
      setEditorMode('edit');
      await recordTrace({
        agentId: 'improvement_agent',
        agentVersion: '0.2.0',
        tool: 'approve_tool_upgrade',
        ok: true,
        durationMs: 1,
        summary: `Approved upgrade for ${toolName} to v0.2.0.`,
        details: 'Re-run the tool in Control Plane to verify the upgraded behavior.',
      });
      setActiveView('control');
      showNotice(
        'success',
        `Upgraded ${toolName} to v0.2.0. Re-run it in Control Plane to verify.`
      );
      return;
    }

    // Standard file patch SHA and content conflict check
    const currentContent = fileContents.get(pendingProposal.targetPath) ?? '';
    const currentEntry = entries.find((e) => e.path === pendingProposal.targetPath);
    if (
      currentContent !== pendingProposal.originalContent ||
      (currentEntry && currentEntry.sha !== pendingProposal.baseSha)
    ) {
      showNotice(
        'error',
        `Conflict detected: ${pendingProposal.targetPath} changed since this diff was generated. Re-run the task.`
      );
      setPendingProposal(null);
      setEditorMode('edit');
      return;
    }

    const targetPath = pendingProposal.targetPath;
    setEntries((prev) => {
      if (prev.some((e) => e.path === targetPath)) return prev;
      return [
        ...prev,
        {
          path: targetPath,
          sha: 'draft-local',
          size: pendingProposal.proposedContent.length,
          kind: classifyFileKind(targetPath) ?? 'code',
        },
      ].sort((a, b) => a.path.localeCompare(b.path));
    });
    setOriginalContents((prev) => {
      if (prev.has(targetPath)) return prev;
      const next = new Map(prev);
      next.set(targetPath, '');
      return next;
    });
    setFileContents((prev) => {
      const next = new Map(prev);
      next.set(targetPath, pendingProposal.proposedContent);
      return next;
    });
    setOpenTabs((prev) => (prev.includes(targetPath) ? prev : [...prev, targetPath]));
    setActiveFile(targetPath);
    setPendingProposal(null);
    setEditorMode('edit');

    await recordTrace({
      agentId: 'human_review',
      agentVersion: '0.1.0',
      tool: 'accept_patch',
      ok: true,
      durationMs: 1,
      summary: `Approved and applied changes to ${targetPath}.`,
    });
    showNotice(
      'success',
      `Applied approved changes to ${targetPath}. Use Export ZIP to download.`
    );
  }, [pendingProposal, toolVersions, fileContents, entries, recordTrace, showNotice]);

  const handleRejectProposal = useCallback(async () => {
    if (!pendingProposal) return;
    const label = pendingProposal.targetPath;
    setPendingProposal(null);
    setEditorMode('edit');
    await recordTrace({
      agentId: 'human_review',
      agentVersion: '0.1.0',
      tool: 'reject_patch',
      ok: true,
      durationMs: 1,
      summary: `Rejected proposed changes for ${label}.`,
    });
    showNotice('info', `Rejected proposed patch for ${label}.`);
  }, [pendingProposal, recordTrace, showNotice]);

  // Visual Lab Handlers
  const handleTranscribe = useCallback(
    async ({
      mediaUrl,
      dataUrl,
      fileName,
    }: {
      mediaUrl?: string;
      dataUrl?: string;
      fileName: string;
    }) => {
      const startMs = performance.now();
      setTranscribing(true);
      setVerified(false);
      setNotice(null);
      try {
        const res = await fetch('/api/ai/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mediaUrl, dataUrl, subject, fileName }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          transcription?: string;
          error?: string;
        };
        if (!res.ok || !data.transcription) {
          throw new Error(data.error || `Transcription failed (${res.status}).`);
        }
        setTranscription(data.transcription);
        await recordTrace({
          agentId: 'vision_agent',
          agentVersion: '0.1.0',
          tool: 'transcribe_media',
          ok: true,
          durationMs: Math.round(performance.now() - startMs),
          summary: `Transcribed ${fileName} (${subject}).`,
        });
        showNotice(
          'success',
          'Transcription ready. Verify every label and number, then tick the checkbox.'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Transcription error.';
        await recordTrace({
          agentId: 'vision_agent',
          agentVersion: '0.1.0',
          tool: 'transcribe_media',
          ok: false,
          errorCode: 'TRANSCRIBE_ERROR',
          error: msg,
          durationMs: Math.round(performance.now() - startMs),
          summary: `Failed to transcribe ${fileName}.`,
        });
        showNotice('error', msg);
      } finally {
        setTranscribing(false);
      }
    },
    [subject, recordTrace, showNotice]
  );

  const handleGenerateVisualCode = useCallback(async () => {
    if (!verified || !transcription.trim()) return;
    const startMs = performance.now();
    setGeneratingCode(true);
    setNotice(null);
    const cleanTarget = targetOutputPath.trim() || 'end_product.html';

    try {
      const existingContent = fileContents.get(cleanTarget) ?? '';
      const res = await fetch('/api/ai/generate-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject,
          targetPath: cleanTarget,
          transcription,
          existingContent,
          instructions: visualInstructions,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.code) {
        throw new Error(data.error || `Code generation failed (${res.status}).`);
      }
      setProposedCode(data.code);
      await recordTrace({
        agentId: 'developer',
        agentVersion: '0.1.0',
        tool: 'generate_visual_code',
        ok: true,
        durationMs: Math.round(performance.now() - startMs),
        summary: `Generated ${cleanTarget} from verified ${subject} transcription.`,
      });
      showNotice(
        'success',
        `Generated ${cleanTarget}. Click Run Preview or Review Diff in Studio.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Code generation failed.';
      await recordTrace({
        agentId: 'developer',
        agentVersion: '0.1.0',
        tool: 'generate_visual_code',
        ok: false,
        errorCode: 'CODEGEN_ERROR',
        error: msg,
        durationMs: Math.round(performance.now() - startMs),
        summary: `Failed generating ${cleanTarget}.`,
      });
      showNotice('error', msg);
    } finally {
      setGeneratingCode(false);
    }
  }, [
    verified,
    transcription,
    targetOutputPath,
    fileContents,
    subject,
    visualInstructions,
    recordTrace,
    showNotice,
  ]);

  const handleStageVisualDiff = useCallback(
    (targetPath: string, code: string) => {
      const baseContent = fileContents.get(targetPath) ?? '';
      const entry = entries.find((e) => e.path === targetPath);
      setPendingProposal({
        id: `pv-${Date.now()}`,
        targetPath,
        baseSha: entry?.sha ?? 'draft-local',
        originalContent: baseContent,
        proposedContent: code.replace(/\r\n/g, '\n'),
        edits: [],
        source: 'visual-lab',
        title: `Visual Lab output for ${targetPath}`,
        summary: `Generated from verified ${subject} transcription.`,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      setEditorMode('diff');
      setActiveView('code');
    },
    [fileContents, entries, subject]
  );

  // Prompt Bridge Handlers
  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showNotice('success', label);
      } catch {
        showNotice('error', 'Clipboard access was blocked by the browser.');
      }
    },
    [showNotice]
  );

  const handleStageBridgeReply = useCallback(
    (
      targetPath: string,
      rawReply: string,
      sourceLabel: AiTargetPlatform
    ): { ok: boolean; message: string } => {
      const parsed = parseBridgeReply(rawReply, targetPath);
      const baseContent = fileContents.get(parsed.targetPath) ?? '';
      const entry = entries.find((e) => e.path === parsed.targetPath);

      if (parsed.mode === 'edits') {
        const result = applyEditList(baseContent, parsed.edits);
        if (result.appliedCount === 0) {
          const reason = result.failedEdits[0]?.reason || 'No edits matched.';
          return { ok: false, message: `Patch rejected: ${reason}` };
        }
        setPendingProposal({
          id: `pb-${Date.now()}`,
          targetPath: parsed.targetPath,
          baseSha: entry?.sha ?? 'draft-local',
          originalContent: baseContent,
          proposedContent: result.content,
          edits: parsed.edits,
          source: 'prompt-bridge',
          title: `${sourceLabel} patch (${result.appliedCount} edit(s))`,
          summary: parsed.summary,
          status: 'pending',
          createdAt: new Date().toISOString(),
        });
        setEditorMode('diff');
        setActiveView('code');
        showNotice('info', `Staged ${result.appliedCount} edit(s) from ${sourceLabel}.`);
        return { ok: true, message: `Staged ${result.appliedCount} edit(s) in Diff Review.` };
      }

      setPendingProposal({
        id: `pb-${Date.now()}`,
        targetPath: parsed.targetPath,
        baseSha: entry?.sha ?? 'draft-local',
        originalContent: baseContent,
        proposedContent: parsed.fullContent,
        edits: [],
        source: 'prompt-bridge',
        title: `${sourceLabel} output for ${parsed.targetPath}`,
        summary: parsed.summary,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      setEditorMode('diff');
      setActiveView('code');
      showNotice('info', `Staged full-file reply from ${sourceLabel}.`);
      return { ok: true, message: 'Staged in Side-by-Side Diff Review.' };
    },
    [fileContents, entries, showNotice]
  );

  // Control Plane Handlers
  const handleRunControlTool = useCallback(
    async (tool: 'run_tests' | 'check_dependency_compatibility') => {
      const startMs = performance.now();
      const version = toolVersions[tool];
      setRunningTool(tool);
      try {
        const res =
          tool === 'run_tests'
            ? version === '0.1.0'
              ? await runTestsV01()
              : await runTestsV02(fileContents)
            : version === '0.1.0'
              ? await checkDependencyCompatibilityV01()
              : await checkDependencyCompatibilityV02(fileContents);

        await recordTrace({
          agentId: tool === 'run_tests' ? 'testing' : 'repository',
          agentVersion: version,
          tool,
          ok: res.ok,
          errorCode: res.errorCode,
          error: res.error,
          durationMs: Math.round(performance.now() - startMs),
          summary: res.summary,
          details: res.details,
        });
        showNotice(res.ok ? 'success' : 'error', res.summary);
      } finally {
        setRunningTool(null);
      }
    },
    [toolVersions, fileContents, recordTrace, showNotice]
  );

  const handleSubmitFeedback = useCallback(
    async (runId: string, feedback: TraceFeedback) => {
      const updated = await updateTraceFeedback(runId, feedback);
      if (updated) {
        setTraces((prev) => prev.map((t) => (t.runId === runId ? updated : t)));
        showNotice('success', `Saved ${feedback.rating === 'up' ? 'positive' : 'negative'} feedback on ${runId}.`);
      }
    },
    [showNotice]
  );

  const handleImproveAgent = useCallback(
    async (
      toolName: 'run_tests' | 'check_dependency_compatibility',
      feedbackNotes: string
    ) => {
      const startMs = performance.now();
      setImprovingTool(true);
      setNotice(null);
      const currentVersion = toolVersions[toolName];
      const failedTraces = traces
        .filter((t) => !t.ok && t.tool === toolName)
        .slice(0, 8)
        .map((t) => ({
          runId: t.runId,
          agentVersion: t.agentVersion,
          tool: t.tool,
          errorCode: t.errorCode,
          error: t.error,
          durationMs: t.durationMs,
          feedback: t.feedback ?? null,
        }));

      try {
        const res = await fetch('/api/ai/improve-agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            toolName,
            currentToolVersion: currentVersion,
            failedTraces,
            feedbackNotes,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as ImprovementProposal & {
          error?: string;
        };
        if (!res.ok || !data.proposedImplementation) {
          throw new Error(data.error || `Diagnostics failed (${res.status}).`);
        }

        const proposal: ImprovementProposal = {
          toolName,
          rootCause: data.rootCause,
          diagnosisSummary: data.diagnosisSummary,
          targetVersion: data.targetVersion || '0.2.0',
          proposedImplementation: data.proposedImplementation,
          verificationSteps: data.verificationSteps ?? [],
          safetyChecks: data.safetyChecks ?? [],
        };
        setLatestImprovement(proposal);

        const originalPreview =
          toolName === 'run_tests'
            ? TOOL_V01_CODE_PREVIEW
            : DEP_TOOL_V01_CODE_PREVIEW;

        setPendingProposal({
          id: `imp-${Date.now()}`,
          targetPath: `tools/${toolName}.ts`,
          baseSha: currentVersion,
          originalContent: originalPreview,
          proposedContent: data.proposedImplementation,
          edits: [],
          source: 'improve-agent',
          title: `Upgrade ${toolName}: v${currentVersion} → v${proposal.targetVersion}`,
          summary: data.diagnosisSummary,
          warnings: data.safetyChecks,
          status: 'pending',
          createdAt: new Date().toISOString(),
          isToolUpgrade: true,
          upgradeToolName: toolName,
          upgradeTargetVersion: proposal.targetVersion,
        });

        await recordTrace({
          agentId: 'improvement_agent',
          agentVersion: currentVersion,
          tool: 'diagnose_and_propose_fix',
          ok: true,
          durationMs: Math.round(performance.now() - startMs),
          summary: `Proposed v${proposal.targetVersion} upgrade for ${toolName}.`,
          details: data.rootCause,
        });
        showNotice(
          'success',
          `Upgrade diff ready for ${toolName}. Click Review Upgrade Diff to approve v0.2.0.`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Improvement diagnostics failed.';
        await recordTrace({
          agentId: 'improvement_agent',
          agentVersion: currentVersion,
          tool: 'diagnose_and_propose_fix',
          ok: false,
          errorCode: 'DIAGNOSTIC_ERROR',
          error: msg,
          durationMs: Math.round(performance.now() - startMs),
          summary: `Failed diagnosing ${toolName}.`,
        });
        showNotice('error', msg);
      } finally {
        setImprovingTool(false);
      }
    },
    [toolVersions, traces, recordTrace, showNotice]
  );

  const handleResetToolsToV01 = useCallback(() => {
    const reset: ToolVersionMap = {
      run_tests: '0.1.0',
      check_dependency_compatibility: '0.1.0',
    };
    setToolVersions(reset);
    saveToolVersions(reset);
    setLatestImprovement(null);
    showNotice('info', 'Reset validation tools back to v0.1.0 (NOT_IMPLEMENTED).');
  }, [showNotice]);

  const handleClearTraces = useCallback(async () => {
    await clearAllTraces();
    setTraces([]);
    showNotice('info', 'Cleared execution trace log from browser storage.');
  }, [showNotice]);

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[#0D1117] text-[#1F2328] dark:text-[#E6EDF3]">
      <TopHeader
        activeView={activeView}
        onSelectView={setActiveView}
        onExportZip={handleExportZip}
        exportingZip={exportingZip}
      />

      <RepoToolbar
        repoInput={repoInput}
        branchInput={branchInput}
        onRepoInputChange={setRepoInput}
        onBranchInputChange={setBranchInput}
        onSync={handleSyncGitHub}
        onLoadSample={loadSampleWorkspace}
        syncing={syncing}
        meta={meta}
        fileCount={entries.length}
        modifiedCount={modifiedCount}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      />

      {notice && (
        <div
          role="status"
          className={`px-5 py-2 flex items-center justify-between gap-3 text-xs border-b shrink-0 ${
            notice.kind === 'error'
              ? 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626] dark:text-[#F85149]'
              : notice.kind === 'success'
                ? 'bg-[#16A34A]/10 border-[#16A34A]/30 text-[#16A34A] dark:text-[#3FB950]'
                : 'bg-[#0969DA]/10 border-[#0969DA]/30 text-[#0969DA] dark:text-[#58A6FF]'
          }`}
        >
          <span className="truncate">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
            className="p-0.5 hover:opacity-70 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {activeView === 'code' && (
        <CodeStudioView
          theme={theme}
          entries={entries}
          openTabs={openTabs}
          activeFile={activeFile}
          fileContents={fileContents}
          originalContents={originalContents}
          loadingPath={loadingPath}
          pendingProposal={pendingProposal}
          editorMode={editorMode}
          onEditorModeChange={setEditorMode}
          onSelectFile={handleSelectFile}
          onCloseTab={handleCloseTab}
          onCreateFile={handleCreateFile}
          onUpdateFileContent={handleUpdateFileContent}
          onDownloadFile={handleDownloadFile}
          onRunQuickAnalyze={handleRunQuickAnalyze}
          onRunQuickSecurity={handleRunQuickSecurity}
          onRunAgentTask={handleRunAgentTask}
          agentRunning={agentRunning}
          lastAgentSummary={lastAgentSummary}
          onAcceptProposal={handleAcceptProposal}
          onRejectProposal={handleRejectProposal}
          onOpenVisualAsset={(path) => {
            setSelectedMediaPath(path);
            setActiveView('visual');
          }}
        />
      )}

      {activeView === 'visual' && (
        <VisualLabView
          meta={meta}
          mediaEntries={mediaEntries}
          selectedMediaPath={selectedMediaPath}
          onSelectMediaPath={(p) => {
            setSelectedMediaPath(p);
            setTranscription('');
            setVerified(false);
          }}
          subject={subject}
          onSubjectChange={setSubject}
          transcription={transcription}
          onTranscriptionChange={setTranscription}
          verified={verified}
          onVerifiedChange={setVerified}
          targetOutputPath={targetOutputPath}
          onTargetOutputPathChange={setTargetOutputPath}
          proposedCode={proposedCode}
          onProposedCodeChange={setProposedCode}
          instructions={visualInstructions}
          onInstructionsChange={setVisualInstructions}
          onTranscribe={handleTranscribe}
          transcribing={transcribing}
          onGenerateCode={handleGenerateVisualCode}
          generating={generatingCode}
          onStageForDiff={handleStageVisualDiff}
          onCopyPrompt={handleCopyText}
          fileContents={fileContents}
        />
      )}

      {activeView === 'bridge' && (
        <PromptBridgeView
          meta={meta}
          availablePaths={textEntryPaths}
          activeFile={activeFile}
          fileContents={fileContents}
          verifiedTranscription={verified ? transcription : ''}
          onCopyText={handleCopyText}
          onStageBridgeReply={handleStageBridgeReply}
        />
      )}

      {activeView === 'control' && (
        <ControlPlaneView
          traces={traces}
          toolVersions={toolVersions}
          onRunTool={handleRunControlTool}
          runningTool={runningTool}
          onSubmitFeedback={handleSubmitFeedback}
          onImproveAgent={handleImproveAgent}
          improvingTool={improvingTool}
          latestImprovement={latestImprovement}
          onReviewUpgradeDiff={() => {
            if (pendingProposal?.isToolUpgrade) {
              setEditorMode('diff');
              setActiveView('code');
            }
          }}
          onResetToolsToV01={handleResetToolsToV01}
          onExportTraces={() => {
            exportTracesJson(traces);
            showNotice('success', `Exported ${traces.length} sanitized trace record(s).`);
          }}
          onClearTraces={handleClearTraces}
        />
      )}

      {activeView === 'publish' && (
        <PublishView
          meta={meta}
          fileContents={fileContents}
          originalContents={originalContents}
          toolVersions={toolVersions}
          onExportZip={handleExportZip}
          exportingZip={exportingZip}
          onExportChangedJson={handleExportChangedJson}
          onAddTemplateToWorkspace={handleAddTemplateToWorkspace}
          onAddAllTemplatesToWorkspace={handleAddAllTemplatesToWorkspace}
          onCopyText={handleCopyText}
          onRecordPrTrace={async ({ ok, durationMs, summary, error, details }) => {
            await recordTrace({
              agentId: 'github_sync',
              agentVersion: '0.1.0',
              tool: 'open_pull_request',
              ok,
              errorCode: ok ? undefined : 'PR_ERROR',
              error,
              durationMs,
              summary,
              details,
            });
          }}
        />
      )}
    </div>
  );
}
