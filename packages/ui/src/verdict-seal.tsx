export function VerdictSeal({ text }: { text: string }) {
  return (
    <div className="seal-stamp inline-block border-2 border-crimson px-7 pb-3.5 pt-4 font-serif text-[30px] tracking-[0.3em] text-crimson">
      {text}
    </div>
  );
}
