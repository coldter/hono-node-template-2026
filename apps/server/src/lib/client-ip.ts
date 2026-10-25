import { resolveClientIpFromParts } from "@/lib/ip";

interface RateLimitKeyInput {
  forwardedFor: string | undefined;
  remoteAddress: string | undefined;
  trustProxy: boolean;
}

export const resolveRateLimitKey = (input: RateLimitKeyInput): string | null =>
  resolveClientIpFromParts({
    forwardedFor: input.forwardedFor ?? null,
    remoteAddress: input.remoteAddress ?? null,
    trustProxy: input.trustProxy,
  });
