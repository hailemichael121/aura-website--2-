import type { Metadata } from "next";
import ComingSoon from "@/components/coming-soon";
import PageSections from "@/components/page-sections";

export const metadata: Metadata = {
  title: "Get Help",
  alternates: { canonical: "/get-help" },
};

export default function GetHelpPage() {
  return (
    <>
      <PageSections page="get-help" slot="top" />
      <ComingSoon pageKey="getHelp" />
      <PageSections page="get-help" slot="end" />
    </>
  );
}
