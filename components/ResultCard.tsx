"use client";
import { useState } from "react";
import type { RunSnapshot } from "@/lib/types";
import { getModelLabel, resolveModelEndpoint } from "@/lib/models";
import { EditEdge } from "./EditEdge";

export function ResultCard({ snapshot, onRetry, onFollowup }: { snapshot: RunSnapshot; onRetry: () => void; onFollowup: () => void }) {
  const [before, setBefore] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  if (snapshot.status === "failed") return <section className="result-message failed"><div className="result-label">RUN FAILED</div><p>{snapshot.error ?? "Something went wrong."}</p><button className="button-primary" onClick={onRetry}>Retry</button></section>;
  if (snapshot.status === "cancelled") return <section className="result-message"><p>{snapshot.outputText}</p><button className="button-secondary" onClick={onRetry}>Edit and resend</button></section>;
  if (snapshot.status === "incomplete") return <section className="result-message"><div className="result-label">INCOMPLETE</div><p>{snapshot.outputText}</p>{snapshot.error && <p className="muted">{snapshot.error}</p>}{snapshot.artifacts.map((artifact) => <figure className="artifact-card incomplete-artifact" key={artifact.id}>{artifact.type === "video" ? <video src={artifact.url} controls /> : <img src={artifact.url} alt={artifact.alt} />}<figcaption><span>{artifact.alt}</span><a className="download-link" href={artifact.url} download>Download ↓</a></figcaption></figure>)}<button className="button-primary" onClick={onRetry}>Retry</button></section>;
  const requestedEndpoint = snapshot.model ? resolveModelEndpoint(snapshot.model) : undefined;
  const actualLabel = snapshot.actualModel ? getModelLabel(snapshot.actualModel) : undefined;
  const requestedLabel = snapshot.model ? getModelLabel(snapshot.model) : undefined;
  const modelNote = snapshot.actualModel
    ? requestedEndpoint && snapshot.actualModel !== requestedEndpoint
      ? `Model: ${actualLabel} (differs from requested: ${requestedLabel})`
      : `Model: ${actualLabel}`
    : requestedLabel ? `Requested model: ${requestedLabel}` : undefined;
  return <section className="result-block">
    <div className="result-label">RESULT <span>· {snapshot.status === "completed" ? "Complete" : "Preview"}</span></div>
    {modelNote && <p className="muted model-note">{modelNote}</p>}
    {snapshot.artifacts.map((artifact) => <figure className="artifact-card" key={artifact.id}>
      {artifact.type === "video" ? <video src={artifact.url} controls /> : <img src={before && artifact.beforeUrl ? artifact.beforeUrl : artifact.url} alt={artifact.alt} />}
      <figcaption><span>{artifact.alt}</span>{artifact.type === "image" && artifact.beforeUrl && <button className="before-toggle" onClick={() => setBefore(!before)}>{before ? "After" : "Before"}</button>}<a className="download-link" href={artifact.url} download>Download ↓</a></figcaption>
    </figure>)}
    {snapshot.artifacts.length === 0 && <p className="muted">The run finished without a media artifact.</p>}
    <EditEdge steps={snapshot.plan} active={active} onSelect={setActive} />
    <div className="new-list"><h4>What’s new</h4>{snapshot.plan.map((step, index) => <div className={`new-item ${active === step.id ? "active" : ""}`} key={step.id} onMouseEnter={() => setActive(step.id)} onMouseLeave={() => setActive(null)}><span>{index + 1}</span><b>{step.sigil}</b>{step.label}</div>)}</div>
    {snapshot.outputText && <p className="result-caption">{snapshot.outputText}</p>}
    <button className="button-secondary follow-up" onClick={onFollowup}>Make a follow-up edit <span>↗</span></button>
  </section>;
}
