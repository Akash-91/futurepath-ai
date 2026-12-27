"use client";

import { useEffect, useState } from "react";
import CareerCompanion from "./CareerCompanion";
import "./authenticated-shell.css";
import { usePathname } from "next/navigation";

type CurrentUser = {
  username?: string;
  email?: string | null;
};

const navigation = [
  { href: "/welcome", label: "Overview", icon: "⌂", match: (path: string) => path === "/welcome" },
  { href: "/r1", label: "Career profile", icon: "▤", match: (path: string) => path === "/r1" },
  { href: "/target-roles", label: "Target roles", icon: "◎", match: (path: string) => path.startsWith("/target-roles") },
  { href: "/architecture", label: "Architecture Explorer", icon: "◇", match: (path: string) => path.startsWith("/architecture") },
  { href: "/architecture/mastery", label: "Learning library", icon: "⌘", match: (path: string) => path.startsWith("/architecture/mastery") },
];

export default function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const isWorkspaceRoute =
    pathname === "/welcome" ||
    pathname === "/r1" ||
    pathname.startsWith("/target-roles");

  useEffect(() => {
    if (!isWorkspaceRoute) return;
    let active = true;
    fetch("/api/auth/me", { credentials: "include", cache: "no-store" })
      .then(async response => {
        if (!response.ok) return null;
        return response.json();
      })
      .then(data => {
        if (active && data) setUser(data);
      })
      .catch(() => {
        // Route-level unauthorized handling is implemented in PF-02.
      });
    return () => { active = false; };
  }, [isWorkspaceRoute]);

  if (!isWorkspaceRoute) return <>{children}<CareerCompanion /></>;

  async function signOut() {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } finally {
      window.location.assign("/");
    }
  }

  return (
    <div className="fp-app-shell">
      <aside className={"fp-app-sidebar" + (mobileNavOpen ? " is-mobile-open" : "")}>
        <a className="fp-app-brand" href="/welcome" aria-label="FuturePath AI workspace">
          <span className="fp-app-brand-mark">F</span>
          <span>FuturePath <i>AI</i></span>
        </a>
        <div className="fp-app-nav-label">WORKSPACE</div>
        <nav className="fp-app-nav" aria-label="Workspace navigation">
          {navigation.map(item => (
            <a
              key={item.href}
              href={item.href}
              className={item.match(pathname) ? "is-active" : ""}
              aria-current={item.match(pathname) ? "page" : undefined}
              onClick={() => setMobileNavOpen(false)}
            >
              <span aria-hidden="true">{item.icon}</span>{item.label}
            </a>
          ))}
        </nav>
        <div className="fp-app-sidebar-footer">
          <span className="fp-app-status-dot" />
          <span>Career intelligence workspace</span>
        </div>
      </aside>

      <div className="fp-app-main">
        <header className="fp-app-topbar">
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
