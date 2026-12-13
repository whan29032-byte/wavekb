import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { BOARDS, type BoardSlug } from "@wavekb/domain";

export function PostComposerFrame({ board, children }: { board: BoardSlug; children: ReactNode }) {
  return (
    <main className="mx-auto grid max-w-4xl gap-4 px-3 py-5 sm:gap-6 sm:px-6 sm:py-10">
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-x-4">
        <h1 className="type-editorial text-xl sm:text-2xl">发布到「{BOARDS[board].title}」</h1>
        <Link href={`/community/${board}`} prefetch={false} aria-label={`返回${BOARDS[board].title}`}
          className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-primary hover:underline">
          <ArrowLeft aria-hidden size={16} />返回板块
        </Link>
      </header>
      {children}
    </main>
  );
}
