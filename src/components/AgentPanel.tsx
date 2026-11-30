import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownLeft,
  Download,
  Eye,
  Info,
  Play,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { PRESET_INVESTIGATIONS } from '../data/sampleCorpus';
import { relateEngine } from '../services/relateEngine';
import type {
  AgentMessage,
  CypherExecutionResult,
  CypherTrace,
  GraphEdge,
  GraphNode,
  SelectedItem,
} from '../types/graph';
import { InspectorDrawer } from './InspectorDrawer';

export type StudioTab = 'agent' | 'inspector' | 'cypher';

interface AgentPanelProps {
  activeTab: StudioTab;
  onChangeTab: (tab: StudioTab) => void;
  messages: AgentMessage[];
  selectedItem: SelectedItem;
  allNodes: GraphNode[];
  allEdges: GraphEdge[];
  isBusy: boolean;
  hasApiKey: boolean;
  onSendQuery: (query: string) => void;
  onHighlightTrace: (nodeIds: string[], edgeIds: string[]) => void;
  onSelectCitationNode: (nodeId: string) => void;
  onCloseInspector: () => void;
  onSelectNode: (node: GraphNode) => void;
  onDeleteDocument: (docId: string) => void;
  onFocusNeighborhood: (nodeId: string) => void;
  onAskAgentAboutNode: (node: GraphNode) => void;
  onAddClaim: (params: {
    documentId: string;
    title: string;
    statement: string;
    verbatimQuote: string;
    pageNumber: number;
    polarity: 'positive' | 'negative' | 'comparative';
  }) => Promise<void>;
  onCreateClaimLink: (params: {
    sourceClaimId: string;
    targetClaimId: string;
    type: 'SUPPORTS' | 'CONTRADICTS';
    rationale: string;
  }) => Promise<void>;
}

const CYPHER_PRESETS = [
  {
    label: 'Contradictions',
    query: `MATCH (d1:Document)-[:HAS_CHUNK]->(c1:Chunk)-[:ASSERTS]->(cl1:Claim)-[r:CONTRADICTS]->(cl2:Claim)<-[:ASSERTS]-(c2:Chunk)<-[:HAS_CHUNK]-(d2:Document)\nRETURN d1.authors AS Challenger, cl1.title AS ClaimA, d2.authors AS Target, cl2.title AS ClaimB`,
  },
  {
    label: 'Support Chains',
    query: `MATCH (d1:Document)-[:HAS_CHUNK]->(:Chunk)-[:ASSERTS]->(cl1:Claim)-[:SUPPORTS]->(cl2:Claim)<-[:ASSERTS]-(:Chunk)<-[:HAS_CHUNK]-(d2:Document)\nRETURN d1.authors AS SupportingPaper, cl1.title AS Evidence, d2.authors AS TargetPaper, cl2.title AS TargetClaim`,
  },
  {
    label: 'Concept Hubs',
    query: `MATCH (d:Document)-[:HAS_CHUNK]->(c:Chunk)-[:MENTIONS]->(concept:Concept)\nRETURN concept.title AS Concept, d.authors AS Paper, c.pageNumber AS Page`,
  },
  {
    label: 'Citations',
    query: `MATCH (d1:Document)-[r:CITES]->(d2:Document)\nRETURN d1.authors AS CitingPaper, d1.year AS Year, d2.authors AS CitedPaper, r.rationale AS Rationale`,
  },
];

