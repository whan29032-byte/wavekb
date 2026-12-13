import { searchRanges, type SearchQuery } from "@/lib/knowledge/search-text";

export function Highlight({ text, query }: { text: string; query: SearchQuery }) {
  const ranges = searchRanges(text, query);
  if (!ranges.length) return text;
  return <>
    {ranges.flatMap(({ start, end }, i) => [
      text.slice(ranges[i - 1]?.end ?? 0, start),
      <mark key={start} className="rounded-sm bg-primary/15 px-0.5 text-foreground">{text.slice(start, end)}</mark>,
    ])}
    {text.slice(ranges[ranges.length - 1].end)}
  </>;
}
