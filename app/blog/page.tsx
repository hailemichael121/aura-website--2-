import type { Metadata } from "next";
import ComingSoon from "@/components/coming-soon";
import PageSections from "@/components/page-sections";

export const metadata: Metadata = {
  title: "Blog",
  alternates: { canonical: "/blog" },
};

export default function BlogPage() {
  return (
    <>
      <PageSections page="blog" slot="top" />
      <ComingSoon pageKey="blog" />
      <PageSections page="blog" slot="end" />
    </>
  );
}
