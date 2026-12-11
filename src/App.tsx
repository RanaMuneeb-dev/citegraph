import { useCallback, useEffect, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { AgentPanel, type StudioTab } from './components/AgentPanel';
import { ApiKeyModal } from './components/ApiKeyModal';
import { ContradictionMatrixView } from './components/ContradictionMatrixView';
import { CorpusSidebar } from './components/CorpusSidebar';
import { GraphCanvas } from './components/GraphCanvas';
import { RagBenchmarkView } from './components/RagBenchmarkView';
import { StressTestView } from './components/StressTestView';
import { TopBar, type WorkspaceView } from './components/TopBar';
import {
  createSampleUploadPaperFile,
  ingestDocumentFile,
  type IngestionStage,
} from './services/documentParser';
import { relateEngine } from './services/relateEngine';
import {
  clearStoredApiKey,
  getStoredApiKey,
  runResearchQuery,
  setStoredApiKey,
} from './services/researchAgent';
import type {
  AgentMessage,
  ClaimNode,
  DocumentNode,
  GraphEdge,
  GraphFilter,
  GraphNode,
  GraphStats,
  SelectedItem,
} from './types/graph';

const INITIAL_STATS: GraphStats = {
  documentCount: 0,
  chunkCount: 0,
  conceptCount: 0,
  claimCount: 0,
  edgeCount: 0,
  contradictionCount: 0,
  supportCount: 0,
  engine: 'relate-wasm',
  persistenceMode: 'memory',
};

export function App() {
  const [isReady, setIsReady] = useState(false);
  const [activeView, setActiveView] = useState<WorkspaceView>('graph');
  const [studioTab, setStudioTab] = useState<StudioTab>('agent');

  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [stats, setStats] = useState<GraphStats>(INITIAL_STATS);
  const [filter, setFilter] = useState<GraphFilter>('all');
  const [selectedItem, setSelectedItem] = useState<SelectedItem>(null);
  const [highlightedNodeIds, setHighlightedNodeIds] = useState<string[]>([]);
  const [highlightedEdgeIds, setHighlightedEdgeIds] = useState<string[]>([]);
  const [focusNodeRequest, setFocusNodeRequest] = useState<{
    nodeId: string;
    seq: number;
  } | null>(null);

  const [isCorpusOpen, setIsCorpusOpen] = useState(true);
  const [isStudioOpen, setIsStudioOpen] = useState(true);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [isAgentBusy, setIsAgentBusy] = useState(false);
  const [isIngesting, setIsIngesting] = useState(false);
  const [ingestionProgress, setIngestionProgress] = useState<{
    stage: IngestionStage;
    detail: string;
  } | null>(null);
  const [ingestionError, setIngestionError] = useState<string | null>(null);
  const [corpusVersion, setCorpusVersion] = useState(0);
  const [lastIngestedDoc, setLastIngestedDoc] = useState<{
    document: DocumentNode;
    claims: ClaimNode[];
  } | null>(null);
  const [externalClaimQuery, setExternalClaimQuery] = useState<{
    text: string;
    seq: number;
  } | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);
  const [apiKey, setApiKey] = useState<string>(() => getStoredApiKey());

  const searchInputRef = useRef<HTMLInputElement>(null);
  const focusSeqRef = useRef(0);

  const showNotice = useCallback((text: string) => {
    setStatusNotice(text);
  }, []);

  const requestFocusNode = useCallback((nodeId: string) => {
    focusSeqRef.current += 1;
    setFocusNodeRequest({ nodeId, seq: focusSeqRef.current });
  }, []);

  useEffect(() => {
    if (!statusNotice) return;
    const timer = window.setTimeout(() => setStatusNotice(null), 6500);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCorpusOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 20);
      } else if (e.key === 'Escape') {
        if (apiKeyModalOpen) {
          setApiKeyModalOpen(false);
        } else if (selectedItem) {
          setSelectedItem(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [apiKeyModalOpen, selectedItem]);

  const syncGraphState = useCallback(() => {
    setNodes(relateEngine.getAllNodes());
    setEdges(relateEngine.getAllEdges());
    setStats(relateEngine.getStats());
    setCorpusVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await relateEngine.initRelate();
      if (!mounted) return;
      syncGraphState();
      setIsReady(true);
      relateEngine.warmupEmbedderInBackground();
    })();
    return () => {
      mounted = false;
    };
  }, [syncGraphState]);

  const handleSelectItem = useCallback((item: SelectedItem) => {
    setSelectedItem(item);
    if (item) {
      setIsStudioOpen(true);
      setStudioTab('inspector');
    }
  }, []);

  const handleFocusNeighborhood = useCallback(
    (nodeId: string) => {
      const nodeSet = new Set<string>([nodeId]);
      const edgeIds: string[] = [];
      for (const edge of edges) {
        if (edge.source === nodeId || edge.target === nodeId) {
          nodeSet.add(edge.source);
          nodeSet.add(edge.target);
          edgeIds.push(edge.id);
        }
      }
      setHighlightedNodeIds(Array.from(nodeSet));
      setHighlightedEdgeIds(edgeIds);
      requestFocusNode(nodeId);
    },
    [edges, requestFocusNode]
  );

  const handleTracePath = async (sourceId: string, targetId: string) => {
    const res = await relateEngine.findShortestPath(sourceId, targetId);
    setHighlightedNodeIds(res.nodeIds);
    setHighlightedEdgeIds(res.edgeIds);

    const srcNode = relateEngine.getNodeById(sourceId);
    const dstNode = relateEngine.getNodeById(targetId);
    const hopLabels = res.nodeIds
      .map((id) => {
        const n = relateEngine.getNodeById(id);
        return n ? `**${n.label}** (\`${n.title.slice(0, 42)}\`)` : id;
      })
      .join(' -> ');

    const pathMsg: AgentMessage = {
      id: `path-${Date.now()}`,
      role: 'assistant',
      mode: 'deterministic-graph-rag',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      content:
        res.edgeIds.length > 0
          ? `### Shortest Relate Graph Path (${res.edgeIds.length} hops)\n\nFrom **${srcNode?.title ?? sourceId}** to **${dstNode?.title ?? targetId}**:\n\n- ${hopLabels}`
          : `No connecting path found between **${srcNode?.title ?? sourceId}** and **${dstNode?.title ?? targetId}**.`,
      traces: [res.cypherTrace],
      highlightedNodeIds: res.nodeIds,
      highlightedEdgeIds: res.edgeIds,
    };

    setIsStudioOpen(true);
    setStudioTab('agent');
    setMessages((prev) => [...prev, pathMsg]);
    showNotice(
      res.edgeIds.length > 0
        ? `Traced ${res.edgeIds.length}-hop path (${res.cypherTrace.executionTimeMs.toFixed(2)} ms).`
        : 'No connecting path found between those nodes.'
    );
  };

  const handleLoadSample = async () => {
    await relateEngine.loadSampleCorpus();
    syncGraphState();
    setSelectedItem(null);
    setLastIngestedDoc(null);
    setHighlightedNodeIds([]);
    setHighlightedEdgeIds([]);
    showNotice('Reloaded 6-paper AI research corpus into Relate.');
  };

  const handleDeleteDocument = async (docId: string) => {
    await relateEngine.deleteDocument(docId);
    setLastIngestedDoc((prev) => (prev?.document.id === docId ? null : prev));
    syncGraphState();
    setSelectedItem(null);
    setHighlightedNodeIds([]);
    setHighlightedEdgeIds([]);
    setStudioTab('agent');
    showNotice('Removed document and its derived nodes from Relate.');
  };

  const handleAddClaim = async (params: {
    documentId: string;
    title: string;
    statement: string;
    verbatimQuote: string;
    pageNumber: number;
    polarity: 'positive' | 'negative' | 'comparative';
  }) => {
    const { claim, edge } = await relateEngine.addClaimToDocument(params);
    syncGraphState();
    handleSelectItem({ kind: 'node', node: claim });
    setHighlightedNodeIds([params.documentId, claim.id]);
    setHighlightedEdgeIds([edge.id]);
    requestFocusNode(claim.id);
    showNotice(`Added claim "${claim.title}" into Relate.`);
  };

  const handleCreateClaimLink = async (params: {
    sourceClaimId: string;
    targetClaimId: string;
    type: 'SUPPORTS' | 'CONTRADICTS';
    rationale: string;
  }) => {
    const edge = await relateEngine.linkClaims(params);
    syncGraphState();
    setHighlightedNodeIds([params.sourceClaimId, params.targetClaimId]);
    setHighlightedEdgeIds([edge.id]);
    handleSelectItem({
      kind: 'edge',
      edge,
      sourceNode: relateEngine.getNodeById(params.sourceClaimId),
      targetNode: relateEngine.getNodeById(params.targetClaimId),
    });
    showNotice(`Created ${params.type} relationship in Relate.`);
  };

  const handleUploadDocument = async (file: File) => {
    setIsIngesting(true);
    setIngestionError(null);
    setIngestionProgress({
      stage: 'parsing',
      detail: `Reading "${file.name}" in browser...`,
    });
    try {
      const result = await ingestDocumentFile(file, (stage, detail) => {
        setIngestionProgress({ stage, detail });
      });
      const extractedClaims = result.addedNodes.filter(
        (n): n is ClaimNode => n.label === 'Claim'
      );
      setLastIngestedDoc({ document: result.document, claims: extractedClaims });
      syncGraphState();
      setActiveView('graph');
      handleSelectItem({ kind: 'node', node: result.document });
      setHighlightedNodeIds(result.addedNodes.map((n) => n.id));
      setHighlightedEdgeIds(result.addedEdges.map((e) => e.id));
      requestFocusNode(result.document.id);
      const modeLabel = result.usedGeminiExtraction ? 'Gemini 3.8' : 'Local NLP';
      showNotice(
        `Indexed "${result.document.title}" via ${modeLabel} (${extractedClaims.length} claims, ${result.addedEdges.length} edges).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to parse document.';
      setIngestionError(msg);
      showNotice(msg);
    } finally {
      setIsIngesting(false);
      setIngestionProgress(null);
    }
  };

  const handleIngestSamplePaper = () => {
    const demoFile = createSampleUploadPaperFile();
    void handleUploadDocument(demoFile);
  };

  const handleExportSnapshot = () => {
    const snapshot = relateEngine.exportSnapshot();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `citegraph-${new Date().toISOString().slice(0, 10)}.rl`;
    link.click();
    URL.revokeObjectURL(url);
    showNotice(`Exported .rl snapshot (${snapshot.nodes.length} nodes, ${snapshot.edges.length} edges).`);
  };

  const handleImportSnapshot = async (file: File) => {
    try {
      await relateEngine.importSnapshot(file);
      setLastIngestedDoc(null);
      syncGraphState();
      setSelectedItem(null);
      setHighlightedNodeIds([]);
      setHighlightedEdgeIds([]);
      showNotice(`Imported snapshot "${file.name}" into Relate.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid .rl snapshot.';
      showNotice(msg);
    }
  };

  const handleDroppedFiles = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.rl') || lower.endsWith('.json')) {
      void handleImportSnapshot(file);
    } else if (
      lower.endsWith('.pdf') ||
      lower.endsWith('.md') ||
      lower.endsWith('.markdown') ||
      lower.endsWith('.txt')
    ) {
      void handleUploadDocument(file);
    } else {
      showNotice('Unsupported file type. Drop a .pdf, .md, .txt, or .rl file.');
    }
  };

  const handleSendQuery = async (query: string) => {
    setIsStudioOpen(true);
    setStudioTab('agent');
    const userMsg: AgentMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsAgentBusy(true);

    try {
      const reply = await runResearchQuery(query);
      setMessages((prev) => [...prev, reply]);
      if (reply.highlightedNodeIds || reply.highlightedEdgeIds) {
        setHighlightedNodeIds(reply.highlightedNodeIds ?? []);
        setHighlightedEdgeIds(reply.highlightedEdgeIds ?? []);
      }
      if (query.toLowerCase().includes('contradict')) {
        setFilter('all');
      }
    } finally {
      setIsAgentBusy(false);
    }
  };

  const handleAskAgentAboutNode = (node: GraphNode) => {
    const q =
      node.label === 'Document'
        ? `Summarize key claims and contradictions for ${node.authors} (${node.year}): ${node.title}`
        : `Analyze evidence and cross-paper relationships for "${node.title}"`;
    void handleSendQuery(q);
  };

  const handleSelectDocument = (doc: DocumentNode) => {
    setActiveView('graph');
    handleSelectItem({ kind: 'node', node: doc });
    handleFocusNeighborhood(doc.id);
  };

  const handleSelectCitationNode = (nodeId: string) => {
    const node = relateEngine.getNodeById(nodeId);
    if (node) {
      setActiveView('graph');
      handleSelectItem({ kind: 'node', node });
      requestFocusNode(node.id);
    }
  };

  const handleFocusSubgraphOnGraph = useCallback(
    (nodeIds: string[], edgeIds: string[]) => {
      setActiveView('graph');
      setHighlightedNodeIds(nodeIds);
      setHighlightedEdgeIds(edgeIds);
      if (nodeIds[0]) requestFocusNode(nodeIds[0]);
    },
    [requestFocusNode]
  );

  const handleFocusRelationFromMatrix = (edge: GraphEdge | null, nodeIds: string[]) => {
    setActiveView('graph');
    setHighlightedNodeIds(nodeIds);
    setHighlightedEdgeIds(edge ? [edge.id] : []);
    if (edge) {
      handleSelectItem({
        kind: 'edge',
        edge,
        sourceNode: relateEngine.getNodeById(edge.source),
        targetNode: relateEngine.getNodeById(edge.target),
      });
    } else if (nodeIds[1] ?? nodeIds[0]) {
      const targetNode = relateEngine.getNodeById(nodeIds[1] ?? nodeIds[0]);
      if (targetNode) {
        handleSelectItem({ kind: 'node', node: targetNode });
      }
    }
    if (nodeIds[0]) requestFocusNode(nodeIds[0]);
  };

  const handleAuditClaimInStressTest = (claimStatement: string) => {
    focusSeqRef.current += 1;
    setExternalClaimQuery({ text: claimStatement, seq: focusSeqRef.current });
    setActiveView('stress-test');
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingFile) setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={handleDroppedFiles}
      className="h-screen w-screen flex flex-col bg-[#09090B] text-[#FAFAFA] overflow-hidden"
    >
      <TopBar
        stats={stats}
        activeView={activeView}
        hasApiKey={Boolean(apiKey)}
        isIngesting={isIngesting}
        isCorpusOpen={isCorpusOpen}
        isStudioOpen={isStudioOpen}
        onChangeView={setActiveView}
        onToggleCorpus={() => setIsCorpusOpen((prev) => !prev)}
        onToggleStudio={() => setIsStudioOpen((prev) => !prev)}
        onLoadSample={handleLoadSample}
        onUploadDocument={handleUploadDocument}
        onImportSnapshot={handleImportSnapshot}
        onExportSnapshot={handleExportSnapshot}
        onOpenApiKeyModal={() => setApiKeyModalOpen(true)}
      />

      <main className="relative flex-1 flex min-h-0 overflow-hidden">
        {isCorpusOpen && (
          <CorpusSidebar
            nodes={nodes}
            edges={edges}
            filter={filter}
            selectedNodeId={selectedItem?.kind === 'node' ? selectedItem.node.id : null}
            isIngesting={isIngesting}
            searchInputRef={searchInputRef}
            onChangeFilter={setFilter}
            onSelectDocument={handleSelectDocument}
            onIngestSamplePaper={handleIngestSamplePaper}
          />
        )}

        {activeView === 'graph' ? (
          <GraphCanvas
            nodes={nodes}
            edges={edges}
            filter={filter}
            selectedItem={selectedItem}
            highlightedNodeIds={highlightedNodeIds}
            highlightedEdgeIds={highlightedEdgeIds}
            focusNodeRequest={focusNodeRequest}
            onSelect={handleSelectItem}
            onClearHighlights={() => {
              setHighlightedNodeIds([]);
              setHighlightedEdgeIds([]);
            }}
            onFocusNeighborhood={handleFocusNeighborhood}
            onAskAgentAboutNode={handleAskAgentAboutNode}
            onTracePath={handleTracePath}
            onCreateClaimLink={handleCreateClaimLink}
          />
        ) : activeView === 'benchmark' ? (
          <RagBenchmarkView
            corpusVersion={corpusVersion}
            onFocusSubgraphOnGraph={handleFocusSubgraphOnGraph}
            onResetCorpus={handleLoadSample}
          />
        ) : activeView === 'stress-test' ? (
          <StressTestView
            corpusVersion={corpusVersion}
            lastIngestedDoc={lastIngestedDoc}
            externalClaimQuery={externalClaimQuery}
            onFocusSubgraphOnGraph={handleFocusSubgraphOnGraph}
          />
        ) : (
          <ContradictionMatrixView
            nodes={nodes}
            edges={edges}
            stats={stats}
            onFocusRelationOnGraph={handleFocusRelationFromMatrix}
            onAuditClaimInStressTest={handleAuditClaimInStressTest}
          />
        )}

        {isStudioOpen && (
          <AgentPanel
            activeTab={studioTab}
            onChangeTab={setStudioTab}
            messages={messages}
            selectedItem={selectedItem}
            allNodes={nodes}
            allEdges={edges}
            isBusy={isAgentBusy}
            hasApiKey={Boolean(apiKey)}
            onSendQuery={handleSendQuery}
            onHighlightTrace={(nIds, eIds) => {
              setActiveView('graph');
              setHighlightedNodeIds(nIds);
              setHighlightedEdgeIds(eIds);
            }}
            onSelectCitationNode={handleSelectCitationNode}
            onCloseInspector={() => {
              setSelectedItem(null);
              setStudioTab('agent');
            }}
            onSelectNode={(node) => {
              handleSelectItem({ kind: 'node', node });
              requestFocusNode(node.id);
            }}
            onDeleteDocument={handleDeleteDocument}
            onFocusNeighborhood={handleFocusNeighborhood}
            onAskAgentAboutNode={handleAskAgentAboutNode}
            onAddClaim={handleAddClaim}
            onCreateClaimLink={handleCreateClaimLink}
            onGraphMutated={syncGraphState}
          />
        )}

        {!isReady && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#09090B]/95">
            <div className="rounded-lg border border-white/[0.1] bg-[#0F1117] px-5 py-3.5 font-mono text-[12px] text-[#A1A1AA] flex items-center gap-3">
              <span className="h-2 w-2 rounded-full bg-[#3B82F6] animate-pulse" />
              <span>Initializing Relate WASM + OPFS graph store...</span>
            </div>
          </div>
        )}

        {isDraggingFile && (
          <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-[#09090B]/85 border-2 border-dashed border-[#3B82F6] m-3 rounded-xl">
            <div className="flex flex-col items-center gap-2 text-center">
              <FileUp className="h-7 w-7 text-[#60A5FA]" strokeWidth={1.5} />
              <div className="text-[14px] font-semibold text-[#FAFAFA]">
                Drop PDF, Markdown, or .rl Snapshot
              </div>
              <div className="font-mono text-[11px] text-[#A1A1AA]">
                Parses and indexes directly into Relate WASM in-browser
              </div>
            </div>
          </div>
        )}

        {ingestionProgress && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-40 rounded-lg border border-[#3B82F6]/40 bg-[#0F1117]/95 px-4 py-2.5 shadow-2xl min-w-[340px] max-w-[90vw]">
            <div className="flex items-center justify-between gap-3 mb-1.5 font-mono text-[10.5px]">
              <span className="text-[#93C5FD] uppercase font-semibold">
                Ingestion · {ingestionProgress.stage}
              </span>
              <span className="text-[#71717A]">
                {['parsing', 'chunking', 'extracting', 'writing'].indexOf(ingestionProgress.stage) + 1} / 4
              </span>
            </div>
            <div className="text-[11.5px] text-[#E4E4E7]">{ingestionProgress.detail}</div>
            <div className="mt-2 grid grid-cols-4 gap-1">
              {(['parsing', 'chunking', 'extracting', 'writing'] as const).map((step, i) => {
                const currentIdx = ['parsing', 'chunking', 'extracting', 'writing'].indexOf(
                  ingestionProgress.stage
                );
                return (
                  <div
                    key={step}
                    className={`h-1 rounded-full ${
                      i <= currentIdx ? 'bg-[#3B82F6]' : 'bg-white/[0.1]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {ingestionError && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 rounded-lg border border-[#EF4444]/40 bg-[#0F1117] px-4 py-2.5 shadow-2xl flex items-center gap-3 text-[11.5px] text-[#FECACA]">
            <span>Ingestion failed: {ingestionError}</span>
            <button
              type="button"
              onClick={() => setIngestionError(null)}
              className="rounded border border-white/[0.14] px-2 py-0.5 text-[10.5px] text-[#FAFAFA] hover:bg-white/[0.06] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {statusNotice && (
          <div className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 z-30 rounded-md border border-white/[0.14] bg-[#0F1117] px-3.5 py-2 font-mono text-[11px] text-[#FAFAFA] shadow-xl flex items-center gap-3">
            <span>{statusNotice}</span>
            {lastIngestedDoc && lastIngestedDoc.claims.length > 0 && activeView !== 'stress-test' && (
              <button
                type="button"
                onClick={() => {
                  setActiveView('stress-test');
                  setStatusNotice(null);
                }}
                className="pointer-events-auto rounded border border-[#F59E0B]/45 bg-[#F59E0B]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#FCD34D] hover:bg-[#F59E0B]/25 transition-colors cursor-pointer"
              >
                Stress-Test New Claims →
              </button>
            )}
          </div>
        )}
      </main>

      <ApiKeyModal
        isOpen={apiKeyModalOpen}
        initialKey={apiKey}
        onSave={(key) => {
          setStoredApiKey(key);
          setApiKey(getStoredApiKey());
          showNotice(key.trim() ? 'Saved Gemini API key to localStorage.' : 'Cleared Gemini API key.');
        }}
        onClear={() => {
          clearStoredApiKey();
          setApiKey('');
          showNotice('Cleared Gemini API key. Running in Local-First Graph-RAG mode.');
        }}
        onClose={() => setApiKeyModalOpen(false)}
      />
    </div>
  );
}

export default App;
