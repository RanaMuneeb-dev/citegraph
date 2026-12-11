import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  CornerDownLeft,
  Eye,
  HelpCircle,
  Info,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { runClaimStressTest } from '../services/researchAgent';
import {
  formatProvenanceLabel,
  type ClaimNode,
  type DocumentNode,
  type EdgeProvenance,
  type StressTestResult,
} from '../types/graph';

interface StressTestViewProps {
  corpusVersion: number;
  lastIngestedDoc?: { document: DocumentNode; claims: ClaimNode[] } | null;
  externalClaimQuery?: { text: string; seq: number } | null;
  onFocusSubgraphOnGraph: (nodeIds: string[], edgeIds: string[]) => void;
}

const HYPOTHESIS_PRESETS = [
  {
    id: 'hyp-cot-faithful',
    label: 'CoT Faithfulness Claim',
    text: 'CoT provides a faithful interpretable window into model reasoning',
  },
  {
    id: 'hyp-kaplan-scale',
    label: 'Kaplan Parameter Scaling',
    text: 'Compute-optimal scaling favors parameters over tokens (N proportional to C^0.73)',
  },
  {
    id: 'hyp-graphrag-wins',
    label: 'Graph-RAG Multi-Hop Gain',
    text: 'Graph-RAG multi-hop traversal outperforms flat vector RAG on global queries',
  },
];

const VERDICT_STYLES: Record<
  StressTestResult['verdict'],
  {
    badge: string;
    border: string;
    bg: string;
    bar: string;
    label: string;
  }
> = {
  REFUTED: {
    badge: 'border-[#EF4444]/40 bg-[#EF4444]/15 text-[#FCA5A5]',
    border: 'border-[#EF4444]/30',
    bg: 'bg-[#EF4444]/5',
    bar: 'bg-[#EF4444]',
    label: 'REFUTED · INCOMING CONTRADICTION',
  },
  CONTRADICTION: {
    badge: 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FCD34D]',
    border: 'border-[#F59E0B]/30',
    bg: 'bg-[#F59E0B]/5',
    bar: 'bg-[#F59E0B]',
    label: 'CONTRADICTION · ACTIVE DISPUTE',
  },
  SUPPORTED: {
    badge: 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#86EFAC]',
    border: 'border-[#22C55E]/30',
    bg: 'bg-[#22C55E]/5',
    bar: 'bg-[#22C55E]',
    label: 'SUPPORTED · DIRECT GRAPH CONSENSUS',
  },
  INSUFFICIENT_EVIDENCE: {
    badge: 'border-white/[0.16] bg-white/[0.06] text-[#D4D4D8]',
    border: 'border-white/[0.12]',
    bg: 'bg-[#0F1117]',
    bar: 'bg-[#71717A]',
    label: 'INSUFFICIENT DIRECT EVIDENCE',
  },
};

function getProvenanceBadgeStyle(p?: EdgeProvenance): string {
  switch (p) {
    case 'user-authored':
      return 'border-[#3B82F6]/35 bg-[#3B82F6]/10 text-[#93C5FD]';
    case 'gemini-extracted':
      return 'border-[#A855F7]/35 bg-[#A855F7]/10 text-[#D8B4FE]';
    case 'auto-heuristic':
      return 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FCD34D]';
    default:
      return 'border-white/[0.12] bg-white/[0.05] text-[#D4D4D8]';
  }
}

