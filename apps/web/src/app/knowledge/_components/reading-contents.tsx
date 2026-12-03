import styles from "../reading.module.css";

export function ReadingContents({ entries }: { entries: ReadonlyArray<{ id: string; label: string }> }) {
  return (
    <nav className={styles.contents} aria-label="阅读目录">
      <h2>目录</h2>
      <ul>
        {entries.map(({ id, label }) => (
          <li key={id}><a href={`#${id}`} tabIndex={0}>{label}</a></li>
        ))}
      </ul>
    </nav>
  );
}
