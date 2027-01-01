"use client";

import type { ReactNode } from "react";

type MatchEvidence = {
  skill_name: string;
  proficiency_level: number | null;
  years_experience: number | null;
  evidence_notes: string | null;
};
type Match = {
  requirement_id: string;
  requirement: string;
  skill: string | null;
  importance: string;
  classification: string;
  rationale: string;
  evidence_snapshot: MatchEvidence | null;
};
type Assessment = {
  id: string;
  source_id: string;
  overall_score: number | null;
  known_requirement_count: number;
  unknown_requirement_count: number;
  scoring_version: string;
  matches: Match[];
};
type CareerAction = {
  id: string;
  action_type: string;
  skill: string;
  title: string;
  description: string;
  priority: string;
  status: "not_started" | "in_progress" | "completed";
};

type View = "overview" | "strengths" | "gaps" | "roadmap";

const capabilityRules: Array<{ label: string; terms: string[] }> = [
  { label: "Backend engineering", terms: ["java", "spring", "hibernate", "jpa", "rest", "api", "python", "fastapi", "concurrency", "jvm", "oop", "solid"] },
  { label: "Distributed systems", terms: ["kafka", "redis", "event-driven", "distributed", "saga", "circuit breaker", "resilience", "messaging", "consumer", "partition"] },
  { label: "Cloud & platform", terms: ["azure", "aws", "gcp", "docker", "kubernetes", "aks", "terraform", "infrastructure", "ci/cd", "container", "cloud"] },
  { label: "Data & persistence", terms: ["postgres", "sql", "database", "transaction", "index", "query", "isolation"] },
  { label: "Architecture & design", terms: ["architecture", "system design", "hld", "lld", "ddd", "domain-driven", "scalability", "availability", "clean architecture", "design pattern"] },
  { label: "AI engineering", terms: ["generative ai", "agentic", "llm", "rag", "vector", "langchain", "langgraph", "semantic search", "ai-powered"] },
  { label: "Delivery & collaboration", terms: ["communication", "leadership", "stakeholder", "mentoring", "collaboration", "ownership", "problem-solving", "analytical", "agile", "git", "github"] },
];

function capabilityFor(value: string): string {
  const normalized = value.toLowerCase();
  return capabilityRules.find(group => group.terms.some(term => normalized.includes(term)))?.label ?? "Other requirements";
}

function countBy(matches: Match[], classification: string) {
  return matches.filter(match => match.classification.toLowerCase() === classification).length;
}

function statusLabel(status: CareerAction["status"]) {
  return status === "completed" ? "Completed" : status === "in_progress" ? "In progress" : "Not started";
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="tri-section"><div className="tri-section-heading"><div><h3>{title}</h3>{description && <p>{description}</p>}</div></div>{children}</section>;
}

