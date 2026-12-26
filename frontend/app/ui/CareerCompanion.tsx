"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

const pageMessages: Array<{ match: (path: string) => boolean; message: string; title: string }> = [
  { match: (p) => p.startsWith("/welcome"), title: "Your career companion", message: "Welcome back! Ready to make progress on your career journey? Pick a goal and I'll help you get started." },
  { match: (p) => p.startsWith("/r1"), title: "Resume buddy", message: "Let's make your experience shine. I can help you review your profile and understand what your resume tells us." },
  { match: (p) => p.startsWith("/target-roles"), title: "Career gap guide", message: "Let's compare your current skills with your target role and turn the gaps into a practical action plan." },
  { match: (p) => p.startsWith("/architecture"), title: "Architecture explorer", message: "Curious about a design choice? Explore the concepts, trade-offs and real-world patterns step by step." },
  { match: (p) => p.startsWith("/register"), title: "Your new journey", message: "Let's build your career profile together. One step at a time!" },
];

export default function CareerCompanion() {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(true);
  const context = pageMessages.find((item) => item.match(pathname)) ?? {
    title: "Hello there!",
    message: "I'm your FuturePath companion. Explore your workspace whenever you're ready.",
  };

  return (
    <aside className="career-companion" aria-label="FuturePath career companion">
      {open && (
        <div className="career-companion-bubble" role="status">
          <button className="career-companion-close" onClick={() => setOpen(false)} aria-label="Dismiss greeting">×</button>
          <strong>{context.title}</strong>
          <p>{context.message}</p>
        </div>
      )}
      <button
        className="career-companion-avatar"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? "Hide companion greeting" : "Show companion greeting"}
        aria-expanded={open}
      >
        <img src="/mascot.webp" alt="" />
        <span className="career-companion-sparkle" aria-hidden="true">✦</span>
      </button>
    </aside>
  );
}
