"use client";
import type { PlanStep } from "@/lib/types";

export function EditEdge({ steps, active, onSelect }: { steps: PlanStep[]; active: string | null; onSelect: (id: string | null) => void }) {
  return <div className="edit-edge" aria-label="Requested changes"><div className="edge-rail">{steps.map((step, index) => <button key={step.id} className={`edge-sigil ${active === step.id ? "active" : ""}`} onClick={() => onSelect(active === step.id ? null : step.id)} aria-label={`Highlight requested change ${index + 1}: ${step.label}`}>{step.sigil}</button>)}</div><ol className="change-list">{steps.map((step, index) => <li key={step.id} className={active === step.id ? "active" : ""} onMouseEnter={() => onSelect(step.id)} onMouseLeave={() => onSelect(null)}><span>{index + 1}</span><b>{step.sigil}</b>{step.label}</li>)}</ol></div>;
}
