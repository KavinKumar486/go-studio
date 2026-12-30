"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PromptBox } from "@/components/PromptBox";
import { PlanCard } from "@/components/PlanCard";
import { ProgressCard } from "@/components/ProgressCard";
import { QuestionCard } from "@/components/QuestionCard";
import { ResultCard } from "@/components/ResultCard";
import { AuthModal } from "@/components/AuthModal";
import type { PublicUser } from "@/lib/auth";
import { DEFAULT_EDIT_IMAGE_MODEL, DEFAULT_NEW_IMAGE_MODEL, EDIT_IMAGE_MODELS, NEW_IMAGE_MODELS, isAllowedModelForMode } from "@/lib/models";
import type { RunSnapshot } from "@/lib/types";

interface AttachedImage { name: string; dataUrl: string }
interface PendingDraft { draft: string; attachment?: AttachedImage; model: string; mode: "image" | "video" }
interface Turn { requestKey: string; runId?: string; prompt: string; snapshot: RunSnapshot; approvedChanges?: string[]; attachment?: AttachedImage }
interface Chat { id: string; title: string; conversationId: string; turns: Turn[]; updatedAt: number; incognito?: boolean }
const STORAGE_PREFIX = "gostudio.creative-agent.chats.v1.";
const makeChat = (incognito = false): Chat => ({ id: crypto.randomUUID(), title: "New chat", conversationId: "", turns: [], updatedAt: Date.now(), ...(incognito ? { incognito: true } : {}) });
const loadUserChats = (userId: string): Chat[] => {
  try {
    const saved = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    const parsed = saved ? JSON.parse(saved) as Chat[] : [];
    return Array.isArray(parsed) ? parsed.filter((chat) => Array.isArray(chat.turns) && chat.turns.length > 0) : [];
  } catch {
    return [];
  }
};

