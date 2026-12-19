import type { Metadata } from "next";
import ComingSoon from "@/components/coming-soon";
import PageSections from "@/components/page-sections";

export const metadata: Metadata = {
  title: "FAQ",
  alternates: { canonical: "/faq" },
};

export default function FaqPage() {
  return (
    <>
      <PageSections page="faq" slot="top" />
      <ComingSoon pageKey="faq" />
      <PageSections page="faq" slot="end" />
    </>
  );
}
