import type { Metadata } from "next";
import ComingSoon from "@/components/coming-soon";
import PageSections from "@/components/page-sections";

export const metadata: Metadata = {
  title: "Community",
  alternates: { canonical: "/community" },
};

export default function CommunityPage() {
  return (
    <>
      <PageSections page="community" slot="top" />
      <ComingSoon pageKey="community" />
      <PageSections page="community" slot="end" />
    </>
  );
}
