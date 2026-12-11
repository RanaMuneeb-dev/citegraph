import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Eye,
  GitCompare,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  formatProvenanceLabel,
  getEdgeProvenance,
  type ClaimNode,
  type DocumentNode,
  type EdgeProvenance,
  type GraphEdge,
  type GraphNode,
  type GraphStats,
} from '../types/graph';

export type ClaimMatrixStatus = 'refuted' | 'contested' | 'supported' | 'unresolved';

interface ContradictionMatrixViewProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: GraphStats;
  onFocusRelationOnGraph: (edge: GraphEdge | null, nodeIds: string[]) => void;
  onAuditClaimInStressTest: (claimStatement: string) => void;
}

interface LinkedClaimEvidence {
  edge: GraphEdge;
  direction: 'incoming' | 'outgoing';
  otherClaim: ClaimNode;
  otherDoc: DocumentNode;
  provenance: EdgeProvenance;
}

interface ClaimMatrixRow {
  claim: ClaimNode;
  doc: DocumentNode;
  status: ClaimMatrixStatus;
  contradictions: LinkedClaimEvidence[];
  supports: LinkedClaimEvidence[];
  primaryEdge: GraphEdge | null;
  involvedNodeIds: string[];
}

const STATUS_META: Record<
  ClaimMatrixStatus,
  { label: string; badge: string; border: string }
> = {
  refuted: {
    label: 'Refuted',
    badge: 'border-[#EF4444]/35 bg-[#EF4444]/10 text-[#FCA5A5]',
    border: 'border-[#EF4444]/25',
  },
  contested: {
    label: 'Contested',
    badge: 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FCD34D]',
    border: 'border-[#F59E0B]/25',
  },
  supported: {
    label: 'Supported',
    badge: 'border-[#22C55E]/35 bg-[#22C55E]/10 text-[#86EFAC]',
    border: 'border-[#22C55E]/25',
  },
  unresolved: {
    label: 'Unresolved',
    badge: 'border-white/[0.14] bg-white/[0.05] text-[#A1A1AA]',
    border: 'border-white/[0.08]',
  },
};

const STATUS_PRIORITY: Record<ClaimMatrixStatus, number> = {
  refuted: 0,
  contested: 1,
  supported: 2,
  unresolved: 3,
};

