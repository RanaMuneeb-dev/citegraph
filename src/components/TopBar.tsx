import React, { useRef } from 'react';
import {
  Download,
  FileUp,
  FolderInput,
  GitBranch,
  GitCompare,
  Network,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Settings2,
  ShieldAlert,
} from 'lucide-react';
import type { GraphStats } from '../types/graph';

export type WorkspaceView = 'graph' | 'benchmark' | 'stress-test' | 'matrix';

interface TopBarProps {
  stats: GraphStats;
  activeView: WorkspaceView;
  hasApiKey: boolean;
  isIngesting: boolean;
  isCorpusOpen: boolean;
  isStudioOpen: boolean;
  onChangeView: (view: WorkspaceView) => void;
  onToggleCorpus: () => void;
  onToggleStudio: () => void;
  onLoadSample: () => void;
  onUploadDocument: (file: File) => void;
  onImportSnapshot: (file: File) => void;
  onExportSnapshot: () => void;
  onOpenApiKeyModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  stats,
  activeView,
  hasApiKey,
  isIngesting,
  isCorpusOpen,
  isStudioOpen,
  onChangeView,
  onToggleCorpus,
  onToggleStudio,
  onLoadSample,
  onUploadDocument,
  onImportSnapshot,
  onExportSnapshot,
  onOpenApiKeyModal,
}) => {
  const docInputRef = useRef<HTMLInputElement>(null);
  const rlInputRef = useRef<HTMLInputElement>(null);

  const totalNodes =
    stats.documentCount + stats.chunkCount + stats.conceptCount + stats.claimCount;

  return (
    <header className="h-[52px] shrink-0 border-b border-white/[0.08] bg-[#0F1117] px-3.5 flex items-center justify-between gap-3">
      {/* Left: Panel Toggle + Brand + Relate Telemetry */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleCorpus}
          className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors cursor-pointer ${
            isCorpusOpen
              ? 'border-white/[0.14] bg-white/[0.06] text-[#FAFAFA]'
              : 'border-transparent text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.04]'
          }`}
          title="Toggle Corpus Sidebar"
        >
          <PanelLeft className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.14] bg-[#161922] text-[#FAFAFA]">
            <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden="true">
              <line x1="5" y1="5" x2="15" y2="10" stroke="#71717A" strokeWidth="1.5" />
              <line x1="5" y1="15" x2="15" y2="10" stroke="#3B82F6" strokeWidth="1.5" />
              <line x1="5" y1="5" x2="5" y2="15" stroke="#EF4444" strokeWidth="1.3" strokeDasharray="2 2" />
              <circle cx="5" cy="5" r="2.2" fill="#FAFAFA" />
              <circle cx="5" cy="15" r="2.2" fill="#3B82F6" />
              <circle cx="15" cy="10" r="2.5" fill="#F59E0B" />
            </svg>
          </span>
          <span className="text-[13.5px] font-semibold tracking-tight text-[#FAFAFA]">
            CiteGraph
          </span>
        </div>

        <span className="hidden xl:inline-block h-4 w-px bg-white/[0.08]" />

        <div className="hidden xl:flex items-center gap-2 font-mono text-[11px] text-[#A1A1AA]">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#09090B] px-2 py-0.5 text-[#E4E4E7]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
            <span>
              {stats.engine === 'relate-wasm' ? 'Relate WASM' : 'Relate Adapter'} ·{' '}
              {stats.persistenceMode.toUpperCase()}
            </span>
          </span>
          <span className="tabular-nums text-[#71717A]">
            {totalNodes}N / {stats.edgeCount}E
          </span>
        </div>
      </div>

      {/* Center: Primary Workspace Mode Switcher */}
      <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#09090B] p-0.5 gap-0.5">
        <button
          type="button"
          onClick={() => onChangeView('graph')}
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer ${
            activeView === 'graph'
              ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
              : 'text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent'
          }`}
        >
          <Network className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Graph</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeView('benchmark')}
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeView === 'benchmark'
              ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
              : 'text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent'
          }`}
          title="Compare Flat Top-K Chunk RAG vs Relate 6-Hop Cypher 25"
        >
          <GitBranch className="h-3.5 w-3.5 text-[#3B82F6]" strokeWidth={1.5} />
          <span>RAG vs Graph</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeView('stress-test')}
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeView === 'stress-test'
              ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
              : 'text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent'
          }`}
          title="Stress-test any scientific claim against Relate evidence and cascade risk"
        >
          <ShieldAlert className="h-3.5 w-3.5 text-[#F59E0B]" strokeWidth={1.5} />
          <span>Stress-Test</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeView('matrix')}
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer ${
            activeView === 'matrix'
              ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
              : 'text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent'
          }`}
        >
          <GitCompare className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Matrix</span>
          {stats.contradictionCount > 0 && (
            <span className="ml-0.5 rounded bg-[#EF4444]/15 border border-[#EF4444]/30 px-1.5 py-0 font-mono text-[10px] text-[#FCA5A5] tabular-nums">
              {stats.contradictionCount}
            </span>
          )}
        </button>
      </div>

      {/* Right: Actions + Studio Toggle */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onLoadSample}
          className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#161922] px-2.5 py-1.5 text-[11.5px] font-medium text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-white/[0.16] transition-colors cursor-pointer"
          title="Reset and reload the 6-paper AI research corpus"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span className="hidden lg:inline">Reset</span>
        </button>

        <input
          ref={rlInputRef}
          type="file"
          accept=".rl,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onImportSnapshot(file);
              e.target.value = '';
            }
          }}
        />
        <div className="hidden md:inline-flex items-center rounded-md border border-white/[0.08] bg-[#161922] overflow-hidden">
          <button
            type="button"
            onClick={() => rlInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-medium text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.04] transition-colors cursor-pointer"
            title="Import a .rl Relate graph snapshot"
          >
            <FolderInput className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden lg:inline">Import .rl</span>
          </button>
          <span className="h-4 w-px bg-white/[0.08]" />
          <button
            type="button"
            onClick={onExportSnapshot}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-medium text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.04] transition-colors cursor-pointer"
            title="Export the full Relate graph as a portable .rl snapshot"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden lg:inline">Export .rl</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenApiKeyModal}
          className={`relative inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors cursor-pointer ${
            hasApiKey
              ? 'border-[#22C55E]/35 bg-[#22C55E]/10 text-[#86EFAC]'
              : 'border-white/[0.08] bg-[#161922] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-white/[0.16]'
          }`}
          title={hasApiKey ? 'Settings (Gemini Key Active)' : 'Settings (Optional Gemini Key)'}
          aria-label="Workbench settings"
        >
          <Settings2 className="h-3.5 w-3.5" strokeWidth={1.5} />
          {hasApiKey && (
            <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#22C55E] ring-2 ring-[#0F1117]" />
          )}
        </button>

        <input
          ref={docInputRef}
          type="file"
          accept=".pdf,.md,.markdown,.txt"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onUploadDocument(file);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          disabled={isIngesting}
          onClick={() => docInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#FAFAFA] px-3 py-1.5 text-[11.5px] font-semibold text-[#09090B] hover:bg-white disabled:opacity-50 transition-colors cursor-pointer"
          title="Parse a PDF or Markdown paper in-browser and insert into Relate"
        >
          <FileUp className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>{isIngesting ? 'Indexing...' : 'Upload'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleStudio}
          className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors cursor-pointer ${
            isStudioOpen
              ? 'border-white/[0.14] bg-white/[0.06] text-[#FAFAFA]'
              : 'border-transparent text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.04]'
          }`}
          title="Toggle Right Studio Panel"
        >
          <PanelRight className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>
    </header>
  );
};
