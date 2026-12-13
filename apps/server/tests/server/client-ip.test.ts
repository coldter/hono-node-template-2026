import { describe, expect, it } from "vitest";

import { resolveClientIpFromParts } from "@/lib/ip";

describe(resolveClientIpFromParts, () => {
  it("should resolve forwarded and real-ip headers only when trustProxy is enabled", () => {
    expect(
      resolveClientIpFromParts({
        forwardedFor: "1.1.1.1, 2.2.2.2, 3.3.3.3",
        remoteAddress: "9.9.9.9",
        trustProxy: true,
      })
    ).toBe("3.3.3.3");

    expect(
      resolveClientIpFromParts({
        forwardedFor: "1.1.1.1",
        realIp: "2.2.2.2",
        remoteAddress: "9.9.9.9",
        trustProxy: false,
      })
    ).toBe("9.9.9.9");

    expect(
      resolveClientIpFromParts({
        forwardedFor: undefined,
        realIp: "2.2.2.2",
        remoteAddress: "9.9.9.9",
        trustProxy: true,
      })
    ).toBe("2.2.2.2");
  });

  it("should fall back to remoteAddress or null when headers are absent or blank", () => {
    expect(
      resolveClientIpFromParts({
        forwardedFor: undefined,
        remoteAddress: "9.9.9.9",
        trustProxy: true,
      })
    ).toBe("9.9.9.9");

    expect(
      resolveClientIpFromParts({
        forwardedFor: undefined,
        remoteAddress: undefined,
        trustProxy: false,
      })
    ).toBeNull();

    expect(
      resolveClientIpFromParts({
        forwardedFor: " , ",
        remoteAddress: undefined,
        trustProxy: true,
      })
    ).toBeNull();
  });
});
