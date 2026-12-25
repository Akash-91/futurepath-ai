import Link from "next/link";
import { notFound } from "next/navigation";
import { domains } from "../catalog";
import "../nested.css";

export default async function MasteryDomainPage({params}:{params:Promise<{domain:string}>}) {
  const {domain:id}=await params;
  const domain=domains.find(x=>x.id===id);
  if(!domain) notFound();
  return <main className="nested-shell">
    <header className="nested-top"><Link href="/architecture/mastery">← Mastery library</Link><span>FUTUREPATH · ENGINEERING MASTERY</span><Link href="/architecture/learning-analytics">My learning analytics ↗</Link><Link href="/architecture">Behind the Scenes</Link></header>
    <section className="nested-hero"><small>DOMAIN / {domain.id.toUpperCase()}</small><h1>{domain.title}</h1><p>{domain.description}</p><div className="nested-stats"><b>{domain.chapters.length} chapters</b><span> · </span><span>Deep-dive pages · interview defence · FuturePath implementation mapping</span></div></section>
    <section className="nested-content"><h2>Knowledge path</h2><p className="nested-intro">Choose a chapter to open a separate deep-dive page. Each chapter expands into mechanisms, design decisions, production failure modes, implementation checks and senior/architect interview questions.</p>
      <div className="nested-grid">{domain.chapters.map((chapter,i)=><Link className="nested-chapter" key={chapter.id} href={`/architecture/mastery/${domain.id}/${chapter.id}`}><small>CHAPTER {String(i+1).padStart(2,"0")}</small><h3>{chapter.title}</h3><p>{chapter.overview}</p><span>Open chapter →</span></Link>)}</div>
    </section>
    <section className="nested-docs"><h2>Original project documents</h2><p>These are the project’s design and engineering source documents. Where a design baseline differs from code, the active implementation and migrations take precedence for statements about what is currently built.</p>{domain.documents.map(doc=><a key={doc} href={`https://github.com/Akash-91/futurepath-ai/blob/feature/architecture-explorer/${doc}`} target="_blank" rel="noreferrer">{doc} ↗</a>)}</section>
  </main>;
}