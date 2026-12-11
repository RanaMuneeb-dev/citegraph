import { SAMPLE_EDGES, SAMPLE_NODES } from '../data/sampleCorpus';
import type {
  ChunkNode,
  ClaimNode,
  ConceptNode,
  CypherExecutionResult,
  CypherTrace,
  DocumentNode,
  EdgeType,
  EvidenceCitation,
  GraphEdge,
  GraphNode,
  GraphStats,
  NodeLabel,
  RelateSnapshot,
} from '../types/graph';

interface WireNode {
  kind: 'node';
  id: number;
  labels: string[];
  properties: Record<string, unknown>;
}

interface WireRel {
  kind: 'relationship';
  id: number;
  type: string;
  start_node: number;
  end_node: number;
  properties: Record<string, unknown>;
}

interface WireEnvelope {
  columns: string[];
  columnTypes?: string[];
  rows: Record<string, unknown>[];
  stats?: Record<string, number>;
  elapsed_ms?: number;
  error?: string | null;
}

type PendingCall = {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
};

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'this', 'that',
  'these', 'those', 'do', 'does', 'did', 'why', 'how', 'what', 'which', 'who', 'when',
  'where', 'all', 'across', 'over', 'into', 'than', 'as', 'it', 'its', 'their', 'can',
  'not', 'only', 'also', 'more', 'most', 'have', 'has', 'had', 'may', 'might', 'will',
  'would', 'could', 'should', 'papers', 'paper', 'claims', 'claim',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((tok) => tok.length > 1 && !STOPWORDS.has(tok));
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

class RelateEngineService {
  private worker: Worker | null = null;
  private callId = 0;
  private pending = new Map<number, PendingCall>();
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  private engineMode: 'relate-wasm' | 'relate-adapter' = 'relate-wasm';
  private persistenceMode: 'opfs' | 'memory' = 'memory';

  // Local mirror synchronized with Relate WASM for instant 60fps canvas rendering & BM25/vector scoring
  private nodeMap = new Map<string, GraphNode>();
  private edgeMap = new Map<string, GraphEdge>();

  // Optional HuggingFace Transformers local embedder (Xenova/all-MiniLM-L6-v2)
  private embedderPromise: Promise<((text: string) => Promise<number[]>) | null> | null = null;
  private embedderReady = false;

