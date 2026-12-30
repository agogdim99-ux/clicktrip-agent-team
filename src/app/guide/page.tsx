import type { Metadata } from "next";
import { GuideApp } from "@/components/guide/GuideApp";

export const metadata: Metadata = { title: "Fukuoka Guide · 후쿠오카 여행 다이어리" };

export default function GuidePage() {
  return <GuideApp />;
}
