import { NextRequest, NextResponse } from "next/server";
import { createRun } from "@/lib/runStore";
import { planFor, runMock } from "@/lib/mockRunner";
import { startFal } from "@/lib/falRunner";
import { getCurrentUser } from "@/lib/auth";
import { DEFAULT_EDIT_IMAGE_MODEL, DEFAULT_NEW_IMAGE_MODEL, isAllowedModel, isAllowedModelForMode } from "@/lib/models";
import type { RunSnapshot } from "@/lib/types";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in or register to generate images." }, { status: 401 });
  let body: { prompt?: unknown; requestKey?: unknown; conversationId?: unknown; askFirst?: unknown; imageData?: unknown; imageName?: unknown; model?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Send a valid JSON request." }, { status: 400 }); }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) return NextResponse.json({ error: "Write a prompt first." }, { status: 400 });
  const imageData = typeof body.imageData === "string" ? body.imageData : undefined;
  if (imageData && (!/^data:image\/(?:png|jpeg|webp);base64,/i.test(imageData) || imageData.length > 900_000)) return NextResponse.json({ error: "That image is too large or uses an unsupported format. Choose a smaller PNG, JPEG, or WebP image." }, { status: 400 });
  const isEdit = Boolean(imageData);
  if (body.model !== undefined && (!isAllowedModel(body.model) || !isAllowedModelForMode(body.model, isEdit))) {
    return NextResponse.json({ error: "Unsupported model selected." }, { status: 400 });
  }
  const model = body.model ?? (isEdit ? DEFAULT_EDIT_IMAGE_MODEL : DEFAULT_NEW_IMAGE_MODEL);
  const requestKey = typeof body.requestKey === "string" && body.requestKey ? body.requestKey : crypto.randomUUID();
  const snapshot: RunSnapshot = {
    runId: crypto.randomUUID(), requestKey,
    conversationId: typeof body.conversationId === "string" ? body.conversationId : "",
    phase: "queued",
    askFirst: false,
    model,
    status: "running", prompt, outputText: "Your request is queued.",
    ownerId: user.id,
    plan: planFor(prompt), artifacts: [],
  };
  const { record, reused } = createRun(snapshot, imageData ? { data: imageData, name: typeof body.imageName === "string" ? body.imageName.slice(0, 160) : "Reference image" } : undefined);
  if (!reused) {
    if (process.env.RUNNER === "fal") void startFal(record); else void runMock(record);
  }
  return NextResponse.json({ runId: record.snapshot.runId, snapshot: record.snapshot, reused }, { status: reused ? 200 : 202 });
}
