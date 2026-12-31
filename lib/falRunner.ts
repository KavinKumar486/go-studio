import { publish, type RunRecord } from "./runStore";
import { resolveModelEndpoint } from "./models";
import type { PlanStep, RunSnapshot } from "./types";

type FalView = {
  id?: string; status?: string; output_text?: string; output?: unknown[]; artifacts?: unknown[];
  pending_inputs?: unknown[]; error?: { message?: string } | null;
  fal?: { phase?: string; conversation_id?: string; activities?: Array<{ id: string; kind: "tool" | "reasoning"; label: string; status: string; name?: string; arguments?: unknown; output?: unknown }> };
};
type FalAgent = {
  stream(request: unknown, options?: unknown): AsyncIterable<FalView>;
  responses?: { cancel(id: string, options?: unknown): Promise<unknown>; answer(id: string, body: unknown, options?: unknown): Promise<unknown>; stream(id: string, options?: unknown): AsyncIterable<FalView> };
};
type FalStorage = {
  upload(file: Blob, options?: unknown): Promise<string>;
};
let agent: FalAgent | null = null;
let storage: FalStorage | null = null;

async function getAgent(): Promise<FalAgent> {
  if (agent) return agent;
  if (!process.env.FAL_KEY) throw new Error("FAL_KEY is missing. Add it to .env.local to use the fal runner.");
  const sdk = await import("@fal-ai/client") as unknown as { fal?: { config?: (config: unknown) => void; agent?: FalAgent; storage?: FalStorage } };
  if (!sdk.fal?.agent) throw new Error("The installed fal client does not expose fal.agent.");
  sdk.fal.config?.({ credentials: process.env.FAL_KEY });
  agent = sdk.fal.agent;
  storage = sdk.fal.storage ?? null;
  return agent;
}

async function uploadImageDataUrl(dataUrl: string): Promise<string> {
  if (/^https?:\/\//i.test(dataUrl)) return dataUrl;
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i.exec(dataUrl);
  if (!match) throw new Error("Unsupported attached image format.");
  if (!storage?.upload) throw new Error("The installed fal client does not expose fal.storage.upload.");
  const [, mimeType, base64] = match;
  const bytes = Buffer.from(base64, "base64");
  const blob = new Blob([bytes], { type: mimeType });
  return storage.upload(blob);
}

function toPlan(view: FalView, fallback: PlanStep[]): PlanStep[] {
  const output = view.output ?? [];
  const block = output.find((item) => {
    if (!item || typeof item !== "object") return false;
    const candidate = item as { type?: string; kind?: string };
    return candidate.type === "fal.block" && candidate.kind === "plan";
  }) as { data?: { steps?: Array<{ id?: string; label?: string }> } } | undefined;
  const sigil = (label: string): PlanStep["sigil"] => /background|scene|wall|sky/i.test(label) ? "▣" : /remove|delete|erase/i.test(label) ? "－" : /add|include|insert/i.test(label) ? "＋" : /color|colour|blue|red|green|black|white|style/i.test(label) ? "◆" : "●";
  if (block?.data?.steps?.length) return block.data.steps.map((step, index) => ({ id: step.id ?? `fal-plan-${index}`, label: step.label ?? fallback[index]?.label ?? "Planned step", sigil: sigil(step.label ?? fallback[index]?.label ?? ""), status: "pending" }));
  if (view.fal?.activities?.length) return view.fal.activities.map((activity) => ({ id: activity.id, label: activity.label, sigil: sigil(activity.label), status: activity.status === "completed" ? "completed" : "running" }));
  return fallback;
}

function toArtifacts(view: FalView, fallback: RunSnapshot["artifacts"], record: RunRecord): RunSnapshot["artifacts"] {
  if (!view.artifacts?.length) return fallback;
  return view.artifacts.flatMap((item, index) => {
    if (!item || typeof item !== "object") return [];
    const artifact = item as { id?: string; media_type?: string; files?: Array<{ url?: string; mime_type?: string; role?: string }>; metadata?: Record<string, unknown> };
    const file = artifact.files?.find((part) => part.role === "output") ?? artifact.files?.[0];
    if (!file?.url) return [];
    const mediaType = artifact.media_type ?? (file.mime_type?.startsWith("video/") ? "video" : "image");
    const before = artifact.metadata?.before_url;
    return [{ id: artifact.id ?? `fal-artifact-${index}`, type: mediaType === "video" ? "video" as const : "image" as const, url: file.url, ...(typeof before === "string" ? { beforeUrl: before } : mediaType === "image" && record.imageData ? { beforeUrl: record.imageData } : {}), alt: `Generated ${mediaType}` }];
  });
}

function pickModelId(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const obj = value as Record<string, unknown>;
  for (const key of ["endpoint_id", "model_id", "model", "endpointId"]) {
    const candidate = obj[key];
    if (typeof candidate === "string" && candidate.includes("/")) return candidate;
  }
  return undefined;
}

function extractActualModel(view: FalView): string | undefined {
  for (const item of view.artifacts ?? []) {
    if (!item || typeof item !== "object") continue;
    const found = pickModelId((item as { metadata?: unknown }).metadata);
    if (found) return found;
  }
  for (const activity of view.fal?.activities ?? []) {
    if (activity.kind !== "tool") continue;
    const found = pickModelId(activity.output) ?? pickModelId(activity.arguments);
    if (found) return found;
  }
  for (const item of view.output ?? []) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as { type?: string; kind?: string; name?: string; data?: { steps?: Array<{ endpoint_id?: string }> } };
    if (candidate.type === "fal.operation" && typeof candidate.name === "string" && candidate.name.includes("/")) return candidate.name;
    if (candidate.type === "fal.block" && candidate.kind === "plan") {
      const stepModel = candidate.data?.steps?.find((step) => typeof step.endpoint_id === "string" && step.endpoint_id)?.endpoint_id;
      if (stepModel) return stepModel;
    }
  }
  return undefined;
}