export default function TargetRoleInsights({
  assessment,
  actions,
  view,
  onActionStatus,
}: {
  assessment: Assessment;
  actions: CareerAction[];
  view: View;
  onActionStatus: (id: string, status: CareerAction["status"]) => void;
}) {
  const matches = assessment.matches ?? [];
  const matched = countBy(matches, "matched");
  const partial = countBy(matches, "partial");
  const missing = countBy(matches, "missing");
  const unknown = countBy(matches, "unknown");
  const completed = actions.filter(action => action.status === "completed").length;
  const groupedMatches = capabilityRules.map(group => ({
    ...group,
    items: matches.filter(match => capabilityFor(match.skill || match.requirement) === group.label),
  })).filter(group => group.items.length > 0);
  const otherMatches = matches.filter(match => capabilityFor(match.skill || match.requirement) === "Other requirements");
  const groups = [...groupedMatches, ...(otherMatches.length ? [{ label: "Other requirements", terms: [], items: otherMatches }] : [])];
  const actionGroups = new Map<string, CareerAction[]>();
  actions.forEach(action => {
    const key = capabilityFor(action.skill || action.title);
    actionGroups.set(key, [...(actionGroups.get(key) ?? []), action]);
  });
  const priorityActions = actions.filter(action => action.status !== "completed" && action.priority.toLowerCase() === "high").slice(0, 3);

  return <div className="tri-workspace">
    {view === "overview" && <>
      <section className="tri-overview-hero">
        <div><p className="tri-eyebrow">YOUR ROLE READINESS</p><h2>{assessment.overall_score === null ? "Assessment needs more evidence" : `${assessment.overall_score}% known-skill fit`}</h2><p>This is a comparison of confirmed profile evidence with reviewed job requirements. It is not a probability of getting hired.</p></div>
        <div className="tri-score-ring"><strong>{assessment.overall_score === null ? "—" : Math.round(assessment.overall_score) + "%"}</strong><span>known-skill fit</span></div>
      </section>
      <div className="tri-stat-grid">
        <div className="tri-stat tri-good"><strong>{matched}</strong><span>Matched</span></div>
        <div className="tri-stat tri-partial"><strong>{partial}</strong><span>Partial</span></div>
        <div className="tri-stat tri-gap"><strong>{missing}</strong><span>Missing</span></div>
        <div className="tri-stat tri-review"><strong>{unknown}</strong><span>Needs review</span></div>
      </div>
      <Section title="What this means" description="A quick read of your current assessment.">
        <div className="tri-insight-list">
          <div><span className="tri-insight-icon good">✓</span><p><strong>{matched + partial} requirements have some profile evidence.</strong><small>Explore Your strengths to see the matched skills and the evidence behind them.</small></p></div>
          <div><span className="tri-insight-icon gap">!</span><p><strong>{missing} requirements are currently classified as missing.</strong><small>These are the confirmed gaps to prioritise in your development plan.</small></p></div>
          <div><span className="tri-insight-icon review">?</span><p><strong>{unknown} requirements need evidence or mapping review.</strong><small>Unknown does not mean you lack the skill. Confirm your experience before treating it as a learning gap.</small></p></div>
        </div>
      </Section>
      <Section title="Your next practical steps" description="Start with the highest-priority actions that are not yet complete.">
        {priorityActions.length ? <div className="tri-next-actions">{priorityActions.map(action => <article key={action.id}><div><span className="tri-action-type">{action.action_type}</span><h4>{action.title}</h4><p>{action.description}</p></div><span className="tri-priority">{action.priority} priority</span></article>)}</div> : <p className="tri-empty">{actions.length ? "No outstanding high-priority actions. Continue with your remaining development actions." : "No development actions were generated for this assessment."}</p>}
      </Section>
      <p className="tri-method-note">Scoring rule: {assessment.scoring_version}. Unknown requirements are excluded from the known-skill fit score.</p>
    </>}

    {view === "strengths" && <Section title="What already matches" description="Requirements with confirmed evidence in your career profile. Expand a capability to inspect the reasoning.">
      {groups.filter(group => group.items.some(item => ["matched", "partial"].includes(item.classification.toLowerCase()))).map(group => {
        const items = group.items.filter(item => ["matched", "partial"].includes(item.classification.toLowerCase()));
        return <details className="tri-capability" key={group.label}><summary><span><strong>{group.label}</strong><small>{items.length} requirements with evidence</small></span><span className="tri-capability-count">{items.length}</span></summary><div className="tri-match-list">{items.map((match, index) => <article key={match.requirement_id || index}><div className="tri-match-title"><strong>{match.skill || match.requirement}</strong><span className={`tri-status ${match.classification.toLowerCase()}`}>{match.classification}</span></div><p>{match.requirement}</p><small>{match.rationale}</small>{match.evidence_snapshot && <div className="tri-evidence"><strong>Profile evidence: {match.evidence_snapshot.skill_name}</strong>{match.evidence_snapshot.proficiency_level !== null && <span> · Proficiency {match.evidence_snapshot.proficiency_level}/5</span>}{match.evidence_snapshot.years_experience !== null && <span> · {match.evidence_snapshot.years_experience} years</span>}{match.evidence_snapshot.evidence_notes && <p>{match.evidence_snapshot.evidence_notes}</p>}</div>}</article>)}</div></details>;
      })}
      {!matches.some(item => ["matched", "partial"].includes(item.classification.toLowerCase())) && <p className="tri-empty">No matched or partial requirements were found in this assessment.</p>}
    </Section>}

    {view === "gaps" && <>
      <Section title="Confirmed skill gaps" description="Only requirements classified as Missing are shown here. Unknown requirements are kept separate for review.">
        {groups.map(group => {
          const items = group.items.filter(item => item.classification.toLowerCase() === "missing");
          if (!items.length) return null;
          return <details className="tri-capability" key={group.label} open><summary><span><strong>{group.label}</strong><small>{items.length} missing requirements</small></span><span className="tri-capability-count gap">{items.length}</span></summary><div className="tri-match-list">{items.map((match, index) => <article key={match.requirement_id || index}><div className="tri-match-title"><strong>{match.skill || match.requirement}</strong><span className="tri-status missing">Missing</span></div><p>{match.requirement}</p><small>{match.rationale}</small></article>)}</div></details>;
        })}
        {missing === 0 && <p className="tri-empty">No requirements are currently classified as missing.</p>}
      </Section>
      <Section title="Evidence to review" description="Unknown means the assessment could not establish a reliable match. It is not proof that you lack the capability.">
        {groups.map(group => {
          const items = group.items.filter(item => item.classification.toLowerCase() === "unknown");
          if (!items.length) return null;
          return <details className="tri-capability" key={group.label}><summary><span><strong>{group.label}</strong><small>{items.length} requirements need review</small></span><span className="tri-capability-count review">{items.length}</span></summary><div className="tri-match-list">{items.map((match, index) => <article key={match.requirement_id || index}><div className="tri-match-title"><strong>{match.skill || "Unmapped requirement"}</strong><span className="tri-status unknown">Review</span></div><p>{match.requirement}</p><small>{match.rationale}</small></article>)}</div></details>;
        })}
        {unknown === 0 && <p className="tri-empty">There are no unknown requirements in this assessment.</p>}
      </Section>
    </>}

    {view === "roadmap" && <Section title="Your development roadmap" description="Actions are grouped by capability so you can work through related learning and project tasks together.">
      <div className="tri-roadmap-progress"><div><strong>{completed} of {actions.length}</strong><span>actions completed</span></div><div className="tri-progress-track"><span style={{ width: actions.length ? `${completed / actions.length * 100}%` : "0%" }} /></div></div>
      {[...actionGroups.entries()].map(([group, items]) => <details className="tri-capability tri-roadmap-group" key={group} open><summary><span><strong>{group}</strong><small>{items.filter(item => item.status === "completed").length}/{items.length} actions completed</small></span><span className="tri-capability-count">{items.length}</span></summary><div className="tri-match-list">{items.map(action => <article key={action.id}><div className="tri-match-title"><strong>{action.title}</strong><span className={`tri-status ${action.status}`}>{statusLabel(action.status)}</span></div><p>{action.description}</p><div className="tri-action-meta"><span>{action.skill}</span><span>{action.action_type}</span><span>{action.priority} priority</span></div><label className="tri-status-control">Progress<select value={action.status} onChange={event => onActionStatus(action.id, event.target.value as CareerAction["status"])}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></label></article>)}</div></details>)}
      {!actions.length && <p className="tri-empty">No learning or project actions were generated for this assessment.</p>}
    </Section>}
  </div>;
}
