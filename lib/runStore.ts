import type { RunSnapshot } from "./types";

export interface RunRecord {
  snapshot: RunSnapshot;
  listeners: Set<(snapshot: RunSnapshot) => void>;
  cancelled: boolean;
  generationStarted: boolean;
  responseId?: string;
  imageData?: string;
  imageName?: string;
}

interface RunStoreState {
  records: Map<string, RunRecord>;
  idempotency: Map<string, string>;
}

type ProcessGlobal = typeof globalThis & { __gostudioCreativeAgentRunStore?: RunStoreState };
const processGlobal = globalThis as ProcessGlobal;
const state = processGlobal.__gostudioCreativeAgentRunStore ?? {
  records: new Map<string, RunRecord>(),
  idempotency: new Map<string, string>(),
};
processGlobal.__gostudioCreativeAgentRunStore = state;
const { records, idempotency } = state;

export function createRun(snapshot: RunSnapshot, image?: { data: string; name: string }): { record: RunRecord; reused: boolean } {
  const oldId = idempotency.get(snapshot.requestKey);
  if (oldId) {
    const old = records.get(oldId);
    if (old) return { record: old, reused: true };
  }
  const record = { snapshot, listeners: new Set<(snapshot: RunSnapshot) => void>(), cancelled: false, generationStarted: false, imageData: image?.data, imageName: image?.name };
  records.set(snapshot.runId, record);
  idempotency.set(snapshot.requestKey, snapshot.runId);
  return { record, reused: false };
}

export function getRun(runId: string): RunRecord | undefined { return records.get(runId); }
export function publish(record: RunRecord, snapshot: RunSnapshot): void {
  record.snapshot = snapshot;
  for (const listener of record.listeners) listener(snapshot);
}
export function subscribe(record: RunRecord, listener: (snapshot: RunSnapshot) => void): () => void {
  record.listeners.add(listener);
  listener(record.snapshot);
  return () => record.listeners.delete(listener);
}
