import init, { RelateDb } from '@relate/relate-wasm';
import wasmUrl from '@relate/relate-wasm/relate_bg.wasm?url';

type WorkerRequest =
  | { id: number; type: 'init'; opfsName: string }
  | { id: number; type: 'execute'; query: string; paramsJson: string | null }
  | { id: number; type: 'executeScript'; script: string; paramsJson: string | null }
  | { id: number; type: 'reset' };

let db: RelateDb | null = null;
let persistenceMode: 'opfs' | 'memory' = 'memory';

async function ensureInit(opfsName: string) {
  await init(wasmUrl);
  if (db) {
    return { persistenceMode };
  }
  try {
    db = await RelateDb.open(`opfs://${opfsName}`);
    persistenceMode = 'opfs';
  } catch {
    db = new RelateDb();
    persistenceMode = 'memory';
  }
  return { persistenceMode };
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'init') {
      const info = await ensureInit(msg.opfsName);
      self.postMessage({ id: msg.id, ok: true, result: info });
      return;
    }

    if (!db) {
      await ensureInit('citegraph-v1');
    }

    if (msg.type === 'execute') {
      const wireJson = db!.execute(msg.query, msg.paramsJson);
      self.postMessage({ id: msg.id, ok: true, result: wireJson });
      return;
    }

    if (msg.type === 'executeScript') {
      const envelopes = db!.executeScript(msg.script, msg.paramsJson);
      self.postMessage({ id: msg.id, ok: true, result: envelopes });
      return;
    }

    if (msg.type === 'reset') {
      db!.reset();
      self.postMessage({ id: msg.id, ok: true, result: { reset: true } });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    self.postMessage({ id: msg.id, ok: false, error: message });
  }
};
