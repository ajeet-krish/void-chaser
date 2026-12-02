"use client";
import dynamic from "next/dynamic";

const VoidChaserApp = dynamic(() => import("../src/components/VoidChaserApp"), { ssr: false });

export default function Page() {
  return <VoidChaserApp />;
}
