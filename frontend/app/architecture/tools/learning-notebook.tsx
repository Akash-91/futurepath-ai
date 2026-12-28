"use client";

import { useEffect, useState } from "react";

type NotebookState = { status: string; notes: string; questions: string[]; draft: string; revisit: string[] };
const EMPTY: NotebookState = { status: "not-started", notes: "", questions: [], draft: "", revisit: [] };

export default function LearningNotebook({ id, title }: { id: string; title: string }) {
  const [state,setState]=useState<NotebookState>(EMPTY);
  const [ready,setReady]=useState(false);
  useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active)return;try{const raw=localStorage.getItem("futurepath-learning:"+id);if(raw)setState({...EMPTY,...JSON.parse(raw)});}catch{}setReady(true);});return()=>{active=false;};},[id]);
  useEffect(()=>{if(ready){try{localStorage.setItem("futurepath-learning:"+id,JSON.stringify(state));}catch{}}},[id,state,ready]);
  function addQuestion(){const q=state.draft.trim();if(!q)return;setState(s=>({...s,questions:[...s.questions,q],draft:""}));}
  function toggleRevisit(q:string){setState(s=>({...s,revisit:s.revisit.includes(q)?s.revisit.filter(x=>x!==q):[...s.revisit,q]}));}
  return <section className="learning-notebook">
    <div className="notebook-heading"><div><small>YOUR PRIVATE STUDY SPACE</small><h3>Learning notebook</h3><p>{title}</p></div><select aria-label="Learning status" value={state.status} onChange={e=>setState(s=>({...s,status:e.target.value}))}><option value="not-started">Not started</option><option value="learning">Learning</option><option value="understood">Understood</option><option value="revise">Needs revision</option></select></div>
    <label className="notebook-label">My notes<textarea value={state.notes} onChange={e=>setState(s=>({...s,notes:e.target.value}))} placeholder="Write your own explanation, code observations, trade-offs and examples..." rows={4}/></label>
    <div className="notebook-add"><input value={state.draft} onChange={e=>setState(s=>({...s,draft:e.target.value}))} onKeyDown={e=>{if(e.key==="Enter")addQuestion();}} placeholder="Question to revisit later..."/><button type="button" onClick={addQuestion}>Add question</button></div>
    {state.questions.length>0&&<div className="notebook-questions"><b>Questions to revisit ({state.revisit.length}/{state.questions.length} reviewed)</b>{state.questions.map((q,i)=><label key={i}><input type="checkbox" checked={state.revisit.includes(q)} onChange={()=>toggleRevisit(q)}/><span>{q}</span><button type="button" aria-label="Delete question" onClick={()=>setState(s=>({...s,questions:s.questions.filter((_,n)=>n!==i),revisit:s.revisit.filter(x=>x!==q)}))}>×</button></label>)}</div>}
    <small className="notebook-storage">{ready?"Auto-saved in this browser on this device.":"Loading notebook…"} Cross-device sync and LLM tutor integration are future work.</small>
  </section>;
}
