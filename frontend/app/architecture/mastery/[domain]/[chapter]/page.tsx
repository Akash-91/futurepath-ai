import Link from "next/link";
import { notFound } from "next/navigation";
import { domains } from "../../catalog";
import "../../nested.css";

export default async function MasteryChapterPage({params}:{params:Promise<{domain:string;chapter:string}>}) {
  const {domain:id,chapter:chapterId}=await params;
  const domain=domains.find(x=>x.id===id);
  const chapter=domain?.chapters.find(x=>x.id===chapterId);
  if(!domain||!chapter) notFound();
  const topics=chapter.overview.split("; ");
  return <main className="nested-shell">
    <header className="nested-top"><Link href={`/architecture/mastery/${domain.id}`}>← {domain.title}</Link><span>CHAPTER DEEP DIVE</span><Link href="/architecture/mastery">All domains</Link></header>
    <section className="nested-hero"><small>{domain.title.toUpperCase()} / CHAPTER</small><h1>{chapter.title}</h1><p>{chapter.deepDive}</p><div className="nested-stats"><b>{topics.length} subtopics</b><span> · </span><span>Mechanisms · design trade-offs · production · interview lab</span></div></section>
    <section className="nested-content">
      <div className="nested-breadcrumb"><Link href="/architecture/mastery">Library</Link> / <Link href={`/architecture/mastery/${domain.id}`}>{domain.title}</Link> / {chapter.title}</div>
      <h2>Deep-dive map</h2><p className="nested-intro">Work through the subtopics in order. The list is deliberately decomposed so you can return to one mechanism without rereading an entire technology chapter.</p>
      <div className="nested-topic-list">{topics.map((topic,i)=><details className="nested-topic" key={topic} open={i===0}><summary><span>{String(i+1).padStart(2,"0")}</span>{topic}</summary><div><h3>What a senior engineer should be able to explain</h3><p>{chapter.deepDive}</p><h3>Reasoning checklist</h3><ul><li>State the underlying mechanism and its guarantees; distinguish protocol/runtime guarantees from application-level behaviour.</li><li>Explain the normal execution path, state transitions, concurrency model and persistence boundary.</li><li>Identify at least two failure modes, how they surface, and the recovery or containment strategy.</li><li>Describe measurable performance constraints and how you would validate a bottleneck.</li><li>Compare credible alternatives and state the workload or business condition that would change the decision.</li></ul></div></details>)}</div>
      <section className="nested-deep-panel"><small>FUTUREPATH IMPLEMENTATION REVIEW</small><h2>Connect theory to the actual product</h2><p>{chapter.futurePath[0]}</p><ol>{chapter.futurePath.map(x=><li key={x}>{x}</li>)}</ol><p className="nested-warning">Important: architecture documents contain both design proposals and implementation records. Verify current code, migrations, tests and runtime before describing any proposed capability as delivered.</p></section>
      <section className="nested-doc-links"><h2>Read the original design records</h2><p>Use these source documents as the authoritative project context. Design proposals are not proof of implementation; confirm code and migration state before making claims.</p>{domain.documents.map(doc=><a key={doc} href={`https://github.com/Akash-91/futurepath-ai/blob/feature/architecture-explorer/${doc}`} target="_blank" rel="noreferrer">{doc} ↗</a>)}</section><section className="nested-interview"><small>INTERVIEW DEFENCE</small><h2>Senior engineer → solution architect</h2>{chapter.questions.map((q,i)=><details key={q.q}><summary>Q{i+1}. {q.q}</summary><p>{q.a}</p></details>)}</section>
      <nav className="nested-bottom"><Link href={`/architecture/mastery/${domain.id}`}>← Back to {domain.title}</Link><Link href="/architecture/mastery">Return to all domains →</Link></nav>
    </section>
  </main>;
}