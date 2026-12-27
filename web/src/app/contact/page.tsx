import type { Metadata } from "next";
import { SITE_OPEN_GRAPH } from "@/lib/siteMetadata";
import ContactPage, { contactLine } from "@/components/contact/ContactPage";

export const metadata: Metadata = {
  title: "Contact / Patternflow",
  description: contactLine,
  openGraph: { ...SITE_OPEN_GRAPH, url: "/contact" },
};

export default function ContactRoute() {
  return <ContactPage />;
}
