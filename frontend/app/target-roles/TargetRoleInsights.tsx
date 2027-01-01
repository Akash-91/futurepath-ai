"use client";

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

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return <section className="tri-section"><div className="tri-section-heading"><div><h3>{title}</h3>{description && <p>{description}</p>}</div></div>{children}</section>;
}
function statusLabel(status: CareerAction["status"]) {
  return status === "completed" ? "Completed" : status === "in_progress" ? "In progress" : "Not started";
}
function priorityRank(priority: string) {
  const value = priority.toLowerCase();
  return value === "critical" ? 0 : value === "high" ? 1 : value === "medium" ? 2 : 3;
}
function evidenceText(evidence: MatchEvidence | null) {
  if (!evidence) return null;
  const details = [
    evidence.proficiency_level !== null ? "Proficiency " + evidence.proficiency_level + "/5" : null,
    evidence.years_experience !== null ? evidence.years_experience + " years experience" : null,
    evidence.evidence_notes,
  ].filter(Boolean);
  return details.join(" · ");
}

export default function TargetRoleInsights({
  assessment, actions, view, onActionStatus,
}: {
  assessment: Assessment;
  actions: CareerAction[];
  view: View;
  onActionStatus: (id: string, status: CareerAction["status"]) => void;
}) {
  const matches = assessment.matches ?? [];
  const matched = matches.filter(item => item.classification.toLowerCase() === "matched");
  const partial = matches.filter(item => item.classification.toLowerCase() === "partial");
  const missing = matches.filter(item => item.classification.toLowerCase() === "missing");
  const unknown = matches.filter(item => item.classification.toLowerCase() === "unknown");
  const completed = actions.filter(action => action.status === "completed").length;
  const outstanding = actions.filter(action => action.status !== "completed")
    .slice().sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority)).slice(0, 3);
  const actionSkills = Array.from(new Set(actions.map(action => action.skill.trim()).filter(Boolean)));
  const actionGroups = actionSkills.map(skill => ({ skill, items: actions.filter(action => action.skill.trim() === skill) }));
  const unlabelledActions = actions.filter(action => !action.skill.trim());

  const MatchList = ({ items }: { items: Match[] }) => items.map((match, index) =>
    <details className="tri-match-detail" key={match.requirement_id || index}>
      <summary>
        <span><strong>{match.skill || "Unmapped requirement"}</strong><small>{match.importance} · {match.requirement}</small></span>
        <span className={"tri-status " + match.classification.toLowerCase()}>{match.classification}</span>
      </summary>
      <div className="tri-match-detail-body">
        <p>{match.rationale}</p>
        {match.evidence_snapshot && <div className="tri-evidence">
          <strong>Profile evidence: {match.evidence_snapshot.skill_name}</strong>
          {evidenceText(match.evidence_snapshot) && <p>{evidenceText(match.evidence_snapshot)}</p>}
        </div>}
      </div>
    </details>
  );

  return <div className="tri-workspace">
    {view === "overview" && <>
      <section className="tri-overview-hero">
        <div><p className="tri-eyebrow">CAREER READINESS</p><h2>{assessment.overall_score === null ? "More evidence is needed" : assessment.overall_score + "% known-skill fit"}</h2><p>How confirmed career-profile evidence compares with the reviewed job requirements. This is not a hiring probability and does not predict an employer decision.</p></div>
        <div className="tri-score-ring"><strong>{assessment.overall_score === null ? "—" : Math.round(assessment.overall_score) + "%"}</strong><span>known-skill fit</span></div>
      </section>
      <div className="tri-stat-grid">
        <div className="tri-stat tri-good"><strong>{matched.length}</strong><span>Matched</span></div>
        <div className="tri-stat tri-partial"><strong>{partial.length}</strong><span>Partial</span></div>
        <div className="tri-stat tri-gap"><strong>{missing.length}</strong><span>Missing</span></div>
        <div className="tri-stat tri-review"><strong>{unknown.length}</strong><span>Unknown</span></div>
      </div>
      <Section title="Read your assessment" description="The four classifications have different meanings.">
        <div className="tri-insight-list">
          <div><span className="tri-insight-icon good">✓</span><p><strong>What matches?</strong><small>{matched.length} requirements have confirmed matching evidence in your career profile.</small></p></div>
          <div><span className="tri-insight-icon good">≈</span><p><strong>What needs improvement?</strong><small>{partial.length} requirements have partial evidence; {missing.length} are classified as missing.</small></p></div>
          <div><span className="tri-insight-icon review">?</span><p><strong>What needs verification?</strong><small>{unknown.length} requirements cannot be assessed confidently from the available evidence. Unknown is not missing.</small></p></div>
        </div>
      </Section>
      <Section title="What should I do next?" description="The three highest-priority outstanding actions from this assessment.">
        {outstanding.length ? <div className="tri-next-actions">{outstanding.map(action => <article key={action.id}><div><span className="tri-action-type">{action.action_type}</span><h4>{action.title}</h4><p>{action.description}</p></div><span className="tri-priority">{action.priority} priority</span></article>)}</div> : <p className="tri-empty">{actions.length ? "All generated actions are complete." : "No development actions were generated for this assessment."}</p>}
      </Section>
      <p className="tri-method-note">Scoring version: {assessment.scoring_version}. Unknown requirements are excluded from the known-skill fit score.</p>
    </>}

    {view === "strengths" && <Section title="Strengths supported by evidence" description="Matched and partial requirements, with the original job wording and the assessment explanation.">
      {matched.length > 0 && <><h4 className="tri-subheading">Matched requirements ({matched.length})</h4><MatchList items={matched} /></>}
      {partial.length > 0 && <><h4 className="tri-subheading">Partial matches ({partial.length})</h4><MatchList items={partial} /></>}
      {!matched.length && !partial.length && <p className="tri-empty">No matched or partial requirements were found.</p>}
    </Section>}

    {view === "gaps" && <>
      <Section title="Missing requirements" description="Requirements the assessment classified as missing. Inspect the job context and rationale before planning a response.">
        <MatchList items={missing} />
        {!missing.length && <p className="tri-empty">No requirements are currently classified as missing.</p>}
      </Section>
      <Section title="Partial matches" description="You have some evidence for these capabilities, but the assessment found a gap against the requirement.">
        <MatchList items={partial} />
        {!partial.length && <p className="tri-empty">No partial matches in this assessment.</p>}
      </Section>
      <Section title="Evidence to verify" description="Unknown means there is insufficient evidence to determine whether you have the capability. It is not proof that you lack it.">
        <MatchList items={unknown} />
        {!unknown.length && <p className="tri-empty">There are no unknown requirements.</p>}
      </Section>
    </>}

    {view === "roadmap" && <Section title="Development actions" description="Actions remain linked to their original backend records. Progress updates are saved through the existing action API.">
      <div className="tri-roadmap-progress"><div><strong>{completed} of {actions.length}</strong><span>actions completed</span></div><div className="tri-progress-track"><span style={{ width: actions.length ? completed / actions.length * 100 + "%" : "0%" }} /></div></div>
      {actionGroups.map(group => <details className="tri-capability tri-roadmap-group" key={group.skill}><summary><span><strong>{group.skill}</strong><small>{group.items.filter(item => item.status === "completed").length}/{group.items.length} actions completed</small></span><span className="tri-capability-count">{group.items.length}</span></summary><div className="tri-match-list">{group.items.map(action => <article key={action.id}><div className="tri-match-title"><strong>{action.title}</strong><span className={"tri-status " + action.status}>{statusLabel(action.status)}</span></div><p>{action.description}</p><div className="tri-action-meta"><span>{action.action_type}</span><span>{action.priority} priority</span></div><label className="tri-status-control">Progress<select value={action.status} onChange={event => onActionStatus(action.id, event.target.value as CareerAction["status"])}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></label></article>)}</div></details>)}
      {unlabelledActions.map(action => <article className="tri-unlabelled-action" key={action.id}><strong>{action.title}</strong><p>{action.description}</p><label className="tri-status-control">Progress<select value={action.status} onChange={event => onActionStatus(action.id, event.target.value as CareerAction["status"])}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="completed">Completed</option></select></label></article>)}
      {!actions.length && <p className="tri-empty">No learning or project actions were generated for this assessment.</p>}
    </Section>}
  </div>;
}
