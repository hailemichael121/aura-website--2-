import sectionsJson from "@/content/page-sections.json";

export const PAGE_OPTIONS = [
  { id: "home", label: "Home", slots: ["after-hero", "after-impact", "end"] },
  { id: "about", label: "About", slots: ["top", "end"] },
  { id: "programs", label: "Programs", slots: ["top", "end"] },
  { id: "community", label: "Community", slots: ["top", "end"] },
  { id: "resources", label: "Resources", slots: ["top", "end"] },
  { id: "get-involved", label: "Get involved", slots: ["top", "end"] },
  { id: "contact", label: "Contact", slots: ["top", "end"] },
  { id: "blog", label: "Blog", slots: ["top", "end"] },
  { id: "faq", label: "FAQ", slots: ["top", "end"] },
  { id: "get-help", label: "Get help", slots: ["top", "end"] },
  { id: "join-us", label: "Join us", slots: ["top", "end"] },
] as const;

export type PageId = (typeof PAGE_OPTIONS)[number]["id"];
export type SectionSlot = "after-hero" | "after-impact" | "top" | "end";
export type SectionKind = "statement" | "cards" | "quote" | "cta" | "split" | "steps" | "banner";

export type PageSectionItem = {
  title: string;
  text: string;
};

export type PageSection = {
  id: string;
  page: PageId;
  slot: SectionSlot;
  kind: SectionKind;
  workflow?: "draft" | "ready";
  enabled: boolean;
  eyebrow: string;
  title: string;
  body: string;
  buttonLabel: string;
  buttonHref: string;
  image: string;
  items: PageSectionItem[];
};

export const SECTION_TEMPLATES: {
  kind: SectionKind;
  label: string;
  hint: string;
  eyebrow: string;
  title: string;
  body: string;
  items: PageSectionItem[];
}[] = [
  {
    kind: "statement",
    label: "Statement",
    hint: "A calm headline and short paragraph",
    eyebrow: "AURA",
    title: "A safe place to talk",
    body: "Open conversation, recovery support, and mental wellness awareness.",
    items: [],
  },
  {
    kind: "cards",
    label: "Card row",
    hint: "Three equal cards with a short idea each",
    eyebrow: "What we offer",
    title: "Support that fits the community",
    body: "Each card can name one path into AURA.",
    items: [
      { title: "Listen", text: "Peer circles and guided conversation." },
      { title: "Learn", text: "Practical resources for families and youth." },
      { title: "Connect", text: "Programs, events, and community spaces." },
    ],
  },
  {
    kind: "quote",
    label: "Quote",
    hint: "A highlighted sentence with a soft glow",
    eyebrow: "From the community",
    title: "Being heard is the first step toward care.",
    body: "AURA",
    items: [],
  },
  {
    kind: "cta",
    label: "Call to action",
    hint: "A strong band with one button",
    eyebrow: "Take the next step",
    title: "You do not have to carry this alone.",
    body: "Reach the team or join a program.",
    items: [],
  },
  {
    kind: "split",
    label: "Image and text",
    hint: "Picture on one side, story on the other",
    eyebrow: "In the community",
    title: "Care that looks like the people it serves",
    body: "Add a picture and a short explanation.",
    items: [],
  },
  {
    kind: "steps",
    label: "Steps",
    hint: "A numbered path visitors can follow",
    eyebrow: "How it works",
    title: "Three simple steps",
    body: "Guide someone from first visit to support.",
    items: [
      { title: "Reach out", text: "Use the helpline, form, or Telegram." },
      { title: "Join a space", text: "Choose a program, circle, or resource." },
      { title: "Stay connected", text: "Come back for events and updates." },
    ],
  },
  {
    kind: "banner",
    label: "Banner",
    hint: "A full-width colored strip",
    eyebrow: "Notice",
    title: "A short announcement",
    body: "Use this for a timely message.",
    items: [],
  },
];

export function getPageSections(): PageSection[] {
  return (sectionsJson.sections ?? []) as PageSection[];
}

export function getVisibleSections(page: PageId, slot: SectionSlot): PageSection[] {
  return getPageSections().filter(
    (section) => section.enabled && section.page === page && section.slot === slot && section.workflow !== "draft",
  );
}
