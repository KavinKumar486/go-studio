"use client";
import type { RunSnapshot } from "@/lib/types";

export function ProgressCard({ snapshot, onStop }: { snapshot: RunSnapshot; onStop: () => void }) {
  return <section className="progress-card" aria-live="polite">
    <div className="progress-head"><span className="spinner" /><div><strong>{snapshot.phase === "queued" ? "Waiting to start" : "Working on it"}</strong><span>{snapshot.outputText}</span></div>{snapshot.phase !== "finished" && <button className="button-quiet stop-button" onClick={onStop}>Stop</button>}</div>
    {snapshot.plan.length > 0 && <ol className="progress-steps">{snapshot.plan.map((step, index) => <li key={step.id} className={step.status}><span>{step.status === "completed" ? "✓" : step.sigil}</span><span>{step.label}</span><small>{step.status === "running" ? "Now" : step.status === "completed" ? "Done" : String(index + 1).padStart(2, "0")}</small></li>)}</ol>}
  </section>;
}
