export const NEW_IMAGE_MODELS = [
  "fal-ai/flux/schnell",
  "fal-ai/flux/dev",
  "google/nano-banana-2.1",
  "openai/gpt-image-2",
] as const;

export const EDIT_IMAGE_MODELS = [
  "google/nano-banana-2.1/edit",
  "openai/gpt-image-2/edit",
] as const;

export const DEFAULT_NEW_IMAGE_MODEL = "fal-ai/flux/schnell";
export const DEFAULT_EDIT_IMAGE_MODEL = "google/nano-banana-2.1/edit";

export const ALLOWED_MODELS: readonly string[] = [...NEW_IMAGE_MODELS, ...EDIT_IMAGE_MODELS];

export type ImageModel = (typeof NEW_IMAGE_MODELS)[number] | (typeof EDIT_IMAGE_MODELS)[number];

export function isAllowedModel(value: unknown): value is ImageModel {
  return typeof value === "string" && ALLOWED_MODELS.includes(value);
}

export function isAllowedModelForMode(value: unknown, isEdit: boolean): value is ImageModel {
  const list: readonly string[] = isEdit ? EDIT_IMAGE_MODELS : NEW_IMAGE_MODELS;
  return typeof value === "string" && list.includes(value);
}
