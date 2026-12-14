"use client";

/* eslint-disable @next/next/no-img-element -- Avatars and stickers are user-managed Supabase objects. */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent } from "react";
import { Bell, ChatCircleDots, Check, DotsThree, MagnifyingGlass, Minus, PaperPlaneRight, PushPin, PushPinSlash, Smiley, SpeakerHigh, SpeakerSlash, UserPlus, UsersThree, X } from "@phosphor-icons/react";
import { formatMentorPrice, type ChatSticker, type DirectConversation, type DirectMessage, type FriendshipConnection, type MemberProfile, type MentorAccess, type MentorPaymentClaim, type MentorStudent, type PublicProfile } from "@wavekb/domain";
import { MessageBody } from "@/components/chat-message-body";
import { AvatarFrame, IdentityName, Nameplate } from "@/components/nameplate";
import { useFloatingWindowDrag } from "@/hooks/use-floating-window-drag";
import { publicChatStickerUrl } from "@/lib/env";
import { customStickerToken, uploadChatSticker } from "@/lib/member/chat-stickers";
import { chatPreview } from "@/lib/member/chat-preview";
import { readFriends, runFriendAction } from "@/lib/member/friends-api-client";
import { clampPanelCoordinates } from "@/lib/member/social-panel-state";
import { createClient } from "@/lib/supabase/client";
import { useMemberPresence } from "@/hooks/use-member-presence";
import { playSocialTone, useSocialSound } from "@/hooks/use-social-sound";
import { useChatIdentities } from "@/hooks/use-chat-identities";
import { subscribeIdentityChanges } from "@/lib/member/identity-events";
import { isConversationOpen } from "@/lib/member/open-conversation-registry";
import { hasFileTransfer, imageFromTransfer } from "@/lib/member/chat-transfer";
import styles from "./social-desktop.module.css";

type PanelState = { x: number; y: number; open: boolean; minimized: boolean; pinned: boolean; edge: "left" | "right" | "top" | "bottom" };
type OpenChat = DirectConversation & { z: number; minimized?: boolean; maximized?: boolean; pinned?: boolean };
const STORAGE_KEY = "wavekb:social-desktop:v2";
const emoji = ["🌊", "📈", "📉", "🎯", "🔥", "🤔", "🤝", "✅", "💎", "😂"];

function errorText(error: unknown) {
  const value = error instanceof Error ? error.message : String(error ?? "");
  if (/mime|type/i.test(value)) return "仅支持 GIF、WebP、PNG 或 JPEG 图片。";
  if (/size|large|exceed/i.test(value)) return "图片超过上传大小限制，请压缩后重试。";
  if (/auth|jwt|permission|row-level/i.test(value)) return "登录状态已失效，请重新登录。";
  if (/friend|accepted|conversation/i.test(value)) return "会话不可用，请确认好友关系仍然有效。";
  return value && value.length < 100 ? value : "操作失败，请稍后重试。";
}