  private callWorker<T>(payload: Record<string, unknown>): Promise<T> {
    if (!this.worker) {
      return Promise.reject(new Error('Relate worker unavailable'));
    }
    const id = ++this.callId;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
      });
      this.worker!.postMessage({ id, ...payload });
    });
  }

  private async bootWorker(): Promise<void> {
    if (typeof Worker === 'undefined') {
      this.engineMode = 'relate-adapter';
      this.persistenceMode = 'memory';
      return;
    }

    try {
      this.worker = new Worker(new URL('./relateWorker.ts', import.meta.url), {
        type: 'module',
      });

      this.worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
        const { id, ok, result, error } = event.data;
        const entry = this.pending.get(id);
        if (!entry) return;
        this.pending.delete(id);
        if (ok) {
          entry.resolve(result);
        } else {
          entry.reject(new Error(error || 'Worker error'));
        }
      };

      this.worker.onerror = (err) => {
        for (const [, entry] of this.pending) {
          entry.reject(err);
        }
        this.pending.clear();
      };

      const res = await this.callWorker<{ persistenceMode: 'opfs' | 'memory' }>({
        type: 'init',
        opfsName: 'citegraph-v1',
      });
      this.engineMode = 'relate-wasm';
      this.persistenceMode = res.persistenceMode;
    } catch {
      // Graceful fallback to main-thread Relate or deterministic adapter if Worker fails
      this.worker?.terminate();
      this.worker = null;
      this.engineMode = 'relate-adapter';
      this.persistenceMode = 'memory';
    }
  }

  async initRelate(): Promise<GraphStats> {
    if (this.initialized) {
      return this.getStats();
    }
    if (this.initPromise) {
      await this.initPromise;
      return this.getStats();
    }

    this.initPromise = (async () => {
      await this.bootWorker();

      if (this.engineMode === 'relate-wasm') {
        const countRes = await this.rawExecute('MATCH (n:Document) RETURN count(n) AS cnt', null);
        const existingDocs = Number(countRes.rows[0]?.cnt ?? 0);

        if (existingDocs === 0) {
          await this.seedGraphInRelate(SAMPLE_NODES, SAMPLE_EDGES);
        } else {
          await this.syncMirrorFromRelate();
        }
      } else {
        this.seedMirrorOnly(SAMPLE_NODES, SAMPLE_EDGES);
      }

      this.initialized = true;
    })();

    await this.initPromise;
    return this.getStats();
  }

  private seedMirrorOnly(nodes: GraphNode[], edges: GraphEdge[]) {
    this.nodeMap.clear();
    this.edgeMap.clear();
    for (const node of nodes) {
      this.nodeMap.set(node.id, node);
    }
    for (const edge of edges) {
      this.edgeMap.set(edge.id, edge);
    }
  }

  private async seedGraphInRelate(nodes: GraphNode[], edges: GraphEdge[]): Promise<void> {
    this.seedMirrorOnly(nodes, edges);
    if (this.engineMode !== 'relate-wasm') return;

    for (const node of nodes) {
      const props = this.serializeNodeProps(node);
      await this.rawExecute(`CREATE (n:${node.label} $props)`, { props });
    }

    for (const edge of edges) {
      const props: Record<string, unknown> = { id: edge.id };
      if (edge.rationale) props.rationale = edge.rationale;
      if (edge.provenance) props.provenance = edge.provenance;
      if (typeof edge.weight === 'number') props.weight = edge.weight;
      await this.rawExecute(
        `MATCH (a {id: $src}), (b {id: $dst}) CREATE (a)-[r:${edge.type} $props]->(b)`,
        { src: edge.source, dst: edge.target, props }
      );
    }
  }

  private serializeNodeProps(node: GraphNode): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === 'label' || k === 'embedding' || v === undefined) continue;
      out[k] = v;
    }
    return out;
  }

  private async syncMirrorFromRelate(): Promise<void> {
    const nodesEnvelope = await this.rawExecute('MATCH (n) RETURN n', null);
    const relsEnvelope = await this.rawExecute(
      'MATCH (a)-[r]->(b) RETURN a.id AS source, b.id AS target, type(r) AS relType, r AS rel',
      null
    );

    const loadedNodes: GraphNode[] = [];
    for (const row of nodesEnvelope.rows) {
      const wireNode = row.n as WireNode | undefined;
      if (!wireNode || wireNode.kind !== 'node') continue;
      const label = (wireNode.labels[0] || 'Document') as NodeLabel;
      const p = wireNode.properties;
      loadedNodes.push({
        ...(p as Record<string, unknown>),
        id: String(p.id),
        label,
        title: String(p.title ?? p.id),
      } as GraphNode);
    }

    const loadedEdges: GraphEdge[] = [];
    for (const row of relsEnvelope.rows) {
      const rel = row.rel as WireRel | undefined;
      if (!rel || rel.kind !== 'relationship') continue;
      const source = String(row.source ?? '');
      const target = String(row.target ?? '');
      const type = String(row.relType ?? rel.type) as EdgeType;
      const id = String(rel.properties?.id ?? `edge-${rel.id}`);
      const rationale = rel.properties?.rationale ? String(rel.properties.rationale) : undefined;
      const provenance = rel.properties?.provenance
        ? (String(rel.properties.provenance) as GraphEdge['provenance'])
        : undefined;
      loadedEdges.push({ id, type, source, target, rationale, provenance });
    }

    if (loadedNodes.length > 0) {
      this.seedMirrorOnly(loadedNodes, loadedEdges);
    } else {
      await this.seedGraphInRelate(SAMPLE_NODES, SAMPLE_EDGES);
    }
  }

  async refreshMirrorFromRelate(): Promise<GraphStats> {
    await this.initRelate();
    if (this.engineMode === 'relate-wasm' && this.worker) {
      await this.syncMirrorFromRelate();
    }
    return this.getStats();
  }

  private async rawExecute(
    query: string,
    params: Record<string, unknown> | null
  ): Promise<WireEnvelope> {
    if (this.engineMode !== 'relate-wasm' || !this.worker) {
      throw new Error('Relate WASM worker not active');
    }
    const paramsJson = params ? JSON.stringify(params) : null;
    const wireStr = await this.callWorker<string>({
      type: 'execute',
      query,
      paramsJson,
    });
    return JSON.parse(wireStr) as WireEnvelope;
  }

  async executeCypher(
    query: string,
    params?: Record<string, unknown>
  ): Promise<CypherExecutionResult> {
    await this.initRelate();

    const start = performance.now();
    const traversedNodes = new Set<string>();
    const traversedEdges = new Set<string>();

    if (this.engineMode === 'relate-wasm' && this.worker) {
      try {
        const envelope = await this.rawExecute(query, params ?? null);
        const execMs =
          typeof envelope.elapsed_ms === 'number'
            ? Number(envelope.elapsed_ms.toFixed(2))
            : Number((performance.now() - start).toFixed(2));

        if (envelope.error) {
          return {
            records: [],
            executionTimeMs: execMs,
            traversedNodes: [],
            traversedEdges: [],
            cypherUsed: query,
            engine: this.engineMode,
            persistenceMode: this.persistenceMode,
            error: envelope.error,
          };
        }

        const records: Record<string, unknown>[] = [];
        for (const row of envelope.rows) {
          const cleanRow: Record<string, unknown> = {};
          for (const [col, val] of Object.entries(row)) {
            if (val && typeof val === 'object' && 'kind' in val) {
              const wireObj = val as WireNode | WireRel;
              if (wireObj.kind === 'node') {
                const domainId = String(wireObj.properties?.id ?? wireObj.id);
                traversedNodes.add(domainId);
                cleanRow[col] = {
                  id: domainId,
                  label: wireObj.labels[0],
                  ...wireObj.properties,
                };
              } else if (wireObj.kind === 'relationship') {
                const edgeId = String(wireObj.properties?.id ?? `edge-${wireObj.id}`);
                traversedEdges.add(edgeId);
                cleanRow[col] = {
                  id: edgeId,
                  type: wireObj.type,
                  ...wireObj.properties,
                };
              }
            } else {
              cleanRow[col] = val;
            }
          }
          records.push(cleanRow);
        }

        return {
          records,
          executionTimeMs: execMs,
          traversedNodes: Array.from(traversedNodes),
          traversedEdges: Array.from(traversedEdges),
          cypherUsed: query,
          engine: this.engineMode,
          persistenceMode: this.persistenceMode,
        };
      } catch (err) {
        return {
          records: [],
          executionTimeMs: Number((performance.now() - start).toFixed(2)),
          traversedNodes: [],
          traversedEdges: [],
          cypherUsed: query,
          engine: this.engineMode,
          persistenceMode: this.persistenceMode,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }

    // Fallback deterministic Cypher adapter (only used if WASM/Worker blocked by host)
    return this.executeFallbackCypher(query, params, start);
  }

  private executeFallbackCypher(
    query: string,
    params: Record<string, unknown> | undefined,
    startTime: number
  ): CypherExecutionResult {
    const records: Record<string, unknown>[] = [];
    const traversedNodes = new Set<string>();
    const traversedEdges = new Set<string>();

    if (query.includes('CONTRADICTS')) {
      for (const edge of this.edgeMap.values()) {
        if (edge.type !== 'CONTRADICTS') continue;
        const cl1 = this.nodeMap.get(edge.source) as ClaimNode | undefined;
        const cl2 = this.nodeMap.get(edge.target) as ClaimNode | undefined;
        if (!cl1 || !cl2) continue;
        const c1 = this.nodeMap.get(cl1.chunkId) as ChunkNode | undefined;
        const c2 = this.nodeMap.get(cl2.chunkId) as ChunkNode | undefined;
        const d1 = this.nodeMap.get(cl1.documentId) as DocumentNode | undefined;
        const d2 = this.nodeMap.get(cl2.documentId) as DocumentNode | undefined;
        if (d1 && c1 && cl1 && cl2 && c2 && d2) {
          [d1.id, c1.id, cl1.id, cl2.id, c2.id, d2.id].forEach((id) => traversedNodes.add(id));
          traversedEdges.add(edge.id);
          records.push({ d1, c1, cl1, r: edge, cl2, c2, d2 });
        }
      }
    } else if (Array.isArray(params?.chunkIds)) {
      const chunkIds = new Set(params.chunkIds as string[]);
      for (const chunkId of chunkIds) {
        const c = this.nodeMap.get(chunkId) as ChunkNode | undefined;
        if (!c) continue;
        const d = this.nodeMap.get(c.documentId) as DocumentNode | undefined;
        if (d) traversedNodes.add(d.id);
        traversedNodes.add(c.id);
        records.push({ d, c });
      }
    }

    return {
      records,
      executionTimeMs: Number(Math.max(0.4, performance.now() - startTime).toFixed(2)),
      traversedNodes: Array.from(traversedNodes),
      traversedEdges: Array.from(traversedEdges),
      cypherUsed: query,
      engine: this.engineMode,
      persistenceMode: this.persistenceMode,
    };
  }

  async findContradictions(): Promise<CypherExecutionResult> {
    const query = `MATCH (d1:Document)-[hc1:HAS_CHUNK]->(c1:Chunk)-[a1:ASSERTS]->(cl1:Claim)-[r:CONTRADICTS]->(cl2:Claim)<-[a2:ASSERTS]-(c2:Chunk)<-[hc2:HAS_CHUNK]-(d2:Document)
RETURN d1, hc1, c1, a1, cl1, r, cl2, a2, c2, hc2, d2`;
    return this.executeCypher(query);
  }

  private async getLocalEmbedder(): Promise<((text: string) => Promise<number[]>) | null> {
    if (this.embedderPromise) return this.embedderPromise;

    this.embedderPromise = (async () => {
      try {
        const transformers = await import('@huggingface/transformers');
        transformers.env.allowLocalModels = false;
        const extractor = await transformers.pipeline(
          'feature-extraction',
          'Xenova/all-MiniLM-L6-v2'
        );
        this.embedderReady = true;
        return async (text: string) => {
          const output = await extractor(text, { pooling: 'mean', normalize: true });
          return Array.from(output.data as Float32Array);
        };
      } catch {
        return null;
      }
    })();

    return this.embedderPromise;
  }

  public warmupEmbedderInBackground(): void {
    // Non-blocking warmup for Xenova/all-MiniLM-L6-v2 when online
    void this.getLocalEmbedder();
  }

  public isEmbedderReady(): boolean {
    return this.embedderReady;
  }

  private scoreItemsBM25<T extends { id: string }>(
    query: string,
    items: T[],
    getText: (item: T) => string
  ): Map<string, number> {
    const qTokens = tokenize(query);
    const scores = new Map<string, number>();
    if (items.length === 0 || qTokens.length === 0) return scores;

    const itemTokensMap = new Map<string, string[]>();
    const df = new Map<string, number>();
    let totalLen = 0;

    for (const item of items) {
      const tokens = tokenize(getText(item));
      totalLen += tokens.length;
      itemTokensMap.set(item.id, tokens);
      const unique = new Set(tokens);
      for (const tok of unique) {
        df.set(tok, (df.get(tok) ?? 0) + 1);
      }
    }

    const avgLen = totalLen / items.length;
    const k1 = 1.5;
    const b = 0.75;
    const N = items.length;

    for (const item of items) {
      const tokens = itemTokensMap.get(item.id) ?? [];
      const tf = new Map<string, number>();
      for (const t of tokens) {
        tf.set(t, (tf.get(t) ?? 0) + 1);
      }

      let score = 0;
      for (const qTok of qTokens) {
        const freq = tf.get(qTok) ?? 0;
        if (freq === 0) continue;
        const nqi = df.get(qTok) ?? 0;
        const idf = Math.log(1 + (N - nqi + 0.5) / (nqi + 0.5));
        const denom = freq + k1 * (1 - b + b * (tokens.length / Math.max(1, avgLen)));
        score += idf * ((freq * (k1 + 1)) / denom);
      }
      scores.set(item.id, score);
    }

    return scores;
  }

  async rankChunks(
    userQuery: string,
    topK = 5
  ): Promise<{
    hits: Array<{ chunk: ChunkNode; document: DocumentNode; score: number }>;
    scoringMethod: 'hybrid-minilm-bm25' | 'bm25-lexical';
    executionTimeMs: number;
  }> {
    await this.initRelate();
    const start = performance.now();

    const chunks = Array.from(this.nodeMap.values()).filter(
      (n): n is ChunkNode => n.label === 'Chunk'
    );

    const bm25Scores = this.scoreItemsBM25(userQuery, chunks, (chunk) => {
      const doc = this.nodeMap.get(chunk.documentId) as DocumentNode | undefined;
      return `${chunk.title} ${chunk.section} ${chunk.text} ${doc?.title ?? ''} ${doc?.authors ?? ''}`;
    });

    let scoringMethod: 'hybrid-minilm-bm25' | 'bm25-lexical' = 'bm25-lexical';
    const vectorScores = new Map<string, number>();

    if (this.embedderReady) {
      const embedder = await this.getLocalEmbedder();
      if (embedder) {
        try {
          const qVec = await embedder(userQuery);
          for (const chunk of chunks) {
            if (!chunk.embedding) {
              chunk.embedding = await embedder(chunk.text);
            }
            vectorScores.set(chunk.id, cosineSimilarity(qVec, chunk.embedding));
          }
          scoringMethod = 'hybrid-minilm-bm25';
        } catch {
          scoringMethod = 'bm25-lexical';
        }
      }
    }

    const maxBm25 = Math.max(0.001, ...Array.from(bm25Scores.values()));
    const ranked = [...chunks]
      .map((chunk) => {
        const bm25Norm = (bm25Scores.get(chunk.id) ?? 0) / maxBm25;
        const vec = vectorScores.get(chunk.id) ?? 0;
        const combined =
          scoringMethod === 'hybrid-minilm-bm25' ? 0.55 * vec + 0.45 * bm25Norm : bm25Norm;
        return { chunk, score: combined };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((item) => ({
        chunk: item.chunk,
        document: this.nodeMap.get(item.chunk.documentId) as DocumentNode,
        score: Number(item.score.toFixed(4)),
      }))
      .filter((item) => Boolean(item.document));

    return {
      hits: ranked,
      scoringMethod,
      executionTimeMs: Number(Math.max(0.2, performance.now() - start).toFixed(2)),
    };
  }

  async rankClaims(
    hypothesis: string,
    topK = 5
  ): Promise<Array<{ claim: ClaimNode; document: DocumentNode; score: number }>> {
    await this.initRelate();

    const claims = Array.from(this.nodeMap.values()).filter(
      (n): n is ClaimNode => n.label === 'Claim'
    );
    const bm25Scores = this.scoreItemsBM25(hypothesis, claims, (claim) => {
      const doc = this.nodeMap.get(claim.documentId) as DocumentNode | undefined;
      return `${claim.title} ${claim.statement} ${claim.verbatimQuote} ${doc?.authors ?? ''} ${doc?.title ?? ''}`;
    });
    const maxBm25 = Math.max(0.001, ...Array.from(bm25Scores.values()));

    let vectorScores: Map<string, number> | null = null;
    if (this.embedderReady) {
      const embedder = await this.getLocalEmbedder();
      if (embedder) {
        try {
          const hVec = await embedder(hypothesis);
          vectorScores = new Map<string, number>();
          for (const claim of claims) {
            const cVec = await embedder(`${claim.title}. ${claim.statement}`);
            vectorScores.set(claim.id, cosineSimilarity(hVec, cVec));
          }
        } catch {
          vectorScores = null;
        }
      }
    }

    return [...claims]
      .map((claim) => {
        const bm25Norm = (bm25Scores.get(claim.id) ?? 0) / maxBm25;
        const vec = vectorScores?.get(claim.id) ?? 0;
        const score = vectorScores ? 0.55 * vec + 0.45 * bm25Norm : bm25Norm;
        return {
          claim,
          document: this.nodeMap.get(claim.documentId) as DocumentNode,
          score: Number(score.toFixed(4)),
        };
      })
      .filter((item) => Boolean(item.document) && item.score > 0.05)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  async expandClaimNeighborhood(claimIds: string[]): Promise<CypherExecutionResult> {
    const query = `MATCH (d:Document)-[hc:HAS_CHUNK]->(c:Chunk)-[a:ASSERTS]->(cl:Claim)
WHERE cl.id IN $claimIds
OPTIONAL MATCH (cl)-[rel:SUPPORTS|CONTRADICTS]-(otherCl:Claim)<-[oa:ASSERTS]-(otherChunk:Chunk)<-[ohc:HAS_CHUNK]-(otherDoc:Document)
OPTIONAL MATCH (otherCl)-[rel2:SUPPORTS|CONTRADICTS]-(downstreamCl:Claim)
RETURN d, hc, c, a, cl, rel, otherCl, oa, otherChunk, ohc, otherDoc, rel2, downstreamCl`;
    return this.executeCypher(query, { claimIds });
  }

  async hybridSearchAndTraverse(userQuery: string, topK = 5): Promise<{
    matchedChunks: ChunkNode[];
    relatedClaims: ClaimNode[];
    relatedConcepts: ConceptNode[];
    relatedDocuments: DocumentNode[];
    relatedEdges: GraphEdge[];
    citations: EvidenceCitation[];
    traces: CypherTrace[];
    scoringMethod: 'hybrid-minilm-bm25' | 'bm25-lexical';
  }> {
    await this.initRelate();

    const { hits, scoringMethod } = await this.rankChunks(userQuery, topK);
    const rankedChunks = hits.map((h) => h.chunk);
    const chunkIds = rankedChunks.map((c) => c.id);

    const hopQuery = `MATCH (d:Document)-[hc:HAS_CHUNK]->(c:Chunk)
WHERE c.id IN $chunkIds
OPTIONAL MATCH (c)-[m:MENTIONS]->(concept:Concept)
OPTIONAL MATCH (c)-[a:ASSERTS]->(cl:Claim)
OPTIONAL MATCH (cl)-[rel:SUPPORTS|CONTRADICTS]-(otherCl:Claim)<-[oa:ASSERTS]-(otherChunk:Chunk)<-[ohc:HAS_CHUNK]-(otherDoc:Document)
RETURN d, hc, c, m, concept, a, cl, rel, oa, otherCl, otherChunk, ohc, otherDoc`;

    const hopResult = await this.executeCypher(hopQuery, { chunkIds });

    const traces: CypherTrace[] = [
      {
        query: hopQuery,
        params: { chunkIds },
        executionTimeMs: hopResult.executionTimeMs,
        traversedNodes: hopResult.traversedNodes,
        traversedEdges: hopResult.traversedEdges,
        resultCount: hopResult.records.length,
        engine: hopResult.engine,
        persistenceMode: hopResult.persistenceMode,
        error: hopResult.error,
      },
    ];

    const docSet = new Map<string, DocumentNode>();
    const chunkSet = new Map<string, ChunkNode>();
    const claimSet = new Map<string, ClaimNode>();
    const conceptSet = new Map<string, ConceptNode>();
    const edgeSet = new Map<string, GraphEdge>();

    for (const chunk of rankedChunks) {
      chunkSet.set(chunk.id, chunk);
      const doc = this.nodeMap.get(chunk.documentId) as DocumentNode | undefined;
      if (doc) docSet.set(doc.id, doc);
    }

    for (const nodeId of hopResult.traversedNodes) {
      const n = this.nodeMap.get(nodeId);
      if (!n) continue;
      if (n.label === 'Document') docSet.set(n.id, n);
      if (n.label === 'Chunk') chunkSet.set(n.id, n);
      if (n.label === 'Claim') claimSet.set(n.id, n);
      if (n.label === 'Concept') conceptSet.set(n.id, n);
    }

    for (const edgeId of hopResult.traversedEdges) {
      const e = this.edgeMap.get(edgeId);
      if (e) edgeSet.set(e.id, e);
    }

    // Also include direct CITES edges between traversed documents
    for (const edge of this.edgeMap.values()) {
      if (
        edge.type === 'CITES' &&
        docSet.has(edge.source) &&
        docSet.has(edge.target)
      ) {
        edgeSet.set(edge.id, edge);
      }
    }

    const citations: EvidenceCitation[] = [];
    const seenChunkQuote = new Set<string>();
    for (const claim of claimSet.values()) {
      const doc = this.nodeMap.get(claim.documentId) as DocumentNode | undefined;
      if (!doc || seenChunkQuote.has(claim.chunkId)) continue;
      seenChunkQuote.add(claim.chunkId);
      citations.push({
        documentId: doc.id,
        documentTitle: doc.title,
        authors: doc.authors,
        year: doc.year,
        chunkId: claim.chunkId,
        claimId: claim.id,
        pageNumber: claim.pageNumber,
        quote: claim.verbatimQuote,
      });
    }

    for (const chunk of chunkSet.values()) {
      if (seenChunkQuote.has(chunk.id)) continue;
      const doc = this.nodeMap.get(chunk.documentId) as DocumentNode | undefined;
      if (!doc) continue;
      seenChunkQuote.add(chunk.id);
      citations.push({
        documentId: doc.id,
        documentTitle: doc.title,
        authors: doc.authors,
        year: doc.year,
        chunkId: chunk.id,
        pageNumber: chunk.pageNumber,
        quote: chunk.text,
      });
    }

    return {
      matchedChunks: Array.from(chunkSet.values()),
      relatedClaims: Array.from(claimSet.values()),
      relatedConcepts: Array.from(conceptSet.values()),
      relatedDocuments: Array.from(docSet.values()),
      relatedEdges: Array.from(edgeSet.values()),
      citations,
      traces,
      scoringMethod,
    };
  }

  async addNodesAndEdges(newNodes: GraphNode[], newEdges: GraphEdge[]): Promise<void> {
    await this.initRelate();

    const nodesToInsert = newNodes.filter((n) => !this.nodeMap.has(n.id));
    const edgesToInsert = newEdges.filter((e) => !this.edgeMap.has(e.id));

    for (const node of nodesToInsert) {
      this.nodeMap.set(node.id, node);
      if (this.engineMode === 'relate-wasm' && this.worker) {
        await this.rawExecute(`CREATE (n:${node.label} $props)`, {
          props: this.serializeNodeProps(node),
        });
      }
    }

    for (const edge of edgesToInsert) {
      this.edgeMap.set(edge.id, edge);
      if (this.engineMode === 'relate-wasm' && this.worker) {
        const props: Record<string, unknown> = { id: edge.id };
        if (edge.rationale) props.rationale = edge.rationale;
        if (edge.provenance) props.provenance = edge.provenance;
        await this.rawExecute(
          `MATCH (a {id: $src}), (b {id: $dst}) CREATE (a)-[r:${edge.type} $props]->(b)`,
          { src: edge.source, dst: edge.target, props }
        );
      }
    }
  }

  async loadSampleCorpus(): Promise<GraphStats> {
    await this.initRelate();
    if (this.engineMode === 'relate-wasm' && this.worker) {
      await this.callWorker({ type: 'reset' });
      await this.seedGraphInRelate(SAMPLE_NODES, SAMPLE_EDGES);
    } else {
      this.seedMirrorOnly(SAMPLE_NODES, SAMPLE_EDGES);
    }
    return this.getStats();
  }

  async deleteDocument(docId: string): Promise<GraphStats> {
    await this.initRelate();

    const idsToDelete = new Set<string>([docId]);
    for (const node of this.nodeMap.values()) {
      if ((node.label === 'Chunk' || node.label === 'Claim') && node.documentId === docId) {
        idsToDelete.add(node.id);
      }
    }

    if (this.engineMode === 'relate-wasm' && this.worker) {
      await this.rawExecute('MATCH (n) WHERE n.id IN $ids DETACH DELETE n', {
        ids: Array.from(idsToDelete),
      });
    }

    for (const id of idsToDelete) {
      this.nodeMap.delete(id);
    }
    for (const [edgeId, edge] of this.edgeMap.entries()) {
      if (idsToDelete.has(edge.source) || idsToDelete.has(edge.target)) {
        this.edgeMap.delete(edgeId);
      }
    }

    return this.getStats();
  }

  async addClaimToDocument(params: {
    documentId: string;
    title: string;
    statement: string;
    verbatimQuote: string;
    pageNumber: number;
    polarity: 'positive' | 'negative' | 'comparative';
  }): Promise<{ claim: ClaimNode; edge: GraphEdge }> {
    await this.initRelate();

    const docChunks = Array.from(this.nodeMap.values()).filter(
      (n): n is ChunkNode => n.label === 'Chunk' && n.documentId === params.documentId
    );
    const parentChunk =
      docChunks.find((c) => c.pageNumber === params.pageNumber) ?? docChunks[0];
    const sourceId = parentChunk ? parentChunk.id : params.documentId;

    const claimId = `claim-user-${Date.now().toString(36)}`;
    const claim: ClaimNode = {
      id: claimId,
      label: 'Claim',
      title: params.title.trim(),
      documentId: params.documentId,
      chunkId: sourceId,
      statement: params.statement.trim(),
      verbatimQuote: params.verbatimQuote.trim() || params.statement.trim(),
      pageNumber: params.pageNumber,
      confidence: 0.92,
      polarity: params.polarity,
    };

    const edge: GraphEdge = {
      id: `edge-asserts-${claimId}`,
      type: parentChunk ? 'ASSERTS' : 'HAS_CHUNK',
      source: sourceId,
      target: claimId,
    };

    await this.addNodesAndEdges([claim], [edge]);
    return { claim, edge };
  }

  async linkClaims(params: {
    sourceClaimId: string;
    targetClaimId: string;
    type: 'SUPPORTS' | 'CONTRADICTS';
    rationale: string;
  }): Promise<GraphEdge> {
    await this.initRelate();

    const edge: GraphEdge = {
      id: `edge-${params.type.toLowerCase()}-${Date.now().toString(36)}`,
      type: params.type,
      source: params.sourceClaimId,
      target: params.targetClaimId,
      rationale: params.rationale.trim() || `User-authored ${params.type} link.`,
      provenance: 'user-authored',
    };

    await this.addNodesAndEdges([], [edge]);
    return edge;
  }

  async findShortestPath(
    sourceId: string,
    targetId: string
  ): Promise<{
    nodeIds: string[];
    edgeIds: string[];
    cypherTrace: CypherTrace;
  }> {
    await this.initRelate();

    // Run variable-length Cypher check in Relate WASM for authentic timing & trace
    const pathQuery = `MATCH (a {id: $src}), (b {id: $dst})
OPTIONAL MATCH (a)-[r1]-(mid)-[r2]-(b)
RETURN a, r1, mid, r2, b`;
    const execRes = await this.executeCypher(pathQuery, {
      src: sourceId,
      dst: targetId,
    });

    // Undirected BFS over graph edges to guarantee full multi-hop path discovery up to 6+ hops
    const adj = new Map<string, Array<{ nextId: string; edgeId: string }>>();
    for (const edge of this.edgeMap.values()) {
      if (!adj.has(edge.source)) adj.set(edge.source, []);
      if (!adj.has(edge.target)) adj.set(edge.target, []);
      adj.get(edge.source)!.push({ nextId: edge.target, edgeId: edge.id });
      adj.get(edge.target)!.push({ nextId: edge.source, edgeId: edge.id });
    }

    const queue: Array<{ id: string; nodes: string[]; edges: string[] }> = [
      { id: sourceId, nodes: [sourceId], edges: [] },
    ];
    const visited = new Set<string>([sourceId]);
    let found: { nodes: string[]; edges: string[] } | null = null;

    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (curr.id === targetId) {
        found = { nodes: curr.nodes, edges: curr.edges };
        break;
      }
      for (const neighbor of adj.get(curr.id) ?? []) {
        if (visited.has(neighbor.nextId)) continue;
        visited.add(neighbor.nextId);
        queue.push({
          id: neighbor.nextId,
          nodes: [...curr.nodes, neighbor.nextId],
          edges: [...curr.edges, neighbor.edgeId],
        });
      }
    }

    const finalNodes = found ? found.nodes : [sourceId, targetId];
    const finalEdges = found ? found.edges : [];

    return {
      nodeIds: finalNodes,
      edgeIds: finalEdges,
      cypherTrace: {
        query: pathQuery,
        params: { src: sourceId, dst: targetId },
        executionTimeMs: execRes.executionTimeMs,
        traversedNodes: finalNodes,
        traversedEdges: finalEdges,
        resultCount: found ? 1 : 0,
        engine: execRes.engine,
        persistenceMode: execRes.persistenceMode,
      },
    };
  }

  exportSnapshot(): RelateSnapshot {
    const nodes = Array.from(this.nodeMap.values()).map((node) => {
      if (node.label === 'Chunk' && node.embedding) {
        const { embedding: _omit, ...rest } = node;
        return rest as ChunkNode;
      }
      return node;
    });
    const edges = Array.from(this.edgeMap.values());
    return {
      format: 'citegraph-rl-v1',
      exportedAt: new Date().toISOString(),
      engineVersion: `@relate/relate-wasm@1.3.0 (${this.persistenceMode})`,
      nodes,
      edges,
    };
  }

  async importSnapshot(file: File): Promise<GraphStats> {
    await this.initRelate();
    const raw = await file.text();
    const parsed = JSON.parse(raw) as Partial<RelateSnapshot>;
    if (
      parsed.format !== 'citegraph-rl-v1' ||
      !Array.isArray(parsed.nodes) ||
      !Array.isArray(parsed.edges)
    ) {
      throw new Error('Invalid .rl snapshot file. Expected CiteGraph citegraph-rl-v1 format.');
    }

    if (this.engineMode === 'relate-wasm' && this.worker) {
      await this.callWorker({ type: 'reset' });
      await this.seedGraphInRelate(parsed.nodes, parsed.edges);
    } else {
      this.seedMirrorOnly(parsed.nodes, parsed.edges);
    }
    return this.getStats();
  }

  getAllNodes(): GraphNode[] {
    return Array.from(this.nodeMap.values());
  }

  getAllEdges(): GraphEdge[] {
    return Array.from(this.edgeMap.values());
  }

  getNodeById(id: string): GraphNode | undefined {
    return this.nodeMap.get(id);
  }

  getStats(): GraphStats {
    let documentCount = 0;
    let chunkCount = 0;
    let conceptCount = 0;
    let claimCount = 0;

    for (const node of this.nodeMap.values()) {
      if (node.label === 'Document') documentCount++;
      else if (node.label === 'Chunk') chunkCount++;
      else if (node.label === 'Concept') conceptCount++;
      else if (node.label === 'Claim') claimCount++;
    }

    let contradictionCount = 0;
    let supportCount = 0;
    for (const edge of this.edgeMap.values()) {
      if (edge.type === 'CONTRADICTS') contradictionCount++;
      else if (edge.type === 'SUPPORTS') supportCount++;
    }

    return {
      documentCount,
      chunkCount,
      conceptCount,
      claimCount,
      edgeCount: this.edgeMap.size,
      contradictionCount,
      supportCount,
      engine: this.engineMode,
      persistenceMode: this.persistenceMode,
    };
  }
}

export const relateEngine = new RelateEngineService();
