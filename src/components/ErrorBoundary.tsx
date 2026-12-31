import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('RepoSutra AI render error:', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#0D1117] text-[#1F2328] dark:text-[#E6EDF3] p-6">
          <div className="max-w-md w-full border border-[#D0D7DE] dark:border-[#30363D] rounded-md bg-[#F6F8FA] dark:bg-[#161B22] p-6 space-y-4">
            <h1 className="text-base font-semibold">RepoSutra AI failed to render</h1>
            <p className="text-xs font-mono text-[#DC2626] dark:text-[#F85149] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0969DA] hover:bg-[#0550AE] dark:bg-[#2F81F7] dark:hover:bg-[#58A6FF] rounded-md cursor-pointer"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
