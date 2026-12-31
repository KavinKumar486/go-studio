"use client";
import { useRef } from "react";
import { getModelLabel } from "@/lib/models";

export function PromptBox({ value, onChange, onSubmit, disabled, mode, onMode, models, model, onModel, incognito, attachment, onAttach, onRemoveAttachment }: {
  value: string; onChange: (value: string) => void; onSubmit: () => void; disabled: boolean;
  mode: "image" | "video"; onMode: (value: "image" | "video") => void;
  models: readonly string[]; model: string; onModel: (value: string) => void; incognito?: boolean;
  attachment?: { name: string; dataUrl: string }; onAttach: (file: File) => void; onRemoveAttachment: () => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  return <section className="composer" aria-label="Create something">
    <div className="mode-tabs" role="tablist" aria-label="Media type">
      <button className={mode === "image" ? "selected" : ""} onClick={() => onMode("image")} role="tab" aria-selected={mode === "image"}>▧ Image</button>
      <button className={mode === "video" ? "selected" : ""} onClick={() => onMode("video")} role="tab" aria-selected={mode === "video"}>▷ Video</button>
    </div>
    {mode === "video" && <div className="video-unavailable" role="status">Video generation is not available at the moment.</div>}
    {attachment && <div className="attachment-preview"><img src={attachment.dataUrl} alt="Selected reference" /><span title={attachment.name}>{attachment.name}</span><button type="button" aria-label="Remove attached image" onClick={onRemoveAttachment} disabled={disabled}>×</button></div>}
    <textarea ref={input} value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); if (mode !== "video") onSubmit(); } }} placeholder={mode === "video" ? "Video generation is not available at the moment." : "Describe what you want to create or change…"} rows={2} disabled={disabled || mode === "video"} aria-label="Your prompt" />
    <div className="composer-bottom">
      <input ref={imageInput} className="visually-hidden" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Choose an image to attach" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) onAttach(file); event.currentTarget.value = ""; }} />
      <button className="attach-button" type="button" onClick={() => imageInput.current?.click()} disabled={disabled}>↥ Image</button>
      {mode === "image" && <select className="model-select" aria-label="Image model" value={model} onChange={(event) => onModel(event.target.value)} disabled={disabled}>{models.map((item) => <option key={item} value={item}>{getModelLabel(item)}</option>)}</select>}
      <span className="privacy-note">{incognito ? "Not saved in this browser. Prompts are still sent to fal." : "Your prompt stays in this browser"}</span>
      <button className="send-button" aria-label="Send prompt" onClick={onSubmit} disabled={disabled || mode === "video" || !value.trim()}>{disabled ? "…" : "↑"}</button>
    </div>
  </section>;
}