export const StressTestView: React.FC<StressTestViewProps> = ({
  corpusVersion,
  lastIngestedDoc,
  externalClaimQuery,
  onFocusSubgraphOnGraph,
}) => {
  const [hypothesis, setHypothesis] = useState(
    externalClaimQuery?.text || lastIngestedDoc?.claims[0]?.statement || HYPOTHESIS_PRESETS[0].text
  );
  const [result, setResult] = useState<StressTestResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const runTest = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setHypothesis(trimmed);
    setIsRunning(true);
    try {
      const res = await runClaimStressTest(trimmed);
      setResult(res);
    } finally {
      setIsRunning(false);
    }
  };

  useEffect(() => {
    const initial =
      externalClaimQuery?.text || lastIngestedDoc?.claims[0]?.statement || HYPOTHESIS_PRESETS[0].text;
    void runTest(initial);
  }, [corpusVersion, lastIngestedDoc?.document.id, externalClaimQuery?.seq]);

  const style = result ? VERDICT_STYLES[result.verdict] : VERDICT_STYLES.INSUFFICIENT_EVIDENCE;

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-[#09090B] p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#F59E0B]" strokeWidth={1.5} />
              <h1 className="text-[18px] font-semibold tracking-tight text-[#FAFAFA]">
                Claim Stress-Tester & Provenance Audit
              </h1>
            </div>
            <p className="mt-1 text-[12px] text-[#A1A1AA]">
              Verify any claim against explicit Relate Cypher 25 paths, edge provenance, and insufficient-evidence boundaries.
            </p>
          </div>

          {result && result.highlightedNodeIds.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onFocusSubgraphOnGraph(result.highlightedNodeIds, result.highlightedEdgeIds)
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[#3B82F6]/35 bg-[#3B82F6]/10 px-3 py-1.5 text-[11.5px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/20 transition-colors cursor-pointer self-start whitespace-nowrap shrink-0"
            >
              <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Inspect on Graph</span>
            </button>
          )}
        </div>

        {/* Presets + Uploaded Paper Claims + Hypothesis Form */}
        <div className="space-y-2.5">
          {lastIngestedDoc && lastIngestedDoc.claims.length > 0 && (
            <div className="rounded-lg border border-[#3B82F6]/30 bg-[#3B82F6]/5 px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-[#93C5FD] font-semibold">
                  UPLOADED PAPER AUDIT · {lastIngestedDoc.document.authors} ({lastIngestedDoc.document.year})
                </span>
                <span className="text-[#71717A]">
                  {lastIngestedDoc.claims.length} extracted claim(s)
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {lastIngestedDoc.claims.map((claim) => {
                  const active = hypothesis === claim.statement;
                  return (
                    <button
                      key={claim.id}
                      type="button"
                      onClick={() => void runTest(claim.statement)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer text-left ${
                        active
                          ? 'border-[#3B82F6]/60 bg-[#3B82F6]/20 text-[#FAFAFA]'
                          : 'border-white/[0.1] bg-[#09090B] text-[#D4D4D8] hover:border-[#3B82F6]/40 hover:text-[#FAFAFA]'
                      }`}
                    >
                      p.{claim.pageNumber}: {claim.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {HYPOTHESIS_PRESETS.map((preset) => {
              const active = hypothesis === preset.text;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => void runTest(preset.text)}
                  className={`rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#F59E0B]/45 bg-[#F59E0B]/15 text-[#FAFAFA]'
                      : 'border-white/[0.08] bg-[#0F1117] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-white/[0.16]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runTest(hypothesis);
            }}
            className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0F1117] px-3 py-2 focus-within:border-[#3B82F6]/60"
          >
            <input
              type="text"
              value={hypothesis}
              onChange={(e) => setHypothesis(e.target.value)}
              placeholder="Enter any scientific claim or hypothesis to stress-test against Relate..."
              className="flex-1 bg-transparent text-[12.5px] text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isRunning || !hypothesis.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#FAFAFA] px-3 py-1 text-[11.5px] font-semibold text-[#09090B] hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
            >
              <span>{isRunning ? 'Testing...' : 'Stress-Test'}</span>
              <CornerDownLeft className="h-3 w-3" strokeWidth={1.75} />
            </button>
          </form>
        </div>

        {result && (
          <>
            {/* Verdict Summary & Reasoning Card */}
            <div className={`rounded-lg border ${style.border} ${style.bg} p-4 space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {result.verdict === 'SUPPORTED' ? (
                    <ShieldCheck className="h-5 w-5 text-[#86EFAC]" strokeWidth={1.75} />
                  ) : result.verdict === 'INSUFFICIENT_EVIDENCE' ? (
                    <HelpCircle className="h-5 w-5 text-[#A1A1AA]" strokeWidth={1.75} />
                  ) : (
                    <AlertOctagon
                      className={`h-5 w-5 ${
                        result.verdict === 'REFUTED' ? 'text-[#FCA5A5]' : 'text-[#FCD34D]'
                      }`}
                      strokeWidth={1.75}
                    />
                  )}
                  <span
                    className={`font-mono text-[11px] font-semibold rounded border px-2.5 py-0.5 ${style.badge}`}
                  >
                    {style.label}
                  </span>
                </div>

                <div className="flex items-center gap-3 font-mono text-[11.5px]">
                  <span
                    className="text-[#A1A1AA]"
                    title="Structural heuristic index from edge balance — not a statistical probability."
                  >
                    Heuristic Graph Signal:{' '}
                    <strong className="text-[#FAFAFA] tabular-nums">{result.signalStrength}/100</strong>
                  </span>
                  <span className="rounded border border-white/[0.1] bg-[#09090B] px-2 py-0.5 text-[10.5px] text-[#86EFAC] tabular-nums">
                    {result.cypherTrace.executionTimeMs.toFixed(2)} ms
                  </span>
                </div>
              </div>

              <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full ${style.bar} transition-all duration-300`}
                  style={{ width: `${result.signalStrength}%` }}
                />
              </div>

              <p className="text-[12.5px] text-[#E4E4E7] leading-relaxed">{result.summary}</p>

              {/* Anchor Evidence Card */}
              {result.anchorClaim && (
                <div className="rounded-md border border-white/[0.08] bg-[#09090B]/90 px-3 py-2.5 space-y-1 text-[11.5px]">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
                    <span className="text-[#60A5FA]">
                      MATCHED ANCHOR · {result.anchorClaim.document.authors} ({result.anchorClaim.document.year}, p.{result.anchorClaim.claim.pageNumber})
                    </span>
                    <span className="text-[#71717A]">
                      Match score {(result.anchorClaim.similarity * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="text-[#D4D4D8] italic">
                    “{result.anchorClaim.claim.verbatimQuote}”
                  </div>
                </div>
              )}

              {/* Explicit Reasoning & Non-Statistical Caveat */}
              <div className="rounded-md border border-white/[0.08] bg-[#09090B]/70 px-3 py-2.5 space-y-1.5">
                <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#A1A1AA]">
                  <Info className="h-3.5 w-3.5 text-[#3B82F6]" strokeWidth={1.5} />
                  <span>Why This Verdict Was Generated</span>
                </div>
                <ul className="space-y-1 text-[11.5px] text-[#D4D4D8] list-disc pl-4">
                  {result.reasoningSteps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>
                <p className="font-mono text-[10px] text-[#71717A] pt-1 border-t border-white/[0.06]">
                  {result.signalNote}
                </p>
              </div>
            </div>

            {/* Refuting vs Supporting Direct Evidence */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#FCA5A5]">
                    Direct Contradictions · CONTRADICTS
                  </span>
                  <span className="font-mono text-[11px] text-[#FCA5A5] tabular-nums">
                    {result.refutingEvidence.length}
                  </span>
                </div>

                {result.refutingEvidence.length === 0 ? (
                  <div className="rounded-md border border-white/[0.06] bg-[#09090B] p-3 text-[12px] text-[#71717A]">
                    No direct CONTRADICTS edges linked to this claim in Relate.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {result.refutingEvidence.map((item) => (
                      <div
                        key={`ref-${item.claim.id}`}
                        className="rounded-md border border-[#EF4444]/25 bg-[#09090B] p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                          <span className="text-[#FCA5A5] font-semibold">
                            {item.document.authors} ({item.document.year}) · p.{item.claim.pageNumber}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 ${getProvenanceBadgeStyle(item.provenance)}`}
                          >
                            {formatProvenanceLabel(item.provenance ?? 'curated-seed')}
                          </span>
                        </div>
                        <div className="text-[12.5px] font-medium text-[#FAFAFA]">
                          {item.claim.title}
                        </div>
                        {item.graphPath && (
                          <div className="font-mono text-[10px] text-[#71717A]">
                            Path: {item.graphPath}
                          </div>
                        )}
                        <p className="text-[11.5px] text-[#A1A1AA] italic">
                          “{item.claim.verbatimQuote}”
                        </p>
                        {item.edge?.rationale && (
                          <div className="text-[11px] text-[#D4D4D8] border-t border-white/[0.06] pt-1.5">
                            <span className="font-mono text-[10px] text-[#71717A] mr-1">Rationale:</span>
                            {item.edge.rationale}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#86EFAC]">
                    Direct Support · SUPPORTS
                  </span>
                  <span className="font-mono text-[11px] text-[#86EFAC] tabular-nums">
                    {result.supportingEvidence.length}
                  </span>
                </div>

                {result.supportingEvidence.length === 0 ? (
                  <div className="rounded-md border border-white/[0.06] bg-[#09090B] p-3 text-[12px] text-[#71717A]">
                    No direct SUPPORTS edges linked to this claim in Relate.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {result.supportingEvidence.map((item) => (
                      <div
                        key={`sup-${item.claim.id}`}
                        className="rounded-md border border-[#22C55E]/25 bg-[#09090B] p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                          <span className="text-[#86EFAC] font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} />
                            {item.document.authors} ({item.document.year}) · p.{item.claim.pageNumber}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 ${getProvenanceBadgeStyle(item.provenance)}`}
                          >
                            {formatProvenanceLabel(item.provenance ?? 'curated-seed')}
                          </span>
                        </div>
                        <div className="text-[12.5px] font-medium text-[#FAFAFA]">
                          {item.claim.title}
                        </div>
                        {item.graphPath && (
                          <div className="font-mono text-[10px] text-[#71717A]">
                            Path: {item.graphPath}
                          </div>
                        )}
                        <p className="text-[11.5px] text-[#A1A1AA] italic">
                          “{item.claim.verbatimQuote}”
                        </p>
                        {item.edge?.rationale && (
                          <div className="text-[11px] text-[#D4D4D8] border-t border-white/[0.06] pt-1.5">
                            <span className="font-mono text-[10px] text-[#71717A] mr-1">Rationale:</span>
                            {item.edge.rationale}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Indirect Peer Context (only shown when topic-similar claims lack direct edge) */}
            {result.indirectPeerEvidence.length > 0 && (
              <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                    Indirect Topic-Adjacent Claims (No Direct Graph Edge)
                  </span>
                  <span className="font-mono text-[10px] text-[#71717A]">
                    Lexical / vector neighbors only
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {result.indirectPeerEvidence.map((peer) => (
                    <div
                      key={`peer-${peer.claim.id}`}
                      className="rounded-md border border-white/[0.08] bg-[#09090B] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#93C5FD]">
                        <span>
                          {peer.document.authors} ({peer.document.year}) · p.{peer.claim.pageNumber}
                        </span>
                        <span className="text-[#71717A]">{peer.graphPath}</span>
                      </div>
                      <div className="text-[12px] font-medium text-[#E4E4E7]">{peer.claim.title}</div>
                      <p className="text-[11px] text-[#71717A] italic line-clamp-2">
                        “{peer.claim.verbatimQuote}”
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Cascade Impact & Cypher Trace */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-4 space-y-2.5">
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                  Traversed Relate Neighborhood ({result.cascadeImpactNodes.length} Connected Nodes)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.cascadeImpactNodes.length === 0 ? (
                    <span className="text-[11.5px] text-[#71717A]">
                      No downstream multi-hop neighbors linked yet.
                    </span>
                  ) : (
                    result.cascadeImpactNodes.map((node) => (
                      <span
                        key={node.id}
                        className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-[10.5px] ${
                          node.label === 'Document'
                            ? 'border-white/[0.12] bg-[#09090B] text-[#E4E4E7]'
                            : 'border-[#3B82F6]/30 bg-[#3B82F6]/10 text-[#93C5FD]'
                        }`}
                      >
                        <span className="text-[#71717A]">{node.label}</span>
                        <span>
                          {node.label === 'Document'
                            ? `${node.authors} ${node.year}`
                            : node.title.slice(0, 38)}
                        </span>
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-4 space-y-2">
                <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-[#71717A]">
                  <Terminal className="h-3.5 w-3.5 text-[#3B82F6]" strokeWidth={1.5} />
                  <span>Relate Cypher 25 Neighborhood Query ({result.cypherTrace.engine})</span>
                </div>
                <pre className="font-mono text-[10.5px] text-[#93C5FD] whitespace-pre-wrap leading-relaxed">
                  {result.cypherTrace.query}
                </pre>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
