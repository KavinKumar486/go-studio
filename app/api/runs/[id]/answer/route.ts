import { NextRequest, NextResponse } from "next/server";
import { getRun, publish } from "@/lib/runStore";
import { runMock, resumeMock } from "@/lib/mockRunner";
import { answerFal } from "@/lib/falRunner";
import type { RunSnapshot } from "@/lib/types";

type Context = { params: Promise<{ id: string }> };
export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const record = getRun(id);
  if (!record) return NextResponse.json({ error: "Run not found." }, { status: 404 });
  let body: { action?: string; text?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Send a valid JSON request." }, { status: 400 }); }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return NextResponse.json({ error: "Write an answer first." }, { status: 400 });
  if (record.snapshot.phase !== "waiting_for_input") return NextResponse.json({ error: "This run is not waiting for an answer." }, { status: 409 });
  try {
    if (process.env.RUNNER === "fal") await answerFal(record, text);
    else if (/test:question/i.test(record.snapshot.prompt)) await resumeMock(record, text);
    else {
      publish(record, { ...record.snapshot, prompt: `${record.snapshot.prompt}\n\nFollow-up: ${text}`, phase: "queued", status: "running", question: undefined, plan: record.snapshot.plan.map((step) => ({ ...step, status: "pending" })) } satisfies RunSnapshot);
      void runMock(record);
    }
    return NextResponse.json({ ok: true });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not send answer." }, { status: 400 }); }
}