function renderInlineParts(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, pIdx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      const inner = part.slice(2, -2);
      return (
        <strong key={pIdx} className="font-semibold text-[#FAFAFA]">
          {renderInlineParts(inner)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      const code = part.slice(1, -1);
      const isContra = code === 'CONTRADICTS';
      const isSupp = code === 'SUPPORTS';
      return (
        <code
          key={pIdx}
          className={`font-mono text-[10.5px] rounded px-1.5 py-0.5 border ${
            isContra
              ? 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#FCA5A5]'
              : isSupp
                ? 'bg-[#22C55E]/10 border-[#22C55E]/30 text-[#86EFAC]'
                : 'bg-[#161922] border-white/[0.08] text-[#E4E4E7]'
          }`}
        >
          {code}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={pIdx} className="italic text-[#E4E4E7]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={pIdx}>{part}</React.Fragment>;
  });
}

function renderFormattedText(content: string): React.ReactNode {
  const lines = content.split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} className="h-2" />;

    if (trimmed.startsWith('### ')) {
      return (
        <h4
          key={idx}
          className="text-[13px] font-semibold text-[#FAFAFA] mt-1 mb-2 tracking-tight"
        >
          {renderInlineParts(trimmed.slice(4))}
        </h4>
      );
    }

    const isSubBullet = trimmed.startsWith('- ');
    const isNumbered = /^\d+\.\s/.test(trimmed);

    if (isSubBullet) {
      const body = trimmed.slice(2);
      const isChallenging = body.startsWith('**Challenging Claim**');
      const isDisputed = body.startsWith('**Disputed Claim**');
      const borderClass = isChallenging
        ? 'border-l-[#EF4444] bg-[#EF4444]/5'
        : isDisputed
          ? 'border-l-[#3B82F6] bg-[#3B82F6]/5'
          : 'border-l-white/[0.2] bg-white/[0.03]';

      return (
        <div
          key={idx}
          className={`text-[12px] leading-[1.55] text-[#D4D4D8] px-3 py-2 rounded-r-md border-l-2 ${borderClass} my-1.5`}
        >
          {renderInlineParts(body)}
        </div>
      );
    }

    return (
      <p
        key={idx}
        className={`text-[12.5px] leading-[1.6] text-[#D4D4D8] ${
          isNumbered ? 'mt-3 mb-1' : 'my-1'
        }`}
      >
        {renderInlineParts(trimmed)}
      </p>
    );
  });
}

const CYPHER_KEYWORDS = new Set([
  'MATCH',
  'OPTIONAL',
  'WHERE',
  'RETURN',
  'IN',
  'AS',
  'AND',
  'OR',
  'CREATE',
  'COUNT',
]);

function renderHighlightedCypher(query: string): React.ReactNode {
  const tokens = query.split(/(\b[A-Z]+\b|:[A-Za-z0-9_]+|\$[A-Za-z0-9_]+)/g);
  return tokens.map((tok, idx) => {
    if (CYPHER_KEYWORDS.has(tok)) {
      return (
        <span key={idx} className="text-[#60A5FA] font-semibold">
          {tok}
        </span>
      );
    }
    if (tok.startsWith(':')) {
      return (
        <span key={idx} className="text-[#FCD34D]">
          {tok}
        </span>
      );
    }
    if (tok.startsWith('$')) {
      return (
        <span key={idx} className="text-[#86EFAC]">
          {tok}
        </span>
      );
    }
    return <React.Fragment key={idx}>{tok}</React.Fragment>;
  });
}

