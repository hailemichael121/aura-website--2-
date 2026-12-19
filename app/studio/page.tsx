import type { Metadata } from "next";
import { loginStudio } from "@/app/studio/actions";
import StudioEditor from "@/components/studio/studio-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readFile } from "fs/promises";
import { getAllBoardMembers, getHelpline, getImpactStats, getPageSections, getSiteCopy } from "@/lib/site-content";
import { SITE_PROMOTIONS } from "@/lib/site-campaigns";
import { parseStudioDraft, type StudioDraft } from "@/lib/studio-content";
import { canPublishToGitHub, canRebuildSite, readDraftFile } from "@/lib/studio-github";
import { isStudioAuthed, isStudioConfigured } from "@/lib/studio-session";

export const metadata: Metadata = {
  title: "Content studio",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

async function loadWorkingCopy(): Promise<{ draft: StudioDraft; fromDraft: boolean }> {
  const published: StudioDraft = {
    impact: getImpactStats(),
    helpline: getHelpline(),
    campaigns: SITE_PROMOTIONS,
    board: getAllBoardMembers(),
    sections: getPageSections(),
    site: getSiteCopy(),
    workflow: {
      hero: "ready",
      footer: "ready",
      about: "ready",
      impact: "ready",
      helpline: "ready",
      campaigns: "ready",
      board: "ready",
      sections: "ready",
    },
  };
  try {
    const local = await readFile("content/studio-draft.json", "utf8");
    return { draft: parseStudioDraft(JSON.parse(local) as unknown), fromDraft: true };
  } catch {
    // No local draft yet.
  }
  try {
    const remote = await readDraftFile();
    if (remote) return { draft: parseStudioDraft(JSON.parse(remote) as unknown), fromDraft: true };
  } catch {
    // Keep the published copy when the draft cannot be read.
  }
  return { draft: published, fromDraft: false };
}

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  if (!isStudioConfigured()) {
    return (
      <div className="min-h-screen bg-background px-4 py-16 text-foreground">
        <div className="mx-auto max-w-lg rounded-2xl border border-border bg-card p-8 shadow-sm">
          <h1 className="text-2xl font-semibold tracking-tight">Content studio</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            The studio is not configured. A technical teammate needs to set a shared password
            before anyone can edit the site.
          </p>
        </div>
      </div>
    );
  }

  if (!(await isStudioAuthed())) {
    return (
      <div className="min-h-screen bg-background px-4 py-16 text-foreground">
        <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 shadow-sm">
          <h1 className="text-2xl font-semibold tracking-tight">Content studio</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in with the shared studio password. There are no personal accounts.
          </p>
          {params.error ? (
            <p className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm">
              That password is not correct.
            </p>
          ) : null}
          <form action={loginStudio} className="mt-6 space-y-4">
            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" className="mt-1.5" required />
            </div>
            <Button type="submit" className="w-full">
              Sign in
            </Button>
          </form>
        </div>
      </div>
    );
  }

  const working = await loadWorkingCopy();

  return (
    <StudioEditor
      initial={working.draft}
      fromDraft={working.fromDraft}
      canPublish={canPublishToGitHub()}
      canRebuild={canRebuildSite()}
    />
  );
}
