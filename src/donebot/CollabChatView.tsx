import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUp,
  AtSign,
  Bot,
  ChevronRight,
  Download,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileText,
  FileVideo,
  ListTodo,
  Loader2,
  PanelRight,
  Plus,
  ShieldAlert,
  UserPlus,
  X,
} from "lucide-react";
import { api } from "@/state/api";
import { useCaptionChrome } from "@/components/DesktopCapabilities";
import { ELEVATED_FLOAT, ELEVATED_HOVER } from "@/components/elevated";
import { roundButtonCls } from "@/components/bot-panel/rows";
import { imeComposing } from "@/lib/send-key";
import { cn } from "@/lib/cn";
import {
  DONEBOT_COLLAB_MAX_FILE_BYTES,
  type CollabChatScopeType,
  type DoneBotChatMessage,
  type DoneBotCollabChatBot,
  type DoneBotCollabGroup,
  type DoneBotFriend,
  type DoneBotTeamChannel,
} from "../../shared/donebot-collab";
import type { DoneBotTeamIdentity } from "../../shared/donebot-teams";
import {
  clearChatSummaryUnread,
  openCollabDialog,
  toggleCollabRightPanel,
  upsertChatSummaryFromMessage,
  useCollabStore,
} from "./collab-store";
import {
  cleanError,
  displayPersonName,
  formatFileSize,
  teamRoleLabel,
  type CollabOverview,
} from "./collab-types";
import { dtCollabChat } from "./i18n/collab-chat";
import { CollabAvatar, CollabBotBadge, CollabTeamBadge, resolveCollabBotBadgeFromMessage } from "./CollabAvatar";
import {
  buildCollabMentionItems,
  CollabMentionMenu,
  renderMentionHighlightedText,
  type CollabMentionItem,
  type MentionableMember,
} from "./CollabMentionMenu";
import {
  ARCHIVE_EXTS,
  AUDIO_EXTS,
  classifyChatMediaKind,
  CODE_EXTS,
  detectMentionQuery,
  extOf,
  formatMessageStamp,
  IMAGE_EXTS,
  shouldShowTimestamp,
  triggerFileDownload,
  uploadChatFile,
  VIDEO_EXTS,
} from "./collab-chat-helpers";
import {
  CollabMediaBubble,
  CollabMediaPreviewDialog,
  type CollabMediaPreviewTarget,
} from "./CollabMediaPreview";

const POLL_MS = 4_000;
const FAST_POLL_MS = 2_000;

function ChatFileIcon({ name }: { name: string }) {
  const ext = extOf(name);
  if (IMAGE_EXTS.has(ext)) return <FileImage size={18} className="shrink-0 text-[#F07EAE]" aria-hidden="true" />;
  if (VIDEO_EXTS.has(ext)) return <FileVideo size={18} className="shrink-0 text-[#B596EE]" aria-hidden="true" />;
  if (AUDIO_EXTS.has(ext)) return <FileAudio size={18} className="shrink-0 text-[#F2A65A]" aria-hidden="true" />;
  if (ARCHIVE_EXTS.has(ext)) return <FileArchive size={18} className="shrink-0 text-[#D8A729]" aria-hidden="true" />;
  if (CODE_EXTS.has(ext)) return <FileCode2 size={18} className="shrink-0 text-[#5FA0FF]" aria-hidden="true" />;
  return <FileText size={18} className="shrink-0 text-ink-secondary" aria-hidden="true" />;
}

