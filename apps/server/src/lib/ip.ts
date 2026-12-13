import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";

import { env } from "@/env";
import type { Env } from "@/lib/context";

interface ResolveClientIpInput {
  forwardedFor?: string | null;
  realIp?: string | null;
  remoteAddress?: string | null;
  trustProxy: boolean;
}

interface ClientAddressInfo {
  forwardedFor: string | undefined;
  realIp: string | undefined;
  remoteAddress: string | undefined;
}

const rightmostForwardedIp = (forwardedFor: string): string | null => {
  const parts = forwardedFor
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  return parts.at(-1) ?? null;
};

export const resolveClientIpFromParts = (
  input: ResolveClientIpInput
): string | null => {
  if (input.trustProxy) {
    if (input.forwardedFor) {
      const ip = rightmostForwardedIp(input.forwardedFor);

      if (ip) {
        return ip;
      }
    }

    if (input.realIp && input.realIp.length > 0) {
      return input.realIp;
    }
  }

  if (input.remoteAddress && input.remoteAddress.length > 0) {
    return input.remoteAddress;
  }

  return null;
};

export const resolveClientIpFromHeaders = (
  headers: Headers | undefined,
  trustProxy: boolean,
  remoteAddress?: string | null
): string | null =>
  resolveClientIpFromParts({
    forwardedFor: headers?.get("x-forwarded-for"),
    realIp: headers?.get("x-real-ip"),
    remoteAddress: remoteAddress ?? null,
    trustProxy,
  });

export const getClientAddressInfo = (c: Context<Env>): ClientAddressInfo => {
  let remoteAddress: string | undefined;

  try {
    remoteAddress = getConnInfo(c).remote.address ?? undefined;
  } catch {
    remoteAddress = undefined;
  }

  return {
    forwardedFor: c.req.header("x-forwarded-for"),
    realIp: c.req.header("x-real-ip"),
    remoteAddress,
  };
};

export const resolveClientIp = (
  c: Context<Env>,
  trustProxy = env.TRUST_PROXY
): string | null => {
  const { forwardedFor, realIp, remoteAddress } = getClientAddressInfo(c);

  return resolveClientIpFromParts({
    forwardedFor: forwardedFor ?? null,
    realIp: realIp ?? null,
    remoteAddress: remoteAddress ?? null,
    trustProxy,
  });
};
