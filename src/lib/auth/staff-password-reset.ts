import "server-only";

import { createHash, randomBytes } from "node:crypto";

export const STAFF_PASSWORD_RESET_TTL_MINUTES = 20;

export function hashStaffPasswordResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createStaffPasswordResetToken() {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashStaffPasswordResetToken(token),
  };
}
