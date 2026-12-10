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

export interface GraphEdge {
  id: string;
  type: EdgeType;
  source: string;
  target: string;
  rationale?: string;
  weight?: number;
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
  flatTopK: {
    chunks: FlatChunkHit[];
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
    contradictions: RagContradictionItem[];
    supportEdges: GraphEdge[];
    traces: CypherTrace[];
    highlightedNodeIds: string[];
    highlightedEdgeIds: string[];
  };
}

export interface StressTestEvidenceItem {
  relation: 'MATCHES' | 'CONTRADICTS' | 'SUPPORTS';
  claim: ClaimNode;
  document: DocumentNode;
  edge?: GraphEdge;
  similarity: number;
}

export interface StressTestResult {
  hypothesis: string;
  verdict: 'REFUTED' | 'CONTESTED' | 'SUPPORTED' | 'UNVERIFIED';
  reliabilityScore: number;
  summary: string;
  anchorClaim?: {
    claim: ClaimNode;
    document: DocumentNode;
    similarity: number;
  };
  refutingEvidence: StressTestEvidenceItem[];
  supportingEvidence: StressTestEvidenceItem[];
  cascadeImpactNodes: GraphNode[];
  cypherTrace: CypherTrace;
  highlightedNodeIds: string[];
  highlightedEdgeIds: string[];
}
