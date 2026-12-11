import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CornerDownLeft,
  Eye,
  GitBranch,
  Info,
  Layers,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import { runRagVsGraphBenchmark } from '../services/researchAgent';
import type { RagVsGraphResult } from '../types/graph';

interface RagBenchmarkViewProps {
  corpusVersion: number;
  onFocusSubgraphOnGraph: (nodeIds: string[], edgeIds: string[]) => void;
  onResetCorpus: () => Promise<void>;
}

interface SuiteRow {
  presetId: string;
  label: string;
  result: RagVsGraphResult;
  typedEdgesCaught: number;
  contradictionsCaught: number;
  flatDocsCount: number;
  graphDocsCount: number;
  latencyMs: number;
}

const BENCHMARK_PRESETS = [
  {
    id: 'bench-cot',
    label: 'CoT Faithfulness Trap',
    query: 'Does Chain-of-Thought provide a faithful interpretable window into model reasoning?',
  },
  {
    id: 'bench-scaling',
    label: 'Kaplan vs Chinchilla',
    query: 'Should compute-optimal LLM scaling favor parameters over training tokens?',
  },
  {
    id: 'bench-graphrag',
    label: 'Long Context vs Graph-RAG',
    query: 'Why does Graph-RAG outperform flat long-context retrieval?',
  },
];

