import { GoogleGenAI } from '@google/genai';
import {
  getEdgeProvenance,
  type AgentMessage,
  type ChunkNode,
  type ClaimNode,
  type CypherTrace,
  type DocumentNode,
  type EvidenceCitation,
  type GraphEdge,
  type GraphNode,
  type RagContradictionItem,
  type RagVsGraphResult,
  type StressTestEvidenceItem,
  type StressTestResult,
} from '../types/graph';
import { relateEngine } from './relateEngine';

const API_KEY_STORAGE = 'citegraph_gemini_api_key';

export function getStoredApiKey(): string {
  if (typeof localStorage === 'undefined') return '';
  return localStorage.getItem(API_KEY_STORAGE) ?? '';
}

export function setStoredApiKey(key: string): void {
  if (typeof localStorage === 'undefined') return;
  const trimmed = key.trim();
  if (trimmed) {
    localStorage.setItem(API_KEY_STORAGE, trimmed);
  } else {
    localStorage.removeItem(API_KEY_STORAGE);
  }
}

export function clearStoredApiKey(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(API_KEY_STORAGE);
}

interface ContradictionPair {
  sourceDoc: DocumentNode;
  sourceClaim: ClaimNode;
  targetDoc: DocumentNode;
  targetClaim: ClaimNode;
  edge: GraphEdge;
}

function collectContradictionPairs(): ContradictionPair[] {
  const edges = relateEngine.getAllEdges().filter((e) => e.type === 'CONTRADICTS');
  const pairs: ContradictionPair[] = [];

  for (const edge of edges) {
    const sourceClaim = relateEngine.getNodeById(edge.source) as ClaimNode | undefined;
    const targetClaim = relateEngine.getNodeById(edge.target) as ClaimNode | undefined;
    if (!sourceClaim || !targetClaim) continue;

    const sourceDoc = relateEngine.getNodeById(sourceClaim.documentId) as DocumentNode | undefined;
    const targetDoc = relateEngine.getNodeById(targetClaim.documentId) as DocumentNode | undefined;
    if (!sourceDoc || !targetDoc) continue;

    pairs.push({ sourceDoc, sourceClaim, targetDoc, targetClaim, edge });
  }

  return pairs;
}

