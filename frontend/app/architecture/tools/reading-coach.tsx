"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import "./reading-coach.css";

type Props = {
  id: string;
  title: string;
  conceptQuestion: string;
  expectedAnswer: string;
  children: ReactNode;
  mode?: "scroll" | "book";
};

/**
 * A focused study wrapper. Reading analytics and personal notes live elsewhere;
 * the chapter page keeps the learning material and a lightweight knowledge check.
 */
export default function ReadingCoach({title,conceptQuestion,expectedAnswer,children}:Props) {
  const [answerOpen,setAnswerOpen]=useState(false);
  return <section className="reading-study" aria-label={`Study material: ${title}`}>
    <div className="reading-study-content">{children}</div>
    <details className="reading-knowledge-check">
      <summary>
        <span className="reading-check-icon">?</span>
        <span><small>CHECK YOUR UNDERSTANDING</small><b>{conceptQuestion}</b></span>
        <span className="reading-check-action">Test yourself</span>
      </summary>
      <div className="reading-knowledge-answer">
        <p>Try to explain the answer aloud before revealing the reference explanation.</p>
        <button type="button" className="reading-answer-toggle" onClick={()=>setAnswerOpen(value=>!value)}>
          {answerOpen ? "Hide explanation" : "Reveal explanation"}
        </button>
        {answerOpen&&<div className="reading-reference-answer">{expectedAnswer}</div>}
      </div>
    </details>
  </section>;
}
