"use client";

import { useEffect, useState } from "react";
import type { Exhibit } from "@inquest/contracts";

export function EvidencePopover({
  exhibit,
  children,
}: {
  exhibit: Exhibit;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <span className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Exhibit ${exhibit.id}: ${exhibit.label}`}
        className="cursor-help font-mono text-[11px] text-seal underline decoration-dotted decoration-[rgba(199,160,58,0.5)]"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((v) => !v)}
      >
        {children}
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-20 mb-2 block w-max max-w-[320px] -translate-x-1/2 border border-rule bg-cell2 p-3 font-mono text-[10px] leading-relaxed tracking-[0.06em] text-bone"
        >
          <b className="text-bone">
            {exhibit.id} · {exhibit.filename}
          </b>
          <br />
          {exhibit.label}: {exhibit.excerpt}
          <br />
          <span className="text-ash">
            {exhibit.addedAt.slice(0, 10)} · sha {exhibit.sha256.slice(0, 8)}…
          </span>
        </span>
      )}
    </span>
  );
}
