"use client";

export default function StatusChip({ label, value }: { label: string; value: string }) {
  return (
    <span className="chip">
      <span className="chip-label">{label}</span> {value}
    </span>
  );
}
