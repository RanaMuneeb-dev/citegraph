import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  ChunkNode,
  ClaimNode,
  ConceptNode,
  DocumentNode,
  GraphEdge,
  GraphNode,
} from '../types/graph';
import { relateEngine } from './relateEngine';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const API_KEY_STORAGE = 'citegraph_gemini_api_key';

interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export type IngestionStage = 'parsing' | 'chunking' | 'extracting' | 'writing';

export interface IngestionResult {
  document: DocumentNode;
  addedNodes: GraphNode[];
  addedEdges: GraphEdge[];
  usedGeminiExtraction: boolean;
}

const DOMAIN_CONCEPT_KEYWORDS: Array<{ id: string; title: string; domain: string; pattern: RegExp }> = [
  { id: 'concept-cot', title: 'Chain-of-Thought Reasoning', domain: 'Prompting & Reasoning', pattern: /\bchain[- ]of[- ]thought|cot\b/i },
  { id: 'concept-faithfulness', title: 'Explanation Faithfulness', domain: 'Interpretability', pattern: /\bfaithful|unfaithful|post[- ]hoc\b/i },
  { id: 'concept-scaling-laws', title: 'Neural Scaling Laws', domain: 'Pretraining Dynamics', pattern: /\bscaling law|power[- ]law|flops\b/i },
  { id: 'concept-graph-rag', title: 'Graph-RAG Architecture', domain: 'Retrieval-Augmented Generation', pattern: /\bgraph[- ]?rag|knowledge graph|entity graph\b/i },
  { id: 'concept-long-context', title: 'Flat Long-Context Windows', domain: 'Context Utilization', pattern: /\blong[- ]context|context window|lost in the middle\b/i },
  { id: 'concept-multi-hop', title: 'Multi-Hop Graph Traversal', domain: 'Knowledge Graphs', pattern: /\bmulti[- ]hop|traversal|cypher\b/i },
];

const CLAIM_VERB_RE =
  /\b(demonstrate|demonstrates|show|shows|prove|proves|reveal|reveals|outperform|outperforms|degrade|degrades|contradict|contradicts|refute|refutes|improve|improves|achieve|achieves|find|finds|require|requires|drop|drops)\b/i;

const NEGATIVE_RE =
  /\b(fail|fails|drop|drops|degrade|degrades|unfaithful|omit|omits|insufficient|contrary|undertrained|misrepresent|cannot|not)\b/i;

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
}

async function extractPdfPages(file: File): Promise<ExtractedPage[]> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;
  const pages: ExtractedPage[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const textContent = await page.getTextContent();
    const strings = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean);
    const pageText = strings.join(' ').replace(/\s+/g, ' ').trim();
    if (pageText.length > 0) {
      pages.push({ pageNumber: p, text: pageText });
    }
  }

  return pages;
}

