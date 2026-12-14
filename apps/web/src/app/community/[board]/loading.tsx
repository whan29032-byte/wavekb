import styles from "./board.module.css";

export default function BoardLoading() {
  return (
    <main className={styles.page} aria-label="正在加载板块" aria-busy="true">
      <div className="grid min-w-0 gap-3 pb-4" aria-hidden>
        <div className="h-8 w-full max-w-44 rounded-control bg-surface-subtle md:h-10" />
        <div className="h-5 w-full max-w-xs rounded-control bg-surface-subtle" />
      </div>
      <div className={styles.boardLinks} aria-hidden>
        {[0, 1, 2, 3].map((index) => <div key={index} className="h-11 w-24 max-w-full rounded-control bg-surface-subtle" />)}
      </div>
      <div className={styles.workspace} aria-hidden>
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
        <div className="aspect-video rounded-panel bg-surface-subtle" />
      </div>
    </main>
  );
}