export const ContradictionMatrixView: React.FC<ContradictionMatrixViewProps> = ({
  nodes,
  edges,
  stats,
  onFocusRelationOnGraph,
  onAuditClaimInStressTest,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | ClaimMatrixStatus>('all');

  const { rows, counts } = useMemo(() => {
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const claims = nodes.filter((n): n is ClaimNode => n.label === 'Claim');

    const allRows: ClaimMatrixRow[] = [];
    const statusCounts: Record<ClaimMatrixStatus, number> = {
      refuted: 0,
      contested: 0,
      supported: 0,
      unresolved: 0,
    };

    for (const claim of claims) {
      const doc = nodeMap.get(claim.documentId) as DocumentNode | undefined;
      if (!doc) continue;

      const contradictions: LinkedClaimEvidence[] = [];
      const supports: LinkedClaimEvidence[] = [];
      const nodeIds = new Set<string>([doc.id, claim.id]);
      let incomingContra = 0;
      let outgoingContra = 0;

      for (const edge of edges) {
        if (edge.type !== 'CONTRADICTS' && edge.type !== 'SUPPORTS') continue;
        if (edge.source !== claim.id && edge.target !== claim.id) continue;

        const direction = edge.target === claim.id ? 'incoming' : 'outgoing';
        const otherId = direction === 'incoming' ? edge.source : edge.target;
        const otherClaim = nodeMap.get(otherId) as ClaimNode | undefined;
        const otherDoc = otherClaim
          ? (nodeMap.get(otherClaim.documentId) as DocumentNode | undefined)
          : undefined;
        if (!otherClaim || !otherDoc) continue;

        nodeIds.add(otherClaim.id);
        nodeIds.add(otherDoc.id);

        const item: LinkedClaimEvidence = {
          edge,
          direction,
          otherClaim,
          otherDoc,
          provenance: getEdgeProvenance(edge),
        };

        if (edge.type === 'CONTRADICTS') {
          contradictions.push(item);
          if (direction === 'incoming') incomingContra++;
          else outgoingContra++;
        } else {
          supports.push(item);
        }
      }

      let status: ClaimMatrixStatus = 'unresolved';
      if (incomingContra > 0 && supports.length === 0 && outgoingContra === 0) {
        status = 'refuted';
      } else if (contradictions.length > 0) {
        status = 'contested';
      } else if (supports.length > 0) {
        status = 'supported';
      }

      statusCounts[status]++;
      allRows.push({
        claim,
        doc,
        status,
        contradictions,
        supports,
        primaryEdge: contradictions[0]?.edge ?? supports[0]?.edge ?? null,
        involvedNodeIds: Array.from(nodeIds),
      });
    }

    allRows.sort((a, b) => STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status]);

    const filtered =
      statusFilter === 'all' ? allRows : allRows.filter((r) => r.status === statusFilter);

    return { rows: filtered, counts: statusCounts };
  }, [nodes, edges, statusFilter]);

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-[#09090B] p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header & Epistemic Filters */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <GitCompare className="h-4 w-4 text-[#3B82F6]" strokeWidth={1.5} />
              <h1 className="text-[18px] font-semibold tracking-tight text-[#FAFAFA]">
                Claim Comparison Matrix
              </h1>
            </div>
            <p className="mt-1 text-[12px] text-[#A1A1AA]">
              Inspect every extracted or seeded Claim with source page provenance, linked evidence, and unresolved gaps.
            </p>
          </div>

          <div className="flex flex-wrap items-center rounded-md border border-white/[0.08] bg-[#0F1117] p-0.5 gap-0.5 self-start">
            {(
              [
                { id: 'all', label: `All (${stats.claimCount})` },
                { id: 'refuted', label: `Refuted (${counts.refuted})` },
                { id: 'contested', label: `Contested (${counts.contested})` },
                { id: 'supported', label: `Supported (${counts.supported})` },
                { id: 'unresolved', label: `Unresolved (${counts.unresolved})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 rounded text-[11.5px] font-medium transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-[#EF4444]/25 bg-[#EF4444]/5 p-3">
            <div className="text-[11px] text-[#FCA5A5]">Refuted Claims</div>
            <div className="mt-1 font-mono text-[20px] font-semibold text-[#FCA5A5] tabular-nums">
              {counts.refuted}
            </div>
          </div>
          <div className="rounded-lg border border-[#F59E0B]/25 bg-[#F59E0B]/5 p-3">
            <div className="text-[11px] text-[#FCD34D]">Contested Claims</div>
            <div className="mt-1 font-mono text-[20px] font-semibold text-[#FCD34D] tabular-nums">
              {counts.contested}
            </div>
          </div>
          <div className="rounded-lg border border-[#22C55E]/25 bg-[#22C55E]/5 p-3">
            <div className="text-[11px] text-[#86EFAC]">Supported Claims</div>
            <div className="mt-1 font-mono text-[20px] font-semibold text-[#86EFAC] tabular-nums">
              {counts.supported}
            </div>
          </div>
          <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-3">
            <div className="text-[11px] text-[#A1A1AA]">Unresolved (No Links)</div>
            <div className="mt-1 font-mono text-[20px] font-semibold text-[#D4D4D8] tabular-nums">
              {counts.unresolved}
            </div>
          </div>
        </div>

        {/* Claim Comparison Cards */}
        {rows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/[0.12] bg-[#0F1117] p-8 text-center space-y-1.5">
            <div className="text-[13px] font-medium text-[#E4E4E7]">
              No claims match the "{statusFilter}" filter.
            </div>
            <p className="text-[11.5px] text-[#71717A]">
              Switch to All or upload a paper to populate additional claims in Relate.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((row) => {
              const meta = STATUS_META[row.status];
              return (
                <div
                  key={row.claim.id}
                  className={`rounded-lg border ${meta.border} bg-[#0F1117] overflow-hidden`}
                >
                  <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#161922] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${meta.badge}`}
                      >
                        {row.status === 'supported' ? (
                          <ShieldCheck className="h-3 w-3" />
                        ) : row.status === 'unresolved' ? (
                          <HelpCircle className="h-3 w-3" />
                        ) : (
                          <AlertOctagon className="h-3 w-3" />
                        )}
                        {meta.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#A1A1AA] truncate">
                        {row.doc.authors} ({row.doc.year}) · p.{row.claim.pageNumber}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAuditClaimInStressTest(row.claim.statement)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#F59E0B]/30 bg-[#F59E0B]/10 hover:bg-[#F59E0B]/20 px-2.5 py-1 font-mono text-[10.5px] text-[#FCD34D] transition-colors cursor-pointer"
                      >
                        <ShieldAlert className="h-3 w-3" strokeWidth={1.5} />
                        <span>Stress-Test</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onFocusRelationOnGraph(row.primaryEdge, row.involvedNodeIds)}
                        className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-[#09090B] hover:border-[#3B82F6] px-2.5 py-1 font-mono text-[10.5px] text-[#60A5FA] transition-colors cursor-pointer"
                      >
                        <Eye className="h-3 w-3" strokeWidth={1.5} />
                        <span>Graph</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                    {/* Left: Claim + Verbatim Source Quote */}
                    <div className="rounded-md border border-white/[0.08] bg-[#09090B] p-3.5 space-y-2">
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#71717A]">
                        <span>SOURCE CLAIM ({row.claim.polarity.toUpperCase()})</span>
                        <span>{row.doc.title.slice(0, 36)}{row.doc.title.length > 36 ? '...' : ''}</span>
                      </div>
                      <div className="text-[13px] font-medium text-[#FAFAFA] leading-snug">
                        {row.claim.title}
                      </div>
                      <blockquote className="border-l-2 border-[#3B82F6]/60 pl-2.5 text-[11.5px] leading-relaxed text-[#A1A1AA]">
                        "{row.claim.verbatimQuote}"
                      </blockquote>
                    </div>

                    {/* Right: Supporting & Contradicting Linked Evidence */}
                    <div className="space-y-2">
                      {row.contradictions.length === 0 && row.supports.length === 0 ? (
                        <div className="rounded-md border border-dashed border-white/[0.1] bg-[#09090B] p-3.5 text-[11.5px] text-[#71717A] leading-relaxed">
                          No supporting or contradicting edges linked in Relate yet. Select this claim in{' '}
                          <strong className="text-[#D4D4D8]">Graph → Inspector</strong> to link evidence.
                        </div>
                      ) : (
                        <>
                          {row.contradictions.map((ev) => (
                            <div
                              key={ev.edge.id}
                              className="rounded-md border border-[#EF4444]/25 bg-[#09090B] p-3 space-y-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                                <span className="text-[#FCA5A5] font-semibold">
                                  CONTRADICTS ({ev.direction === 'incoming' ? 'Refuted by' : 'Challenges'} {ev.otherDoc.authors} {ev.otherDoc.year}, p.{ev.otherClaim.pageNumber})
                                </span>
                                <span className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 text-[#D4D4D8]">
                                  {formatProvenanceLabel(ev.provenance)}
                                </span>
                              </div>
                              <div className="text-[12px] font-medium text-[#FAFAFA]">
                                {ev.otherClaim.title}
                              </div>
                              {ev.edge.rationale && (
                                <p className="text-[11px] text-[#A1A1AA]">{ev.edge.rationale}</p>
                              )}
                            </div>
                          ))}

                          {row.supports.map((ev) => (
                            <div
                              key={ev.edge.id}
                              className="rounded-md border border-[#22C55E]/25 bg-[#09090B] p-3 space-y-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                                <span className="text-[#86EFAC] font-semibold inline-flex items-center gap-1">
                                  <CheckCircle2 className="h-3 w-3" />
                                  SUPPORTS ({ev.direction === 'incoming' ? 'Supported by' : 'Supports'} {ev.otherDoc.authors} {ev.otherDoc.year}, p.{ev.otherClaim.pageNumber})
                                </span>
                                <span className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 text-[#D4D4D8]">
                                  {formatProvenanceLabel(ev.provenance)}
                                </span>
                              </div>
                              <div className="text-[12px] font-medium text-[#FAFAFA]">
                                {ev.otherClaim.title}
                              </div>
                              {ev.edge.rationale && (
                                <p className="text-[11px] text-[#A1A1AA]">{ev.edge.rationale}</p>
                              )}
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
