# CiteGraph

**Browser-Native, Local-First Research & Citation Graph Workbench** powered by **Relate by Neo4j (`@relate/relate-wasm`)** in **OPFS Directory mode**. Zero backend server, zero Docker, zero required API keys.

---

## 1. Problem Statement

Standard vector RAG pipelines flatten academic literature into disconnected text chunks. When researchers compare multiple papers—*Does Paper B refute Paper A's core claim? Which empirical benchmark corroborates this architecture?*—top-$k$ chunk similarity misses the explicit structural relationships across documents, can miss refuting papers altogether, and gives researchers no inspectable graph provenance for why an answer was produced.

## 2. Solution & Target Users

**CiteGraph** replaces flat chunk-only retrieval with an embedded **Relate (Neo4j) property graph** running natively inside a browser Web Worker via WebAssembly (`@relate/relate-wasm`) with Origin Private File System (**OPFS**) Directory persistence (`opfs://citegraph-v1`).

**Target users:** AI/ML researchers, literature reviewers, peer reviewers, and technical teams auditing conflicting scientific claims across local PDFs and Markdown notes without standing up a database server.

---

## 3. Architecture

```text
Browser UI (React 19 + TypeScript + Tailwind + HTML5 Canvas)
  ├── Graph Explorer (Force / Radial / Freeze, Claim & Edge authoring)
  ├── RAG vs. Graph Benchmark (Flat Top-3 Chunk RAG vs. Relate 6-Hop Cypher 25)
  ├── Claim Stress-Tester (Provenance audit, indirect peer separation, cascade risk)
  └── Claim Comparison Matrix (Refuted / Contested / Supported / Unresolved)
        │
        ▼
RelateEngineService (src/services/relateEngine.ts)
  ├── Hybrid BM25 + optional local MiniLM embeddings (rankChunks / rankClaims)
  ├── DocumentParser (pdfjs-dist page parsing + abbreviation-safe claim extraction)
  └── Dedicated Module Web Worker (src/services/relateWorker.ts)
        └── @relate/relate-wasm (RelateDb.open('opfs://citegraph-v1'))
              ├── Persistent OPFS Directory: relate/citegraph-v1/ (catalog + slot files)
              └── Automatic fallback: new RelateDb() (in-memory) when OPFS unavailable
```

---

## 4. Why Relate by Neo4j Is Essential

Without an embedded Cypher property graph inside the browser:
- **6-hop cross-document contradiction queries** (`Document → Chunk → Claim -[:CONTRADICTS]→ Claim ← Chunk ← Document`) would require hand-written multi-table joins in JS or an external Neo4j/Docker server.
- **Live schema mutations & queryability** (creating claims, linking `SUPPORTS` / `CONTRADICTS` edges, running ad-hoc `MATCH` / `OPTIONAL MATCH` queries in the Cypher 25 console, and `DETACH DELETE` cascades) would not run client-side with real millisecond wire telemetry (`elapsed_ms`).
- **Relate Storage Mode (`Directory`):** CiteGraph opens `opfs://citegraph-v1` inside `relateWorker.ts`, persisting the database in the browser's OPFS **Directory** (`relate/citegraph-v1/` via `FileSystemSyncAccessHandle`), requiring `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers (`vite.config.ts`, `netlify.toml`, `vercel.json`). A canonical snapshot of the 6-paper corpus is also included at [`data/citegraph-corpus.rl`](data/citegraph-corpus.rl).

---

## 5. Features

- **Pre-Loaded 6-Paper AI Research Corpus (`46` nodes, `57` edges):** Wei et al. (2022), Turpin et al. (2023), Kaplan et al. (2020), Hoffmann et al. (2022), Edge et al. (2024), and Liu et al. (2023).
- **RAG vs. Graph Benchmark + 3-Query Scorecard:** Compares Flat Top-3 Chunk Retrieval against Relate 6-Hop Cypher 25 on identical corpus and queries, tracking source paper coverage %, typed relationships discovered, claims surfaced, and measured latency (`ms`).
- **Claim Stress-Tester & Provenance Audit:** Classifies claims transparently into `REFUTED`, `CONTRADICTION`, `SUPPORTED`, or `INSUFFICIENT_EVIDENCE`, separates direct edges from indirect topic-adjacent peers, displays edge provenance (`Curated Seed`, `Auto-Extracted (Heuristic)`, `AI Extracted (Gemini)`, `User-Authored`), and reports a structural heuristic signal (explicitly non-statistical).
- **Document-to-Graph Ingestion (`pdfjs-dist`):** Drag-and-drop `.pdf` / `.md` / `.txt` files (or click **+ Demo Paper (Wang 2023)**) with live 4-stage pipeline progress (`parsing` → `chunking` → `extracting` → `writing`), error dismissal, and 1-click **Stress-Test New Claims** audit.
- **Claim Comparison Matrix:** Filter all claims by `All`, `Refuted`, `Contested`, `Supported`, or `Unresolved`, inspect verbatim quotes and edge rationales, and jump straight to `Stress-Test` or `Graph`.
- **Interactive Graph Explorer & Cypher 25 Console:** Force/Radial/Freeze layouts, `Chunks` layer toggle, node pinning, shortest-path tracing, live `Add Claim` / `Link Claim`, direct Cypher 25 execution (with UI auto-refresh on graph mutations), Markdown brief export (`Brief .md`), and portable `.rl` snapshot import/export.

---

## 6. Installation & Setup

### Prerequisites
- Node.js `>= 20` and `npm`

