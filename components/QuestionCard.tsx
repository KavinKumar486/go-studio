"use client";
import { useState } from "react";
import type { RunSnapshot } from "@/lib/types";

export function QuestionCard({ snapshot, onAnswer, onCancel, busy }: { snapshot: RunSnapshot; onAnswer: (text: string) => void; onCancel: () => void; busy: boolean }) {
  const [text, setText] = useState("");
  if (snapshot.inputKind === "approval") return <section className="question-card"><div className="card-eyebrow">AGENT APPROVAL</div><h3>{snapshot.question ?? "The agent is ready for approval."}</h3><button className="button-primary" onClick={() => onAnswer("approve")} disabled={busy}>Approve step</button><button className="button-quiet" onClick={() => onAnswer("reject")} disabled={busy}>Reject</button></section>;
  return <section className="question-card"><div className="card-eyebrow">ONE QUICK QUESTION</div><h3>{snapshot.question ?? "What should I focus on?"}</h3><form onSubmit={(event) => { event.preventDefault(); if (text.trim()) onAnswer(text.trim()); }}><input value={text} onChange={(event) => setText(event.target.value)} placeholder="Type your answer…" disabled={busy} /><button className="button-primary" disabled={busy || !text.trim()}>Answer</button></form><button className="button-quiet" onClick={onCancel} disabled={busy}>Cancel</button></section>;
}