export const RagBenchmarkView: React.FC<RagBenchmarkViewProps> = ({
  corpusVersion,
  onFocusSubgraphOnGraph,
  onResetCorpus,
}) => {
  const [query, setQuery] = useState(BENCHMARK_PRESETS[0].query);
  const [result, setResult] = useState<RagVsGraphResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [suiteRows, setSuiteRows] = useState<SuiteRow[] | null>(null);
  const [isRunningSuite, setIsRunningSuite] = useState(false);
  const [showMethodology, setShowMethodology] = useState(false);

  const executeBenchmark = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setQuery(trimmed);
    setIsRunning(true);
    try {
      const res = await runRagVsGraphBenchmark(trimmed, 3);
      setResult(res);
    } finally {
      setIsRunning(false);
    }
  };

  const runFullSuite = async () => {
    setIsRunningSuite(true);
    try {
      const rows: SuiteRow[] = [];
      for (const preset of BENCHMARK_PRESETS) {
        const res = await runRagVsGraphBenchmark(preset.query, 3);
        const latencyMs = res.relateGraph.traces.reduce((acc, t) => acc + t.executionTimeMs, 0);
        const typedEdgesCaught =
          res.relateGraph.contradictions.length + res.relateGraph.supportEdges.length;
        rows.push({
          presetId: preset.id,
          label: preset.label,
          result: res,
          typedEdgesCaught,
          contradictionsCaught: res.relateGraph.contradictions.length,
          flatDocsCount: res.flatTopK.matchedDocIds.length,
          graphDocsCount: res.relateGraph.matchedDocs.length,
          latencyMs,
        });
      }
      setSuiteRows(rows);
      if (rows[0]) {
        setQuery(rows[0].result.query);
        setResult(rows[0].result);
      }
    } finally {
      setIsRunningSuite(false);
    }
  };

  useEffect(() => {
    setSuiteRows(null);
    void executeBenchmark(BENCHMARK_PRESETS[0].query);
  }, [corpusVersion]);

  const primaryTrace = result?.relateGraph.traces[0];
  const totalRelateMs =
    result?.relateGraph.traces.reduce((acc, t) => acc + t.executionTimeMs, 0) ?? 0;

  const suiteTotalEdges = suiteRows?.reduce((sum, r) => sum + r.typedEdgesCaught, 0) ?? 0;
  const suiteTotalContras = suiteRows?.reduce((sum, r) => sum + r.contradictionsCaught, 0) ?? 0;
  const suiteFlatDocs = suiteRows?.reduce((sum, r) => sum + r.flatDocsCount, 0) ?? 0;
  const suiteGraphDocs = suiteRows?.reduce((sum, r) => sum + r.graphDocsCount, 0) ?? 0;
  const suiteTotalMs = suiteRows?.reduce((sum, r) => sum + r.latencyMs, 0) ?? 0;

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-[#09090B] p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-[#3B82F6]" strokeWidth={1.5} />
              <h1 className="text-[18px] font-semibold tracking-tight text-[#FAFAFA]">
                Flat RAG vs. Relate 6-Hop Cypher
              </h1>
            </div>
            <p className="mt-1 text-[12px] text-[#A1A1AA]">
              Measured comparison on the active Relate corpus: flat top-3 chunk similarity vs. multi-hop Cypher 25 traversal.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start">
            <button
              type="button"
              onClick={async () => {
                await onResetCorpus();
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#0F1117] px-2.5 py-1.5 text-[11.5px] font-medium text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-white/[0.2] transition-colors cursor-pointer whitespace-nowrap"
              title="Reset Relate store to baseline 6-paper corpus and re-run"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Reset & Re-run</span>
            </button>

            {result && (
              <button
                type="button"
                onClick={() =>
                  onFocusSubgraphOnGraph(
                    result.relateGraph.highlightedNodeIds,
                    result.relateGraph.highlightedEdgeIds
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#3B82F6]/35 bg-[#3B82F6]/10 px-3 py-1.5 text-[11.5px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Focus Subgraph on Graph</span>
              </button>
            )}
          </div>
        </div>

        {/* Presets + Run All + Custom Query */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {BENCHMARK_PRESETS.map((preset) => {
                const active = query === preset.query;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => void executeBenchmark(preset.query)}
                    className={`rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[#3B82F6]/45 bg-[#3B82F6]/15 text-[#FAFAFA]'
                        : 'border-white/[0.08] bg-[#0F1117] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-white/[0.16]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={isRunningSuite}
              onClick={() => void runFullSuite()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#22C55E]/35 bg-[#22C55E]/10 px-3 py-1 text-[11.5px] font-semibold text-[#86EFAC] hover:bg-[#22C55E]/20 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <BarChart3 className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{isRunningSuite ? 'Running 3-Query Suite...' : 'Run All 3 Benchmarks'}</span>
            </button>
          </div>

          {suiteRows && (
            <div className="rounded-lg border border-[#22C55E]/30 bg-[#0F1117] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#86EFAC]" strokeWidth={1.75} />
                  <span className="text-[12.5px] font-semibold text-[#FAFAFA]">
                    3-Query Measured Benchmark Scorecard
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
                  <span className="rounded border border-[#EF4444]/35 bg-[#EF4444]/10 px-2 py-0.5 text-[#FCA5A5] tabular-nums">
                    Flat RAG: {suiteFlatDocs}/{suiteGraphDocs} papers · 0/{suiteTotalEdges} typed edges
                  </span>
                  <span className="rounded border border-[#22C55E]/35 bg-[#22C55E]/10 px-2 py-0.5 text-[#86EFAC] tabular-nums">
                    Relate Cypher 25: {suiteGraphDocs}/{suiteGraphDocs} papers · {suiteTotalEdges}/{suiteTotalEdges} edges ({suiteTotalContras} contradictions) · {suiteTotalMs.toFixed(2)} ms
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {suiteRows.map((row) => {
                  const selected = query === row.result.query;
                  return (
                    <button
                      key={row.presetId}
                      type="button"
                      onClick={() => {
                        setQuery(row.result.query);
                        setResult(row.result);
                      }}
                      className={`text-left rounded-md border p-2.5 transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#3B82F6]/50 bg-[#161922]'
                          : 'border-white/[0.08] bg-[#09090B] hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="text-[11.5px] font-semibold text-[#FAFAFA]">{row.label}</div>
                      <div className="mt-1.5 space-y-0.5 font-mono text-[10.5px]">
                        <div className="text-[#FCA5A5]">
                          Flat: {row.flatDocsCount}/{row.graphDocsCount} docs · 0 edges
                        </div>
                        <div className="text-[#86EFAC]">
                          Relate: {row.typedEdgesCaught} edges · {row.latencyMs.toFixed(1)} ms
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executeBenchmark(query);
            }}
            className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0F1117] px-3 py-2 focus-within:border-[#3B82F6]/60"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter any research question to benchmark Flat Top-3 vs Relate Graph..."
              className="flex-1 bg-transparent text-[12.5px] text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isRunning || !query.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#FAFAFA] px-3 py-1 text-[11.5px] font-semibold text-[#09090B] hover:bg-white disabled:opacity-40 transition-colors cursor-pointer"
            >
              <span>{isRunning ? 'Running...' : 'Run Benchmark'}</span>
              <CornerDownLeft className="h-3 w-3" strokeWidth={1.75} />
            </button>
          </form>
        </div>

        {/* Measured Metrics Strip */}
        {result && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-3">
              <div className="text-[11px] text-[#A1A1AA]">Source Paper Coverage</div>
              <div className="mt-1 flex items-baseline gap-2 font-mono">
                <span className="text-[18px] font-semibold text-[#FCA5A5] tabular-nums">
                  {result.flatTopK.relevantDocCoveragePct}%
                </span>
                <span className="text-[11px] text-[#71717A]">vs</span>
                <span className="text-[18px] font-semibold text-[#86EFAC] tabular-nums">
                  {result.relateGraph.docCoveragePct}%
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#71717A]">
                Flat {result.flatTopK.matchedDocIds.length} doc(s) vs Relate {result.relateGraph.matchedDocs.length} doc(s)
              </div>
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-3">
              <div className="text-[11px] text-[#A1A1AA]">Typed Relationships Surfaced</div>
              <div className="mt-1 flex items-baseline gap-2 font-mono">
                <span className="text-[18px] font-semibold text-[#FCA5A5] tabular-nums">0</span>
                <span className="text-[11px] text-[#71717A]">vs</span>
                <span className="text-[18px] font-semibold text-[#86EFAC] tabular-nums">
                  {result.relateGraph.contradictions.length + result.relateGraph.supportEdges.length}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#71717A]">
                {result.relateGraph.contradictions.length} CONTRADICTS · {result.relateGraph.supportEdges.length} SUPPORTS
              </div>
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-3">
              <div className="text-[11px] text-[#A1A1AA]">Claims Discovered</div>
              <div className="mt-1 flex items-baseline gap-2 font-mono">
                <span className="text-[18px] font-semibold text-[#D4D4D8] tabular-nums">
                  {result.flatTopK.claimsSurfaced}
                </span>
                <span className="text-[11px] text-[#71717A]">vs</span>
                <span className="text-[18px] font-semibold text-[#60A5FA] tabular-nums">
                  {result.relateGraph.matchedClaims.length}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#71717A]">
                Chunk-local vs multi-hop Cypher
              </div>
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] p-3">
              <div className="text-[11px] text-[#A1A1AA]">Measured Latency (ms)</div>
              <div className="mt-1 flex items-baseline gap-2 font-mono">
                <span className="text-[15px] font-semibold text-[#D4D4D8] tabular-nums">
                  {result.flatTopK.executionTimeMs.toFixed(1)}
                </span>
                <span className="text-[11px] text-[#71717A]">vs</span>
                <span className="text-[18px] font-semibold text-[#FAFAFA] tabular-nums">
                  {totalRelateMs.toFixed(2)} ms
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#71717A]">
                Scoring: {result.flatTopK.scoringMethod}
              </div>
            </div>
          </div>
        )}

        {/* Side-by-Side Comparison */}
        {result && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: Flat Top-K RAG */}
            <div className="rounded-lg border border-[#EF4444]/25 bg-[#0F1117] flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.08] bg-[#161922] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#FCA5A5]" strokeWidth={1.5} />
                  <span className="text-[12.5px] font-semibold text-[#FAFAFA]">
                    Flat Top-3 Chunk RAG
                  </span>
                </div>
                <span className="font-mono text-[10px] rounded border border-[#EF4444]/35 bg-[#EF4444]/10 px-2 py-0.5 text-[#FCA5A5]">
                  0 GRAPH EDGES
                </span>
              </div>

              <div className="p-4 space-y-3 flex-1">
                <div className="rounded-md border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-[#FCA5A5] shrink-0 mt-0.5" strokeWidth={1.75} />
                  <div className="text-[11.5px] text-[#FECACA] leading-relaxed">
                    {result.flatTopK.missedContradictions.length > 0 || result.flatTopK.graphOnlyDocIds.length > 0 ? (
                      <>
                        Flat retrieval missed{' '}
                        <strong>{result.flatTopK.missedContradictions.length} contradiction link(s)</strong>{' '}
                        and <strong>{result.flatTopK.graphOnlyDocIds.length} graph-connected paper(s)</strong>{' '}
                        outside raw top-3 chunk hits.
                      </>
                    ) : (
                      <>Returned top-3 isolated chunks with no typed cross-paper stance edges.</>
                    )}
                  </div>
                </div>

                <div className="text-[11px] font-mono uppercase tracking-wider text-[#71717A]">
                  Isolated Chunks Returned ({result.flatTopK.chunks.length})
                </div>

                <div className="space-y-2">
                  {result.flatTopK.chunks.map((hit, idx) => (
                    <div
                      key={hit.chunk.id}
                      className="rounded-md border border-white/[0.08] bg-[#09090B] p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#E4E4E7] font-semibold">
                          #{idx + 1} · {hit.document.authors} ({hit.document.year}) · p.{hit.chunk.pageNumber}
                        </span>
                        <span className="text-[#71717A]">sim {hit.score.toFixed(2)}</span>
                      </div>
                      <p className="mt-1.5 text-[11.5px] text-[#A1A1AA] leading-relaxed">
                        {hit.chunk.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Relate 6-Hop Cypher 25 */}
            <div className="rounded-lg border border-[#22C55E]/25 bg-[#0F1117] flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-white/[0.08] bg-[#161922] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#86EFAC]" strokeWidth={1.5} />
                  <span className="text-[12.5px] font-semibold text-[#FAFAFA]">
                    Relate 6-Hop Cypher 25
                  </span>
                </div>
                <span className="font-mono text-[10px] rounded border border-[#22C55E]/35 bg-[#22C55E]/10 px-2 py-0.5 text-[#86EFAC] tabular-nums">
                  {totalRelateMs.toFixed(2)} MS
                </span>
              </div>

              <div className="p-4 space-y-3 flex-1">
                <div className="rounded-md border border-[#22C55E]/30 bg-[#22C55E]/10 px-3 py-2 flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#86EFAC] shrink-0 mt-0.5" strokeWidth={1.75} />
                  <div className="text-[11.5px] text-[#DCFCE7] leading-relaxed">
                    Traversed <strong>{result.relateGraph.matchedDocs.length} paper(s)</strong> and{' '}
                    <strong>{result.relateGraph.matchedClaims.length} claim(s)</strong>, surfacing{' '}
                    <strong>{result.relateGraph.contradictions.length} CONTRADICTS</strong> and{' '}
                    <strong>{result.relateGraph.supportEdges.length} SUPPORTS</strong> links.
                  </div>
                </div>

                {result.relateGraph.contradictions.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#FCA5A5]">
                      Cross-Paper Contradictions Exposed
                    </div>
                    {result.relateGraph.contradictions.map((pair) => (
                      <div
                        key={pair.edge.id}
                        className="rounded-md border border-[#EF4444]/25 bg-[#09090B] p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                          <span className="text-[#FCA5A5] font-semibold">
                            {pair.sourceDoc.authors} ({pair.sourceDoc.year}, p.{pair.sourceClaim.pageNumber})
                          </span>
                          <span className="rounded bg-[#EF4444]/15 px-1.5 py-0.5 text-[9.5px] text-[#FCA5A5]">
                            CONTRADICTS
                          </span>
                          <span className="text-[#93C5FD] font-semibold">
                            {pair.targetDoc.authors} ({pair.targetDoc.year}, p.{pair.targetClaim.pageNumber})
                          </span>
                        </div>
                        <p className="text-[11.5px] text-[#E4E4E7] leading-relaxed">
                          <strong>Refutes:</strong> {pair.sourceClaim.title} — vs.{' '}
                          <span className="text-[#A1A1AA]">{pair.targetClaim.title}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {result.relateGraph.supportEdges.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#86EFAC]">
                      Corroborating Graph Edges ({result.relateGraph.supportEdges.length})
                    </div>
                    {result.relateGraph.supportEdges.slice(0, 2).map((edge) => (
                      <div
                        key={edge.id}
                        className="rounded-md border border-[#22C55E]/25 bg-[#09090B] px-3 py-2 text-[11.5px] text-[#D4D4D8]"
                      >
                        <span className="font-mono text-[10px] text-[#86EFAC] mr-1.5">SUPPORTS</span>
                        {edge.rationale}
                      </div>
                    ))}
                  </div>
                )}

                {primaryTrace && (
                  <div className="rounded-md border border-white/[0.08] bg-[#09090B] p-3">
                    <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-[#71717A] mb-1.5">
                      <Terminal className="h-3 w-3 text-[#3B82F6]" strokeWidth={1.5} />
                      <span>Executed Cypher 25 ({primaryTrace.engine})</span>
                    </div>
                    <pre className="font-mono text-[10.5px] text-[#93C5FD] whitespace-pre-wrap leading-relaxed">
                      {primaryTrace.query}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Benchmark Methodology & Honest Limitations */}
        {result && (
          <div className="rounded-lg border border-white/[0.08] bg-[#0F1117] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMethodology((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 font-mono text-[11px] text-[#A1A1AA]">
                <Info className="h-3.5 w-3.5 text-[#3B82F6]" strokeWidth={1.5} />
                <span>
                  Methodology, Corpus Provenance ({result.corpusStats.curatedEdges} curated /{' '}
                  {result.corpusStats.autoOrUserEdges} auto or user links) & Limitations
                </span>
              </span>
              {showMethodology ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#71717A]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#71717A]" />
              )}
            </button>

            {showMethodology && (
              <div className="px-4 pb-4 pt-2 border-t border-white/[0.06] grid grid-cols-1 md:grid-cols-2 gap-4 text-[11.5px] text-[#A1A1AA] leading-relaxed">
                <div className="space-y-1.5">
                  <div className="font-semibold text-[#E4E4E7]">How Each Pipeline Runs</div>
                  <p>
                    <strong className="text-[#FAFAFA]">Flat Top-3 Baseline:</strong> Ranks all{' '}
                    {result.corpusStats.totalChunks} chunks in the active corpus using{' '}
                    <code className="font-mono text-[#E4E4E7]">{result.flatTopK.scoringMethod}</code>{' '}
                    and returns the top 3 chunks without traversing Claim or relationship edges.
                  </p>
                  <p>
                    <strong className="text-[#FAFAFA]">Relate 6-Hop Cypher 25:</strong> Uses the same top-3 seed chunks, then runs real{' '}
                    <code className="font-mono text-[#93C5FD]">OPTIONAL MATCH</code> and 6-hop{' '}
                    <code className="font-mono text-[#93C5FD]">CONTRADICTS</code> Cypher queries inside{' '}
                    <code className="font-mono text-[#FAFAFA]">@relate/relate-wasm</code>.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="font-semibold text-[#E4E4E7]">Metric Definitions & Limitations</div>
                  <p>
                    <strong className="text-[#FAFAFA]">Source Paper Coverage:</strong> Share of unique union papers (Flat ∪ Graph) retrieved by each method.
                  </p>
                  <p>
                    <strong className="text-[#FAFAFA]">Seeded Data Disclosure:</strong> Active corpus has{' '}
                    {result.corpusStats.totalDocs} papers, {result.corpusStats.curatedEdges} manually curated semantic edges, and{' '}
                    {result.corpusStats.autoOrUserEdges} auto-extracted/user-authored edges. Because the seeded corpus is small (6 papers), results illustrate structural graph recall rather than large-scale IR generalization.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