function formatTime(value: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function FloatingChat({ actorId, chat, onClose, onFocus, onPatch, onRead }: { actorId: string; chat: OpenChat; onClose: () => void; onFocus: () => void; onPatch: (value: Partial<OpenChat>) => void; onRead: () => void }) {
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [stickers, setStickers] = useState<ChatSticker[]>([]);
  const [body, setBody] = useState("");
  const [staged, setStaged] = useState<ChatSticker | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const newest = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const windowRef = useRef<HTMLElement>(null);
  const nearBottom = useRef(true);
  const minimized = useRef(Boolean(chat.minimized));
  const active = useRef(true);
  const refreshing = useRef(false);
  useEffect(() => { minimized.current = Boolean(chat.minimized); }, [chat.minimized]);
  const [position, setPosition] = useState(() => ({ x: Math.max(12, window.innerWidth - 470 - (chat.z % 3) * 26), y: 92 + (chat.z % 3) * 26 }));
  const commitPosition = useCallback((next: { x: number; y: number }) => setPosition(next), []);
  const windowDrag = useFloatingWindowDrag({ windowRef, disabled: Boolean(chat.maximized), onCommit: commitPosition });

  async function refresh(markRead = true) {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
    const client = createClient();
    const result = await client.rpc("list_conversation_messages", { p_conversation: chat.conversation_id });
    if (result.error) throw result.error;
    const rows = (result.data ?? []) as DirectMessage[];
    const latest = rows.at(-1);
    if (!active.current) return;
    if (latest && latest.id > newest.current && newest.current && latest.sender_id !== actorId) playSocialTone(560);
    newest.current = latest?.id ?? newest.current;
    setMessages((current) => current.length === rows.length && current.every((item, index) => item.id === rows[index].id && item.body === rows[index].body) ? current : rows);
    if (markRead && latest && !minimized.current && document.visibilityState === "visible" && nearBottom.current) {
      const read = await client.rpc("mark_conversation_read_v1", { p_conversation: chat.conversation_id, p_through_id: latest.id });
      if (read.error) throw read.error;
      onRead();
    }
    } finally { refreshing.current = false; }
  }

  useEffect(() => {
    active.current = true;
    const client = createClient();
    const initial = window.setTimeout(() => {
      void Promise.all([
        refresh().catch((cause) => setError(errorText(cause))),
        client.from("chat_stickers").select("id,owner_id,storage_path,label,mime_type,created_at").eq("owner_id", actorId).order("created_at", { ascending: false }).then(({ data }) => setStickers((data ?? []) as ChatSticker[])),
      ]);
    }, 0);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void refresh().catch(() => undefined); }, 6000);
    return () => { active.current = false; window.clearTimeout(initial); window.clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.conversation_id]);

  useEffect(() => { if (!chat.minimized && nearBottom.current) end.current?.scrollIntoView({ block: "end" }); }, [messages, chat.minimized]);
  useEffect(() => {
    if (!emojiOpen) return;
    const close = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest("[data-emoji-panel],[data-emoji-toggle]")) setEmojiOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [emojiOpen]);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const value = staged ? customStickerToken(staged) : body.trim();
    if (!value || pending) return;
    setPending(true); setError("");
    try {
      const result = await createClient().rpc("send_direct_message", { p_conversation: chat.conversation_id, p_body: value });
      if (result.error) throw result.error;
      setBody(""); setStaged(null); playSocialTone(760); nearBottom.current = true; await refresh(false);
    } catch (cause) { setError(errorText(cause)); } finally { setPending(false); }
  }

  async function stageImage(file: File) {
    if (pending) return;
    setPending(true); setError("");
    try {
      const value = await uploadChatSticker(createClient(), actorId, file);
      setStickers((current) => [value, ...current.filter((item) => item.id !== value.id)]);
      setStaged(value);
    } catch (cause) { setError(errorText(cause)); } finally { setPending(false); }
  }
  function paste(event: ClipboardEvent<HTMLTextAreaElement>) { const file = imageFromTransfer(event.clipboardData); if (file) { event.preventDefault(); void stageImage(file); } }
  function drop(event: DragEvent<HTMLFormElement>) { setDragging(false); if (!hasFileTransfer(event.dataTransfer)) return; event.preventDefault(); const file = imageFromTransfer(event.dataTransfer); if (file) void stageImage(file); else setError("仅支持 GIF、WebP、PNG 或 JPEG 图片。"); }

  const windowZ = chat.pinned ? 100 : Math.min(chat.z, 89);
  const style = chat.maximized ? { inset: "4.5rem .75rem .75rem .75rem", zIndex: windowZ } : { left: position.x, top: position.y, zIndex: windowZ };
  return <section ref={windowRef} className={styles.chatWindow} data-floating-window="chat" data-minimized={chat.minimized || undefined} data-maximized={chat.maximized || undefined} data-window-dragging={windowDrag.isDragging || undefined} style={style} onPointerDown={onFocus} aria-label={`与${chat.display_name}聊天`}>
    <header className={styles.windowTitle} data-drag-handle="chat" onDoubleClick={(event) => { if (!(event.target as HTMLElement).closest("button,a,input,textarea,select,[role='button'],[contenteditable='true']")) onPatch({ maximized: !chat.maximized, minimized: false }); }} {...windowDrag.handleProps}>
      <AvatarFrame profile={{ display_name: chat.display_name, avatar_url: chat.avatar_url, nameplate_style: chat.nameplate_style }} size="small" />
      <div className={styles.titleCopy}><IdentityName profile={chat} as="strong" /><Nameplate uid={chat.public_uid} style={chat.nameplate_style} compact /></div>
      <div className={styles.windowControls}><button type="button" onClick={() => onPatch({ pinned: !chat.pinned })} aria-label={chat.pinned ? "取消置顶" : "置顶"}>{chat.pinned ? <PushPinSlash /> : <PushPin />}</button><button type="button" onClick={() => onPatch({ minimized: !chat.minimized })} aria-label="最小化"><Minus /></button><button type="button" onClick={() => onPatch({ maximized: !chat.maximized, minimized: false })} aria-label={chat.maximized ? "还原" : "最大化"}><DotsThree /></button><button type="button" onClick={onClose} aria-label="关闭"><X /></button></div>
    </header>
    {!chat.minimized ? <><div className={styles.messages} aria-live="polite" onScroll={(event) => { const element = event.currentTarget; nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80; }}>{messages.length ? messages.map((message) => { const mine = message.sender_id === actorId; return <article key={message.id} data-mine={mine || undefined} className={styles.message}><div><MessageBody body={message.body} /></div><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time></article>; }) : <p className={styles.empty}>发送第一条消息吧。</p>}<div ref={end} /></div>
      <form className={styles.composer} data-dragging={dragging || undefined} onSubmit={send} onDragOver={(event) => { if (hasFileTransfer(event.dataTransfer)) { event.preventDefault(); setDragging(true); } }} onDragLeave={() => setDragging(false)} onDrop={drop}>
        <div className={styles.composerTools}><button type="button" data-emoji-toggle aria-expanded={emojiOpen} aria-label="表情" onClick={() => setEmojiOpen((value) => !value)}><Smiley /></button>{staged ? <span>待发送：{staged.label}<button type="button" onClick={() => setStaged(null)} aria-label="移除待发送图片"><X /></button></span> : <small>可粘贴或拖入图片</small>}</div>
        {emojiOpen ? <div className={styles.emojiPanel} data-emoji-panel role="dialog" aria-label="表情"><div>{emoji.map((item) => <button key={item} type="button" onClick={() => { setBody((value) => `${value}${item}`); setEmojiOpen(false); }}>{item}</button>)}</div>{stickers.length ? <div>{stickers.map((item) => <button key={item.id} type="button" onClick={() => { setStaged(item); setEmojiOpen(false); }}><img src={publicChatStickerUrl(item.storage_path)} alt={item.label} /></button>)}</div> : null}</div> : null}
        <div className={styles.inputRow}><textarea value={body} disabled={Boolean(staged)} maxLength={4000} rows={2} placeholder={dragging ? "松开以加入待发送区" : "输入消息；支持复制、粘贴和截图"} onChange={(event) => setBody(event.target.value)} onPaste={paste} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} /><button type="submit" disabled={pending || (!staged && !body.trim())} aria-label="发送"><PaperPlaneRight /></button></div>
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
      </form></> : null}
  </section>;
}

