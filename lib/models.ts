export interface ModelConfig {
  label: string;
  endpoint: string;
  mode: "new" | "edit";
}

export const MODEL_ALIASES = {
  fast: { label: "Fast", endpoint: "fal-ai/flux/schnell", mode: "new" },
  quality: { label: "Quality", endpoint: "fal-ai/flux/dev", mode: "new" },
  nano: { label: "Nano Banana 2.1", endpoint: "google/nano-banana-2.1", mode: "new" },
  gpt: { label: "GPT Image 2", endpoint: "openai/gpt-image-2", mode: "new" },
  "nano-edit": { label: "Nano Banana Edit", endpoint: "google/nano-banana-2.1/edit", mode: "edit" },
  "gpt-edit": { label: "GPT Image Edit", endpoint: "openai/gpt-image-2/edit", mode: "edit" },
} as const satisfies Record<string, ModelConfig>;

export type ModelAlias = keyof typeof MODEL_ALIASES;

export const NEW_IMAGE_MODELS = (Object.keys(MODEL_ALIASES) as ModelAlias[]).filter(
  (alias) => MODEL_ALIASES[alias].mode === "new"
);

export const EDIT_IMAGE_MODELS = (Object.keys(MODEL_ALIASES) as ModelAlias[]).filter(
  (alias) => MODEL_ALIASES[alias].mode === "edit"
);

export const DEFAULT_NEW_IMAGE_MODEL: ModelAlias = "fast";
export const DEFAULT_EDIT_IMAGE_MODEL: ModelAlias = "nano-edit";

export const ALLOWED_MODELS: readonly string[] = Object.keys(MODEL_ALIASES);

export function isAllowedModel(value: unknown): value is ModelAlias {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MODEL_ALIASES, value);
}

export function isAllowedModelForMode(value: unknown, isEdit: boolean): value is ModelAlias {
  if (!isAllowedModel(value)) return false;
  return MODEL_ALIASES[value].mode === (isEdit ? "edit" : "new");
}

export function resolveModelEndpoint(alias: string): string {
  return isAllowedModel(alias) ? MODEL_ALIASES[alias].endpoint : alias;
}

export function getModelLabel(aliasOrEndpoint: string): string {
  if (isAllowedModel(aliasOrEndpoint)) return MODEL_ALIASES[aliasOrEndpoint].label;
  const match = (Object.values(MODEL_ALIASES) as ModelConfig[]).find((item) => item.endpoint === aliasOrEndpoint);
  return match ? match.label : aliasOrEndpoint;
}
