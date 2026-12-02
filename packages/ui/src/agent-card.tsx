export function AgentCard({
  name,
  status,
}: {
  name: string;
  status: "idle" | "speaking" | "failed";
}) {
  const speaking = status === "speaking";
  const failed = status === "failed";
  return (
    <div
      className={`flex items-center gap-2.5 border-b border-rule py-3 pl-1 text-[13px] ${failed ? "border border-crimson px-2.5" : ""}`}
      style={
        speaking
          ? {
              background:
                "radial-gradient(120% 120% at 50% 50%, rgba(199,160,58,0.10) 0%, transparent 70%)",
            }
          : undefined
      }
    >
      <span
        aria-hidden
        className={`h-1.5 w-1.5 flex-none rounded-full ${speaking ? "bg-seal" : failed ? "bg-crimson" : "bg-rule"}`}
        style={
          speaking ? { boxShadow: "0 0 10px rgba(199,160,58,0.8)" } : undefined
        }
      />
      <span className={failed ? "text-crimson" : "text-bone"}>{name}</span>
      <span
        className={`ml-auto font-mono text-[9px] uppercase tracking-[0.12em] ${speaking ? "text-seal" : "text-ash"}`}
      >
        {failed ? "Did not answer" : speaking ? "Speaking" : "Idle"}
      </span>
    </div>
  );
}
