import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSendAsIdentities } from "./send-as.ts";

describe("parseSendAsIdentities", () => {
  it("reads Gmail-style sendAs entries", () => {
    const out = parseSendAsIdentities({
      sendAs: [
        { sendAsEmail: "Me@Example.com ", displayName: "Me", isDefault: true },
        { sendAsEmail: "alias@example.com", displayName: "", isDefault: false },
      ],
    });
    assert.deepEqual(out, [
      { email: "me@example.com", displayName: "Me", isDefault: true },
      { email: "alias@example.com", displayName: null, isDefault: false },
    ]);
  });

  it("reads alternate envelope spellings and dedupes", () => {
    // Note: MCP result/data envelopes are unwrapped upstream by unwrapData —
    // the parser only handles the identity-list shapes themselves.
    const out = parseSendAsIdentities({
      identities: [
        { email: "a@example.com", name: "A", is_primary: true },
        { address: "A@EXAMPLE.COM" },
      ],
    });
    assert.deepEqual(out, [{ email: "a@example.com", displayName: "A", isDefault: true }]);
  });

  it("drops entries without a usable address and non-objects", () => {
    assert.deepEqual(parseSendAsIdentities({ sendAs: [{ displayName: "Nope" }, null, 42] }), []);
    assert.deepEqual(parseSendAsIdentities(null), []);
  });
});