### Local Development
```bash
git clone https://github.com/RanaMuneeb-dev/citegraph.git
cd citegraph
npm install
npm run dev
```
Open the local URL printed by Vite (e.g., `http://localhost:5173`). No `.env`, API key, or Docker container is required.

### Build & Relate WASM Verification
```bash
npm run build
npm run verify
```
`npm run verify` runs [`scripts/verify-relate.mjs`](scripts/verify-relate.mjs) directly against the compiled `@relate/relate-wasm` binary, checking node/edge creation with `provenance`, 6-hop `CONTRADICTS` traversal, 2-hop Graph-RAG expansion, Stress-Test cascade queries, `data/citegraph-corpus.rl` snapshot integrity, and `DETACH DELETE`.

---

## 7. Reproducible Demo Walkthrough (~90–110 Seconds)

1. Verify `Relate WASM · OPFS` (`46N / 57E`) in the top bar.
2. Open **`RAG vs Graph`** → observe Flat Top-3 RAG (`50%` paper coverage, `0` edges, missing Turpin 2023) vs. Relate 6-Hop Cypher 25 (`100%` coverage, `2 CONTRADICTS`, `1 SUPPORTS`) → click **`Run All 3 Benchmarks`** to inspect the 3-Query Measured Scorecard and expand **Methodology, Corpus Provenance & Limitations**.
3. Open **`Stress-Test`** → inspect `REFUTED · INCOMING CONTRADICTION` for Wei et al. (2022) with reasoning trace and `Curated Seed` provenance badges → test an unlinked claim to verify `INSUFFICIENT DIRECT EVIDENCE`.
4. Open **`Matrix`** → filter by `Refuted`, `Contested`, `Supported`, `Unresolved` → click **`Graph`** or **`Stress-Test`** on any claim.
5. Click **`+ Demo Paper (Wang 2023)`** (or drop a local `.pdf`) → watch the 4-stage ingestion progress → click **`Stress-Test New Claims →`** to audit the newly extracted claims.
6. Open **`Cypher`** in the right Studio to execute live Cypher 25 queries against Relate, or click **`Export .rl`** to download a portable graph snapshot.

---

## 8. Benchmark Methodology & Provenance Disclosure

- **Flat Top-3 Baseline:** Scores all chunks in the active Relate corpus (`rankChunks`, top `k = 3`) using BM25 (+ cosine similarity when local `Xenova/all-MiniLM-L6-v2` embeddings are warmed up) with zero graph edge traversal.
- **Relate 6-Hop Cypher 25:** Uses the exact same top-3 seed chunks, then executes real Cypher 25 queries in `@relate/relate-wasm` (`hybridSearchAndTraverse` + `findContradictions`).
- **Metrics Measured:** Actual client execution latency (`ms`), **Source Paper Coverage** (% of union papers `Flat ∪ Graph` retrieved), **Claims Discovered**, and **Typed Relationships Surfaced** (`CONTRADICTS` / `SUPPORTS`).
- **Curated vs. Automatic Edges:** The default 6-paper corpus ships with **curated seed** `CONTRADICTS`, `SUPPORTS`, and `CITES` edges (`data/citegraph-corpus.rl`). Edges generated from newly uploaded documents use keyword-overlap heuristics (`Auto-Extracted (Heuristic)`) or optional Gemini extraction (`AI Extracted (Gemini)`), while Inspector links are tagged `User-Authored`.

---

## 9. Known Limitations & Future Improvements

- **Small Seeded Benchmark Scale:** Because the bundled corpus has 6 papers (18 chunks, 12 claims), benchmark comparisons illustrate structural graph traversal advantages rather than large-scale IR generalization.
- **Offline Claim Linking Precision:** Without a Gemini key, document ingestion extracts claims using sentence/verb heuristics and links claims via shared-term overlap and polarity cues, which can miss nuanced semantic contradictions without explicit human review or LLM extraction.
- **BFS Shortest-Path Fallback:** `findShortestPath` executes a 2-hop Cypher trace in Relate for telemetry while running multi-hop BFS across the synchronized edge mirror for guaranteed arbitrary-length discovery.
- **Next Steps:** BibTeX/DOI/arXiv metadata resolution on PDF drop, batch corpus ingestion (50+ papers) with community summarization overlays, and automated semantic NLI models in WebGPU.

---

## 10. Media & Screenshots

- Demo video (`01:26`, voiceover + burned-in subtitles): [`devpost-media/citegraph-demo.mp4`](devpost-media/citegraph-demo.mp4)
- Cover & screenshots: [`devpost-media/00-MAIN-COVER.png`](devpost-media/00-MAIN-COVER.png), [`devpost-media/11-rag-vs-graph-benchmark.png`](devpost-media/11-rag-vs-graph-benchmark.png), [`devpost-media/12-claim-stress-tester.png`](devpost-media/12-claim-stress-tester.png), [`devpost-media/06-claim-matrix-view.png`](devpost-media/06-claim-matrix-view.png)

---

## 11. AI & API Usage Disclosure

- **Development:** AI coding assistance was used for TypeScript refactoring, UI polish, and test scaffolding.
- **Runtime:** CiteGraph works completely offline without any API key using deterministic BM25, optional cached local embeddings (`@huggingface/transformers`), and Cypher 25 graph traversals in `@relate/relate-wasm`. Users may optionally supply their own Google Gemini API key (stored strictly in browser `localStorage`) to enable `gemini-3.8-flash` answer synthesis and structured PDF claim/relationship extraction via `@google/genai`.

## License

MIT — see [`LICENSE`](LICENSE).
