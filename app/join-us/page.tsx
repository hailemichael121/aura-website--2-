import type { Metadata } from "next";
import ComingSoon from "@/components/coming-soon";
import PageSections from "@/components/page-sections";

export const metadata: Metadata = {
  title: "Join Us",
  alternates: { canonical: "/join-us" },
};

export default function JoinUsPage() {
  return (
    <>
      <PageSections page="join-us" slot="top" />
      <ComingSoon pageKey="joinUs" />
      <PageSections page="join-us" slot="end" />
    </>
  );
}