export function CollabChatView({
  scopeType,
  targetId,
  friend,
  team,
  channel,
  group,
  chatBots = [],
  overview,
  memberJobTitles,
  hideHeader = false,
  onChatFileSent,
  onConvertToTask,
}: {
  scopeType: CollabChatScopeType;
  targetId: string;
  friend?: DoneBotFriend | null;
  team?: DoneBotTeamIdentity | null;
  channel?: DoneBotTeamChannel | null;
  group?: DoneBotCollabGroup | null;
  chatBots?: DoneBotCollabChatBot[];
  overview: CollabOverview;
  memberJobTitles?: Record<number, string>;
  hideHeader?: boolean;
  onChatFileSent?: () => void;
  onConvertToTask?: (msg: DoneBotChatMessage) => void;
}) {
  const { dragProps } = useCaptionChrome();
  const { rightPanelOpen } = useCollabStore();
  const [messages, setMessages] = useState<DoneBotChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [caretPos, setCaretPos] = useState(0);
  const [mentionedBotIds, setMentionedBotIds] = useState<string[]>([]);
  const [mentionIdx, setMentionIdx] = useState(0);
  const [mentionDismissed, setMentionDismissed] = useState(false);
  const [sending, setSending] = useState(false);
  const [awaitingBotReply, setAwaitingBotReply] = useState(false);
  const [uploading, setUploading] = useState<{ name: string; percent: number } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [previewMedia, setPreviewMedia] = useState<CollabMediaPreviewTarget | null>(null);
  const [draggingOver, setDraggingOver] = useState(false);
  const [warning, setWarning] = useState("");
  const [error, setError] = useState("");

  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastIdRef = useRef(0);
  const pinnedBottomRef = useRef(true);
  const pendingScrollRef = useRef<"instant" | "smooth" | null>(null);
  const lastScrollTopRef = useRef(0);
  const botWaitTimerRef = useRef<number | null>(null);
  const fileInputId = useId();

  const myUserId = Number(overview.identity.account_id);
  const localBotById = useMemo(
    () => new Map(overview.local_bots.map(b => [b.id, b])),
    [overview.local_bots],
  );
  const chatBotById = useMemo(
    () => new Map(chatBots.map(b => [b.id, b])),
    [chatBots],
  );
  const myDisplayName = displayPersonName({
    nickname: overview.identity.nickname,
    email: overview.identity.email,
  });
  const isGroupLike = scopeType === "team" || scopeType === "group" || scopeType === "channel";
  const privateMemberSet = useMemo(
    () => (channel?.is_private ? new Set(channel.member_ids ?? []) : null),
    [channel],
  );
  const effectiveChatBots = useMemo(
    () => (privateMemberSet ? chatBots.filter(b => privateMemberSet.has(b.owner_user_id)) : chatBots),
    [chatBots, privateMemberSet],
  );
  const title = friend
    ? displayPersonName(friend)
    : team && channel && !channel.is_default
      ? `#${channel.name}`
      : team
        ? team.name
        : (group?.name ?? dtCollabChat("chat.fallbackTitle"));
  const headerAvatarUrl = team?.avatar_url ?? group?.avatar_url;
  const subtitle = friend
    ? (friend.remark && friend.nickname && friend.nickname !== friend.remark ? `${friend.nickname} · ${friend.email}` : friend.email)
    : team && channel && !channel.is_default
      ? (channel.description?.trim() || (channel.is_private ? dtCollabChat("chat.privateChannelSub", { count: channel.member_ids.length }) : dtCollabChat("chat.publicChannelSub", { team: team.name })))
      : team
        ? dtCollabChat("common.memberCount", { count: overview.team_members[team.id]?.length ?? 0 })
        : group
          ? dtCollabChat("common.memberCount", { count: group.members.length })
          : "";

  const mentionableMembers = useMemo<MentionableMember[]>(() => {
    if (team) {
      return (overview.team_members[team.id] ?? [])
        .filter(m => m.user_id !== myUserId && (!privateMemberSet || privateMemberSet.has(m.user_id)))
        .map(m => ({
          user_id: m.user_id,
          email: m.email,
          nickname: m.nickname,
          remark: m.remark,
          avatar_url: m.avatar_url,
          roleLabel: memberJobTitles?.[m.user_id] || teamRoleLabel(m.role),
        }));
    }
    if (group) {
      return group.members
        .filter(m => m.user_id !== myUserId)
        .map(m => ({
          user_id: m.user_id,
          email: m.email,
          nickname: m.nickname,
          remark: m.remark,
          avatar_url: m.avatar_url,
          roleLabel: m.user_id === group.creator_id ? dtCollabChat("common.groupOwner") : undefined,
        }));
    }
    return [];
  }, [team, group, overview.team_members, myUserId, privateMemberSet, memberJobTitles]);

  const hasMentionTargets = isGroupLike && (effectiveChatBots.length > 0 || mentionableMembers.length > 0);

  const mentionMatch = useMemo(
    () => (hasMentionTargets && !mentionDismissed ? detectMentionQuery(draft, caretPos) : null),
    [hasMentionTargets, mentionDismissed, draft, caretPos],
  );

  const mentionItems = useMemo(
    () => (mentionMatch ? buildCollabMentionItems({ query: mentionMatch.query, members: mentionableMembers, chatBots: effectiveChatBots }) : []),
    [mentionMatch, mentionableMembers, effectiveChatBots],
  );

  const selectableMentionItems = useMemo(
    () => mentionItems.filter(item => !item.disabled),
    [mentionItems],
  );

  useEffect(() => {
    setMentionIdx(0);
  }, [mentionMatch?.query, mentionItems.length]);

  const clearBotWait = useCallback(() => {
    setAwaitingBotReply(false);
    if (botWaitTimerRef.current !== null) {
      window.clearTimeout(botWaitTimerRef.current);
      botWaitTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    if (botWaitTimerRef.current !== null) window.clearTimeout(botWaitTimerRef.current);
  }, []);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    if (smooth && typeof el.scrollTo === "function") {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      el.scrollTop = el.scrollHeight;
    }
    lastScrollTopRef.current = el.scrollTop;
  }, []);

  const lastMessageId = messages[messages.length - 1]?.id ?? 0;

  useLayoutEffect(() => {
    if (loading) return;
    const intent = pendingScrollRef.current;
    if (!intent) return;
    pendingScrollRef.current = null;
    scrollToBottom(intent === "smooth");
  }, [loading, scopeType, targetId, messages.length, lastMessageId, scrollToBottom]);

  useEffect(() => {
    const content = contentRef.current;
    const scroller = scrollRef.current;
    if (!content || !scroller || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (pinnedBottomRef.current) scrollToBottom(false);
    });
    observer.observe(content);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scrollToBottom]);

  const markRead = useCallback(async (lastReadId: number) => {
    clearChatSummaryUnread(scopeType, targetId);
    try {
      await api(`/api/donebot/collab/chats/${scopeType}/${encodeURIComponent(targetId)}/read`, {
        method: "POST",
        body: JSON.stringify(lastReadId > 0 ? { last_read_id: lastReadId } : {}),
      });
    } catch { /* best-effort read receipt */ }
  }, [scopeType, targetId]);

  // Initial load when conversation changes.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    setWarning("");
    setMessages([]);
    setMentionedBotIds([]);
    clearBotWait();
    lastIdRef.current = 0;
    pinnedBottomRef.current = true;
    lastScrollTopRef.current = 0;
    pendingScrollRef.current = null;

    void api<DoneBotChatMessage[]>(`/api/donebot/collab/chats/${scopeType}/${encodeURIComponent(targetId)}/messages?limit=80`)
      .then(list => {
        if (!alive) return;
        const arr = Array.isArray(list) ? list : [];
        pendingScrollRef.current = "instant";
        setMessages(arr);
        const latest = arr[arr.length - 1];
        if (latest) {
          lastIdRef.current = latest.id;
          void markRead(latest.id);
        } else {
          clearChatSummaryUnread(scopeType, targetId);
        }
        setLoading(false);
      })
      .catch(cause => {
        if (!alive) return;
        setError(cleanError(cause, dtCollabChat("chat.err.loadHistory")));
        setLoading(false);
      });

    return () => { alive = false; };
  }, [scopeType, targetId, markRead, scrollToBottom, clearBotWait]);

  // Incremental poll while conversation is open & visible (faster when waiting for @bot reply).
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      if (!alive) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const query = lastIdRef.current > 0 ? `?after_id=${lastIdRef.current}&limit=100` : "?limit=80";
        const incoming = await api<DoneBotChatMessage[]>(`/api/donebot/collab/chats/${scopeType}/${encodeURIComponent(targetId)}/messages${query}`);
        if (!alive || !Array.isArray(incoming) || incoming.length === 0) return;
        const freshIncoming = incoming.filter(m => m.id > lastIdRef.current);
        if (freshIncoming.length === 0) return;
        const newest = freshIncoming[freshIncoming.length - 1]!;
        const gotBotReply = freshIncoming.some(m => m.sender_kind === "bot");
        lastIdRef.current = Math.max(lastIdRef.current, newest.id);
        if (pinnedBottomRef.current) pendingScrollRef.current = "smooth";
        setMessages(prev => {
          const seen = new Set(prev.map(m => m.id));
          const add = freshIncoming.filter(m => !seen.has(m.id));
          return add.length === 0 ? prev : [...prev, ...add];
        });
        if (gotBotReply) clearBotWait();
        upsertChatSummaryFromMessage(newest, -1);
        void markRead(newest.id);
        if (newest.kind === "file") onChatFileSent?.();
      } catch { /* silent background poll */ }
    };
    const timer = window.setInterval(() => void poll(), awaitingBotReply ? FAST_POLL_MS : POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [scopeType, targetId, markRead, scrollToBottom, onChatFileSent, awaitingBotReply, clearBotWait]);

  const insertMentionItem = (item: CollabMentionItem) => {
    if (item.disabled) return;
    const ta = textareaRef.current;
    const start = mentionMatch ? mentionMatch.start : caretPos;
    const before = draft.slice(0, start);
    const after = draft.slice(caretPos);
    const token = `@${item.insertName} `;
    const nextDraft = `${before}${token}${after}`;
    const nextCaret = before.length + token.length;
    setDraft(nextDraft);
    setCaretPos(nextCaret);
    setMentionDismissed(false);
    if (item.kind === "bot") {
      setMentionedBotIds(prev => (prev.includes(item.bot.id) ? prev : [...prev, item.bot.id]));
    }
    queueMicrotask(() => {
      if (ta) {
        ta.focus();
        ta.setSelectionRange(nextCaret, nextCaret);
        ta.style.height = "auto";
        ta.style.height = `${Math.min(160, ta.scrollHeight)}px`;
      }
    });
  };

  const triggerAtPicker = () => {
    const ta = textareaRef.current;
    const pos = ta?.selectionStart ?? draft.length;
    const needsSpace = pos > 0 && !/\s/.test(draft[pos - 1] ?? "");
    const inserted = needsSpace ? " @" : "@";
    const nextDraft = `${draft.slice(0, pos)}${inserted}${draft.slice(pos)}`;
    const nextCaret = pos + inserted.length;
    setDraft(nextDraft);
    setCaretPos(nextCaret);
    setMentionDismissed(false);
    queueMicrotask(() => {
      if (ta) {
        ta.focus();
        ta.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const sendText = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError("");
    setWarning("");
    try {
      const activeMentionIds = isGroupLike
        ? mentionedBotIds.filter(id => {
          const bot = effectiveChatBots.find(b => b.id === id);
          return bot ? text.toLowerCase().includes(`@${bot.bot_name.toLowerCase()}`) : false;
        })
        : [];
      const created = await api<DoneBotChatMessage>(`/api/donebot/collab/chats/${scopeType}/${encodeURIComponent(targetId)}/messages`, {
        method: "POST",
        body: JSON.stringify({
          body: text,
          ...(activeMentionIds.length > 0 ? { mention_bot_ids: activeMentionIds } : {}),
        }),
      });
      setDraft("");
      setCaretPos(0);
      setMentionedBotIds([]);
      setMentionDismissed(false);
      if (textareaRef.current) textareaRef.current.style.height = "auto";
      pinnedBottomRef.current = true;
      pendingScrollRef.current = "smooth";
      setMessages(prev => (prev.some(m => m.id === created.id) ? prev : [...prev, created]));
      lastIdRef.current = Math.max(lastIdRef.current, created.id);
      upsertChatSummaryFromMessage(created, -1);
      if (created.denied_bot_names && created.denied_bot_names.length > 0) {
        setWarning(dtCollabChat("chat.warn.deniedBots", { names: created.denied_bot_names.join(dtCollabChat("common.listSeparator")) }));
      }
      if (created.triggered_bot_ids && created.triggered_bot_ids.length > 0) {
        clearBotWait();
        setAwaitingBotReply(true);
        botWaitTimerRef.current = window.setTimeout(() => setAwaitingBotReply(false), 45_000);
      }
    } catch (cause) {
      setError(cleanError(cause, dtCollabChat("chat.err.sendMessage")));
    } finally {
      setSending(false);
    }
  };

  const sendFile = async (file: File) => {
    if (uploading) return;
    setError("");
    if (file.size === 0) {
      setError(dtCollabChat("chat.err.emptyFile"));
      return;
    }
    if (file.size > DONEBOT_COLLAB_MAX_FILE_BYTES) {
      setError(dtCollabChat("chat.err.fileTooLarge", { name: file.name, size: formatFileSize(file.size) }));
      return;
    }
    const caption = draft.trim();
    setUploading({ name: file.name, percent: 0 });
    try {
      const created = await uploadChatFile(scopeType, targetId, file, caption, percent => {
        setUploading(curr => (curr ? { ...curr, percent } : null));
      });
      if (caption) {
        setDraft("");
        if (textareaRef.current) textareaRef.current.style.height = "auto";
      }
      pinnedBottomRef.current = true;
      pendingScrollRef.current = "smooth";
      setMessages(prev => (prev.some(m => m.id === created.id) ? prev : [...prev, created]));
      lastIdRef.current = Math.max(lastIdRef.current, created.id);
      upsertChatSummaryFromMessage(created, -1);
      onChatFileSent?.();
    } catch (cause) {
      setError(cleanError(cause, dtCollabChat("chat.err.sendFile")));
    } finally {
      setUploading(null);
    }
  };

  const handleDownload = async (fileId: string, fileName: string) => {
    if (downloadingId) return;
    setDownloadingId(fileId);
    setError("");
    try {
      await triggerFileDownload(fileId, fileName);
    } catch (cause) {
      setError(cleanError(cause, dtCollabChat("chat.err.downloadFile")));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const currentTop = el.scrollTop;
    const nearBottom = el.scrollHeight - currentTop - el.clientHeight < 96;
    if (nearBottom) {
      pinnedBottomRef.current = true;
    } else if (currentTop < lastScrollTopRef.current - 2) {
      pinnedBottomRef.current = false;
    }
    lastScrollTopRef.current = currentTop;
  };

  const handleComposerChange = (value: string, selectionStart: number) => {
    setDraft(value);
    setCaretPos(selectionStart);
    setMentionDismissed(false);
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = "auto";
      ta.style.height = `${Math.min(160, ta.scrollHeight)}px`;
    }
  };

  const canInviteTeam = Boolean(team && team.role !== "member");

  return (
    <section
      data-collab-chat={`${scopeType}:${targetId}`}
      onDragOver={e => {
        e.preventDefault();
        setDraggingOver(true);
      }}
      onDragLeave={e => {
        if (e.currentTarget === e.target) setDraggingOver(false);
      }}
      onDrop={e => {
        e.preventDefault();
        setDraggingOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void sendFile(file);
      }}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-app"
    >
      {/* Floating Chat Header matching native ChatHeadPill */}
      {!hideHeader && (
      <header {...dragProps} className="flex h-[54px] shrink-0 items-center justify-between gap-3 px-4 max-md:pl-12">
        <button
          type="button"
          data-collab-chat-head-pill=""
          aria-expanded={rightPanelOpen}
          title={rightPanelOpen ? dtCollabChat("chat.collapseDetails") : dtCollabChat("chat.expandDetails")}
          onClick={() => toggleCollabRightPanel()}
          className={cn(
            "group flex min-w-0 max-w-[min(70%,420px)] items-center gap-2 rounded-full py-[6px] pl-[7px] pr-[13px] text-ink",
            ELEVATED_FLOAT,
            ELEVATED_HOVER,
          )}
        >
          {friend ? (
            <CollabAvatar
              avatarUrl={friend.avatar_url}
              remark={friend.remark}
              nickname={friend.nickname}
              email={friend.email}
              size={26}
            />
          ) : (
            <CollabTeamBadge name={title} avatarUrl={headerAvatarUrl} size={26} />
          )}
          <span dir="auto" className="min-w-0 truncate text-[14px] font-medium leading-5">{title}</span>
          {(team || group) && (
            <span className="shrink-0 text-[12px] text-ink-tertiary">{subtitle}</span>
          )}
          {!rightPanelOpen && (
            <ChevronRight size={13} aria-hidden="true" className="shrink-0 text-ink-tertiary transition-transform group-hover:translate-x-0.5" />
          )}
        </button>

        <div className="flex shrink-0 items-center gap-2">
          {canInviteTeam && team && (
            <button
              type="button"
              data-collab-chat-invite=""
              aria-label={dtCollabChat("chat.inviteTeamMembers")}
              title={dtCollabChat("chat.inviteTeamMembers")}
              onClick={() => openCollabDialog({ kind: "invite-team", teamId: team.id })}
              className={roundButtonCls}
            >
              <UserPlus size={15} className="pointer-events-none" aria-hidden="true" />
            </button>
          )}
          {group && (
            <button
              type="button"
              data-collab-group-add-member=""
              aria-label={dtCollabChat("chat.addFriendsToGroup")}
              title={dtCollabChat("chat.addFriendsToGroup")}
              onClick={() => openCollabDialog({ kind: "add-group-members", groupId: group.id })}
              className={roundButtonCls}
            >
              <UserPlus size={15} className="pointer-events-none" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            data-collab-toggle-panel=""
            aria-label={rightPanelOpen ? dtCollabChat("chat.collapsePanel") : dtCollabChat("chat.expandPanel")}
            title={rightPanelOpen ? dtCollabChat("chat.collapsePanel") : dtCollabChat("chat.expandPanel")}
            aria-pressed={rightPanelOpen}
            onClick={() => toggleCollabRightPanel()}
            className={cn(roundButtonCls, rightPanelOpen && "bg-ink/[0.12]")}
          >
            <PanelRight size={15} className="pointer-events-none" aria-hidden="true" />
          </button>
        </div>
      </header>
      )}

      {draggingOver && (
        <div className="pointer-events-none absolute inset-4 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-app/85 backdrop-blur-xs">
          <div className="rounded-xl bg-menu px-5 py-3 text-[14px] font-medium text-ink shadow-lg ring-1 ring-ink/10">
            {dtCollabChat("chat.dropToSend", { title })}
          </div>
        </div>
      )}

      <div
        ref={scrollRef}
        data-collab-chat-scroller=""
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto px-5 py-4"
      >
        <div ref={contentRef} className="mx-auto flex w-full max-w-[740px] flex-col gap-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-ink-secondary">
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              <span>{dtCollabChat("chat.loadingMessages")}</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-20 text-center">
              {friend ? (
                <CollabAvatar
                  avatarUrl={friend.avatar_url}
                  remark={friend.remark}
                  nickname={friend.nickname}
                  email={friend.email}
                  size={60}
                />
              ) : (
                <CollabTeamBadge name={title} avatarUrl={headerAvatarUrl} size={60} />
              )}
              <div>
                <h2 className="text-[16px] font-semibold text-ink">{title}</h2>
                {subtitle && subtitle !== title && (
                  <p className="mt-0.5 text-[13px] text-ink-secondary">{subtitle}</p>
                )}
              </div>
              <p className="max-w-xs text-[13px] leading-relaxed text-ink-tertiary">
                {isGroupLike ? dtCollabChat("chat.emptyGroupHint") : dtCollabChat("chat.emptyFriendHint")}
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isBot = msg.sender_kind === "bot";
              const mine = !isBot && msg.sender_id === myUserId;
              const prev = messages[idx - 1];
              const showTime = shouldShowTimestamp(prev, msg);
              const senderLabel = mine
                ? myDisplayName
                : displayPersonName({
                  remark: msg.sender_remark,
                  nickname: msg.sender_nickname,
                  email: msg.sender_email,
                });
              const mediaKind = msg.kind === "file" && msg.file_id
                ? classifyChatMediaKind(msg.file_mime, msg.file_name)
                : "file";
              const fileSrc = msg.file_id ? `/api/donebot/collab/chats/files/${encodeURIComponent(msg.file_id)}?inline=1` : "";

              const botMeta = isBot && msg.sender_bot_id ? chatBotById.get(msg.sender_bot_id) : undefined;
              const localBotMeta = botMeta
                && botMeta.owner_user_id === myUserId
                && botMeta.installation_id === overview.identity.installation_id
                ? localBotById.get(botMeta.local_bot_id)
                : undefined;
              const botBadge = isBot ? resolveCollabBotBadgeFromMessage(msg, botMeta, localBotMeta) : null;
              const avatarNode = botBadge ? (
                <CollabBotBadge
                  {...botBadge}
                  size={30}
                  className="mb-0.5"
                />
              ) : (
                <CollabAvatar
                  avatarUrl={mine ? (msg.sender_avatar_url || overview.identity.avatar_url) : msg.sender_avatar_url}
                  remark={mine ? undefined : msg.sender_remark}
                  nickname={mine ? (msg.sender_nickname || overview.identity.nickname) : msg.sender_nickname}
                  email={mine ? (msg.sender_email || overview.identity.email) : msg.sender_email}
                  size={30}
                  className="mb-0.5"
                />
              );

              return (
                <div key={msg.id} data-collab-msg={msg.id} data-collab-msg-kind={isBot ? "bot" : mine ? "self" : "peer"} className="flex flex-col gap-2">
                  {showTime && (
                    <div className="my-1 text-center text-[12px] text-ink-tertiary">
                      {formatMessageStamp(msg.created_at)}
                    </div>
                  )}
                  <div className={cn("group/msg flex items-end gap-2.5", mine ? "justify-end" : "justify-start")}>
                    {!mine && avatarNode}
                    {mine && onConvertToTask && (
                      <button
                        type="button"
                        data-collab-msg-to-task={msg.id}
                        title={dtCollabChat("chat.convertToTeamTask")}
                        aria-label={dtCollabChat("chat.convertToTeamTask")}
                        onClick={() => onConvertToTask(msg)}
                        className="mb-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-ink/[0.06] px-2 py-1 text-[11px] font-medium text-ink-secondary opacity-0 transition-opacity hover:bg-ink/[0.12] hover:text-ink group-hover/msg:opacity-100 focus-visible:opacity-100 touch:opacity-100"
                      >
                        <ListTodo size={12} aria-hidden="true" />{dtCollabChat("chat.convertToTask")}
                      </button>
                    )}
                    <div className={cn("flex max-w-[min(78%,520px)] flex-col gap-1", mine ? "items-end" : "items-start")}>
                      {isBot ? (
                        <div className="flex items-center gap-1.5 px-1 text-[12px] text-ink-tertiary">
                          <span className="font-medium text-ink-secondary">{msg.sender_bot_name || dtCollabChat("common.bot")}</span>
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-accent/14 px-1.5 py-0 text-[10px] font-medium text-accent-text ring-1 ring-inset ring-accent/25">
                            <Bot size={10} aria-hidden="true" />{dtCollabChat("common.bot")}
                          </span>
                          <span>{dtCollabChat("chat.botFrom", { sender: senderLabel })}</span>
                        </div>
                      ) : isGroupLike ? (
                        <div className="flex items-center gap-1.5 px-1 text-[12px] text-ink-tertiary">
                          <span data-collab-msg-sender="">{senderLabel}</span>
                          {memberJobTitles?.[msg.sender_id] && (
                            <span className="rounded-full bg-ink/[0.05] px-1.5 py-0 text-[10px] text-ink-secondary ring-1 ring-inset ring-ink/10">
                              {memberJobTitles[msg.sender_id]}
                            </span>
                          )}
                        </div>
                      ) : null}

                      {msg.kind === "file" && msg.file_id && mediaKind !== "file" ? (
                        <CollabMediaBubble
                          msg={msg}
                          mediaKind={mediaKind}
                          fileSrc={fileSrc}
                          mine={mine}
                          bodyNode={msg.body && isGroupLike ? renderMentionHighlightedText(msg.body, mine) : undefined}
                          onPreview={setPreviewMedia}
                        />
                      ) : msg.kind === "file" && msg.file_id ? (
                        <div
                          className={cn(
                            "flex w-full max-w-[360px] flex-col gap-2 overflow-hidden rounded-[18px] p-2.5",
                            mine
                              ? "rounded-br-[6px] bg-bubble-user text-ink"
                              : "rounded-bl-[6px] bg-card text-ink ring-1 ring-inset ring-ink/[0.07]",
                          )}
                        >
                          <div className="flex items-center gap-2.5 px-1 py-0.5">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ink/[0.08]">
                              <ChatFileIcon name={msg.file_name || ""} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13px] font-medium">{msg.file_name || dtCollabChat("common.unnamedFile")}</div>
                              <div className={cn("text-[11px] tabular-nums", mine ? "opacity-75" : "text-ink-tertiary")}>
                                {formatFileSize(msg.file_size)}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={downloadingId !== null}
                              aria-label={dtCollabChat("chat.downloadFileAria", { name: msg.file_name || dtCollabChat("common.file") })}
                              onClick={() => void handleDownload(msg.file_id!, msg.file_name || "file")}
                              className={cn(
                                "flex size-8 shrink-0 items-center justify-center rounded-full transition-colors",
                                mine ? "bg-white/15 hover:bg-white/25" : "bg-ink/[0.06] text-ink hover:bg-ink/[0.12]",
                              )}
                            >
                              {downloadingId === msg.file_id
                                ? <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                                : <Download size={14} aria-hidden="true" />}
                            </button>
                          </div>
                          {msg.body && (
                            <p className="whitespace-pre-wrap break-words px-1 text-[14px] leading-relaxed">{msg.body}</p>
                          )}
                        </div>
                      ) : (
                        <div
                          className={cn(
                            "whitespace-pre-wrap break-words rounded-[18px] px-3.5 py-2 text-[14px] leading-relaxed",
                            mine
                              ? "rounded-br-[6px] bg-bubble-user text-ink"
                              : isBot
                                ? "rounded-bl-[6px] bg-card text-ink ring-1 ring-inset ring-accent/28"
                                : "rounded-bl-[6px] bg-card text-ink ring-1 ring-inset ring-ink/[0.07]",
                          )}
                        >
                          {isGroupLike ? renderMentionHighlightedText(msg.body, mine) : msg.body}
                        </div>
                      )}
                    </div>
                    {!mine && onConvertToTask && (
                      <button
                        type="button"
                        data-collab-msg-to-task={msg.id}
                        title={dtCollabChat("chat.convertToTeamTask")}
                        aria-label={dtCollabChat("chat.convertToTeamTask")}
                        onClick={() => onConvertToTask(msg)}
                        className="mb-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-ink/[0.06] px-2 py-1 text-[11px] font-medium text-ink-secondary opacity-0 transition-opacity hover:bg-ink/[0.12] hover:text-ink group-hover/msg:opacity-100 focus-visible:opacity-100 touch:opacity-100"
                      >
                        <ListTodo size={12} aria-hidden="true" />{dtCollabChat("chat.convertToTask")}
                      </button>
                    )}
                    {mine && avatarNode}
                  </div>
                </div>
              );
            })
          )}
          {awaitingBotReply && (
            <div role="status" className="flex items-center gap-2 px-1 py-1 text-[12px] text-ink-secondary">
              <Loader2 size={13} className="animate-spin text-accent-text" aria-hidden="true" />
              <span>{dtCollabChat("chat.awaitingBotReply")}</span>
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 px-5 pb-4 pt-1">
        <div className="relative mx-auto flex w-full max-w-[740px] flex-col gap-2">
          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-3 py-2 text-[12px] text-danger ring-1 ring-inset ring-danger/20">
              <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="flex-1">{error}</span>
              <button type="button" aria-label={dtCollabChat("chat.dismissAlert")} onClick={() => setError("")} className="text-danger/70 hover:text-danger">
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          )}

          {warning && (
            <div role="status" className="flex items-start gap-2 rounded-xl bg-amber-500/12 px-3 py-2 text-[12px] text-amber-300 ring-1 ring-inset ring-amber-500/25">
              <ShieldAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="flex-1">{warning}</span>
              <button type="button" aria-label={dtCollabChat("chat.dismissAlert")} onClick={() => setWarning("")} className="opacity-70 hover:opacity-100">
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          )}

          {uploading && (
            <div role="status" className="flex flex-col gap-1.5 rounded-xl bg-composer px-3.5 py-2.5 ring-1 ring-inset ring-ink/[0.08]">
              <div className="flex items-center justify-between text-[12px]">
                <span className="truncate font-medium text-ink">{dtCollabChat("chat.uploadingFile", { name: uploading.name })}</span>
                <span className="shrink-0 tabular-nums text-ink-secondary">{uploading.percent}%</span>
              </div>
              <progress
                aria-label={dtCollabChat("chat.uploadProgressAria", { name: uploading.name })}
                className="donebot-upload-progress"
                max={100}
                value={uploading.percent}
              />
            </div>
          )}

          {mentionMatch && mentionItems.length > 0 && (
            <CollabMentionMenu
              items={mentionItems}
              activeKey={selectableMentionItems[mentionIdx]?.key ?? null}
              myUserId={myUserId}
              myInstallId={overview.identity.installation_id}
              localBotById={localBotById}
              onSelect={insertMentionItem}
            />
          )}

          <div className="flex items-end gap-2 rounded-[24px] bg-composer px-2.5 py-2 shadow-[0_1px_4px_rgb(0_0_0/0.12)] ring-1 ring-inset ring-ink/[0.08] focus-within:ring-ink/[0.18]">
            <input
              ref={fileInputRef}
              id={fileInputId}
              type="file"
              className="sr-only"
              onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void sendFile(file);
              }}
            />
            <button
              type="button"
              data-collab-chat-attach=""
              disabled={Boolean(uploading)}
              aria-label={dtCollabChat("chat.attachFile")}
              title={dtCollabChat("chat.attachFile")}
              onClick={() => fileInputRef.current?.click()}
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-ink/[0.08] hover:text-ink disabled:opacity-45"
            >
              <Plus size={18} aria-hidden="true" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              data-collab-chat-input=""
              aria-label={dtCollabChat("chat.messageTarget", { title })}
              placeholder={hasMentionTargets ? dtCollabChat("chat.messageTargetMention", { title }) : dtCollabChat("chat.messageTarget", { title })}
              value={draft}
              onChange={e => handleComposerChange(e.target.value, e.target.selectionStart ?? e.target.value.length)}
              onClick={e => setCaretPos(e.currentTarget.selectionStart ?? draft.length)}
              onKeyUp={e => setCaretPos(e.currentTarget.selectionStart ?? draft.length)}
              onKeyDown={e => {
                if (mentionMatch && mentionItems.length > 0 && !imeComposing(e.nativeEvent)) {
                  if (e.key === "ArrowDown" && selectableMentionItems.length > 0) {
                    e.preventDefault();
                    setMentionIdx(prev => (prev + 1) % selectableMentionItems.length);
                    return;
                  }
                  if (e.key === "ArrowUp" && selectableMentionItems.length > 0) {
                    e.preventDefault();
                    setMentionIdx(prev => (prev - 1 + selectableMentionItems.length) % selectableMentionItems.length);
                    return;
                  }
                  if ((e.key === "Enter" || e.key === "Tab") && selectableMentionItems[mentionIdx]) {
                    e.preventDefault();
                    insertMentionItem(selectableMentionItems[mentionIdx]!);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setMentionDismissed(true);
                    return;
                  }
                }
                if (e.key === "Enter" && !e.shiftKey && !imeComposing(e.nativeEvent)) {
                  e.preventDefault();
                  void sendText();
                }
              }}
              disabled={sending}
              className="max-h-40 min-h-[32px] flex-1 resize-none bg-transparent py-1.5 text-[14px] leading-5 text-ink outline-none placeholder:text-ink-tertiary"
            />

            {hasMentionTargets && (
              <button
                type="button"
                data-collab-chat-at-btn=""
                aria-label={dtCollabChat("chat.mentionAria")}
                title={dtCollabChat("chat.mentionTitle")}
                onClick={triggerAtPicker}
                className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-ink/[0.08] hover:text-ink"
              >
                <AtSign size={16} aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              data-collab-chat-send=""
              disabled={sending || !draft.trim()}
              aria-label={dtCollabChat("chat.sendMessageAria")}
              onClick={() => void sendText()}
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-full transition-colors",
                draft.trim() && !sending
                  ? "bg-accent text-accent-ink hover:opacity-90"
                  : "bg-ink/[0.08] text-ink-tertiary",
              )}
            >
              {sending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <ArrowUp size={16} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
      <CollabMediaPreviewDialog
        preview={previewMedia}
        downloading={downloadingId !== null}
        onClose={() => setPreviewMedia(null)}
        onDownload={(fileId, fileName) => void handleDownload(fileId, fileName)}
      />
    </section>
  );
}
