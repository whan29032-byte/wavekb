export const BOARDS = {
  case_submission: {
    title: "提交案例",
    description: "分享行情图、浪型标注与案例分析。",
  },
  idea_sharing: {
    title: "思路分享",
    description: "分享理论理解、判断思路与复盘总结。",
  },
  video_sharing: {
    title: "视频分享",
    description: "同步和分享 YouTube 等视频内容，与行情分析板块分开。",
  },
  public_viewpoint: {
    title: "公开观点",
    description: "发布可讨论、可追踪并可在个人主页沉淀的市场观点。",
  },
  question_answers: {
    title: "问题解答",
    description: "把一个明确的波浪问题交给社区，收到基于规则和证据的回答。",
  },
  review_answers: {
    title: "复盘解答",
    description: "围绕已完成的复盘核验计数、规则和执行偏差。",
  },
} as const;

export type BoardSlug = keyof typeof BOARDS;
export const BOARD_SLUGS = Object.keys(BOARDS) as BoardSlug[];

export type ExternalKind = "youtube" | "x" | null;

export type ExternalReference = {
  id?: string;
  url: string;
  kind: Exclude<ExternalKind, null>;
  sort_order: number;
};

export const TIMELINE_NODE_KINDS = [
  "published", "update", "confirmed", "invalidated", "trade_started",
  "position_added", "position_reduced", "stop_updated", "target_hit",
  "stop_hit", "trade_closed", "review",
] as const;

export type TimelineNodeKind = typeof TIMELINE_NODE_KINDS[number];

export type PublicProfile = {
  id: string;
  public_uid: number | null;
  display_name: string;
  avatar_url: string | null;
  role: string;
  display_title?: string;
  nameplate_style?: "classic" | "blackgold" | "platinum" | "purplegold" | "rainbow" | "newyear" | string;
};

export type MemberProfile = PublicProfile & {
  bio: string;
  markets?: string[];
  timeframes?: string[];
  display_title: string;
  nameplate_style: "classic" | "blackgold" | "platinum" | "purplegold" | "rainbow" | "newyear";
  cover_url: string | null;
  cover_style: "chart-dark" | "wave-blue" | "paper" | "midnight";
  created_at?: string;
};

export type EditableMemberProfile = MemberProfile & {
  markets: string[];
  timeframes: string[];
  created_at: string;
};

export type MemberProfileInput = {
  displayName: string;
  bio: string;
  markets: string[];
  timeframes: string[];
  coverStyle: string;
};

export type MemberProfileValidation = {
  ok: boolean;
  fields: Partial<Record<"displayName" | "bio" | "markets" | "timeframes" | "coverStyle", string>>;
  value: {
    displayName: string;
    bio: string;
    markets: string[];
    timeframes: string[];
    coverStyle: EditableMemberProfile["cover_style"];
  };
};

export type FriendshipConnection = {
  friendship_id: string;
  status: "pending" | "accepted" | "declined";
  direction: "incoming" | "outgoing";
  other_id: string;
  public_uid?: number | null;
  display_name?: string;
  avatar_url?: string | null;
  bio?: string;
  role?: string;
  display_title?: string;
  nameplate_style?: string;
};

export type DirectConversation = {
  conversation_id: string;
  other_id: string;
  public_uid: number | null;
  display_name: string;
  avatar_url: string | null;
  display_title: string;
  nameplate_style: string;
  last_message: string | null;
  last_message_at: string | null;
  unread_count?: number;
};

export type DirectMessage = {
  id: number;
  sender_id: string;
  body: string;
  created_at: string;
  display_name: string;
  public_uid: number | null;
  avatar_url: string | null;
};

export type ChatSticker = {
  id: string;
  owner_id: string;
  storage_path: string;
  label: string;
  mime_type: "image/png" | "image/jpeg" | "image/gif" | "image/webp";
  created_at: string;
};

export type PostImage = {
  id: string;
  storage_path: string;
  sort_order: number;
  caption?: string;
};