const CypherTraceAccordion: React.FC<{
  traces: CypherTrace[];
  onHighlightTrace: (nodeIds: string[], edgeIds: string[]) => void;
}> = ({ traces, onHighlightTrace }) => {
  const [open, setOpen] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const totalLatency = traces.reduce((sum, t) => sum + t.executionTimeMs, 0);
  const allNodes = Array.from(new Set(traces.flatMap((t) => t.traversedNodes)));
  const allEdges = Array.from(new Set(traces.flatMap((t) => t.traversedEdges)));

  const handleCopyCypher = async (query: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(query);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="mt-3 rounded-md border border-white/[0.08] bg-[#09090B] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="flex items-center gap-1.5 text-[11px] font-medium text-[#E4E4E7] cursor-pointer"
        >
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.5} />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.5} />
          )}
          <span>Live Cypher & Traversal Trace</span>
        </button>

        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="rounded border border-[#22C55E]/30 bg-[#22C55E]/10 px-1.5 py-0.5 text-[#86EFAC] font-medium tabular-nums">
            {totalLatency.toFixed(2)} ms
          </span>
          <button
            type="button"
            onClick={() => onHighlightTrace(allNodes, allEdges)}
            className="inline-flex items-center gap-1 rounded border border-white/[0.08] bg-[#161922] px-2 py-0.5 text-[#60A5FA] hover:border-[#3B82F6] cursor-pointer"
            title="Highlight traversed nodes and edges on graph"
          >
            <Eye className="h-3 w-3" strokeWidth={1.5} />
            <span>Focus</span>
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-white/[0.08] p-3 space-y-2.5">
          {traces.map((trace, i) => (
            <div key={i} className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[10px] text-[#A1A1AA]">
                <span>
                  Query #{i + 1} · {trace.engine} ({trace.persistenceMode})
                </span>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums">
                    {trace.executionTimeMs.toFixed(2)} ms · {trace.traversedNodes.length}N /{' '}
                    {trace.traversedEdges.length}E
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCypher(trace.query, i)}
                    className="inline-flex items-center gap-1 text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
                    title="Copy Cypher query"
                  >
                    {copiedIdx === i ? (
                      <Check className="h-3 w-3 text-[#22C55E]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>
              </div>
              <pre className="overflow-x-auto rounded border border-white/[0.08] bg-[#0F1117] p-2.5 font-mono text-[10.5px] leading-relaxed text-[#E4E4E7]">
                {renderHighlightedCypher(trace.query)}
              </pre>
              {trace.params && (
                <div className="font-mono text-[10px] text-[#71717A] truncate">
                  params: {JSON.stringify(trace.params)}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const AgentPanel: React.FC<AgentPanelProps> = ({
  activeTab,
  onChangeTab,
  messages,
  selectedItem,
  allNodes,
  allEdges,
  isBusy,
  hasApiKey,
  onSendQuery,
  onHighlightTrace,
  onSelectCitationNode,
  onCloseInspector,
  onSelectNode,
  onDeleteDocument,
  onFocusNeighborhood,
  onAskAgentAboutNode,
  onAddClaim,
  onCreateClaimLink,
}) => {
  const [input, setInput] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const [cypherQuery, setCypherQuery] = useState(CYPHER_PRESETS[0].query);
  const [cypherResult, setCypherResult] = useState<CypherExecutionResult | null>(null);
  const [runningCypher, setRunningCypher] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeTab === 'agent') {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isBusy, activeTab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isBusy) return;
    setInput('');
    onSendQuery(trimmed);
  };

  const handleRunRawCypher = async (queryOverride?: string) => {
    const q = (queryOverride ?? cypherQuery).trim();
    if (!q || runningCypher) return;
    setRunningCypher(true);
    try {
      const res = await relateEngine.executeCypher(q);
      setCypherResult(res);
      if (res.traversedNodes.length > 0 || res.traversedEdges.length > 0) {
        onHighlightTrace(res.traversedNodes, res.traversedEdges);
      }
    } finally {
      setRunningCypher(false);
    }
  };

  const handleCopyAnswer = async (msg: AgentMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      window.setTimeout(() => setCopiedMsgId(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCopyJson = async () => {
    if (!cypherResult) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(cypherResult.records, null, 2));
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleExportBrief = () => {
    if (messages.length === 0) return;
    const sections: string[] = [
      '# CiteGraph Research Brief',
      `_Exported ${new Date().toLocaleString()}_`,
      '',
    ];
    for (const msg of messages) {
      if (msg.role === 'user') {
        sections.push(`## Query: ${msg.content}`, '');
      } else {
        sections.push(msg.content, '');
        if (msg.citations && msg.citations.length > 0) {
          sections.push('### Verified Sources');
          msg.citations.forEach((c) => {
            sections.push(`- **${c.authors} (${c.year}, p.${c.pageNumber})**: "${c.quote}"`);
          });
          sections.push('');
        }
        if (msg.traces && msg.traces.length > 0) {
          sections.push('### Cypher 25 Traces');
          msg.traces.forEach((t) => {
            sections.push(`- ${t.executionTimeMs.toFixed(2)} ms (${t.engine})\n\`\`\`cypher\n${t.query}\n\`\`\``);
          });
          sections.push('');
        }
      }
    }
    const blob = new Blob([sections.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `citegraph-brief-${new Date().toISOString().slice(0, 10)}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside className="w-[392px] shrink-0 h-full border-l border-white/[0.08] bg-[#0F1117] flex flex-col overflow-hidden">
      {/* Studio Header + 3 Tabs */}
      <div className="px-3.5 py-2.5 border-b border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[12.5px] font-semibold text-[#FAFAFA]">Research Studio</div>
            <div className="font-mono text-[10px] text-[#71717A]">
              {hasApiKey
                ? 'Gemini 3.8 Flash + Relate Graph-RAG'
                : 'Local-First Graph-RAG Engine'}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleExportBrief}
                className="inline-flex items-center gap-1 rounded border border-white/[0.08] bg-[#09090B] hover:border-white/[0.18] px-2 py-0.5 font-mono text-[9.5px] text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
                title="Download synthesis & Cypher traces as Markdown brief"
              >
                <Download className="h-3 w-3" strokeWidth={1.5} />
                <span>Brief .md</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1 rounded border border-white/[0.08] bg-[#09090B] px-1.5 py-0.5 font-mono text-[9.5px] text-[#86EFAC]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
              CYPHER 25
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 rounded-md border border-white/[0.08] bg-[#09090B] p-0.5 gap-0.5">
          <button
            type="button"
            onClick={() => onChangeTab('agent')}
            className={`py-1 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'agent'
                ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
                : 'text-[#A1A1AA] border border-transparent hover:text-[#FAFAFA]'
            }`}
          >
            <Sparkles className="h-3 w-3" strokeWidth={1.5} />
            <span>Synthesis</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('inspector')}
            className={`py-1 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'inspector'
                ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
                : 'text-[#A1A1AA] border border-transparent hover:text-[#FAFAFA]'
            }`}
          >
            <Info className="h-3 w-3" strokeWidth={1.5} />
            <span>Inspector</span>
            {selectedItem && (
              <span className="h-1.5 w-1.5 rounded-full bg-[#3B82F6]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('cypher')}
            className={`py-1 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'cypher'
                ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
                : 'text-[#A1A1AA] border border-transparent hover:text-[#FAFAFA]'
            }`}
          >
            <Terminal className="h-3 w-3" strokeWidth={1.5} />
            <span>Cypher</span>
          </button>
        </div>
      </div>

      {activeTab === 'agent' && (
        <>
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
            {messages.length === 0 && (
              <div className="space-y-3.5">
                <div className="rounded-md border border-white/[0.08] bg-[#09090B] p-3.5">
                  <div className="text-[12px] font-semibold text-[#FAFAFA] mb-1">
                    Multi-Hop Literature Synthesis
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-[#A1A1AA]">
                    Ask across all indexed papers. Answers execute real Cypher 25 traversals in Relate WASM, expose query latency, and cite exact page numbers.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#71717A]">
                    Investigations
                  </div>
                  {PRESET_INVESTIGATIONS.map((preset, idx) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() => onSendQuery(preset.query)}
                      className="group w-full text-left rounded-md border border-white/[0.08] bg-[#161922]/70 hover:bg-[#161922] hover:border-[#3B82F6]/60 px-3 py-2 text-[11.5px] font-medium text-[#FAFAFA] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-[#71717A] group-hover:text-[#60A5FA]">
                          0{idx + 1}
                        </span>
                        <span>{preset.label}</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#71717A] group-hover:text-[#FAFAFA]" strokeWidth={1.5} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={
                  msg.role === 'user'
                    ? 'rounded-md border border-white/[0.12] bg-[#161922] px-3 py-2 text-[12px] font-medium text-[#FAFAFA]'
                    : 'rounded-md border border-white/[0.08] bg-[#09090B]/80 p-3'
                }
              >
                {msg.role === 'user' ? (
                  <div>{msg.content}</div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between mb-2 font-mono text-[9.5px] text-[#71717A]">
                      <span className="rounded border border-white/[0.08] bg-[#161922] px-1.5 py-0.5 text-[#E4E4E7]">
                        {msg.mode === 'gemini' ? 'GEMINI + RELATE' : 'GRAPH-RAG ENGINE'}
                      </span>
                      <div className="flex items-center gap-2">
                        <span>{msg.timestamp}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyAnswer(msg)}
                          className="inline-flex items-center gap-1 text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
                          title="Copy synthesis"
                        >
                          {copiedMsgId === msg.id ? (
                            <Check className="h-3 w-3 text-[#22C55E]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>{renderFormattedText(msg.content)}</div>

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-white/[0.08]">
                        <div className="inline-flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-[0.07em] text-[#71717A] mb-1.5">
                          <BookMarked className="h-3 w-3" strokeWidth={1.5} />
                          <span>Verified Sources</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.citations.map((cit, idx) => (
                            <button
                              key={`${cit.chunkId}-${idx}`}
                              type="button"
                              onClick={() => onSelectCitationNode(cit.claimId ?? cit.chunkId)}
                              className="inline-flex items-center gap-1 rounded border border-white/[0.08] bg-[#161922] hover:border-[#3B82F6] px-2 py-0.5 font-mono text-[10px] text-[#E4E4E7] transition-colors cursor-pointer"
                              title={cit.quote}
                            >
                              <span>
                                {cit.authors.split(' ')[0]} {cit.year}
                              </span>
                              <span className="text-[#71717A]">p.{cit.pageNumber}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {msg.traces && msg.traces.length > 0 && (
                      <CypherTraceAccordion
                        traces={msg.traces}
                        onHighlightTrace={onHighlightTrace}
                      />
                    )}
                  </div>
                )}
              </div>
            ))}

            {isBusy && (
              <div className="font-mono text-[11px] text-[#A1A1AA]">
                Traversing Relate graph...
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={handleSubmit} className="p-3 border-t border-white/[0.08] bg-[#0F1117]">
            <div className="flex items-center gap-2 rounded-md border border-white/[0.08] bg-[#09090B] px-3 py-1.5 focus-within:border-[#3B82F6]">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask across papers, claims, or contradictions..."
                disabled={isBusy}
                className="flex-1 bg-transparent text-[12px] text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isBusy || !input.trim()}
                className="inline-flex items-center justify-center rounded bg-[#FAFAFA] px-2 py-1 text-[11px] font-semibold text-[#09090B] disabled:opacity-40 cursor-pointer"
                title="Run Graph-RAG query"
              >
                <CornerDownLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </form>
        </>
      )}

      {activeTab === 'inspector' && (
        <InspectorDrawer
          selectedItem={selectedItem}
          allNodes={allNodes}
          allEdges={allEdges}
          onClose={onCloseInspector}
          onSelectNode={onSelectNode}
          onDeleteDocument={onDeleteDocument}
          onFocusNeighborhood={onFocusNeighborhood}
          onAskAgentAboutNode={onAskAgentAboutNode}
          onAddClaim={onAddClaim}
          onCreateClaimLink={onCreateClaimLink}
        />
      )}

      {activeTab === 'cypher' && (
        <div className="flex-1 flex flex-col overflow-hidden p-3.5 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {CYPHER_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setCypherQuery(preset.query);
                  void handleRunRawCypher(preset.query);
                }}
                className="rounded border border-white/[0.08] bg-[#09090B] hover:border-[#3B82F6] px-2 py-1 font-mono text-[10px] text-[#D4D4D8] hover:text-[#FAFAFA] transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <textarea
            value={cypherQuery}
            onChange={(e) => setCypherQuery(e.target.value)}
            rows={5}
            spellCheck={false}
            className="w-full rounded-md border border-white/[0.08] bg-[#09090B] p-3 font-mono text-[11px] leading-relaxed text-[#FAFAFA] focus:border-[#3B82F6] focus:outline-none resize-none"
          />
          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={runningCypher}
              onClick={() => void handleRunRawCypher()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#FAFAFA] px-3 py-1.5 text-[11.5px] font-semibold text-[#09090B] hover:bg-white disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3 w-3" strokeWidth={1.75} />
              <span>{runningCypher ? 'Running...' : 'Execute Cypher'}</span>
            </button>

            {cypherResult && (
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[11px] text-[#86EFAC] tabular-nums">
                  {cypherResult.executionTimeMs.toFixed(2)} ms · {cypherResult.records.length} rows
                </span>
                {!cypherResult.error && (
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="inline-flex items-center gap-1 font-mono text-[10px] text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
                    title="Copy JSON result"
                  >
                    {copiedJson ? (
                      <Check className="h-3 w-3 text-[#22C55E]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedJson ? 'Copied' : 'JSON'}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-auto rounded-md border border-white/[0.08] bg-[#09090B] p-3">
            {cypherResult ? (
              cypherResult.error ? (
                <pre className="font-mono text-[11px] text-[#FCA5A5] whitespace-pre-wrap">
                  {cypherResult.error}
                </pre>
              ) : (
                <pre className="font-mono text-[10.5px] leading-relaxed text-[#E4E4E7] whitespace-pre-wrap">
                  {JSON.stringify(cypherResult.records, null, 2)}
                </pre>
              )
            ) : (
              <div className="font-mono text-[11px] text-[#71717A]">
                Select a Cypher preset above or write your own query and click Execute.
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
