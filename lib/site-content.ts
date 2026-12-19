import { getPageSections } from "@/lib/page-sections";
import impactJson from "@/content/impact.json";
import helplineJson from "@/content/helpline.json";
import boardJson from "@/content/board.json";
import siteCopyJson from "@/content/site-copy.json";
import {
  getActiveCampaign,
  getActivePromotions,
  SITE_PROMOTIONS,
  type SitePromotion,
} from "@/lib/site-campaigns";

export type ImpactStat = {
  value: number;
  suffix: string;
  label: string;
};

export type Helpline = {
  label: string;
  number: string;
};

export type BoardMember = {
  name: string;
  role: string;
  photo: string;
  bio: string;
  status: "active" | "inactive";
  photoAspect?: "portrait";
  workflow?: "draft" | "ready";
};

export type SiteCopy = typeof siteCopyJson;

export function getSiteCopy(): SiteCopy {
  return siteCopyJson;
}

export function getImpactStats(): ImpactStat[] {
  return impactJson.stats;
}

export function getHelpline(): Helpline {
  return helplineJson;
}

export function getBoardMembers(): BoardMember[] {
  return (boardJson.members as BoardMember[]).filter((member) => member.status !== "inactive");
}

export function getAllBoardMembers(): BoardMember[] {
  return boardJson.members as BoardMember[];
}

export function getSitePromotions(): SitePromotion[] {
  return SITE_PROMOTIONS;
}

export { getActiveCampaign, getActivePromotions, getPageSections };