export type ResearchTimelineImage = {
  id: string;
  storage_path: string;
  sort_order: number;
  caption?: string;
};

export type ResearchTimelineNode = {
  id: string;
  subject_type: "post" | "private_entry";
  post_id: string | null;
  private_entry_id: string | null;
  author_id: string;
  kind: TimelineNodeKind;
  body: string;
  created_at: string;
  research_timeline_images: ResearchTimelineImage[];
  profiles: PublicProfile | null;
};

export type CommunityPost = {
  id: string;
  board: BoardSlug;
  title: string;
  body: string;
  author_id: string;
  status: "draft" | "published" | "hidden";
  created_at: string;
  updated_at: string;
  external_url: string | null;
  external_kind: ExternalKind;
  chart_package: Record<string, unknown> | null;
  comments_enabled: boolean;
  post_images: PostImage[];
  external_references: ExternalReference[];
  timeline_nodes: ResearchTimelineNode[];
  profiles: PublicProfile | null;
  view_count?: number;
  like_count?: number;
  liked_by_me?: boolean;
};

export type PostCommentImage = {
  id: string;
  storage_path: string;
  sort_order: number;
};

export type PostComment = {
  id: string;
  post_id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  status: "visible" | "deleted_by_author" | "hidden_by_admin";
  created_at: string;
  updated_at: string;
  profiles: PublicProfile | null;
  images?: PostCommentImage[];
};

export type PrivateEntryKind = "review" | "journal" | "draft";

export type PrivateEntryReviewData = {
  editor_mode?: "simple" | "professional";
  outcome?: "" | "win" | "loss" | "breakeven" | "cancelled";
  count_result?: "" | "correct" | "alternate" | "invalid";
  rule_compliance?: "" | "yes" | "no" | "unclear";
  execution_score?: number | null;
  lesson?: string;
  pattern?: string;
  position?: string;
  direction?: string;
  tradingview?: Record<string, unknown> | null;
  [key: string]: unknown;
};

export type PrivateEntryImage = {
  id: string;
  entry_id: string;
  owner_id: string;
  storage_path: string;
  sort_order: number;
  created_at: string;
  signed_url?: string;
};

export type PrivateEntry = {
  id: string;
  owner_id: string;
  kind: PrivateEntryKind;
  title: string;
  body: string;
  instrument: string;
  market: string;
  timeframe: string;
  tags: string[];
  knowledge_ids: string[];
  workbench_analysis_id: string | null;
  review_data: PrivateEntryReviewData;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  private_entry_images: PrivateEntryImage[];
};

export type PrivateEntryInput = {
  kind: string;
  title: string;
  body: string;
  instrument: string;
  market: string;
  timeframe: string;
  tags: string[];
  knowledgeIds: string[];
  reviewData: PrivateEntryReviewData;
};

export type WorkbenchAnalysisStep = Record<string, unknown> & {
  /** Private image references only; never file bytes or signed preview URLs. */
  vision_image_ids?: string[];
};

export type WorkbenchAnalysis = {
  id: string;
  owner_id: string;
  schema_version: string;
  input_source: "manual" | "image_recognition" | "market_api";
  instrument: string;
  market: string;
  primary_timeframe: string;
  parent_timeframe: string;
  child_timeframe: string;
  holding_style: string;
  step_data: Record<string, WorkbenchAnalysisStep>;
  rule_result: Record<string, unknown>;
  score_result: Record<string, unknown>;
  risk_result: Record<string, unknown>;
  drawdown_result: Record<string, unknown>;
  execution_status: "draft" | "waiting" | "ready" | "executed" | "closed";
  created_at: string;
  updated_at: string;
};

export type PrivateEntryValidation = {
  ok: boolean;
  fields: Partial<Record<"kind" | "title" | "body" | "instrument" | "market" | "timeframe" | "tags" | "knowledgeIds", string>>;
  value: {
    kind: PrivateEntryKind | null;
    title: string;
    body: string;
    instrument: string;
    market: string;
    timeframe: string;
    tags: string[];
    knowledgeIds: string[];
    reviewData: PrivateEntryReviewData;
  };
};

