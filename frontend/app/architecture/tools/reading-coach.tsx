"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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

type Saved = { reflection?:string; selfChecked?:boolean };
const MIN_ACTIVE_SECONDS = 35;
const MIN_REFLECTION_CHARS = 55;
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export default function ReadingCoach({id,title,conceptQuestion,expectedAnswer,children,mode="scroll"}:Props) {
  const root=useRef<HTMLDivElement>(null);
  const [activeSeconds,setActiveSeconds]=useState(0);
  const [progress,setProgress]=useState(0);
  const [interactions,setInteractions]=useState(0);
  const [reflection,setReflection]=useState("");
  const [selfChecked,setSelfChecked]=useState(false);
  const [answerOpen,setAnswerOpen]=useState(false);
  const [completed,setCompleted]=useState(false);
  const [showNudge,setShowNudge]=useState(false);
  const [wordCount,setWordCount]=useState(0);
  const [ready,setReady]=useState(false);
  const [visitNonce,setVisitNonce]=useState(0);
  const [syncStatus,setSyncStatus]=useState<"connecting"|"synced"|"offline"|"error">("connecting");
  const sessionIdRef=useRef<string|null>(null);
  const identityRef=useRef("");
  const sequenceRef=useRef(0);
  const pendingSecondsRef=useRef(0);
  const progressRef=useRef(0);
  const interactionsRef=useRef(0);
  const heartbeatRef=useRef<()=>Promise<void>>(async()=>{});
  progressRef.current=progress;
  interactionsRef.current=interactions;
  const storageKey="futurepath-reading:"+id;
  const estimatedSeconds=useMemo(()=>Math.max(MIN_ACTIVE_SECONDS,Math.ceil(wordCount/220*60*.55)),[wordCount]);
  const activeThreshold=Math.max(MIN_ACTIVE_SECONDS,Math.min(estimatedSeconds,150));

  useEffect(()=>{
    setActiveSeconds(0);setProgress(0);setInteractions(0);setCompleted(false);setReflection("");setSelfChecked(false);setAnswerOpen(false);
    try{const saved=localStorage.getItem(storageKey);if(saved){const parsed:Saved=JSON.parse(saved);setReflection(parsed.reflection||"");setSelfChecked(Boolean(parsed.selfChecked));}}catch{}
    setReady(true);
  },[storageKey]);

  useEffect(()=>{
    const el=root.current;if(!el)return;
    const updateWords=()=>{const text=el.innerText||"";setWordCount(text.trim().split(/\\s+/).filter(Boolean).length);};
    updateWords();
    const observer=new MutationObserver(updateWords);observer.observe(el,{childList:true,subtree:true,characterData:true});
    return()=>observer.disconnect();
  },[]);

  useEffect(()=>{
    const el=root.current;if(!el)return;
    let visible=false,focused=true;
    const observer=new IntersectionObserver(entries=>{visible=Boolean(entries[0]?.isIntersecting);},{threshold:[0,.01]});
    observer.observe(el);
    const onFocus=()=>{focused=true;};const onBlur=()=>{focused=false;};
    const tick=()=>{if(visible&&focused&&document.visibilityState==="visible"){setActiveSeconds(s=>Math.min(s+1,7200));pendingSecondsRef.current=Math.min(pendingSecondsRef.current+1,30);}};
    const timer=window.setInterval(tick,1000);
    window.addEventListener("focus",onFocus);window.addEventListener("blur",onBlur);
    return()=>{observer.disconnect();window.clearInterval(timer);window.removeEventListener("focus",onFocus);window.removeEventListener("blur",onBlur);};
  },[]);

  useEffect(()=>{
    const update=()=>{
      const el=root.current;if(!el)return;
      const rect=el.getBoundingClientRect();
      const sectionStart=window.scrollY+rect.top;
      const viewportBottom=window.scrollY+window.innerHeight;
      const scrollProgress=Math.max(0,Math.min(1,(viewportBottom-sectionStart)/Math.max(1,rect.height)));
      const interactionProgress=Math.min(.92,interactions/(mode==="book"?4:5));
      setProgress(p=>Math.max(p,mode==="book"?interactionProgress:scrollProgress));
    };
    window.addEventListener("scroll",update,{passive:true});window.addEventListener("resize",update);update();
    return()=>{window.removeEventListener("scroll",update);window.removeEventListener("resize",update);};
  },[interactions,mode]);

  useEffect(()=>{
    if(activeSeconds>=12&&progress>=.82&&!completed&&activeSeconds<activeThreshold)setShowNudge(true);
  },[activeSeconds,progress,completed,activeThreshold]);

  useEffect(()=>{
    if(mode!=="book")return;
    const el=root.current;if(!el)return;
    const onExplore=(event:MouseEvent)=>{
      const target=event.target as HTMLElement|null;
      if(target?.closest("a,button,summary,.fp-book-page")){
        setInteractions(value=>Math.min(100000,value+1));
      }
    };
    el.addEventListener("click",onExplore,true);
    return()=>el.removeEventListener("click",onExplore,true);
  },[mode]);


  useEffect(()=>{
    if(!ready)return;
    let disposed=false;
    let cleanup=()=>{};
    const identity=id+"|"+title+"|"+mode+"|"+visitNonce;
    if(identityRef.current!==identity){
      identityRef.current=identity;
      sessionIdRef.current=crypto.randomUUID();
      sequenceRef.current=0;
      pendingSecondsRef.current=0;
      setSyncStatus("connecting");
    }
    const sessionId=sessionIdRef.current!;
    const start=async()=>{
      try{
        const response=await fetch(`${API_BASE}/learning/sessions/start`,{
          method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({session_id:sessionId,content_id:id,content_title:title,mode})
        });
        if(!response.ok){setSyncStatus(response.status===401?"offline":"error");return;}
        if(disposed)return;
        setSyncStatus("synced");
        heartbeatRef.current=async()=>{
          const delta=Math.min(pendingSecondsRef.current,30);
          if(!delta||!sessionIdRef.current)return;
          pendingSecondsRef.current-=delta;
          const sequence=++sequenceRef.current;
          try{
            const result=await fetch(`${API_BASE}/learning/sessions/${sessionId}/heartbeat`,{
              method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},
              body:JSON.stringify({sequence,active_seconds_delta:delta,progress:progressRef.current,interaction_count:interactionsRef.current})
            });
            if(!result.ok)throw new Error("Heartbeat rejected");
          }catch{pendingSecondsRef.current=Math.min(30,pendingSecondsRef.current+delta);setSyncStatus("error");}
        };
        const timer=window.setInterval(()=>{void heartbeatRef.current();},10000);
        const flush=()=>{void heartbeatRef.current();};
        document.addEventListener("visibilitychange",flush);
        window.addEventListener("pagehide",flush);
        cleanup=()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",flush);window.removeEventListener("pagehide",flush);};
      }catch{setSyncStatus("offline");}
    };
    let started=false;
    const visibilityObserver=new IntersectionObserver(entries=>{
      if(!started&&entries[0]?.isIntersecting){
        started=true;
        visibilityObserver.disconnect();
        void start();
      }
    },{threshold:0.01});
    if(root.current)visibilityObserver.observe(root.current);
    return()=>{disposed=true;visibilityObserver.disconnect();void heartbeatRef.current();cleanup();};
  },[ready,id,title,mode,visitNonce]);


  useEffect(()=>{
    if(!ready)return;
    try{localStorage.setItem(storageKey,JSON.stringify({reflection,selfChecked} satisfies Saved));}catch{}
  },[storageKey,reflection,selfChecked,ready]);

  const eligible=activeSeconds>=activeThreshold&&progress>=.72;
  async function markComplete(){if(reflection.trim().length<MIN_REFLECTION_CHARS||!selfChecked||syncStatus!=="synced"||!sessionIdRef.current)return;await heartbeatRef.current();try{const response=await fetch(`${API_BASE}/learning/sessions/${sessionIdRef.current}/complete`,{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({reflection_char_count:reflection.trim().length,self_checked:selfChecked})});if(!response.ok){setSyncStatus("error");return;}setCompleted(true);setShowNudge(false);}catch{setSyncStatus("error");}}
  function reset(){setActiveSeconds(0);setProgress(0);setInteractions(0);setReflection("");setSelfChecked(false);setAnswerOpen(false);setCompleted(false);setShowNudge(false);pendingSecondsRef.current=0;sequenceRef.current=0;sessionIdRef.current=null;setSyncStatus("connecting");try{localStorage.removeItem(storageKey);}catch{}setVisitNonce(n=>n+1);}

  return <section className="reading-coach" aria-label="Reading intelligence and learning check">
    <div className="reading-coach-top"><div><small>READING INTELLIGENCE · ACCOUNT ANALYTICS</small><b>Learning session</b></div><span className={completed?"coach-status-done":"coach-status"}>{completed?"Understanding demonstrated":syncStatus==="synced"?"Synced to your account":syncStatus==="connecting"?"Connecting…":syncStatus==="offline"?"Sign in to sync":"Sync issue"}</span></div>
    <div className="reading-coach-metrics"><span><b>{Math.floor(activeSeconds/60)}:{String(activeSeconds%60).padStart(2,"0")}</b><small>active reading time</small></span><span><b>{Math.round(progress*100)}%</b><small>{mode==="book"?"pages explored":"content traversed"}</small></span><span><b>{completed?"✓":"—"}</b><small>comprehension check</small></span></div>
    <div className="reading-coach-track"><span style={{width:`${Math.round(progress*100)}%`}}/></div>
    {showNudge&&!completed&&<div className="reading-nudge"><b>Quick scan or deep study?</b><p>You reached the end quickly. If you were just looking something up, that's fine. If this is a learning session, pause on the mechanisms, trade-offs and examples before marking it complete.</p><button type="button" onClick={()=>{setShowNudge(false);root.current?.scrollIntoView({behavior:"smooth",block:"center"});}}>I want to study this properly</button><button type="button" className="coach-quiet" onClick={()=>setShowNudge(false)}>I was only scanning</button></div>}
    <div className="reading-coach-surface" ref={root} onClick={e=>{if((e.target as HTMLElement).closest("a,button,summary,.fp-book-page"))setInteractions(n=>n+1);}}>
      {children}
    </div>
    {!completed&&<div className="reading-check">
      <div className="reading-check-heading"><small>COMPREHENSION CHECK</small><b>{eligible?"You have spent time with this material. Now explain it.":"Read the material first, then test your understanding."}</b><p>Active time counts only while this section is visible, the tab is visible and the window is focused. Scroll or page turns alone cannot complete a lesson.</p></div>
      <div className="reading-question"><b>{conceptQuestion}</b><textarea value={reflection} onChange={e=>setReflection(e.target.value)} rows={3} placeholder="Explain the concept in your own words. Include how it works, why it matters and one trade-off..."/></div>
      <button type="button" className="answer-toggle" onClick={()=>setAnswerOpen(v=>!v)}>{answerOpen?"Hide reference answer":"Reveal reference answer"}</button>
      {answerOpen&&<div className="reading-reference-answer">{expectedAnswer}</div>}
      <label className="reading-self-check"><input type="checkbox" checked={selfChecked} onChange={e=>setSelfChecked(e.target.checked)}/><span>I can explain this concept without copying the reference answer.</span></label>
      <button type="button" className="reading-complete" disabled={!eligible||reflection.trim().length<MIN_REFLECTION_CHARS||!selfChecked||syncStatus!=="synced"} onClick={markComplete}>Complete learning check</button>
      {!eligible&&<small className="reading-lock-reason">Unlocks after approximately {activeThreshold} seconds of active reading and 72% content exploration. This is a learning prompt, not a surveillance score.</small>}{syncStatus==="offline"&&<small className="reading-lock-reason">Sign in to save visits and learning time to your account. Local reading remains available.</small>}{syncStatus==="error"&&<small className="reading-lock-reason">The learning session could not be saved. Refresh the page after checking the API.</small>}
      {eligible&&reflection.trim().length<MIN_REFLECTION_CHARS&&<small className="reading-lock-reason">Add a short explanation (at least {MIN_REFLECTION_CHARS} characters) to continue.</small>}
    </div>}
    {completed&&<div className="reading-completion"><span>✦</span><div><b>Good work. You did more than scroll.</b><p>You spent {Math.floor(activeSeconds/60)}m {activeSeconds%60}s actively with “{title}”, explored the material and recorded your own explanation. Your visit and engagement summary are saved to your account; the written explanation stays in this browser only. This is evidence of deliberate study—not an objective certification of mastery.</p></div><button type="button" onClick={reset}>Study again</button></div>}
  </section>;
}