async function extractTextPages(file: File): Promise<ExtractedPage[]> {
  const raw = await file.text();
  const sections = raw
    .split(/\n(?=#{1,3}\s)|\n{2,}/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);

  if (sections.length === 0 && raw.trim().length > 0) {
    return [{ pageNumber: 1, text: raw.trim() }];
  }

  return sections.map((text, idx) => ({
    pageNumber: Math.floor(idx / 3) + 1,
    text,
  }));
}

function inferMetadata(fileName: string, firstPageText: string): {
  title: string;
  authors: string;
  year: number;
  venue: string;
} {
  const cleanName = fileName.replace(/\.(pdf|md|markdown|txt)$/i, '').replace(/[_-]+/g, ' ').trim();
  const headingMatch = firstPageText.match(/^#\s+(.+)$/m);
  const title = headingMatch ? headingMatch[1].trim() : cleanName || 'Uploaded Research Document';

  const yearMatch = firstPageText.match(/\b(19\d{2}|20[0-2]\d)\b/);
  const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();

  const authorMatch = firstPageText.match(/\b([A-Z][a-z]+ et al\.)/);
  const authors = authorMatch ? authorMatch[1] : 'Uploaded Author(s)';

  return {
    title: title.slice(0, 140),
    authors,
    year,
    venue: fileName.toLowerCase().endsWith('.pdf') ? 'PDF Upload' : 'Markdown Upload',
  };
}

function splitSentences(text: string): string[] {
  // Split only at real sentence boundaries (avoid splitting inside "et al.", "e.g.", "i.e.", "p.4")
  const normalized = text.replace(/\s+/g, ' ').trim();
  const protectedText = normalized
    .replace(/\b(et al|e\.g|i\.e|vs|Dr|Prof|Fig|Eq|Sec)\./gi, '$1<DOT>')
    .replace(/([.!?])\s+(?=[A-Z(])/g, '$1\n');
  return protectedText
    .split('\n')
    .map((s) => s.replace(/<DOT>/g, '.').trim())
    .filter(Boolean);
}

function splitIntoChunks(
  docId: string,
  docTitle: string,
  pages: ExtractedPage[]
): ChunkNode[] {
  const chunks: ChunkNode[] = [];
  let idx = 1;

  for (const page of pages) {
    const clean = page.text.replace(/^#+\s*/gm, '').trim();
    if (clean.length < 25) continue;

    // Split long pages into ~550-char semantic segments on sentence boundaries
    const sentences = splitSentences(clean);
    let buffer = '';

    for (const sentence of sentences) {
      if ((buffer + ' ' + sentence).length > 580 && buffer.length > 100) {
        const chunkText = buffer.trim();
        chunks.push({
          id: `${docId}-chunk-${idx}`,
          label: 'Chunk',
          title: `${docTitle.slice(0, 26)} p.${page.pageNumber} (#${idx})`,
          documentId: docId,
          pageNumber: page.pageNumber,
          section: `Page ${page.pageNumber}`,
          text: chunkText,
          tokenCount: chunkText.split(/\s+/).length,
        });
        idx++;
        buffer = sentence;
      } else {
        buffer = buffer ? `${buffer} ${sentence}` : sentence;
      }
    }

    if (buffer.trim().length > 20) {
      const chunkText = buffer.trim();
      chunks.push({
        id: `${docId}-chunk-${idx}`,
        label: 'Chunk',
        title: `${docTitle.slice(0, 26)} p.${page.pageNumber} (#${idx})`,
        documentId: docId,
        pageNumber: page.pageNumber,
        section: `Page ${page.pageNumber}`,
        text: chunkText,
        tokenCount: chunkText.split(/\s+/).length,
      });
      idx++;
    }

    if (chunks.length >= 12) break;
  }

  return chunks;
}

async function extractWithGemini(
  apiKey: string,
  docTitle: string,
  chunks: ChunkNode[],
  existingClaims: ClaimNode[]
): Promise<{
  concepts: Array<{ title: string; domain: string; definition: string }>;
  claims: Array<{
    chunkId: string;
    title: string;
    statement: string;
    verbatimQuote: string;
    polarity: 'positive' | 'negative' | 'comparative';
    relatedClaimId?: string;
    relationType?: 'SUPPORTS' | 'CONTRADICTS';
    rationale?: string;
  }>;
} | null> {
  try {
    const ai = new GoogleGenAI({ apiKey });
    const chunkContext = chunks
      .slice(0, 8)
      .map((c) => `[${c.id} | p.${c.pageNumber}] ${c.text}`)
      .join('\n');
    const existingContext = existingClaims
      .slice(0, 12)
      .map((cl) => `[${cl.id}] ${cl.title}: ${cl.statement}`)
      .join('\n');

    const prompt = `Analyze this newly uploaded research paper "${docTitle}" and extract up to 4 key concepts and up to 4 atomic scientific claims.
Where a new claim clearly supports or contradicts an existing claim ID listed below, link it via relatedClaimId and relationType ("SUPPORTS" or "CONTRADICTS").

CHUNKS:
${chunkContext}

EXISTING CORPUS CLAIMS:
${existingContext}`;

    for (const model of ['gemini-3.8-flash', 'gemini-3.8-flash-lite', 'gemini-2.5-flash']) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                concepts: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      domain: { type: Type.STRING },
                      definition: { type: Type.STRING },
                    },
                    required: ['title', 'domain', 'definition'],
                  },
                },
                claims: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      chunkId: { type: Type.STRING },
                      title: { type: Type.STRING },
                      statement: { type: Type.STRING },
                      verbatimQuote: { type: Type.STRING },
                      polarity: { type: Type.STRING },
                      relatedClaimId: { type: Type.STRING },
                      relationType: { type: Type.STRING },
                      rationale: { type: Type.STRING },
                    },
                    required: ['chunkId', 'title', 'statement', 'verbatimQuote', 'polarity'],
                  },
                },
              },
              required: ['concepts', 'claims'],
            },
          },
        });
        if (response.text) return JSON.parse(response.text);
      } catch {
        // Try next model
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function ingestDocumentFile(
  file: File,
  onProgress?: (stage: IngestionStage, detail: string) => void
): Promise<IngestionResult> {
  await relateEngine.initRelate();

  const lower = file.name.toLowerCase();
  const isPdf = lower.endsWith('.pdf');
  onProgress?.('parsing', `Parsing ${isPdf ? 'PDF' : 'Markdown'} pages from "${file.name}"...`);
  const pages = isPdf ? await extractPdfPages(file) : await extractTextPages(file);

  if (pages.length === 0) {
    throw new Error(`No readable text could be extracted from "${file.name}".`);
  }

  const headerText = pages.slice(0, 3).map((p) => p.text).join('\n');
  const meta = inferMetadata(file.name, headerText);
  const docId = `doc-${slugify(meta.title)}-${Date.now().toString(36)}`;
  const bodySnippet = pages
    .map((p) => p.text)
    .filter((t) => !t.trim().startsWith('#'))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const abstractSource = bodySnippet || pages[0].text;
  const abstract =
    abstractSource.slice(0, 280).trim() + (abstractSource.length > 280 ? '...' : '');

  const docNode: DocumentNode = {
    id: docId,
    label: 'Document',
    title: meta.title,
    authors: meta.authors,
    year: meta.year,
    venue: meta.venue,
    abstract,
    sourceType: isPdf ? 'pdf' : 'markdown',
    pageCount: pages[pages.length - 1].pageNumber,
  };

  onProgress?.('chunking', `Chunking ${pages.length} page(s) with page-number provenance...`);
  const chunks = splitIntoChunks(docId, meta.title, pages);
  const addedNodes: GraphNode[] = [docNode, ...chunks];
  const addedEdges: GraphEdge[] = chunks.map((chunk) => ({
    id: `edge-has-chunk-${chunk.id}`,
    type: 'HAS_CHUNK',
    source: docId,
    target: chunk.id,
    provenance: 'auto-heuristic',
  }));

  const existingNodes = relateEngine.getAllNodes();
  const existingConcepts = existingNodes.filter((n): n is ConceptNode => n.label === 'Concept');
  const existingClaims = existingNodes.filter((n): n is ClaimNode => n.label === 'Claim');
  const existingDocs = existingNodes.filter((n): n is DocumentNode => n.label === 'Document');

  const apiKey = typeof localStorage !== 'undefined' ? localStorage.getItem(API_KEY_STORAGE) : null;
  onProgress?.(
    'extracting',
    apiKey
      ? `Extracting claims & links via Gemini 3.8 Flash across ${chunks.length} chunk(s)...`
      : `Extracting claims, concepts & citations locally across ${chunks.length} chunk(s)...`
  );
  const geminiExtracted = apiKey
    ? await extractWithGemini(apiKey, meta.title, chunks, existingClaims)
    : null;

  let usedGeminiExtraction = false;

  if (geminiExtracted && geminiExtracted.claims.length > 0) {
    usedGeminiExtraction = true;

    for (const c of geminiExtracted.concepts.slice(0, 4)) {
      const existing = existingConcepts.find(
        (ec) => ec.title.toLowerCase() === c.title.toLowerCase()
      );
      const conceptId = existing ? existing.id : `concept-${slugify(c.title)}`;
      if (!existing && !addedNodes.some((n) => n.id === conceptId)) {
        addedNodes.push({
          id: conceptId,
          label: 'Concept',
          title: c.title,
          domain: c.domain || 'Extracted Topic',
          definition: c.definition || c.title,
        });
      }
      if (chunks[0]) {
        addedEdges.push({
          id: `edge-mentions-${chunks[0].id}-${conceptId}`,
          type: 'MENTIONS',
          source: chunks[0].id,
          target: conceptId,
        });
      }
    }

    geminiExtracted.claims.slice(0, 4).forEach((cl, idx) => {
      const targetChunk = chunks.find((ch) => ch.id === cl.chunkId) ?? chunks[0];
      if (!targetChunk) return;
      const claimId = `${docId}-claim-${idx + 1}`;
      const polarity =
        cl.polarity === 'negative' || cl.polarity === 'comparative' ? cl.polarity : 'positive';

      addedNodes.push({
        id: claimId,
        label: 'Claim',
        title: cl.title,
        documentId: docId,
        chunkId: targetChunk.id,
        statement: cl.statement,
        verbatimQuote: cl.verbatimQuote,
        pageNumber: targetChunk.pageNumber,
        confidence: 0.88,
        polarity,
      });

      addedEdges.push({
        id: `edge-asserts-${claimId}`,
        type: 'ASSERTS',
        source: targetChunk.id,
        target: claimId,
      });

      if (
        cl.relatedClaimId &&
        (cl.relationType === 'SUPPORTS' || cl.relationType === 'CONTRADICTS') &&
        existingClaims.some((ec) => ec.id === cl.relatedClaimId)
      ) {
        addedEdges.push({
          id: `edge-${cl.relationType.toLowerCase()}-${claimId}-${cl.relatedClaimId}`,
          type: cl.relationType,
          source: claimId,
          target: cl.relatedClaimId,
          rationale: cl.rationale || `[Gemini] Extracted ${cl.relationType.toLowerCase()} relationship.`,
          provenance: 'gemini-extracted',
        });
      }
    });
  } else {
    // Deterministic offline concept, claim, and cross-paper link extraction
    const mentionedConceptIds = new Set<string>();

    for (const chunk of chunks) {
      for (const kw of DOMAIN_CONCEPT_KEYWORDS) {
        if (kw.pattern.test(chunk.text)) {
          mentionedConceptIds.add(kw.id);
          addedEdges.push({
            id: `edge-mentions-${chunk.id}-${kw.id}`,
            type: 'MENTIONS',
            source: chunk.id,
            target: kw.id,
          });
        }
      }
      for (const ec of existingConcepts) {
        if (chunk.text.toLowerCase().includes(ec.title.toLowerCase()) && !mentionedConceptIds.has(ec.id)) {
          mentionedConceptIds.add(ec.id);
          addedEdges.push({
            id: `edge-mentions-${chunk.id}-${ec.id}`,
            type: 'MENTIONS',
            source: chunk.id,
            target: ec.id,
          });
        }
      }
    }

    if (mentionedConceptIds.size === 0 && chunks[0]) {
      const newConceptId = `concept-${slugify(meta.title.split(' ').slice(0, 3).join('-'))}`;
      if (!existingConcepts.some((c) => c.id === newConceptId)) {
        addedNodes.push({
          id: newConceptId,
          label: 'Concept',
          title: meta.title.split(':')[0].slice(0, 42),
          domain: 'Uploaded Corpus',
          definition: `Core topic extracted from ${meta.title}.`,
        });
      }
      addedEdges.push({
        id: `edge-mentions-${chunks[0].id}-${newConceptId}`,
        type: 'MENTIONS',
        source: chunks[0].id,
        target: newConceptId,
      });
    }

    // Extract up to 3 assertive scientific claims from body chunks (skip title-only chunks)
    let claimCount = 0;
    for (const chunk of chunks) {
      if (claimCount >= 3) break;
      if (chunk.text.trim() === meta.title.trim()) continue;
      const sentences = splitSentences(chunk.text);
      const bestSentence =
        sentences.find((s) => CLAIM_VERB_RE.test(s) && s.trim().length > 40) ??
        sentences.find((s) => s.trim().length > 45) ??
        sentences[0];
      if (!bestSentence || bestSentence.trim().length < 30) continue;

      claimCount++;
      const quote = bestSentence.trim();
      const isNeg = NEGATIVE_RE.test(quote);
      const claimId = `${docId}-claim-${claimCount}`;

      addedNodes.push({
        id: claimId,
        label: 'Claim',
        title: quote.slice(0, 72) + (quote.length > 72 ? '...' : ''),
        documentId: docId,
        chunkId: chunk.id,
        statement: quote,
        verbatimQuote: quote,
        pageNumber: chunk.pageNumber,
        confidence: 0.84,
        polarity: isNeg ? 'negative' : 'positive',
      });

      addedEdges.push({
        id: `edge-asserts-${claimId}`,
        type: 'ASSERTS',
        source: chunk.id,
        target: claimId,
      });

      // Link to matching existing claim if significant keyword overlap exists
      const quoteWords = new Set(
        quote
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length > 4)
      );

      for (const existingClaim of existingClaims) {
        const existingWords = existingClaim.statement
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length > 4);
        const overlap = existingWords.filter((w) => quoteWords.has(w));
        if (overlap.length >= 2) {
          const contradicts =
            (isNeg && existingClaim.polarity === 'positive') ||
            /\bcontrary|contradict|refute|however\b/i.test(quote);
          const relType = contradicts ? 'CONTRADICTS' : 'SUPPORTS';
          addedEdges.push({
            id: `edge-${relType.toLowerCase()}-${claimId}-${existingClaim.id}`,
            type: relType,
            source: claimId,
            target: existingClaim.id,
            rationale: `Detected shared terms (${overlap.slice(0, 3).join(', ')}) with ${
              contradicts ? 'opposing' : 'aligned'
            } stance.`,
            provenance: 'auto-heuristic',
          });
          break;
        }
      }
    }
  }

  // Detect explicit author citations in text
  const fullText = pages.map((p) => p.text).join(' ');
  for (const existingDoc of existingDocs) {
    const firstAuthor = existingDoc.authors.split(' ')[0];
    if (firstAuthor && firstAuthor.length > 2 && fullText.includes(firstAuthor)) {
      addedEdges.push({
        id: `edge-cites-${docId}-${existingDoc.id}`,
        type: 'CITES',
        source: docId,
        target: existingDoc.id,
        rationale: `Text references ${existingDoc.authors} (${existingDoc.year}).`,
        provenance: 'auto-heuristic',
      });
    }
  }

  onProgress?.(
    'writing',
    `Persisting ${addedNodes.length} nodes & ${addedEdges.length} edges into Relate WASM...`
  );
  await relateEngine.addNodesAndEdges(addedNodes, addedEdges);

  return {
    document: docNode,
    addedNodes,
    addedEdges,
    usedGeminiExtraction,
  };
}

export function createSampleUploadPaperFile(): File {
  const markdown = `# Self-Consistency Improves Chain of Thought Reasoning in Language Models

Wang et al., 2023 (ICLR 2023)

## 1. Introduction
Chain-of-thought prompting introduced by Wei et al. (2022) improves multi-step reasoning, yet greedy decoding suffers from brittle single-path errors. We demonstrate that sampling diverse reasoning paths and marginalizing over them via majority voting significantly improves arithmetic and commonsense reasoning accuracy.

## 2. Method & Faithfulness Implications
Unlike single greedy chain-of-thought paths that can fabricate post-hoc rationales under prompt bias (Turpin et al., 2023), self-consistency aggregates multiple independent reasoning trajectories and achieves up to 17.9% absolute accuracy gains on GSM8K.

## 3. Empirical Results
Self-consistency consistently outperforms standard greedy chain-of-thought prompting across PaLM-540B and LaMDA-137B without requiring additional fine-tuning or external verifiers.`;

  return new File([markdown], 'Wang_et_al_2023_Self_Consistency_CoT.md', {
    type: 'text/markdown',
  });
}
