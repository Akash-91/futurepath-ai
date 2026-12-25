'use client';

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

type BookReaderProps = {
  title: string;
  chapter: string;
  pages: ReactNode[];
};

export default function BookReader({ title, chapter, pages }: BookReaderProps) {
  const [pageIndex, setPageIndex] = useState(0);
  const [mobile, setMobile] = useState(false);
  const [turning, setTurning] = useState<"next" | "previous" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pageSize = mobile ? 1 : 2;
  const lastIndex = Math.max(0, Math.ceil(pages.length / pageSize) * pageSize - pageSize);
  const currentPages = useMemo(() => [pages[pageIndex], pages[pageIndex + 1]], [pages, pageIndex]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const update = () => {
      setMobile(media.matches);
      setPageIndex(value => Math.min(value, Math.max(0, pages.length - (media.matches ? 1 : 2))));
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [pages.length]);

  useEffect(() => {
    setPageIndex(0);
    setTurning(null);
  }, [title, chapter]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function turn(direction: "next" | "previous") {
    if (turning) return;
    const step = mobile ? 1 : 2;
    const target = direction === "next" ? Math.min(lastIndex, pageIndex + step) : Math.max(0, pageIndex - step);
    if (target === pageIndex) return;
    setTurning(direction);
    timer.current = setTimeout(() => {
      setPageIndex(target);
      setTurning(null);
    }, 560);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") { event.preventDefault(); turn("next"); }
      if (event.key === "ArrowLeft" || event.key === "PageUp") { event.preventDefault(); turn("previous"); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const startX = useRef<number | null>(null);
  const pageNumber = pageIndex + 1;
  const visibleEnd = Math.min(pages.length, pageIndex + pageSize);

  return (
    <section className={`fp-book-reader ${mobile ? "is-mobile" : "is-spread"}`} aria-label={`Book reader: ${title}`}>
      <div className="fp-book-toolbar">
        <div><span className="fp-book-kicker">NOW READING</span><strong>{chapter}</strong></div>
        <span className="fp-book-page-count">PAGE {pageNumber}{pageSize === 2 && pageIndex + 2 <= pages.length ? `–${pageIndex + 2}` : ""} / {pages.length}</span>
      </div>
      <div className="fp-book-stage" onTouchStart={event => { startX.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={event => {
        if (startX.current === null) return;
        const delta = event.changedTouches[0].clientX - startX.current;
        if (Math.abs(delta) > 48) turn(delta < 0 ? "next" : "previous");
        startX.current = null;
      }}>
        <div className="fp-book-spine" aria-hidden="true" />
        <div className="fp-book-pages">
          <div className="fp-book-page fp-book-left" role="group" aria-label="Left page" onClick={event => { if (!(event.target as HTMLElement).closest("a,button,summary,input,textarea")) turn("previous"); }}>
            <span className="fp-page-edge" />
            <div className="fp-page-content">{currentPages[0] ?? <div className="fp-page-blank" />}</div>
            <span className="fp-page-corner left" aria-hidden="true">‹</span>
          </div>
          <div className="fp-book-page fp-book-right" role="group" aria-label="Right page" onClick={event => { if (!(event.target as HTMLElement).closest("a,button,summary,input,textarea")) turn("next"); }}>
            <span className="fp-page-edge" />
            <div className="fp-page-content">{mobile ? currentPages[0] : currentPages[1] ?? <div className="fp-page-blank" />}</div>
            <span className="fp-page-corner right" aria-hidden="true">›</span>
          </div>
          {turning && <div className={`fp-turn-leaf ${turning}`} aria-hidden="true"><div className="fp-turn-front">{turning === "next" ? (mobile ? currentPages[0] : currentPages[1]) : currentPages[0]}</div><div className="fp-turn-back">{turning === "next" ? pages[Math.min(pages.length - 1, pageIndex + pageSize)] : pages[Math.max(0, pageIndex - 1)]}</div></div>}
        </div>
      </div>
      <div className="fp-book-controls">
        <button onClick={() => turn("previous")} disabled={pageIndex === 0 || !!turning}>← Previous</button>
        <div className="fp-book-progress"><span style={{ width: `${(visibleEnd / pages.length) * 100}%` }} /></div>
        <button onClick={() => turn("next")} disabled={pageIndex >= lastIndex || !!turning}>Next page →</button>
      </div>
      <p className="fp-book-hint">Tap a page corner · swipe on touchscreens · use ← → keys</p>
    </section>
  );
}