function synthesizeDeterministicAnswer(
  userQuery: string,
  traversal: Awaited<ReturnType<typeof relateEngine.hybridSearchAndTraverse>>,
  contradictions: ContradictionPair[],
  isContradictionQuery: boolean
): string {
  const qLower = userQuery.toLowerCase();

  if (isContradictionQuery) {
    if (contradictions.length === 0) {
      return 'No `CONTRADICTS` links found in the active Relate graph.';
    }
    const lines = [
      `### ${contradictions.length} Cross-Paper Contradictions`,
      '',
    ];
    contradictions.forEach((pair, idx) => {
      lines.push(
        `**${idx + 1}. ${pair.sourceDoc.authors} (${pair.sourceDoc.year}) vs. ${pair.targetDoc.authors} (${pair.targetDoc.year})**`
      );
      lines.push(
        `- **Refutes** [${pair.sourceDoc.authors}, p.${pair.sourceClaim.pageNumber}]: ${pair.sourceClaim.title}`
      );
      lines.push(
        `- **Disputed** [${pair.targetDoc.authors}, p.${pair.targetClaim.pageNumber}]: ${pair.targetClaim.title}`
      );
      lines.push('');
    });
    return lines.join('\n');
  }

  if (qLower.includes('cot') || qLower.includes('faithfulness')) {
    const cotContradictions = contradictions.filter(
      (p) =>
        p.sourceClaim.id.includes('turpin') ||
        p.targetClaim.id.includes('wei') ||
        p.sourceClaim.statement.toLowerCase().includes('cot')
    );
    const lines = [
      '### CoT Accuracy vs. Faithfulness',
      '',
      '1. **Accuracy (`SUPPORTS`):** Intermediate CoT steps boost multi-step reasoning above ~100B parameters [Wei et al., 2022, p.1].',
      '2. **Faithfulness (`CONTRADICTS`):** Turpin et al. (2023, p.2 & p.5) refute Wei et al. (p.4) — spurious prompt biases drop accuracy up to **36%** while rationales omit the bias.',
      '',
    ];
    if (cotContradictions.length > 0) {
      lines.push(
        `Traversed **${cotContradictions.length}** \`CONTRADICTS\` links between \`Turpin 2023\` and \`Wei 2022\`.`
      );
    }
    return lines.join('\n');
  }

  if (qLower.includes('graph-rag') || qLower.includes('graph rag') || qLower.includes('long-context')) {
    return [
      '### Why Graph-RAG Beats Flat Long Context',
      '',
      '1. **Lost in the Middle:** Accuracy drops **>20 pts** on 20-doc QA when evidence sits mid-context [Liu et al., 2023, p.6].',
      '2. **Chunk Fragmentation:** Flat vector top-k misses corpus-wide structure and degrades synthesis [Edge et al., 2024, p.2 & p.11].',
      '3. **Multi-Hop Structure:** Entity-claim graphs + community summaries preserve explicit `SUPPORTS` & `CONTRADICTS` paths [Edge et al., 2024, p.5].',
    ].join('\n');
  }

  // General deterministic Graph-RAG answer for any custom query
  const topClaims = traversal.relatedClaims.slice(0, 4);
  const topDocs = traversal.relatedDocuments;
  const topConcepts = traversal.relatedConcepts.slice(0, 4);
  const supportEdges = traversal.relatedEdges.filter((e) => e.type === 'SUPPORTS');
  const contradictEdges = traversal.relatedEdges.filter((e) => e.type === 'CONTRADICTS');
  const citesEdges = traversal.relatedEdges.filter((e) => e.type === 'CITES');

  const lines = [
    `### Synthesis (${topDocs.length} Papers · ${traversal.matchedChunks.length} Chunks)`,
    '',
  ];

  if (topClaims.length > 0) {
    for (const claim of topClaims) {
      const doc = relateEngine.getNodeById(claim.documentId) as DocumentNode | undefined;
      const ref = doc ? `${doc.authors}, ${doc.year}, p.${claim.pageNumber}` : `p.${claim.pageNumber}`;
      lines.push(`- **${claim.title}** [${ref}]`);
    }
    lines.push('');
  } else {
    for (const chunk of traversal.matchedChunks.slice(0, 3)) {
      const doc = relateEngine.getNodeById(chunk.documentId) as DocumentNode | undefined;
      const ref = doc ? `${doc.authors}, ${doc.year}, p.${chunk.pageNumber}` : `p.${chunk.pageNumber}`;
      lines.push(`- [${ref}] ${chunk.text}`);
    }
    lines.push('');
  }

  if (contradictEdges.length > 0 || supportEdges.length > 0 || citesEdges.length > 0) {
    for (const edge of contradictEdges.slice(0, 2)) {
      lines.push(`- \`CONTRADICTS\`: ${edge.rationale || `${edge.source} vs ${edge.target}`}`);
    }
    for (const edge of supportEdges.slice(0, 2)) {
      lines.push(`- \`SUPPORTS\`: ${edge.rationale || `${edge.source} -> ${edge.target}`}`);
    }
    for (const edge of citesEdges.slice(0, 2)) {
      lines.push(`- \`CITES\`: ${edge.rationale || `${edge.source} -> ${edge.target}`}`);
    }
    lines.push('');
  }

  if (topConcepts.length > 0) {
    lines.push(
      `**Concepts:** ${topConcepts.map((c) => `\`${c.title}\``).join(', ')}`
    );
  }

  return lines.join('\n');
}

async function synthesizeWithGemini(
  apiKey: string,
  userQuery: string,
  traversal: Awaited<ReturnType<typeof relateEngine.hybridSearchAndTraverse>>,
  contradictions: ContradictionPair[]
): Promise<string | null> {
  try {
    const ai = new GoogleGenAI({ apiKey });

    const evidenceBlock = traversal.citations
      .slice(0, 8)
      .map(
        (c, i) =>
          `[${i + 1}] ${c.authors} (${c.year}), "${c.documentTitle}", p.${c.pageNumber}:\n"${c.quote}"`
      )
      .join('\n\n');

    const edgesBlock = traversal.relatedEdges
      .filter((e) => e.type === 'CONTRADICTS' || e.type === 'SUPPORTS' || e.type === 'CITES')
      .map((e) => `- (${e.source})-[:${e.type}]->(${e.target})${e.rationale ? `: ${e.rationale}` : ''}`)
      .join('\n');

    const contradictionBlock = contradictions
      .map(
        (p) =>
          `- ${p.sourceDoc.authors} (${p.sourceDoc.year}, p.${p.sourceClaim.pageNumber}) "${p.sourceClaim.title}" CONTRADICTS ${p.targetDoc.authors} (${p.targetDoc.year}, p.${p.targetClaim.pageNumber}) "${p.targetClaim.title}"`
      )
      .join('\n');

    const prompt = `You are CiteGraph, a precise scientific literature research assistant backed by a Neo4j Relate property graph.
Answer the user's research question strictly using the retrieved graph evidence and typed relationships below.
Always cite specific authors, years, and page numbers (e.g. [Turpin et al., 2023, p.2]). Be concise, analytical, and highlight contradictions or supporting evidence explicitly.

USER QUESTION:
${userQuery}

RETRIEVED VERBATIM EVIDENCE:
${evidenceBlock}

TRAVERSED GRAPH RELATIONSHIPS:
${edgesBlock || 'None'}

CROSS-PAPER CONTRADICTIONS IN GRAPH:
${contradictionBlock || 'None'}`;

    for (const model of ['gemini-3.8-flash', 'gemini-3.8-flash-lite', 'gemini-2.5-flash']) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
        });
        const text = response.text?.trim();
        if (text) return text;
      } catch {
        // Try next model or fall back to deterministic Graph-RAG
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function runResearchQuery(userQuery: string): Promise<AgentMessage> {
  const qLower = userQuery.toLowerCase();
  const isContradictionQuery =
    qLower.includes('contradict') ||
    qLower.includes('conflict') ||
    qLower.includes('disagree') ||
    qLower.includes('dispute');

  const traces: CypherTrace[] = [];
  const highlightedNodes = new Set<string>();
  const highlightedEdges = new Set<string>();
  const citations: EvidenceCitation[] = [];

  // Always run hybrid search + 2-hop Cypher traversal
  const traversal = await relateEngine.hybridSearchAndTraverse(userQuery, 5);
  traces.push(...traversal.traces);

  traversal.traces.forEach((t) => {
    t.traversedNodes.forEach((id) => highlightedNodes.add(id));
    t.traversedEdges.forEach((id) => highlightedEdges.add(id));
  });
  traversal.relatedEdges.forEach((e) => highlightedEdges.add(e.id));
  citations.push(...traversal.citations);

  // If query involves contradictions or CoT comparisons, execute explicit 6-hop contradiction Cypher
  if (isContradictionQuery || qLower.includes('cot') || qLower.includes('scaling')) {
    const contraRes = await relateEngine.findContradictions();
    traces.unshift({
      query: contraRes.cypherUsed,
      executionTimeMs: contraRes.executionTimeMs,
      traversedNodes: contraRes.traversedNodes,
      traversedEdges: contraRes.traversedEdges,
      resultCount: contraRes.records.length,
      engine: contraRes.engine,
      persistenceMode: contraRes.persistenceMode,
      error: contraRes.error,
    });

    if (isContradictionQuery) {
      // Focus graph highlights cleanly on the contradiction subgraph
      highlightedNodes.clear();
      highlightedEdges.clear();
      contraRes.traversedNodes.forEach((id) => highlightedNodes.add(id));
      contraRes.traversedEdges.forEach((id) => highlightedEdges.add(id));
    } else {
      contraRes.traversedNodes.forEach((id) => highlightedNodes.add(id));
      contraRes.traversedEdges.forEach((id) => highlightedEdges.add(id));
    }
  }

  const contradictionPairs = collectContradictionPairs();
  if (isContradictionQuery) {
    const seen = new Set<string>();
    const contraCitations: EvidenceCitation[] = [];
    for (const pair of contradictionPairs) {
      for (const [doc, claim] of [
        [pair.sourceDoc, pair.sourceClaim],
        [pair.targetDoc, pair.targetClaim],
      ] as const) {
        if (seen.has(claim.id)) continue;
        seen.add(claim.id);
        contraCitations.push({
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
    }
    if (contraCitations.length > 0) {
      citations.splice(0, citations.length, ...contraCitations);
    }
  }

  const apiKey = getStoredApiKey();
  let answerText: string | null = null;
  let mode: 'gemini' | 'deterministic-graph-rag' = 'deterministic-graph-rag';

  if (apiKey) {
    answerText = await synthesizeWithGemini(apiKey, userQuery, traversal, contradictionPairs);
    if (answerText) {
      mode = 'gemini';
    }
  }

  if (!answerText) {
    answerText = synthesizeDeterministicAnswer(
      userQuery,
      traversal,
      contradictionPairs,
      isContradictionQuery
    );
  }

  return {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role: 'assistant',
    content: answerText,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    mode,
    traces,
    citations: citations.slice(0, 6),
    highlightedNodeIds: Array.from(highlightedNodes),
    highlightedEdgeIds: Array.from(highlightedEdges),
  };
}

export async function runRagVsGraphBenchmark(
  query: string,
  topK = 3
): Promise<RagVsGraphResult> {
  const allNodes = relateEngine.getAllNodes();
  const allEdges = relateEngine.getAllEdges();
  const totalDocs = allNodes.filter((n) => n.label === 'Document').length;
  const totalChunks = allNodes.filter((n) => n.label === 'Chunk').length;
  const typedSemanticEdges = allEdges.filter(
    (e) => e.type === 'CONTRADICTS' || e.type === 'SUPPORTS' || e.type === 'CITES'
  );
  const curatedEdges = typedSemanticEdges.filter(
    (e) => getEdgeProvenance(e) === 'curated-seed'
  ).length;
  const autoOrUserEdges = typedSemanticEdges.length - curatedEdges;

  // 1. Flat Top-K Chunk Retrieval ONLY (no Relate edges, no multi-hop Cypher)
  const flat = await relateEngine.rankChunks(query, topK);
  const flatDocIds = Array.from(new Set(flat.hits.map((h) => h.document.id)));
  const flatChunkIdSet = new Set(flat.hits.map((h) => h.chunk.id));
  const flatClaimsSurfaced = allNodes.filter(
    (n): n is ClaimNode => n.label === 'Claim' && flatChunkIdSet.has(n.chunkId)
  ).length;

  const naiveBullets =
    flat.hits.length > 0
      ? flat.hits
          .map(
            (hit, idx) =>
              `${idx + 1}. **${hit.document.authors} (${hit.document.year}, p.${hit.chunk.pageNumber})** [score ${hit.score.toFixed(2)}]: "${hit.chunk.text.slice(0, 155)}${hit.chunk.text.length > 155 ? '...' : ''}"`
          )
          .join('\n')
      : 'No matching chunks retrieved.';

  const naiveAnswer = [
    `Retrieved top-${flat.hits.length} chunks across ${flatDocIds.length} paper(s) via flat similarity.`,
    `Flat chunk ranking inspects no Claim or CONTRADICTS/SUPPORTS edges:`,
    '',
    naiveBullets,
  ].join('\n');

  // 2. Relate 6-Hop Cypher 25 Traversal + Graph-RAG Synthesis
  const traversal = await relateEngine.hybridSearchAndTraverse(query, topK);
  const contraRes = await relateEngine.findContradictions();

  const traces: CypherTrace[] = [
    {
      query: contraRes.cypherUsed,
      executionTimeMs: contraRes.executionTimeMs,
      traversedNodes: contraRes.traversedNodes,
      traversedEdges: contraRes.traversedEdges,
      resultCount: contraRes.records.length,
      engine: contraRes.engine,
      persistenceMode: contraRes.persistenceMode,
      error: contraRes.error,
    },
    ...traversal.traces,
  ];

  const allContradictions = collectContradictionPairs();
  const traversedDocIds = new Set(traversal.relatedDocuments.map((d) => d.id));
  const traversedClaimIds = new Set(traversal.relatedClaims.map((c) => c.id));
  const qLower = query.toLowerCase();
  const isBroadContradiction =
    qLower.includes('contradict') ||
    qLower.includes('conflict') ||
    qLower.includes('disagree');

  const relevantContradictions: RagContradictionItem[] = isBroadContradiction
    ? allContradictions
    : allContradictions.filter(
        (pair) =>
          traversedClaimIds.has(pair.sourceClaim.id) ||
          traversedClaimIds.has(pair.targetClaim.id) ||
          traversedDocIds.has(pair.sourceDoc.id) ||
          traversedDocIds.has(pair.targetDoc.id)
      );

  const graphAnswer = synthesizeDeterministicAnswer(
    query,
    traversal,
    relevantContradictions.length > 0 ? relevantContradictions : allContradictions,
    isBroadContradiction
  );

  const graphDocSet = new Map<string, DocumentNode>();
  traversal.relatedDocuments.forEach((d) => graphDocSet.set(d.id, d));
  relevantContradictions.forEach((p) => {
    graphDocSet.set(p.sourceDoc.id, p.sourceDoc);
    graphDocSet.set(p.targetDoc.id, p.targetDoc);
  });

  const relevantUnionDocIds = new Set<string>([
    ...flatDocIds,
    ...Array.from(graphDocSet.keys()),
  ]);
  const flatDocSet = new Set(flatDocIds);
  const graphOnlyDocIds = Array.from(graphDocSet.keys()).filter(
    (id) => !flatDocSet.has(id)
  );
  const denom = Math.max(1, relevantUnionDocIds.size);
  const relevantDocCoveragePct = Math.round((flatDocSet.size / denom) * 100);
  const graphDocCoveragePct = Math.round((graphDocSet.size / denom) * 100);

  const highlightedNodes = new Set<string>();
  const highlightedEdges = new Set<string>();
  traces.forEach((t) => {
    t.traversedNodes.forEach((id) => highlightedNodes.add(id));
    t.traversedEdges.forEach((id) => highlightedEdges.add(id));
  });
  traversal.relatedEdges.forEach((e) => highlightedEdges.add(e.id));

  return {
    query,
    corpusStats: {
      totalDocs,
      totalChunks,
      totalTypedEdges: typedSemanticEdges.length,
      curatedEdges,
      autoOrUserEdges,
    },
    flatTopK: {
      chunks: flat.hits,
      matchedDocIds: flatDocIds,
      relevantDocCoveragePct,
      claimsSurfaced: flatClaimsSurfaced,
      naiveAnswer,
      missedContradictions: relevantContradictions,
      graphOnlyDocIds,
      executionTimeMs: flat.executionTimeMs,
      scoringMethod: flat.scoringMethod,
    },
    relateGraph: {
      answer: graphAnswer,
      matchedDocs: Array.from(graphDocSet.values()),
      matchedClaims: traversal.relatedClaims,
      docCoveragePct: graphDocCoveragePct,
      contradictions: relevantContradictions,
      supportEdges: traversal.relatedEdges.filter((e) => e.type === 'SUPPORTS'),
      traces,
      highlightedNodeIds: Array.from(highlightedNodes),
      highlightedEdgeIds: Array.from(highlightedEdges),
    },
  };
}

export async function runClaimStressTest(hypothesis: string): Promise<StressTestResult> {
  const rankedClaims = await relateEngine.rankClaims(hypothesis, 4);

  if (rankedClaims.length === 0) {
    const fallbackRes = await relateEngine.executeCypher(
      'MATCH (d:Document)-[:HAS_CHUNK]->(c:Chunk)-[:ASSERTS]->(cl:Claim) RETURN d, c, cl LIMIT 5'
    );
    return {
      hypothesis,
      verdict: 'INSUFFICIENT_EVIDENCE',
      signalStrength: 0,
      signalNote:
        'No Claim node in the active Relate graph matched the query tokens above threshold (0.05).',
      summary:
        'Insufficient graph evidence: no matching Claim nodes were found in Relate. Upload a relevant paper or author a Claim node to stress-test this hypothesis.',
      reasoningSteps: [
        'Ran hybrid claim ranking across all Claim nodes in Relate; 0 claims passed minimum lexical/embedding similarity threshold.',
        'Executed fallback Relate Cypher check to verify corpus accessibility without matching targets.',
      ],
      provenanceBreakdown: { curated: 0, autoExtracted: 0, userAuthored: 0 },
      refutingEvidence: [],
      supportingEvidence: [],
      indirectPeerEvidence: [],
      cascadeImpactNodes: [],
      cypherTrace: {
        query: fallbackRes.cypherUsed,
        executionTimeMs: fallbackRes.executionTimeMs,
        traversedNodes: fallbackRes.traversedNodes,
        traversedEdges: fallbackRes.traversedEdges,
        resultCount: fallbackRes.records.length,
        engine: fallbackRes.engine,
        persistenceMode: fallbackRes.persistenceMode,
        error: fallbackRes.error,
      },
      highlightedNodeIds: [],
      highlightedEdgeIds: [],
    };
  }

  const anchor = rankedClaims[0];
  const anchorChunk = relateEngine.getNodeById(anchor.claim.chunkId) as ChunkNode | undefined;
  const claimIds = rankedClaims.map((r) => r.claim.id);
  const neighborhoodRes = await relateEngine.expandClaimNeighborhood(claimIds);

  const allEdges = relateEngine.getAllEdges();
  const refutingEvidence: StressTestEvidenceItem[] = [];
  const supportingEvidence: StressTestEvidenceItem[] = [];
  const indirectPeerEvidence: StressTestEvidenceItem[] = [];
  const seenEvidence = new Set<string>();
  const highlightedNodes = new Set<string>([anchor.claim.id, anchor.document.id]);
  const highlightedEdges = new Set<string>();

  const provenanceBreakdown = {
    curated: 0,
    autoExtracted: 0,
    userAuthored: 0,
  };

  let incomingRefutes = 0;
  let outgoingRefutes = 0;
  let supportsCount = 0;

  // Inspect ONLY edges directly connected to the matched anchor claim
  for (const edge of allEdges) {
    if (edge.type !== 'CONTRADICTS' && edge.type !== 'SUPPORTS') continue;
    const touchesAnchor = edge.source === anchor.claim.id || edge.target === anchor.claim.id;
    if (!touchesAnchor) continue;

    const otherId = edge.source === anchor.claim.id ? edge.target : edge.source;
    const otherClaim = relateEngine.getNodeById(otherId) as ClaimNode | undefined;
    if (!otherClaim) continue;
    const otherDoc = relateEngine.getNodeById(otherClaim.documentId) as
      | DocumentNode
      | undefined;
    if (!otherDoc) continue;

    highlightedNodes.add(otherClaim.id);
    highlightedNodes.add(otherDoc.id);
    highlightedEdges.add(edge.id);

    const prov = getEdgeProvenance(edge);
    if (prov === 'curated-seed') provenanceBreakdown.curated++;
    else if (prov === 'user-authored') provenanceBreakdown.userAuthored++;
    else provenanceBreakdown.autoExtracted++;

    const key = `${edge.type}:${otherClaim.id}`;
    if (seenEvidence.has(key)) continue;
    seenEvidence.add(key);

    const directionLabel =
      edge.source === otherClaim.id
        ? `${otherDoc.authors} (${otherDoc.year}, p.${otherClaim.pageNumber}) -[:${edge.type}]-> ${anchor.document.authors} (${anchor.document.year}, p.${anchor.claim.pageNumber})`
        : `${anchor.document.authors} (${anchor.document.year}, p.${anchor.claim.pageNumber}) -[:${edge.type}]-> ${otherDoc.authors} (${otherDoc.year}, p.${otherClaim.pageNumber})`;

    if (edge.type === 'CONTRADICTS') {
      if (edge.target === anchor.claim.id) {
        incomingRefutes++;
      } else {
        outgoingRefutes++;
      }
      refutingEvidence.push({
        relation: 'CONTRADICTS',
        claim: otherClaim,
        document: otherDoc,
        edge,
        provenance: prov,
        graphPath: directionLabel,
        similarity: anchor.score,
      });
    } else {
      supportsCount++;
      supportingEvidence.push({
        relation: 'SUPPORTS',
        claim: otherClaim,
        document: otherDoc,
        edge,
        provenance: prov,
        graphPath: directionLabel,
        similarity: anchor.score,
      });
    }
  }

  // Collect indirect peer claims (top-ranked alternatives with no direct edge to anchor)
  const linkedClaimIds = new Set<string>([
    anchor.claim.id,
    ...refutingEvidence.map((e) => e.claim.id),
    ...supportingEvidence.map((e) => e.claim.id),
  ]);
  for (const peer of rankedClaims.slice(1)) {
    if (linkedClaimIds.has(peer.claim.id) || peer.score < 0.25) continue;
    indirectPeerEvidence.push({
      relation: 'INDIRECT_PEER',
      claim: peer.claim,
      document: peer.document,
      graphPath: `No direct edge to anchor · token/vector match ${(peer.score * 100).toFixed(0)}%`,
      similarity: peer.score,
    });
  }

  // Cascade impact: connected Claims & Documents linked inside the traversed Relate subgraph
  const cascadeMap = new Map<string, GraphNode>();
  for (const nodeId of neighborhoodRes.traversedNodes) {
    if (nodeId === anchor.claim.id || nodeId === anchor.document.id) continue;
    const node = relateEngine.getNodeById(nodeId);
    if (node && (node.label === 'Claim' || node.label === 'Document')) {
      cascadeMap.set(node.id, node);
    }
  }

  // Transparent epistemic verdict classification
  let verdict: StressTestResult['verdict'] = 'INSUFFICIENT_EVIDENCE';
  let signalStrength = 50;
  let summary = '';
  const reasoningSteps: string[] = [
    `Matched anchor claim "${anchor.claim.title}" [${anchor.document.authors}, ${anchor.document.year}, p.${anchor.claim.pageNumber}] with ${(anchor.score * 100).toFixed(0)}% lexical/embedding similarity.`,
    `Executed Relate Cypher 25 neighborhood traversal (${neighborhoodRes.executionTimeMs.toFixed(2)} ms): found ${incomingRefutes} incoming CONTRADICTS, ${outgoingRefutes} outgoing CONTRADICTS, and ${supportsCount} direct SUPPORTS edges.`,
  ];

  if (incomingRefutes > 0 && supportsCount === 0 && outgoingRefutes === 0) {
    verdict = 'REFUTED';
    signalStrength = Math.max(10, 35 - incomingRefutes * 10);
    summary = `Matched claim [${anchor.document.authors}, ${anchor.document.year}, p.${anchor.claim.pageNumber}] is directly targeted by ${incomingRefutes} incoming CONTRADICTS edge(s) with 0 supporting cross-paper edges.`;
    reasoningSteps.push(
      `Classified as REFUTED because incoming CONTRADICTS edges directly challenge the matched claim without corroborating support.`
    );
  } else if (incomingRefutes > 0 || outgoingRefutes > 0) {
    verdict = 'CONTRADICTION';
    signalStrength = Math.max(25, Math.min(75, 50 + supportsCount * 10 - incomingRefutes * 10));
    summary = `Active scientific contradiction detected: ${incomingRefutes} incoming refutation(s), ${outgoingRefutes} outgoing challenge(s), and ${supportsCount} supporting edge(s) attached to [${anchor.document.authors}, ${anchor.document.year}, p.${anchor.claim.pageNumber}].`;
    reasoningSteps.push(
      `Classified as CONTRADICTION because the anchor claim participates in conflicting directional edges across papers.`
    );
  } else if (supportsCount > 0) {
    verdict = 'SUPPORTED';
    signalStrength = Math.min(92, 68 + supportsCount * 8);
    summary = `Corroborated by ${supportsCount} direct SUPPORTS edge(s) in Relate with 0 contradicting links attached to [${anchor.document.authors}, ${anchor.document.year}, p.${anchor.claim.pageNumber}].`;
    reasoningSteps.push(
      `Classified as SUPPORTED because explicit SUPPORTS edges reinforce the matched claim and 0 CONTRADICTS links were found.`
    );
  } else {
    verdict = 'INSUFFICIENT_EVIDENCE';
    signalStrength = Math.round(Math.min(60, 35 + anchor.score * 25));
    summary = `Matched "${anchor.claim.title}" [${anchor.document.authors}, ${anchor.document.year}, p.${anchor.claim.pageNumber}], but it has 0 direct SUPPORTS or CONTRADICTS links to other claims yet.`;
    reasoningSteps.push(
      `Classified as INSUFFICIENT EVIDENCE because no direct cross-paper SUPPORTS/CONTRADICTS edge targets or originates from this claim (${indirectPeerEvidence.length} indirect topic-adjacent peer(s) shown separately).`
    );
  }

  const provNotes: string[] = [];
  if (provenanceBreakdown.curated > 0) provNotes.push(`${provenanceBreakdown.curated} curated seed`);
  if (provenanceBreakdown.autoExtracted > 0) provNotes.push(`${provenanceBreakdown.autoExtracted} auto-extracted`);
  if (provenanceBreakdown.userAuthored > 0) provNotes.push(`${provenanceBreakdown.userAuthored} user-authored`);
  if (provNotes.length > 0) {
    reasoningSteps.push(`Edge provenance mix: ${provNotes.join(', ')}.`);
  }

  const signalNote =
    `Heuristic graph signal (not a statistical probability): reflects anchor match (${(anchor.score * 100).toFixed(0)}%) and explicit Relate edge balance (+${supportsCount} SUPPORTS, -${incomingRefutes} incoming / ${outgoingRefutes} outgoing CONTRADICTS).`;

  return {
    hypothesis,
    verdict,
    signalStrength,
    signalNote,
    summary,
    reasoningSteps,
    provenanceBreakdown,
    anchorClaim: {
      claim: anchor.claim,
      document: anchor.document,
      chunkTitle: anchorChunk?.title,
      similarity: anchor.score,
    },
    refutingEvidence,
    supportingEvidence,
    indirectPeerEvidence,
    cascadeImpactNodes: Array.from(cascadeMap.values()).slice(0, 6),
    cypherTrace: {
      query: neighborhoodRes.cypherUsed,
      params: { claimIds },
      executionTimeMs: neighborhoodRes.executionTimeMs,
      traversedNodes: Array.from(highlightedNodes),
      traversedEdges: Array.from(highlightedEdges),
      resultCount: neighborhoodRes.records.length,
      engine: neighborhoodRes.engine,
      persistenceMode: neighborhoodRes.persistenceMode,
      error: neighborhoodRes.error,
    },
    highlightedNodeIds: Array.from(highlightedNodes),
    highlightedEdgeIds: Array.from(highlightedEdges),
  };
}
