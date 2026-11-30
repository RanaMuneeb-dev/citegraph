import React, { useMemo, useState } from 'react';
import { ArrowRight, Eye, GitCompare } from 'lucide-react';
import type { ClaimNode, DocumentNode, GraphEdge, GraphNode, GraphStats } from '../types/graph';

interface ContradictionMatrixViewProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: GraphStats;
  onFocusRelationOnGraph: (edge: GraphEdge, nodeIds: string[]) => void;
}

export const ContradictionMatrixView: React.FC<ContradictionMatrixViewProps> = ({
  nodes,
  edges,
  stats,
  onFocusRelationOnGraph,
}) => {
  const [stanceFilter, setStanceFilter] = useState<'all' | 'CONTRADICTS' | 'SUPPORTS'>('all');

  const relations = useMemo(() => {
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    return edges
      .filter((e) => {
        if (stanceFilter === 'all') return e.type === 'CONTRADICTS' || e.type === 'SUPPORTS';
        return e.type === stanceFilter;
      })
      .map((edge) => {
        const srcClaim = nodeMap.get(edge.source) as ClaimNode | undefined;
        const dstClaim = nodeMap.get(edge.target) as ClaimNode | undefined;
        const srcDoc = srcClaim
          ? (nodeMap.get(srcClaim.documentId) as DocumentNode | undefined)
          : undefined;
        const dstDoc = dstClaim
          ? (nodeMap.get(dstClaim.documentId) as DocumentNode | undefined)
          : undefined;
        return { edge, srcClaim, dstClaim, srcDoc, dstDoc };
      })
      .filter((r) => r.srcClaim && r.dstClaim && r.srcDoc && r.dstDoc)
      .sort((a, b) =>
        a.edge.type === 'CONTRADICTS' && b.edge.type !== 'CONTRADICTS' ? -1 : 1
      );
  }, [nodes, edges, stanceFilter]);

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-[#09090B] p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header & KPI Strip */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#A1A1AA] mb-1">
              <GitCompare className="h-3.5 w-3.5 text-[#3B82F6]" strokeWidth={1.5} />
              <span>Relate Cross-Paper Claim Matrix</span>
            </div>
            <h1 className="text-[20px] font-semibold tracking-tight text-[#FAFAFA]">
              Scientific Claim Alignment & Contradictions
            </h1>
          </div>

          <div className="flex items-center rounded-md border border-white/[0.08] bg-[#0F1117] p-0.5 gap-0.5 self-start">
            {(['all', 'CONTRADICTS', 'SUPPORTS'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStanceFilter(tab)}
                className={`px-3 py-1 rounded text-[11.5px] font-medium transition-colors cursor-pointer ${
                  stanceFilter === tab
                    ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent'
                }`}
              >
                {tab === 'all' ? 'All Links' : tab === 'CONTRADICTS' ? 'Contradictions' : 'Supports'}
              </button>
            ))}
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-3.5">
            <div className="text-[11px] text-[#A1A1AA]">Indexed Papers</div>
            <div className="mt-1 font-mono text-[22px] font-semibold text-[#FAFAFA] tabular-nums">
              {stats.documentCount}
            </div>
          </div>
          <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-3.5">
            <div className="text-[11px] text-[#A1A1AA]">Atomic Claims</div>
            <div className="mt-1 font-mono text-[22px] font-semibold text-[#60A5FA] tabular-nums">
              {stats.claimCount}
            </div>
          </div>
          <div className="rounded-lg border border-[#EF4444]/25 bg-[#EF4444]/5 p-3.5">
            <div className="text-[11px] text-[#FCA5A5]">Contradictions</div>
            <div className="mt-1 font-mono text-[22px] font-semibold text-[#FCA5A5] tabular-nums">
              {stats.contradictionCount}
            </div>
          </div>
          <div className="rounded-lg border border-[#22C55E]/25 bg-[#22C55E]/5 p-3.5">
            <div className="text-[11px] text-[#86EFAC]">Supporting Links</div>
            <div className="mt-1 font-mono text-[22px] font-semibold text-[#86EFAC] tabular-nums">
              {stats.supportCount}
            </div>
          </div>
        </div>

        {/* Comparison Rows */}
        <div className="space-y-3">
          {relations.map(({ edge, srcClaim, dstClaim, srcDoc, dstDoc }) => {
            const isContra = edge.type === 'CONTRADICTS';
            return (
              <div
                key={edge.id}
                className="rounded-lg border border-white/[0.08] bg-[#0F1117] overflow-hidden"
              >
                <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#161922] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded border ${
                        isContra
                          ? 'border-[#EF4444]/35 bg-[#EF4444]/10 text-[#FCA5A5]'
                          : 'border-[#22C55E]/35 bg-[#22C55E]/10 text-[#86EFAC]'
                      }`}
                    >
                      {edge.type}
                    </span>
                    <span className="font-mono text-[11px] text-[#A1A1AA]">
                      {srcDoc!.authors} ({srcDoc!.year}) → {dstDoc!.authors} ({dstDoc!.year})
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onFocusRelationOnGraph(edge, [
                        srcDoc!.id,
                        srcClaim!.id,
                        dstClaim!.id,
                        dstDoc!.id,
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#09090B] hover:border-[#3B82F6] px-2.5 py-1 font-mono text-[10.5px] text-[#60A5FA] transition-colors cursor-pointer"
                  >
                    <Eye className="h-3 w-3" strokeWidth={1.5} />
                    <span>Inspect on Graph</span>
                  </button>
                </div>

                <div className="p-4 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-stretch">
                  {/* Source Claim */}
                  <div className="rounded-md border border-white/[0.08] bg-[#09090B] p-3.5 space-y-2">
                    <div className="flex items-center justify-between font-mono text-[10.5px] text-[#A1A1AA]">
                      <span>
                        {srcDoc!.authors} · {srcDoc!.year}
                      </span>
                      <span>p.{srcClaim!.pageNumber}</span>
                    </div>
                    <div className="text-[13px] font-medium text-[#FAFAFA] leading-snug">
                      {srcClaim!.title}
                    </div>
                    <blockquote className="border-l-2 border-white/[0.16] pl-2.5 text-[11.5px] leading-relaxed text-[#A1A1AA]">
                      "{srcClaim!.verbatimQuote}"
                    </blockquote>
                  </div>

                  <div className="hidden md:flex items-center justify-center">
                    <div
                      className={`h-8 w-8 rounded-full border flex items-center justify-center ${
                        isContra
                          ? 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#FCA5A5]'
                          : 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#86EFAC]'
                      }`}
                    >
                      <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                    </div>
                  </div>

                  {/* Target Claim */}
                  <div className="rounded-md border border-white/[0.08] bg-[#09090B] p-3.5 space-y-2">
                    <div className="flex items-center justify-between font-mono text-[10.5px] text-[#A1A1AA]">
                      <span>
                        {dstDoc!.authors} · {dstDoc!.year}
                      </span>
                      <span>p.{dstClaim!.pageNumber}</span>
                    </div>
                    <div className="text-[13px] font-medium text-[#FAFAFA] leading-snug">
                      {dstClaim!.title}
                    </div>
                    <blockquote className="border-l-2 border-[#3B82F6]/60 pl-2.5 text-[11.5px] leading-relaxed text-[#A1A1AA]">
                      "{dstClaim!.verbatimQuote}"
                    </blockquote>
                  </div>
                </div>

                {edge.rationale && (
                  <div className="px-4 py-2.5 border-t border-white/[0.06] bg-[#09090B]/50 text-[12px] text-[#A1A1AA]">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717A] mr-2">
                      Rationale:
                    </span>
                    {edge.rationale}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