export default function CreativeApp({ runnerMode, initialUser }: { runnerMode: "mock" | "fal"; initialUser: PublicUser | null }) {
  const [user, setUser] = useState<PublicUser | null>(initialUser);
  const [authOpen, setAuthOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<PendingDraft | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [incognitoChats, setIncognitoChats] = useState<Chat[]>([]);
  const [incognito, setIncognito] = useState(false);
  const [activeId, setActiveId] = useState("");
  const [draftChat, setDraftChat] = useState<Chat | null>(null);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<AttachedImage | undefined>();
  const [mode, setMode] = useState<"image" | "video">("image");
  const [model, setModel] = useState<string>(DEFAULT_NEW_IMAGE_MODEL);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [notice, setNotice] = useState("");
  const hydrated = useRef(false);
  const streams = useRef(new Map<string, EventSource>());
  const reconnecting = useRef(new Set<string>());

  const activeChat = useMemo(() => chats.find((chat) => chat.id === activeId) ?? incognitoChats.find((chat) => chat.id === activeId) ?? (draftChat?.id === activeId ? draftChat : undefined), [chats, incognitoChats, activeId, draftChat]);
  const turns = activeChat?.turns ?? [];
  const isEdit = Boolean(attachment);
  const availableModels = isEdit ? EDIT_IMAGE_MODELS : NEW_IMAGE_MODELS;

  useEffect(() => {
    setModel((current) => isAllowedModelForMode(current, isEdit) ? current : (isEdit ? DEFAULT_EDIT_IMAGE_MODEL : DEFAULT_NEW_IMAGE_MODEL));
  }, [isEdit]);

  useEffect(() => {
    if (incognito) document.documentElement.setAttribute("data-incognito", "true");
    else document.documentElement.removeAttribute("data-incognito");
    return () => { document.documentElement.removeAttribute("data-incognito"); };
  }, [incognito]);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest(".chat-menu-wrap")) setOpenMenuId(null);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setOpenMenuId(null); };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("mousedown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
  }, [openMenuId]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest(".user-menu-wrap")) setUserMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setUserMenuOpen(false); };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("mousedown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
  }, [userMenuOpen]);

  useEffect(() => {
    if (user) {
      setChats(loadUserChats(user.id));
    } else {
      setChats([]);
    }
    const fresh = makeChat(incognito);
    setDraftChat(fresh);
    setActiveId(fresh.id);
    hydrated.current = true;
  }, [user?.id]);

  useEffect(() => {
    if (hydrated.current && user) {
      localStorage.setItem(`${STORAGE_PREFIX}${user.id}`, JSON.stringify(chats.filter((chat) => chat.turns.length > 0)));
    }
  }, [chats, user]);

  const updateTurn = useCallback((chatId: string, requestKey: string, update: (turn: Turn) => Turn) => {
    const apply = (current: Chat[]) => current.map((chat) => {
      if (chat.id !== chatId) return chat;
      const turns = chat.turns.map((turn) => turn.requestKey === requestKey ? update(turn) : turn);
      const responseConversation = turns.find((turn) => turn.requestKey === requestKey)?.snapshot.conversationRef;
      return { ...chat, ...(responseConversation ? { conversationId: responseConversation } : {}), updatedAt: Date.now(), turns };
    });
    setChats(apply);
    setIncognitoChats(apply);
  }, []);

  const watchRun = useCallback((chatId: string, requestKey: string, runId: string) => {
    streams.current.get(runId)?.close();
    const stream = new EventSource(`/api/runs/${encodeURIComponent(runId)}`);
    streams.current.set(runId, stream);
    stream.onmessage = (event) => {
      try {
        const snapshot = JSON.parse(event.data) as RunSnapshot;
        updateTurn(chatId, requestKey, (turn) => ({ ...turn, runId, prompt: snapshot.prompt, snapshot }));
        if (snapshot.phase === "finished") { stream.close(); streams.current.delete(runId); }
      } catch { setNotice("A progress update could not be read. Reopen this chat to reconnect."); }
    };
    stream.onerror = () => { if (stream.readyState === EventSource.CLOSED) setNotice("Connection paused. Your run is saved and will reconnect when available."); };
  }, [updateTurn]);

  const reconnectSavedRun = useCallback(async (chatId: string, turn: Turn) => {
    const runId = turn.runId;
    if (!runId || streams.current.has(runId) || reconnecting.current.has(runId)) return;
    reconnecting.current.add(runId);
    try {
      const probe = await fetch(`/api/runs/${encodeURIComponent(runId)}`, { cache: "no-store" });
      if (probe.ok) {
        await probe.body?.cancel();
        watchRun(chatId, turn.requestKey, runId);
        setNotice("");
        return;
      }
      await probe.body?.cancel();
      if (probe.status !== 404) throw new Error("Could not reconnect to the saved run.");
      const recovery = await fetch("/api/runs/recover", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot: turn.snapshot, imageData: turn.attachment?.dataUrl, imageName: turn.attachment?.name }),
      });
      const result = await recovery.json() as { error?: string; runId?: string; snapshot?: RunSnapshot };
      if (!recovery.ok || !result.runId || !result.snapshot) throw new Error(result.error ?? "Could not restore this run.");
      updateTurn(chatId, turn.requestKey, (saved) => ({ ...saved, runId: result.runId, prompt: result.snapshot!.prompt, snapshot: result.snapshot! }));
      watchRun(chatId, turn.requestKey, result.runId);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not reconnect to the saved run.");
    } finally { reconnecting.current.delete(runId); }
  }, [updateTurn, watchRun]);

  useEffect(() => {
    if (!activeChat) return;
    for (const turn of activeChat.turns) {
      if (turn.runId && turn.snapshot.phase !== "finished" && !streams.current.has(turn.runId)) void reconnectSavedRun(activeChat.id, turn);
    }
  }, [activeChat, reconnectSavedRun]);

  useEffect(() => () => { for (const stream of streams.current.values()) stream.close(); }, []);

  const appendTurn = (chatId: string, turn: Turn, isIncognito = false) => {
    const setter = isIncognito ? setIncognitoChats : setChats;
    setter((current) => current.map((chat) => chat.id === chatId ? { ...chat, title: chat.turns.length === 0 ? turn.prompt.slice(0, 32) : chat.title, updatedAt: Date.now(), turns: [...chat.turns, turn] } : chat));
  };

  const sendPrompt = async (text: string, options: { requestKey?: string; ask?: boolean; chatId?: string; retryExisting?: boolean; attachment?: AttachedImage; model?: string } = {}) => {
    const targetId = options.chatId ?? activeChat?.id;
    const chat = chats.find((item) => item.id === targetId) ?? incognitoChats.find((item) => item.id === targetId) ?? (draftChat?.id === targetId ? draftChat : undefined);
    if (!chat || busy || !text.trim()) return;
    if (mode === "video" && !options.retryExisting) {
      setNotice("Video generation is not available at the moment.");
      return;
    }
    if (!user) {
      const selectedModel = options.model ?? (isAllowedModelForMode(model, Boolean(options.attachment)) ? model : (options.attachment ? DEFAULT_EDIT_IMAGE_MODEL : DEFAULT_NEW_IMAGE_MODEL));
      setPendingDraft({ draft: text, attachment: options.attachment, model: selectedModel, mode });
      setAuthOpen(true);
      return;
    }
    const isIncognito = Boolean(chat.incognito);
    const requestKey = options.requestKey ?? crypto.randomUUID();
    const image = options.attachment;
    const selectedModel = options.model ?? (isAllowedModelForMode(model, Boolean(image)) ? model : (image ? DEFAULT_EDIT_IMAGE_MODEL : DEFAULT_NEW_IMAGE_MODEL));
    const prompt = mode === "video" && !/^create a video:/i.test(text) ? `Create a video: ${text.trim()}` : text.trim();
    const localSnapshot: RunSnapshot = { runId: "", requestKey, conversationId: chat.conversationId, phase: "queued", status: "running", prompt, model: selectedModel, outputText: "Sending your request…", plan: [], artifacts: [] };
    if (options.retryExisting) updateTurn(chat.id, requestKey, (turn) => ({ ...turn, prompt, snapshot: localSnapshot, attachment: image }));
    else {
      const targetList = isIncognito ? incognitoChats : chats;
      if (!targetList.some((item) => item.id === chat.id)) {
        const setter = isIncognito ? setIncognitoChats : setChats;
        setter((current) => [{ ...chat, title: prompt.slice(0, 32), updatedAt: Date.now(), turns: [{ requestKey, prompt, snapshot: localSnapshot, attachment: image }] }, ...current]);
        setDraftChat(null);
      } else appendTurn(chat.id, { requestKey, prompt, snapshot: localSnapshot, attachment: image }, isIncognito);
    }
    setDraft(""); setAttachment(undefined); setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/runs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, requestKey, conversationId: chat.conversationId, askFirst: false, imageData: image?.dataUrl, imageName: image?.name, model: selectedModel }) });
      const body = await response.json() as { error?: string; runId?: string; snapshot?: RunSnapshot };
      if (!response.ok || !body.runId || !body.snapshot) throw new Error(body.error ?? "Could not start the run.");
      updateTurn(chat.id, requestKey, (turn) => ({ ...turn, runId: body.runId, snapshot: body.snapshot! }));
      watchRun(chat.id, requestKey, body.runId);
    } catch (error) {
      updateTurn(chat.id, requestKey, (turn) => ({ ...turn, snapshot: { ...turn.snapshot, phase: "finished", status: "failed", error: error instanceof Error ? error.message : "Could not reach the app.", outputText: "The request did not start." } }));
    } finally { setBusy(false); }
  };

  const attachImage = async (file: File) => {
    if (!/^image\/(?:png|jpeg|webp)$/i.test(file.type)) { setNotice("Choose a PNG, JPEG, or WebP image."); return; }
    if (file.size > 20 * 1024 * 1024) { setNotice("Choose an image smaller than 20 MB."); return; }
    try {
      const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not prepare that image.");
      context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
      const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
      if (dataUrl.length > 900_000) throw new Error("That image is still too large after resizing. Choose another image.");
      setAttachment({ name: file.name, dataUrl }); setNotice("");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not prepare that image."); }
  };

  const postAction = async (turn: Turn, action: string, text?: string) => {
    if (!turn.runId) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`/api/runs/${encodeURIComponent(turn.runId)}/${action === "stop" ? "cancel" : "answer"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action === "stop" ? {} : { action, text }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "That action could not be completed.");
      setNotice("");
    } catch (error) { setNotice(error instanceof Error ? error.message : "That action could not be completed."); }
    finally { setBusy(false); }
  };

  const cancelChatRuns = async (chat: Chat) => {
    const activeTurns = chat.turns.filter((turn) => turn.runId && turn.snapshot.phase !== "finished");
    for (const turn of activeTurns) {
      const response = await fetch(`/api/runs/${encodeURIComponent(turn.runId!)}/cancel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not cancel the active run.");
      streams.current.get(turn.runId!)?.close();
      streams.current.delete(turn.runId!);
    }
    for (const turn of chat.turns) {
      if (turn.runId) { streams.current.get(turn.runId)?.close(); streams.current.delete(turn.runId); }
    }
  };

  const leaveActiveIncognitoIfNeeded = async (): Promise<boolean> => {
    if (!activeChat?.incognito) return true;
    const hasActive = activeChat.turns.some((turn) => turn.snapshot.phase !== "finished");
    if (!hasActive) return true;
    if (!window.confirm("A run is active in this incognito chat. Cancel it and leave?")) return false;
    try {
      await cancelChatRuns(activeChat);
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not cancel the active run.");
      return false;
    }
  };

  const newChat = async (nextIncognito = incognito) => {
    if (!(await leaveActiveIncognitoIfNeeded())) return;
    const chat = makeChat(nextIncognito);
    setDraftChat(chat); setActiveId(chat.id); setDraft(""); setAttachment(undefined); setNotice(""); setMobileSidebar(false);
  };

  const toggleIncognito = async () => {
    if (!(await leaveActiveIncognitoIfNeeded())) return;
    const next = !incognito;
    setIncognito(next);
    const chat = makeChat(next);
    setDraftChat(chat); setActiveId(chat.id); setDraft(""); setAttachment(undefined); setNotice(""); setMobileSidebar(false);
  };

  const selectRecentChat = async (chatId: string) => {
    if (chatId === activeChat?.id) { setMobileSidebar(false); return; }
    if (!(await leaveActiveIncognitoIfNeeded())) return;
    setIncognito(false);
    setActiveId(chatId); setDraft(""); setAttachment(undefined); setNotice(""); setMobileSidebar(false);
  };

  const deleteChat = async (chat: Chat) => {
    setDeletingId(chat.id); setNotice("");
    try {
      await cancelChatRuns(chat);
      setChats((current) => current.filter((item) => item.id !== chat.id));
      setConfirmDeleteId(null);
      if (activeChat?.id === chat.id) {
        const next = makeChat(incognito);
        setDraftChat(next); setActiveId(next.id); setDraft(""); setAttachment(undefined); setMobileSidebar(false);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not cancel the active run. Chat was kept.");
    } finally {
      setDeletingId(null);
    }
  };

  const saveRename = (chatId: string) => {
    const nextTitle = renameValue.trim();
    if (!nextTitle) return;
    setChats((current) => current.map((item) => item.id === chatId ? { ...item, title: nextTitle } : item));
    setRenamingId(null);
    setRenameValue("");
  };

  const handleAuthSuccess = (nextUser: PublicUser) => {
    setUser(nextUser);
    setAuthOpen(false);
    if (pendingDraft) {
      setDraft(pendingDraft.draft);
      setAttachment(pendingDraft.attachment);
      setModel(pendingDraft.model);
      setMode(pendingDraft.mode);
      setPendingDraft(null);
      
      setTimeout(() => document.querySelector<HTMLTextAreaElement>(".composer textarea")?.focus(), 0);
    } else {
      setNotice("");
    }
  };

  const logout = async () => {
    setUserMenuOpen(false);
    for (const stream of streams.current.values()) stream.close();
    streams.current.clear();
    try { await fetch("/api/auth/logout", { method: "POST" }); } catch { /* ignore */ }
    setUser(null);
    setChats([]);
    setIncognitoChats([]);
    setIncognito(false);
    const fresh = makeChat(false);
    setDraftChat(fresh);
    setActiveId(fresh.id);
    setDraft("");
    setAttachment(undefined);
    setNotice("Signed out.");
  };

  const startFollowup = (turn: Turn) => {
    setDraft("");
    setNotice("Describe the next change below. It will be saved in this conversation.");
    document.querySelector<HTMLTextAreaElement>(".composer textarea")?.focus();
    if (turn.snapshot.artifacts[0]) setDraft("Make a follow-up edit: ");
  };
  const retry = (turn: Turn) => sendPrompt(turn.prompt, { requestKey: turn.runId ? crypto.randomUUID() : turn.requestKey, ask: false, retryExisting: !turn.runId, attachment: turn.attachment, model: turn.snapshot.model });
  const examples = ["Generate a square image of a red bicycle against a white wall.", "Add a soft sunset glow to a mountain landscape", "Create a short video of a paper boat floating"];

  return <main className="app-shell">
    <aside className={`sidebar ${mobileSidebar ? "mobile-open" : ""}`}>
      <div className="brand"><span className="brand-mark">g</span><span>gostudio<span className="brand-dot">.</span></span><button className="close-sidebar" onClick={() => setMobileSidebar(false)} aria-label="Close sidebar">×</button></div>
      <button className="new-chat" onClick={() => void newChat()}><span>＋</span> New chat <kbd>⌘ K</kbd></button>
      <div className="sidebar-label">RECENT</div>
      <nav className="chat-list">{chats.filter((chat) => chat.turns.length > 0).slice().sort((a, b) => b.updatedAt - a.updatedAt).map((chat) => <div key={chat.id}>
        {renamingId === chat.id ? <form className="chat-rename-form" onSubmit={(event) => { event.preventDefault(); saveRename(chat.id); }}>
          <input value={renameValue} onChange={(event) => setRenameValue(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") { setRenamingId(null); setRenameValue(""); } }} autoFocus aria-label="Rename chat" />
          <div>
            <button type="submit" className="button-primary" disabled={!renameValue.trim()}>Save</button>
            <button type="button" className="button-secondary" onClick={() => { setRenamingId(null); setRenameValue(""); }}>Cancel</button>
          </div>
        </form> : <div className="chat-row">
          <button className={`chat-link ${chat.id === activeChat?.id ? "active" : ""}`} onClick={() => void selectRecentChat(chat.id)}><span className="chat-glyph">◇</span><span>{chat.title}</span></button>
          <div className="chat-menu-wrap">
            <button type="button" className="chat-delete" aria-label={`Options for ${chat.title}`} aria-haspopup="menu" aria-expanded={openMenuId === chat.id} title="Chat options" onClick={() => { setConfirmDeleteId(null); setOpenMenuId(openMenuId === chat.id ? null : chat.id); }} disabled={deletingId === chat.id}>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3" cy="8" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle cx="13" cy="8" r="1.4" /></svg>
            </button>
            {openMenuId === chat.id && <div className="chat-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); setConfirmDeleteId(null); setRenamingId(chat.id); setRenameValue(chat.title); }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                <span>Rename</span>
              </button>
              <button type="button" role="menuitem" className="danger" onClick={() => { setOpenMenuId(null); setConfirmDeleteId(chat.id); }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /></svg>
                <span>Delete</span>
              </button>
            </div>}
          </div>
        </div>}
        {confirmDeleteId === chat.id && <div className="delete-confirm" role="alertdialog" aria-label="Confirm delete chat">
          <p>Removes this chat from this browser</p>
          <div>
            <button type="button" className="button-primary" onClick={() => void deleteChat(chat)} disabled={deletingId === chat.id}>{deletingId === chat.id ? "Deleting…" : "Delete"}</button>
            <button type="button" className="button-secondary" onClick={() => setConfirmDeleteId(null)} disabled={deletingId === chat.id}>Cancel</button>
          </div>
        </div>}
      </div>)}</nav>
      <div className="sidebar-foot"><span className="mock-indicator" /> {runnerMode === "mock" ? "Mock studio" : "fal Agent"} <span className="foot-note">{runnerMode.toUpperCase()}</span></div>
    </aside>
    {mobileSidebar && <button aria-label="Close menu overlay" className="sidebar-overlay" onClick={() => setMobileSidebar(false)} />}
    <section className="workspace">
      <header className="topbar"><button className="mobile-menu" aria-label="Open menu" onClick={() => setMobileSidebar(true)}>☰</button><div className="top-title">Creative agent <span>⌄</span></div><div className="top-right"><button type="button" className={`incognito-icon-btn ${incognito ? "active" : ""}`} aria-pressed={incognito} aria-label={incognito ? "Turn off incognito" : "Turn on incognito"} title={incognito ? "Turn off incognito" : "Turn on incognito"} onClick={() => void toggleIncognito()}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 11h16" /><path d="M6.5 11l1.2-5.5A1.5 1.5 0 0 1 9.16 4.3h5.68a1.5 1.5 0 0 1 1.46 1.2L17.5 11" /><circle cx="8" cy="16.5" r="2.7" /><circle cx="16" cy="16.5" r="2.7" /><path d="M10.7 16.5h2.6" /></svg></button><span className="top-badge">V1 · {runnerMode === "mock" ? "MOCK" : "FAL"}</span>{user ? <div className="user-menu-wrap"><button type="button" className="avatar user-avatar-btn" aria-label={`Account menu for ${user.name}`} aria-haspopup="menu" aria-expanded={userMenuOpen} onClick={() => setUserMenuOpen((open) => !open)}>{(user.name || user.email).slice(0, 1).toUpperCase()}</button>{userMenuOpen && <div className="user-menu" role="menu"><div className="user-menu-meta"><strong>{user.name}</strong><span>{user.email}</span></div><button type="button" role="menuitem" onClick={() => void logout()}>Log out</button></div>}</div> : <button type="button" className="login-btn" onClick={() => setAuthOpen(true)}>Log in</button>}</div></header>
      <div className="thread" key={activeChat?.id ?? "none"}>
        {(incognito || activeChat?.incognito) && <div className="incognito-banner" role="status">Not saved in this browser. Prompts are still sent to fal.</div>}
        {!turns.length ? <div className="empty-state"><div className="empty-orbit"><span>✳</span><i>✦</i></div><div className="overline">YOUR CREATIVE SPACE</div><h1>What do you want<br />to make today?</h1><p>Describe an image or video. I’ll show a plan and approximate cost before I start.</p><div className="example-grid">{examples.map((example, index) => <button key={example} onClick={() => { setDraft(example); if (index === 2) setMode("video"); }}><span>{["▧", "✦", "▷"][index]}</span><span>{example}</span><b>↗</b></button>)}</div></div> : <div className="turn-list">{turns.map((turn) => <article className="turn" key={turn.requestKey}>
          <div className="user-line"><div className="user-avatar">K</div><div><div className="message-label">YOU <span>· YOUR REQUEST</span></div><p>{turn.prompt}</p>{turn.attachment && <div className="message-attachment"><img src={turn.attachment.dataUrl} alt={`Attached reference: ${turn.attachment.name}`} /><span>{turn.attachment.name}</span></div>}</div></div>
          <div className="agent-line"><div className="agent-avatar">✳</div><div className="agent-content"><div className="message-label">CREATIVE AGENT <span>· {turn.snapshot.phase === "waiting_for_approval" ? "Plan ready" : turn.snapshot.phase === "finished" ? turn.snapshot.status : "Working"}</span></div>
            {turn.snapshot.phase === "waiting_for_approval" && <PlanCard snapshot={turn.snapshot} busy={busy} onProceed={() => { if (activeChat) updateTurn(activeChat.id, turn.requestKey, (current) => ({ ...current, approvedChanges: current.snapshot.plan.map((step) => step.label) })); void postAction(turn, "approve"); }} onUpdate={(prompt) => postAction(turn, "edit", prompt)} onCancel={() => postAction(turn, "reject")} />}
            {(turn.snapshot.phase === "queued" || turn.snapshot.phase === "running" || turn.snapshot.phase === "cancelling") && <ProgressCard snapshot={turn.snapshot} onStop={() => postAction(turn, "stop")} />}
            {turn.snapshot.phase === "waiting_for_input" && <QuestionCard snapshot={turn.snapshot} busy={busy} onAnswer={(text) => postAction(turn, "answer", text)} onCancel={() => postAction(turn, "stop")} />}
            {turn.snapshot.phase === "finished" && <ResultCard snapshot={turn.snapshot} onRetry={() => retry(turn)} onFollowup={() => startFollowup(turn)} />}
          </div></div>
        </article>)}</div>}
      </div>
      <div className="composer-wrap"><div className="composer-notice" aria-live="polite">{notice}</div><PromptBox value={draft} onChange={setDraft} onSubmit={() => void sendPrompt(draft, { attachment, model })} disabled={busy || turns.some((turn) => turn.snapshot.phase !== "finished")} mode={mode} onMode={setMode} models={availableModels} model={model} onModel={setModel} incognito={incognito || Boolean(activeChat?.incognito)} attachment={attachment} onAttach={(file) => void attachImage(file)} onRemoveAttachment={() => setAttachment(undefined)} /><div className="fine-print">AI can make mistakes. Review the result carefully.</div></div>
    </section>
    <AuthModal open={authOpen} initialMode="login" hasPendingDraft={Boolean(pendingDraft?.draft || pendingDraft?.attachment)} onClose={() => setAuthOpen(false)} onSuccess={handleAuthSuccess} />
  </main>;
}
