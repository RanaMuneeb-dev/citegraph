import React from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected runtime error occurred.',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="h-screen w-screen bg-[#0A0C10] text-[#F4F4F5] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-[#242936] bg-[#12151C] p-6 space-y-4">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#FCA5A5]">
            Runtime Recovery
          </div>
          <h1 className="text-[16px] font-semibold text-[#F4F4F5]">
            CiteGraph encountered an unexpected error
          </h1>
          <p className="rounded-lg border border-[#242936] bg-[#0A0C10] p-3 font-mono text-[11.5px] text-[#9CA3AF] break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F4F4F5] px-4 py-2 text-[12.5px] font-semibold text-[#0A0C10] hover:bg-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Reload Workbench</span>
          </button>
        </div>
      </div>
    );
  }
}
