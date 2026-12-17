import type { Metadata } from "next";
import BuildGuide from "@/components/guide/build/BuildGuide";
import { guideMetadata } from "@/components/guide/meta";
import { BomProvider } from "@/components/guide/build/BomContext";
import { readBom } from "@/components/guide/build/bom.server";

// Build: soldering a Patternflow from bare parts, on the 3D stage. Its parts
// list is the BOM file, read here when the page is built (build/bom.server.ts).

export const metadata: Metadata = guideMetadata("build", "ko");

export const dynamic = "force-static";

export default function GuideBuildPageKo() {
  return (
    <BomProvider rows={readBom()}>
      <BuildGuide lang="ko" />
    </BomProvider>
  );
}