export type MentorOffer = {
  id: string;
  mentor_id?: string;
  name: string;
  description: string;
  image_url: string | null;
  price_cents: number;
  currency: string;
  duration_days: number;
  weekly_questions: number;
  active: boolean;
  sort_order?: number;
  created_at?: string;
  updated_at?: string;
};

export type MentorCatalogItem = {
  mentor_id: string;
  display_name: string;
  headline: string;
  bio: string;
  avatar_url: string | null;
  specialties: string[];
  credentials: string[];
  languages: string[];
  verification_label: string;
  offers: MentorOffer[];
};

export type MentorAccess = {
  entitlement_id: string;
  mentor_id: string;
  mentor_name: string;
  mentor_avatar_url: string | null;
  thread_id: string;
  status: "active" | "expired" | "completion_requested" | "completed" | "disputed" | "revoked" | "refunded";
  weekly_question_limit: number;
  questions_used: number;
  starts_at: string;
  ends_at: string;
  completion_requested_at?: string | null;
  completion_request_note?: string;
  completion_responded_at?: string | null;
  completion_response_note?: string;
};

export type MentorPaymentMethod = {
  id: string;
  mentor_id?: string;
  kind: "alipay" | "wechat" | "bank" | "binance" | "crypto" | "other";
  label: string;
  account_name: string;
  account_value: string;
  network: string;
  instructions: string;
  active?: boolean;
  sort_order?: number;
  created_at?: string;
  updated_at?: string;
};

export const MENTOR_USDT_NETWORKS = ["TRC20", "BEP20"] as const;
export type MentorUsdtNetwork = typeof MENTOR_USDT_NETWORKS[number];
export type MentorUsdtPaymentMethod = MentorPaymentMethod & {
  kind: "crypto";
  network: MentorUsdtNetwork;
};

export type MentorUsdtAddressInput = {
  mentorId: string;
  network: MentorUsdtNetwork;
  address: string | null;
  expectedMethodId: string | null;
};

export function normalizeMentorUsdtAddress(network: MentorUsdtNetwork, address: string): string | null {
  const value = address.trim();
  if (network === "TRC20") return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value) ? value : null;
  if (network === "BEP20" && /^0x[0-9a-f]{40}$/i.test(value) && !/^0x0{40}$/i.test(value)) return value.toLowerCase();
  return null;
}

export function isActiveMentorUsdtMethod(method: MentorPaymentMethod): method is MentorUsdtPaymentMethod {
  if (method.active === false || method.kind !== "crypto" || (method.network !== "TRC20" && method.network !== "BEP20")) return false;
  return method.label === `USDT ${method.network}`
    && normalizeMentorUsdtAddress(method.network, method.account_value) === method.account_value;
}

export type MentorThread = {
  thread_id: string;
  mentor_id: string;
  mentor_name: string;
  mentor_avatar_url: string | null;
  student_id: string;
  status: MentorAccess["status"];
  weekly_question_limit: number;
  questions_used: number;
  starts_at: string;
  ends_at: string;
  completion_requested_at?: string | null;
  completion_request_note?: string;
  completion_responded_at?: string | null;
  completion_response_note?: string;
};

export type MentorMessage = {
  id: number;
  sender_id: string;
  body: string;
  message_kind: "question" | "reply" | "system";
  created_at: string;
};