export function SocialDesktop() {
  const pathname = usePathname() ?? "";
  const shopping = /^\/(subscribe|courses|mentors|membership)(?:\/|$)/.test(pathname);
  const [actor, setActor] = useState<PublicProfile | null>(null);
  const [connections, setConnections] = useState<FriendshipConnection[]>([]);
  const [conversations, setConversations] = useState<DirectConversation[]>([]);
  const [teachers, setTeachers] = useState<MentorAccess[]>([]);
  const [students, setStudents] = useState<MentorStudent[]>([]);
  const [paymentClaims, setPaymentClaims] = useState<MentorPaymentClaim[]>([]);
  const online = useMemberPresence(actor?.id);
  const [tab, setTab] = useState<"friends" | "new" | "notifications">("friends");
  const [recentOpen, setRecentOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [contactQuery, setContactQuery] = useState("");
  const [searchResult, setSearchResult] = useState<MemberProfile | null>(null);
  const [message, setMessage] = useState("");
  const [chats, setChats] = useState<OpenChat[]>([]);
  const chatIdentities = useChatIdentities(chats.map((chat) => chat.other_id));
  const [sound, setSound] = useSocialSound();
  const [autoHidden, setAutoHidden] = useState(false);
  const [panel, setPanel] = useState<PanelState>(() => {
    const fallback: PanelState = { x: Math.max(12, typeof window === "undefined" ? 900 : window.innerWidth - 324), y: 82, open: true, minimized: false, pinned: true, edge: "right" };
    if (typeof window === "undefined") return fallback;
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") as { panel?: Partial<PanelState> } | null;
      const restored = stored?.panel ? { ...fallback, ...stored.panel } : fallback;
      return { ...restored, ...clampPanelCoordinates(restored, { width: window.innerWidth, height: window.innerHeight }, { width: 304, height: restored.minimized ? 48 : 520 }) };
    } catch { return fallback; }
  });
  const panelRef = useRef<HTMLElement>(null);
  const loadRevision = useRef(0);
  const mounted = useRef(false);
  const sessionOwner = useRef<string | null>(null);
  const unreadBaseline = useRef<Map<string, number> | null>(null);
  const openConversations = useRef(new Set<string>());
  const z = useRef(50);
  const commitPanelPosition = useCallback((position: { x: number; y: number }, size: { width: number; height: number }) => {
    const distances = {
      left: position.x,
      right: window.innerWidth - position.x - size.width,
      top: position.y - 70,
      bottom: window.innerHeight - position.y - size.height,
    };
    const edge = (Object.entries(distances).sort((a, b) => a[1] - b[1])[0]?.[0] || "right") as PanelState["edge"];
    const x = edge === "left" ? 8 : edge === "right" ? Math.max(8, window.innerWidth - size.width - 8) : position.x;
    const y = edge === "top" ? 70 : edge === "bottom" ? Math.max(70, window.innerHeight - size.height - 8) : position.y;
    setPanel((value) => ({ ...value, ...clampPanelCoordinates({ x, y }, { width: window.innerWidth, height: window.innerHeight }, size), edge }));
  }, []);
  const panelDrag = useFloatingWindowDrag({ windowRef: panelRef, onCommit: commitPanelPosition });

  const clearAccountState = useCallback(() => {
    unreadBaseline.current = null; openConversations.current.clear();
    setActor(null); setConnections([]); setConversations([]); setTeachers([]); setStudents([]); setPaymentClaims([]); setChats([]);
    setSearchResult(null); setQuery(""); setContactQuery(""); setMessage("");
  }, []);

  const load = useCallback(async () => {
    const revision = ++loadRevision.current;
    const current = () => mounted.current && revision === loadRevision.current;
    const client = createClient();
    try {
      const session = await client.auth.getSession();
      if (!current()) return;
      const ownerId = session.data.session?.user.id || null;
      if (sessionOwner.current !== ownerId) clearAccountState();
      sessionOwner.current = ownerId;
      if (!ownerId) {
        clearAccountState();
        return;
      }
      const [core, mentorAccess, mentorStudents, claims] = await Promise.all([readFriends({ desktop: true }), client.rpc("list_my_mentor_access"), client.rpc("list_my_mentor_students"), client.rpc("list_my_mentor_payment_claims")]);
      if (!current() || sessionOwner.current !== ownerId) return;
      const profile = core.actor as PublicProfile | undefined;
      if (!profile || profile.id !== ownerId) throw new Error("friendships_unavailable");
      setActor(profile);
      setConnections(core.connections);
      const rows = (core.conversations ?? []).map((item) => ({ ...item, unread_count: Number(item.unread_count || 0) }));
      const previousUnread = unreadBaseline.current;
      const hasUnreadIncrease = previousUnread && rows.some((item) => Number(item.unread_count) > (previousUnread.get(item.conversation_id) ?? 0) && !openConversations.current.has(item.conversation_id) && !isConversationOpen(item.conversation_id));
      unreadBaseline.current = new Map(rows.map((item) => [item.conversation_id, Number(item.unread_count)]));
      if (hasUnreadIncrease && document.visibilityState === "visible") playSocialTone(560);
      setConversations(rows);
      setChats((current) => current.map((chat) => { const fresh = rows.find((item) => item.conversation_id === chat.conversation_id); return fresh ? { ...chat, ...fresh } : chat; }));
      try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") as { userId?: string; chats?: Array<{ conversation_id: string; minimized?: boolean; maximized?: boolean; pinned?: boolean }> } | null;
        const restored = (stored?.userId === profile.id ? stored.chats ?? [] : []).flatMap((saved, index) => { const value = rows.find((item) => item.conversation_id === saved.conversation_id); return value ? [{ ...value, minimized: saved.minimized, maximized: saved.maximized, pinned: saved.pinned, z: 51 + index }] : []; });
        if (restored.length) { restored.forEach((item) => openConversations.current.add(item.conversation_id)); setChats((current) => current.length ? current : restored); }
      } catch { /* Ignore malformed local window state. */ }
      if (!mentorAccess.error) setTeachers((mentorAccess.data ?? []) as MentorAccess[]);
      if (!mentorStudents.error) setStudents((mentorStudents.data ?? []) as MentorStudent[]);
      if (!claims.error) setPaymentClaims((claims.data ?? []) as MentorPaymentClaim[]);
    } catch (cause) {
      if (!current()) return;
      clearAccountState();
      if (!(cause instanceof Error && "status" in cause && (cause as Error & { status?: number }).status === 401)) setMessage(errorText(cause));
    }
  }, [clearAccountState]);

  const invalidateLoads = useCallback(() => { loadRevision.current++; }, []);

  useEffect(() => {
    mounted.current = true;
    const client = createClient();
    const initial = window.setTimeout(() => void load(), 0);
    const auth = client.auth.onAuthStateChange((_event, session) => {
      // Invalidate immediately: a response may resolve before the queued reload.
      invalidateLoads();
      const ownerId = session?.user.id || null;
      if (sessionOwner.current !== ownerId) clearAccountState();
      sessionOwner.current = ownerId;
      queueMicrotask(() => { if (mounted.current) void load(); });
    });
    const unsubscribeIdentity = subscribeIdentityChanges(() => void load());
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 9000);
    const rebaselineUnread = () => { if (document.visibilityState === "visible") { unreadBaseline.current = null; void load(); } };
    const customOpen = (event: Event) => { const detail = (event as CustomEvent<{ conversation?: DirectConversation }>).detail; if (detail?.conversation) openChat(detail.conversation); };
    const openFriends = () => { setAutoHidden(false); setPanel((value) => ({ ...value, open: true, minimized: false })); void load(); };
    document.addEventListener("visibilitychange", rebaselineUnread);
    window.addEventListener("wavekb:open-chat", customOpen);
    window.addEventListener("wavekb:open-friends", openFriends);
    return () => { mounted.current = false; invalidateLoads(); window.clearTimeout(initial); auth.data.subscription.unsubscribe(); unsubscribeIdentity(); window.clearInterval(timer); document.removeEventListener("visibilitychange", rebaselineUnread); window.removeEventListener("wavekb:open-chat", customOpen); window.removeEventListener("wavekb:open-friends", openFriends); };
  }, [clearAccountState, invalidateLoads, load]);

  useEffect(() => {
    if (!actor) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ userId: actor.id, panel, chats: chats.map((item) => ({ conversation_id: item.conversation_id, minimized: item.minimized, maximized: item.maximized, pinned: item.pinned })) }));
    } catch { /* Window controls and chat remain usable without browser persistence. */ }
  }, [actor, panel, chats]);

  function openChat(conversation: DirectConversation) {
    openConversations.current.add(conversation.conversation_id);
    z.current += 1;
    setChats((current) => current.some((item) => item.conversation_id === conversation.conversation_id) ? current.map((item) => item.conversation_id === conversation.conversation_id ? { ...item, minimized: false, z: z.current } : item) : [...current, { ...conversation, z: z.current }]);
  }
  async function chatWith(item: FriendshipConnection) { try { const result = await runFriendAction({ action: "conversation", targetId: item.other_id }); const existing = conversations.find((value) => value.conversation_id === result.conversationId); openChat(existing ?? { conversation_id: String(result.conversationId), other_id: item.other_id, public_uid: item.public_uid ?? null, display_name: item.display_name || `UID ${item.public_uid || ""}`, avatar_url: item.avatar_url ?? null, display_title: item.display_title || "", nameplate_style: item.nameplate_style || "classic", last_message: null, last_message_at: null, unread_count: 0 }); } catch (cause) { setMessage(errorText(cause)); } }
  async function search(event: FormEvent) { event.preventDefault(); setMessage(""); if (!/^\d{5,6}$/.test(query)) { setMessage("请输入 5 至 6 位 UID。"); return; } try { const result = await runFriendAction({ action: "search", uid: Number(query) }); setSearchResult(result.profile ?? null); } catch (cause) { setMessage(errorText(cause)); } }
  async function request(profile: MemberProfile) { try { await runFriendAction({ action: "request", targetId: profile.id }); playSocialTone(700); setMessage("好友请求已发送。"); await load(); } catch (cause) { setMessage(errorText(cause)); } }
  async function respond(item: FriendshipConnection, accept: boolean) { try { await runFriendAction({ action: "respond", friendshipId: item.friendship_id, accept }); playSocialTone(accept ? 760 : 420); await load(); } catch (cause) { setMessage(errorText(cause)); } }
  if (!actor) return null;
  const friends = connections.filter((item) => item.status === "accepted");
  const requests = connections.filter((item) => item.status === "pending" && item.direction === "incoming");
  const searchConnection = searchResult ? connections.find((item) => item.other_id === searchResult.id) : undefined;
  const unread = conversations.reduce((sum, item) => sum + Number(item.unread_count || 0), 0);
  const contactNeedle = contactQuery.trim().toLocaleLowerCase("zh-CN");
  const visibleFriends = contactNeedle ? friends.filter((item) => [item.display_name, item.public_uid, item.bio].some((value) => String(value ?? "").toLocaleLowerCase("zh-CN").includes(contactNeedle))) : friends;
  const unreadConversations = conversations.filter((item) => Number(item.unread_count || 0) > 0);
  const submittedClaims = paymentClaims.filter((item) => item.status === "submitted");
  const notificationTotal = unread + submittedClaims.length;
  // Pause the windows (including chat read receipts), keeping drafts and the
  // user's saved layout. Account changes must still clear the session above.
  return <Activity mode={shopping ? "hidden" : "visible"}>
    {!panel.open ? <button type="button" className={styles.launcher} onClick={() => setPanel((value) => ({ ...value, open: true }))} aria-label={`打开好友面板${notificationTotal ? `，${notificationTotal}条待处理通知` : ""}`}><UsersThree />{notificationTotal ? <span>{notificationTotal > 99 ? "99+" : notificationTotal}</span> : null}</button> : null}
    {panel.open ? <section ref={panelRef} className={styles.friendPanel} aria-label="好友与聊天" data-floating-window="friends" data-minimized={panel.minimized || undefined} data-autohidden={autoHidden || undefined} data-edge={panel.edge} data-window-dragging={panelDrag.isDragging || undefined} style={{ left: panel.x, top: panel.y }} onMouseEnter={() => setAutoHidden(false)} onMouseLeave={() => { if (!panel.pinned && !panelDrag.isActive()) setAutoHidden(true); }}>
      <header className={styles.panelTitle} data-drag-handle="friends" {...panelDrag.handleProps}>
        <AvatarFrame profile={actor} size="small" /><div className={styles.titleCopy}><IdentityName profile={actor} as="strong" /><span>{online.has(actor.id) ? "在线" : "已连接"}</span></div>
        <div className={styles.windowControls}><button type="button" onClick={() => { setSound(!sound); }} aria-label={sound ? "关闭提示音" : "开启提示音"}>{sound ? <SpeakerHigh /> : <SpeakerSlash />}</button><button type="button" onClick={() => setPanel((value) => ({ ...value, pinned: !value.pinned }))} aria-label={panel.pinned ? "取消固定" : "固定"}>{panel.pinned ? <PushPin /> : <PushPinSlash />}</button><button type="button" onClick={() => setPanel((value) => ({ ...value, minimized: !value.minimized }))} aria-label="最小化"><Minus /></button><button type="button" onClick={() => setPanel((value) => ({ ...value, open: false }))} aria-label="关闭"><X /></button></div>
      </header>
      {!panel.minimized ? <><nav className={styles.panelTabs} aria-label="好友面板"><button type="button" data-active={tab === "friends" || undefined} onClick={() => setTab("friends")}><UsersThree />好友</button><button type="button" data-active={tab === "new" || undefined} onClick={() => setTab("new")}><UserPlus />新朋友{requests.length ? <b>{requests.length}</b> : null}</button><button type="button" data-active={tab === "notifications" || undefined} onClick={() => setTab("notifications")}><Bell />消息{notificationTotal ? <b>{notificationTotal}</b> : null}</button></nav>
      <div className={styles.panelBody}>{tab === "friends" ? <>
        <label className={styles.contactSearch}><MagnifyingGlass aria-hidden /><span className="sr-only">搜索好友或 UID</span><input type="search" value={contactQuery} onChange={(event) => setContactQuery(event.target.value.slice(0, 80))} placeholder="搜索好友或 UID" aria-label="搜索好友或 UID" /></label>
        <div className={styles.groupHeading}><span>我的好友</span><span>{friends.filter((item) => online.has(item.other_id)).length}/{friends.length}</span></div>
        <div className={styles.rows}>{visibleFriends.length ? visibleFriends.map((item) => <button type="button" key={item.friendship_id} className={styles.friendRow} data-friend-row onClick={() => void chatWith(item)} aria-label={`与${item.display_name || "好友"}聊天`}><span className={styles.presence} data-online={online.has(item.other_id) || undefined} /><AvatarFrame profile={{ display_name: item.display_name || "好友", avatar_url: item.avatar_url ?? null, nameplate_style: item.nameplate_style }} size="small" /><div><IdentityName profile={{ display_name: item.display_name || `UID ${item.public_uid || ""}`, nameplate_style: item.nameplate_style }} as="strong" /><span>{item.bio || (online.has(item.other_id) ? "在线" : "离线")}</span></div><span className={styles.friendAction} aria-hidden><ChatCircleDots /></span></button>) : <p className={styles.empty}>{friends.length ? "没有匹配的好友。" : "还没有好友。"}</p>}</div>
        {teachers.length ? <><div className={styles.groupHeading}><span>我的老师</span><span>{teachers.length}</span></div><div className={styles.rows}>{teachers.map((item) => <Link key={item.thread_id} href={`/tutoring/${item.thread_id}`} className={styles.mentorRow}><AvatarFrame profile={{ display_name: item.mentor_name, avatar_url: item.mentor_avatar_url, nameplate_style: "classic" }} size="small" /><span><strong>{item.mentor_name}</strong><small>{item.status === "active" ? "辅导进行中" : item.status === "completion_requested" ? "待确认服务结束" : item.status === "disputed" ? "服务结束有异议" : "辅导权益已结束"}</small></span><ChatCircleDots /></Link>)}</div></> : null}
        {students.length ? <><div className={styles.groupHeading}><span>我的学生</span><span>{students.length}</span></div><div className={styles.rows}>{students.map((item) => <Link key={item.thread_id} href={`/tutoring/${item.thread_id}`} className={styles.mentorRow}><AvatarFrame profile={{ display_name: item.display_name, avatar_url: item.avatar_url, nameplate_style: item.nameplate_style }} size="small" /><span><IdentityName profile={item} as="strong" /><small>{item.last_message ? chatPreview(item.last_message) : "打开辅导会话"}</small></span><ChatCircleDots /></Link>)}</div></> : null}
        <button className={styles.recentHeading} type="button" aria-expanded={recentOpen} onClick={() => setRecentOpen((value) => !value)}><span>最近会话</span><span>{conversations.length}</span></button>{recentOpen ? <div className={styles.rows}>{conversations.map((item) => <button type="button" className={styles.conversationRow} data-conversation-row key={item.conversation_id} onClick={() => openChat(item)}><AvatarFrame profile={item} size="small" /><span><IdentityName profile={{ display_name: item.display_name || "用户", nameplate_style: item.nameplate_style }} as="strong" /><small>{chatPreview(item.last_message)}</small></span><time>{formatTime(item.last_message_at)}</time>{Number(item.unread_count || 0) ? <b>{item.unread_count}</b> : null}</button>)}</div> : null}
      </> : tab === "new" ? <><form className={styles.friendSearch} onSubmit={search}><input aria-label="搜索好友 UID" inputMode="numeric" placeholder="输入 5–6 位 UID" value={query} onChange={(event) => setQuery(event.target.value.replace(/\D/g, "").slice(0,6))} /><button type="submit" aria-label="搜索"><MagnifyingGlass /></button></form>{searchResult && searchResult.id !== actor.id ? <div className={styles.searchResult}><AvatarFrame profile={searchResult} size="small" /><span><IdentityName profile={searchResult} as="strong" /><Nameplate uid={searchResult.public_uid} style={searchResult.nameplate_style} compact /></span>{searchConnection?.status === "accepted" ? <button type="button" onClick={() => void chatWith(searchConnection)}><ChatCircleDots />聊天</button> : searchConnection?.status === "pending" ? <span>{searchConnection.direction === "incoming" ? "请在下方处理请求" : "等待对方接受"}</span> : <button type="button" onClick={() => void request(searchResult)}><UserPlus />添加</button>}</div> : null}<div className={styles.rows}>{requests.length ? requests.map((item) => <div key={item.friendship_id} className={styles.requestRow}><AvatarFrame profile={{ display_name: item.display_name || "用户", avatar_url: item.avatar_url ?? null, nameplate_style: item.nameplate_style }} size="small" /><span><IdentityName profile={{ display_name: item.display_name || "用户", nameplate_style: item.nameplate_style }} as="strong" /><small>{item.direction === "incoming" ? "请求添加你为好友" : "等待对方接受"}</small></span>{item.direction === "incoming" ? <div><button type="button" onClick={() => void respond(item,true)} aria-label="接受"><Check /></button><button type="button" onClick={() => void respond(item,false)} aria-label="拒绝"><X /></button></div> : null}</div>) : <p className={styles.empty}>没有待处理请求。</p>}</div></> : <div className={styles.rows}>{unreadConversations.map((item) => <button type="button" className={styles.notificationRow} key={item.conversation_id} onClick={() => openChat(item)}><Bell /><span><strong>{item.display_name} 发来新消息</strong><small>{chatPreview(item.last_message)}</small></span><b>{item.unread_count}</b></button>)}{submittedClaims.map((claim) => <Link href="/mentor/manage" className={styles.notificationRow} key={claim.claim_id}><Bell /><span><strong>{claim.display_name || "用户"} 已提交付款确认</strong><small>{claim.offer_name || "辅导服务"} · {formatMentorPrice(claim.amount_cents, claim.currency)}</small></span><b>待核对</b></Link>)}{notificationTotal ? null : <p className={styles.empty}>暂无新消息通知。</p>}</div>}{message ? <p className={styles.error} role="status">{message}</p> : null}<Link href="/friends" prefetch={false} className={styles.fullManagement}>完整管理 →</Link></div></> : null}
    </section> : null}
    {chats.map((chat) => <FloatingChat key={chat.conversation_id} actorId={actor.id} chat={{ ...chat, ...chatIdentities[chat.other_id] }} onClose={() => { openConversations.current.delete(chat.conversation_id); setChats((current) => current.filter((item) => item.conversation_id !== chat.conversation_id)); }} onFocus={() => { z.current += 1; setChats((current) => current.map((item) => item.conversation_id === chat.conversation_id ? { ...item, z: z.current } : item)); }} onPatch={(value) => setChats((current) => current.map((item) => item.conversation_id === chat.conversation_id ? { ...item, ...value } : item))} onRead={() => { setConversations((current) => current.map((item) => item.conversation_id === chat.conversation_id ? { ...item, unread_count: 0 } : item)); setChats((current) => current.map((item) => item.conversation_id === chat.conversation_id ? { ...item, unread_count: 0 } : item)); }} />)}
  </Activity>;
}
