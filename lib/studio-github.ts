import { assertWritablePath } from "@/lib/studio-content";

type GitFile = { path: string; bytes: Buffer };

function repoSlug(): string {
  const repo = process.env.GITHUB_REPO || "hailemichael121/aura-website--2-";
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    throw new Error("The GitHub repository setting is not valid.");
  }
  return repo;
}

async function github(path: string, init?: RequestInit): Promise<unknown> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("NOT_CONFIGURED");
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "aura-content-studio",
      ...(init?.headers ?? {}),
    },
  });
  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      body = null;
    }
  }
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("GitHub did not accept the studio token.");
    }
    if (response.status === 403 || response.status === 404) {
      throw new Error(
        "GitHub refused the update. The token may not be allowed to write to main.",
      );
    }
    if (response.status === 409 || response.status === 422) {
      throw new Error("Someone else published at the same time. Try Publish again.");
    }
    throw new Error("GitHub could not save the update. Try again in a minute.");
  }
  return body;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null) {
    throw new Error("GitHub sent an unexpected response.");
  }
  return value as Record<string, unknown>;
}

export function canPublishToGitHub(): boolean {
  return Boolean(process.env.GITHUB_TOKEN);
}

const DRAFT_BRANCH = "studio-drafts";

async function branchHead(repo: string, branch: string): Promise<string | null> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("NOT_CONFIGURED");
  const response = await fetch(
    `https://api.github.com/repos/${repo}/git/ref/heads/${branch}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "aura-content-studio",
      },
    },
  );
  if (response.status === 404) return null;
  const body = asRecord(await response.json());
  if (!response.ok) throw new Error("GitHub could not read the draft.");
  const object = asRecord(body.object);
  return typeof object.sha === "string" ? object.sha : null;
}

export async function commitSiteFiles(
  files: GitFile[],
  options?: { branch?: string; message?: string },
): Promise<void> {
  if (!process.env.GITHUB_TOKEN) {
    throw new Error("NOT_CONFIGURED");
  }
  if (files.length === 0) throw new Error("Nothing to publish.");
  for (const file of files) assertWritablePath(file.path);

  const repo = repoSlug();
  const branch = options?.branch ?? "main";
  if (!/^[A-Za-z0-9._/-]+$/.test(branch)) {
    throw new Error("That branch name is not allowed.");
  }
  let parentSha = await branchHead(repo, branch);
  if (!parentSha) {
    if (branch === "main") throw new Error("GitHub could not find main.");
    const mainSha = await branchHead(repo, "main");
    if (!mainSha) throw new Error("GitHub could not find main.");
    await github(`/repos/${repo}/git/refs`, {
      method: "POST",
      body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: mainSha }),
    });
    parentSha = mainSha;
  }

  const parent = asRecord(await github(`/repos/${repo}/git/commits/${parentSha}`));
  const parentTree = asRecord(parent.tree);
  const baseTree = parentTree.sha;
  if (typeof baseTree !== "string") throw new Error("GitHub sent an unexpected response.");

  const tree = [];
  for (const file of files) {
    const blob = asRecord(
      await github(`/repos/${repo}/git/blobs`, {
        method: "POST",
        body: JSON.stringify({
          content: file.bytes.toString("base64"),
          encoding: "base64",
        }),
      }),
    );
    if (typeof blob.sha !== "string") throw new Error("GitHub sent an unexpected response.");
    tree.push({
      path: file.path,
      mode: "100644",
      type: "blob",
      sha: blob.sha,
    });
  }

  const nextTree = asRecord(
    await github(`/repos/${repo}/git/trees`, {
      method: "POST",
      body: JSON.stringify({ base_tree: baseTree, tree }),
    }),
  );
  if (typeof nextTree.sha !== "string") throw new Error("GitHub sent an unexpected response.");

  const commit = asRecord(
    await github(`/repos/${repo}/git/commits`, {
      method: "POST",
      body: JSON.stringify({
        message: options?.message ?? "Update site content from studio",
        tree: nextTree.sha,
        parents: [parentSha],
      }),
    }),
  );
  if (typeof commit.sha !== "string") throw new Error("GitHub sent an unexpected response.");

  await github(`/repos/${repo}/git/refs/heads/${branch}`, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha }),
  });
}

export async function triggerDeployHook(): Promise<void> {
  const hook = process.env.VERCEL_DEPLOY_HOOK;
  if (!hook) throw new Error("NOT_CONFIGURED");
  let url: URL;
  try {
    url = new URL(hook);
  } catch {
    throw new Error("The rebuild link is not valid.");
  }
  if (url.protocol !== "https:" || url.hostname !== "api.vercel.com") {
    throw new Error("The rebuild link is not valid.");
  }
  const response = await fetch(url, { method: "POST" });
  if (!response.ok) {
    throw new Error("The rebuild request was not accepted. Try again in a minute.");
  }
}

export async function readDraftFile(): Promise<string | null> {
  if (!process.env.GITHUB_TOKEN) return null;
  const repo = repoSlug();
  const token = process.env.GITHUB_TOKEN;
  const response = await fetch(
    `https://api.github.com/repos/${repo}/contents/content/studio-draft.json?ref=${DRAFT_BRANCH}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "aura-content-studio",
      },
    },
  );
  if (response.status === 404) return null;
  if (!response.ok) return null;
  const body = asRecord(await response.json());
  if (typeof body.content !== "string") return null;
  return Buffer.from(body.content, "base64").toString("utf8");
}

export function canRebuildSite(): boolean {
  return Boolean(process.env.VERCEL_DEPLOY_HOOK);
}
