"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

const pageMessages: Array<{ match: (path: string) => boolean; title: string; message: string; actions: string[]; pose: "cheerful" | "thoughtful" | "waving" }> = [
  { match: p => p.startsWith("/welcome"), title: "Your career co-pilot", message: "Welcome back. Start with your career profile, explore a target role, or ask me to help you plan the next step.", actions: ["Review my profile", "Explore target roles"], pose: "cheerful" },
  { match: p => p.startsWith("/r1"), title: "Resume companion", message: "Let's turn your experience into clear, reviewable career evidence.", actions: ["Review extracted skills", "Improve my profile"], pose: "cheerful" },
  { match: p => p.startsWith("/target-roles"), title: "Career gap guide", message: "Compare role requirements with your profile and turn gaps into practical learning goals.", actions: ["Review skill gaps", "Open learning library"], pose: "thoughtful" },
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

const poseAssets = {
  thoughtful: "/companion/thoughtful.webp",
  cheerful: "/companion/cheerful.webp",
  waving: "/companion/waving.webp",
} as const;

export default function CareerCompanion() {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const context = pageMessages.find(item => item.match(pathname)) ?? {
    title: "Your FuturePath companion",
    message: "I can help you navigate your career workspace and understand your next steps.",
    actions: ["Go to my workspace"],
    pose: "waving" as const,
  };

  return (
    <aside className={"career-companion fp-companion" + (open ? " is-open" : "")} aria-label="FuturePath career companion">
      {open && <div id="career-companion-dialog" className="career-companion-bubble fp-companion-bubble" role="dialog" aria-label={context.title}>
        <button className="career-companion-close" onClick={() => setOpen(false)} aria-label="Dismiss companion">×</button>
        <strong>{context.title}</strong>
        <p>{context.message}</p>
        <div className="fp-companion-actions">{context.actions.map(action => <a key={action} href={actionLinks[action] ?? "/welcome"}>{action}<span>↗</span></a>)}</div>
        <small>Visual companion · AI conversation is a separate planned workstream</small>
      </div>}
      <button
        className="career-companion-avatar fp-companion-avatar"
        onClick={() => setOpen(value => !value)}
        aria-label={open ? "Close career companion" : "Open career companion"}
        aria-expanded={open}
        aria-controls="career-companion-dialog"
      >
        <img src={poseAssets[context.pose]} alt="" draggable={false} loading="eager" decoding="async" fetchPriority="high" />
        <span className="career-companion-sparkle" aria-hidden="true">✧</span>
      </button>
    </aside>
  );
}