export type MentorProfileSettings = {
  id: string;
  owner_id: string;
  display_name: string;
  headline: string;
  bio: string;
  avatar_url: string | null;
  specialties: string[];
  credentials: string[];
  languages: string[];
  verification_label: string;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type MentorSettings = {
  profile: MentorProfileSettings;
  offers: MentorOffer[];
  payment_methods: MentorPaymentMethod[];
};

export type MentorStudent = {
  thread_id: string;
  student_id: string;
  public_uid: number | null;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  display_title: string;
  nameplate_style: string;
  access_status: MentorAccess["status"];
  last_message: string | null;
  last_message_at: string | null;
};

export type MentorPaymentClaim = {
  claim_id: string;
  order_id: string;
  buyer_id: string;
  public_uid: number | null;
  display_name: string;
  avatar_url: string | null;
  offer_name: string;
  amount_cents: number;
  currency: string;
  payment_label: string | null;
  buyer_note: string;
  status: "submitted" | "confirmed" | "rejected" | "cancelled";
  submitted_at: string;
};

export type RewardProduct = {
  id: string;
  name: string;
  summary: string;
  description: string;
  image_url: string | null;
  category: "identity" | "digital" | "service" | "physical";
  product_type: "digital" | "nameplate" | "title" | "service" | "physical";
  price_points: number;
  stock: number;
  metadata: Record<string, unknown>;
  active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
};

export type NameplateEntitlement = {
  id: string;
  product_id: string;
  product_name: string;
  style: MemberProfile["nameplate_style"];
  starts_at: string;
  expires_at: string;
  equipped: boolean;
  source: "redeemed" | "admin_grant";
};

export type RewardLedgerEntry = {
  id: number;
  action_key: string;
  points: number;
  balance_after: number;
  note: string;
  created_at: string;
};

export type RewardCenter = {
  wallet: { balance: number; lifetime_earned: number };
  checked_today: boolean;
  streak: number;
  products: RewardProduct[];
  nameplates: NameplateEntitlement[];
  ledger: RewardLedgerEntry[];
};

export type RewardLeaderboardEntry = {
  rank_no: number;
  user_id: string;
  public_uid: number;
  display_name: string;
  avatar_url: string | null;
  display_title: string;
  nameplate_style: MemberProfile["nameplate_style"];
  balance: number;
  lifetime_earned: number;
};

export type RewardLotteryCampaign = {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  entry_cost_points: number;
  starts_at: string;
  ends_at: string;
  status: "draft" | "active" | "closed";
};

export type RewardLotteryPrize = {
  id: string;
  name: string;
  summary: string;
  image_url: string | null;
  probability_bps: number;
  stock_total: number;
  stock_remaining: number;
  fulfillment_type: "manual";
  reward_points: null;
};

export type RewardLotteryDraw = {
  draw_id: string;
  campaign_id: string;
  outcome: "won" | "miss";
  prize: RewardLotteryPrize | null;
  entry_cost_points: number;
  random_bucket: number;
  fulfillment_status: "not_required" | "pending" | "fulfilled";
  fulfillment_note: string;
  balance: number;
  created_at: string;
};

export type RewardLotteryState = {
  campaign: RewardLotteryCampaign;
  availability: "scheduled" | "open" | "ended";
  eligible: boolean;
  eligibility_reason: "account_ineligible" | "already_drawn" | "not_open" | "insufficient_balance" | "eligible";
  balance: number;
  effective_miss_probability_bps: number;
  prizes: RewardLotteryPrize[];
  draw: RewardLotteryDraw | null;
};

export type TradingLeaderboardEntry = {
  rank_no: number;
  user_id: string;
  public_uid: number;
  display_name: string;
  avatar_url: string | null;
  display_title: string;
  nameplate_style: MemberProfile["nameplate_style"];
  return_rate: number;
  current_equity_usdt: string;
  cumulative_profit_usdt: string;
  tracking_started_at: string;
  last_synced_at: string;
};

export type ExchangeConnection = {
  id: string;
  label: string;
  exchange: "binance";
  market: "usdm_futures";
  public_enabled: boolean;
  public_amounts_consented: boolean;
  status: "active" | "error" | "disabled";
  secret_mask: string;
  started_at: string;
  last_synced_at: string | null;
  last_error_code: string;
  consecutive_failures: number;
};

export type PostInput = {
  board: string;
  title: string;
  body: string;
  externalUrl?: string;
  externalUrls?: string[];
  imageCount?: number;
  mode?: "simple" | "professional";
};

export type PostValidation = {
  ok: boolean;
  fields: Partial<Record<"board" | "title" | "body" | "externalUrl", string>>;
  value: {
    board: BoardSlug | null;
    title: string;
    body: string;
    externalUrl: string;
    externalKind: ExternalKind;
    externalReferences: ExternalReference[];
  };
};

export const MAX_IMAGES = 9;
export const MAX_EXTERNAL_REFERENCES = 5;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
export const PROFILE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const COVER_STYLES = new Set<EditableMemberProfile["cover_style"]>(["chart-dark", "wave-blue", "paper", "midnight"]);
export const PRIVATE_ENTRY_KINDS = new Set<PrivateEntryKind>(["review", "journal", "draft"]);

export function isBoardSlug(value: string): value is BoardSlug {
  return Object.prototype.hasOwnProperty.call(BOARDS, value);
}

// Match external_media_kind and the URL limit in 202608210001_research_timelines_media.sql.
const youtubeReferencePatterns = [
  /^https:\/\/(www\.|m\.)?youtube\.com\/watch\?([^#]*&)?v=[A-Za-z0-9_-]{6,64}(&[^#]*)?(#.*)?$/,
  /^https:\/\/(www\.)?youtube\.com\/(shorts|embed)\/[A-Za-z0-9_-]{6,64}\/?([?#].*)?$/,
  /^https:\/\/youtu\.be\/[A-Za-z0-9_-]{6,64}\/?([?#].*)?$/,
  /^https:\/\/(www\.)?youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{6,64}\/?([?#].*)?$/,
];
const xReferencePattern = /^https:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\/[^/?#]+\/status\/[0-9]+\/?([?#].*)?$/;

export function parseExternalReference(rawUrl: string | undefined): {
  ok: boolean;
  url: string;
  kind: ExternalKind;
  error?: string;
} {
  const value = String(rawUrl ?? "").trim();
  if (!value) return { ok: true, url: "", kind: null };

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { ok: false, url: "", kind: null, error: "外部引用需要填写完整的 https 链接。" };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, url: "", kind: null, error: "外部引用只支持 https 链接。" };
  }

  const url = parsed.toString();
  if (url.length > 1000) {
    return { ok: false, url: "", kind: null, error: "媒体引用链接不能超过 1000 个字符。" };
  }
  if (youtubeReferencePatterns.some((pattern) => pattern.test(url))) {
    return { ok: true, url, kind: "youtube" };
  }
  if (xReferencePattern.test(url)) {
    return { ok: true, url, kind: "x" };
  }
  return { ok: false, url: "", kind: null, error: "目前只支持引用 YouTube 视频或 X 帖子。" };
}

export function parseExternalReferences(rawUrls: string[] | undefined): {
  ok: boolean;
  references: ExternalReference[];
  error?: string;
} {
  const values = (rawUrls ?? []).map((value) => String(value ?? "").trim()).filter(Boolean);
  if (values.length > MAX_EXTERNAL_REFERENCES) {
    return { ok: false, references: [], error: `每篇帖子最多添加 ${MAX_EXTERNAL_REFERENCES} 条媒体引用。` };
  }
  const references: ExternalReference[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const parsed = parseExternalReference(value);
    if (!parsed.ok || !parsed.kind) return { ok: false, references: [], error: parsed.error };
    if (seen.has(parsed.url)) continue;
    seen.add(parsed.url);
    references.push({ url: parsed.url, kind: parsed.kind, sort_order: references.length });
  }
  return { ok: true, references };
}

export function validatePost(input: PostInput): PostValidation {
  const fields: PostValidation["fields"] = {};
  const title = String(input.title ?? "").trim();
  const body = String(input.body ?? "").trim();
  const board = isBoardSlug(input.board) ? input.board : null;
  const titleLength = Array.from(title).length;
  const bodyLength = Array.from(body).length;

  if (!board) fields.board = "请选择有效板块。";
  if (titleLength < 5 || titleLength > 120) fields.title = "标题需要 5-120 个字符。";

  if (bodyLength < 20 || bodyLength > 20_000) {
    fields.body = "正文需要 20-20000 个字符。";
  }

  const external = parseExternalReferences(input.externalUrls ?? [input.externalUrl ?? ""]);
  if (!external.ok) fields.externalUrl = external.error;
  const firstExternal = external.references[0];

  return {
    ok: Object.keys(fields).length === 0,
    fields,
    value: {
      board,
      title,
      body,
      externalUrl: firstExternal?.url ?? "",
      externalKind: firstExternal?.kind ?? null,
      externalReferences: external.ok ? external.references : [],
    },
  };
}

export function validateImages(files: Iterable<Pick<File, "type" | "size">>): string | null {
  const items = Array.from(files);
  if (items.length > MAX_IMAGES) return "每篇帖子最多上传 9 张图片。";
  if (items.some((file) => !IMAGE_TYPES.has(file.type))) return "图片只支持 JPG、PNG 或 WebP。";
  if (items.some((file) => file.size > MAX_IMAGE_BYTES)) return "单张图片不能超过 10 MiB。";
  return null;
}

export function splitProfileTags(value: string): string[] {
  return [...new Set(String(value ?? "").split(/[、,，]/).map((item) => item.trim()).filter(Boolean))];
}

export function validateMemberProfile(input: MemberProfileInput): MemberProfileValidation {
  const fields: MemberProfileValidation["fields"] = {};
  const displayName = String(input.displayName ?? "").trim();
  const bio = String(input.bio ?? "").trim();
  const markets = [...new Set(input.markets.map((item) => String(item).trim()).filter(Boolean))];
  const timeframes = [...new Set(input.timeframes.map((item) => String(item).trim()).filter(Boolean))];
  const coverStyle = COVER_STYLES.has(input.coverStyle as EditableMemberProfile["cover_style"])
    ? input.coverStyle as EditableMemberProfile["cover_style"]
    : "chart-dark";
  if (displayName.length < 2 || displayName.length > 32) fields.displayName = "昵称需要 2-32 个字符。";
  if (bio.length > 200) fields.bio = "个性签名不能超过 200 个字符。";
  if (markets.length > 8) fields.markets = "最多填写 8 个关注市场。";
  if (timeframes.length > 8) fields.timeframes = "最多填写 8 个常用周期。";
  if (!COVER_STYLES.has(input.coverStyle as EditableMemberProfile["cover_style"])) fields.coverStyle = "请选择有效的背景色调。";
  return { ok: Object.keys(fields).length === 0, fields, value: { displayName, bio, markets: markets.slice(0, 8), timeframes: timeframes.slice(0, 8), coverStyle } };
}

export function validateProfileImage(file: Pick<File, "type" | "size">, label = "图片"): string | null {
  if (!IMAGE_TYPES.has(file.type)) return `${label}只支持 JPG、PNG 或 WebP。`;
  if (file.size < 1 || file.size > PROFILE_IMAGE_MAX_BYTES) return `${label}不能超过 5 MiB。`;
  return null;
}

export function splitEntryTags(value: string): string[] {
  return [...new Set(String(value ?? "").split(/[、,，]/).map((item) => item.trim()).filter(Boolean))];
}

export function validatePrivateEntry(input: PrivateEntryInput): PrivateEntryValidation {
  const fields: PrivateEntryValidation["fields"] = {};
  const kind = PRIVATE_ENTRY_KINDS.has(input.kind as PrivateEntryKind) ? input.kind as PrivateEntryKind : null;
  const title = String(input.title ?? "").trim();
  const body = String(input.body ?? "").trim();
  const instrument = String(input.instrument ?? "").trim();
  const market = String(input.market ?? "").trim();
  const timeframe = String(input.timeframe ?? "").trim();
  const tags = [...new Set(input.tags.map((item) => String(item).trim()).filter(Boolean))];
  const knowledgeIds = [...new Set(input.knowledgeIds.map((item) => String(item).trim()).filter(Boolean))];
  if (!kind) fields.kind = "请选择记录类型。";
  if (title.length < 1 || title.length > 120) fields.title = "标题需要 1-120 个字符。";
  if (body.length > 50_000) fields.body = "正文不能超过 50000 个字符。";
  if (instrument.length > 80) fields.instrument = "品种不能超过 80 个字符。";
  if (market.length > 80) fields.market = "市场分类不能超过 80 个字符。";
  if (timeframe.length > 40) fields.timeframe = "周期不能超过 40 个字符。";
  if (tags.length > 20) fields.tags = "最多填写 20 个标签。";
  if (knowledgeIds.length > 40) fields.knowledgeIds = "最多关联 40 条知识。";
  return {
    ok: Object.keys(fields).length === 0,
    fields,
    value: {
      kind,
      title,
      body,
      instrument,
      market,
      timeframe,
      tags: tags.slice(0, 20),
      knowledgeIds: knowledgeIds.slice(0, 40),
      reviewData: { ...(input.reviewData ?? {}) },
    },
  };
}

export function formatMentorPrice(cents: number, currency = "USDT"): string {
  const amount = Math.max(0, Number(cents || 0)) / 100;
  const code = String(currency || "USDT").toUpperCase();
  if (code === "USDT") {
    return `${new Intl.NumberFormat("zh-CN", { minimumFractionDigits: amount % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(amount)} USDT`;
  }
  return new Intl.NumberFormat("zh-CN", { style: "currency", currency: code, minimumFractionDigits: amount % 1 ? 2 : 0 }).format(amount);
}

export function remainingMentorQuota(value: Pick<MentorAccess, "weekly_question_limit" | "questions_used">): number {
  return Math.max(0, Number(value.weekly_question_limit || 0) - Number(value.questions_used || 0));
}

export function mentorAccessCanAsk(value: Pick<MentorAccess, "status" | "ends_at">, now = Date.now()): boolean {
  return ["active", "completion_requested", "disputed"].includes(value.status)
    && new Date(value.ends_at).getTime() > now;
}

export function validateMentorQuestion(rawValue: string): { ok: boolean; value: string; message?: string } {
  const value = String(rawValue ?? "").trim();
  if (value.length < 5) return { ok: false, value, message: "问题至少需要 5 个字符。" };
  if (value.length > 5000) return { ok: false, value, message: "单次提问不能超过 5000 个字符。" };
  return { ok: true, value };
}

export function formatRewardPoints(value: number): string {
  return `${new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 }).format(Math.max(0, Number(value || 0)))} 积分`;
}

export function formatLotteryProbability(basisPoints: number): string {
  const normalized = Math.min(10000, Math.max(0, Math.round(Number(basisPoints) || 0)));
  return `${(normalized / 100).toFixed(2)}%`;
}

export function rewardActionLabel(action: string): string {
  return ({
    daily_checkin: "每日签到",
    review_saved: "完成复盘",
    post_published: "发布研究内容",
    product_redeemed: "商城兑换",
    redemption_refund: "兑换退款",
    admin_adjustment: "人工调整",
    lottery_entry: "抽奖参与",
    lottery_prize: "抽奖奖励",
    discord_work: "Discord 打工奖励",
    discord_skill_draw: "Discord 技能抽奖",
    discord_skill_duplicate: "Discord 重复技能补偿",
    discord_pet_egg: "Discord 宠物蛋购买",
    discord_market_bet: "Discord 虚拟行情押注",
    discord_market_payout: "Discord 虚拟行情结算",
  } as Record<string, string>)[action] || "积分变动";
}

export function canRedeemReward(product: Pick<RewardProduct, "price_points" | "stock">, balance: number): { ok: boolean; reason: "available" | "sold_out" | "insufficient" } {
  if (Number(product.stock) === 0) return { ok: false, reason: "sold_out" };
  if (Number(balance || 0) < Number(product.price_points || 0)) return { ok: false, reason: "insufficient" };
  return { ok: true, reason: "available" };
}

export function plainTextExcerpt(value: string, limit = 140): string {
  const normalized = String(value ?? "").replace(/\s+/g, " ").trim();
  return normalized.length <= limit ? normalized : `${normalized.slice(0, Math.max(0, limit - 1))}…`;
}
