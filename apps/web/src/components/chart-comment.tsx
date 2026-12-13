"use client";

import { useId, useState, type RefObject } from "react";
import type { PostComment } from "@wavekb/domain";
import { Button, FieldMessage, Select } from "@wavekb/ui";
import styles from "./chart-comment.module.css";

export type ChartCommentImage = { id: string; url: string; alt: string };
export type ChartView = { imageId: string; compareId?: string };
type Point = { x: number; y: number };
const labels = ["A", "B", "C"];
const imageId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const header = (id: string) => `【数浪图 ${id}】`;
const position = ({ x, y }: Point) => `${x}%,${y}%`;
const describe = (points: Point[]) => points.map((point, i) => `${labels[i]}(${position(point)})`).join(" ");
const bounded = (value: number) => Math.max(0, Math.min(100, Math.round(value * 10) / 10));

// Match the already authorized image. A comment can supply coordinates, never a source URL.
function readPoints(line: string, id: string) {
  const prefix = header(id) + " ";
  if (!line.startsWith(prefix)) return;
  const tokens = line.slice(prefix.length).split(" ");
  if (tokens.length !== labels.length) return;
  const points = tokens.flatMap((token, i) => {
    const match = /^([ABC])\((\d{1,3}(?:\.\d)?)%,(\d{1,3}(?:\.\d)?)%\)$/.exec(token);
    if (!match || match[1] !== labels[i] || Number(match[2]) > 100 || Number(match[3]) > 100) return [];
    return [{ x: Number(match[2]), y: Number(match[3]) }];
  });
  if (points.length === labels.length) return points;
}

export function ChartCommentText({ comment, images, compare, pending }: {
  comment: PostComment;
  images: ChartCommentImage[];
  compare: (view: ChartView) => void;
  pending: boolean;
}) {
  return comment.body.split(/\r?\n/).map((line, i) => {
    const index = images.findIndex((image) => imageId.test(image.id) && image.url && line.startsWith(header(image.id)));
    const image = images[index];
    const marks = image && readPoints(line, image.id);
    return <span key={i}>{i > 0 ? "\n" : null}{marks ? <>
      <button type="button" disabled={pending} className="min-h-11 font-semibold text-primary underline underline-offset-4"
        onClick={() => compare({ imageId: image.id, compareId: `${comment.id}:${i}` })}>对照图 {index + 1}</button>
      {" "}{describe(marks)}
    </> : line}</span>;
  });
}

