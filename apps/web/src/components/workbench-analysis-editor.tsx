"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { WorkbenchAnalysis } from "@wavekb/domain";
import { Button, Field, FieldMessage, Input, Label, Textarea } from "@wavekb/ui";
import { createClient } from "@/lib/supabase/client";
import { createReviewFromAnalysis, saveWorkbenchAnalysis, submitAiRun, type AiRunVision, type KnowledgeScopeValue, type WorkbenchAnalysisDraft } from "@/lib/workbench/analysis-client";
import { calculateMaxDrawdown, calculateRisk, evaluateImpulse } from "@/lib/workbench/analysis-calculators";
import { SiteGlyph } from "./home-glyph";
import { KnowledgeScopeSelector } from "./knowledge-scope-selector";
import { KnowledgeCitations } from "./knowledge-citations";
import { AnalysisBasis, hasPublicAnalysisContract, isPublicAnalysisText } from "./analysis-basis";
import { ManagedAiModeSelector, type AiExecutionMode } from "./managed-ai-mode-selector";
import { WaveChartInput } from "./wave-chart-input";
import { WaveAnalysisChart } from "./wave-analysis-chart";
import { WaveVisionInput } from "./wave-vision-input";
import { normalizeVisionImageIds } from "../../../../ai-gateway/src/research/vision-input.ts";
import { normalizeChartInput, selectChartInput } from "../../../../ai-gateway/src/research/wave-chart";

const steps = ["市场环境过滤", "确认分析级别", "确认当前浪级", "回撤确认", "调整结构识别", "驱动结构检查", "规则检查", "方案选择", "风险收益评估", "执行计划", "复盘系统"];
const stepHints = [
  "宏观环境只决定是否适合交易，不改变波浪结构是否有效。",
  "同时固定上一级、当前级和下一级，不允许跳级分析。",
  "记录驱动或调整、完成度，以及主计数和备选计数。",
  "最大回撤刷新不能单独宣布趋势结束，必须结合同级别与内部结构完成度。",
  "在锯齿、平台、三角和联合形之间检查还缺哪一段。",
  "普通推动、引导楔形和终结楔形必须分别应用规则。",
  "硬规则负责淘汰，比例、时间、通道、成交量和个性只负责排序。",
  "每个方案都要写成立、确认、失效和目标区，不填写未经校准的概率。",
  "仓位、最大亏损和盈亏比由程序计算，结构失效位与交易止损分开。",
  "入场条件未触发时只能等待，不因临盘情绪提前执行。",
  "保留初始分析快照，对比实际走势，复盘数浪、执行和纪律。",
];
const timeframes = ["年线", "季线", "月线", "周线", "日线", "4小时", "1小时", "15分钟", "5分钟", "1分钟"];
const selectClass = "h-11 w-full rounded-lg border border-input bg-surface px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function initialDraft(actorId: string, value?: WorkbenchAnalysis): WorkbenchAnalysisDraft {
  return value ? {
    owner_id: value.owner_id, schema_version: value.schema_version, input_source: value.input_source, instrument: value.instrument, market: value.market,
    primary_timeframe: value.primary_timeframe, parent_timeframe: value.parent_timeframe, child_timeframe: value.child_timeframe,
    holding_style: value.holding_style, step_data: value.step_data || {}, rule_result: value.rule_result || {}, score_result: value.score_result || {},
    risk_result: value.risk_result || {}, drawdown_result: value.drawdown_result || {}, execution_status: value.execution_status,
  } : {
    owner_id: actorId, schema_version: "workbench-v1", input_source: "manual", instrument: "", market: "crypto", primary_timeframe: "4小时",
    parent_timeframe: "日线", child_timeframe: "1小时", holding_style: "波段", step_data: {}, rule_result: {}, score_result: {}, risk_result: {}, drawdown_result: {}, execution_status: "draft",
  };
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function visionFailureMessage(code?: string) {
  return ({ vision_model_required: "当前选择的模型不支持截图识图。请在 AI 控制中心选择 DeepSeek Flash 等支持视觉的模型，或明确清除截图后继续文字分析。",
    invalid_image_input: "本次截图的格式、大小或所属分析／品种／周期不匹配，未发送图片。请清除后重新上传。",
    image_unavailable: "本次截图暂时不可用，图片未发送。请刷新预览核实或稍后重试。",
  } as Record<string, string>)[code || ""];
}

