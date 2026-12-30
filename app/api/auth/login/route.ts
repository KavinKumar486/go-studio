import { NextRequest, NextResponse } from "next/server";
import { buildSessionCookie, verifyUser } from "@/lib/auth";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  let body: { email?: unknown; password?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Send a valid JSON request." }, { status: 400 }); }
  const email = typeof body.email === "string" ? body.email : "";
  const password = typeof body.password === "string" ? body.password : "";
  try {
    const user = verifyUser({ email, password });
    const response = NextResponse.json({ user });
    response.cookies.set(buildSessionCookie(user));
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid email or password.";
    return NextResponse.json({ error: message }, { status: 401 });
  }
}
