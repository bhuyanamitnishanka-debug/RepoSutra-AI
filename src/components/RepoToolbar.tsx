import { FormEvent } from 'react';
import { GitBranch, Moon, RefreshCw, Sun } from 'lucide-react';
import { RepoMeta } from '../types';

interface RepoToolbarProps {
  repoInput: string;
  branchInput: string;
  onRepoInputChange: (val: string) => void;
  onBranchInputChange: (val: string) => void;
  onSync: () => void;
  onLoadSample: () => void;
  syncing: boolean;
  meta: RepoMeta;
  fileCount: number;
  modifiedCount: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export function RepoToolbar({
  repoInput,
  branchInput,
  onRepoInputChange,
  onBranchInputChange,
  onSync,
  onLoadSample,
  syncing,
  meta,
  fileCount,
  modifiedCount,
  theme,
  onToggleTheme,
}: RepoToolbarProps) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSync();
  };

  return (
    <div className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#D0D7DE] dark:border-[#30363D] bg-white dark:bg-[#0D1117] shrink-0">
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2 min-w-0">
        <input
          type="text"
          value={repoInput}
          onChange={(e) => onRepoInputChange(e.target.value)}
          placeholder="owner/repo (e.g. octocat/Hello-World)"
          aria-label="GitHub repository slug"
          className="w-64 sm:w-72 px-2.5 py-1.5 text-xs font-mono bg-[#F6F8FA] dark:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] placeholder:text-[#656D76] dark:placeholder:text-[#8B949E] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
        />
        <input
          type="text"
          value={branchInput}
          onChange={(e) => onBranchInputChange(e.target.value)}
          placeholder="branch (default)"
          aria-label="Git branch override"
          className="w-36 px-2.5 py-1.5 text-xs font-mono bg-[#F6F8FA] dark:bg-[#161B22] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] placeholder:text-[#656D76] dark:placeholder:text-[#8B949E] focus:outline-none focus:border-[#0969DA] dark:focus:border-[#2F81F7]"
        />
        <button
          type="submit"
          disabled={syncing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F6F8FA] dark:bg-[#161B22] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D] border border-[#D0D7DE] dark:border-[#30363D] rounded-md text-[#1F2328] dark:text-[#E6EDF3] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {syncing ? 'Syncing...' : 'Sync GitHub'}
        </button>
        {!meta.isSample && (
          <button
            type="button"
            onClick={onLoadSample}
            className="px-2.5 py-1.5 text-xs font-medium text-[#656D76] dark:text-[#8B949E] hover:text-[#1F2328] dark:hover:text-[#E6EDF3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load Sample
          </button>
        )}
      </form>

      <div className="flex items-center gap-4 text-xs text-[#656D76] dark:text-[#8B949E] min-w-0">
        <div className="hidden lg:flex items-center gap-2 font-mono tabular-nums truncate">
          <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="text-[#1F2328] dark:text-[#E6EDF3] truncate max-w-[200px]">
            {meta.name}
          </span>
          <span aria-hidden="true">·</span>
          <span>{meta.branch}</span>
          <span aria-hidden="true">·</span>
          <span>{fileCount} files</span>
          {modifiedCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#0969DA] dark:text-[#58A6FF]">
                {modifiedCount} modified
              </span>
            </>
          )}
          {meta.truncated && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#D97706] dark:text-[#D29922]">Tree truncated</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1F2328] dark:text-[#E6EDF3] bg-[#F6F8FA] dark:bg-[#161B22] hover:bg-[#EAEFF4] dark:hover:bg-[#21262D] border border-[#D0D7DE] dark:border-[#30363D] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              Light
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              Dark
            </>
          )}
        </button>
      </div>
    </div>
  );
}