function restoredDraft(value: unknown, actorId: string): WorkbenchAnalysisDraft {
  const candidate = objectValue(value);
  const strings = ["instrument", "market", "primary_timeframe", "parent_timeframe", "child_timeframe", "holding_style"];
  const objects = ["step_data", "rule_result", "score_result", "risk_result", "drawdown_result"];
  if (candidate.owner_id !== actorId || candidate.schema_version !== "workbench-v1"
    || !["manual", "image_recognition", "market_api"].includes(String(candidate.input_source))
    || !["draft", "waiting", "ready", "executed", "closed"].includes(String(candidate.execution_status))
    || strings.some((key) => typeof candidate[key] !== "string")
    || objects.some((key) => !candidate[key] || typeof candidate[key] !== "object" || Array.isArray(candidate[key]))
    || Object.values(objectValue(candidate.step_data)).some((step) => !step || typeof step !== "object" || Array.isArray(step))) {
    throw new Error("invalid local analysis draft");
  }
  return initialDraft(actorId, candidate as unknown as WorkbenchAnalysis);
}

function selectedChartState(analysis: WorkbenchAnalysisDraft, step: number) {
  for (let index = step; index >= 0; index--) {
    const data = objectValue(analysis.step_data[String(index)]);
    if (!Object.hasOwn(data, "chart_data")) continue;
    let count = 0;
    try { count = normalizeChartInput(data.chart_data).bars.length; }
    catch { return { step: index, count, status: "invalid" as const }; }
    try { selectChartInput(analysis, index, { requireContext: true }); return { step: index, count, status: "valid" as const }; }
    catch { return { step: index, count, status: "inactive" as const }; }
  }
  return null;
}

