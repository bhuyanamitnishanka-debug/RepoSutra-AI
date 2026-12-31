export type WorkspaceView = 'code' | 'visual' | 'bridge' | 'control' | 'publish';

export type FileKind = 'code' | 'doc' | 'image' | 'video';

export interface RepoFileEntry {
  path: string;
  sha: string;
  size: number;
  kind: FileKind;
  localAssetUrl?: string;
}

export interface RepoMeta {
  name: string;
  branch: string;
  truncated: boolean;
  isSample: boolean;
  syncedAt: string;
}

export type AgentRole =
  | 'orchestrator'
  | 'repository'
  | 'developer'
  | 'debugging'
  | 'security'
  | 'testing'
  | 'review';

export interface ProposedEdit {
  path: string;
  oldText: string;
  newText: string;
  rationale: string;
}

export interface PatchProposal {
  id: string;
  targetPath: string;
  baseSha: string;
  originalContent: string;
  proposedContent: string;
  edits: ProposedEdit[];
  source: 'gemini' | 'prompt-bridge' | 'visual-lab' | 'improve-agent';
  title: string;
  summary: string;
  plan?: string;
  agentsUsed?: string[];
  warnings?: string[];
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  isToolUpgrade?: boolean;
  upgradeToolName?: 'run_tests' | 'check_dependency_compatibility';
  upgradeTargetVersion?: string;
}

export interface TraceFeedback {
  rating: 'up' | 'down' | null;
  comment: string;
  updatedAt?: string;
}

export interface TraceEntry {
  runId: string;
  timestamp: string;
  agentId: string;
  agentVersion: string;
  tool: string;
  ok: boolean;
  error?: string;
  errorCode?: string;
  durationMs: number;
  summary: string;
  details?: string;
  feedback?: TraceFeedback;
}

export interface ToolVersionMap {
  run_tests: '0.1.0' | '0.2.0';
  check_dependency_compatibility: '0.1.0' | '0.2.0';
}

export type SubjectDomain =
  | 'General flowchart or wireframe'
  | 'Mathematics'
  | 'Physics'
  | 'Chemistry'
  | 'Biology, Botany & Zoology'
  | 'Graph or statistics'
  | 'Geometry'
  | 'Engineering drawing'
  | 'Engineering prototype';

export type AiTargetPlatform =
  | 'Google AI Studio (Gemini)'
  | 'ChatGPT (OpenAI)'
  | 'Claude Code'
  | 'GitHub Copilot'
  | 'IBM Bob / watsonx'
  | 'AWS Q Developer';

export interface ImprovementProposal {
  toolName: 'run_tests' | 'check_dependency_compatibility';
  rootCause: string;
  diagnosisSummary: string;
  targetVersion: string;
  proposedImplementation: string;
  verificationSteps: string[];
  safetyChecks: string[];
}
