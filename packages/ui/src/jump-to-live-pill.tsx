"use client";

export function JumpToLivePill({
  visible,
  onClick,
}: {
  visible: boolean;
  onClick: () => void;
}) {
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="absolute bottom-4 left-1/2 -translate-x-1/2 border border-[rgba(199,160,58,0.45)] bg-cell2 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-seal"
    >
      Jump to live ↓
    </button>
  );
}
