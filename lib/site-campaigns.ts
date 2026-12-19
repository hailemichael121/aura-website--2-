import campaignsJson from "@/content/campaigns.json";

export type PromotionKind = "campaign" | "event";
export type PromotionStatus = "preparing" | "coming-soon" | "live";

export type SitePromotion = {
  id: string;
  kind: PromotionKind;
  status?: PromotionStatus;
  enabled: boolean;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  href?: string;
  startsAt?: string;
  endsAt?: string;
  popup?: boolean;
  workflow?: "draft" | "ready";
};

export const SITE_PROMOTIONS = campaignsJson as SitePromotion[];

function isWithinDates(item: SitePromotion, now: Date): boolean {
  if (item.startsAt) {
    const start = new Date(`${item.startsAt}T00:00:00`);
    if (now < start) return false;
  }
  if (item.endsAt) {
    const end = new Date(`${item.endsAt}T23:59:59.999`);
    if (now > end) return false;
  }
  return true;
}

export function getActivePromotions(
  kind?: PromotionKind,
  now = new Date(),
): SitePromotion[] {
  return SITE_PROMOTIONS.filter((item) => {
    if (item.status === "preparing") return false;
    if (!item.enabled) return false;
    if (kind && item.kind !== kind) return false;
    return isWithinDates(item, now);
  });
}

export function getActiveCampaign(now = new Date()): SitePromotion | null {
  for (const item of SITE_PROMOTIONS) {
    if (item.status === "preparing" || !item.enabled || !item.popup) continue;
    if (!isWithinDates(item, now)) continue;
    return item;
  }
  return null;
}

export type SiteCampaign = SitePromotion;
