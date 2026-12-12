"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react";
import { Button, Field, Input, Label } from "@wavekb/ui";
import type { AnswerTopic } from "@/lib/knowledge/answer-index";
import { featuredQuestions } from "@/lib/knowledge/featured-questions";
import { createLocalMatcher } from "@/lib/knowledge/local-answers";
import { ReadingPriorityLink as Link } from "./reading-priority-link";

const subscribeToHydration = () => () => undefined;
const clientSnapshot = () => true;
const serverSnapshot = () => false;

function Extract({ topic, originalBook }: { topic: AnswerTopic; originalBook: string }) {
  return (
    <>
      <h2 className="type-editorial text-heading">{topic.question}</h2>
      {topic.units.map((unit) => (
        <article key={unit.href} className="grid min-w-0 gap-2 border-l-2 border-primary/40 pl-4">
          <h3>
            <Link href={unit.href} className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline">
              {unit.title}<ArrowUpRight aria-hidden size={16} />
            </Link>
          </h3>
          <blockquote className="leading-loose">{unit.text}</blockquote>
          <div className="text-sm leading-relaxed text-muted-foreground">
            {unit.sources.map((source) => <p key={source}>条目出处 · {source}</p>)}
          </div>
          {unit.comparison.length ? (
            <div className="flex flex-wrap items-center gap-x-1 text-sm">
              <span className="mr-1 text-muted-foreground">对照第 11 版原书</span>
              {unit.comparison.map((page) => (
                <Link key={page} href={`${originalBook}#page-${page}`} className="inline-flex min-h-11 items-center px-2 font-semibold text-primary hover:underline">
                  第 {page} 页
                </Link>
              ))}
            </div>
          ) : null}
        </article>
      ))}
      <Button asChild variant="outline" className="min-h-11 w-fit">
        <Link href={`/knowledge/questions/${topic.id}`}>查看完整判断步骤<ArrowRight aria-hidden size={16} /></Link>
      </Button>
    </>
  );
}

export function KnowledgeAsk({ topics, originalBook }: { topics: AnswerTopic[]; originalBook: string }) {
  const hydrated = useSyncExternalStore(subscribeToHydration, clientSnapshot, serverSnapshot);
  const find = useMemo(() => createLocalMatcher(topics), [topics]);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<ReturnType<typeof find> | null>(null);
  const destination = useRef<HTMLElement>(null);
  useEffect(() => {
    if (result) destination.current?.focus();
  }, [result]);

  function ask(text: string) {
    setQuery(text);
    setResult(find(text));
  }

  return (
    <>
      <form autoComplete="off" onSubmit={(event) => {
        event.preventDefault();
        if (query.trim()) ask(query.trim());
      }}>
        <Field className="min-w-0">
          <Label htmlFor="knowledge-question">想核对哪条波浪规则？</Label>
          <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input id="knowledge-question" placeholder="比如，锯齿和平台怎么区分？" value={query}
              className="h-auto min-h-12 min-w-0" maxLength={120} disabled={!hydrated} spellCheck={false}
              aria-describedby="ask-scope" onChange={(event) => { setQuery(event.target.value); setResult(null); }} />
            <Button type="submit" disabled={!query.trim()} className="min-h-12">查找答案<ArrowRight aria-hidden size={17} /></Button>
          </div>
          <p id="ask-scope" className="text-sm leading-relaxed text-muted-foreground">只查已有条目，不判断实时行情或提供买卖建议。</p>
          <noscript>本机问答需要 JavaScript，也可以直接浏览下方的问题路线。</noscript>
        </Field>
      </form>
      {result ? (
        <section ref={destination} tabIndex={-1} aria-label="匹配结果" className="grid min-w-0 scroll-mt-24 gap-4">
          {result.answer ? <Extract topic={result.answer} originalBook={originalBook} /> : (
            <div className="grid gap-2">
              <h2 className="type-editorial text-heading">没有找到有充分依据的答案</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">试着写出具体浪形和想核对的条件，或从下方选择一个问题。</p>
            </div>
          )}
        </section>
      ) : null}
      {result?.related.length ? (
        <nav aria-label="相关问题" className="grid min-w-0 gap-1">
          <h2 className="font-semibold">相关问题</h2>
          {result.related.map((item) => (
            <Link key={item.id} href={`/knowledge/questions/${item.id}`} className="flex min-h-11 items-center justify-between gap-2 text-sm text-primary hover:underline">
              {item.question}<ArrowRight aria-hidden size={16} className="shrink-0" />
            </Link>
          ))}
        </nav>
      ) : !result?.answer ? (
        <section className="grid gap-1" aria-label="常见问法">
          <h2 className="font-semibold">试试这些问法</h2>
          {featuredQuestions.map((item) => (
            <Button key={item.id} type="button" variant="ghost" disabled={!hydrated} className="min-h-11 justify-between px-2 text-left text-primary hover:underline" onClick={() => ask(item.title)}>
              {item.title}<ArrowRight aria-hidden size={16} />
            </Button>
          ))}
        </section>
      ) : null}
    </>
  );
}
