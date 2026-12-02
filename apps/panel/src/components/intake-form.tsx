"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CreateCaseFormSchema } from "@inquest/contracts";
import { EvidenceDrop, type EvidenceDraft } from "@inquest/ui";

const MAX_EXHIBIT_BYTES = 10 * 1024 * 1024;
const MAX_EXHIBITS = 8;

interface Fields {
  title: string;
  claimantName: string;
  claimantEmail: string;
  respondentName: string;
  respondentEmail: string;
  promise: string;
  actual: string;
}

const EMPTY: Fields = {
  title: "",
  claimantName: "",
  claimantEmail: "",
  respondentName: "",
  respondentEmail: "",
  promise: "",
  actual: "",
};

export interface IntakeCopy {
  caseTypeLabel: string;
  claimantLabel: string;
  respondentLabel: string;
  promisePlaceholder: string;
  actualPlaceholder: string;
}

export function IntakeForm({ copy }: { copy: IntakeCopy }) {
  const router = useRouter();
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [exhibits, setExhibits] = useState<EvidenceDraft[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const seq = useRef(0);

  const set = (key: keyof Fields) => (value: string) =>
    setFields((prev) => ({ ...prev, [key]: value }));

  const partiesValid =
    fields.title.trim() !== "" &&
    fields.claimantName.trim() !== "" &&
    fields.claimantEmail.trim() !== "" &&
    fields.respondentName.trim() !== "" &&
    fields.respondentEmail.trim() !== "";
  const claimsValid = fields.promise.trim() !== "" && fields.actual.trim() !== "";
  const evidenceValid =
    exhibits.length > 0 &&
    exhibits.every((e) => e.excerpt.trim() !== "" && e.file.size <= MAX_EXHIBIT_BYTES);

  const addFiles = (files: File[]) => {
    setExhibits((prev) => {
      const next = [...prev];
      for (const file of files) {
        if (next.length >= MAX_EXHIBITS) break;
        seq.current += 1;
        next.push({ id: `ev-${seq.current}`, file, excerpt: "" });
      }
      return next;
    });
  };

  const validate = (): boolean => {
    const parsed = CreateCaseFormSchema.safeParse({
      ...fields,
      exhibits: exhibits.map((e) => ({
        filename: e.file.name,
        mimeType: e.file.type === "" ? "application/octet-stream" : e.file.type,
        excerpt: e.excerpt.trim(),
      })),
    });
    const nextErrors: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "form";
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
    }
    exhibits.forEach((e, i) => {
      if (e.file.size > MAX_EXHIBIT_BYTES) {
        nextErrors[`exhibits.${i}.size`] = "Each exhibit must be 10 MB or smaller.";
      }
    });
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submit = async () => {
    if (!validate() || submitting) return;
    setSubmitting(true);
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      body.append(key, value);
    }
    for (const exhibit of exhibits) {
      body.append("files", exhibit.file);
      body.append("excerpts", exhibit.excerpt.trim());
    }
    try {
      const response = await fetch("/api/cases", { method: "POST", body });
      if (response.status === 201) {
        const created = (await response.json()) as { id: string };
        router.push(`/case/${created.id}`);
        return;
      }
      if (response.status === 400) {
        const failure = (await response.json()) as { errors: Record<string, string> };
        setErrors(failure.errors);
      } else {
        setErrors({ form: "The clerk refused the filing. Try again." });
      }
    } catch {
      setErrors({ form: "The clerk could not be reached. Try again." });
    } finally {
      setSubmitting(false);
    }
  };

  const error = (key: string) =>
    errors[key] ? <p className="mt-1 text-[12px] text-crimson">{errors[key]}</p> : null;

  return (
    <div>
      <div className="sticky top-0 z-10 mb-10 flex border border-rule bg-void/95 backdrop-blur">
        {[
          { label: "Case type", anchor: "type", done: true, active: false },
          { label: "Parties", anchor: "parties", done: partiesValid, active: partiesValid },
          { label: "Claims", anchor: "claims", done: claimsValid && evidenceValid, active: claimsValid },
          { label: "Review", anchor: "review", done: false, active: true },
        ].map((step, i) => (
          <button
            key={step.anchor}
            type="button"
            onClick={() =>
              document.getElementById(step.anchor)?.scrollIntoView({ behavior: "smooth" })
            }
            className={`flex-1 border-r border-rule px-4 py-4 text-left font-mono text-[10px] uppercase tracking-[0.16em] last:border-r-0 ${
              step.active
                ? "text-seal shadow-[inset_0_-2px_0_var(--seal)]"
                : step.done
                  ? "text-bone"
                  : "text-ash"
            }`}
          >
            {String(i + 1).padStart(2, "0")} {step.label}
          </button>
        ))}
      </div>

      <section id="type" className="mb-10">
        <div className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
          Case type
        </div>
        <div className="inline-block border border-seal px-4 py-3 text-[14px] text-bone">
          ◉ {copy.caseTypeLabel}
        </div>
      </section>

      <section id="parties" className="mb-10">
        <div className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
          Case title
        </div>
        <input
          value={fields.title}
          onChange={(e) => set("title")(e.target.value)}
          placeholder="Room 4B"
          className="mb-5 w-full border border-rule bg-cell px-4 py-3.5 text-[15px] text-bone placeholder:text-ash/60 focus:border-seal focus:outline-none"
        />
        {error("title")}
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <div className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
              {copy.claimantLabel}
            </div>
            <input
              value={fields.claimantName}
              onChange={(e) => set("claimantName")(e.target.value)}
              placeholder="A. Okafor"
              className="w-full border border-rule bg-cell px-4 py-3.5 text-[15px] text-bone placeholder:text-ash/60 focus:border-seal focus:outline-none"
            />
            {error("claimantName")}
            <input
              value={fields.claimantEmail}
              onChange={(e) => set("claimantEmail")(e.target.value)}
              placeholder="claimant@example.com"
              className="mt-2 w-full border border-rule bg-cell px-4 py-3.5 text-[15px] text-bone placeholder:text-ash/60 focus:border-seal focus:outline-none"
            />
            {error("claimantEmail")}
          </div>
          <div>
            <div className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
              {copy.respondentLabel}
            </div>
            <input
              value={fields.respondentName}
              onChange={(e) => set("respondentName")(e.target.value)}
              placeholder="M. Reyes"
              className="w-full border border-rule bg-cell px-4 py-3.5 text-[15px] text-bone placeholder:text-ash/60 focus:border-seal focus:outline-none"
            />
            {error("respondentName")}
            <input
              value={fields.respondentEmail}
              onChange={(e) => set("respondentEmail")(e.target.value)}
              placeholder="respondent@example.com"
              className="mt-2 w-full border border-rule bg-cell px-4 py-3.5 text-[15px] text-bone placeholder:text-ash/60 focus:border-seal focus:outline-none"
            />
            {error("respondentEmail")}
          </div>
        </div>
      </section>

      <section id="claims" className="mb-10">
        <div className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
          Claim
        </div>
        <textarea
          value={fields.promise}
          onChange={(e) => set("promise")(e.target.value)}
          placeholder={copy.promisePlaceholder}
          className="min-h-[104px] w-full resize-y border border-rule bg-cell px-4 py-3.5 text-[15px] leading-[1.7] text-bone placeholder:text-ash/60 focus:border-seal focus:outline-none"
        />
        {error("promise")}
        <textarea
          value={fields.actual}
          onChange={(e) => set("actual")(e.target.value)}
          placeholder={copy.actualPlaceholder}
          className="mt-2 min-h-[104px] w-full resize-y border border-rule bg-cell px-4 py-3.5 text-[15px] leading-[1.7] text-bone placeholder:text-ash/60 focus:border-seal focus:outline-none"
        />
        {error("actual")}
        <div className="mb-2.5 mt-8 font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
          Evidence
        </div>
        <EvidenceDrop
          items={exhibits}
          maxCount={MAX_EXHIBITS}
          onAdd={addFiles}
          onRemove={(id) => setExhibits((prev) => prev.filter((e) => e.id !== id))}
          onExcerptChange={(id, excerpt) =>
            setExhibits((prev) =>
              prev.map((e) => (e.id === id ? { ...e, excerpt } : e)),
            )
          }
        />
        {error("exhibits") ? (
          <p className="mt-2 text-[12px] text-crimson">{errors["exhibits"]}</p>
        ) : null}
        {Object.keys(errors)
          .filter((k) => k.startsWith("exhibits."))
          .map((k) => (
            <p key={k} className="mt-2 text-[12px] text-crimson">
              {errors[k]}
            </p>
          ))}
      </section>

      <section id="review">
        {error("form")}
        <button
          type="button"
          disabled={submitting}
          onClick={submit}
          className="border border-seal bg-seal px-[22px] py-[14px] font-mono text-[11px] uppercase tracking-[0.16em] text-[#0B0B0C] transition-colors hover:bg-[#D8B24C] disabled:opacity-50"
        >
          {submitting ? "Filing…" : "File the case"}
        </button>
      </section>
    </div>
  );
}
