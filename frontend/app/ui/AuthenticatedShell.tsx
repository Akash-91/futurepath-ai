"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CareerCompanion from "./CareerCompanion";
import { apiFetch } from "../lib/api";
import "./authenticated-shell.css";
import { usePathname } from "next/navigation";

type CurrentUser = {
  username?: string;
  email?: string | null;
};

type SessionState = "checking" | "authenticated" | "unavailable";

const navigation = [
  { href: "/welcome", label: "Overview", icon: "⌂", match: (path: string) => path === "/welcome" },
  { href: "/r1", label: "Career profile", icon: "▤", match: (path: string) => path === "/r1" },
  { href: "/resumes", label: "Resume Library", icon: "▣", match: (path: string) => path.startsWith("/resumes") },
  { href: "/target-roles", label: "Target roles", icon: "◎", match: (path: string) => path.startsWith("/target-roles") },
  { href: "/architecture/mastery", label: "Learning library", icon: "⌘", match: (path: string) => path.startsWith("/architecture/mastery") },
  { href: "/architecture", label: "Architecture Explorer", icon: "◇", match: (path: string) => path.startsWith("/architecture") && !path.startsWith("/architecture/mastery") },
];

export default function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [sessionState, setSessionState] = useState<SessionState>("checking");
  const [verifiedPath, setVerifiedPath] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const isPublicRoute = pathname === "/" || pathname === "/register";
  const isImmersiveLearningRoute = pathname.startsWith("/architecture");

  useEffect(() => {
    if (isPublicRoute) return;
    let active = true;

    apiFetch("/auth/me")
      .then(async response => {
        if (response.status === 401) {
          if (active) router.push("/");
          return null;
        }
        if (!response.ok) {
          throw new Error(`Session verification failed (${response.status}).`);
        }
        return response.json();
      })
      .then(data => {
        if (active && data) {
          setUser(data);
          setSessionState("authenticated");
          setVerifiedPath(pathname);
        }
      })
      .catch(() => {
        if (active) { setSessionState("unavailable"); setVerifiedPath(pathname); }
      });

    return () => { active = false; };
  }, [isPublicRoute, pathname, router]);

  if (isPublicRoute) return <>{children}</>;

  if (sessionState === "checking" || verifiedPath !== pathname) {
    return <div className="fp-session-state" role="status">Verifying your session…</div>;
  }

  if (sessionState === "unavailable") {
    return (
      <div className="fp-session-state" role="alert">
        <p>FuturePath could not verify your session.</p>
        <button type="button" onClick={() => window.location.reload()}>Try again</button>
      </div>
    );
  }

  async function signOut() {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } finally {
      router.push("/");
    }
  }

  return (
    <div className={"fp-app-shell" + (isImmersiveLearningRoute ? " is-immersive-learning" : "")}>
      <aside className={"fp-app-sidebar" + (mobileNavOpen ? " is-mobile-open" : "")}>
        <Link className="fp-app-brand" href="/welcome" aria-label="FuturePath AI workspace">
          <span className="fp-app-brand-mark">F</span>
          <span>FuturePath <i>AI</i></span>
        </Link>
        <div className="fp-app-nav-label">WORKSPACE</div>
        <nav className="fp-app-nav" aria-label="Workspace navigation">
          {navigation.map(item => (
            <Link
              key={item.href}
              href={item.href}
              className={item.match(pathname) ? "is-active" : ""}
              aria-current={item.match(pathname) ? "page" : undefined}
              onClick={() => setMobileNavOpen(false)}
            >
              <span aria-hidden="true">{item.icon}</span>{item.label}
            </Link>
          ))}
        </nav>
        <div className="fp-app-sidebar-footer">
          <span className="fp-app-status-dot" />
          <span>Artificial Intelligence Workspace</span>
        </div>
      </aside>

      <div className="fp-app-main">
        <header className={"fp-app-topbar" + (isImmersiveLearningRoute ? " fp-engineering-topbar" : "")}>
          {isImmersiveLearningRoute ? (
            <Link className="fp-engineering-brand" href="/welcome" aria-label="FuturePath AI career workspace">
              <span className="fp-engineering-brand-mark">F</span><span>futurepath<span>.ai</span></span>
            </Link>
          ) : (
            <>
              <button
                className="fp-app-mobile-toggle"
                type="button"
                aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"}
                aria-expanded={mobileNavOpen}
                onClick={() => setMobileNavOpen(value => !value)}
              >
                {mobileNavOpen ? "×" : "☰"}
              </button>
              <div className="fp-app-breadcrumb">FUTUREPATH <span>/</span> WORKSPACE</div>
            </>
          )}
          {isImmersiveLearningRoute && (
            <nav className="fp-technical-nav" aria-label="Engineering workspace">
              <Link href="/architecture" className={pathname === "/architecture" ? "is-active" : ""}>Behind the Scenes</Link>
              <Link href="/architecture/mastery" className={pathname.startsWith("/architecture/mastery") ? "is-active" : ""}>Technical Mastery Library</Link>
            </nav>
          )}
          <div className="fp-app-account">
            <button
              type="button"
              className="fp-app-account-trigger"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(value => !value)}
            >
              <span className="fp-app-avatar">{(user?.username || user?.email || "U").slice(0, 1).toUpperCase()}</span>
              <span className="fp-app-account-name">{user?.username || user?.email || "My account"}</span>
              <span aria-hidden="true">⌄</span>
            </button>
            {menuOpen && (
              <div className="fp-app-account-menu">
                <div className="fp-app-account-detail">{user?.email || user?.username || "Signed-in account"}</div>
                <button type="button" onClick={signOut}>Sign out</button>
              </div>
            )}
          </div>
        </header>
        <main className="fp-app-content">{children}</main>
        <CareerCompanion />
      </div>
      {mobileNavOpen && <button className="fp-app-mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
    </div>
  );
}
