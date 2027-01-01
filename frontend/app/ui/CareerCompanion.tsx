"use client";

import { usePathname } from "next/navigation";
import Image from "next/image";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { apiFetch, apiJson } from "../lib/api";

type Pose = "thoughtful" | "cheerful" | "waving" | "curious" | "excited" | "listening" | "sleepy";
type Position = { x: number; y: number };
type ChatSource = { type: string; title: string; path: string };
type ChatMessage = { id: string; role: "user" | "assistant"; content: string; sources?: ChatSource[] };
type ConversationResponse = { id: string; title: string };
type MessageResponse = { id: string; role: "user" | "assistant"; content: string; sources?: ChatSource[] };

const pageMessages: Array<{ match: (path: string) => boolean; title: string; message: string; actions: string[]; pose: Pose }> = [
  { match: p => p.startsWith("/welcome"), title: "Your career co-pilot", message: "Ask me about how FuturePath works, its architecture, or the engineering concepts behind it.", actions: ["Explain FuturePath architecture", "How does R1 resume processing work?"], pose: "cheerful" },
  { match: p => p.startsWith("/r1"), title: "Resume intelligence guide", message: "I can explain the R1 workflow and the engineering behind resume processing.", actions: ["Explain the R1 workflow", "How is career data stored?"], pose: "excited" },
  { match: p => p.startsWith("/target-roles"), title: "Career intelligence guide", message: "Ask me how target roles, requirements and gap analysis work in the FuturePath system.", actions: ["Explain R2 gap analysis", "How are requirements reviewed?"], pose: "curious" },
  { match: p => p.startsWith("/architecture"), title: "Architecture learning guide", message: "Ask about the actual FuturePath architecture, implementation decisions and engineering trade-offs.", actions: ["Explain the system architecture", "How does asynchronous processing work?"], pose: "thoughtful" },
];

const poseAssets: Record<Pose, string> = {
  thoughtful: "/companion/thoughtful.webp", cheerful: "/companion/cheerful.webp",
  waving: "/companion/waving.webp", curious: "/companion/curious.webp",
  excited: "/companion/excited.webp", listening: "/companion/listening.webp",
  sleepy: "/companion/sleepy.webp",
};

