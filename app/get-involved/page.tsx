import type { Metadata } from "next";
import ComingSoon from "@/components/coming-soon";
import PageSections from "@/components/page-sections";

export const metadata: Metadata = {
  title: "Get Involved",
  alternates: { canonical: "/get-involved" },
};

export default function GetInvolvedPage() {
  return (
    <>
      <PageSections page="get-involved" slot="top" />
      <ComingSoon pageKey="getInvolved" />
      <PageSections page="get-involved" slot="end" />
    </>
  );
}
