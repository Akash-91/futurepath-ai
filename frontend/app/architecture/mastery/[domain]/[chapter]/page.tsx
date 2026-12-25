import Link from "next/link";
import { notFound } from "next/navigation";
import { domains } from "../../catalog";
import "../../nested.css";
import "../../mastery.css";
import BookReader from "../../book-reader";
import ReadingCoach from "../../../tools/reading-coach";

export default async function MasteryChapterPage({params}:{params:Promise<{domain:string;chapter:string}>}) {
  const {domain:id,chapter:chapterId}=await params;
  const domain=domains.find(x=>x.id===id);
  const chapter=domain?.chapters.find(x=>x.id===chapterId);
  if(!domain||!chapter) notFound();
  const topics=chapter.overview.split("; ");
  return <main className="nested-shell">
    <header className="nested-top"><Link href={`/architecture/mastery/${domain.id}`}>← {domain.title}</Link><span>CHAPTER DEEP DIVE</span><Link href="/architecture/learning-analytics">My learning analytics ↗</Link><Link href="/architecture/mastery">All domains</Link></header>
    <section className="nested-hero"><small>{domain.title.toUpperCase()} / CHAPTER</small><h1>{chapter.title}</h1><p>{chapter.deepDive}</p><div className="nested-stats"><b>{topics.length} subtopics</b><span> · </span><span>Mechanisms · design trade-offs · production · interview lab</span></div></section>
    <section className="nested-content">
      <div className="nested-breadcrumb"><Link href="/architecture/mastery">Library</Link> / <Link href={`/architecture/mastery/${domain.id}`}>{domain.title}</Link> / {chapter.title}</div>
      <ReadingCoach id={`chapter-${domain.id}-${chapter.id}`} title={chapter.title} conceptQuestion={chapter.questions[0]?.q ?? `Explain the most important design mechanism in ${chapter.title}.`} expectedAnswer={chapter.questions[0]?.a ?? chapter.futurePath.join(" ")} mode="book"><BookReader title={chapter.title} chapter={domain.title} pages={[
        <div className="fp-reading-page" key="chapter"><span className="fp-page-eyebrow">CHAPTER OVERVIEW</span><h2>{chapter.title}</h2><p className="fp-page-lead">{chapter.overview}</p><h3>Deep dive objective</h3><p>{chapter.deepDive}</p></div>,
        <div className="fp-reading-page" key="topics"><span className="fp-page-eyebrow">TOPIC MAP</span><h2>Break the chapter into mechanisms</h2><ol>{topics.map(topic=><li key={topic}>{topic}</li>)}</ol><div className="fp-page-note">Treat each topic as a separate study unit. Verify current implementation details against the linked source files and migrations.</div></div>,
        <div className="fp-reading-page" key="review"><span className="fp-page-eyebrow">FUTUREPATH IMPLEMENTATION REVIEW</span><h2>Connect theory to the actual product</h2><p>{chapter.futurePath[0]}</p><ol>{chapter.futurePath.map(x=><li key={x}>{x}</li>)}</ol><div className="fp-page-note coral">Architecture documents can contain proposals. Verify code, migrations, tests and runtime before describing a capability as delivered.</div></div>,
        <div className="fp-reading-page" key="interview"><span className="fp-page-eyebrow">INTERVIEW DEFENCE</span><h2>Senior engineer → solution architect</h2>{chapter.questions.map((q,i)=><details key={q.q}><summary><b>Q{i+1}</b>{q.q}</summary><p>{q.a}</p></details>)}</div>,
        <div className="fp-reading-page" key="sources"><span className="fp-page-eyebrow">SOURCE DOCUMENTS</span><h2>Original engineering records</h2><p>Use these as the project's source material. Design proposals are not proof of implementation; confirm active code and migrations before relying on them.</p><div className="fp-page-sources">{domain.documents.map(doc=><a key={doc} href={`https://github.com/Akash-91/futurepath-ai/blob/feature/architecture-explorer/${doc}`} target="_blank" rel="noreferrer">{doc} ↗</a>)}</div></div>
      ]}/></ReadingCoach>
      <nav className="nested-bottom"><Link href={`/architecture/mastery/${domain.id}`}>← Back to {domain.title}</Link><Link href="/architecture/mastery">Return to all domains →</Link></nav>
    </section>
  </main>;
}