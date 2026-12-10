# CiteGraph

**Local-First Research & Citation Graph Workbench** powered by **Relate by Neo4j** (`@relate/relate-wasm`) + **OPFS** inside the browser. Zero backend, zero Docker, zero required API keys.

---

## Project Overview & Problem Statement

Standard RAG pipelines flatten academic papers into disconnected vector chunks. When researchers ask cross-paper questions—such as *"Where do two papers contradict each other?"* or *"Which empirical study supports or refutes an architectural claim?"*—flat top-$k$ similarity retrieval misses multi-hop claim relationships and citation structure.

**CiteGraph** replaces flat chunk retrieval with an embedded **Relate (Neo4j) property graph** running natively inside a Web Worker via WebAssembly (`@relate/relate-wasm`) in **OPFS Directory mode** (`opfs://citegraph-v1` → browser OPFS directory `relate/citegraph-v1/`). Every answer exposes the exact **Cypher 25** traversal query, real execution latency (`ms`), traversed node/edge counts, and page-numbered verbatim quotes—plus a live **RAG vs Graph** head-to-head benchmark and an interactive **Claim Stress-Tester**.

### Key Capabilities
- **Flat Top-K RAG vs. Relate 6-Hop Cypher (`RAG vs Graph`):** Side-by-side benchmark proving why top-3 disconnected chunks miss cross-paper `CONTRADICTS` links while 6-hop Cypher 25 surfaces the refuting claims in milliseconds.
- **Claim Stress-Tester & Cascade Impact (`Stress-Test`):** Test any scientific claim or hypothesis against the active Relate graph to get an empirical verdict (`REFUTED` / `CONTESTED` / `SUPPORTED`), reliability score, verbatim refutations, and multi-hop downstream cascade risk.
- **Interactive Graph Explorer & Claim Matrix:** Full-bleed dark canvas with Force/Radial layouts, shortest-path tracing, live Claim/Edge authoring, and side-by-side Claim Matrix.
- **Client-Side PDF Ingestion & `.rl` Snapshots:** Drag-and-drop `.pdf` / `.md` files (`pdfjs-dist`) or import/export `.rl` snapshots (canonical corpus also included at [`data/citegraph-corpus.rl`](data/citegraph-corpus.rl)).

### Pre-Loaded 6-Paper AI Corpus
CiteGraph opens immediately with 6 interconnected AI papers (18 chunks, 10 concepts, 12 claims):
1. **Wei et al. (2022)** — *Chain-of-Thought Prompting Elicits Reasoning in Large Language Models*
2. **Turpin et al. (2023)** — *Language Models Don't Always Say What They Think: Unfaithful Explanations in CoT* (`CONTRADICTS` Wei et al. on CoT faithfulness)
3. **Kaplan et al. (2020)** — *Scaling Laws for Neural Language Models*
4. **Hoffmann et al. (2022)** — *Training Compute-Optimal Large Language Models (Chinchilla)* (`CONTRADICTS` Kaplan et al. on parameter-vs-token scaling ratio)
5. **Edge et al. (2024)** — *From Local to Global: A Graph RAG Approach to Query-Focused Summarization*
6. **Liu et al. (2023)** — *Lost in the Middle: How Language Models Use Long Contexts* (`SUPPORTS` Edge et al. on why flat long-context stuffing degrades retrieval)

---

## Graph Data Model & Multi-Hop Cypher Queries

### Schema
- **Node Labels:** `Document`, `Chunk`, `Concept`, `Claim`
- **Relationship Types:** `HAS_CHUNK`, `MENTIONS`, `ASSERTS`, `SUPPORTS`, `CONTRADICTS`, `CITES`

### Cross-Paper Contradiction Detection (6-Hop Cypher)
```cypher
MATCH (d1:Document)-[:HAS_CHUNK]->(c1:Chunk)-[:ASSERTS]->(cl1:Claim)-[r:CONTRADICTS]->(cl2:Claim)<-[:ASSERTS]-(c2:Chunk)<-[:HAS_CHUNK]-(d2:Document)
RETURN d1, c1, cl1, r, cl2, c2, d2
```

### Hybrid Retrieval + 2-Hop Neighborhood Expansion
```cypher
MATCH (d:Document)-[hc:HAS_CHUNK]->(c:Chunk)
WHERE c.id IN $chunkIds
OPTIONAL MATCH (c)-[m:MENTIONS]->(concept:Concept)
OPTIONAL MATCH (c)-[a:ASSERTS]->(cl:Claim)
OPTIONAL MATCH (cl)-[rel:SUPPORTS|CONTRADICTS]-(otherCl:Claim)<-[:ASSERTS]-(otherChunk:Chunk)<-[:HAS_CHUNK]-(otherDoc:Document)
RETURN d, hc, c, m, concept, a, cl, rel, otherCl, otherChunk, otherDoc
```

---

## How Relate by Neo4j is Integrated

- **Relate Mode — OPFS Directory (`src/services/relateWorker.ts`, `src/services/relateEngine.ts`):**
  `@relate/relate-wasm` opens an OPFS **Directory** store via `RelateDb.open('opfs://citegraph-v1')` (stored in browser OPFS at `relate/citegraph-v1/` with `catalog` + slot files via `FileSystemSyncAccessHandle`) inside a dedicated module Web Worker with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers (`vite.config.ts`, `netlify.toml`, `vercel.json`). If OPFS is unavailable in a restricted sandbox, Relate gracefully falls back to in-memory `new RelateDb()`.
- **Hybrid Retrieval:**
  Combines BM25 lexical scoring with optional in-browser dense embeddings (`@huggingface/transformers` `Xenova/all-MiniLM-L6-v2`) to select seed `Chunk` or `Claim` nodes, followed by real Cypher 25 graph expansion inside Relate.
- **Portable `.rl` Snapshots (`data/citegraph-corpus.rl`):**
  Export the entire graph state to a downloadable `.rl` snapshot (`citegraph-rl-v1`) and re-import it in any browser session, or inspect the bundled corpus snapshot at `data/citegraph-corpus.rl`.
- **Client-Side Document Ingestion (`src/services/documentParser.ts`):**
  Upload local `.pdf` (parsed page-by-page via `pdfjs-dist`) or `.md`/`.txt` papers directly in the browser to extract chunks, concepts, claims, and cross-paper `SUPPORTS`/`CONTRADICTS`/`CITES` links into Relate.
- **Zero-Key Deterministic Graph-RAG + Optional Gemini (`src/services/researchAgent.ts`):**
  Works completely offline/without API keys. Adding a Gemini API key in `localStorage` via the **API Key** modal optionally enables `gemini-3.8-flash` synthesis and structured PDF claim extraction.

---

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`). No database server, Docker container, or `.env` configuration is required.

To produce a production bundle or verify the Relate WASM Cypher queries:
```bash
npm run build
npm run verify
```

### Deploying to Netlify or Vercel
Pre-configured `netlify.toml` and `vercel.json` files are included with the required `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers so `@relate/relate-wasm` and OPFS work identically in production hosting.

---

## License

MIT — see [LICENSE](LICENSE).

---

## AI Tools Disclosure

- **Development Assistance:** AI coding assistance was used during the development of CiteGraph's TypeScript modules, React components, and styling.
- **Runtime AI Integration:** CiteGraph ships with a deterministic, zero-API-key Graph-RAG engine and local BM25/MiniLM retrieval. Users may optionally supply their own Google Gemini API key (stored strictly in browser `localStorage`) to enable `gemini-3.8-flash` answer synthesis and structured entity/claim extraction for uploaded PDFs via `@google/genai`.