function toSnapshot(record: RunRecord, view: FalView): RunSnapshot {
  const pending = view.pending_inputs?.[0] as { id?: string; kind?: string; prompt?: string; questions?: Array<{ id?: string; text?: string }> } | undefined;
  const phase = view.fal?.phase;
  const status = view.status;
  const finished = phase === "finished";
  const failedOperation = view.output?.find((item) => {
    if (!item || typeof item !== "object") return false;
    const operation = item as { type?: string; status?: string };
    return operation.type === "fal.operation" && (operation.status === "failed" || operation.status === "cancelled");
  }) as { error?: { message?: string } | null } | undefined;
  const operationProblem = Boolean(failedOperation);
  const error = view.error?.message ?? failedOperation?.error?.message;
  return {
    ...record.snapshot,
    phase: finished ? "finished" : phase === "waiting_for_input" ? "waiting_for_input" : phase === "queued" ? "queued" : "running",
    status: finished ? status === "failed" ? "failed" : status === "incomplete" || operationProblem ? "incomplete" : status === "cancelled" ? "cancelled" : "completed" : "running",
    outputText: operationProblem ? `${view.output_text ?? "The response completed with an incomplete generation step."} Some requested work did not finish.` : view.output_text ?? record.snapshot.outputText,
    plan: toPlan(view, record.snapshot.plan), artifacts: toArtifacts(view, record.snapshot.artifacts, record),
    question: pending ? (pending.questions?.map((question) => question.text).join(" ") || pending.prompt || "Please answer the agent’s question.") : undefined,
    inputRequestId: pending?.id, questionId: pending?.questions?.[0]?.id,
    inputKind: pending?.kind === "approval" ? "approval" : pending ? "clarification" : undefined,
    conversationRef: view.fal?.conversation_id, responseId: view.id,
    actualModel: extractActualModel(view) ?? record.snapshot.actualModel,
    ...(error ? { error } : {}),
  };
}