export function WorkbenchAnalysisEditor({ actorId, initialAnalysis, initialStep }: { actorId: string; initialAnalysis?: WorkbenchAnalysis; initialStep: number }) {
  const router = useRouter();
  const [analysisId, setAnalysisId] = useState(initialAnalysis?.id || null);
  const [draft, setDraft] = useState(() => initialDraft(actorId, initialAnalysis));
  const currentDraft = useRef(draft);
  useLayoutEffect(() => { currentDraft.current = draft; }, [draft]);
  const [step, setStep] = useState(initialStep);
  const [pending, setPending] = useState(false);
  const [visionBusy, setVisionBusy] = useState(false);
  const [visionReady, setVisionReady] = useState<{ context: string; ready: boolean } | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [knowledgeScope, setKnowledgeScope] = useState<KnowledgeScopeValue>("all");
  const [aiModeSelection, setAiModeSelection] = useState<{ owner: string; mode: AiExecutionMode } | null>(null);
  const aiMode = aiModeSelection?.owner === actorId ? aiModeSelection.mode : "byok";
  const unresolvedAiRequest = useRef<{ owner: string; analysisId: string; step: number; scope: KnowledgeScopeValue; mode: AiExecutionMode; requestId: string; vision?: AiRunVision } | null>(null);
  const [draftStatus, setDraftStatus] = useState(initialAnalysis ? "服务器版本已加载。" : "正在检查本地草稿。");
  const [aiJob, setAiJob] = useState<{ id: string; status: string; knowledge_version?: string | null; output_payload?: unknown; error_code?: string; error_message?: string } | null>(null);
  const currentData = useMemo(() => objectValue(draft.step_data[String(step)]), [draft.step_data, step]);
  const visionContext = `${actorId}:${step}:${draft.instrument}:${draft.primary_timeframe}:${JSON.stringify(currentData.vision_image_ids)}`;
  const chartState = selectedChartState(draft, step);
  const earlierChart = chartState && chartState.step < step ? chartState : null;
  const draftKey = `wavekb:next:analysis:${actorId}${analysisId ? `:${analysisId}` : ""}`;
  const restored = useRef(false);

  useEffect(() => {
    const restore = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem(draftKey);
        if (!saved) {
          setDraftStatus(initialAnalysis ? "服务器版本已加载；修改会自动暂存到本机。" : "文字和配置会自动暂存到本机。");
          restored.current = true;
          return;
        }
        const parsed = objectValue(JSON.parse(saved));
        const candidate = restoredDraft("draft" in parsed ? parsed.draft : parsed, actorId);
        const savedAt = typeof parsed.savedAt === "string" && Number.isFinite(Date.parse(parsed.savedAt)) ? parsed.savedAt : undefined;
        if (initialAnalysis && savedAt && Date.parse(savedAt) <= Date.parse(initialAnalysis.updated_at)) {
          try {
            localStorage.removeItem(draftKey);
            setDraftStatus("服务器版本已加载；修改会自动暂存到本机。");
          } catch {
            setDraftStatus("服务器版本已加载；本机存储不可用，请及时保存到服务器。");
          }
        } else {
          setDraft(candidate);
          setDirty(true);
          setDraftStatus(savedAt ? `已恢复 ${new Date(savedAt).toLocaleString("zh-CN")} 的本地草稿。` : "已恢复本地草稿。");
        }
        restored.current = true;
      } catch {
        try { localStorage.removeItem(draftKey); } catch { /* Storage may be disabled entirely. */ }
        restored.current = true;
        setDraftStatus(initialAnalysis ? "本地草稿无法读取，已从服务器版本继续。" : "本地草稿无法读取，已使用空白分析；请及时保存到服务器。");
      }
    }, 0);
    return () => window.clearTimeout(restore);
  }, [actorId, draftKey, initialAnalysis]);

  useEffect(() => {
    if (!restored.current || !dirty) return;
    const timer = window.setTimeout(() => {
      try {
        const savedAt = new Date().toISOString();
        localStorage.setItem(draftKey, JSON.stringify({ draft, savedAt }));
        setDraftStatus(`本地草稿已暂存 · ${new Date(savedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`);
      } catch {
        setDraftStatus("本地草稿暂存失败，请立即保存到服务器。");
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [dirty, draft, draftKey]);

  function patchDraft(value: Partial<WorkbenchAnalysisDraft>) {
    const contextChanged = ["instrument", "market", "primary_timeframe", "parent_timeframe", "child_timeframe", "holding_style"].some((key) => key in value);
    setDirty(true);
    setDraft((current) => {
      const imageContextChanged = ("instrument" in value && value.instrument !== current.instrument) || ("primary_timeframe" in value && value.primary_timeframe !== current.primary_timeframe);
      const step_data = imageContextChanged ? Object.fromEntries(Object.entries(current.step_data).map(([key, data]) => {
        const next = { ...data }; delete next.vision_image_ids; return [key, next];
      })) : current.step_data;
      return { ...current, ...(contextChanged ? { rule_result: {}, score_result: {}, risk_result: {}, drawdown_result: {} } : {}), ...value, step_data };
    });
  }

  function patchStep(value: Record<string, unknown>, removeFields: string[] = []) {
    setDirty(true);
    setDraft((current) => {
      const nextStep = { ...objectValue(current.step_data[String(step)]), ...value };
      for (const field of removeFields) delete nextStep[field];
      return {
        ...current,
        ...(step === 3 ? { drawdown_result: {} } : {}),
        ...(step === 8 ? { risk_result: {} } : {}),
        ...(step <= 7 ? { rule_result: {}, score_result: {} } : {}),
        step_data: { ...current.step_data, [String(step)]: nextStep },
      };
    });
  }

  async function persist(options?: { navigate?: boolean }) {
    if (!draft.instrument.trim()) throw new Error("请先在第1步填写分析品种。 ");
    const order = [draft.parent_timeframe, draft.primary_timeframe, draft.child_timeframe].map((value) => timeframes.indexOf(value));
    if (order.some((value) => value < 0) || !(order[0] < order[1] && order[1] < order[2])) throw new Error("上一级、当前级和下一级周期顺序无效。 ");
    const saved = await saveWorkbenchAnalysis(createClient(), analysisId, draft);
    setAnalysisId(saved.id);
    // The image pre-save must not discard text edited while its request was in
    // flight. The snapshot on the server is still used for upload ownership.
    if (options?.navigate === false && currentDraft.current !== draft) return saved;
    setDraft(initialDraft(actorId, saved));
    setDirty(false);
    try {
      localStorage.removeItem(draftKey);
      setDraftStatus("已保存到服务器，本地暂存已清除。");
    } catch {
      setDraftStatus("已保存到服务器，但本机暂存无法清除；重新打开时请以服务器版本为准。");
    }
    if (options?.navigate !== false && (!analysisId || window.location.pathname === "/workbench/analysis/new")) router.replace(`/workbench/analysis/${saved.id}?step=${step}`);
    return saved;
  }

  async function save() {
    setPending(true); setError(""); setStatus("正在保存分析。");
    try { await persist(); setStatus("分析已保存。"); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "分析保存失败。"); setStatus(""); }
    finally { setPending(false); }
  }

  function go(next: number) {
    const bounded = Math.max(0, Math.min(10, next));
    setStep(bounded);
    const path = analysisId ? `/workbench/analysis/${analysisId}?step=${bounded}` : `/workbench/analysis/new?step=${bounded}`;
    window.history.replaceState(null, "", path);
  }

  function runDrawdown() {
    const result = calculateMaxDrawdown(String(currentData.equity_curve || ""), Boolean(currentData.same_degree_refresh), Boolean(currentData.segment_complete));
    patchDraft({ drawdown_result: result });
  }

  function runRisk() {
    const keys = ["equity", "risk_percent", "entry", "stop", "target", "contract_multiplier", "lot_size", "fees"];
    const defaults: Record<string, number> = { equity: 100000, risk_percent: 1, contract_multiplier: 1, lot_size: 1, fees: 0 };
    const values = Object.fromEntries(keys.map((key) => {
      const value = currentData[key] ?? defaults[key];
      return [key, value === "" || value == null ? NaN : Number(value)];
    }));
    patchDraft({ risk_result: calculateRisk(values) });
  }

  function runRules() {
    const pattern = objectValue(draft.step_data["5"]).pattern;
    if (pattern !== "impulse") {
      patchDraft({ rule_result: { calculation_version: 2, status: "not_checked", error: pattern === "leading_diagonal" || pattern === "ending_diagonal" ? "楔形专用规则尚未实现，不能使用普通推动浪规则判断。" : "请先在第5步选择驱动结构候选。" }, score_result: {} });
      return;
    }
    const keys = ["w1_start", "w1_end", "w2_end", "w3_end", "w4_end", "w5_end"];
    const values = Object.fromEntries(keys.map((key) => [key, currentData[key] === "" || currentData[key] == null ? NaN : Number(currentData[key])]));
    const result = evaluateImpulse(values, currentData.direction === "down" ? "down" : "up");
    patchDraft({ rule_result: { ...result, calculation_version: 2 }, score_result: {} });
  }

  async function startAi() {
    if (pending || visionBusy) return;
    setPending(true); setError(""); setStatus("正在保存并提交 AI 候选分析。");
    try {
      const original = unresolvedAiRequest.current?.owner === actorId ? unresolvedAiRequest.current : null;
      const imageIds = original ? [] : normalizeVisionImageIds(currentData.vision_image_ids);
      if (!original && imageIds.length && (!visionReady?.ready || visionReady.context !== visionContext)) throw new Error("请先核实本步骤截图或明确清除；截图加载失败时不会静默改为文字分析。");
      if (!original && chartState && chartState.status !== "valid") {
        throw new Error(chartState.status === "inactive" ? "绘图行情属于其他或未确认标的／周期，已停用。请重新导入并核对，或明确清除后继续文字分析。" : "已有绘图行情格式无效。请重新导入或明确清除后再启动 AI。");
      }
      const mode = original?.mode ?? aiMode;
      const verifyManagedActor = async () => {
        if (mode !== "managed") return;
        const { data, error: authError } = await createClient().auth.getUser();
        if (authError || data.user?.id !== actorId) throw new Error("登录账号已变化或退出，请返回当前账号的分析页后重新核实平台额度。");
      };
      await verifyManagedActor();
      const saved = original ? { id: original.analysisId } : await persist();
      const attempt = original ?? { owner: actorId, analysisId: saved.id, step, scope: knowledgeScope, mode, requestId: crypto.randomUUID(), ...(imageIds.length ? { vision: { imageIds, instrument: draft.instrument, timeframe: draft.primary_timeframe } } : {}) };
      await verifyManagedActor();
      unresolvedAiRequest.current = attempt;
      const response = await submitAiRun(`/api/ai/analyses/${attempt.analysisId}/ai-run`, attempt.step, attempt.scope, fetch, { mode: attempt.mode, clientRequestId: attempt.requestId, vision: attempt.vision });
      const payload = await response.json().catch(() => ({})) as { error?: string; job?: { id: string; status: string } };
      await verifyManagedActor();
      if (!response.ok || !payload.job) {
        if ([400, 401, 403, 404, 409, 429].includes(response.status) || ["managed_ai_disabled", "managed_ai_not_configured", "managed_ai_configuration_required"].includes(payload.error || "")) unresolvedAiRequest.current = null;
        throw new Error(payload.error === "ai_connection_required" ? "请先在 AI 控制中心添加并选择一个模型。" : visionFailureMessage(payload.error) || payload.error || "AI 任务提交失败。");
      }
      unresolvedAiRequest.current = null;
      setAiJob(payload.job); setStatus("AI 任务已进入服务器队列，将经过知识检索和规则闸门。");
    } catch (cause) { setError(`${cause instanceof Error ? cause.message : "AI 任务提交失败。"}${unresolvedAiRequest.current ? " 结果待核实；再次点击只会核对同一原请求，不重复扣额。" : ""}`); setStatus(""); }
    finally { setPending(false); }
  }

  async function refreshAi() {
    if (!aiJob) return;
    setPending(true); setError("");
    try {
      const response = await fetch(`/api/ai/jobs/${aiJob.id}`, { cache: "no-store" });
      const payload = await response.json() as { error?: string; job?: typeof aiJob };
      if (!response.ok || !payload.job) throw new Error(payload.error || "AI 状态读取失败。");
      setAiJob(payload.job);
      setStatus("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "AI 状态读取失败。"); }
    finally { setPending(false); }
  }

  async function createReview() {
    setPending(true); setError("");
    try { const saved = await persist(); const entryId = await createReviewFromAnalysis(createClient(), saved); router.push(`/workbench/entries/${entryId}`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "复盘记录创建失败。"); setPending(false); }
  }

  const notes = String(currentData.notes || "");
  // Preserve historical data, but do not certify results produced by the old
  // checker (including incorrect diagonal checks) until the user reruns it.
  const ruleResult = draft.rule_result.calculation_version === 2 ? draft.rule_result : {};
  const legacyRules = Object.keys(draft.rule_result).length > 0 && draft.rule_result.calculation_version !== 2;
  const ruleStatus = ({ valid: "已通过已实现规则", eliminated: "未通过规则", invalid_input: "输入无效", not_checked: "尚未检查" } as Record<string, string>)[String(ruleResult.status)] || "尚未检查";
  const calculationErrors = [ruleResult.error, draft.drawdown_result.error, draft.risk_result.error].filter(Boolean);
  const aiOutput = objectValue(aiJob?.output_payload);
  const safeSummary = (aiOutput.source_visibility === undefined && aiOutput.schema_version === undefined)
    || hasPublicAnalysisContract(aiOutput);
  const publicCitations = (aiOutput.source_visibility === undefined || aiOutput.source_visibility === "public_books")
    && (aiOutput.schema_version === undefined || hasPublicAnalysisContract(aiOutput));
  const aiSummary = [
    ["品种", aiOutput.instrument], ["周期", aiOutput.timeframe], ["分析级别", aiOutput.analysis_level],
    ["当前结构", aiOutput.current_pattern], ["当前子浪", aiOutput.current_subwave],
  ].filter(([label, value]) => safeSummary && isPublicAnalysisText(value,
    // The public DTO permits longer structure/image observations. Keep the
    // same privacy guard; short metadata and legacy output retain their limit.
    label === "当前结构" && hasPublicAnalysisContract(aiOutput) ? 2_000 : 180,
  )) as Array<[string, string]>;
  const hasValue = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== "" && value !== "unknown";
  const stepProgress = (index: number) => {
    const value = objectValue(draft.step_data[String(index)]);
    const started = Object.values(value).some(hasValue);
    const complete = index === 0 ? Boolean(draft.market.trim() && draft.instrument.trim())
      : index === 1 ? Boolean(draft.parent_timeframe && draft.primary_timeframe && draft.child_timeframe && draft.holding_style)
      : index === 2 ? hasValue(value.mode) && hasValue(value.degree)
      : index === 3 ? hasValue(value.equity_curve) && hasValue(draft.drawdown_result.max_drawdown)
      : index === 4 || index === 5 ? hasValue(value.pattern)
      : index === 6 ? ["valid", "eliminated"].includes(String(ruleResult.status))
      : index === 7 ? hasValue(value.primary)
      : index === 8 ? hasValue(draft.risk_result.max_loss) && hasValue(draft.risk_result.max_position)
      : index === 9 ? hasValue(value.entry_condition) && hasValue(value.invalidation)
      : hasValue(value.actual_result) && hasValue(value.lessons);
    return complete ? "已完成" : started ? "已填写" : "未填写";
  };
  return (
    <div className="grid gap-6">
      <nav className="flex gap-2 overflow-x-auto pb-2" aria-label="分析步骤">{steps.map((label, index) => { const progress = stepProgress(index); return <button key={label} type="button" onClick={() => go(index)} aria-current={step === index ? "step" : undefined} aria-label={`第 ${index + 1} 步：${label}，${step === index ? "进行中" : progress}`} className={`grid min-w-28 gap-1 rounded-lg border px-3 py-2 text-left ${step === index ? "border-primary bg-primary text-primary-foreground" : progress === "已完成" ? "border-primary/35 bg-surface text-foreground" : "bg-surface text-muted-foreground"}`}><span className="flex items-center justify-between gap-2 text-xs"><span>第 {index + 1} 步</span><span>{step === index ? "进行中" : progress}</span></span><span className="text-sm font-semibold">{label}</span></button>; })}</nav>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="grid gap-6 rounded-xl border bg-surface p-5 md:p-7">
          <header className="grid gap-2"><div className="flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm font-semibold text-primary"><SiteGlyph kind="analysis" size={20} className="shrink-0" />第 {step + 1} 步 · 共 {steps.length} 步</p><p className="text-xs text-muted-foreground" role="status">{draftStatus}</p></div><h1 className="text-3xl font-semibold tracking-[-0.035em]">{steps[step]}</h1><p className="text-sm leading-6 text-muted-foreground">{stepHints[step]}</p></header>
          {step === 0 ? <div className="grid gap-5 sm:grid-cols-2"><Field><Label htmlFor="analysis-market">市场分类</Label><Input id="analysis-market" value={draft.market} onChange={(event) => patchDraft({ market: event.target.value })} maxLength={80} /></Field><Field><Label htmlFor="analysis-instrument">分析品种</Label><Input id="analysis-instrument" value={draft.instrument} onChange={(event) => patchDraft({ instrument: event.target.value })} required maxLength={80} placeholder="BINANCE:BTCUSDT" /></Field></div> : null}
          {step === 1 ? <div className="grid gap-5 sm:grid-cols-2"><Field><Label htmlFor="analysis-parent">上一级周期</Label><select id="analysis-parent" className={selectClass} value={draft.parent_timeframe} onChange={(event) => patchDraft({ parent_timeframe: event.target.value })}>{timeframes.map((item) => <option key={item}>{item}</option>)}</select></Field><Field><Label htmlFor="analysis-primary">当前分析周期</Label><select id="analysis-primary" className={selectClass} value={draft.primary_timeframe} onChange={(event) => patchDraft({ primary_timeframe: event.target.value })}>{timeframes.map((item) => <option key={item}>{item}</option>)}</select></Field><Field><Label htmlFor="analysis-child">下一级周期</Label><select id="analysis-child" className={selectClass} value={draft.child_timeframe} onChange={(event) => patchDraft({ child_timeframe: event.target.value })}>{timeframes.map((item) => <option key={item}>{item}</option>)}</select></Field><Field><Label htmlFor="analysis-style">持有风格</Label><select id="analysis-style" className={selectClass} value={draft.holding_style} onChange={(event) => patchDraft({ holding_style: event.target.value })}>{["长线", "波段", "中线", "日内", "超短"].map((item) => <option key={item}>{item}</option>)}</select></Field></div> : null}
          {step === 2 ? <div className="grid gap-5 sm:grid-cols-2"><Field><Label htmlFor="analysis-mode">当前模式</Label><select id="analysis-mode" className={selectClass} value={String(currentData.mode || "unknown")} onChange={(event) => patchStep({ mode: event.target.value })}><option value="unknown">待确认</option><option value="motive">驱动</option><option value="corrective">调整</option></select></Field><Field><Label htmlFor="analysis-degree">当前浪级判断</Label><Input id="analysis-degree" value={String(currentData.degree || "")} onChange={(event) => patchStep({ degree: event.target.value })} placeholder="例如：分钟级浪3" /></Field></div> : null}
          {step === 3 ? <div className="grid gap-5"><Field><Label htmlFor="analysis-curve">价格或权益序列</Label><Textarea id="analysis-curve" value={String(currentData.equity_curve || "")} onChange={(event) => patchStep({ equity_curve: event.target.value })} placeholder="100, 112, 108, 125, 117" /></Field><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={Boolean(currentData.same_degree_refresh)} onChange={(event) => patchStep({ same_degree_refresh: event.target.checked })} />同级别波段刷新</label><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={Boolean(currentData.segment_complete)} onChange={(event) => patchStep({ segment_complete: event.target.checked })} />内部浪型已完成</label><Button type="button" className="w-fit" onClick={runDrawdown}>测量最大回撤</Button></div> : null}
          {step === 4 ? <Field><Label htmlFor="analysis-correction">调整结构候选</Label><select id="analysis-correction" className={selectClass} value={String(currentData.pattern || "unknown")} onChange={(event) => patchStep({ pattern: event.target.value })}><option value="unknown">待确认</option><option value="zigzag">锯齿</option><option value="flat">平台</option><option value="triangle">三角</option><option value="combination">联合形</option></select></Field> : null}
          {step === 5 ? <Field><Label htmlFor="analysis-motive">驱动结构候选</Label><select id="analysis-motive" className={selectClass} value={String(currentData.pattern || "unknown")} onChange={(event) => patchStep({ pattern: event.target.value })}><option value="unknown">待确认</option><option value="impulse">普通推动浪</option><option value="leading_diagonal">引导楔形</option><option value="ending_diagonal">终结楔形</option></select></Field> : null}
          {step === 6 ? <div className="grid gap-5 sm:grid-cols-2"><Field><Label htmlFor="rule-direction">方向</Label><select id="rule-direction" className={selectClass} value={String(currentData.direction || "up")} onChange={(event) => patchStep({ direction: event.target.value })}><option value="up">上涨</option><option value="down">下跌</option></select></Field>{[["w1_start","浪1起点",100],["w1_end","浪1终点",120],["w2_end","浪2终点",110],["w3_end","浪3终点",160],["w4_end","浪4终点",140],["w5_end","浪5终点",175]].map(([key,label,fallback]) => <Field key={String(key)}><Label htmlFor={`rule-${key}`}>{label}</Label><Input id={`rule-${key}`} type="number" step="any" placeholder={String(fallback)} value={String(currentData[String(key)] ?? "")} onChange={(event) => patchStep({ [String(key)]: event.target.value })} /></Field>)}<Button type="button" className="w-fit" onClick={runRules}>执行硬规则检查</Button></div> : null}
          {step === 7 ? <div className="grid gap-5">{[["primary","首选方案"],["alternative_a","备选方案 A"],["alternative_b","备选方案 B"]].map(([key,label]) => <Field key={key}><Label htmlFor={`scenario-${key}`}>{label}</Label><Textarea id={`scenario-${key}`} value={String(currentData[key] || "")} onChange={(event) => patchStep({ [key]: event.target.value })} placeholder="写明成立、确认、失效和目标区" /></Field>)}</div> : null}
          {step === 8 ? <div className="grid gap-5 sm:grid-cols-2">{[["equity","账户权益",100000],["risk_percent","单笔风险百分比",1],["entry","计划入场价",""],["stop","交易止损价",""],["target","目标价",""],["contract_multiplier","合约乘数",1],["lot_size","最小交易单位",1],["fees","单单位费用",0]].map(([key,label,fallback]) => <Field key={String(key)}><Label htmlFor={`risk-${key}`}>{label}</Label><Input id={`risk-${key}`} type="number" step="any" value={String(currentData[String(key)] ?? fallback)} onChange={(event) => patchStep({ [String(key)]: event.target.value })} /></Field>)}<Button type="button" className="w-fit" onClick={runRisk}>计算风险收益</Button></div> : null}
          {step === 9 ? <div className="grid gap-5"><Field><Label htmlFor="execution-status">执行状态</Label><select id="execution-status" className={selectClass} value={draft.execution_status} onChange={(event) => patchDraft({ execution_status: event.target.value as WorkbenchAnalysisDraft["execution_status"] })}><option value="draft">草稿</option><option value="waiting">等待条件</option><option value="ready">可以执行</option><option value="executed">已执行</option><option value="closed">已结束</option></select></Field><Field><Label htmlFor="entry-condition">入场条件</Label><Textarea id="entry-condition" value={String(currentData.entry_condition || "")} onChange={(event) => patchStep({ entry_condition: event.target.value })} /></Field><Field><Label htmlFor="invalidation">结构失效条件</Label><Textarea id="invalidation" value={String(currentData.invalidation || "")} onChange={(event) => patchStep({ invalidation: event.target.value })} /></Field></div> : null}
          {step === 10 ? <div className="grid gap-5"><Field><Label htmlFor="actual-result">实际走势与执行结果</Label><Textarea id="actual-result" value={String(currentData.actual_result || "")} onChange={(event) => patchStep({ actual_result: event.target.value })} /></Field><Field><Label htmlFor="lessons">经验与改进</Label><Textarea id="lessons" value={String(currentData.lessons || "")} onChange={(event) => patchStep({ lessons: event.target.value })} /></Field><Button type="button" variant="secondary" className="w-fit" disabled={pending} onClick={() => void createReview()}>生成完整私人复盘记录</Button></div> : null}
          <Field><Label htmlFor="analysis-notes">分析记录</Label><Textarea id="analysis-notes" rows={8} value={notes} onChange={(event) => patchStep({ notes: event.target.value })} placeholder="记录判断、证据、未知项和下一步确认条件" /></Field>
          {step >= 2 && step <= 7 ? <div className="grid gap-3 rounded-xl bg-muted p-4">
            <WaveVisionInput key={`${actorId}:${step}`} actorId={actorId} analysisId={analysisId} step={step} instrument={draft.instrument} timeframe={draft.primary_timeframe} value={currentData.vision_image_ids} ensureAnalysis={() => persist({ navigate: false })} onChange={(vision_image_ids) => vision_image_ids.length ? patchStep({ vision_image_ids }) : patchStep({}, ["vision_image_ids"])} onBusyChange={setVisionBusy} onReadyChange={(ready) => setVisionReady({ context: visionContext, ready })} disabled={pending} />
            <WaveChartInput key={`${actorId}:${analysisId || "new"}:${step}`} value={currentData.chart_data} instrument={draft.instrument} timeframe={draft.primary_timeframe} inactive={chartState?.step === step && chartState.status === "inactive"} onChange={(chart_data) => chart_data ? patchStep({ chart_data, chart_context: { schema_version: "wavekb-chart-context-v1", instrument: draft.instrument, timeframe: draft.primary_timeframe } }) : patchStep({}, ["chart_data", "chart_context"])} disabled={pending || visionBusy} />
            {earlierChart ? <div className="grid gap-2 rounded-lg border bg-background p-3 text-sm">
              <p role="status" className="leading-6">{earlierChart.status === "invalid" ? `第 ${earlierChart.step + 1} 步已有行情格式无效；不会退回更早的数据。请重新导入，或到该步骤清除。` : earlierChart.status === "inactive" ? `第 ${earlierChart.step + 1} 步行情属于其他或未确认标的／周期，已停用。保留草稿数据；请重新导入并核对，不会退回更早的数据。` : `本步骤未单独提供行情；AI 将沿用第 ${earlierChart.step + 1} 步的 ${earlierChart.count} 根用户输入 K 线。后续步骤的行情不会参与本次分析。`}</p>
              <Button type="button" variant="secondary" className="w-fit" onClick={() => go(earlierChart.step)}>查看第 {earlierChart.step + 1} 步绘图输入</Button>
            </div> : null}
            <ManagedAiModeSelector key={actorId} actorId={actorId} value={aiMode} onChange={(mode) => setAiModeSelection({ owner: actorId, mode })} disabled={pending || visionBusy} />
            <KnowledgeScopeSelector value={knowledgeScope} onChange={setKnowledgeScope} disabled={pending || visionBusy} />
            <Button type="button" className="w-fit" disabled={pending || visionBusy} onClick={() => void startAi()}>启动 AI 候选分析</Button>
            <p className="text-xs leading-5 text-muted-foreground">{aiMode === "managed" ? "使用 Hermes 云端研究，服务器核实有效 VIP 与每日额度；书籍及补充理论按当前范围与检索结果采用。" : "使用 AI 控制中心选定的自带 Key，不扣会员每日额度，也不读取 Hermes 私有补充资料。"}知识检索和硬规则闸门仍由服务器处理。</p>
            {aiJob ? <div className="grid gap-2 text-sm">
              <p>任务状态：<strong>{aiJob.status}</strong></p>
              <Button type="button" variant="secondary" size="small" className="w-fit" disabled={pending} onClick={() => void refreshAi()}>刷新 AI 状态</Button>
              {aiJob.output_payload ? <>
                {aiSummary.length ? <section className="grid min-w-0 gap-2 rounded-lg bg-background p-3" aria-label="AI 分析摘要">{aiSummary.map(([label, value]) => <p className="break-words" key={label}><span className="text-muted-foreground">{label}：</span>{value}</p>)}</section> : null}
                <AnalysisBasis output={aiOutput} />
                {hasPublicAnalysisContract(aiOutput) ? <WaveAnalysisChart value={aiOutput.wave_chart} /> : null}
                {publicCitations ? <KnowledgeCitations citations={aiOutput.citations} jobKnowledgeVersion={aiJob.knowledge_version} outputKnowledgeVersion={aiOutput.knowledge_version} /> : null}
              </> : null}
              {aiJob.error_message || aiJob.error_code ? <FieldMessage>{visionFailureMessage(aiJob.error_code) || (isPublicAnalysisText(aiJob.error_message, 280) ? aiJob.error_message : "AI 任务暂时不可用，请稍后刷新状态。")}</FieldMessage> : null}
            </div> : null}
          </div> : null}
          {error ? <FieldMessage role="alert">{error}</FieldMessage> : null}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-5"><Button type="button" variant="secondary" disabled={step === 0 || visionBusy} onClick={() => go(step - 1)}>上一步</Button><div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" disabled={pending || visionBusy} onClick={() => void save()}>{pending || visionBusy ? "正在处理" : "保存分析"}</Button>{step < 10 ? <Button type="button" disabled={visionBusy} onClick={() => go(step + 1)}>下一步</Button> : null}</div></footer>
        </section>
        <aside className="grid h-fit gap-4 rounded-xl border bg-surface p-5 lg:sticky lg:top-20"><h2 className="font-semibold">实时结果</h2>{[["硬规则", ruleStatus],["结构置信评分", "未评分"],["交易适宜度", "未评分"],["最大回撤", draft.drawdown_result.max_drawdown ?? "尚未测量"],["最大回撤比例", draft.drawdown_result.max_drawdown_percent == null ? "尚未测量" : `${draft.drawdown_result.max_drawdown_percent}%`],["最大亏损", draft.risk_result.max_loss ?? "尚未计算"],["仓位上限", draft.risk_result.max_position ?? "尚未计算"],["盈亏比", draft.risk_result.reward_risk ?? "尚未计算"]].map(([label,value]) => <div key={String(label)} className="flex items-center justify-between gap-3 border-t pt-3 text-sm"><span className="text-muted-foreground">{String(label)}</span><strong>{String(value)}</strong></div>)}{legacyRules ? <p role="status" className="text-xs text-muted-foreground">历史规则结果需要重新检查。</p> : null}{calculationErrors.map((message, index) => <FieldMessage key={index} role="alert">{String(message)}</FieldMessage>)}{Array.isArray(ruleResult.checks) ? <ul className="grid gap-2 text-xs">{ruleResult.checks.map((check, index) => { const item = objectValue(check); return <li key={index}><span className="font-semibold">{item.passed ? "通过：" : "未通过："}</span><span>{String(item.message)}</span></li>; })}</ul> : null}<p className="text-xs leading-5 text-muted-foreground">评分方法尚未实现；规则检查仅覆盖已实现条件，不代表完整浪型确认或交易建议。</p>{status ? <p className="rounded-lg bg-muted p-3 text-xs leading-5 text-muted-foreground" role="status">{status}</p> : null}<Link className="text-sm font-semibold text-primary hover:underline" href="/knowledge/unit-ewp-method-alternative-count-scorecard">打开补充方法页</Link></aside>
      </div>
    </div>
  );
}
