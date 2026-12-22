import { describe, expect, it } from "vitest";
import { extensionDefShapeError, extensionValueErrors } from "../../src/shared/record_model/extensions";
import type { ExtensionDefRecord } from "../../src/shared/record_model/types";

const HEX = "0123456789abcdef".repeat(4);

function def(type: string): ExtensionDefRecord {
  return {
    kind: "extensionDef",
    name: "m3e:nodeType:sample",
    version: 1,
    target: "node",
    fields: [{ name: "ref", type, required: true }],
    rev: 0,
  };
}

function problems(type: string, value: unknown): string[] {
  const record = def(type);
  const defs = new Map([["m3e:nodeType:sample@1", record]]);
  return extensionValueErrors(
    ["m3e:nodeType:sample@1"],
    { "m3e:nodeType:sample/ref": value as never },
    "node",
    defs,
  ).map((problem) => problem.message);
}

describe("blobRef field type", () => {
  it("accepts blobRef and list<blobRef> and rejects a type the vocabulary does not name", () => {
    expect(extensionDefShapeError(def("blobRef"))).toBeUndefined();
    expect(extensionDefShapeError(def("list<blobRef>"))).toBeUndefined();
    expect(extensionDefShapeError(def("blob"))).toMatch(/unknown type "blob"/);
  });

  it("accepts only sha256: and 64 lowercase hex digits, including inside a list", () => {
    expect(problems("blobRef", `sha256:${HEX}`)).toEqual([]);
    expect(problems("blobRef", `sha256:${HEX.toUpperCase()}`)).toEqual([
      "extension m3e:nodeType:sample@1 field ref expected a blobRef.",
    ]);
    expect(problems("blobRef", `sha256:${"a".repeat(63)}`)).toEqual([
      "extension m3e:nodeType:sample@1 field ref expected a blobRef.",
    ]);
    expect(problems("blobRef", `sha256:${"a".repeat(65)}`)).toEqual([
      "extension m3e:nodeType:sample@1 field ref expected a blobRef.",
    ]);
    expect(problems("blobRef", HEX)).toEqual([
      "extension m3e:nodeType:sample@1 field ref expected a blobRef.",
    ]);
    expect(problems("list<blobRef>", [`sha256:${HEX}`, `sha256:${"b".repeat(64)}`])).toEqual([]);
    expect(problems("list<blobRef>", [`sha256:${HEX}`, `sha256:${"b".repeat(63)}`])).toEqual([
      "extension m3e:nodeType:sample@1 field ref expected a blobRef.",
    ]);
    expect(problems("list<blobRef>", `sha256:${HEX}`)).toEqual([
      "extension m3e:nodeType:sample@1 field ref expected a list of blobRef.",
    ]);
  });
});
