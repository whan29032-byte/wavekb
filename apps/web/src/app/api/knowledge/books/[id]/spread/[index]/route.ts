import { knowledgeData } from "@wavekb/knowledge";
import { getBookPreviewSpread } from "@/app/knowledge/books/book-preview-data";
import { getKnowledgeBook } from "@/lib/knowledge/book-catalog";

type RouteContext = { params: Promise<{ id: string; index: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const { id, index } = await params;
  if (!/^(0|[1-9][0-9]*)$/.test(index)) return new Response(null, { status: 404 });

  const data = knowledgeData();
  const book = getKnowledgeBook(id, data);
  const pages = book && getBookPreviewSpread(book, data, Number(index));
  if (!pages) return new Response(null, { status: 404 });

  return Response.json({ pages }, {
    headers: { "Cache-Control": "public, max-age=300, s-maxage=300, must-revalidate" },
  });
}
