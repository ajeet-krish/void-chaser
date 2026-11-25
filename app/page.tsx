"use client";
import dynamic from "next/dynamic";

const MissionApp = dynamic(() => import("../src/components/MissionApp"), { ssr: false });

export default function Page() {
  return <MissionApp />;
}
