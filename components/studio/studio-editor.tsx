"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { publishStudio, rebuildStudio, logoutStudio, type StudioResult } from "@/app/studio/actions";
import type { StudioDraft } from "@/lib/studio-content";
import { PAGE_OPTIONS, SECTION_TEMPLATES, type PageId, type PageSection, type SectionSlot } from "@/lib/page-sections";
import type { PromotionStatus, SitePromotion } from "@/lib/site-campaigns";
import { ArrowDown, ArrowUp, BarChart3, Check, ClipboardList, LogOut, Maximize2, Megaphone, Monitor, Phone, Plus, Save, Send, Smartphone, Pencil, Trash2, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Section = "queue" | "layout" | "hero" | "menu" | "footer" | "about" | "impact" | "helpline" | "programs" | "campaigns" | "board";

function newId() {
  return `item-${Date.now().toString(36)}`;
}

function studioMedia(src: string) {
  if (!src || src.startsWith("blob:")) return src;
  return `/studio/media?src=${encodeURIComponent(src)}`;
}

function withinDates(item: SitePromotion) {
  const today = new Date().toISOString().slice(0, 10);
  if (item.startsAt && today < item.startsAt) return false;
  if (item.endsAt && today > item.endsAt) return false;
  return true;
}

const STATUS_LABEL: Record<PromotionStatus, string> = {
  preparing: "Preparing",
  "coming-soon": "Coming soon",
  live: "Live",
};

function Count({ value, max }: { value: string; max: number }) {
  const near = value.length > max * 0.85;
  return (
    <span className={`text-[11px] tabular-nums ${near ? "text-destructive" : "text-muted-foreground"}`}>
      {value.length}/{max}
    </span>
  );
}

export default function StudioEditor({
  initial,
  canPublish,
  canRebuild,
  fromDraft,
}: {
  initial: StudioDraft;
  canPublish: boolean;
  canRebuild: boolean;
  fromDraft: boolean;
}) {
  const [draft, setDraft] = useState<StudioDraft>(initial);
  const [section, setSection] = useState<Section>("hero");
  const [layoutPage, setLayoutPage] = useState<PageId>("home");
  const [layoutSlot, setLayoutSlot] = useState<SectionSlot>("end");
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [heroIndex, setHeroIndex] = useState(0);
  const [fullPreview, setFullPreview] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [showOverlay, setShowOverlay] = useState(true);
  const [photoZoom, setPhotoZoom] = useState<string | null>(null);
  const [slideNotice, setSlideNotice] = useState("");
  const [focusSlideId, setFocusSlideId] = useState<string | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameHeight, setFrameHeight] = useState(640);
  const formRef = useRef<HTMLFormElement>(null);
  const pendingFiles = useRef<Record<string, File>>({});
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [publishState, publishAction, publishing] = useActionState<StudioResult | null, FormData>(
    publishStudio,
    null,
  );
  const [rebuildState, setRebuildState] = useState<StudioResult | null>(null);
  const [rebuilding, setRebuilding] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"publish" | "rebuild" | null>(null);
  const router = useRouter();

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(initial) || Object.keys(previews).length > 0,
    [draft, initial, previews],
  );
  const previewsRef = useRef(previews);
  previewsRef.current = previews;

  useEffect(() => {
    return () => {
      for (const url of Object.values(previewsRef.current)) URL.revokeObjectURL(url);
    };
  }, []);

  useEffect(() => {
    if (publishState?.ok) router.refresh();
  }, [publishState, router]);

  useEffect(() => {
    if (!focusSlideId) return;
    const node = document.getElementById(`slide-card-${focusSlideId}`);
    node?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusSlideId, draft.site.hero.slides.length]);

  const addSlide = () => {
    const id = `slide-${Date.now().toString(36)}`;
    setDraft((current) => ({
      ...current,
      site: {
        ...current.site,
        hero: {
          ...current.site.hero,
          slides: [...current.site.hero.slides, { id, type: "image", src: "", alt: "" }],
        },
      },
    }));
    setHeroIndex(draft.site.hero.slides.length);
    setFocusSlideId(id);
    setSlideNotice("A new slide was added at the bottom. Choose a picture or video for it.");
  };

  const wide = previewDevice === "desktop";
  const frameWidth = wide ? 1280 : 390;
  const previewScale = fullPreview ? 1 : wide ? 340 / 1280 : 340 / 390;

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => setFrameHeight(node.scrollHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [section, previewDevice, fullPreview, draft, heroIndex, openId]);

  const updateImpact = (index: number, patch: Partial<StudioDraft["impact"][number]>) => {
    setDraft((current) => ({
      ...current,
      impact: current.impact.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  };

  const updateCampaign = (index: number, patch: Partial<SitePromotion>) => {
    setDraft((current) => ({
      ...current,
      campaigns: current.campaigns.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  };

  const moveCampaign = (index: number, direction: -1 | 1) => {
    setDraft((current) => {
      const next = index + direction;
      if (next < 0 || next >= current.campaigns.length) return current;
      const campaigns = [...current.campaigns];
      const [item] = campaigns.splice(index, 1);
      campaigns.splice(next, 0, item);
      return { ...current, campaigns };
    });
  };

  const previewItem = draft.campaigns.find((item) => item.id === openId) ?? null;

  const submitIntent = (
    intent: "draft" | "publish",
    itemId = "",
    workflowPatch = "",
    itemPatch = "",
  ) => {
    const form = formRef.current;
    if (!form) return;
    const field = form.querySelector<HTMLInputElement>('input[name="publishItem"]');
    if (field) field.value = itemId;
    const block = form.querySelector<HTMLInputElement>('input[name="workflowPatch"]');
    if (block) block.value = workflowPatch;
    const item = form.querySelector<HTMLInputElement>('input[name="itemPatch"]');
    if (item) item.value = itemPatch;
    const data = new FormData(form);
    data.set("intent", intent);
    data.set("publishItem", itemId);
    data.set("workflowPatch", workflowPatch);
    data.set("itemPatch", itemPatch);
    for (const [name, file] of Object.entries(pendingFiles.current)) {
      data.set(name, file);
    }
    startTransition(() => {
      publishAction(data);
    });
  };

  const queue = useMemo(() => {
    const sections = [
      { id: "hero" as const, label: "Hero banner", ready: draft.workflow.hero === "ready" },
      { id: "impact" as const, label: "Impact numbers", ready: draft.workflow.impact === "ready" },
      { id: "menu" as const, label: "Menu", ready: draft.workflow.footer === "ready" },
      { id: "footer" as const, label: "Footer", ready: draft.workflow.footer === "ready" },
      { id: "helpline" as const, label: "Helpline", ready: draft.workflow.helpline === "ready" },
      { id: "about" as const, label: "About us", ready: draft.workflow.about === "ready" },
      { id: "programs" as const, label: "Program names", ready: draft.workflow.hero === "ready" },
      { id: "board" as const, label: "Board", ready: draft.workflow.board === "ready" },
      { id: "campaigns" as const, label: "Campaigns", ready: draft.workflow.campaigns === "ready" },
      { id: "layout" as const, label: "Page layout", ready: draft.workflow.sections === "ready" },
    ];
    const items = [
      ...draft.campaigns.map((item) => ({
        id: "campaigns" as const,
        label: item.title || "Untitled campaign",
        ready: item.workflow !== "draft",
      })),
      ...draft.board.map((member) => ({
        id: "board" as const,
        label: member.name || "Unnamed board member",
        ready: member.workflow !== "draft",
      })),
      ...draft.sections.map((item) => ({
        id: "layout" as const,
        label: item.title || "Untitled section",
        ready: item.workflow !== "draft",
      })),
    ];
    return {
      drafts: [...sections.filter((row) => !row.ready), ...items.filter((row) => !row.ready)],
      ready: [...sections.filter((row) => row.ready), ...items.filter((row) => row.ready)],
    };
  }, [draft]);

  const nav = [
    { id: "queue" as const, label: "Drafts and ready", hint: "What will publish", icon: ClipboardList, count: `${queue.drafts.length} draft` },
    { id: "layout" as const, label: "Page layout", hint: "Add sections to pages", icon: Plus, count: String(draft.sections.length) },
    { id: "hero" as const, label: "Hero banner", hint: "Home headline and buttons", icon: Megaphone, count: draft.workflow.hero === "ready" ? "Ready" : "Draft" },
    { id: "impact" as const, label: "Impact numbers", hint: "Home page counters", icon: BarChart3, count: draft.workflow.impact === "ready" ? "Ready" : "Draft" },
    { id: "menu" as const, label: "Menu", hint: "Top navigation names", icon: Megaphone, count: String(draft.site.nav.links.length) },
    { id: "footer" as const, label: "Footer", hint: "Links, social, newsletter", icon: Phone, count: draft.workflow.footer === "ready" ? "Ready" : "Draft" },
    { id: "helpline" as const, label: "Helpline", hint: "Phone number", icon: Phone, count: draft.workflow.helpline === "ready" ? "Ready" : "Draft" },
    { id: "about" as const, label: "About us", hint: "Mission, vision, values", icon: Users, count: draft.workflow.about === "ready" ? "Ready" : "Draft" },
    { id: "board" as const, label: "Board", hint: "About page members", icon: Users, count: String(draft.board.length) },
    { id: "programs" as const, label: "Program names", hint: "Cards on the programs page", icon: Megaphone, count: String(draft.site.programs.categories.length) },
    { id: "campaigns" as const, label: "Campaigns", hint: "Events and banners", icon: Megaphone, count: String(draft.campaigns.length) },
  ];

  return (
    <div className="studio-shell h-screen overflow-hidden bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.9),transparent_36%),linear-gradient(160deg,#eef3f1,#dfe8e4)] text-foreground">
      <form id="sign-out" action={logoutStudio} className="hidden" />
      <form
        ref={formRef}
        id="studio-form"
        action={publishAction}
        className="flex h-full min-h-0 flex-col"
      >
        <input type="hidden" name="content" value={JSON.stringify(draft)} />
        <input type="hidden" name="publishItem" defaultValue="" />
        <input type="hidden" name="workflowPatch" defaultValue="" />
        <input type="hidden" name="itemPatch" defaultValue="" />

        <header className="z-30 flex h-16 shrink-0 items-center gap-4 border-b border-white/40 bg-white/45 px-5 shadow-sm backdrop-blur-xl">
          <img src="/images/aura-logo.webp" alt="AURA" className="h-9 w-9 rounded-full object-cover ring-1 ring-border" />
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight">AURA Content Portal</p>
            <p className="text-xs text-muted-foreground">Edit the public site, review it, then publish what is ready</p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${dirty ? "bg-amber-500/15 text-amber-700" : "bg-primary/10 text-primary"}`}>
            {dirty ? "Unsaved changes" : fromDraft ? "Draft on file" : "In sync with live"}
          </span>
          <div className="ml-auto flex items-center gap-2">
              <Button type="button" size="sm" className="is-on" disabled={publishing} onClick={() => setConfirmAction("publish")}>
                <Send className="h-4 w-4" />
                Publish ready
              </Button>
              {canRebuild ? (
                <Button type="button" size="sm" variant="outline" disabled={rebuilding} onClick={() => setConfirmAction("rebuild")}>
                  {rebuilding ? "Starting rebuild…" : "Rebuild site"}
                </Button>
              ) : null}
              {section === "campaigns" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                  const id = newId();
                  setOpenId(id);
                  setDraft((current) => ({
                    ...current,
                    campaigns: [
                      {
                        id,
                        kind: "event",
                        status: "preparing",
                        workflow: "draft",
                        enabled: false,
                        title: "",
                        description: "",
                        image: "",
                        imageAlt: "",
                        href: "/programs",
                      },
                      ...current.campaigns,
                    ],
                  }));
}}
                >
                  <Plus className="h-4 w-4" />
                  New
                </Button>
              ) : null}
              <Button type="submit" form="sign-out" variant="ghost" size="icon" aria-label="Sign out">
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
        </header>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside className="hidden h-full w-64 shrink-0 overflow-hidden border-r border-white/40 bg-white/40 backdrop-blur-xl md:flex md:flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
              {[
                ["Status", ["queue"]],
                ["Home", ["hero", "impact"]],
                ["Site", ["menu", "footer", "helpline"]],
                ["Pages", ["layout", "about", "programs", "board", "campaigns"]],
              ].map(([group, ids]) => (
                <div key={String(group)}>
                  <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{group}</p>
                  <div className="space-y-0.5">
                    {nav.filter((item) => (ids as string[]).includes(item.id)).map((item) => {
                      const Icon = item.icon;
                      const active = section === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSection(item.id)}
                          className={`flex w-full items-center gap-2.5 rounded-full px-3 py-2 text-left transition-colors ${
                            active ? "studio-nav-active bg-primary text-white" : "text-muted-foreground hover:bg-white/60 hover:text-foreground"
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium">{item.label}</span>
                            <span className={`block truncate text-[11px] ${active ? "text-primary-foreground/80" : ""}`}>{item.hint}</span>
                          </span>
                          <span className={`text-[10px] tabular-nums ${active ? "text-primary-foreground/80" : ""}`}>{item.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <p className="shrink-0 border-t border-border p-4 text-[11px] leading-relaxed text-muted-foreground">
              {canPublish
                ? "Mark a section ready, then Publish ready. Drafts stay off the public site."
                : "Publishing is not connected yet. Drafts still save on this computer."}
            </p>
          </aside>

          <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto bg-muted/40 p-6">
          <div className="space-y-3 md:hidden">
            <div className="flex gap-2 overflow-x-auto">
              {nav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${section === item.id ? "studio-nav-active" : "border-border bg-background"}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3">

          {publishState ? (
            <p
              className={`rounded-xl border px-4 py-3 text-sm ${
                publishState.ok
                  ? "border-primary/30 bg-primary/5"
                  : "border-destructive/30 bg-destructive/5"
              }`}
              role="status"
            >
              {publishState.message}
            </p>
          ) : null}
          {rebuildState ? (
            <p className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm" role="status">
              {rebuildState.message}
            </p>
          ) : null}
          {!canPublish ? (
            <p className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
              You can practice edits here. Publishing to the live site is not set up on this computer yet.
            </p>
          ) : null}

          <section className={`space-y-4 rounded-2xl border border-border bg-card p-5 ${section === "queue" ? "" : "hidden"}`}>
            <div>
              <h2 className="text-lg font-semibold">Drafts and ready</h2>
              <p className="mt-1 text-sm text-muted-foreground">Drafts stay off the live site. Publish ready sends only the ready list.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                <p className="text-sm font-semibold text-amber-800">Drafts · {queue.drafts.length}</p>
                <div className="mt-3 space-y-2">
                  {queue.drafts.length === 0 ? <p className="text-sm text-muted-foreground">No drafts.</p> : null}
                  {queue.drafts.map((row) => (
                    <button key={`draft-${row.id}-${row.label}`} type="button" onClick={() => setSection(row.id)} className="flex w-full items-center justify-between rounded-full border border-amber-200 bg-white/70 px-3 py-2 text-left text-sm">
                      <span>{row.label}</span>
                      <span className="text-[11px] font-medium text-amber-700">Draft</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
                <p className="text-sm font-semibold text-primary">Marked ready · {queue.ready.length}</p>
                <div className="mt-3 space-y-2">
                  {queue.ready.length === 0 ? <p className="text-sm text-muted-foreground">Nothing is marked ready.</p> : null}
                  {queue.ready.map((row) => (
                    <button key={`ready-${row.id}-${row.label}`} type="button" onClick={() => setSection(row.id)} className="flex w-full items-center justify-between rounded-full border border-primary/15 bg-white/70 px-3 py-2 text-left text-sm">
                      <span>{row.label}</span>
                      <span className="text-[11px] font-medium text-primary">Ready</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
          <section className={`space-y-4 rounded-2xl border border-border bg-card p-5 ${section === "layout" ? "" : "hidden"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">Page layout</h2>
                <p className="text-sm text-muted-foreground">Choose a page, choose where the section sits, then add a ready-made block.</p>
              </div>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={publishing} onClick={() => submitIntent("draft", "", "sections:draft")}><Save className="h-4 w-4" />Save draft</Button>
                <Button type="button" size="sm" className="is-on" disabled={publishing} onClick={() => submitIntent("draft", "", "sections:ready")}><Check className="h-4 w-4" />Mark ready</Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {PAGE_OPTIONS.map((page) => (
                <button key={page.id} type="button" onClick={() => { setLayoutPage(page.id); setLayoutSlot(page.slots[0]); }} className={`rounded-full border px-3 py-1.5 text-sm ${layoutPage === page.id ? "studio-nav-active" : "border-border bg-background"}`}>
                  {page.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {(PAGE_OPTIONS.find((page) => page.id === layoutPage)?.slots ?? ["end"]).map((slot) => (
                <button key={slot} type="button" onClick={() => setLayoutSlot(slot)} className={`rounded-full border px-3 py-1.5 text-sm ${layoutSlot === slot ? "is-on bg-primary text-white" : "border-border"}`}>
                  {slot === "after-hero" ? "After hero" : slot === "after-impact" ? "After impact numbers" : slot === "top" ? "Top of page" : "End of page"}
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {SECTION_TEMPLATES.map((template) => (
                <button
                  key={template.kind}
                  type="button"
                  className="rounded-2xl border border-border bg-background p-4 text-left transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                  onClick={() => {
                    const id = `section-${Date.now().toString(36)}`;
                    const next: PageSection = {
                      id,
                      page: layoutPage,
                      slot: layoutSlot,
                      kind: template.kind,
                      workflow: "draft",
                      enabled: true,
                      eyebrow: template.eyebrow,
                      title: template.title,
                      body: template.body,
                      buttonLabel: template.kind === "cta" || template.kind === "banner" ? "Contact us" : "",
                      buttonHref: template.kind === "cta" || template.kind === "banner" ? "/contact" : "",
                      image: "",
                      items: template.items,
                    };
                    setOpenSectionId(id);
                    setDraft((current) => ({ ...current, sections: [...current.sections, next], workflow: { ...current.workflow, sections: "draft" } }));
                  }}
                >
                  <p className="font-semibold">{template.label}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{template.hint}</p>
                </button>
              ))}
            </div>
            <div className="space-y-3">
              {draft.sections.filter((item) => item.page === layoutPage).map((item, index, list) => (
                <article key={item.id} className="rounded-2xl border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button type="button" className="text-left" onClick={() => setOpenSectionId(openSectionId === item.id ? null : item.id)}>
                      <p className="font-semibold">{item.title}</p>
                      <p className="text-xs text-muted-foreground">{item.kind} · {item.slot} · {item.workflow === "draft" ? "Draft" : "Ready"}</p>
                    </button>
                    <div className="flex gap-1">
                      <Button type="button" size="sm" variant="outline" disabled={index === 0} onClick={() => setDraft((current) => {
                        const sections = [...current.sections];
                        const from = sections.findIndex((row) => row.id === item.id);
                        const prev = sections.findIndex((row, i) => row.page === layoutPage && i < from);
                        if (from < 0 || prev < 0) return current;
                        [sections[prev], sections[from]] = [sections[from], sections[prev]];
                        return { ...current, sections };
                      })}><ArrowUp className="h-4 w-4" /></Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => submitIntent("draft", "", "", `${item.id}:draft`)}>Save draft</Button>
                      <Button type="button" size="sm" className="is-on" onClick={() => submitIntent("draft", "", "", `${item.id}:ready`)}>Mark ready</Button>
                      <Button type="button" size="sm" className="studio-danger" onClick={() => setDraft((current) => ({ ...current, sections: current.sections.filter((row) => row.id !== item.id) }))}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>
                  {openSectionId === item.id ? (
                    <div className="mt-3 grid gap-2">
                      <Input value={item.eyebrow} onChange={(e) => setDraft((c) => ({ ...c, sections: c.sections.map((row) => row.id === item.id ? { ...row, eyebrow: e.target.value } : row) }))} />
                      <Input value={item.title} onChange={(e) => setDraft((c) => ({ ...c, sections: c.sections.map((row) => row.id === item.id ? { ...row, title: e.target.value } : row) }))} />
                      <Textarea value={item.body} onChange={(e) => setDraft((c) => ({ ...c, sections: c.sections.map((row) => row.id === item.id ? { ...row, body: e.target.value } : row) }))} />
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input value={item.buttonLabel} placeholder="Button label" onChange={(e) => setDraft((c) => ({ ...c, sections: c.sections.map((row) => row.id === item.id ? { ...row, buttonLabel: e.target.value } : row) }))} />
                        <Input value={item.buttonHref} placeholder="Button link" onChange={(e) => setDraft((c) => ({ ...c, sections: c.sections.map((row) => row.id === item.id ? { ...row, buttonHref: e.target.value } : row) }))} />
                      </div>
                      {item.kind === "split" ? (
                        <Input name={`file:section:${item.id}`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
                          const file = event.target.files?.[0];
                          const key = `section:${item.id}`;
                          if (file) pendingFiles.current[`file:${key}`] = file;
                          else delete pendingFiles.current[`file:${key}`];
                          setPreviews((current) => {
                            if (current[key]) URL.revokeObjectURL(current[key]);
                            if (!file) return current;
                            return { ...current, [key]: URL.createObjectURL(file) };
                          });
                        }} />
                      ) : null}
                      {item.items.map((card, cardIndex) => (
                        <div key={cardIndex} className="grid gap-2 sm:grid-cols-2">
                          <Input value={card.title} onChange={(e) => setDraft((c) => ({ ...c, sections: c.sections.map((row) => row.id === item.id ? { ...row, items: row.items.map((entry, i) => i === cardIndex ? { ...entry, title: e.target.value } : entry) } : row) }))} />
                          <Input value={card.text} onChange={(e) => setDraft((c) => ({ ...c, sections: c.sections.map((row) => row.id === item.id ? { ...row, items: row.items.map((entry, i) => i === cardIndex ? { ...entry, text: e.target.value } : entry) } : row) }))} />
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
              {draft.sections.every((item) => item.page !== layoutPage) ? <p className="text-sm text-muted-foreground">No added sections on this page yet.</p> : null}
            </div>
          </section>
          <section className={`space-y-3 rounded-2xl border border-border bg-card p-5 ${section === "hero" ? "" : "hidden"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Hero banner</h2>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={publishing} onClick={() => submitIntent("draft", "", "hero:draft")}><Save className="h-4 w-4" />Save draft</Button>
                <Button type="button" size="sm" disabled={publishing} className="is-on" onClick={() => submitIntent("draft", "", "hero:ready")}><Check className="h-4 w-4" />Mark ready</Button>
              </div>
            </div>
            <Label>Eyebrow</Label>
            <Input value={draft.site.hero.eyebrow} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, hero: { ...c.site.hero, eyebrow: e.target.value } } }))} />
            <Label>Headline</Label>
            <Input value={draft.site.hero.headline} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, hero: { ...c.site.hero, headline: e.target.value } } }))} />
            <Label>Supporting text</Label>
            <Textarea value={draft.site.hero.body} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, hero: { ...c.site.hero, body: e.target.value } } }))} />
            {draft.site.hero.buttons.map((button, index) => (
              <div key={index} className="grid gap-2 sm:grid-cols-2">
                <Input value={button.label} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, hero: { ...c.site.hero, buttons: c.site.hero.buttons.map((row, i) => i === index ? { ...row, label: e.target.value } : row) } } }))} />
                <Input value={button.href} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, hero: { ...c.site.hero, buttons: c.site.hero.buttons.map((row, i) => i === index ? { ...row, href: e.target.value } : row) } } }))} />
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <h3 className="text-sm font-semibold">Banner images and video</h3>
              <Button type="button" size="sm" className={showOverlay ? "is-on" : ""} variant={showOverlay ? "default" : "outline"} onClick={() => setShowOverlay((on) => !on)}>
                {showOverlay ? "With overlay" : "Without overlay"}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={addSlide}>
                <Plus className="h-4 w-4" /> Add slide
              </Button>
            </div>
            {slideNotice ? (
              <p className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-primary" role="status">{slideNotice}</p>
            ) : null}
            {draft.site.hero.slides.map((slide, index) => {
              const media = previews[`slide:${slide.id}`] || studioMedia(slide.src);
              return (
              <article id={`slide-card-${slide.id}`} key={slide.id} className={`overflow-hidden rounded-2xl border bg-background ${heroIndex === index || focusSlideId === slide.id ? "border-primary" : "border-border"}`}>
                <button type="button" className="relative block h-44 w-full bg-zinc-800" onClick={() => { setHeroIndex(index); if (media) setPhotoZoom(media); }}>
                  {slide.type === "video" && media ? (
                    <video src={media} className="h-full w-full object-cover" muted playsInline />
                  ) : media ? (
                    <img src={media} alt={slide.alt} className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-sm text-white/80">Add an image or video</span>
                  )}
                  {showOverlay ? (
                    <>
                      <span className="hero-lime-wash pointer-events-none absolute inset-0" />
                      <span className="hero-dim-scrim pointer-events-none absolute inset-0" />
                    </>
                  ) : null}
                </button>
                <div className="grid gap-2 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={slide.type} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, hero: { ...c.site.hero, slides: c.site.hero.slides.map((row, i) => i === index ? { ...row, type: e.target.value === "video" ? "video" : "image" } : row) } } }))}>
                      <option value="image">Image</option>
                      <option value="video">Video</option>
                    </select>
                    <Button type="button" variant="ghost" size="sm" className="studio-danger text-destructive" onClick={() => setDraft((c) => ({ ...c, site: { ...c.site, hero: { ...c.site.hero, slides: c.site.hero.slides.filter((_, i) => i !== index) } } }))}><Trash2 className="h-4 w-4" />Remove</Button>
                  </div>
                  <Input value={slide.alt} placeholder="Description of this slide" onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, hero: { ...c.site.hero, slides: c.site.hero.slides.map((row, i) => i === index ? { ...row, alt: e.target.value } : row) } } }))} />
                  <Input
                    name={`file:slide:${slide.id}`}
                    type="file"
                    accept={slide.type === "video" ? "video/mp4" : "image/jpeg,image/png,image/webp"}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      const key = `slide:${slide.id}`;
                      if (file) pendingFiles.current[`file:${key}`] = file;
                      else delete pendingFiles.current[`file:${key}`];
                      setHeroIndex(index);
                      setPreviews((current) => {
                        if (current[key]) URL.revokeObjectURL(current[key]);
                        if (!file) {
                          const next = { ...current };
                          delete next[key];
                          return next;
                        }
                        return { ...current, [key]: URL.createObjectURL(file) };
                      });
                    }}
                  />
                </div>
              </article>
            );})}
            <div className="flex justify-end pt-1">
              <Button type="button" size="sm" variant="outline" onClick={addSlide}>
                <Plus className="h-4 w-4" /> Add slide
              </Button>
            </div>
          </section>
          <section className={`space-y-3 rounded-2xl border border-border bg-card p-5 ${section === "footer" ? "" : "hidden"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Footer</h2>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={publishing} onClick={() => submitIntent("draft", "", "footer:draft")}><Save className="h-4 w-4" />Save draft</Button>
                <Button type="button" size="sm" disabled={publishing} className="is-on" onClick={() => submitIntent("draft", "", "footer:ready")}><Check className="h-4 w-4" />Mark ready</Button>
              </div>
            </div>
            <Label>Brand name</Label>
            <Input value={draft.site.footer.brand} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, brand: e.target.value } } }))} />
            <Label>Tagline</Label>
            <Input value={draft.site.footer.tagline} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, tagline: e.target.value } } }))} />
            <Label>Description</Label>
            <Textarea value={draft.site.footer.blurb} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, blurb: e.target.value } } }))} />
            <div className="grid gap-2 sm:grid-cols-2">
              <Input value={draft.site.footer.contactButton} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, contactButton: e.target.value } } }))} />
              <Input value={draft.site.footer.helpButton} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, helpButton: e.target.value } } }))} />
            </div>
            <h3 className="pt-2 text-sm font-semibold">Quick links</h3>
            {draft.site.footer.links.map((link, index) => (
              <div key={index} className="grid gap-2 sm:grid-cols-2">
                <Input value={link.label} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, links: c.site.footer.links.map((row, i) => i === index ? { ...row, label: e.target.value } : row) } } }))} />
                <Input value={link.href} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, links: c.site.footer.links.map((row, i) => i === index ? { ...row, href: e.target.value } : row) } } }))} />
              </div>
            ))}
            <h3 className="pt-2 text-sm font-semibold">Social and contact</h3>
            <Input value={draft.site.footer.email} placeholder="Email" onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, email: e.target.value } } }))} />
            <div className="grid gap-2 sm:grid-cols-2">
              <Input value={draft.site.footer.linkedinLabel} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, linkedinLabel: e.target.value } } }))} />
              <Input value={draft.site.footer.linkedinUrl} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, linkedinUrl: e.target.value } } }))} />
              <Input value={draft.site.footer.telegramLabel} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, telegramLabel: e.target.value } } }))} />
              <Input value={draft.site.footer.telegramUrl} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, telegramUrl: e.target.value } } }))} />
              <Input value={draft.site.footer.instagramLabel} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, instagramLabel: e.target.value } } }))} />
              <Input value={draft.site.footer.instagramUrl} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, instagramUrl: e.target.value } } }))} />
            </div>
            <h3 className="pt-2 text-sm font-semibold">Newsletter</h3>
            <Input value={draft.site.footer.newsletterTitle} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, newsletterTitle: e.target.value } } }))} />
            <Textarea value={draft.site.footer.newsletterBody} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, newsletterBody: e.target.value } } }))} />
            <Label>Copyright line</Label>
            <Input value={draft.site.footer.copyright} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, footer: { ...c.site.footer, copyright: e.target.value } } }))} />
          </section>
          <section className={`space-y-3 rounded-2xl border border-border bg-card p-5 ${section === "menu" ? "" : "hidden"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Top menu</h2>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={publishing} onClick={() => submitIntent("draft", "", "footer:draft")}><Save className="h-4 w-4" />Save draft</Button>
                <Button type="button" size="sm" disabled={publishing} className="is-on" onClick={() => submitIntent("draft", "", "footer:ready")}><Check className="h-4 w-4" />Mark ready</Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">These names appear in the bar at the top of the site. They publish with the footer copy.</p>
            {draft.site.nav.links.map((link, index) => (
              <div key={index} className="grid gap-2 sm:grid-cols-2">
                <Input value={link.label} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, nav: { ...c.site.nav, links: c.site.nav.links.map((row, i) => i === index ? { ...row, label: e.target.value } : row) } } }))} />
                <Input value={link.href} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, nav: { ...c.site.nav, links: c.site.nav.links.map((row, i) => i === index ? { ...row, href: e.target.value } : row) } } }))} />
              </div>
            ))}
          </section>
          <section className={`space-y-3 rounded-2xl border border-border bg-card p-5 ${section === "about" ? "" : "hidden"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">About us</h2>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={publishing} onClick={() => submitIntent("draft", "", "about:draft")}><Save className="h-4 w-4" />Save draft</Button>
                <Button type="button" size="sm" disabled={publishing} className="is-on" onClick={() => submitIntent("draft", "", "about:ready")}><Check className="h-4 w-4" />Mark ready</Button>
              </div>
            </div>
            <Label>Title</Label>
            <Input value={draft.site.about.title} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, title: e.target.value } } }))} />
            <Label>Intro</Label>
            <Textarea value={draft.site.about.intro} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, intro: e.target.value } } }))} />
            <Label>Mission</Label>
            <Textarea value={draft.site.about.mission} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, mission: e.target.value } } }))} />
            <Label>Vision</Label>
            <Textarea value={draft.site.about.vision} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, vision: e.target.value } } }))} />
            <Label>Governance note</Label>
            <Input value={draft.site.about.governanceNote} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, governanceNote: e.target.value } } }))} />
            <Label>Governance text</Label>
            <Textarea value={draft.site.about.governanceBody} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, governanceBody: e.target.value } } }))} />
            <h3 className="pt-2 text-sm font-semibold">Founder</h3>
            {draft.site.about.leadership.map((person, index) => (
              <div key={index} className="grid gap-2">
                <Input value={person.name} placeholder="Name" onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, leadership: c.site.about.leadership.map((row, i) => i === index ? { ...row, name: e.target.value } : row) } } }))} />
                <Input value={person.role} placeholder="Role" onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, leadership: c.site.about.leadership.map((row, i) => i === index ? { ...row, role: e.target.value } : row) } } }))} />
                <Textarea value={person.bio} placeholder="Card detail" onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, leadership: c.site.about.leadership.map((row, i) => i === index ? { ...row, bio: e.target.value } : row) } } }))} />
              </div>
            ))}
            <h3 className="pt-2 text-sm font-semibold">Co-founders</h3>
            {draft.site.about.coFounders.map((person, index) => (
              <div key={index} className="grid gap-2">
                <Input value={person.name} placeholder="Name" onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, coFounders: c.site.about.coFounders.map((row, i) => i === index ? { ...row, name: e.target.value } : row) } } }))} />
                <Input value={person.role} placeholder="Role" onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, coFounders: c.site.about.coFounders.map((row, i) => i === index ? { ...row, role: e.target.value } : row) } } }))} />
                <Textarea value={person.bio} placeholder="Card detail" onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, about: { ...c.site.about, coFounders: c.site.about.coFounders.map((row, i) => i === index ? { ...row, bio: e.target.value } : row) } } }))} />
              </div>
            ))}
          </section>
          <section className={`space-y-3 rounded-2xl border border-border bg-card p-5 ${section === "programs" ? "" : "hidden"}`}>
            <h2 className="text-lg font-semibold">Program card names</h2>
            {draft.site.programs.categories.map((category, index) => (
              <Input key={category.id} value={category.label} onChange={(e) => setDraft((c) => ({ ...c, site: { ...c.site, programs: { categories: c.site.programs.categories.map((row, i) => i === index ? { ...row, label: e.target.value } : row) } } }))} />
            ))}
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" disabled={publishing} onClick={() => submitIntent("draft", "", "hero:draft")}><Save className="h-4 w-4" />Save with hero draft</Button>
              <Button type="button" size="sm" disabled={publishing} className="is-on" onClick={() => submitIntent("draft", "", "hero:ready")}><Check className="h-4 w-4" />Mark hero ready</Button>
            </div>
            <p className="text-xs text-muted-foreground">These names are published with the hero banner, because they live in the same page-copy file.</p>
          </section>
          <section className={`rounded-2xl border border-border bg-card p-6 shadow-sm ${section === "impact" ? "" : "hidden"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold tracking-tight">Impact numbers</h2>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={publishing} onClick={() => submitIntent("draft", "", "impact:draft")}><Save className="h-4 w-4" />Save draft</Button>
                <Button type="button" size="sm" disabled={publishing} className="is-on" onClick={() => submitIntent("draft", "", "impact:ready")}><Check className="h-4 w-4" />Mark ready</Button>
              </div>
            </div>
              <p className="mt-1 text-sm text-muted-foreground">
                These three figures sit on the home page. The extra mark is usually a plus sign.
              </p>
              <div className="mt-5 space-y-5">
                {draft.impact.map((stat, index) => (
                  <div key={index} className="grid gap-3 border-t border-border pt-4 sm:grid-cols-[120px_100px_1fr]">
                    <div>
                      <Label htmlFor={`value-${index}`}>Number</Label>
                      <Input
                        id={`value-${index}`}
                        className="mt-1.5 transition-shadow focus-visible:ring-primary"
                        inputMode="numeric"
                        value={stat.value}
                        onChange={(event) =>
                          updateImpact(index, {
                            value: Number(event.target.value.replace(/[^\d]/g, "")) || 0,
                          })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor={`suffix-${index}`}>Extra mark</Label>
                      <Input
                        id={`suffix-${index}`}
                        className="mt-1.5"
                        value={stat.suffix}
                        placeholder="+"
                        onChange={(event) => updateImpact(index, { suffix: event.target.value })}
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between">
                        <Label htmlFor={`label-${index}`}>What it means</Label>
                        <Count value={stat.label} max={140} />
                      </div>
                      <Input
                        id={`label-${index}`}
                        className="mt-1.5"
                        value={stat.label}
                        onChange={(event) => updateImpact(index, { label: event.target.value })}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

          <section className={`rounded-2xl border border-border bg-card p-6 shadow-sm ${section === "helpline" ? "" : "hidden"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold tracking-tight">Helpline</h2>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={publishing} onClick={() => submitIntent("draft", "", "helpline:draft")}><Save className="h-4 w-4" />Save draft</Button>
                <Button type="button" size="sm" disabled={publishing} className="is-on" onClick={() => submitIntent("draft", "", "helpline:ready")}><Check className="h-4 w-4" />Mark ready</Button>
              </div>
            </div>
              <p className="mt-1 text-sm text-muted-foreground">
                This line appears in the footer, on the contact page, and when a page cannot be found.
              </p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="helpline-label">Label</Label>
                  <Input
                    id="helpline-label"
                    className="mt-1.5"
                    value={draft.helpline.label}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        helpline: { ...current.helpline, label: event.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="helpline-number">Number people should call</Label>
                  <Input
                    id="helpline-number"
                    className="mt-1.5"
                    value={draft.helpline.number}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        helpline: { ...current.helpline, number: event.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            </section>

          <section className={`space-y-2 ${section === "board" ? "" : "hidden"}`}>
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setDraft((current) => ({
                    ...current,
                    board: [
                      ...current.board,
                      { name: "", role: "", photo: "/images/team/member-3.webp", bio: "", status: "active" },
                    ],
                  }))
                }
              >
                <Plus className="h-4 w-4" />
                Add member
              </Button>
            </div>
            {draft.board.map((member, index) => (
              <article key={`${member.name}-${index}`} className="rounded-2xl border border-border bg-card p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{member.name || "New member"}</p>
                  <div className="flex items-center gap-2">
                    <select
                      className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                      value={member.status}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          board: current.board.map((row, i) =>
                            i === index
                              ? { ...row, status: event.target.value === "inactive" ? "inactive" : "active" }
                              : row,
                          ),
                        }))
                      }
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Hidden</option>
                    </select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="studio-danger text-destructive"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          board: current.board.filter((_, i) => i !== index),
                        }))
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                      Remove
                    </Button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    value={member.name}
                    placeholder="Name"
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        board: current.board.map((row, i) => (i === index ? { ...row, name: event.target.value } : row)),
                      }))
                    }
                  />
                  <Input
                    value={member.role}
                    placeholder="Role"
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        board: current.board.map((row, i) => (i === index ? { ...row, role: event.target.value } : row)),
                      }))
                    }
                  />
                </div>
                <Textarea
                  className="mt-3"
                  value={member.bio}
                  placeholder="Short biography"
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      board: current.board.map((row, i) => (i === index ? { ...row, bio: event.target.value } : row)),
                    }))
                  }
                />
              </article>
            ))}
          </section>

          <section className={`space-y-2 ${section === "campaigns" ? "" : "hidden"}`}>

              {draft.campaigns.map((item, index) => {
                const open = openId === item.id;
                const picture = previews[item.id] || studioMedia(item.image);
                return (
                  <article
                    key={item.id}
                    className={`rounded-2xl border bg-card shadow-sm transition-colors ${
                      open ? "border-primary/40" : "border-border"
                    }`}
                  >
                    <div className="flex items-center gap-3 px-3 py-2">
                      <button type="button" className="h-12 w-16 shrink-0 overflow-hidden rounded-md bg-muted" onClick={() => picture && setPhotoZoom(picture)}>
                        {picture ? (
                          // blob and public paths both need a plain img
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={picture} alt="" className="h-full w-full object-cover" />
                        ) : null}
                      </button>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {item.title || "Untitled"}
                        </span>
                        <span className="mt-0.5 flex flex-wrap gap-1.5">
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                            {item.kind}
                          </span>
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] text-primary">
                            {STATUS_LABEL[item.status ?? "live"]}
                          </span>
                          {!item.enabled ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                              Hidden
                            </span>
                          ) : null}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        <Button type="button" variant="ghost" size="sm" className={open ? "studio-danger" : ""} onClick={() => setOpenId(open ? null : item.id)}>
                          {open ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                          {open ? "Close" : "Edit"}
                        </Button>
                        {item.status === "live" ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="studio-danger text-destructive"
                            onClick={() => {
                              if (!window.confirm("Remove this live item?")) return;
                              setDraft((current) => ({
                                ...current,
                                campaigns: current.campaigns.filter((row) => row.id !== item.id),
                              }));
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                            Remove
                          </Button>
                        ) : (
                          <>
                            <Button type="button" size="sm" variant="outline" disabled={publishing} onClick={() => submitIntent("draft", "", "", `${item.id}:draft`)}>
                              <Save className="h-4 w-4" />
                              Save draft
                            </Button>
                            <Button type="button" size="sm" className="is-on" disabled={publishing} onClick={() => submitIntent("draft", "", "", `${item.id}:ready`)}>
                              <Check className="h-4 w-4" />
                              Mark ready
                            </Button>
                          </>
                        )}
                      </span>
                    </div>

                    {open ? (
                      <div className="grid gap-4 border-t border-border px-4 py-5">
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" variant="outline" size="sm" onClick={() => moveCampaign(index, -1)} disabled={index === 0}>
                            <ArrowUp className="h-4 w-4" />
                            Move up
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => moveCampaign(index, 1)}
                            disabled={index === draft.campaigns.length - 1}
                          >
                            <ArrowDown className="h-4 w-4" />
                            Move down
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="studio-danger text-destructive"
                            onClick={() => {
                              if (!window.confirm("Remove this item from the list?")) return;
                              setDraft((current) => ({
                                ...current,
                                campaigns: current.campaigns.filter((row) => row.id !== item.id),
                              }));
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                            Remove
                          </Button>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <Label htmlFor={`status-${item.id}`}>Status</Label>
                            <select
                              id={`status-${item.id}`}
                              className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                              value={item.status ?? "live"}
                              onChange={(event) => {
                                const status = event.target.value as PromotionStatus;
                                updateCampaign(index, {
                                  status,
                                  enabled: status !== "preparing",
                                });
                              }}
                            >
                              <option value="preparing">Preparing — not on the site</option>
                              <option value="coming-soon">Coming soon — shown with that label</option>
                              <option value="live">Live — shown as usual</option>
                            </select>
                          </div>
                          <div>
                            <Label htmlFor={`kind-${item.id}`}>Type</Label>
                            <select
                              id={`kind-${item.id}`}
                              className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                              value={item.kind}
                              onChange={(event) =>
                                updateCampaign(index, {
                                  kind: event.target.value === "event" ? "event" : "campaign",
                                })
                              }
                            >
                              <option value="campaign">Campaign</option>
                              <option value="event">Event</option>
                            </select>
                          </div>
                          <div className="flex flex-col justify-end gap-2 pb-1">
                            <p className="text-sm font-medium">Availability</p>
                            <label className="flex cursor-pointer items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                className="size-4 accent-primary"
                                checked={item.enabled}
                                onChange={(event) => updateCampaign(index, { enabled: event.target.checked })}
                              />
                              {item.enabled ? "Visible on the site" : "Hidden from visitors"}
                            </label>
                            <label className="flex cursor-pointer items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                className="size-4 accent-primary"
                                checked={Boolean(item.popup)}
                                onChange={(event) => updateCampaign(index, { popup: event.target.checked })}
                              />
                              Welcome popup
                            </label>
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between">
                            <Label htmlFor={`title-${item.id}`}>Title</Label>
                            <Count value={item.title} max={140} />
                          </div>
                          <Input
                            id={`title-${item.id}`}
                            className="mt-1.5"
                            value={item.title}
                            placeholder="Name of the campaign or event"
                            onChange={(event) => updateCampaign(index, { title: event.target.value })}
                          />
                        </div>
                        <div>
                          <div className="flex justify-between">
                            <Label htmlFor={`desc-${item.id}`}>Description</Label>
                            <Count value={item.description} max={800} />
                          </div>
                          <Textarea
                            id={`desc-${item.id}`}
                            className="mt-1.5"
                            value={item.description}
                            placeholder="A short sentence visitors will read under the title"
                            onChange={(event) => updateCampaign(index, { description: event.target.value })}
                          />
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <Label htmlFor={`start-${item.id}`}>Start date</Label>
                            <Input
                              id={`start-${item.id}`}
                              type="date"
                              className="mt-1.5"
                              value={item.startsAt ?? ""}
                              onChange={(event) =>
                                updateCampaign(index, { startsAt: event.target.value || undefined })
                              }
                            />
                          </div>
                          <div>
                            <Label htmlFor={`end-${item.id}`}>End date</Label>
                            <Input
                              id={`end-${item.id}`}
                              type="date"
                              className="mt-1.5"
                              value={item.endsAt ?? ""}
                              onChange={(event) =>
                                updateCampaign(index, { endsAt: event.target.value || undefined })
                              }
                            />
                          </div>
                        </div>
                        <div>
                          <Label htmlFor={`link-${item.id}`}>Link</Label>
                          <Input
                            id={`link-${item.id}`}
                            className="mt-1.5"
                            value={item.href ?? ""}
                            placeholder="/campaign"
                            onChange={(event) =>
                              updateCampaign(index, { href: event.target.value || undefined })
                            }
                          />
                        </div>
                        <div>
                          <Label htmlFor={`alt-${item.id}`}>Picture description</Label>
                          <Input
                            id={`alt-${item.id}`}
                            className="mt-1.5"
                            value={item.imageAlt}
                            placeholder="What is in the picture, for people who cannot see it"
                            onChange={(event) => updateCampaign(index, { imageAlt: event.target.value })}
                          />
                        </div>
                      </div>
                    ) : null}
                    <div className={open ? "border-t border-border px-4 py-4" : "hidden"}>
                      {(previews[item.id] || item.image) ? (
                        <button type="button" className="mb-3 block w-full" onClick={() => setPhotoZoom(previews[item.id] || studioMedia(item.image))}>
                          <img src={previews[item.id] || studioMedia(item.image)} alt={item.imageAlt} className="h-40 w-full rounded-xl object-cover" />
                        </button>
                      ) : null}
                      <Label htmlFor={`file-${item.id}`}>Replace picture</Label>
                      <p className="mt-1 text-xs text-muted-foreground">JPEG, PNG, or WebP. 4 MB maximum.</p>
                      <Input
                        id={`file-${item.id}`}
                        name={`file:${item.id}`}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="mt-1.5"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) pendingFiles.current[`file:${item.id}`] = file;
                          else delete pendingFiles.current[`file:${item.id}`];
                          setPreviews((current) => {
                            const previous = current[item.id];
                            if (previous) URL.revokeObjectURL(previous);
                            if (!file) {
                              const next = { ...current };
                              delete next[item.id];
                              return next;
                            }
                            return { ...current, [item.id]: URL.createObjectURL(file) };
                          });
                        }}
                      />
                    </div>
                  </article>
                );
              })}
            </section>
        </div>
        </div>

        <aside className={fullPreview ? "fixed inset-0 z-50 flex flex-col overflow-hidden bg-[radial-gradient(circle_at_20%_0%,rgba(255,255,255,0.72),transparent_32%),linear-gradient(165deg,rgba(226,232,240,0.92),rgba(203,213,225,0.88))] p-4 backdrop-blur-sm md:p-8" : "hidden h-full w-[420px] shrink-0 flex-col overflow-hidden border-l border-white/40 bg-white/35 p-5 backdrop-blur-xl lg:flex"}>
          <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Live review</p>
              <p className="text-sm font-medium">{wide ? "Desktop" : "Mobile"}{fullPreview ? " · full size" : " · scaled"}</p>
            </div>
            <div className="flex gap-1">
              <Button type="button" size="sm" className={wide ? "is-on" : ""} variant={wide ? "default" : "outline"} onClick={() => setPreviewDevice("desktop")}><Monitor className="h-4 w-4" />Desktop</Button>
              <Button type="button" size="sm" className={wide ? "" : "is-on"} variant={wide ? "outline" : "default"} onClick={() => setPreviewDevice("mobile")}><Smartphone className="h-4 w-4" />Mobile</Button>
              <Button type="button" size="sm" variant="outline" className={fullPreview ? "studio-danger" : ""} onClick={() => setFullPreview((open) => !open)}>
                {fullPreview ? <X className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                {fullPreview ? "Close" : "Full size"}
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
          <div className={fullPreview ? "mx-auto overflow-hidden" : "overflow-hidden"} style={fullPreview ? { width: frameWidth } : { height: frameHeight * previewScale }}>
          <div
            ref={frameRef}
            key={`${section}-${previewDevice}`}
            className="overflow-hidden border border-white/50 bg-background/90 shadow-2xl"
            style={{ width: frameWidth, transform: `scale(${previewScale})`, transformOrigin: "top left", borderRadius: wide ? 28 : 32 }}
          >
            {section === "layout" ? (
              <div className="space-y-4 bg-background p-6">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{PAGE_OPTIONS.find((page) => page.id === layoutPage)?.label}</p>
                {draft.sections.filter((item) => item.page === layoutPage && item.enabled).map((item) => (
                  <article key={item.id} className="page-section-card rounded-2xl border border-border p-5">
                    <p className="text-xs uppercase tracking-wide text-primary">{item.eyebrow}</p>
                    <h3 className="mt-1 text-2xl font-bold">{item.title}</h3>
                    <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
                    {item.kind === "split" && (previews[`section:${item.id}`] || item.image) ? (
                      <img src={previews[`section:${item.id}`] || studioMedia(item.image)} alt="" className="mt-3 h-40 w-full rounded-xl object-cover" />
                    ) : null}
                  </article>
                ))}
                {draft.sections.every((item) => item.page !== layoutPage) ? <p className="text-sm text-muted-foreground">Add a section to preview it here.</p> : null}
              </div>
            ) : null}
            {section === "queue" ? (
              <div className="space-y-4 p-5">
                <p className="text-sm font-semibold">Drafts stay hidden. Ready items publish together.</p>
                <p className="text-sm text-muted-foreground">{queue.drafts.length} draft · {queue.ready.length} ready</p>
              </div>
            ) : null}
            {section === "hero" ? (
              <div className={`relative overflow-hidden bg-primary text-white ${wide ? "h-[640px]" : "h-[720px]"}`}>
                {(() => {
                  const slide = draft.site.hero.slides[heroIndex] ?? draft.site.hero.slides[0];
                  const media = slide ? previews[`slide:${slide.id}`] || studioMedia(slide.src) : "";
                  return (
                    <div className="hero-slide-layer hero-slide-layer--active pointer-events-none absolute inset-0">
                      {slide?.type === "video" && media ? (
                        <video src={media} className="h-full w-full object-cover" muted autoPlay loop playsInline />
                      ) : media ? (
                        <img src={media} alt="" className="h-full w-full object-cover" />
                      ) : null}
                    </div>
                  );
                })()}
                {showOverlay ? (
                  <>
                    <div className="hero-lime-wash pointer-events-none absolute inset-0" />
                    <div className="hero-dim-scrim pointer-events-none absolute inset-0" />
                  </>
                ) : null}
                <div className="relative z-10 flex h-full flex-col items-center justify-center px-5 text-center">
                  <img src="/images/aura-logo.webp" alt="" className="h-14 w-14 rounded-full object-cover ring-2 ring-white/90" />
                  <p className="mt-2 text-3xl font-bold tracking-tight">AURA</p>
                  <p className="about-word-in mt-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/90">{draft.site.hero.eyebrow}</p>
                  <p className="hero-headline about-word-in mt-2 text-2xl font-extrabold leading-tight" style={{ animationDelay: "120ms" }}>{draft.site.hero.headline}</p>
                  <p className="about-word-in mt-3 text-xs leading-relaxed text-white/90" style={{ animationDelay: "220ms" }}>{draft.site.hero.body}</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-primary">{draft.site.hero.buttons[0]?.label}</span>
                    <span className="rounded-full border border-white px-3 py-1 text-[11px]">{draft.site.hero.buttons[1]?.label}</span>
                    <span className="rounded-full border border-white px-3 py-1 text-[11px]">{draft.site.hero.buttons[2]?.label}</span>
                  </div>
                </div>
              </div>
            ) : null}
            {section === "menu" ? (
              <div className="bg-background">
                <div className="border-b border-border/80 bg-background">
                  <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 md:px-6">
                    <div className="flex shrink-0 items-center gap-3">
                      <img src="/images/aura-logo.webp" alt="" className="h-9 w-9 object-cover" />
                      <div className="min-w-0">
                        <p className="text-base font-bold leading-none">AURA</p>
                        <p className={`mt-0.5 text-[11px] font-medium text-brand-azure ${wide ? "block" : "hidden"}`}>{draft.site.footer.tagline}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-0.5">
                      {draft.site.nav.links.map((link, index) => (
                        <span key={link.href + link.label} className={`inline-flex h-9 items-center whitespace-nowrap rounded-full px-3.5 text-sm ${index === 0 ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground"}`}>
                          {link.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
            {section === "footer" ? (
              <footer className="bg-primary text-white">
                <div className={`mx-auto grid gap-8 px-6 py-10 ${wide ? "max-w-7xl grid-cols-12" : "grid-cols-1"}`}>
                  <div className={wide ? "col-span-4" : ""}>
                    <div className="flex items-center gap-3">
                      <img src="/images/aura-logo.webp" alt="" className="h-12 w-12 rounded-full object-cover ring-2 ring-white/30" />
                      <div>
                        <p className="text-xl font-bold">{draft.site.footer.brand}</p>
                        <p className="text-xs text-white/80">{draft.site.footer.tagline}</p>
                      </div>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-white/80">{draft.site.footer.blurb}</p>
                    <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium">
                      <span className="rounded-full bg-white px-3 py-1.5 text-primary">{draft.site.footer.contactButton}</span>
                      <span className="rounded-full border border-white/30 px-3 py-1.5">{draft.site.footer.helpButton}</span>
                    </div>
                  </div>
                  <div className={wide ? "col-span-2" : ""}>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/70">{draft.site.footer.quickTitle}</p>
                    <ul className="mt-3 space-y-2 text-sm text-white/85">
                      {draft.site.footer.links.map((link) => (
                        <li key={link.href + link.label}>{link.label}</li>
                      ))}
                    </ul>
                  </div>
                  <div className={wide ? "col-span-3" : ""}>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/70">{draft.site.footer.contactTitle}</p>
                    <ul className="mt-3 space-y-2 text-sm text-white/85">
                      <li>{draft.site.footer.email}</li>
                      <li>{draft.site.footer.linkedinLabel}</li>
                      <li>{draft.site.footer.telegramLabel}</li>
                      <li>{draft.site.footer.instagramLabel}</li>
                      <li>{draft.helpline.label}: {draft.helpline.number}</li>
                    </ul>
                  </div>
                  <div className={wide ? "col-span-3" : ""}>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/70">{draft.site.footer.newsletterTitle}</p>
                    <p className="mt-3 text-xs text-white/80">{draft.site.footer.newsletterBody}</p>
                  </div>
                </div>
                <div className="border-t border-white/15 px-6 py-4 text-xs text-white/70">
                  © {new Date().getFullYear()} {draft.site.footer.copyright}
                </div>
              </footer>
            ) : null}
            {section === "about" ? (
              <div className="bg-background text-foreground">
                <section className="relative overflow-hidden border-b border-border px-6 py-12">
                  <div className="about-glow-orb pointer-events-none absolute -left-10 top-6 h-40 w-40 rounded-full bg-primary/15 blur-3xl" />
                  <div className="mx-auto max-w-3xl">
                    <div className="about-intro-line h-0.5 w-16 rounded-full bg-primary/80" />
                    <p className="about-word-in mt-5 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground" style={{ animationDelay: "80ms" }}>{draft.site.about.kicker}</p>
                    <h1 className={`about-word-in mt-3 font-bold leading-tight ${wide ? "text-4xl" : "text-2xl"}`} style={{ animationDelay: "180ms" }}>{draft.site.about.title}</h1>
                    <p className="about-word-in mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base" style={{ animationDelay: "320ms" }}>{draft.site.about.intro}</p>
                  </div>
                </section>
                <section className="border-b border-border px-6 py-10">
                  <div className="mx-auto max-w-3xl space-y-8">
                    <div>
                      <h2 className="text-sm font-medium uppercase tracking-[0.12em] text-muted-foreground">Our mission</h2>
                      <p className={`mt-3 font-semibold leading-relaxed ${wide ? "text-xl" : "text-base"}`}>{draft.site.about.mission}</p>
                    </div>
                    <div>
                      <h2 className="text-sm font-medium uppercase tracking-[0.12em] text-muted-foreground">Our vision</h2>
                      <p className={`mt-3 font-semibold leading-relaxed ${wide ? "text-xl" : "text-base"}`}>{draft.site.about.vision}</p>
                    </div>
                  </div>
                </section>
                <section className="border-b border-border px-6 py-10">
                  <h2 className="text-xl font-bold">{draft.site.about.valuesTitle}</h2>
                  <div className={`mt-6 grid gap-3 ${wide ? "grid-cols-3" : ""}`}>
                    {draft.site.about.values.map((value) => (
                      <div key={value.title} className="rounded-xl border border-border p-4">
                        <p className="font-semibold">{value.title}</p>
                        <p className="mt-2 text-sm text-muted-foreground">{value.text}</p>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="border-b border-border bg-muted/25 px-6 py-10">
                  <div className="rounded-xl border border-border bg-card p-6">
                    <h2 className="text-xl font-bold">{draft.site.about.governanceTitle}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{draft.site.about.governanceNote}</p>
                    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{draft.site.about.governanceBody}</p>
                  </div>
                </section>
                <section className="border-b border-border px-6 py-10">
                  <h2 className="text-xl font-bold">{draft.site.about.leadershipTitle}</h2>
                  <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{draft.site.about.leadershipIntro}</p>
                  <div className="mt-8 space-y-8">
                    <article className={`grid gap-6 ${wide ? "grid-cols-[220px_1fr]" : ""}`}>
                      <img src={draft.site.about.leadership[0]?.photo} alt="" className="aspect-[4/5] w-full max-w-[220px] rounded-lg object-cover" />
                      <div>
                        <p className="text-xs uppercase tracking-wide text-primary">{draft.site.about.leadership[0]?.role}</p>
                        <p className="mt-1 text-2xl font-bold">{draft.site.about.leadership[0]?.name}</p>
                        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{draft.site.about.leadership[0]?.bio}</p>
                      </div>
                    </article>
                    <div className={`grid gap-6 ${wide ? "grid-cols-2" : ""}`}>
                      {draft.site.about.coFounders.map((person) => (
                        <article key={person.name} className="grid gap-4 sm:grid-cols-[120px_1fr]">
                          <img src={person.photo} alt="" className="aspect-square w-[120px] rounded-lg object-cover" />
                          <div>
                            <p className="text-xs uppercase tracking-wide text-primary">{person.role}</p>
                            <p className="font-bold">{person.name}</p>
                            <p className="mt-2 text-sm text-muted-foreground">{person.bio}</p>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                </section>
                <section className="border-b border-border px-6 py-10">
                  <h2 className="text-xl font-bold">{draft.site.about.boardTitle}</h2>
                  <div className="mt-6 space-y-6">
                    {draft.board.filter((member) => member.status === "active").map((person) => (
                      <article key={person.name} className="grid gap-4 border-b border-border pb-6 sm:grid-cols-[120px_1fr]">
                        <img src={person.photo} alt="" className="h-28 w-[120px] rounded-lg object-cover" />
                        <div>
                          <p className="text-xs uppercase tracking-wide text-primary">{person.role}</p>
                          <p className="font-bold">{person.name}</p>
                          <p className="mt-2 text-sm text-muted-foreground">{person.bio}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
                <section className="px-6 py-10">
                  <div className="flex flex-col gap-4 rounded-2xl border border-border p-6 md:flex-row md:items-center md:justify-between">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-primary">{draft.site.about.connectTitle}</p>
                      <p className="mt-2">{draft.site.about.connectBody}</p>
                    </div>
                    <div className="flex gap-2 text-sm">
                      <span className="rounded-full bg-primary px-4 py-2 text-white">{draft.site.about.connectPrimary}</span>
                      <span className="rounded-full border border-border px-4 py-2">{draft.site.about.connectSecondary}</span>
                    </div>
                  </div>
                </section>
              </div>
            ) : null}
            {section === "programs" ? (
              <div className="bg-background px-6 py-10">
                <div className={`grid gap-4 ${wide ? "grid-cols-3" : ""}`}>
                  {draft.site.programs.categories.map((category) => (
                    <div key={category.id} className="rounded-2xl border border-border p-5">
                      <p className="text-lg font-semibold">{category.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {section === "impact" ? (
              <div className={`grid ${wide ? "grid-cols-4" : "grid-cols-1 divide-y divide-border"}`}>
                {draft.impact.map((stat) => (
                  <div key={stat.label} className="px-4 py-5 text-center">
                    <p className="counter-brake text-3xl font-semibold tracking-tight text-primary">
                      {stat.value.toLocaleString("en-US")}
                      <span className="text-[0.62em]">{stat.suffix}</span>
                    </p>
                    <p className="mt-2 text-[13px] text-muted-foreground">{stat.label || "Label"}</p>
                  </div>
                ))}
              </div>
            ) : null}
            {section === "helpline" ? (
              <div className="space-y-4 p-4">
                <div className="rounded-xl bg-primary px-4 py-3 text-sm font-medium text-white">
                  {draft.helpline.label || "Helpline"}: {draft.helpline.number || "—"}
                </div>
                <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-xs">
                  <p className="font-medium text-foreground">
                    {draft.helpline.label || "Helpline"}: {draft.helpline.number || "—"}
                  </p>
                  <p className="mt-1 text-muted-foreground">Shown on the contact page and error pages.</p>
                </div>
              </div>
            ) : null}
            {section === "board" ? (
              <div className="divide-y divide-border">
                {draft.board.filter((member) => member.status === "active").map((member) => (
                  <div key={member.name} className="flex gap-3 p-3">
                    <img src={member.photo} alt="" className="h-14 w-12 rounded-md object-cover" />
                    <div>
                      <p className="text-sm font-semibold">{member.name || "Name"}</p>
                      <p className="text-xs text-primary">{member.role || "Role"}</p>
                      <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{member.bio || "Biography"}</p>
                    </div>
                  </div>
                ))}
                {draft.board.every((member) => member.status === "inactive") ? (
                  <p className="p-4 text-sm text-muted-foreground">No active board members will show on the About page.</p>
                ) : null}
              </div>
            ) : null}
            {section === "campaigns" && !previewItem ? (
              <div className={`grid gap-3 p-4 ${wide ? "grid-cols-3" : ""}`}>
                <p className="px-1 text-xs text-muted-foreground">All cards. Press Edit to review one in detail.</p>
                {draft.campaigns.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setOpenId(item.id)}
                    className="flex w-full items-center gap-2 rounded-xl border border-border p-2 text-left hover:border-primary/40"
                  >
                    <span className="h-10 w-14 overflow-hidden rounded bg-muted">
                      {item.image ? <img src={previews[item.id] || studioMedia(item.image)} alt="" className="h-full w-full object-cover" /> : null}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{item.title || "Untitled"}</span>
                      <span className="text-[11px] text-muted-foreground">{STATUS_LABEL[item.status ?? "live"]}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
            {section === "campaigns" && previewItem ? (
              <div>
                <div className="flex min-h-[180px] items-center justify-center bg-muted/30 p-3">
                  {previews[previewItem.id] || previewItem.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previews[previewItem.id] || studioMedia(previewItem.image)}
                      alt={previewItem.imageAlt || previewItem.title}
                      className="max-h-56 w-full object-contain transition-opacity"
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">Add a picture to see it here.</p>
                  )}
                </div>
                <div className="border-t border-border px-4 py-4">
                  <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-primary">
                    {previewItem.kind === "campaign" ? "Campaign" : "Event"}
                  </p>
                  <h3 className="mt-1.5 text-lg font-bold leading-snug">
                    {previewItem.title || "Untitled"}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {previewItem.description || "The description will appear here."}
                  </p>
                  <p className="mt-3 text-sm font-medium text-primary">
                    {previewItem.kind === "campaign" ? "View campaign" : "View event"}
                  </p>
                  <p className="mt-3 text-xs text-muted-foreground">
                    {previewItem.status === "preparing"
                      ? "Preparing. Visitors will not see this until you change the status and publish."
                      : !previewItem.enabled
                        ? "Hidden. Visitors will not see this card."
                        : withinDates(previewItem)
                          ? previewItem.status === "coming-soon"
                            ? "Coming soon. Visitors can see it with that label."
                            : "Live on the site today."
                          : "Outside its dates, so visitors will not see it today."}
                    {previewItem.popup ? " Also used as the welcome popup." : ""}
                  </p>
                </div>
              </div>
            ) : null}
          </div>
          </div>
          </div>
        </aside>
        </div>
        </form>
      {confirmAction ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" onClick={() => setConfirmAction(null)}>
          <div className="w-full max-w-md rounded-3xl border border-white/50 bg-white/90 p-5 shadow-2xl backdrop-blur-xl" onClick={(event) => event.stopPropagation()}>
            <h2 className="text-lg font-semibold">{confirmAction === "publish" ? "Publish ready changes?" : "Rebuild the live site?"}</h2>
            {confirmAction === "publish" ? (
              queue.ready.length === 0 ? (
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Nothing is marked ready. Publishing now will not change the live site.</p>
              ) : (
                <div className="mt-3">
                  <p className="text-sm leading-relaxed text-muted-foreground">These ready items will go to the live site. Drafts stay hidden. The public page can take a few minutes to update.</p>
                  <ul className="mt-3 max-h-48 space-y-1 overflow-auto text-sm">
                    {queue.ready.map((row) => (
                      <li key={`${row.id}-${row.label}`}>{row.label}</li>
                    ))}
                  </ul>
                </div>
              )
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Rebuild does not publish drafts or new edits. It only asks the live site to rebuild from content that is already published. Use it if a publish finished but the public page still looks old.
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setConfirmAction(null)}>Cancel</Button>
              {confirmAction === "publish" ? (
                <Button
                  type="button"
                  size="sm"
                  className="is-on"
                  disabled={publishing || queue.ready.length === 0}
                  onClick={() => {
                    setConfirmAction(null);
                    submitIntent("publish");
                  }}
                >
                  Publish ready
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  className="is-on"
                  disabled={rebuilding}
                  onClick={async () => {
                    setConfirmAction(null);
                    setRebuilding(true);
                    try {
                      setRebuildState(await rebuildStudio());
                    } finally {
                      setRebuilding(false);
                    }
                  }}
                >
                  Rebuild site
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : null}
      {photoZoom ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-6" onClick={() => setPhotoZoom(null)}>
          <button type="button" className="studio-danger absolute right-4 top-4" onClick={() => setPhotoZoom(null)}>
            <X className="h-4 w-4" />
            Close
          </button>
          <img src={photoZoom} alt="" className="max-h-[90vh] max-w-full object-contain" onClick={(event) => event.stopPropagation()} />
        </div>
      ) : null}
    </div>
  );
}
