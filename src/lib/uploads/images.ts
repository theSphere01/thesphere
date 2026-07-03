import "server-only";

import { randomUUID } from "crypto";

const DEFAULT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

type ImageValidationOptions = {
  label?: string;
  maxBytes?: number;
};

export type ImageValidationResult =
  | { ok: true; extension: string; contentType: string }
  | { ok: false; error: string; status: 400 | 413 };

export function validateImageUpload(
  file: File,
  { label = "Image", maxBytes = DEFAULT_IMAGE_MAX_BYTES }: ImageValidationOptions = {},
): ImageValidationResult {
  const extension = ALLOWED_IMAGE_TYPES[file.type];

  if (!extension) {
    return {
      ok: false,
      status: 400,
      error: `${label} must be a JPG, PNG, or WebP image`,
    };
  }

  if (file.size > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `${label} must be ${Math.floor(maxBytes / 1024 / 1024)}MB or smaller`,
    };
  }

  return { ok: true, extension, contentType: file.type };
}

export function normalizeStorageFolder(folder: string) {
  const normalized = folder
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-zA-Z0-9/_-]/g, "-")
    .replace(/\/{2,}/g, "/");

  return normalized || "general";
}

export function createImageStoragePath(folder: string, extension: string) {
  return `${normalizeStorageFolder(folder)}/${Date.now()}-${randomUUID()}.${extension}`;
}
