"use server";

import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { assertWritablePath, parseStudioDraft, preparePublish } from "@/lib/studio-content";
import { filesForPublish } from "@/lib/studio-publish-filter";
import {
  canPublishToGitHub,
  commitSiteFiles,
  triggerDeployHook,
} from "@/lib/studio-github";
import {
  STUDIO_COOKIE,
  isStudioAuthed,
  isStudioConfigured,
  passwordsMatch,
  signStudioSession,
  studioCookieOptions,
} from "@/lib/studio-session";

export type StudioResult = { ok: boolean; message: string };

async function requireStudio() {
  if (!isStudioConfigured()) {
    throw new Error("The studio password is not set up yet.");
  }
  if (!(await isStudioAuthed())) {
    throw new Error("Sign in again to continue.");
  }
}

export async function loginStudio(formData: FormData) {
  const expected = process.env.STUDIO_PASSWORD;
  if (!expected) redirect("/studio");
  const password = String(formData.get("password") ?? "");
  if (!password || !passwordsMatch(password, expected)) {
    redirect("/studio?error=1");
  }
  const jar = await cookies();
  jar.set(STUDIO_COOKIE, signStudioSession(), studioCookieOptions());
  redirect("/studio");
}

export async function logoutStudio() {
  const jar = await cookies();
  jar.set(STUDIO_COOKIE, "", { ...studioCookieOptions(), maxAge: 0 });
  redirect("/studio");
}

export async function publishStudio(
  _prev: StudioResult | null,
  formData: FormData,
): Promise<StudioResult> {
  try {
    await requireStudio();
    const raw = formData.get("content");
    if (typeof raw !== "string" || raw.length > 400_000) {
      return { ok: false, message: "The form is too large to publish." };
    }
    const parsed = JSON.parse(raw) as { campaigns?: Record<string, unknown>[] };
    const savingDraftEarly = formData.get("intent") === "draft";
    if (savingDraftEarly && Array.isArray(parsed.campaigns)) {
      parsed.campaigns = parsed.campaigns.map((item) => ({
        ...item,
        title: typeof item.title === "string" && item.title.trim() ? item.title : "Untitled",
        description:
          typeof item.description === "string" && item.description.trim()
            ? item.description
            : "Draft in progress.",
        image:
          typeof item.image === "string" && item.image.trim()
            ? item.image
            : "/images/campaigns/draft-placeholder.jpg",
      }));
    }
    const draft = parseStudioDraft(parsed);
    const publishItem = String(formData.get("publishItem") ?? "");
    if (!savingDraftEarly && publishItem) {
      for (const item of draft.campaigns) {
        if (item.id !== publishItem) continue;
        if (item.status === "preparing") {
          item.status = "live";
          item.enabled = true;
        }
      }
    }
    const uploads = new Map<string, File>();
    for (const [key, value] of formData.entries()) {
      if (!key.startsWith("file:") || typeof value === "string") continue;
      const upload = value as File;
      if (typeof upload.arrayBuffer !== "function" || !upload.size) continue;
      uploads.set(key.slice(5), upload);
    }
    const patch = String(formData.get("workflowPatch") ?? "");
    const [patchKey, patchMode] = patch.split(":");
    if ((patchMode === "draft" || patchMode === "ready") && patchKey in draft.workflow) {
      draft.workflow[patchKey as keyof typeof draft.workflow] = patchMode;
    }
    const itemPatch = String(formData.get("itemPatch") ?? "");
    const [itemId, itemMode] = itemPatch.split(":");
    if (itemId && (itemMode === "draft" || itemMode === "ready")) {
      for (const item of draft.campaigns) {
        if (item.id === itemId) item.workflow = itemMode;
      }
      for (const member of draft.board) {
        if (member.name === itemId) member.workflow = itemMode;
      }
      for (const section of draft.sections) {
        if (section.id === itemId) section.workflow = itemMode;
      }
    }
    const prepared = await preparePublish(draft, uploads);
    const draftFile = {
      path: "content/studio-draft.json",
      bytes: Buffer.from(`${JSON.stringify(draft, null, 2)}\n`),
    };
    assertWritablePath(draftFile.path);
    const images = prepared.files.filter((file) => file.path.startsWith("public/"));
    const savingDraft = formData.get("intent") === "draft";

    const writeLocal = async (files: { path: string; bytes: Buffer }[]) => {
      if (process.env.NODE_ENV === "production") return;
      for (const file of files) {
        assertWritablePath(file.path);
        const full = path.join(process.cwd(), file.path);
        await mkdir(path.dirname(full), { recursive: true });
        await writeFile(full, file.bytes);
      }
    };

    if (savingDraft) {
      await writeLocal([draftFile, ...images]);
      if (canPublishToGitHub()) {
        await commitSiteFiles([draftFile, ...images], {
          branch: "studio-drafts",
          message: "Save studio draft",
        });
      }
      const markedReady = patchMode === "ready" || itemMode === "ready";
      return {
        ok: true,
        message: markedReady
          ? "Marked ready. The live site is unchanged until you press Publish ready."
          : canPublishToGitHub()
            ? "Draft saved. This is not ready, so the public site is unchanged."
            : "Draft saved on this computer. The public site is unchanged.",
      };
    }

    if (!canPublishToGitHub()) {
      return {
        ok: false,
        message:
          "Publishing is not set up yet. You can still press Save draft and come back later.",
      };
    }
    const liveFiles = filesForPublish(draft, prepared.files);
    if (liveFiles.length === 0) {
      return { ok: false, message: "Nothing is marked ready. Mark a section ready, then publish." };
    }
    await commitSiteFiles(liveFiles);
    await writeLocal([...liveFiles, draftFile]);
    try {
      await commitSiteFiles([draftFile, ...images], {
        branch: "studio-drafts",
        message: "Save studio draft",
      });
    } catch {
      // The live commit already succeeded. The draft copy can be saved again.
    }
    return {
      ok: true,
      message: "Published. Every section marked ready is saved. The live site usually updates in a few minutes. Refresh the public page after that.",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "NOT_CONFIGURED") {
      return {
        ok: false,
        message:
          "Publishing is not set up yet. You can keep editing, but nothing will go live until a technical teammate adds the GitHub token.",
      };
    }
    if (
      message &&
      !/token|secret|bearer|github_pat|ghp_/i.test(message) &&
      message.length < 240
    ) {
      return { ok: false, message };
    }
    return { ok: false, message: "Publishing failed. Nothing was changed. Try again." };
  }
}

export async function rebuildStudio(): Promise<StudioResult> {
  try {
    await requireStudio();
    await triggerDeployHook();
    return {
      ok: true,
      message: "Rebuild started. The live site will update in a few minutes.",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "NOT_CONFIGURED") {
      return {
        ok: false,
        message: "Publish already updates the live site. A separate rebuild button is not set up.",
      };
    }
    if (message && message.length < 240 && !/token|secret|hook/i.test(message)) {
      return { ok: false, message };
    }
    return { ok: false, message: "The rebuild could not be started. Try again." };
  }
}
