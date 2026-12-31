import { Download } from 'lucide-react';
import { WorkspaceView } from '../types';

interface TopHeaderProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onExportZip: () => void;
  exportingZip: boolean;
}

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string }> = [
  { id: 'code', label: 'Code Studio' },
  { id: 'visual', label: 'Visual Lab' },
  { id: 'bridge', label: 'AI Bridge' },
  { id: 'control', label: 'Control Plane' },
  { id: 'publish', label: 'Publish' },
];

export function TopHeader({
  activeView,
  onSelectView,
  onExportZip,
  exportingZip,
}: TopHeaderProps) {
  return (
    <header className="h-14 px-5 flex items-center justify-between gap-8 border-b border-[#D0D7DE] dark:border-[#30363D] bg-[#F6F8FA] dark:bg-[#161B22] shrink-0">
      <button
        type="button"
        onClick={() => onSelectView('code')}
        className="text-base font-bold tracking-tight text-[#1F2328] dark:text-[#E6EDF3] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0969DA] dark:focus-visible:ring-[#2F81F7] rounded-sm"
      >
        RepoSutra AI
      </button>

      <nav
        aria-label="Workspace sections"
        className="flex items-center gap-6 overflow-x-auto no-scrollbar h-full"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`relative h-full flex items-center text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0969DA] dark:focus-visible:ring-[#2F81F7] ${
                active
                  ? 'text-[#1F2328] dark:text-[#E6EDF3]'
                  : 'text-[#656D76] dark:text-[#8B949E] hover:text-[#1F2328] dark:hover:text-[#E6EDF3]'
              }`}
            >
              {item.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0969DA] dark:bg-[#2F81F7]"
                />
              )}
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={onExportZip}
        disabled={exportingZip}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0969DA] hover:bg-[#0550AE] dark:bg-[#2F81F7] dark:hover:bg-[#58A6FF] rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        {exportingZip ? 'Exporting...' : 'Export ZIP'}
      </button>
    </header>
  );
}