async function observeFal(record: RunRecord, iterable: AsyncIterable<FalView>): Promise<void> {
  for await (const view of iterable) {
    if (record.cancelled) return;
    if (view.id) record.responseId = view.id;
    const next = toSnapshot(record, view);
    publish(record, next);
    if (next.phase === "finished") return;
  }
}

export async function startFal(record: RunRecord): Promise<void> {
  try {
    const sdkAgent = await getAgent();
    const selectedModel = record.snapshot.model ? resolveModelEndpoint(record.snapshot.model) : undefined;
    const instruction = selectedModel ? `${record.snapshot.prompt}\n\nUse model: ${selectedModel}` : record.snapshot.prompt;
    const imageUrl = record.imageData ? await uploadImageDataUrl(record.imageData) : undefined;
    const overrides: Record<string, unknown> = {};
    if (selectedModel && !imageUrl) {
      overrides.preferredModels = { "text-to-image": selectedModel };
      overrides.groups = { "text-to-image": { model: selectedModel } };
    }
    const request = {
      input: imageUrl ? [{ role: "user" as const, content: [{ type: "input_text" as const, text: instruction }, { type: "input_image" as const, image_url: imageUrl }] }] : instruction,
      ...(record.snapshot.conversationId ? { conversation: record.snapshot.conversationId } : {}),
      fal: { on_ambiguity: "ask", ...(Object.keys(overrides).length ? { generation_settings_overrides: overrides } : {}) },
    };
    await observeFal(record, sdkAgent.stream(request, {
      idempotencyKey: record.snapshot.requestKey,
      onAccepted: (accepted: FalView) => {
        if (accepted.id) record.responseId = accepted.id;
        if (record.cancelled && accepted.id) void sdkAgent.responses?.cancel(accepted.id, { idempotencyKey: crypto.randomUUID() });
      },
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "The fal request failed.";
    publish(record, { ...record.snapshot, phase: "finished", status: "failed", error: message, outputText: "The request could not finish." });
  }
}

export async function resumeFal(record: RunRecord): Promise<void> {
  try {
    if (!record.responseId) { await startFal(record); return; }
    const sdkAgent = await getAgent();
    if (!sdkAgent.responses?.stream) throw new Error("This fal SDK build cannot resume a response stream.");
    await observeFal(record, sdkAgent.responses.stream(record.responseId));
  } catch (error) {
    const message = error instanceof Error ? error.message : "The fal response could not be resumed.";
    publish(record, { ...record.snapshot, phase: "finished", status: "incomplete", error: message, outputText: "The saved run could not resume. Retry to start a new run." });
  }
}

export async function answerFal(record: RunRecord, text: string): Promise<void> {
  const sdkAgent = await getAgent();
  if (!record.responseId || !record.snapshot.inputRequestId || !sdkAgent.responses?.answer) throw new Error("This fal response has no answerable input request.");
  const answer = record.snapshot.questionId
    ? { kind: "answers", answers: [{ question_id: record.snapshot.questionId, selected_option_ids: [], text }] }
    : { kind: "approval", decision: text === "reject" ? "reject" : "approve" };
  await sdkAgent.responses.answer(record.responseId, { input_request_id: record.snapshot.inputRequestId, answer }, { idempotencyKey: crypto.randomUUID() });
  const responseId = record.responseId;
  publish(record, { ...record.snapshot, phase: "running", question: undefined, inputRequestId: undefined, questionId: undefined, inputKind: undefined, outputText: "Answer received. Continuing the run…" });
  void observeFal(record, sdkAgent.responses.stream(responseId));
}

export async function cancelFal(record: RunRecord): Promise<void> {
  const sdkAgent = await getAgent();
  record.cancelled = true;
  if (record.responseId && sdkAgent.responses?.cancel) await sdkAgent.responses.cancel(record.responseId, { idempotencyKey: crypto.randomUUID() });
  publish(record, { ...record.snapshot, phase: "finished", status: "cancelled", outputText: "Stopped. Any charges already made are not refunded." });
}
