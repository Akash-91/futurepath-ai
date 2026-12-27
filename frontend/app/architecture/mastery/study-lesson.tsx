'use client';

import { useMemo, useState } from "react";

type Lesson = {
  id: string; title: string; depth: string; summary: string; why: string;
  internals: string[]; inProduct: string[]; seniorDecisions: string[];
  failureModes: string[]; interview: { q: string; a: string }[];
  drill: string[]; sources: { label: string; url: string }[];
};

export default function StudyLesson({ lesson, chapterTitle }: { lesson: Lesson; chapterTitle: string }) {
  const [showAllAnswers, setShowAllAnswers] = useState(false);
  const questions = useMemo(() => {
    const base = lesson.interview;
    const additions = [
      { q: `Explain ${lesson.title} to a junior engineer. What problem does it solve, and what would break without it?`, a: `${lesson.why} ${lesson.internals.slice(0, 2).join(" ")}` },
      { q: `How does this mechanism affect FuturePath, and what evidence would you inspect before saying it is implemented correctly?`, a: `${lesson.inProduct.join(" ")} Verify the active implementation, configuration, migration and tests before making a production claim.` },
      { q: `What trade-off would you defend as a solution architect when choosing this approach?`, a: lesson.seniorDecisions.join(" ") },
      { q: `Describe a realistic production failure involving this topic and how you would detect and contain it.`, a: `${lesson.failureModes.join(" ")} Detection should use service metrics, structured logs and database or infrastructure telemetry relevant to the failure.` }
    ];
    return [...base, ...additions];
  }, [lesson]);
  return <article className="study-lesson">
    <div className="study-context"><span>{chapterTitle}</span><span>{lesson.depth}</span></div>
    <header className="study-title"><h2>{lesson.title}</h2><p>{lesson.summary}</p></header>
    <section className="study-section">
      <h3>Start with the mental model</h3><p>{lesson.why}</p>
      <div className="study-flow" aria-label="How to study this engineering mechanism">
        <div><b>01</b><strong>Understand</strong><span>What problem is being solved?</span></div>
        <i>→</i><div><b>02</b><strong>Trace</strong><span>How does the mechanism work?</span></div>
        <i>→</i><div><b>03</b><strong>Apply</strong><span>Where does it appear in FuturePath?</span></div>
        <i>→</i><div><b>04</b><strong>Defend</strong><span>What are the trade-offs and failure modes?</span></div>
      </div>
    </section>
    <section className="study-section"><h3>How it works</h3><ul>{lesson.internals.map((x,i)=><li key={i}>{x}</li>)}</ul></section>
    <section className="study-section study-product"><h3>How FuturePath uses it</h3><ul>{lesson.inProduct.map((x,i)=><li key={i}>{x}</li>)}</ul></section>
    <section className="study-section"><h3>Senior engineering decisions</h3><ul>{lesson.seniorDecisions.map((x,i)=><li key={i}>{x}</li>)}</ul></section>
    <section className="study-section study-risks"><h3>Failure modes to recognise</h3><ul>{lesson.failureModes.map((x,i)=><li key={i}>{x}</li>)}</ul></section>
    <section className="study-section"><h3>Practice it</h3><ol>{lesson.drill.map((x,i)=><li key={i}>{x}</li>)}</ol></section>
    <section className="study-questions">
      <div className="study-questions-head"><div><span>INTERVIEW PRACTICE</span><h3>Check your understanding</h3><p>{questions.length} questions · fundamentals through solution-architect defence</p></div><button onClick={()=>setShowAllAnswers(v=>!v)}>{showAllAnswers?"Hide all answers":"Reveal all answers"}</button></div>
      {questions.map((item,i)=><details key={i} open={showAllAnswers}><summary><b>{String(i+1).padStart(2,"0")}</b>{item.q}</summary><p>{item.a}</p></details>)}
    </section>
    <section className="study-sources"><h3>Further reading</h3>{lesson.sources.map(s=><a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.label} ↗</a>)}</section>
  </article>;
}
