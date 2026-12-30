import { NextRequest, NextResponse } from "next/server";
import { buildSessionCookie, registerUser } from "@/lib/auth";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  let body: { email?: unknown; name?: unknown; password?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Send a valid JSON request." }, { status: 400 }); }
  const email = typeof body.email === "string" ? body.email : "";
  const name = typeof body.name === "string" ? body.name : "";
  const password = typeof body.password === "string" ? body.password : "";
  try {
    const user = registerUser({ email, name, password });
    const response = NextResponse.json({ user }, { status: 201 });
    response.cookies.set(buildSessionCookie(user));
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not register.";
    return NextResponse.json({ error: message }, { status: message.includes("already exists") ? 409 : 400 });
  }
}
