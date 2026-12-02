"use client";

export interface StepperStep {
  label: string;
  anchor: string;
  done: boolean;
  active: boolean;
}

export function Stepper({ steps }: { steps: StepperStep[] }) {
  return (
    <div className="sticky top-0 z-10 mb-10 flex border border-rule bg-void/95 backdrop-blur">
      {steps.map((step, i) => (
        <button
          key={step.anchor}
          type="button"
          onClick={() =>
            document
              .getElementById(step.anchor)
              ?.scrollIntoView({ behavior: "smooth" })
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
  );
}
