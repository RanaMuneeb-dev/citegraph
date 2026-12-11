export type NodeLabel = 'Document' | 'Chunk' | 'Concept' | 'Claim';

export type EdgeType =
  | 'HAS_CHUNK'
  | 'MENTIONS'
  | 'ASSERTS'
  | 'SUPPORTS'
  | 'CONTRADICTS'
  | 'CITES';

export type GraphFilter = 'all' | 'contradictions' | 'citations';

export interface BaseNode {
  id: string;
  label: NodeLabel;
  title: string;
}

export interface DocumentNode extends BaseNode {
  label: 'Document';
  authors: string;
  year: number;
  venue: string;
  abstract: string;
  sourceType: 'sample' | 'pdf' | 'markdown';
  pageCount: number;
}

export interface ChunkNode extends BaseNode {
  label: 'Chunk';
  documentId: string;
  pageNumber: number;
  section: string;
  text: string;
  tokenCount: number;
  embedding?: number[];
}

export interface ConceptNode extends BaseNode {
  label: 'Concept';
  domain: string;
  definition: string;
}

export interface ClaimNode extends BaseNode {
  label: 'Claim';
  documentId: string;
  chunkId: string;
  statement: string;
  verbatimQuote: string;
  pageNumber: number;
  confidence: number;
  polarity: 'positive' | 'negative' | 'comparative';
}

export type GraphNode = DocumentNode | ChunkNode | ConceptNode | ClaimNode;

export type EdgeProvenance =
  | 'curated-seed'
  | 'auto-heuristic'
  | 'gemini-extracted'
  | 'user-authored';

export interface GraphEdge {
  id: string;
  type: EdgeType;
  source: string;
  target: string;
  rationale?: string;
  weight?: number;
  provenance?: EdgeProvenance;
}

export function getEdgeProvenance(edge: GraphEdge): EdgeProvenance {
  if (edge.provenance) return edge.provenance;
  const rat = (edge.rationale ?? '').toLowerCase();
  if (rat.includes('[gemini') || rat.includes('gemini')) return 'gemini-extracted';
  if (rat.includes('detected shared terms') || rat.includes('[auto')) return 'auto-heuristic';
  if (rat.includes('user-authored') || edge.id.includes('edge-supports-') || edge.id.includes('edge-contradicts-')) {
    if (edge.id.startsWith('edge-contra-') || edge.id.startsWith('edge-supports-chinchilla') || edge.id.startsWith('edge-supports-liu') || edge.id.startsWith('edge-supports-turpin')) {
      return 'curated-seed';
    }
    if (rat.includes('user-authored') || /^edge-(supports|contradicts)-[a-z0-9]+$/.test(edge.id)) {
      return 'user-authored';
    }
  }
  return 'curated-seed';
}

export function formatProvenanceLabel(p: EdgeProvenance): string {
  switch (p) {
    case 'curated-seed':
      return 'Curated Seed';
    case 'auto-heuristic':
      return 'Auto-Extracted (Heuristic)';
    case 'gemini-extracted':
      return 'AI Extracted (Gemini)';
    case 'user-authored':
      return 'User-Authored';
  }
}

export interface CypherTrace {
  query: string;
  params?: Record<string, unknown>;
  executionTimeMs: number;
  traversedNodes: string[];
  traversedEdges: string[];
  resultCount: number;
  engine: 'relate-wasm' | 'relate-adapter';
  persistenceMode: 'opfs' | 'memory';
  error?: string;
}

export interface CypherExecutionResult {
  records: Record<string, unknown>[];
  executionTimeMs: number;
  traversedNodes: string[];
  traversedEdges: string[];
  cypherUsed: string;
  engine: 'relate-wasm' | 'relate-adapter';
  persistenceMode: 'opfs' | 'memory';
  error?: string;
}

export interface EvidenceCitation {
  documentId: string;
  documentTitle: string;
  authors: string;
  year: number;
  chunkId: string;
  claimId?: string;
  pageNumber: number;
  quote: string;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode?: 'gemini' | 'deterministic-graph-rag';
  traces?: CypherTrace[];
  citations?: EvidenceCitation[];
  highlightedNodeIds?: string[];
  highlightedEdgeIds?: string[];
}

export interface RelateSnapshot {
  format: 'citegraph-rl-v1';
  exportedAt: string;
  engineVersion: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphStats {
  documentCount: number;
  chunkCount: number;
  conceptCount: number;
  claimCount: number;
  edgeCount: number;
  contradictionCount: number;
  supportCount: number;
  engine: 'relate-wasm' | 'relate-adapter';
  persistenceMode: 'opfs' | 'memory';
}

export type SelectedItem =
  | { kind: 'node'; node: GraphNode }
  | { kind: 'edge'; edge: GraphEdge; sourceNode?: GraphNode; targetNode?: GraphNode }
  | null;

export interface FlatChunkHit {
  chunk: ChunkNode;
  document: DocumentNode;
  score: number;
}

export interface RagContradictionItem {
  edge: GraphEdge;
  sourceDoc: DocumentNode;
  sourceClaim: ClaimNode;
  targetDoc: DocumentNode;
  targetClaim: ClaimNode;
}

export interface RagVsGraphResult {
  query: string;
  corpusStats: {
    totalDocs: number;
    totalChunks: number;
    totalTypedEdges: number;
    curatedEdges: number;
    autoOrUserEdges: number;
  };
  flatTopK: {
    chunks: FlatChunkHit[];
    matchedDocIds: string[];
    relevantDocCoveragePct: number;
    claimsSurfaced: number;
    naiveAnswer: string;
    missedContradictions: RagContradictionItem[];
    graphOnlyDocIds: string[];
    executionTimeMs: number;
    scoringMethod: 'hybrid-minilm-bm25' | 'bm25-lexical';
  };
  relateGraph: {
    answer: string;
    matchedDocs: DocumentNode[];
    matchedClaims: ClaimNode[];
    docCoveragePct: number;
    contradictions: RagContradictionItem[];
    supportEdges: GraphEdge[];
    traces: CypherTrace[];
    highlightedNodeIds: string[];
    highlightedEdgeIds: string[];
  };
}

export interface StressTestEvidenceItem {
  relation: 'MATCHES' | 'CONTRADICTS' | 'SUPPORTS' | 'INDIRECT_PEER';
  claim: ClaimNode;
  document: DocumentNode;
  edge?: GraphEdge;
  provenance?: EdgeProvenance;
  graphPath?: string;
  similarity: number;
}

export interface StressTestResult {
  hypothesis: string;
  verdict: 'REFUTED' | 'CONTRADICTION' | 'SUPPORTED' | 'INSUFFICIENT_EVIDENCE';
  signalStrength: number;
  signalNote: string;
  summary: string;
  reasoningSteps: string[];
  provenanceBreakdown: {
    curated: number;
    autoExtracted: number;
    userAuthored: number;
  };
  anchorClaim?: {
    claim: ClaimNode;
    document: DocumentNode;
    chunkTitle?: string;
    similarity: number;
  };
  refutingEvidence: StressTestEvidenceItem[];
  supportingEvidence: StressTestEvidenceItem[];
  indirectPeerEvidence: StressTestEvidenceItem[];
  cascadeImpactNodes: GraphNode[];
  cypherTrace: CypherTrace;
  highlightedNodeIds: string[];
  highlightedEdgeIds: string[];
}
