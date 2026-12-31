import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Play,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  ImprovementProposal,
  ToolVersionMap,
  TraceEntry,
  TraceFeedback,
} from '../types';

interface ControlPlaneViewProps {
  traces: TraceEntry[];
  toolVersions: ToolVersionMap;
  onRunTool: (tool: 'run_tests' | 'check_dependency_compatibility') => Promise<void>;
  runningTool: string | null;
  onSubmitFeedback: (runId: string, feedback: TraceFeedback) => Promise<void>;
  onImproveAgent: (
    toolName: 'run_tests' | 'check_dependency_compatibility',
    feedbackNotes: string
  ) => Promise<void>;
  improvingTool: boolean;
  latestImprovement: ImprovementProposal | null;
  onReviewUpgradeDiff: () => void;
  onResetToolsToV01: () => void;
  onExportTraces: () => void;
  onClearTraces: () => void;
}

export function ControlPlaneView({
  traces,
  toolVersions,
  onRunTool,
  runningTool,
  onSubmitFeedback,
  onImproveAgent,
  improvingTool,
  latestImprovement,
  onReviewUpgradeDiff,
  onResetToolsToV01,
  onExportTraces,
  onClearTraces,
}: ControlPlaneViewProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'ok' | 'failed' | 'down'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [improvementTarget, setImprovementTarget] = useState<
    'run_tests' | 'check_dependency_compatibility'
  >('run_tests');
  const [improvementNote, setImprovementNote] = useState('');

  const metrics = useMemo(() => {
    const total = traces.length;
    const passed = traces.filter((t) => t.ok).length;
    const failed = total - passed;
    const avgMs =
      total > 0
        ? Math.round(traces.reduce((acc, t) => acc + t.durationMs, 0) / total)
        : 0;
    const up = traces.filter((t) => t.feedback?.rating === 'up').length;
    const down = traces.filter((t) => t.feedback?.rating === 'down').length;
    const reliability = total > 0 ? Math.round((passed / total) * 100) : null;
    return { total, passed, failed, avgMs, up, down, reliability };
  }, [traces]);

  const filteredTraces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return traces.filter((t) => {
      if (filterMode === 'ok' && !t.ok) return false;
      if (filterMode === 'failed' && t.ok) return false;
      if (filterMode === 'down' && t.feedback?.rating !== 'down') return false;
      if (
        q &&
        !`${t.runId} ${t.tool} ${t.summary} ${t.errorCode ?? ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [traces, filterMode, searchQuery]);

  const selectedTrace = useMemo(() => {
    if (!selectedRunId) return filteredTraces[0] ?? null;
    return traces.find((t) => t.runId === selectedRunId) ?? null;
  }, [selectedRunId, traces, filteredTraces]);

  const failedForTarget = traces.filter(
    (t) => !t.ok && t.tool === improvementTarget
  ).length;

  const handleSelectTrace = (trace: TraceEntry) => {
    setSelectedRunId(trace.runId);
    setCommentDraft(trace.feedback?.comment ?? '');
  };

  const handleRate = async (rating: 'up' | 'down') => {
    if (!selectedTrace) return;
    await onSubmitFeedback(selectedTrace.runId, {
      rating,
      comment: commentDraft.trim(),
    });
  };

  const handleTriggerImprove = async () => {
    const relatedFeedback = traces
      .filter((t) => t.tool === improvementTarget && t.feedback?.comment)
      .map((t) => t.feedback?.comment)
      .join(' | ');
    const combinedNote = [improvementNote.trim(), relatedFeedback]
      .filter(Boolean)
      .join(' — ');
    await onImproveAgent(improvementTarget, combinedNote);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-white dark:bg-[#0D1117]">
      <div className="max-w-7xl mx-auto px-6 py-6 space-y-8">
        {/* Header Row */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#E5E9EE] dark:border-[#21262D]">
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
              Agentic Control Plane
            </h1>
            <p className="text-xs text-[#656D76] dark:text-[#8B949E]">
              Live tool execution traces, developer feedback, failure diagnostics, and human-approved upgrades stored in browser IndexedDB.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onResetToolsToV01}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3] bg-[#F6F8FA] dark:bg-[#161B22] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D] border border-[#D0D7DE] dark:border-[#30363D] rounded-md transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset to v0.1.0
            </button>
            <button
              type="button"
              onClick={onExportTraces}
              disabled={traces.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3] bg-[#F6F8FA] dark:bg-[#161B22] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D] border border-[#D0D7DE] dark:border-[#30363D] rounded-md transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export Traces
            </button>
            <button
              type="button"
              onClick={onClearTraces}
              disabled={traces.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#DC2626] dark:text-[#F85149] hover:bg-[#DC2626]/10 border border-[#D0D7DE] dark:border-[#30363D] rounded-md transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
        </div>

        {/* Real Computed KPI Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-5 gap-6 pb-6 border-b border-[#E5E9EE] dark:border-[#21262D]">
          <div>
            <div className="text-xs text-[#656D76] dark:text-[#8B949E]">Total Executions</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-[#1F2328] dark:text-[#E6EDF3] mt-1">
              {metrics.total}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#656D76] dark:text-[#8B949E]">Tool Reliability</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-[#1F2328] dark:text-[#E6EDF3] mt-1">
              {metrics.reliability !== null ? `${metrics.reliability}%` : '—'}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#656D76] dark:text-[#8B949E]">Failed Calls</div>
            <div
              className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
                metrics.failed > 0
                  ? 'text-[#DC2626] dark:text-[#F85149]'
                  : 'text-[#1F2328] dark:text-[#E6EDF3]'
              }`}
            >
              {metrics.failed}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#656D76] dark:text-[#8B949E]">Avg Duration</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-[#1F2328] dark:text-[#E6EDF3] mt-1">
              {metrics.total > 0 ? `${metrics.avgMs} ms` : '—'}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#656D76] dark:text-[#8B949E]">Developer Ratings</div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-[#1F2328] dark:text-[#E6EDF3] mt-1">
              +{metrics.up} / -{metrics.down}
            </div>
          </div>
        </section>

        {/* Continuous Improvement Experiment */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 pb-6 border-b border-[#E5E9EE] dark:border-[#21262D]">
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                Controlled Validation Tools (Failure-to-Fix Loop)
              </h2>
              <p className="text-xs text-[#656D76] dark:text-[#8B949E] mt-1 leading-relaxed">
                Both tools start at v0.1.0 returning <code className="font-mono">NOT_IMPLEMENTED</code> so you can observe failure traces, submit feedback, diagnose with Gemini, approve the v0.2.0 upgrade diff, and re-verify.
              </p>
            </div>

            <div className="divide-y divide-[#E5E9EE] dark:divide-[#21262D] border border-[#D0D7DE] dark:border-[#30363D] rounded-md">
              <div className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#F6F8FA] dark:bg-[#161B22]">
                <div>
                  <div className="text-xs font-mono font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                    run_tests()
                  </div>
                  <div className="text-[11px] text-[#656D76] dark:text-[#8B949E] font-mono tabular-nums">
                    Active version {toolVersions.run_tests} ·{' '}
                    {toolVersions.run_tests === '0.1.0'
                      ? 'Stub (returns NOT_IMPLEMENTED)'
                      : 'Active (JSON, syntax & HTML validation)'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRunTool('run_tests')}
                  disabled={runningTool !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0969DA] hover:bg-[#0550AE] dark:bg-[#2F81F7] dark:hover:bg-[#58A6FF] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  {runningTool === 'run_tests' ? 'Running...' : 'Run Tests'}
                </button>
              </div>

              <div className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#F6F8FA] dark:bg-[#161B22]">
                <div>
                  <div className="text-xs font-mono font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                    check_dependency_compatibility()
                  </div>
                  <div className="text-[11px] text-[#656D76] dark:text-[#8B949E] font-mono tabular-nums">
                    Active version {toolVersions.check_dependency_compatibility} ·{' '}
                    {toolVersions.check_dependency_compatibility === '0.1.0'
                      ? 'Stub (returns NOT_IMPLEMENTED)'
                      : 'Active (package.json manifest checker)'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRunTool('check_dependency_compatibility')}
                  disabled={runningTool !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0969DA] hover:bg-[#0550AE] dark:bg-[#2F81F7] dark:hover:bg-[#58A6FF] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  {runningTool === 'check_dependency_compatibility'
                    ? 'Checking...'
                    : 'Check Deps'}
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                Continuous Improvement Agent
              </h2>
              <p className="text-xs text-[#656D76] dark:text-[#8B949E] mt-1">
                Sends sanitized failed traces and developer feedback to server-side Gemini to diagnose root cause and stage an upgrade patch.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Tool to improve"
                value={improvementTarget}
                onChange={(e) =>
                  setImprovementTarget(
                    e.target.value as 'run_tests' | 'check_dependency_compatibility'
                  )
                }
                className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs font-mono bg-[#F6F8FA] dark:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
              >
                <option value="run_tests">
                  run_tests (v{toolVersions.run_tests})
                </option>
                <option value="check_dependency_compatibility">
                  check_dependency_compatibility (v
                  {toolVersions.check_dependency_compatibility})
                </option>
              </select>
              <span className="text-xs text-[#656D76] dark:text-[#8B949E] font-mono tabular-nums">
                {failedForTarget} failed trace(s)
              </span>
            </div>

            <input
              type="text"
              value={improvementNote}
              onChange={(e) => setImprovementNote(e.target.value)}
              placeholder="Optional developer note (e.g. Change was never validated)"
              aria-label="Improvement feedback note"
              className="w-full px-3 py-1.5 text-xs bg-[#F6F8FA] dark:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] placeholder:text-[#656D76] dark:placeholder:text-[#8B949E] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTriggerImprove}
                disabled={improvingTool}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0969DA] hover:bg-[#0550AE] dark:bg-[#2F81F7] dark:hover:bg-[#58A6FF] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                {improvingTool ? 'Diagnosing...' : 'Improve Agent'}
              </button>

              {latestImprovement && (
                <button
                  type="button"
                  onClick={onReviewUpgradeDiff}
                  className="px-3 py-2 text-xs font-medium text-[#0969DA] dark:text-[#58A6FF] border border-[#0969DA]/40 dark:border-[#2F81F7]/40 hover:bg-[#0969DA]/10 dark:hover:bg-[#2F81F7]/15 rounded-md transition-colors cursor-pointer"
                >
                  Review Upgrade Diff
                </button>
              )}
            </div>

            {latestImprovement && (
              <div className="p-3 rounded-md border border-[#D0D7DE] dark:border-[#30363D] bg-[#F6F8FA] dark:bg-[#161B22] text-xs space-y-1.5">
                <div className="font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                  Diagnosis: {latestImprovement.toolName} → v{latestImprovement.targetVersion}
                </div>
                <p className="text-[#656D76] dark:text-[#8B949E] leading-relaxed">
                  {latestImprovement.rootCause}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Execution Trace Table + Inspector */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
              Execution Trace Log
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search traces..."
                aria-label="Search execution traces"
                className="w-48 px-2.5 py-1.5 text-xs bg-[#F6F8FA] dark:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] placeholder:text-[#656D76] dark:placeholder:text-[#8B949E] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
              />
              <div className="flex items-center gap-0.5 p-0.5 bg-[#EAEFF4] dark:bg-[#161B22] rounded-md">
                {(['all', 'ok', 'failed', 'down'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFilterMode(mode)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                      filterMode === mode
                        ? 'bg-white dark:bg-[#0D1117] text-[#1F2328] dark:text-[#E6EDF3]'
                        : 'text-[#656D76] dark:text-[#8B949E] hover:text-[#1F2328] dark:hover:text-[#E6EDF3]'
                    }`}
                  >
                    {mode === 'all'
                      ? 'All'
                      : mode === 'ok'
                        ? 'Passed'
                        : mode === 'failed'
                          ? 'Failed'
                          : 'Disliked'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)] gap-6 items-start">
            <div className="overflow-x-auto border border-[#D0D7DE] dark:border-[#30363D] rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#D0D7DE] dark:border-[#30363D] bg-[#F6F8FA] dark:bg-[#161B22] text-[#656D76] dark:text-[#8B949E]">
                    <th className="py-2.5 px-3 font-medium">Run ID</th>
                    <th className="py-2.5 px-3 font-medium">Tool</th>
                    <th className="py-2.5 px-3 font-medium">Version</th>
                    <th className="py-2.5 px-3 font-medium">Outcome</th>
                    <th className="py-2.5 px-3 font-medium text-right">Duration</th>
                    <th className="py-2.5 px-3 font-medium">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E9EE] dark:divide-[#21262D]">
                  {filteredTraces.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-10 px-4 text-center text-[#656D76] dark:text-[#8B949E]"
                      >
                        No traces recorded yet. Click Run Tests or Check Deps above, or invoke an agent in Code Studio.
                      </td>
                    </tr>
                  ) : (
                    filteredTraces.map((trace) => {
                      const active = selectedTrace?.runId === trace.runId;
                      return (
                        <tr
                          key={trace.runId}
                          onClick={() => handleSelectTrace(trace)}
                          className={`cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#0969DA]/10 dark:bg-[#2F81F7]/15'
                              : 'hover:bg-[#F6F8FA] dark:hover:bg-[#161B22]'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono tabular-nums text-[#1F2328] dark:text-[#E6EDF3]">
                            {trace.runId}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#1F2328] dark:text-[#E6EDF3]">
                            {trace.tool}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-[#656D76] dark:text-[#8B949E]">
                            {trace.agentVersion}
                          </td>
                          <td className="py-2.5 px-3">
                            {trace.ok ? (
                              <span className="inline-flex items-center gap-1 text-[#16A34A] dark:text-[#3FB950] font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                OK
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[#DC2626] dark:text-[#F85149] font-medium">
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                {trace.errorCode || 'ERROR'}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[#656D76] dark:text-[#8B949E]">
                            {trace.durationMs} ms
                          </td>
                          <td className="py-2.5 px-3 text-[#656D76] dark:text-[#8B949E]">
                            {trace.feedback?.rating === 'up'
                              ? 'Positive'
                              : trace.feedback?.rating === 'down'
                                ? 'Negative'
                                : 'Unrated'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Trace Inspector & Developer Feedback */}
            <div className="p-4 border border-[#D0D7DE] dark:border-[#30363D] rounded-md bg-[#F6F8FA] dark:bg-[#161B22] space-y-4">
              {!selectedTrace ? (
                <p className="text-xs text-[#656D76] dark:text-[#8B949E] py-6 text-center">
                  Select a trace row to inspect its details and record developer feedback.
                </p>
              ) : (
                <>
                  <div className="space-y-1 pb-3 border-b border-[#E5E9EE] dark:border-[#21262D]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                        {selectedTrace.runId} · {selectedTrace.tool}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-[#656D76] dark:text-[#8B949E]">
                        {selectedTrace.durationMs} ms
                      </span>
                    </div>
                    <p className="text-xs text-[#656D76] dark:text-[#8B949E]">
                      {new Date(selectedTrace.timestamp).toLocaleString()} · Agent {selectedTrace.agentId} ({selectedTrace.agentVersion})
                    </p>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">
                      Summary
                    </div>
                    <p className="text-xs text-[#1F2328] dark:text-[#E6EDF3]">
                      {selectedTrace.summary}
                    </p>
                  </div>

                  {selectedTrace.error && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-[#DC2626] dark:text-[#F85149]">
                        Error Output
                      </div>
                      <pre className="p-2.5 rounded bg-white dark:bg-[#0D1117] border border-[#D0D7DE] dark:border-[#30363D] text-[11px] font-mono text-[#DC2626] dark:text-[#F85149] whitespace-pre-wrap">
                        {selectedTrace.error}
                      </pre>
                    </div>
                  )}

                  {selectedTrace.details && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-[#656D76] dark:text-[#8B949E]">
                        Diagnostic Details
                      </div>
                      <pre className="p-2.5 rounded bg-white dark:bg-[#0D1117] border border-[#D0D7DE] dark:border-[#30363D] text-[11px] font-mono text-[#1F2328] dark:text-[#E6EDF3] overflow-auto max-h-40 whitespace-pre-wrap">
                        {selectedTrace.details}
                      </pre>
                    </div>
                  )}

                  <div className="space-y-2 pt-3 border-t border-[#E5E9EE] dark:border-[#21262D]">
                    <div className="text-[11px] font-semibold text-[#1F2328] dark:text-[#E6EDF3]">
                      Developer Feedback
                    </div>
                    <input
                      type="text"
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      placeholder="Add optional comment (e.g. Tests did not run)"
                      aria-label="Trace feedback comment"
                      className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#0D1117] border border-[#D0D7DE] dark:border-[#30363D] rounded text-[#1F2328] dark:text-[#E6EDF3] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRate('up')}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer ${
                          selectedTrace.feedback?.rating === 'up'
                            ? 'bg-[#16A34A]/15 text-[#16A34A] dark:text-[#3FB950] border-[#16A34A]/40'
                            : 'bg-white dark:bg-[#0D1117] text-[#1F2328] dark:text-[#E6EDF3] border-[#D0D7DE] dark:border-[#30363D] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D]'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                        Helpful
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRate('down')}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer ${
                          selectedTrace.feedback?.rating === 'down'
                            ? 'bg-[#DC2626]/15 text-[#DC2626] dark:text-[#F85149] border-[#DC2626]/40'
                            : 'bg-white dark:bg-[#0D1117] text-[#1F2328] dark:text-[#E6EDF3] border-[#D0D7DE] dark:border-[#30363D] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D]'
                        }`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
                        Needs Fix
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
