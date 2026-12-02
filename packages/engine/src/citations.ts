import type { Exhibit } from "@inquest/contracts";
import { mutationActive } from "./mutations.ts";

export function exhibitIndex(exhibits: Exhibit[]): Set<string> {
  return new Set(exhibits.map((e) => e.id));
}

export function filterCitations(ids: string[], exhibits: Exhibit[]): string[] {
  if (mutationActive("no-citation-filter")) return ids;
  const known = exhibitIndex(exhibits);
  return ids.filter((id) => known.has(id));
}

export function hasCitation(citations: string[]): boolean {
  return citations.length > 0;
}
