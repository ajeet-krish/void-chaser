"use client";
import dynamic from "next/dynamic";

const StarfarerApp = dynamic(() => import("../src/components/StarfarerApp"), { ssr: false });

export default function Page() {
  return <StarfarerApp />;
}
