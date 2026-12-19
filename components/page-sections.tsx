import Link from "next/link";
import ScrollReveal from "@/components/scroll-reveal";
import { getVisibleSections, type PageId, type PageSection, type SectionSlot } from "@/lib/page-sections";

function SectionButton({ section }: { section: PageSection }) {
  if (!section.buttonLabel || !section.buttonHref) return null;
  const external = section.buttonHref.startsWith("http");
  const className =
    "mt-5 inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md";
  if (external) {
    return (
      <a href={section.buttonHref} className={className} target="_blank" rel="noreferrer">
        {section.buttonLabel}
      </a>
    );
  }
  return (
    <Link href={section.buttonHref} className={className}>
      {section.buttonLabel}
    </Link>
  );
}

function SectionBlock({ section, index }: { section: PageSection; index: number }) {
  return (
    <ScrollReveal delay={index * 70}>
      {section.kind === "banner" ? (
        <section className="page-section-banner bg-primary px-4 py-8 text-white md:px-6">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/75">{section.eyebrow}</p>
              <h2 className="mt-1 text-2xl font-bold">{section.title}</h2>
              <p className="mt-1 text-sm text-white/85">{section.body}</p>
            </div>
            <SectionButton section={section} />
          </div>
        </section>
      ) : null}

      {section.kind === "quote" ? (
        <section className="px-4 py-14 md:px-6">
          <blockquote className="page-section-quote mx-auto max-w-3xl rounded-[28px] border border-primary/15 bg-primary/5 px-6 py-10 text-center shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{section.eyebrow}</p>
            <p className="mt-4 text-2xl font-semibold leading-snug md:text-3xl">{section.title}</p>
            <footer className="mt-4 text-sm text-muted-foreground">{section.body}</footer>
          </blockquote>
        </section>
      ) : null}

      {section.kind === "cta" ? (
        <section className="px-4 py-12 md:px-6">
          <div className="page-section-cta mx-auto max-w-6xl overflow-hidden rounded-[28px] bg-primary px-6 py-10 text-white md:px-10">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/75">{section.eyebrow}</p>
            <h2 className="mt-2 max-w-2xl text-3xl font-bold">{section.title}</h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/85">{section.body}</p>
            <SectionButton section={section} />
          </div>
        </section>
      ) : null}

      {section.kind === "split" ? (
        <section className="px-4 py-14 md:px-6">
          <div className="mx-auto grid max-w-6xl items-center gap-8 md:grid-cols-2">
            <div className="overflow-hidden rounded-[24px] bg-muted shadow-sm">
              {section.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={section.image} alt="" className="aspect-[4/3] w-full object-cover transition duration-700 hover:scale-[1.03]" />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center text-sm text-muted-foreground">Picture</div>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{section.eyebrow}</p>
              <h2 className="mt-2 text-3xl font-bold">{section.title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground md:text-base">{section.body}</p>
              <SectionButton section={section} />
            </div>
          </div>
        </section>
      ) : null}

      {section.kind === "cards" || section.kind === "steps" ? (
        <section className="px-4 py-14 md:px-6">
          <div className="mx-auto max-w-6xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{section.eyebrow}</p>
            <h2 className="mt-2 text-3xl font-bold">{section.title}</h2>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{section.body}</p>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {section.items.map((item, itemIndex) => (
                <article key={`${item.title}-${itemIndex}`} className="page-section-card rounded-2xl border border-border bg-card p-5 shadow-sm">
                  {section.kind === "steps" ? (
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
                      {itemIndex + 1}
                    </span>
                  ) : null}
                  <h3 className="mt-3 text-lg font-semibold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {section.kind === "statement" ? (
        <section className="px-4 py-14 md:px-6">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{section.eyebrow}</p>
            <h2 className="mt-3 text-3xl font-bold md:text-4xl">{section.title}</h2>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground md:text-base">{section.body}</p>
            <SectionButton section={section} />
          </div>
        </section>
      ) : null}
    </ScrollReveal>
  );
}

export default function PageSections({ page, slot }: { page: PageId; slot: SectionSlot }) {
  const sections = getVisibleSections(page, slot);
  if (sections.length === 0) return null;
  return (
    <div>
      {sections.map((section, index) => (
        <SectionBlock key={section.id} section={section} index={index} />
      ))}
    </div>
  );
}
