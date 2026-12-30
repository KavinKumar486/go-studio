import { NextRequest, NextResponse } from "next/server";
import { createRun } from "@/lib/runStore";
import { runMock } from "@/lib/mockRunner";
import { resumeFal } from "@/lib/falRunner";
import type { RunSnapshot } from "@/lib/types";

export const runtime = "nodejs";
const activePhases = new Set(["queued", "running", "waiting_for_approval", "waiting_for_input"]);

export async function POST(request: NextRequest) {
  let body: { snapshot?: unknown; imageData?: unknown; imageName?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Send a valid recovery snapshot." }, { status: 400 }); }
  const candidate = body.snapshot;
  if (!candidate || typeof candidate !== "object") return NextResponse.json({ error: "A saved run snapshot is required." }, { status: 400 });
  const snapshot = candidate as RunSnapshot;
  if (!snapshot.runId || !snapshot.requestKey || !snapshot.prompt || !activePhases.has(snapshot.phase)) return NextResponse.json({ error: "This saved run cannot be resumed." }, { status: 400 });
  const imageData = typeof body.imageData === "string" ? body.imageData : undefined;
  if (imageData && (!/^data:image\/(?:png|jpeg|webp);base64,/i.test(imageData) || imageData.length > 900_000)) return NextResponse.json({ error: "The saved reference image is too large or unsupported." }, { status: 400 });

  const { record, reused } = createRun(snapshot, imageData ? { data: imageData, name: typeof body.imageName === "string" ? body.imageName.slice(0, 160) : "Reference image" } : undefined);
  if (!reused && snapshot.phase !== "waiting_for_approval") {
    if (process.env.RUNNER === "fal") { record.responseId = snapshot.responseId; void resumeFal(record); }
    else void runMock(record);
  }
  return NextResponse.json({ runId: record.snapshot.runId, snapshot: record.snapshot, reused }, { status: 200 });
}
