import { NextResponse } from "next/server";
import { buildClearSessionCookie } from "@/lib/auth";

export const runtime = "nodejs";
export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(buildClearSessionCookie());
  return response;
}
