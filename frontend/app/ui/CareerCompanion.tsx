"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

type Pose = "thoughtful" | "cheerful" | "waving" | "curious" | "excited" | "listening" | "sleepy";
type Position = { x: number; y: number };

const pageMessages: Array<{ match: (path: string) => boolean; title: string; message: string; actions: string[]; pose: Pose }> = [
  { match: p => p.startsWith("/welcome"), title: "Your career co-pilot", message: "Welcome back. Start with your career profile, explore a target role, or ask me to help you plan the next step.", actions: ["Review my profile", "Explore target roles"], pose: "cheerful" },
  { match: p => p.startsWith("/r1"), title: "Resume companion", message: "Let's turn your experience into clear, reviewable career evidence.", actions: ["Review extracted skills", "Improve my profile"], pose: "excited" },
  { match: p => p.startsWith("/target-roles"), title: "Career gap guide", message: "Compare role requirements with your profile and turn gaps into practical learning goals.", actions: ["Review skill gaps", "Open learning library"], pose: "curious" },
  { match: p => p.startsWith("/architecture"), title: "Architecture learning guide", message: "Explore implementation details, trade-offs and system design concepts at your own pace.", actions: ["Open system design", "Visit learning library"], pose: "thoughtful" },
];

const actionLinks: Record<string, string> = {
  "Review my profile": "/welcome#career-profile",
  "Explore target roles": "/target-roles",
  "Review extracted skills": "/welcome#career-profile",
  "Improve my profile": "/welcome#career-profile",
  "Review skill gaps": "/target-roles",
  "Open learning library": "/architecture/mastery",
  "Open system design": "/architecture",
  "Visit learning library": "/architecture/mastery",
  "Go to my workspace": "/welcome",
};

const poseAssets: Record<Pose, string> = {
  thoughtful: "/companion/thoughtful.webp",
  cheerful: "/companion/cheerful.webp",
  waving: "/companion/waving.webp",
  curious: "/companion/curious.webp",
  excited: "/companion/excited.webp",
  listening: "/companion/listening.webp",
  sleepy: "/companion/sleepy.webp",
};


export default function CareerCompanion() {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const [resting, setResting] = useState(false);
  const [position, setPosition] = useState<Position | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef<{ pointerX: number; pointerY: number; x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const suppressClick = useRef(false);

  const context = pageMessages.find(item => item.match(pathname)) ?? {
    title: "Your FuturePath companion",
    message: "I can help you navigate your career workspace and understand your next steps.",
    actions: ["Go to my workspace"],
    pose: "waving" as const,
  };

  // Warm every approved pose before the first interaction. Switching expressions then
  // uses browser-cached images instead of waiting for a network fetch.
  useEffect(() => {
    Object.values(poseAssets).forEach(src => {
      const image = new window.Image();
      image.decoding = "async";
      image.src = src;
    });
  }, []);

  // Keep the companion in a predictable home position after navigation and reload.
  // The learning library gets a separate hero position; other workspace pages anchor it
  // inside the left navigation rail.
  useEffect(() => {
    const isLibrary = pathname.startsWith("/architecture/mastery");
    const isArchitectureExplorer = pathname === "/architecture";
    const companionWidth = window.innerWidth <= 700 ? 88 : 138;
    const x = isLibrary || isArchitectureExplorer
      ? Math.max(8, Math.round(window.innerWidth * 0.70 - companionWidth))
      : 38;
    const y = isLibrary || isArchitectureExplorer ? 66 : Math.max(90, window.innerHeight - 250);
    setPosition({ x, y });
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!position) return;
    const onResize = () => setPosition(current => current ? ({
      x: Math.max(8, Math.min(current.x, window.innerWidth - (resting ? 68 : window.innerWidth <= 700 ? 88 : 138))),
      y: Math.max(8, Math.min(current.y, window.innerHeight - (resting ? 94 : window.innerWidth <= 700 ? 120 : 184))),
    }) : current);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [position, resting]);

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
    setPosition({
      x: Math.max(4, Math.min(dragStart.current.x + dx, window.innerWidth - width - 4)),
      y: Math.max(4, Math.min(dragStart.current.y + dy, window.innerHeight - height - 4)),
    });
  };

  const handlePointerUp = () => {
    if (dragged.current && position) {
      suppressClick.current = true;
    }
    dragStart.current = null;
    setIsDragging(false);
  };

  const handleClick = () => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (resting) {
      setResting(false);
      return;
    }
    setOpen(value => !value);
  };

  const handleDoubleClick = () => {
    setOpen(false);
    setResting(value => !value);
  };

  const style = position ? { left: position.x, top: position.y, right: "auto" as const, bottom: "auto" as const } : undefined;
  const bubbleStyle = position ? ({ left: position.x, top: position.y, right: "auto", bottom: "auto", "--companion-x": `${position.x}px` } as React.CSSProperties) : undefined;
  const activePose: Pose = resting ? "sleepy" : open ? "listening" : context.pose;

  return (
    <aside
      className={"career-companion fp-companion" + (pathname.startsWith("/architecture/mastery") ? " fp-companion-library" : pathname === "/architecture" ? " fp-companion-architecture" : " fp-companion-sidebar") + (open ? " is-open" : "") + (resting ? " is-resting" : "")}
      style={style}
      aria-label="FuturePath career companion"
    >
      {resting ? (
        <div className="fp-companion-rest-label" aria-live="polite">Zzz… taking a little break</div>
      ) : open ? (
        <div id="career-companion-dialog" className="career-companion-bubble fp-companion-bubble" style={bubbleStyle} role="dialog" aria-label={context.title}>
          <button className="career-companion-close" onClick={() => setOpen(false)} aria-label="Dismiss companion">×</button>
          <strong>{context.title}</strong>
          <p>{context.message}</p>
          <div className="fp-companion-actions">{context.actions.map(action => <Link key={action} href={actionLinks[action] ?? "/welcome"}>{action}<span>↗</span></Link>)}</div>
          <small>Visual companion · AI conversation is a separate planned workstream</small>
        </div>
      ) : null}
      <button
        className="career-companion-avatar fp-companion-avatar"
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        aria-label={resting ? "Wake up companion" : open ? "Close career companion" : "Open career companion"}
        aria-expanded={open}
        aria-controls="career-companion-dialog"
        title="Drag to move · Click to chat · Double-click to rest"
        style={{ cursor: isDragging ? "grabbing" : "grab" }}
      >
        <Image src={poseAssets[activePose]} alt="FuturePath companion" fill sizes="(max-width: 700px) 88px, 154px" draggable={false} priority />
        {!resting && <span className="career-companion-sparkle" aria-hidden="true">✧</span>}
        {resting && <span className="fp-companion-zzz" aria-hidden="true">zZ</span>}
      </button>
    </aside>
  );
}
