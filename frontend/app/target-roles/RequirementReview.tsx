"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";

export type ReviewRequirement = {
  id: string;
  text: string;
  skill: string | null;
  importance: string;
};

type Props = {
  requirements: ReviewRequirement[];
  confirmed: boolean;
  busy: boolean;
  sourceLabel: string;
  onChange: (index: number, patch: Partial<ReviewRequirement>) => void;
  onConfirm: () => void;
  onAssess: () => void;
};

export default function RequirementReview({
  requirements, confirmed, busy, sourceLabel, onChange, onConfirm, onAssess,
}: Props) {
  const [query, setQuery] = useState("");
  const [importanceFilter, setImportanceFilter] = useState("all");
  const [mappingFilter, setMappingFilter] = useState("all");
  const [reviewFilter, setReviewFilter] = useState("all");
  const [page, setPage] = useState(1);

  const mappedCount = requirements.filter(item => Boolean(item.skill?.trim())).length;
  const unresolvedCount = requirements.length - mappedCount;
  const visible = useMemo(() => requirements
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => {
      const term = query.trim().toLowerCase();
      const matchesQuery = !term || item.text.toLowerCase().includes(term) || (item.skill ?? "").toLowerCase().includes(term);
      const matchesImportance = importanceFilter === "all" || item.importance === importanceFilter;
      const matchesMapping = mappingFilter === "all" || (mappingFilter === "mapped" ? Boolean(item.skill?.trim()) : !item.skill?.trim());
      const matchesReview = reviewFilter === "all" || (reviewFilter === "confirmed" ? confirmed : !confirmed);
      return matchesQuery && matchesImportance && matchesMapping && matchesReview;
    }), [requirements, query, importanceFilter, mappingFilter, reviewFilter, confirmed]);

  const pageSize = 6;
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageItems = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return <section className="workspace-card r2-results requirement-review">
    <div className="requirement-review-heading">
      <div>
        <p className="card-kicker">JOB REQUIREMENTS</p>
        <h2 className="r2-card-title">Review extracted requirements</h2>
        <p className="requirement-source">Source: {sourceLabel}</p>
      </div>
      <span className={confirmed ? "requirement-confirmation is-confirmed" : "requirement-confirmation"}>
        {confirmed ? "Review confirmed" : "Review required"}
      </span>
    </div>

    <div className="requirement-metrics" aria-label="Requirement review summary">
      <div><strong>{requirements.length}</strong><span>Extracted</span></div>
      <div><strong>{mappedCount}</strong><span>Mapped to a skill</span></div>
      <div><strong>{unresolvedCount}</strong><span>Unmapped</span></div>
    </div>

    <div className="requirement-filters">
      <label className="requirement-search">Search requirements
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search requirement or skill" />
      </label>
      <label>Importance
        <select value={importanceFilter} onChange={event => setImportanceFilter(event.target.value)}>
          <option value="all">All</option><option value="required">Required</option><option value="preferred">Preferred</option>
        </select>
      </label>
      <label>Mapping
        <select value={mappingFilter} onChange={event => setMappingFilter(event.target.value)}>
          <option value="all">All</option><option value="mapped">Mapped</option><option value="unmapped">Unmapped</option>
        </select>
      </label>
      <label>Review status
        <select value={reviewFilter} onChange={event => setReviewFilter(event.target.value)}>
          <option value="all">All</option><option value="needs-review">Needs review</option><option value="confirmed">Confirmed</option>
        </select>
      </label>
    </div>

    <div className="requirement-list" aria-live="polite">
      {pageItems.map(({ item, index }) => <article className="requirement-item" key={item.id}>
        <div className="requirement-item-main">
          <div className="requirement-item-heading"><span>REQUIREMENT {String(index + 1).padStart(2, "0")}</span><span className={item.importance === "required" ? "requirement-priority is-required" : "requirement-priority"}>{item.importance}</span></div>
          <label className="requirement-control-label">Job requirement
            <textarea aria-label={"Requirement " + (index + 1)} value={item.text} onChange={event => onChange(index, { text: event.target.value })} rows={2} maxLength={2000} />
          </label>
        </div>
        <div className="requirement-item-meta">
          <label className="requirement-control-label">Mapped career skill
            <input aria-label={"Normalised skill for requirement " + (index + 1)} value={item.skill ?? ""} onChange={event => onChange(index, { skill: event.target.value.trim() || null })} placeholder="Search or enter a skill" maxLength={120} />
          </label>
          <label className="requirement-control-label">Importance
            <select aria-label={"Importance for requirement " + (index + 1)} value={item.importance} onChange={event => onChange(index, { importance: event.target.value })}>
              <option value="required">Required</option><option value="preferred">Preferred</option>
            </select>
          </label>
          <span className={item.skill?.trim() ? "mapping-state mapped" : "mapping-state unmapped"}>{item.skill?.trim() ? "Mapped to profile skill" : "Needs skill mapping"}</span>
        </div>
      </article>)}
      {pageItems.length === 0 && <p className="requirement-no-results">No requirements match these filters.</p>}
    </div>
    <div className="requirement-pagination">
      <span>Showing {visible.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, visible.length)} of {visible.length} requirements</span>
      <div>
        <button type="button" onClick={() => setPage(value => Math.max(1, value - 1))} disabled={currentPage === 1}>Previous</button>
        <strong>{currentPage} / {pageCount}</strong>
        <button type="button" onClick={() => setPage(value => Math.min(pageCount, value + 1))} disabled={currentPage === pageCount}>Next</button>
      </div>
    </div>

    <div className="requirement-review-footer">
      <p>{confirmed ? "Requirements are confirmed. Editing any field will require confirmation again." : "Review the extracted wording, normalised skill and importance. Unmapped requirements remain unknown; they are not automatically treated as missing skills."}</p>
      <div>
        <button className="save-button" type="button" onClick={onConfirm} disabled={busy || !requirements.length || confirmed}>
          {busy ? "Saving…" : confirmed ? "Requirements confirmed" : "Save and confirm review"}
        </button>
        <button className="requirement-assess-button" type="button" onClick={onAssess} disabled={busy || !confirmed}>
          {busy ? "Working…" : "Run career assessment"}
        </button>
      </div>
    </div>
  </section>;
}
