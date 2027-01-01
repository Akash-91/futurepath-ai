import type { ReactNode } from "react";

export function LoadingState({ title, description }: { title: string; description?: string }) {
  return (
    <section className="fp-state fp-state-loading" role="status" aria-live="polite">
      <span className="fp-state-mark" aria-hidden="true">✦</span>
      <h2>{title}</h2>
      {description && <p>{description}</p>}
    </section>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <section className="fp-state fp-state-empty">
      <span className="fp-state-mark" aria-hidden="true">◇</span>
      <h2>{title}</h2>
      <p>{description}</p>
      {action && <div className="fp-state-action">{action}</div>}
    </section>
  );
}

export function ErrorState({ title = "Something went wrong", description, onRetry }: { title?: string; description: string; onRetry?: () => void }) {
  return (
    <section className="fp-state fp-state-error" role="alert">
      <h2>{title}</h2>
      <p>{description}</p>
      {onRetry && <button type="button" onClick={onRetry}>Try again</button>}
    </section>
  );
}

export function StatusMessage({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "success" | "error" }) {
  return <p className={`fp-status-message fp-status-${tone}`} role={tone === "error" ? "alert" : "status"}>{children}</p>;
}
