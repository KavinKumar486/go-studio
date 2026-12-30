export type Phase = "queued" | "running" | "waiting_for_approval" | "waiting_for_input" | "cancelling" | "finished";
export type RunStatus = "running" | "completed" | "incomplete" | "failed" | "cancelled";
export type Sigil = "◆" | "＋" | "－" | "▣" | "●";

export interface PlanStep { id: string; label: string; sigil: Sigil; status: "pending" | "running" | "completed" | "failed" }
export interface Artifact { id: string; type: "image" | "video"; url: string; beforeUrl?: string; alt: string }
export interface RunSnapshot {
  runId: string; requestKey: string; conversationId: string; phase: Phase; status?: RunStatus;
  prompt: string; outputText: string; plan: PlanStep[]; artifacts: Artifact[];
  estimatedPrice?: string; estimateLabel?: string; question?: string; error?: string;
  inputRequestId?: string; questionId?: string; conversationRef?: string;
  inputKind?: "approval" | "clarification";
  responseId?: string;
  askFirst?: boolean;
  model?: string;
  actualModel?: string;
  ownerId?: string;
}
