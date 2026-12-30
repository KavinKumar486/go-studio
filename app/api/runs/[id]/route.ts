import { getRun, subscribe } from "@/lib/runStore";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  const record = getRun(id);
  if (!record) return NextResponse.json({ error: "This run is not available in this server session. Your saved prompt is still in this browser." }, { status: 404 });
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      const unsubscribe = subscribe(record, (snapshot) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(snapshot)}\n\n`)));
      const heartbeat = setInterval(() => controller.enqueue(encoder.encode(": keep-alive\n\n")), 15000);
      cleanup = () => { clearInterval(heartbeat); unsubscribe(); };
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
}
