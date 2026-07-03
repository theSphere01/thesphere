import "server-only";

import { createHmac, timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";

const TOKEN_VERSION = "v1";
const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 30;

type ProfileAccessPayload = {
  sub: string;
  purpose: "profile_access";
  iat: number;
  exp: number;
};

function base64url(input: string | Buffer) {
  return Buffer.from(input).toString("base64url");
}

function secret() {
  const value =
    process.env.PARENT_ACCESS_SECRET ||
    process.env.OTP_SECRET ||
    process.env.NFC_SIGNING_SECRET;

  if (!value || value.length < 16) {
    throw new Error("Parent access secret not configured");
  }

  return value;
}

function sign(unsigned: string) {
  return createHmac("sha256", secret()).update(unsigned).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function issueProfileAccessToken(profileId: string, ttlSeconds = DEFAULT_TTL_SECONDS) {
  const now = Math.floor(Date.now() / 1000);
  const payload: ProfileAccessPayload = {
    sub: profileId,
    purpose: "profile_access",
    iat: now,
    exp: now + ttlSeconds,
  };
  const encodedPayload = base64url(JSON.stringify(payload));
  const unsigned = `${TOKEN_VERSION}.${encodedPayload}`;
  return `${unsigned}.${sign(unsigned)}`;
}

export function verifyProfileAccessToken(token: string, expectedProfileId?: string) {
  const [version, encodedPayload, signature, extra] = token.split(".");
  if (version !== TOKEN_VERSION || !encodedPayload || !signature || extra) return null;

  const unsigned = `${version}.${encodedPayload}`;
  if (!safeEqual(sign(unsigned), signature)) return null;

  let payload: ProfileAccessPayload;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as ProfileAccessPayload;
  } catch {
    return null;
  }

  if (payload.purpose !== "profile_access") return null;
  if (!payload.sub || (expectedProfileId && payload.sub !== expectedProfileId)) return null;
  if (payload.exp <= Math.floor(Date.now() / 1000)) return null;

  return payload;
}

export function getProfileAccessToken(req: NextRequest) {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1] ?? req.nextUrl.searchParams.get("access_token") ?? "";
}

export function hasProfileAccess(req: NextRequest, profileId: string) {
  const token = getProfileAccessToken(req);
  return token ? Boolean(verifyProfileAccessToken(token, profileId)) : false;
}

export function requireProfileAccess(req: NextRequest, profileId: string) {
  if (!hasProfileAccess(req, profileId)) {
    const error = new Error("Profile verification required");
    Object.assign(error, { status: 401 });
    throw error;
  }
}

