"use client";
import { useEffect, useState } from "react";
import type { PlanStep, RunSnapshot } from "@/lib/types";

export function PlanCard({ snapshot, onProceed, onUpdate, onCancel, busy }: { snapshot: RunSnapshot; onProceed: () => void; onUpdate: (prompt: string) => void; onCancel: () => void; busy: boolean }) {
  const [editing, setEditing] = useState(false);
  const [prompt, setPrompt] = useState(snapshot.prompt);
  useEffect(() => setPrompt(snapshot.prompt), [snapshot.prompt]);
  return <section className="plan-card" aria-label="Review generation plan">
    <div className="card-eyebrow"><span className="status-dot" /> BEFORE GENERATION</div>
    <h3>Here’s what I’ll do</h3>
    <p className="plan-source">Previewed from your prompt. The agent may refine the steps after you proceed.</p>
    <p className="plan-prompt">“{snapshot.prompt}”</p>
    <ol className="plan-list">{snapshot.plan.map((step: PlanStep, index: number) => <li key={step.id}><span className="sigil small">{step.sigil}</span><span>{step.label}</span><span className="plan-index">{index + 1}</span></li>)}</ol>
    {editing && <form className="inline-plan-edit" onSubmit={(event) => { event.preventDefault(); if (prompt.trim()) { onUpdate(prompt.trim()); setEditing(false); } }}><label htmlFor={`edit-plan-${snapshot.runId}`}>Edit your request</label><textarea id={`edit-plan-${snapshot.runId}`} value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={3} disabled={busy} /><div><button className="button-primary" type="submit" disabled={busy || !prompt.trim()}>Update plan</button><button className="button-quiet" type="button" onClick={() => { setPrompt(snapshot.prompt); setEditing(false); }} disabled={busy}>Keep current plan</button></div></form>}
    <div className="price-line"><span>Estimated price</span><strong>{snapshot.estimatedPrice ?? "Unknown"}</strong><small>{snapshot.estimateLabel}</small></div>
    <p className="estimate-note">Approximate only. The selected model may change the final cost.</p>
    {!editing && <div className="plan-actions"><button className="button-primary" disabled={busy} onClick={onProceed}>{busy ? "Starting…" : "Proceed"}</button><button className="button-secondary" disabled={busy} onClick={() => { setPrompt(snapshot.prompt); setEditing(true); }}>Edit</button><button className="button-quiet" disabled={busy} onClick={onCancel}>Cancel</button></div>}
  </section>;
}
