import { readFile } from "fs/promises";
import path from "path";
import { NextRequest } from "next/server";
import { isStudioAuthed } from "@/lib/studio-session";

const ALLOWED =
  /^\/(images\/(hero|campaigns|sections)\/[a-z0-9][a-z0-9._/-]{0,120}\.(jpe?g|png|webp)|videos\/hero\/[a-z0-9][a-z0-9._-]{0,80}\.mp4)$/;

async function fromGitHub(filePath: string, ref: string): Promise<Buffer | null> {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO || "hailemichael121/aura-website--2-";
  if (!token) return null;
  const response = await fetch(
    `https://api.github.com/repos/${repo}/contents/public/${filePath}?ref=${ref}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github.raw",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "aura-content-studio",
      },
      cache: "no-store",
    },
  );
  if (!response.ok) return null;
  return Buffer.from(await response.arrayBuffer());
}

function contentType(filePath: string): string {
  if (filePath.endsWith(".png")) return "image/png";
  if (filePath.endsWith(".webp")) return "image/webp";
  if (filePath.endsWith(".mp4")) return "video/mp4";
  return "image/jpeg";
}

export async function GET(request: NextRequest) {
  if (!(await isStudioAuthed())) {
    return new Response("Sign in required.", { status: 401 });
  }
  const src = request.nextUrl.searchParams.get("src") ?? "";
  if (!ALLOWED.test(src)) {
    return new Response("That file is not allowed.", { status: 400 });
  }
  const relative = src.replace(/^\//, "");
  try {
    const local = await readFile(path.join(process.cwd(), "public", relative));
    return new Response(new Uint8Array(local), { headers: { "Content-Type": contentType(src), "Cache-Control": "no-store" } });
  } catch {
    // The current deployment may not include a draft upload yet.
  }
  const remote = (await fromGitHub(relative, "studio-drafts")) ?? (await fromGitHub(relative, "main"));
  if (!remote) return new Response("File not found.", { status: 404 });
  return new Response(new Uint8Array(remote), { headers: { "Content-Type": contentType(src), "Cache-Control": "no-store" } });
}
