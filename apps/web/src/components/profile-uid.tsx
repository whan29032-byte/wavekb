"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import styles from "./profile-card.module.css";

export function ProfileUid({ uid, children }: { uid: number; children: ReactNode }) {
  const [result, setResult] = useState<"copied" | "manual" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(String(uid));
      setResult("copied");
    } catch {
      setResult("manual");
    }
  }
  return (
    <span className={styles.number}>
      {children}
      <button type="button" aria-label="复制 UID" title="复制 UID" onClick={copy}
        onBlur={() => setResult((current) => current === "copied" ? null : current)}>
        {result === "copied" ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />}
      </button>
      {result && <span role="status" className={styles.notice}>
        {result === "copied" ? "已复制" : <>请手动复制 <span>{uid}</span></>}
      </span>}
    </span>
  );
}
