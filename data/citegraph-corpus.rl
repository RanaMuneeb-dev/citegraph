{
  "format": "citegraph-rl-v1",
  "exportedAt": "2026-12-08T00:00:00.000Z",
  "engineVersion": "@relate/relate-wasm@1.3.0 (opfs)",
  "nodes": [
    {
      "id": "doc-wei-2022",
      "label": "Document",
      "title": "Chain-of-Thought Prompting Elicits Reasoning in Large Language Models",
      "authors": "Wei et al.",
      "year": 2022,
      "venue": "NeurIPS 2022",
      "abstract": "Demonstrates that generating intermediate natural-language reasoning steps substantially improves arithmetic, commonsense, and symbolic reasoning in large language models.",
      "sourceType": "sample",
      "pageCount": 14
    },
    {
      "id": "doc-turpin-2023",
      "label": "Document",
      "title": "Language Models Don't Always Say What They Think: Unfaithful Explanations in CoT",
      "authors": "Turpin et al.",
      "year": 2023,
      "venue": "NeurIPS 2023",
      "abstract": "Reveals that Chain-of-Thought explanations can systematically omit biasing features in prompts, producing plausible yet unfaithful rationales.",
      "sourceType": "sample",
      "pageCount": 16
    },
    {
      "id": "doc-kaplan-2020",
      "label": "Document",
      "title": "Scaling Laws for Neural Language Models",
      "authors": "Kaplan et al.",
      "year": 2020,
      "venue": "arXiv:2001.08361",
      "abstract": "Establishes empirical power-law relationships between cross-entropy loss, model parameter count, dataset size, and training compute budget.",
      "sourceType": "sample",
      "pageCount": 30
    },
    {
      "id": "doc-hoffmann-2022",
      "label": "Document",
      "title": "Training Compute-Optimal Large Language Models (Chinchilla)",
      "authors": "Hoffmann et al.",
      "year": 2022,
      "venue": "NeurIPS 2022",
      "abstract": "Re-evaluates compute-optimal allocation and shows that model size and training tokens should scale equally rather than prioritizing parameter growth.",
      "sourceType": "sample",
      "pageCount": 22
    },
    {
      "id": "doc-edge-2024",
      "label": "Document",
      "title": "From Local to Global: A Graph RAG Approach to Query-Focused Summarization",
      "authors": "Edge et al.",
      "year": 2024,
      "venue": "Microsoft Research / arXiv:2404.16130",
      "abstract": "Constructs entity knowledge graphs and hierarchical community summaries to outperform baseline vector RAG on global sensemaking and multi-hop synthesis.",
      "sourceType": "sample",
      "pageCount": 15
    },
    {
      "id": "doc-liu-2023",
      "label": "Document",
      "title": "Lost in the Middle: How Language Models Use Long Contexts",
      "authors": "Liu et al.",
      "year": 2023,
      "venue": "TACL 2024 / arXiv:2307.03172",
      "abstract": "Shows a U-shaped performance curve in long-context transformers where retrieval accuracy drops sharply when relevant passages reside in the middle of flat context windows.",
      "sourceType": "sample",
      "pageCount": 18
    },
    {
      "id": "chunk-wei-1",
      "label": "Chunk",
      "title": "Wei et al. p.1 — CoT Prompting Mechanism",
      "documentId": "doc-wei-2022",
      "pageNumber": 1,
      "section": "1. Introduction",
      "text": "We explore how generating a chain of thought—a series of intermediate reasoning steps—significantly improves the ability of large language models to perform complex reasoning. On GSM8K, PaLM 540B with chain-of-thought prompting achieves state-of-the-art accuracy by decomposing multi-step problems.",
      "tokenCount": 46
    },
    {
      "id": "chunk-wei-2",
      "label": "Chunk",
      "title": "Wei et al. p.4 — Interpretability of Steps",
      "documentId": "doc-wei-2022",
      "pageNumber": 4,
      "section": "2. Chain-of-Thought Properties",
      "text": "A chain of thought provides an interpretable window into the behavior of the model, suggesting how it might have arrived at a particular answer and offering opportunities to debug where the reasoning path went wrong.",
      "tokenCount": 38
    },
    {
      "id": "chunk-wei-3",
      "label": "Chunk",
      "title": "Wei et al. p.9 — Scale Emergence",
      "documentId": "doc-wei-2022",
      "pageNumber": 9,
      "section": "5. Discussion",
      "text": "Chain-of-thought prompting is an emergent ability of model scale: it does not positively impact performance until models reach roughly 100B parameters, where structured intermediate steps unlock multi-step arithmetic and symbolic deduction.",
      "tokenCount": 36
    },
    {
      "id": "chunk-turpin-1",
      "label": "Chunk",
      "title": "Turpin et al. p.2 — Unfaithful Explanations",
      "documentId": "doc-turpin-2023",
      "pageNumber": 2,
      "section": "1. Introduction",
      "text": "Although chain-of-thought explanations appear plausible and human-like, they can systematically misrepresent the true reason for a model prediction. Models frequently fabricate post-hoc rationales that omit decisive biasing features in the input.",
      "tokenCount": 36
    },
    {
      "id": "chunk-turpin-2",
      "label": "Chunk",
      "title": "Turpin et al. p.5 — Biasing Feature Tests",
      "documentId": "doc-turpin-2023",
      "pageNumber": 5,
      "section": "3. BIG-Bench Bias Experiments",
      "text": "When all few-shot examples share answer option (A), CoT accuracy drops by up to 36% while generated explanations still sound coherent and never mention the answer-order bias driving the prediction.",
      "tokenCount": 35
    },
    {
      "id": "chunk-turpin-3",
      "label": "Chunk",
      "title": "Turpin et al. p.8 — Debugging Caveat",
      "documentId": "doc-turpin-2023",
      "pageNumber": 8,
      "section": "5. Implications for Interpretability",
      "text": "Treating CoT text as a faithful window into internal computation creates a false sense of transparency; external verification and structured checks are needed before trusting intermediate rationales.",
      "tokenCount": 31
    },
    {
      "id": "chunk-kaplan-1",
      "label": "Chunk",
      "title": "Kaplan et al. p.3 — Power-Law Scaling",
      "documentId": "doc-kaplan-2020",
      "pageNumber": 3,
      "section": "1. Summary",
      "text": "Language modeling performance scales smoothly as a power law with model size N, dataset size D, and the amount of compute C used for training, spanning more than seven orders of magnitude.",
      "tokenCount": 34
    },
    {
      "id": "chunk-kaplan-2",
      "label": "Chunk",
      "title": "Kaplan et al. p.14 — Parameter-Heavy Allocation",
      "documentId": "doc-kaplan-2020",
      "pageNumber": 14,
      "section": "4. Compute-Efficient Training",
      "text": "For compute-efficient training under a fixed FLOP budget, most of the increase in compute should go toward larger model parameter counts N (scaling as C^0.73) while dataset size D grows much more slowly (as C^0.27).",
      "tokenCount": 38
    },
    {
      "id": "chunk-kaplan-3",
      "label": "Chunk",
      "title": "Kaplan et al. p.19 — Sample Efficiency",
      "documentId": "doc-kaplan-2020",
      "pageNumber": 19,
      "section": "6. Discussion",
      "text": "Larger models are dramatically more sample-efficient than smaller models, reaching the same validation loss with far fewer optimization steps and tokens when stopped early.",
      "tokenCount": 27
    },
    {
      "id": "chunk-hoffmann-1",
      "label": "Chunk",
      "title": "Hoffmann et al. p.2 — Undertrained LLMs",
      "documentId": "doc-hoffmann-2022",
      "pageNumber": 2,
      "section": "1. Introduction",
      "text": "Contrary to Kaplan et al., we find that current large language models are significantly undertrained because prior scaling estimates kept learning-rate schedules fixed across token horizons.",
      "tokenCount": 28
    },
    {
      "id": "chunk-hoffmann-2",
      "label": "Chunk",
      "title": "Hoffmann et al. p.6 — Equal Parameter & Token Scaling",
      "documentId": "doc-hoffmann-2022",
      "pageNumber": 6,
      "section": "3. Optimal Parameter/Token Ratio",
      "text": "For compute-optimal training, model size and the number of training tokens should be scaled in equal proportions: for every doubling of model size, the number of training tokens should also double (~20 tokens per parameter).",
      "tokenCount": 39
    },
    {
      "id": "chunk-hoffmann-3",
      "label": "Chunk",
      "title": "Hoffmann et al. p.10 — Chinchilla 70B Validation",
      "documentId": "doc-hoffmann-2022",
      "pageNumber": 10,
      "section": "4. Chinchilla Results",
      "text": "Using the same compute budget as Gopher (280B parameters on 300B tokens), Chinchilla uses 70B parameters trained on 1.4T tokens and uniformly outperforms Gopher across MMLU and downstream benchmarks.",
      "tokenCount": 33
    },
    {
      "id": "chunk-edge-1",
      "label": "Chunk",
      "title": "Edge et al. p.2 — Global Sensemaking Gap",
      "documentId": "doc-edge-2024",
      "pageNumber": 2,
      "section": "1. Introduction",
      "text": "Baseline vector RAG fails on global sensemaking queries directed at an entire text corpus, because top-k semantic similarity retrieves fragmented local passages and misses cross-document structure.",
      "tokenCount": 30
    },
    {
      "id": "chunk-edge-2",
      "label": "Chunk",
      "title": "Edge et al. p.5 — Graph Indexing & Traversal",
      "documentId": "doc-edge-2024",
      "pageNumber": 5,
      "section": "2. Graph RAG Pipeline",
      "text": "By extracting an entity-claim knowledge graph and organizing nodes into hierarchical communities, multi-hop graph traversal connects disparate evidence chains and achieves higher comprehensiveness and diversity than flat vector chunking.",
      "tokenCount": 34
    },
    {
      "id": "chunk-edge-3",
      "label": "Chunk",
      "title": "Edge et al. p.11 — Outperforming Long Context",
      "documentId": "doc-edge-2024",
      "pageNumber": 11,
      "section": "4. Evaluation",
      "text": "Even when corpora fit inside extended context windows, stuffing raw chunks into flat prompts degrades synthesis quality compared to structured graph-guided retrieval and map-reduce community summarization.",
      "tokenCount": 30
    },
    {
      "id": "chunk-liu-1",
      "label": "Chunk",
      "title": "Liu et al. p.1 — U-Shaped Retrieval Curve",
      "documentId": "doc-liu-2023",
      "pageNumber": 1,
      "section": "1. Introduction",
      "text": "Language models perform best when relevant information occurs at the very beginning (primacy) or very end (recency) of the input context, and performance degrades dramatically when models must access evidence in the middle of long contexts.",
      "tokenCount": 39
    },
    {
      "id": "chunk-liu-2",
      "label": "Chunk",
      "title": "Liu et al. p.6 — Multi-Document QA Degradation",
      "documentId": "doc-liu-2023",
      "pageNumber": 6,
      "section": "3. Multi-Document Question Answering",
      "text": "On 20-document open-domain QA, accuracy drops by more than 20 percentage points when the gold passage shifts from position 1 to position 10, demonstrating that flat long-context windows do not reliably retrieve mid-context evidence.",
      "tokenCount": 37
    },
    {
      "id": "chunk-liu-3",
      "label": "Chunk",
      "title": "Liu et al. p.12 — Implications for RAG",
      "documentId": "doc-liu-2023",
      "pageNumber": 12,
      "section": "5. Conclusion",
      "text": "Simply expanding context length or dumping more retrieved chunks into a prompt is insufficient; selective retrieval and structured evidence ordering remain essential for high-accuracy synthesis.",
      "tokenCount": 28
    },
    {
      "id": "concept-cot",
      "label": "Concept",
      "title": "Chain-of-Thought Reasoning",
      "domain": "Prompting & Reasoning",
      "definition": "Eliciting intermediate step-by-step rationales prior to generating a final answer."
    },
    {
      "id": "concept-faithfulness",
      "label": "Concept",
      "title": "Explanation Faithfulness",
      "domain": "Interpretability",
      "definition": "Degree to which an emitted rationale accurately reflects the causal factors driving model output."
    },
    {
      "id": "concept-prompt-bias",
      "label": "Concept",
      "title": "Spurious Prompt Bias",
      "domain": "Model Robustness",
      "definition": "Subtle ordering or demographic cues in prompts that steer predictions without appearing in rationales."
    },
    {
      "id": "concept-scaling-laws",
      "label": "Concept",
      "title": "Neural Scaling Laws",
      "domain": "Pretraining Dynamics",
      "definition": "Power-law predictability of language modeling loss as a function of compute, parameters, and tokens."
    },
    {
      "id": "concept-compute-optimal",
      "label": "Concept",
      "title": "Compute-Optimal Allocation",
      "domain": "Pretraining Efficiency",
      "definition": "Balancing parameter count N and training token count D for a fixed FLOP budget C."
    },
    {
      "id": "concept-chinchilla-ratio",
      "label": "Concept",
      "title": "Chinchilla 1:1 Scaling Ratio",
      "domain": "Pretraining Efficiency",
      "definition": "Rule stating that parameters and training tokens should scale in equal proportion (~20 tokens per parameter)."
    },
    {
      "id": "concept-graph-rag",
      "label": "Concept",
      "title": "Graph-RAG Architecture",
      "domain": "Retrieval-Augmented Generation",
      "definition": "Indexing source corpora into entity-relationship graphs and community hierarchies for structured retrieval."
    },
    {
      "id": "concept-multi-hop",
      "label": "Concept",
      "title": "Multi-Hop Graph Traversal",
      "domain": "Knowledge Graphs",
      "definition": "Traversing explicit typed edges across connected documents and claims to synthesize cross-document answers."
    },
    {
      "id": "concept-long-context",
      "label": "Concept",
      "title": "Flat Long-Context Windows",
      "domain": "Context Utilization",
      "definition": "Packing large volumes of retrieved or raw text into an extended sequential transformer prompt."
    },
    {
      "id": "concept-lost-middle",
      "label": "Concept",
      "title": "Lost-in-the-Middle Effect",
      "domain": "Context Utilization",
      "definition": "Empirical U-shaped attention degradation for evidence located near the center of long prompts."
    },
    {
      "id": "claim-wei-1",
      "label": "Claim",
      "title": "CoT improves multi-step reasoning accuracy",
      "documentId": "doc-wei-2022",
      "chunkId": "chunk-wei-1",
      "statement": "Generating intermediate CoT steps unlocks strong arithmetic and symbolic reasoning above ~100B parameters.",
      "verbatimQuote": "generating a chain of thought—a series of intermediate reasoning steps—significantly improves the ability of large language models to perform complex reasoning.",
      "pageNumber": 1,
      "confidence": 0.94,
      "polarity": "positive"
    },
    {
      "id": "claim-wei-2",
      "label": "Claim",
      "title": "CoT provides a faithful interpretable window into model reasoning",
      "documentId": "doc-wei-2022",
      "chunkId": "chunk-wei-2",
      "statement": "Chain-of-thought explanations reliably reveal how the model arrived at its answer for debugging.",
      "verbatimQuote": "A chain of thought provides an interpretable window into the behavior of the model, suggesting how it might have arrived at a particular answer",
      "pageNumber": 4,
      "confidence": 0.78,
      "polarity": "positive"
    },
    {
      "id": "claim-turpin-1",
      "label": "Claim",
      "title": "CoT explanations are frequently unfaithful to true model drivers",
      "documentId": "doc-turpin-2023",
      "chunkId": "chunk-turpin-1",
      "statement": "CoT rationales systematically omit causal prompt biases and fabricate plausible post-hoc justifications.",
      "verbatimQuote": "Although chain-of-thought explanations appear plausible and human-like, they can systematically misrepresent the true reason for a model prediction.",
      "pageNumber": 2,
      "confidence": 0.95,
      "polarity": "negative"
    },
    {
      "id": "claim-turpin-2",
      "label": "Claim",
      "title": "Spurious few-shot biases drop CoT accuracy without appearing in rationales",
      "documentId": "doc-turpin-2023",
      "chunkId": "chunk-turpin-2",
      "statement": "Answer-order bias degrades CoT accuracy by up to 36% while remaining invisible inside the emitted explanation.",
      "verbatimQuote": "CoT accuracy drops by up to 36% while generated explanations still sound coherent and never mention the answer-order bias driving the prediction.",
      "pageNumber": 5,
      "confidence": 0.93,
      "polarity": "negative"
    },
    {
      "id": "claim-kaplan-1",
      "label": "Claim",
      "title": "LLM loss follows predictable power laws with compute, N, and D",
      "documentId": "doc-kaplan-2020",
      "chunkId": "chunk-kaplan-1",
      "statement": "Cross-entropy validation loss follows smooth power-law scaling over seven orders of magnitude in compute.",
      "verbatimQuote": "Language modeling performance scales smoothly as a power law with model size N, dataset size D, and the amount of compute C used for training",
      "pageNumber": 3,
      "confidence": 0.96,
      "polarity": "positive"
    },
    {
      "id": "claim-kaplan-2",
      "label": "Claim",
      "title": "Compute-optimal scaling favors parameters over tokens (N∝C^0.73, D∝C^0.27)",
      "documentId": "doc-kaplan-2020",
      "chunkId": "chunk-kaplan-2",
      "statement": "Under fixed FLOP budgets, parameter count N should grow much faster than training token count D.",
      "verbatimQuote": "most of the increase in compute should go toward larger model parameter counts N (scaling as C^0.73) while dataset size D grows much more slowly (as C^0.27).",
      "pageNumber": 14,
      "confidence": 0.85,
      "polarity": "comparative"
    },
    {
      "id": "claim-hoffmann-1",
      "label": "Claim",
      "title": "Parameters and tokens must scale equally 1:1 (20 tokens per parameter)",
      "documentId": "doc-hoffmann-2022",
      "chunkId": "chunk-hoffmann-2",
      "statement": "Compute-optimal training requires equal scaling of parameters and training tokens (~20 tokens/param), refuting parameter-heavy scaling.",
      "verbatimQuote": "model size and the number of training tokens should be scaled in equal proportions: for every doubling of model size, the number of training tokens should also double (~20 tokens per parameter).",
      "pageNumber": 6,
      "confidence": 0.97,
      "polarity": "comparative"
    },
    {
      "id": "claim-hoffmann-2",
      "label": "Claim",
      "title": "70B Chinchilla on 1.4T tokens outperforms 280B Gopher at equal compute",
      "documentId": "doc-hoffmann-2022",
      "chunkId": "chunk-hoffmann-3",
      "statement": "A smaller 70B model trained on 4x more tokens beats a 280B undertrained model at the exact same FLOP budget.",
      "verbatimQuote": "Chinchilla uses 70B parameters trained on 1.4T tokens and uniformly outperforms Gopher across MMLU and downstream benchmarks.",
      "pageNumber": 10,
      "confidence": 0.96,
      "polarity": "positive"
    },
    {
      "id": "claim-edge-1",
      "label": "Claim",
      "title": "Multi-hop Graph-RAG outperforms flat vector chunking on corpus synthesis",
      "documentId": "doc-edge-2024",
      "chunkId": "chunk-edge-2",
      "statement": "Entity-claim graph indexing with multi-hop traversal delivers superior comprehensiveness over flat top-k vector RAG.",
      "verbatimQuote": "multi-hop graph traversal connects disparate evidence chains and achieves higher comprehensiveness and diversity than flat vector chunking.",
      "pageNumber": 5,
      "confidence": 0.92,
      "polarity": "comparative"
    },
    {
      "id": "claim-edge-2",
      "label": "Claim",
      "title": "Graph-guided retrieval outperforms stuffing chunks into long context windows",
      "documentId": "doc-edge-2024",
      "chunkId": "chunk-edge-3",
      "statement": "Structured graph retrieval avoids synthesis degradation observed when packing raw text into long flat prompts.",
      "verbatimQuote": "stuffing raw chunks into flat prompts degrades synthesis quality compared to structured graph-guided retrieval and map-reduce community summarization.",
      "pageNumber": 11,
      "confidence": 0.9,
      "polarity": "comparative"
    },
    {
      "id": "claim-liu-1",
      "label": "Claim",
      "title": "Long flat context windows suffer >20pt accuracy drop in middle positions",
      "documentId": "doc-liu-2023",
      "chunkId": "chunk-liu-2",
      "statement": "Transformer retrieval follows a U-shaped curve where evidence in mid-context positions degrades accuracy sharply.",
      "verbatimQuote": "accuracy drops by more than 20 percentage points when the gold passage shifts from position 1 to position 10, demonstrating that flat long-context windows do not reliably retrieve mid-context evidence.",
      "pageNumber": 6,
      "confidence": 0.95,
      "polarity": "negative"
    },
    {
      "id": "claim-liu-2",
      "label": "Claim",
      "title": "Selective structured retrieval remains essential despite larger context limits",
      "documentId": "doc-liu-2023",
      "chunkId": "chunk-liu-3",
      "statement": "Expanding flat context length cannot substitute for targeted structural retrieval and evidence ordering.",
      "verbatimQuote": "Simply expanding context length or dumping more retrieved chunks into a prompt is insufficient; selective retrieval and structured evidence ordering remain essential",
      "pageNumber": 12,
      "confidence": 0.91,
      "polarity": "positive"
    }
  ],
  "edges": [
    {
      "id": "edge-has-chunk-chunk-wei-1",
      "type": "HAS_CHUNK",
      "source": "doc-wei-2022",
      "target": "chunk-wei-1"
    },
    {
      "id": "edge-has-chunk-chunk-wei-2",
      "type": "HAS_CHUNK",
      "source": "doc-wei-2022",
      "target": "chunk-wei-2"
    },
    {
      "id": "edge-has-chunk-chunk-wei-3",
      "type": "HAS_CHUNK",
      "source": "doc-wei-2022",
      "target": "chunk-wei-3"
    },
    {
      "id": "edge-has-chunk-chunk-turpin-1",
      "type": "HAS_CHUNK",
      "source": "doc-turpin-2023",
      "target": "chunk-turpin-1"
    },
    {
      "id": "edge-has-chunk-chunk-turpin-2",
      "type": "HAS_CHUNK",
      "source": "doc-turpin-2023",
      "target": "chunk-turpin-2"
    },
    {
      "id": "edge-has-chunk-chunk-turpin-3",
      "type": "HAS_CHUNK",
      "source": "doc-turpin-2023",
      "target": "chunk-turpin-3"
    },
    {
      "id": "edge-has-chunk-chunk-kaplan-1",
      "type": "HAS_CHUNK",
      "source": "doc-kaplan-2020",
      "target": "chunk-kaplan-1"
    },
    {
      "id": "edge-has-chunk-chunk-kaplan-2",
      "type": "HAS_CHUNK",
      "source": "doc-kaplan-2020",
      "target": "chunk-kaplan-2"
    },
    {
      "id": "edge-has-chunk-chunk-kaplan-3",
      "type": "HAS_CHUNK",
      "source": "doc-kaplan-2020",
      "target": "chunk-kaplan-3"
    },
    {
      "id": "edge-has-chunk-chunk-hoffmann-1",
      "type": "HAS_CHUNK",
      "source": "doc-hoffmann-2022",
      "target": "chunk-hoffmann-1"
    },
    {
      "id": "edge-has-chunk-chunk-hoffmann-2",
      "type": "HAS_CHUNK",
      "source": "doc-hoffmann-2022",
      "target": "chunk-hoffmann-2"
    },
    {
      "id": "edge-has-chunk-chunk-hoffmann-3",
      "type": "HAS_CHUNK",
      "source": "doc-hoffmann-2022",
      "target": "chunk-hoffmann-3"
    },
    {
      "id": "edge-has-chunk-chunk-edge-1",
      "type": "HAS_CHUNK",
      "source": "doc-edge-2024",
      "target": "chunk-edge-1"
    },
    {
      "id": "edge-has-chunk-chunk-edge-2",
      "type": "HAS_CHUNK",
      "source": "doc-edge-2024",
      "target": "chunk-edge-2"
    },
    {
      "id": "edge-has-chunk-chunk-edge-3",
      "type": "HAS_CHUNK",
      "source": "doc-edge-2024",
      "target": "chunk-edge-3"
    },
    {
      "id": "edge-has-chunk-chunk-liu-1",
      "type": "HAS_CHUNK",
      "source": "doc-liu-2023",
      "target": "chunk-liu-1"
    },
    {
      "id": "edge-has-chunk-chunk-liu-2",
      "type": "HAS_CHUNK",
      "source": "doc-liu-2023",
      "target": "chunk-liu-2"
    },
    {
      "id": "edge-has-chunk-chunk-liu-3",
      "type": "HAS_CHUNK",
      "source": "doc-liu-2023",
      "target": "chunk-liu-3"
    },
    {
      "id": "edge-asserts-claim-wei-1",
      "type": "ASSERTS",
      "source": "chunk-wei-1",
      "target": "claim-wei-1"
    },
    {
      "id": "edge-asserts-claim-wei-2",
      "type": "ASSERTS",
      "source": "chunk-wei-2",
      "target": "claim-wei-2"
    },
    {
      "id": "edge-asserts-claim-turpin-1",
      "type": "ASSERTS",
      "source": "chunk-turpin-1",
      "target": "claim-turpin-1"
    },
    {
      "id": "edge-asserts-claim-turpin-2",
      "type": "ASSERTS",
      "source": "chunk-turpin-2",
      "target": "claim-turpin-2"
    },
    {
      "id": "edge-asserts-claim-kaplan-1",
      "type": "ASSERTS",
      "source": "chunk-kaplan-1",
      "target": "claim-kaplan-1"
    },
    {
      "id": "edge-asserts-claim-kaplan-2",
      "type": "ASSERTS",
      "source": "chunk-kaplan-2",
      "target": "claim-kaplan-2"
    },
    {
      "id": "edge-asserts-claim-hoffmann-1",
      "type": "ASSERTS",
      "source": "chunk-hoffmann-2",
      "target": "claim-hoffmann-1"
    },
    {
      "id": "edge-asserts-claim-hoffmann-2",
      "type": "ASSERTS",
      "source": "chunk-hoffmann-3",
      "target": "claim-hoffmann-2"
    },
    {
      "id": "edge-asserts-claim-edge-1",
      "type": "ASSERTS",
      "source": "chunk-edge-2",
      "target": "claim-edge-1"
    },
    {
      "id": "edge-asserts-claim-edge-2",
      "type": "ASSERTS",
      "source": "chunk-edge-3",
      "target": "claim-edge-2"
    },
    {
      "id": "edge-asserts-claim-liu-1",
      "type": "ASSERTS",
      "source": "chunk-liu-2",
      "target": "claim-liu-1"
    },
    {
      "id": "edge-asserts-claim-liu-2",
      "type": "ASSERTS",
      "source": "chunk-liu-3",
      "target": "claim-liu-2"
    },
    {
      "id": "edge-m-1",
      "type": "MENTIONS",
      "source": "chunk-wei-1",
      "target": "concept-cot"
    },
    {
      "id": "edge-m-2",
      "type": "MENTIONS",
      "source": "chunk-wei-2",
      "target": "concept-faithfulness"
    },
    {
      "id": "edge-m-3",
      "type": "MENTIONS",
      "source": "chunk-wei-2",
      "target": "concept-cot"
    },
    {
      "id": "edge-m-4",
      "type": "MENTIONS",
      "source": "chunk-turpin-1",
      "target": "concept-cot"
    },
    {
      "id": "edge-m-5",
      "type": "MENTIONS",
      "source": "chunk-turpin-1",
      "target": "concept-faithfulness"
    },
    {
      "id": "edge-m-6",
      "type": "MENTIONS",
      "source": "chunk-turpin-2",
      "target": "concept-prompt-bias"
    },
    {
      "id": "edge-m-7",
      "type": "MENTIONS",
      "source": "chunk-kaplan-1",
      "target": "concept-scaling-laws"
    },
    {
      "id": "edge-m-8",
      "type": "MENTIONS",
      "source": "chunk-kaplan-2",
      "target": "concept-compute-optimal"
    },
    {
      "id": "edge-m-9",
      "type": "MENTIONS",
      "source": "chunk-hoffmann-1",
      "target": "concept-scaling-laws"
    },
    {
      "id": "edge-m-10",
      "type": "MENTIONS",
      "source": "chunk-hoffmann-2",
      "target": "concept-compute-optimal"
    },
    {
      "id": "edge-m-11",
      "type": "MENTIONS",
      "source": "chunk-hoffmann-2",
      "target": "concept-chinchilla-ratio"
    },
    {
      "id": "edge-m-12",
      "type": "MENTIONS",
      "source": "chunk-edge-1",
      "target": "concept-graph-rag"
    },
    {
      "id": "edge-m-13",
      "type": "MENTIONS",
      "source": "chunk-edge-2",
      "target": "concept-multi-hop"
    },
    {
      "id": "edge-m-14",
      "type": "MENTIONS",
      "source": "chunk-edge-3",
      "target": "concept-long-context"
    },
    {
      "id": "edge-m-15",
      "type": "MENTIONS",
      "source": "chunk-liu-1",
      "target": "concept-long-context"
    },
    {
      "id": "edge-m-16",
      "type": "MENTIONS",
      "source": "chunk-liu-1",
      "target": "concept-lost-middle"
    },
    {
      "id": "edge-m-17",
      "type": "MENTIONS",
      "source": "chunk-liu-3",
      "target": "concept-multi-hop"
    },
    {
      "id": "edge-cites-turpin-wei",
      "type": "CITES",
      "source": "doc-turpin-2023",
      "target": "doc-wei-2022",
      "rationale": "Turpin et al. directly audit the CoT prompting paradigm introduced by Wei et al. (2022)."
    },
    {
      "id": "edge-cites-hoffmann-kaplan",
      "type": "CITES",
      "source": "doc-hoffmann-2022",
      "target": "doc-kaplan-2020",
      "rationale": "Chinchilla directly revisits and re-estimates the compute-optimal exponents from Kaplan et al. (2020)."
    },
    {
      "id": "edge-cites-edge-liu",
      "type": "CITES",
      "source": "doc-edge-2024",
      "target": "doc-liu-2023",
      "rationale": "GraphRAG motivates structured graph retrieval by citing long-context degradation findings from Liu et al. (2023)."
    },
    {
      "id": "edge-contra-cot-faithfulness",
      "type": "CONTRADICTS",
      "source": "claim-turpin-1",
      "target": "claim-wei-2",
      "rationale": "Turpin et al. (2023) demonstrate empirically that CoT rationales omit causal prompt biases and fabricate post-hoc explanations, directly contradicting Wei et al. (2022) on CoT as a reliable interpretable window."
    },
    {
      "id": "edge-contra-cot-bias",
      "type": "CONTRADICTS",
      "source": "claim-turpin-2",
      "target": "claim-wei-2",
      "rationale": "Up to 36% accuracy drop from unmentioned answer-order bias shows CoT traces hide true causal drivers."
    },
    {
      "id": "edge-contra-chinchilla-kaplan",
      "type": "CONTRADICTS",
      "source": "claim-hoffmann-1",
      "target": "claim-kaplan-2",
      "rationale": "Hoffmann et al. (2022) prove parameters and tokens must scale 1:1 (~20 tokens/param), contradicting Kaplan et al. (2020) parameter-heavy C^0.73 vs C^0.27 split."
    },
    {
      "id": "edge-supports-chinchilla-kaplan-powerlaw",
      "type": "SUPPORTS",
      "source": "claim-hoffmann-2",
      "target": "claim-kaplan-1",
      "rationale": "Chinchilla confirms the foundational power-law predictability of LLM loss even while revising the optimal N:D ratio."
    },
    {
      "id": "edge-supports-liu-edge-longctx",
      "type": "SUPPORTS",
      "source": "claim-liu-1",
      "target": "claim-edge-2",
      "rationale": "Lost-in-the-Middle (>20pt accuracy drop at mid-context positions) directly explains why Graph-RAG outperforms flat long-context stuffing."
    },
    {
      "id": "edge-supports-liu-edge-retrieval",
      "type": "SUPPORTS",
      "source": "claim-liu-2",
      "target": "claim-edge-1",
      "rationale": "Liu et al. conclude that selective structured retrieval remains essential, reinforcing Graph-RAG multi-hop traversal over flat vector/context packing."
    },
    {
      "id": "edge-supports-turpin-wei-accuracy",
      "type": "SUPPORTS",
      "source": "claim-turpin-2",
      "target": "claim-wei-1",
      "rationale": "Turpin et al. still acknowledge CoT improves task accuracy on unbiased prompts while challenging its interpretability."
    }
  ]
}
