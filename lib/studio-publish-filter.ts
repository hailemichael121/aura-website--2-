import { getAllBoardMembers, getPageSections, getSiteCopy } from "@/lib/site-content";
import { SITE_PROMOTIONS } from "@/lib/site-campaigns";
import type { StudioDraft } from "@/lib/studio-content";

type GitFile = { path: string; bytes: Buffer };

function strip<T extends { workflow?: string }>(item: T) {
  const copy = { ...item };
  delete copy.workflow;
  return copy;
}

export function filesForPublish(draft: StudioDraft, files: GitFile[]): GitFile[] {
  const ready = draft.workflow;
  const copy = getSiteCopy();
  const nextCopy = {
    hero: ready.hero === "ready" ? draft.site.hero : copy.hero,
    footer: ready.footer === "ready" ? draft.site.footer : copy.footer,
    about: ready.about === "ready" ? draft.site.about : copy.about,
    nav: ready.footer === "ready" ? draft.site.nav : copy.nav,
    programs: ready.hero === "ready" ? draft.site.programs : copy.programs,
  };
  const campaigns = draft.campaigns.flatMap((item) => {
    if (item.workflow !== "draft") return [strip(item)];
    const previous = SITE_PROMOTIONS.find((row) => row.id === item.id);
    return previous ? [strip(previous)] : [];
  });
  const sections = draft.sections.flatMap((section) => {
    if (section.workflow !== "draft") return [strip(section)];
    const previous = getPageSections().find((row) => row.id === section.id);
    return previous ? [strip(previous)] : [];
  });
  const board = draft.board.flatMap((member) => {
    if (member.workflow !== "draft") return [strip(member)];
    const previous = getAllBoardMembers().find((row) => row.name === member.name);
    return previous ? [strip(previous)] : [];
  });

  return files.flatMap((file) => {
    if (file.path === "content/impact.json") return ready.impact === "ready" ? [file] : [];
    if (file.path === "content/helpline.json") return ready.helpline === "ready" ? [file] : [];
    if (file.path === "content/campaigns.json") {
      return [{ path: file.path, bytes: Buffer.from(`${JSON.stringify(campaigns, null, 2)}\n`) }];
    }
    if (file.path === "content/board.json") {
      return [{ path: file.path, bytes: Buffer.from(`${JSON.stringify({ members: board }, null, 2)}\n`) }];
    }
    if (file.path === "content/page-sections.json") {
      return [{ path: file.path, bytes: Buffer.from(`${JSON.stringify({ sections }, null, 2)}\n`) }];
    }
    if (file.path === "content/site-copy.json") {
      const changed = ready.hero === "ready" || ready.footer === "ready" || ready.about === "ready";
      return changed
        ? [{ path: file.path, bytes: Buffer.from(`${JSON.stringify(nextCopy, null, 2)}\n`) }]
        : [];
    }
    return [file];
  });
}
