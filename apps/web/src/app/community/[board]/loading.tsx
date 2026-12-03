import styles from "./board.module.css";

export default function BoardLoading() {
  return (
    <main className="mx-auto grid max-w-6xl gap-4 px-4 py-8 md:gap-7 md:px-6 md:py-12" aria-label="正在加载板块" aria-busy="true">
      <div className="grid min-w-0 gap-3 border-b border-border pb-6 md:pb-8" aria-hidden>
        <div className="h-8 w-full max-w-44 rounded-control bg-surface-subtle md:h-10" />
        <div className="h-5 w-full max-w-xs rounded-control bg-surface-subtle" />
      </div>
      <div className={styles.workspace} aria-hidden>
        <div className="grid min-w-0 gap-1.5 border-b border-border pb-3 lg:self-start lg:border-e lg:border-b-0 lg:pe-5 lg:pb-0">
          <div className="hidden h-4 w-20 max-w-full rounded-control bg-surface-subtle lg:block" />
          <div className={styles.boardLinks}>
            {[0, 1, 2, 3].map((index) => <div key={index} className="h-11 rounded-control bg-surface-subtle" />)}
          </div>
        </div>
        <div className="grid min-w-0 gap-2">
          <div className="h-5 w-24 max-w-full rounded-control bg-surface-subtle" />
          <div className="divide-y divide-border border-y border-border">
            {[0, 1, 2].map((index) => (
              <div key={index} className="grid gap-3 py-6">
                <div className="h-6 w-3/5 rounded-control bg-surface-subtle" />
                <div className="h-4 w-4/5 rounded-control bg-surface-subtle" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