function Overlay({ points, reference = false }: { points: Point[]; reference?: boolean }) {
  return (
    <span className={styles.overlay} data-reference={reference} aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <polyline points={points.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" stroke="currentColor"
          strokeWidth="3" strokeDasharray={reference ? "6 5" : undefined} vectorEffect="non-scaling-stroke" />
      </svg>
      {points.map(({ x, y }, i) => (
        <span key={i} className={styles.point} style={{ left: `${x}%`, top: `${y}%` }}>
          <span style={{ [x > 90 ? "right" : "left"]: 5, [y < 15 || (reference && y <= 85) ? "top" : "bottom"]: 3 }}>{labels[i]}</span>
        </span>
      ))}
    </span>
  );
}

function ChartEditor({ image, points, setPoints, comments, composer, compareId, setCompareId }: {
  image: ChartCommentImage;
  points: Point[];
  setPoints: (next: Point[]) => void;
  comments: PostComment[];
  composer: RefObject<HTMLTextAreaElement | null>;
  compareId?: string;
  setCompareId: (value: string) => void;
}) {
  const hintId = useId();
  const [load, setLoad] = useState<"loading" | "ready" | "error">("loading");
  const [active, setActive] = useState(Math.min(points.length, 2));
  const [cursor, setCursor] = useState<Point>();
  const [error, setError] = useState("");
  const comparisons = comments.flatMap((comment, index) => comment.body.split(/\r?\n/).flatMap((line, i) => {
    const marks = readPoints(line, image.id);
    return marks ? [{ id: `${comment.id}:${i}`, name: `第 ${index + 1} 条 · ${comment.profiles?.display_name || "评论者"}`, marks }] : [];
  }));
  const reference = compareId === undefined ? comparisons[0] : comparisons.find((item) => item.id === compareId);
  const anchor = cursor ?? points[active] ?? points.at(-1) ?? { x: 50, y: 50 };

  function place(point: Point) {
    const next = [...points];
    next[active] = point;
    setPoints(next);
    setCursor(undefined);
    setError("");
    if (points.length < labels.length) setActive(Math.min(2, next.length));
  }

  function insert() {
    const area = composer.current;
    if (!area || points.length !== labels.length || load !== "ready") return;
    const line = `${header(image.id)} ${describe(points)}`;
    const text = area.value;
    const suffix = (text && !text.endsWith("\n") ? "\n" : "") + line;
    if (!text.split("\n").includes(line)) {
      if (text.length + suffix.length > area.maxLength) {
        setError(`标注需要 ${suffix.length} 字，评论剩余 ${area.maxLength - text.length} 字。请精简后再插入。`);
        return;
      }
      area.setRangeText(suffix, text.length, text.length, "end");
    }
    setError("");
    area.focus();
  }

  if (load === "error") return <FieldMessage role="alert">图片加载失败，仍可直接写文字评论。</FieldMessage>;
  return (
    <>
      {comparisons.length ? (
        <label className="grid min-w-0 gap-1">
          对照本页标注
          <Select aria-label="对照本页标注" value={reference?.id ?? ""} onChange={(event) => setCompareId(event.target.value)}>
            <option value="">只看我的标注</option>
            {comparisons.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
        </label>
      ) : null}
      <p id={hintId} className="text-muted-foreground">点图依次标出 A、B、C，选下方字母可调整。也可用方向键移动，回车落点。坐标从左上角向右、向下计算。</p>
      <button type="button" aria-label={`在${image.alt}上标点`} aria-describedby={hintId} className={styles.canvas}
        disabled={load !== "ready"}
        onKeyDown={(event) => {
          const moves: Record<string, number[]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
          const move = moves[event.key];
          if (!move) return;
          event.preventDefault();
          const step = event.shiftKey ? 10 : 1;
          setCursor({ x: bounded(anchor.x + move[0] * step), y: bounded(anchor.y + move[1] * step) });
        }}
        onClick={(event) => {
          if (event.detail === 0) return place(anchor);
          const box = event.currentTarget.getBoundingClientRect();
          if (box.width && box.height) place({ x: bounded(100 * (event.clientX - box.left) / box.width), y: bounded(100 * (event.clientY - box.top) / box.height) });
        }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Preserve the full aspect ratio and pixel coordinates of one authorized upload. */}
        <img src={image.url} alt={image.alt} referrerPolicy="no-referrer" draggable={false} onLoad={() => setLoad("ready")} onError={() => setLoad("error")} />
        {reference ? <Overlay points={reference.marks} reference /> : null}
        {points.length ? <Overlay points={points} /> : null}
        {cursor ? <span aria-hidden className={styles.cursor} style={{ left: `${cursor.x}%`, top: `${cursor.y}%` }} /> : null}
      </button>
      {reference ? <p className="text-xs leading-5 text-muted-foreground">虚线 · {reference.name}　{describe(reference.marks)}</p> : null}
      <p aria-live="polite">实线 · 我的标注　{cursor ? `${labels[active]} 光标 ${position(cursor)}` : `当前选中 ${labels[active]}`}</p>
      <div className="grid grid-cols-3 gap-2">
        {labels.map((label, i) => (
          <Button type="button" key={label} variant={i === active ? "soft" : "outline"} aria-pressed={i === active}
            className="min-w-0 flex-col rounded-control px-1 tabular-nums" disabled={i > points.length}
            onClick={() => { setActive(i); setCursor(undefined); }}>
            {label}<span className="text-xs font-normal">{points[i] ? position(points[i]) : "未标"}</span>
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" disabled={points.length !== 3 || load !== "ready"} onClick={insert}>插入标注到评论</Button>
        <Button type="button" variant="ghost" disabled={!points.length} onClick={() => {
          setPoints([]); setActive(0); setCursor(undefined); setError("");
        }}>重标</Button>
      </div>
      {error ? <FieldMessage role="alert">{error}</FieldMessage> : null}
      <p className="text-xs leading-5 text-muted-foreground">仅将图片编号和相对坐标写入下方评论框，检查后再手动发布。</p>
    </>
  );
}

export function ChartComment({ postId, images, comments, composer, pending, view, setView }: {
  postId: string;
  images: ChartCommentImage[];
  comments: PostComment[];
  composer: RefObject<HTMLTextAreaElement | null>;
  pending: boolean;
  view: ChartView | null;
  setView: (view: ChartView | null) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, Point[]>>({});
  const originals = images.filter((image) => imageId.test(image.id) && image.url);
  const image = view ? originals.find((item) => item.id === view.imageId) : originals[0];
  const open = Boolean(view);
  if (!image) return null;
  return (
    <fieldset disabled={pending} className="grid min-w-0 gap-3 text-sm leading-6 [overflow-wrap:anywhere]">
      <Button type="button" id="chart-comment-toggle" variant="outline" className="w-fit scroll-mt-24" aria-expanded={open}
        onClick={() => setView(open ? null : { imageId: image.id })}>
        {open ? "收起原图标注" : "在原图上标注数浪"}
      </Button>
      {open ? (
        <>
          {originals.length > 1 ? (
            <label className="grid min-w-0 gap-1">
              选择原图
              <Select aria-label="选择原图" value={image.id} onChange={(event) => setView({ imageId: event.target.value })}>
                {originals.map((item, i) => <option key={item.id} value={item.id}>图 {i + 1} · {item.alt}</option>)}
              </Select>
            </label>
          ) : null}
          <ChartEditor key={image.id} image={image} points={drafts[image.id] ?? []}
            compareId={view?.compareId} setCompareId={(compareId) => setView({ imageId: image.id, compareId })}
            setPoints={(points) => setDrafts((current) => ({ ...current, [image.id]: points }))}
            comments={comments.filter((comment) => comment.post_id === postId && comment.status === "visible")}
            composer={composer} />
        </>
      ) : null}
    </fieldset>
  );
}
