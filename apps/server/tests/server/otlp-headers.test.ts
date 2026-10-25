import { describe, expect, it } from "vitest";

import { parseOtlpHeaders } from "@/env";

const MALFORMED_PAIR = /malformed header pair/iu;
const MUST_BE_STRING = /must be a string/iu;

describe(parseOtlpHeaders, () => {
  it("should parse comma-separated pairs and JSON", () => {
    expect(
      parseOtlpHeaders(
        " Authorization = Bearer a=b=c , X-Axiom-Dataset = my-dataset "
      )
    ).toStrictEqual({
      Authorization: "Bearer a=b=c",
      "X-Axiom-Dataset": "my-dataset",
    });

    expect(parseOtlpHeaders('{"Authorization":"Bearer x"}')).toStrictEqual({
      Authorization: "Bearer x",
    });
  });

  it("should reject malformed header pairs", () => {
    expect(() => parseOtlpHeaders("Authorization=")).toThrow(MALFORMED_PAIR);
    expect(() => parseOtlpHeaders("=value")).toThrow(MALFORMED_PAIR);
  });

  it("should reject non-string JSON values and invalid JSON", () => {
    expect(() => parseOtlpHeaders('{"a":1}')).toThrow(MUST_BE_STRING);
    expect(() => parseOtlpHeaders("{not json")).toThrow(SyntaxError);
  });
});
