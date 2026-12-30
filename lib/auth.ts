import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";

export interface PublicUser {
  id: string;
  email: string;
  name: string;
}

interface StoredUser extends PublicUser {
  salt: string;
  passwordHash: string;
  createdAt: number;
}

const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const SECRET_FILE = path.join(DATA_DIR, ".session-secret");
export const SESSION_COOKIE = "gostudio.session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function getSecret(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  const g = globalThis as typeof globalThis & { __gostudioAuthSecret?: string };
  if (g.__gostudioAuthSecret) return g.__gostudioAuthSecret;
  ensureDataDir();
  if (fs.existsSync(SECRET_FILE)) {
    const saved = fs.readFileSync(SECRET_FILE, "utf8").trim();
    if (saved) {
      g.__gostudioAuthSecret = saved;
      return saved;
    }
  }
  const generated = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(SECRET_FILE, generated, { encoding: "utf8", mode: 0o600 });
  g.__gostudioAuthSecret = generated;
  return generated;
}

function readUsers(): StoredUser[] {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(USERS_FILE, "utf8")) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredUser[]) : [];
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUser[]) {
  ensureDataDir();
  const temp = `${USERS_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(users, null, 2), "utf8");
  fs.renameSync(temp, USERS_FILE);
}

function toPublic(user: StoredUser): PublicUser {
  return { id: user.id, email: user.email, name: user.name };
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function signToken(userId: string): string {
  const payload = `${userId}.${Date.now()}`;
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

function verifyToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, issuedAtRaw, sig] = parts;
  if (!userId || !issuedAtRaw || !sig) return null;
  const issuedAt = Number(issuedAtRaw);
  if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > SESSION_MAX_AGE_SECONDS * 1000) return null;
  const payload = `${userId}.${issuedAtRaw}`;
  const expected = crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
  const sigBuf = Buffer.from(sig, "hex");
  const expBuf = Buffer.from(expected, "hex");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return userId;
}

export function registerUser(input: { email: string; name: string; password: string }): PublicUser {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim() || email.split("@")[0] || "User";
  const password = input.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  if (password.length < 6) throw new Error("Password must be at least 6 characters.");
  const users = readUsers();
  if (users.some((item) => item.email === email)) throw new Error("An account with this email already exists.");
  const salt = crypto.randomBytes(16).toString("hex");
  const user: StoredUser = {
    id: crypto.randomUUID(),
    email,
    name: name.slice(0, 60),
    salt,
    passwordHash: hashPassword(password, salt),
    createdAt: Date.now(),
  };
  users.push(user);
  writeUsers(users);
  return toPublic(user);
}

export function verifyUser(input: { email: string; password: string }): PublicUser {
  const email = input.email.trim().toLowerCase();
  const users = readUsers();
  const user = users.find((item) => item.email === email);
  if (!user) throw new Error("Invalid email or password.");
  const candidate = Buffer.from(hashPassword(input.password, user.salt), "hex");
  const expected = Buffer.from(user.passwordHash, "hex");
  if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
    throw new Error("Invalid email or password.");
  }
  return toPublic(user);
}

export async function getCurrentUser(): Promise<PublicUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const userId = verifyToken(token);
  if (!userId) return null;
  const user = readUsers().find((item) => item.id === userId);
  return user ? toPublic(user) : null;
}

export function buildSessionCookie(user: PublicUser) {
  return {
    name: SESSION_COOKIE,
    value: signToken(user.id),
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  };
}

export function buildClearSessionCookie() {
  return {
    name: SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  };
}
