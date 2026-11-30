import React, { useMemo, useState } from 'react';
import { BookOpen, FilePlus2, Search, X } from 'lucide-react';
import type { DocumentNode, GraphEdge, GraphFilter, GraphNode } from '../types/graph';

interface CorpusSidebarProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  filter: GraphFilter;
  selectedNodeId: string | null;
  isIngesting: boolean;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onChangeFilter: (filter: GraphFilter) => void;
  onSelectDocument: (doc: DocumentNode) => void;
  onIngestSamplePaper: () => void;
}

const FILTER_OPTIONS: Array<{ id: GraphFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'contradictions', label: 'Conflicts' },
  { id: 'citations', label: 'Citations' },
];

export const CorpusSidebar: React.FC<CorpusSidebarProps> = ({
  nodes,
  edges,
  filter,
  selectedNodeId,
  isIngesting,
  searchInputRef,
  onChangeFilter,
  onSelectDocument,
  onIngestSamplePaper,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const documents = useMemo(() => {
    const docs = nodes.filter((n): n is DocumentNode => n.label === 'Document');
    const q = searchTerm.trim().toLowerCase();
    if (!q) return docs;

    return docs.filter((doc) => {
      if (
        doc.title.toLowerCase().includes(q) ||
        doc.authors.toLowerCase().includes(q) ||
        doc.venue.toLowerCase().includes(q) ||
        String(doc.year).includes(q)
      ) {
        return true;
      }
      return nodes.some(
        (n) =>
          (n.label === 'Claim' || n.label === 'Chunk') &&
          n.documentId === doc.id &&
          (n.title.toLowerCase().includes(q) ||
            (n.label === 'Claim'
              ? n.statement.toLowerCase().includes(q)
              : n.text.toLowerCase().includes(q)))
      );
    });
  }, [nodes, searchTerm]);

  const hasWangPaper = nodes.some(
    (n) => n.label === 'Document' && n.title.toLowerCase().includes('self-consistency')
  );

  return (
    <aside className="w-[252px] shrink-0 h-full border-r border-white/[0.08] bg-[#0F1117] flex flex-col overflow-hidden">
      {/* Perspective Switch */}
      <div className="p-3 border-b border-white/[0.08]">
        <div className="grid grid-cols-3 rounded-md border border-white/[0.08] bg-[#09090B] p-0.5 gap-0.5">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeFilter(opt.id)}
                className={`rounded py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search */}
      <div className="px-3 py-2.5 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 rounded-md border border-white/[0.08] bg-[#09090B] px-2.5 py-1.5 focus-within:border-[#3B82F6]">
          <Search className="h-3.5 w-3.5 text-[#71717A] shrink-0" strokeWidth={1.5} />
          <input
            ref={searchInputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter corpus..."
            className="flex-1 min-w-0 bg-transparent text-[11.5px] text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none"
          />
          {searchTerm ? (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="text-[#71717A] hover:text-[#FAFAFA] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="h-3 w-3" strokeWidth={1.5} />
            </button>
          ) : (
            <kbd className="rounded border border-white/[0.08] bg-[#161922] px-1 py-0.5 font-mono text-[9px] text-[#71717A]">
              ⌘K
            </kbd>
          )}
        </div>
      </div>

      {/* Indexed Papers */}
      <div className="flex-1 overflow-y-auto p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.07em] text-[#71717A]">
            <BookOpen className="h-3 w-3" strokeWidth={1.5} />
            <span>Papers</span>
          </div>
          <span className="font-mono text-[10px] text-[#71717A] tabular-nums">
            {documents.length}
          </span>
        </div>

        {documents.length === 0 ? (
          <div className="rounded-md border border-dashed border-white/[0.08] p-4 text-center text-[11.5px] text-[#71717A]">
            No matches for "{searchTerm}".
          </div>
        ) : (
          <div className="space-y-1.5">
            {documents.map((doc) => {
              const isSelected = selectedNodeId === doc.id;
              const claimCount = nodes.filter(
                (n) => n.label === 'Claim' && n.documentId === doc.id
              ).length;
              const hasContra = edges.some(
                (e) =>
                  e.type === 'CONTRADICTS' &&
                  nodes.some(
                    (n) =>
                      n.label === 'Claim' &&
                      n.documentId === doc.id &&
                      (n.id === e.source || n.id === e.target)
                  )
              );

              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onSelectDocument(doc)}
                  className={`relative w-full text-left rounded-md border px-2.5 py-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#3B82F6]/60 bg-[#161922]'
                      : 'border-white/[0.06] bg-transparent hover:border-white/[0.12] hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="font-mono text-[10px] font-medium text-[#A1A1AA] truncate">
                      {doc.authors} · {doc.year}
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {hasContra && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-[#EF4444]"
                          title="Contains contradicting claims"
                        />
                      )}
                      <span className="font-mono text-[9.5px] text-[#71717A] tabular-nums">
                        {claimCount}cl
                      </span>
                    </span>
                  </div>

                  <div className="text-[11.5px] font-medium text-[#FAFAFA] leading-[1.35] line-clamp-2">
                    {doc.title}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 1-Click Live Ingestion Demo + Drop hint */}
      <div className="p-3 border-t border-white/[0.08] bg-[#09090B]/60 space-y-2">
        {!hasWangPaper && (
          <button
            type="button"
            disabled={isIngesting}
            onClick={onIngestSamplePaper}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-[#3B82F6]/35 bg-[#2563EB]/10 hover:bg-[#2563EB]/20 px-2.5 py-1.5 text-[11px] font-medium text-[#93C5FD] transition-colors disabled:opacity-50 cursor-pointer"
            title="Test live document parsing & Relate graph linking without hunting for a PDF"
          >
            <FilePlus2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>{isIngesting ? 'Indexing...' : 'Try Ingest: Wang et al. (2023)'}</span>
          </button>
        )}
        <div className="text-center font-mono text-[9.5px] text-[#71717A]">
          Drop .pdf, .md, or .rl anywhere
        </div>
      </div>
    </aside>
  );
};
