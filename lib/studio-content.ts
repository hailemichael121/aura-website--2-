import {
  getAllBoardMembers,
  getSiteCopy,
  type BoardMember,
  type ImpactStat,
  type Helpline,
  type SiteCopy,
} from "@/lib/site-content";

export type BlockKey = "hero" | "footer" | "about" | "impact" | "helpline" | "campaigns" | "board" | "sections";
export type Workflow = "draft" | "ready";
import type { PromotionKind, SitePromotion } from "@/lib/site-campaigns";
import { getPageSections, type PageSection, type PageId, type SectionKind, type SectionSlot } from "@/lib/page-sections";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export type StudioDraft = {
  impact: ImpactStat[];
  helpline: Helpline;
  campaigns: SitePromotion[];
  board: BoardMember[];
  sections: PageSection[];
  site: SiteCopy;
  workflow: Record<BlockKey, Workflow>;
};

export type PreparedPublish = {
  files: { path: string; bytes: Buffer }[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, max: number, field: string): string {
  if (typeof value !== "string") {
    throw new Error(`${field} needs to be text.`);
  }
  const text = value.replace(/\u0000/g, "").trim();
  if (text.length > max) {
    throw new Error(`${field} is too long.`);
  }
  return text;
}

function optionalText(value: unknown, max: number, field: string): string | undefined {
  if (value == null || value === "") return undefined;
  const text = cleanText(value, max, field);
  return text || undefined;
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function assertImagePath(path: string): void {
  if (!/^\/images\/campaigns\/[a-z0-9][a-z0-9._-]{0,80}\.(jpe?g|png|webp)$/.test(path)) {
    throw new Error("A picture path is not allowed. Upload a new JPEG, PNG, or WebP.");
  }
}

export function assertWritablePath(path: string): void {
  if (path.includes("..") || path.includes("\\") || path.startsWith("/")) {
    throw new Error("That file location is not allowed.");
  }
  const contentOk = /^content\/(impact|helpline|campaigns|board|site-copy|page-sections|studio-draft)\.json$/.test(path);
  const imageOk =
    /^public\/images\/(campaigns|hero|sections)\/[a-z0-9][a-z0-9._/-]{0,100}\.(jpe?g|png|webp)$/.test(path) ||
    /^public\/videos\/hero\/[a-z0-9][a-z0-9._-]{0,80}\.mp4$/.test(path);
  if (!contentOk && !imageOk) {
    throw new Error("That file location is not allowed.");
  }
}

function imageKind(bytes: Buffer): "jpg" | "png" | "webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "png";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

function slugId(title: string, used: Set<string>): string {
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "item";
  let id = base;
  let n = 2;
  while (used.has(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  used.add(id);
  return id;
}

export function parseStudioDraft(raw: unknown): StudioDraft {
  if (!isRecord(raw)) throw new Error("The form could not be read. Try again.");

  if (!Array.isArray(raw.impact) || raw.impact.length < 1 || raw.impact.length > 8) {
    throw new Error("Add between 1 and 8 impact numbers.");
  }
  const impact: ImpactStat[] = raw.impact.map((item, index) => {
    if (!isRecord(item)) throw new Error("An impact number is incomplete.");
    const value = Number(item.value);
    if (!Number.isInteger(value) || value < 0 || value > 10_000_000) {
      throw new Error(`Impact number ${index + 1} must be a whole number.`);
    }
    const suffix = cleanText(item.suffix ?? "", 8, "The text after a number");
    if (suffix && !/^[+%]{1,3}$/.test(suffix)) {
      throw new Error("The text after a number can only be + or %.");
    }
    const label = cleanText(item.label, 140, "An impact label");
    if (!label) throw new Error("Each impact number needs a label.");
    return { value, suffix, label };
  });

  if (!isRecord(raw.helpline)) throw new Error("The helpline section is missing.");
  const label = cleanText(raw.helpline.label, 80, "Helpline label");
  const number = cleanText(raw.helpline.number, 24, "Helpline number");
  if (!label) throw new Error("The helpline needs a label.");
  if (!/^[0-9][0-9\s-]{0,22}$/.test(number)) {
    throw new Error("The helpline number can only use digits, spaces, and dashes.");
  }

  if (!Array.isArray(raw.campaigns) || raw.campaigns.length > 24) {
    throw new Error("There are too many campaigns or events.");
  }

  const used = new Set<string>();
  const campaigns: SitePromotion[] = raw.campaigns.map((item, index) => {
    if (!isRecord(item)) throw new Error("A campaign is incomplete.");
    const place = `Item ${index + 1}`;
    const title = cleanText(item.title, 140, `${place} title`);
    if (!title) throw new Error(`${place} needs a title.`);
    let id = typeof item.id === "string" ? item.id.trim() : "";
    if (!/^[a-z0-9][a-z0-9-]{0,78}$/.test(id)) id = slugId(title, used);
    else if (used.has(id)) id = slugId(title, used);
    else used.add(id);

    const status =
      item.status === "preparing" || item.status === "coming-soon" || item.status === "live"
        ? item.status
        : "live";
    const kind = item.kind === "event" || item.kind === "campaign" ? item.kind : null;
    if (!kind) throw new Error(`${place} must be a campaign or an event.`);

    const description = cleanText(item.description, 800, `${place} description`);
    if (!description) throw new Error(`${place} needs a short description.`);

    const href = optionalText(item.href, 200, `${place} link`);
    if (href && !/^\/[A-Za-z0-9/_-]{0,180}$/.test(href) && !/^https:\/\/[^\s]{1,180}$/.test(href)) {
      throw new Error(`${place} link must start with / or https://.`);
    }

    const startsAt = optionalText(item.startsAt, 10, `${place} start date`);
    const endsAt = optionalText(item.endsAt, 10, `${place} end date`);
    if (startsAt && !isDate(startsAt)) throw new Error(`${place} has a start date that is not valid.`);
    if (endsAt && !isDate(endsAt)) throw new Error(`${place} has an end date that is not valid.`);

    const image = cleanText(item.image ?? "", 120, `${place} picture`);
    if (image) assertImagePath(image);

    const imageAlt =
      optionalText(item.imageAlt, 200, `${place} picture description`) || title;

    const promo: SitePromotion = {
      id,
      kind: kind as PromotionKind,
      status,
      enabled: status === "preparing" ? false : item.enabled !== false,
      workflow: item.workflow === "draft" ? "draft" : "ready",
      title,
      description,
      image,
      imageAlt,
    };
    if (item.popup === true) promo.popup = true;
    if (href) promo.href = href;
    if (startsAt) promo.startsAt = startsAt;
    if (endsAt) promo.endsAt = endsAt;
    return promo;
  });

  const boardSource = Array.isArray(raw.board) ? raw.board : getAllBoardMembers();
  if (boardSource.length > 20) {
    throw new Error("There are too many board members.");
  }
  const board: BoardMember[] = boardSource.map((item, index) => {
    if (!isRecord(item)) throw new Error("A board member is incomplete.");
    const place = `Board member ${index + 1}`;
    const name = cleanText(item.name, 80, `${place} name`);
    const role = cleanText(item.role, 80, `${place} role`);
    const bio = cleanText(item.bio, 800, `${place} biography`);
    const photo = cleanText(item.photo, 160, `${place} picture`);
    if (!name || !role) throw new Error(`${place} needs a name and a role.`);
    if (photo && !photo.startsWith("/images/")) {
      throw new Error(`${place} picture must stay in the site images folder.`);
    }
    const status = item.status === "inactive" ? "inactive" : "active";
    const member: BoardMember = {
      name,
      role,
      bio,
      photo,
      status,
      workflow: item.workflow === "draft" ? "draft" : "ready",
    };
    if (item.photoAspect === "portrait") member.photoAspect = "portrait";
    return member;
  });

  const pageIds = new Set(["home", "about", "programs", "community", "resources", "get-involved", "contact", "blog", "faq", "get-help", "join-us"]);
  const slots = new Set(["after-hero", "after-impact", "top", "end"]);
  const kinds = new Set(["statement", "cards", "quote", "cta", "split", "steps", "banner"]);
  const sectionSource = Array.isArray(raw.sections) ? raw.sections : getPageSections();
  if (sectionSource.length > 40) throw new Error("There are too many page sections.");
  const sections: PageSection[] = sectionSource.map((item, index) => {
    if (!isRecord(item)) throw new Error("A page section is incomplete.");
    const place = `Section ${index + 1}`;
    const id = typeof item.id === "string" && /^[a-z0-9][a-z0-9-]{0,78}$/.test(item.id) ? item.id : `section-${index + 1}`;
    const page = pageIds.has(String(item.page)) ? (item.page as PageId) : "home";
    const slot = slots.has(String(item.slot)) ? (item.slot as SectionSlot) : "end";
    const kind = kinds.has(String(item.kind)) ? (item.kind as SectionKind) : "statement";
    const items = Array.isArray(item.items)
      ? item.items.slice(0, 6).map((row, itemIndex) => {
          if (!isRecord(row)) throw new Error(`${place} card ${itemIndex + 1} is incomplete.`);
          return {
            title: cleanText(row.title ?? "", 80, `${place} card title`),
            text: cleanText(row.text ?? "", 240, `${place} card text`),
          };
        })
      : [];
    const image = typeof item.image === "string" ? item.image.trim() : "";
    if (image && !image.startsWith("/images/")) {
      throw new Error(`${place} picture must stay in the site images folder.`);
    }
    return {
      id,
      page,
      slot,
      kind,
      workflow: item.workflow === "draft" ? "draft" : "ready",
      enabled: item.enabled !== false,
      eyebrow: cleanText(item.eyebrow ?? "", 80, `${place} eyebrow`),
      title: cleanText(item.title ?? "", 140, `${place} title`) || "Untitled section",
      body: cleanText(item.body ?? "", 800, `${place} text`),
      buttonLabel: cleanText(item.buttonLabel ?? "", 40, `${place} button`),
      buttonHref: cleanText(item.buttonHref ?? "", 200, `${place} link`),
      image,
      items,
    };
  });

  const publishedCopy = getSiteCopy();
  const heroIn = isRecord(raw.site) && isRecord(raw.site.hero) ? raw.site.hero : {};
  const aboutIn = isRecord(raw.site) && isRecord(raw.site.about) ? raw.site.about : {};
  const site = isRecord(raw.site)
    ? {
        ...publishedCopy,
        hero: {
          ...publishedCopy.hero,
          ...heroIn,
          buttons: Array.isArray(heroIn.buttons) ? heroIn.buttons : publishedCopy.hero.buttons,
          slides: Array.isArray(heroIn.slides) ? heroIn.slides : publishedCopy.hero.slides,
        },
        footer: { ...publishedCopy.footer, ...(isRecord(raw.site.footer) ? raw.site.footer : {}) },
        nav: {
          ...publishedCopy.nav,
          ...(isRecord(raw.site.nav) ? raw.site.nav : {}),
          links: Array.isArray((raw.site.nav as { links?: unknown })?.links)
            ? (raw.site.nav as { links: SiteCopy["nav"]["links"] }).links
            : publishedCopy.nav.links,
        },
        about: {
          ...publishedCopy.about,
          ...aboutIn,
          values: Array.isArray(aboutIn.values) ? aboutIn.values : publishedCopy.about.values,
          leadership: Array.isArray(aboutIn.leadership) ? aboutIn.leadership : publishedCopy.about.leadership,
          coFounders: Array.isArray(aboutIn.coFounders) ? aboutIn.coFounders : publishedCopy.about.coFounders,
        },
        programs: {
          categories: Array.isArray((raw.site.programs as { categories?: unknown })?.categories)
            ? (raw.site.programs as { categories: SiteCopy["programs"]["categories"] }).categories
            : publishedCopy.programs.categories,
        },
      }
    : publishedCopy;
  const workflowSource = isRecord(raw.workflow) ? raw.workflow : {};
  const keys: BlockKey[] = ["hero", "footer", "about", "impact", "helpline", "campaigns", "board", "sections"];
  const workflow = Object.fromEntries(
    keys.map((key) => [key, workflowSource[key] === "draft" ? "draft" : "ready"]),
  ) as Record<BlockKey, Workflow>;

  return { impact, helpline: { label, number }, campaigns, board, sections, site: site as SiteCopy, workflow };
}

export async function preparePublish(
  draft: StudioDraft,
  files: Map<string, File>,
): Promise<PreparedPublish> {
  const writes: { path: string; bytes: Buffer }[] = [];

  for (const item of draft.campaigns) {
    const file = files.get(item.id);
    if (!file || file.size === 0) {
      if (!item.image || item.image.endsWith("/draft-placeholder.jpg")) {
        if (item.status === "preparing") {
          item.image = "";
          continue;
        }
        throw new Error(`“${item.title}” needs a picture before it can go on the site.`);
      }
      continue;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error(`“${item.title}” picture must be 4 MB or smaller.`);
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const kind = imageKind(bytes);
    if (!kind) {
      throw new Error(`“${item.title}” picture must be a JPEG, PNG, or WebP.`);
    }
    const stamp = Date.now().toString(36);
    const base = item.id.slice(0, 40);
    const filename = `${base}-${stamp}.${kind}`;
    const gitPath = `public/images/campaigns/${filename}`;
    assertWritablePath(gitPath);
    item.image = `/images/campaigns/${filename}`;
    writes.push({ path: gitPath, bytes });
  }

  for (const slide of draft.site?.hero?.slides ?? []) {
    const file = files.get(`slide:${slide.id}`);
    if (!file || file.size === 0) continue;
    if (file.size > MAX_IMAGE_BYTES) throw new Error("Each hero file must be 4 MB or smaller.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const isVideo = slide.type === "video";
    const videoOk = bytes.length > 12 && bytes.toString("ascii", 4, 8) === "ftyp";
    const kind = isVideo ? (videoOk ? "mp4" : null) : imageKind(bytes);
    if (!kind) throw new Error("Hero files must be a JPEG, PNG, WebP, or MP4.");
    const filename = `${slide.id.slice(0, 40)}-${Date.now().toString(36)}.${kind}`;
    const gitPath = isVideo ? `public/videos/hero/${filename}` : `public/images/hero/${filename}`;
    assertWritablePath(gitPath);
    slide.src = isVideo ? `/videos/hero/${filename}` : `/images/hero/${filename}`;
    writes.push({ path: gitPath, bytes });
  }

  for (const slide of draft.site?.hero?.slides ?? []) {
    if (!slide.src) {
      throw new Error("A hero slide is missing its picture or video. Choose the file, then save again.");
    }
  }

  const impactPath = "content/impact.json";
  const helplinePath = "content/helpline.json";
  const campaignsPath = "content/campaigns.json";
  const boardPath = "content/board.json";
  const copyPath = "content/site-copy.json";
  const sectionsPath = "content/page-sections.json";
  for (const path of [impactPath, helplinePath, campaignsPath, boardPath, copyPath, sectionsPath]) assertWritablePath(path);

  for (const section of draft.sections) {
    const file = files.get(`section:${section.id}`);
    if (!file || file.size === 0) continue;
    if (file.size > MAX_IMAGE_BYTES) throw new Error("A section picture is larger than 4 MB.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const kind = imageKind(bytes);
    if (!kind) throw new Error("Section pictures must be a JPEG, PNG, or WebP.");
    const filename = `${section.id.slice(0, 40)}-${Date.now().toString(36)}.${kind}`;
    const gitPath = `public/images/sections/${filename}`;
    assertWritablePath(gitPath);
    section.image = `/images/sections/${filename}`;
    writes.push({ path: gitPath, bytes });
  }

  writes.push(
    {
      path: impactPath,
      bytes: Buffer.from(`${JSON.stringify({ stats: draft.impact }, null, 2)}\n`),
    },
    {
      path: helplinePath,
      bytes: Buffer.from(`${JSON.stringify(draft.helpline, null, 2)}\n`),
    },
    {
      path: campaignsPath,
      bytes: Buffer.from(`${JSON.stringify(draft.campaigns, null, 2)}\n`),
    },
    {
      path: boardPath,
      bytes: Buffer.from(`${JSON.stringify({ members: draft.board }, null, 2)}\n`),
    },
    {
      path: copyPath,
      bytes: Buffer.from(`${JSON.stringify(draft.site, null, 2)}\n`),
    },
    {
      path: sectionsPath,
      bytes: Buffer.from(`${JSON.stringify({ sections: draft.sections }, null, 2)}\n`),
    },
  );

  return { files: writes };
}
