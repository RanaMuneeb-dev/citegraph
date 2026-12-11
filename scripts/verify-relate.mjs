import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initSync, RelateDb } from '../node_modules/@relate/relate-wasm/relate.js';
import ts from 'typescript';

initSync({ module: readFileSync('./node_modules/@relate/relate-wasm/relate_bg.wasm') });
const db = new RelateDb();

const corpusSrc = readFileSync('./src/data/sampleCorpus.ts', 'utf8');
const jsCode = ts.transpileModule(corpusSrc, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const dataUrl = 'data:text/javascript;base64,' + Buffer.from(jsCode).toString('base64');
const mod = await import(dataUrl);

for (const node of mod.SAMPLE_NODES) {
  const props = {};
  for (const [k, v] of Object.entries(node)) {
    if (k !== 'label' && v !== undefined) props[k] = v;
  }
  const res = JSON.parse(db.execute(`CREATE (n:${node.label} $props)`, JSON.stringify({ props })));
  assert.equal(res.error, null, `Failed creating node ${node.id}: ${res.error}`);
}

for (const edge of mod.SAMPLE_EDGES) {
  const props = { id: edge.id, provenance: edge.provenance ?? 'curated-seed' };
  if (edge.rationale) props.rationale = edge.rationale;
  const res = JSON.parse(
    db.execute(
      `MATCH (a {id: $src}), (b {id: $dst}) CREATE (a)-[r:${edge.type} $props]->(b)`,
      JSON.stringify({ src: edge.source, dst: edge.target, props })
    )
  );
  assert.equal(res.error, null, `Failed creating edge ${edge.id}: ${res.error}`);
}

const contraRes = JSON.parse(
  db.execute(
    'MATCH (d1:Document)-[hc1:HAS_CHUNK]->(c1:Chunk)-[a1:ASSERTS]->(cl1:Claim)-[r:CONTRADICTS]->(cl2:Claim)<-[a2:ASSERTS]-(c2:Chunk)<-[hc2:HAS_CHUNK]-(d2:Document) RETURN d1, hc1, c1, a1, cl1, r, cl2, a2, c2, hc2, d2',
    null
  )
);
assert.equal(contraRes.error, null);
assert.equal(contraRes.rows.length, 3, 'Expected 3 cross-paper contradiction paths');
assert.equal(contraRes.rows[0].r.properties.provenance, 'curated-seed');

const hopRes = JSON.parse(
  db.execute(
    'MATCH (d:Document)-[hc:HAS_CHUNK]->(c:Chunk) WHERE c.id IN $chunkIds OPTIONAL MATCH (c)-[m:MENTIONS]->(concept:Concept) OPTIONAL MATCH (c)-[a:ASSERTS]->(cl:Claim) OPTIONAL MATCH (cl)-[rel:SUPPORTS|CONTRADICTS]-(otherCl:Claim)<-[oa:ASSERTS]-(otherChunk:Chunk)<-[ohc:HAS_CHUNK]-(otherDoc:Document) RETURN d, hc, c, m, concept, a, cl, rel, oa, otherCl, otherChunk, ohc, otherDoc',
    JSON.stringify({ chunkIds: ['chunk-edge-2', 'chunk-liu-1'] })
  )
);
assert.equal(hopRes.error, null);
assert.ok(hopRes.rows.length >= 2, 'Expected 2-hop Graph-RAG rows');

const stressRes = JSON.parse(
  db.execute(
    'MATCH (d:Document)-[hc:HAS_CHUNK]->(c:Chunk)-[a:ASSERTS]->(cl:Claim) WHERE cl.id IN $claimIds OPTIONAL MATCH (cl)-[rel:SUPPORTS|CONTRADICTS]-(otherCl:Claim)<-[oa:ASSERTS]-(otherChunk:Chunk)<-[ohc:HAS_CHUNK]-(otherDoc:Document) OPTIONAL MATCH (otherCl)-[rel2:SUPPORTS|CONTRADICTS]-(downstreamCl:Claim) RETURN d, hc, c, a, cl, rel, otherCl, oa, otherChunk, ohc, otherDoc, rel2, downstreamCl',
    JSON.stringify({ claimIds: ['claim-wei-2'] })
  )
);
assert.equal(stressRes.error, null);
assert.ok(stressRes.rows.length >= 2, 'Expected stress-test refutation rows for Wei CoT claim');

const snapshot = JSON.parse(readFileSync('./data/citegraph-corpus.rl', 'utf8'));
assert.equal(snapshot.format, 'citegraph-rl-v1');
assert.equal(snapshot.nodes.length, mod.SAMPLE_NODES.length);
assert.equal(snapshot.edges.length, mod.SAMPLE_EDGES.length);

const delRes = JSON.parse(
  db.execute(
    'MATCH (n) WHERE n.id IN $ids DETACH DELETE n',
    JSON.stringify({ ids: ['doc-liu-2023', 'chunk-liu-1', 'chunk-liu-2', 'chunk-liu-3', 'claim-liu-1', 'claim-liu-2'] })
  )
);
assert.equal(delRes.error, null);
assert.equal(delRes.stats.nodes_deleted, 6);

console.log(
  `[verify-relate] PASS: ${mod.SAMPLE_NODES.length} nodes, ${mod.SAMPLE_EDGES.length} edges, ` +
    `3 contradictions (${contraRes.elapsed_ms.toFixed(2)} ms), ` +
    `2-hop expansion (${hopRes.elapsed_ms.toFixed(2)} ms), ` +
    `stress-test cascade (${stressRes.elapsed_ms.toFixed(2)} ms), ` +
    `DETACH DELETE (${delRes.elapsed_ms.toFixed(2)} ms)`
);
