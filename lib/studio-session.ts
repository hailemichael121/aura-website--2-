import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const STUDIO_COOKIE = "aura_studio";
const MAX_AGE_SECONDS = 60 * 60 * 12;

export function isStudioConfigured(): boolean {
  return Boolean(process.env.STUDIO_PASSWORD);
}

function signingKey(): string {
  return process.env.STUDIO_SECRET || process.env.STUDIO_PASSWORD || "";
}

export function passwordsMatch(input: string, expected: string): boolean {
  const a = createHmac("sha256", "aura-studio-password").update(input).digest();
  const b = createHmac("sha256", "aura-studio-password").update(expected).digest();
  return timingSafeEqual(a, b);
}

export function signStudioSession(): string {
  const key = signingKey();
  if (!key) throw new Error("Studio is not configured");
  const body = Buffer.from(
    JSON.stringify({ exp: Date.now() + MAX_AGE_SECONDS * 1000 }),
  ).toString("base64url");
  const sig = createHmac("sha256", key).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function readStudioSession(token: string | undefined): boolean {
  const key = signingKey();
  if (!token || !key) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", key).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      exp?: unknown;
    };
    return typeof payload.exp === "number" && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export async function isStudioAuthed(): Promise<boolean> {
  if (!isStudioConfigured()) return false;
  const jar = await cookies();
  return readStudioSession(jar.get(STUDIO_COOKIE)?.value);
}

export function studioCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/studio",
    maxAge: MAX_AGE_SECONDS,
  };
}
