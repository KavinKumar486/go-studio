import { NextResponse } from "next/server";
import { getRun, publish } from "@/lib/runStore";
import { cancelFal } from "@/lib/falRunner";

type Context = { params: Promise<{ id: string }> };
export async function POST(_request: Request, context: Context) {
  const { id } = await context.params;
  const record = getRun(id);
  if (!record) return NextResponse.json({ error: "Run not found." }, { status: 404 });
  try {
    if (process.env.RUNNER === "fal") await cancelFal(record);
    else {
      record.cancelled = true;
      publish(record, { ...record.snapshot, phase: "finished", status: "cancelled", outputText: "Stopped. Charges already made are not refunded." });
    }
    return NextResponse.json({ ok: true });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not stop this run." }, { status: 400 }); }
}