const makeId = () => `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;

function initialPosition(pathname: string): Position {
  if (typeof window === "undefined") return { x: 38, y: 90 };
  const isLibrary = pathname.startsWith("/architecture/mastery");
  const isArchitectureExplorer = pathname === "/architecture";
  const companionWidth = window.innerWidth <= 700 ? 88 : 138;
  return {
    x: isLibrary || isArchitectureExplorer ? Math.max(8, Math.round(window.innerWidth * 0.70 - companionWidth)) : 38,
    y: isLibrary || isArchitectureExplorer ? 66 : Math.max(90, window.innerHeight - 250),
  };
}

export default function CareerCompanion() {
  const pathname = usePathname() || "/";
  const [openState, setOpenState] = useState<{ pathname: string; value: boolean } | null>(null);
  const open = openState?.pathname === pathname && openState.value;
  const setOpen = (value: boolean | ((current: boolean) => boolean)) => {
    setOpenState(current => ({ pathname, value: typeof value === "function" ? value(current?.pathname === pathname && current.value) : value }));
  };
  const [resting, setResting] = useState(false);
  const [positionState, setPositionState] = useState<{ pathname: string; value: Position } | null>(null);
  const position = positionState?.pathname === pathname ? positionState.value : initialPosition(pathname);
  const [isDragging, setIsDragging] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const historyLoadedRef = useRef(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const dragStart = useRef<{ pointerX: number; pointerY: number; x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const suppressClick = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const chatStartedRef = useRef(false);

  const context = pageMessages.find(item => item.match(pathname)) ?? {
    title: "Your FuturePath companion",
    message: "Ask me about the FuturePath project, architecture, APIs and engineering decisions.",
    actions: ["Explain FuturePath architecture"],
    pose: "waving" as const,
  };

  useEffect(() => {
    Object.values(poseAssets).forEach(src => {
      const image = new window.Image();
      image.decoding = "async";
      image.src = src;
    });
  }, []);

  useEffect(() => {
    const onResize = () => {
      const current = positionState?.pathname === pathname ? positionState.value : initialPosition(pathname);
      setPositionState({
        pathname,
        value: {
          x: Math.max(8, Math.min(current.x, window.innerWidth - (resting ? 68 : window.innerWidth <= 700 ? 88 : 138))),
          y: Math.max(8, Math.min(current.y, window.innerHeight - (resting ? 94 : window.innerWidth <= 700 ? 120 : 184))),
        },
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [pathname, positionState, resting]);

  useEffect(() => {
    if (!open || historyLoadedRef.current) return;
    let active = true;
    historyLoadedRef.current = true;
    apiJson<ConversationResponse[]>("/companion/v1/conversations?limit=1")
      .then(async conversations => {
        if (!active || !conversations.length) return;
        const latest = conversations[0];
        if (chatStartedRef.current) return;
        const previous = await apiJson<MessageResponse[]>(`/companion/v1/conversations/${latest.id}/messages?limit=50`);
        if (active && !chatStartedRef.current) {
          setConversationId(latest.id);
          setMessages(previous.map(item => ({ id: item.id, role: item.role, content: item.content, sources: item.sources ?? [] })));
        }
      })
      .catch(err => {
        if (active) setError(err instanceof Error ? err.message : "Could not load conversation history.");
      });
    return () => { active = false; };
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!position || event.button !== 0) return;
    dragStart.current = { pointerX: event.clientX, pointerY: event.clientY, x: position.x, y: position.y };
    setIsDragging(true);
    dragged.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStart.current) return;
    const dx = event.clientX - dragStart.current.pointerX;
    const dy = event.clientY - dragStart.current.pointerY;
    if (Math.abs(dx) + Math.abs(dy) > 5) dragged.current = true;
    if (!dragged.current) return;
    const width = resting ? 58 : window.innerWidth <= 700 ? 88 : 138;
    const height = resting ? 82 : window.innerWidth <= 700 ? 120 : 184;
    setPositionState({ pathname, value: {
      x: Math.max(4, Math.min(dragStart.current.x + dx, window.innerWidth - width - 4)),
      y: Math.max(4, Math.min(dragStart.current.y + dy, window.innerHeight - height - 4)),
    }});
  };

  const handlePointerUp = () => {
    if (dragged.current && position) suppressClick.current = true;
    dragStart.current = null;
    setIsDragging(false);
  };

  const handleClick = () => {
    if (suppressClick.current) { suppressClick.current = false; return; }
    if (resting) { setResting(false); return; }
    setOpen(value => !value);
  };

  const handleDoubleClick = () => {
    setOpen(false);
    setResting(value => !value);
  };

  async function sendMessage(event?: FormEvent, suggested?: string) {
    event?.preventDefault();
    const text = (suggested ?? draft).trim();
    if (!text || sending) return;
    // A slow history request must never block a new message or overwrite the active chat.
    chatStartedRef.current = true;
    setDraft("");
    setError("");
    setSending(true);
    const userMessage: ChatMessage = { id: makeId(), role: "user", content: text };
    const assistantId = makeId();
    setMessages(current => [...current, userMessage, { id: assistantId, role: "assistant", content: "", sources: [] }]);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let activeConversationId = conversationId;
      if (!activeConversationId) {
        const created = await apiJson<ConversationResponse>("/companion/v1/conversations", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}),
        });
        activeConversationId = created.id;
        setConversationId(created.id);
      }
      const response = await apiFetch(`/companion/v1/conversations/${activeConversationId}/messages:stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "text/event-stream" },
        body: JSON.stringify({ message: text, page_context: pathname }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        const detail = body && typeof body.detail === "string" ? body.detail : `Chat request failed (${response.status}).`;
        throw new Error(detail);
      }
      if (!response.body) throw new Error("Streaming is not supported by this browser response.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completed = false;
      while (!completed) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const lines = frame.split(/\r?\n/);
          const eventName = lines.find(line => line.startsWith("event:"))?.slice(6).trim();
          const dataLine = lines.find(line => line.startsWith("data:"))?.slice(5).trim();
          if (!eventName || !dataLine) continue;
          const data = JSON.parse(dataLine);
          if (eventName === "delta" && typeof data.text === "string") {
            setMessages(current => current.map(item => item.id === assistantId ? { ...item, content: item.content + data.text } : item));
          } else if (eventName === "sources" && Array.isArray(data.items)) {
            setMessages(current => current.map(item => item.id === assistantId ? { ...item, sources: data.items } : item));
          } else if (eventName === "error") {
            throw new Error(typeof data.message === "string" ? data.message : "The assistant could not complete the response.");
          } else if (eventName === "done") {
            completed = true;
          }
        }
      }
      setMessages(current => current.filter(item => item.id !== assistantId || item.content.trim()));
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setError(err instanceof Error ? err.message : "The assistant could not complete the response.");
      }
      setMessages(current => current.filter(item => item.id !== assistantId || item.content.trim()));
    } finally {
      setSending(false);
      abortRef.current = null;
    }
  }

  const style = position ? { left: position.x, top: position.y, right: "auto" as const, bottom: "auto" as const } : undefined;
  const activePose: Pose = resting ? "sleepy" : sending ? "listening" : open ? "curious" : context.pose;

  return (
    <aside className={"career-companion fp-companion" + (pathname.startsWith("/architecture/mastery") ? " fp-companion-library" : pathname === "/architecture" ? " fp-companion-architecture" : " fp-companion-sidebar") + (open ? " is-open" : "") + (resting ? " is-resting" : "")} style={style} aria-label="FuturePath AI companion">
      {open && !resting && (
        <section className="fp-companion-chat" role="dialog" aria-label="Chat with FuturePath AI companion" aria-modal="false">
          <header className="fp-companion-chat-head">
            <div className="fp-companion-chat-identity"><span className="fp-companion-chat-status"/> <div><strong>FuturePath Companion</strong><small>Project knowledge assistant · v1</small></div></div>
            <div className="fp-companion-chat-head-actions"><button type="button" onClick={() => { chatStartedRef.current = true; setConversationId(null); setMessages([]); setError(""); historyLoadedRef.current = true; }} aria-label="Start a new conversation" title="New conversation">＋</button><button type="button" onClick={() => setOpen(false)} aria-label="Close chat">×</button></div>
          </header>
          <div className="fp-companion-chat-intro"><strong>{context.title}</strong><p>{context.message}</p></div>
          <div className="fp-companion-chat-messages" aria-live="polite">
            {messages.length === 0 && <div className="fp-companion-starters">{context.actions.map(action => <button key={action} type="button" disabled={sending} onClick={() => void sendMessage(undefined, action)}>{action} <span>↗</span></button>)}</div>}
            {messages.map(item => <article key={item.id} className={`fp-companion-message ${item.role}`}>
              <div className="fp-companion-message-role">{item.role === "assistant" ? "Companion" : "You"}</div>
              <p>{item.content || (sending && item.role === "assistant" ? "Thinking…" : "")}</p>
              {!!item.sources?.length && <div className="fp-companion-sources"><b>Project sources</b>{item.sources.map(source => <div key={source.path}><span>{source.title}</span><code>{source.path}</code></div>)}</div>}
            </article>)}
            <div ref={endRef}/>
          </div>
          {error && <div className="fp-companion-chat-error" role="alert">{error}</div>}
          <form className="fp-companion-composer" onSubmit={event => void sendMessage(event)}>
            <textarea value={draft} onChange={event => setDraft(event.target.value)} placeholder="Ask about FuturePath architecture, APIs or workflows…" rows={2} maxLength={8000} disabled={sending} aria-label="Your message"/>
            {sending ? <button type="button" className="stop" onClick={() => abortRef.current?.abort()}>Stop</button> : <button type="submit" disabled={!draft.trim()}>Send</button>}
          </form>
          <footer className="fp-companion-chat-foot">Project documentation only · No personal career data access</footer>
        </section>
      )}
      {resting ? <div className="fp-companion-rest-label" aria-live="polite">Zzz… taking a little break</div> : null}
      <button className="career-companion-avatar fp-companion-avatar" onClick={handleClick} onDoubleClick={handleDoubleClick} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp} aria-label={resting ? "Wake up companion" : open ? "Close companion chat" : "Open companion chat"} aria-expanded={open} title="Drag to move · Click to chat · Double-click to rest" style={{ cursor: isDragging ? "grabbing" : "grab" }}>
        <Image src={poseAssets[activePose]} alt="FuturePath companion" fill sizes="(max-width: 700px) 88px, 154px" draggable={false} priority/>
        {!resting && <span className="career-companion-sparkle" aria-hidden="true">✧</span>}
        {resting && <span className="fp-companion-zzz" aria-hidden="true">zZ</span>}
      </button>
    </aside>
  );
}
