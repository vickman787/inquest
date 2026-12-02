"use client";

import { useRef, useState } from "react";

export interface EvidenceDraft {
  id: string;
  file: File;
  excerpt: string;
}

export function EvidenceDrop({
  items,
  maxCount,
  onAdd,
  onRemove,
  onExcerptChange,
}: {
  items: EvidenceDraft[];
  maxCount: number;
  onAdd: (files: File[]) => void;
  onRemove: (id: string) => void;
  onExcerptChange: (id: string, excerpt: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const add = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onAdd(Array.from(files));
  };

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        aria-label="Attach exhibit files"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            inputRef.current?.click();
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          add(event.dataTransfer.files);
        }}
        className={`cursor-pointer border border-dashed px-8 py-8 text-center font-mono text-[11px] uppercase tracking-[0.14em] ${
          dragOver ? "border-seal text-bone" : "border-rule text-ash"
        }`}
      >
        Drop files · {items.length} of {maxCount} attached
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/*,application/pdf,text/*"
        className="hidden"
        onChange={(event) => {
          add(event.target.files);
          event.target.value = "";
        }}
      />
      {items.map((item) => (
        <div key={item.id} className="mt-3 border border-rule p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="truncate text-[13px] text-bone">
              {item.file.name}{" "}
              <span className="text-ash">
                {(item.file.size / 1024).toFixed(1)} KiB
              </span>
            </span>
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              className="font-mono text-[10px] uppercase tracking-[0.12em] text-ash hover:text-bone"
            >
              Remove
            </button>
          </div>
          <input
            value={item.excerpt}
            onChange={(event) => onExcerptChange(item.id, event.target.value)}
            placeholder="Describe this exhibit for the tribunal"
            className="mt-2 w-full border border-rule bg-cell px-3 py-2 text-[14px] text-bone placeholder:text-ash/60 focus:border-seal focus:outline-none"
          />
        </div>
      ))}
    </div>
  );
}
