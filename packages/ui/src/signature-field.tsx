"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function SignatureField({ caseId }: { caseId: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sign = async () => {
    if (name.trim() === "" || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/cases/${caseId}/sign`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (response.ok) {
        router.refresh();
        return;
      }
      if (response.status === 409) {
        setError("This record has already been sealed.");
        return;
      }
      if (response.status === 400) {
        setError("Type your full name to seal the record.");
        return;
      }
      setError("The clerk refused the signature. Try again.");
    } catch {
      setError("The clerk could not be reached. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-11 flex flex-wrap items-end gap-3.5">
      <div className="min-w-[240px] flex-1">
        <label
          htmlFor="sign-name"
          className="mb-2.5 block font-mono text-[10px] uppercase tracking-[0.16em] text-ash"
        >
          Signed by
        </label>
        <input
          id="sign-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Type your full name"
          className="w-full border border-rule bg-cell px-4 py-3.5 text-[15px] text-bone placeholder:text-ash/60 focus:border-seal focus:outline-none"
        />
      </div>
      <button
        type="button"
        disabled={name.trim() === "" || busy}
        onClick={sign}
        className="border border-seal bg-seal px-[22px] py-[14px] font-mono text-[11px] uppercase tracking-[0.16em] text-[#0B0B0C] transition-colors hover:bg-[#D8B24C] disabled:opacity-40"
      >
        {busy ? "Sealing…" : "Sign & seal"}
      </button>
      {error && <p className="w-full text-[12px] text-crimson">{error}</p>}
    </div>
  );
}
