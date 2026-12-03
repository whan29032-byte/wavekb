import { buildLibrarySearchIndex } from "@/lib/knowledge/library-search-index";

export const dynamic = "force-static";

export function GET() {
  return Response.json(buildLibrarySearchIndex(), {
    headers: { "Cache-Control": "public, max-age=300, s-maxage=300, must-revalidate" },
  });
}
