import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractVariables,
  missingVariables,
  renderPersonalized,
  renderTemplate,
} from "./template.ts";
import { sanitizeEmailHtml } from "./sanitize.ts";
import { previewFromRecords } from "./csv.ts";

describe("template rendering", () => {
  it("substitutes known variables per recipient", () => {
    const body = "Hello {{first_name}},\n\nI am interested in {{position}} at {{company}}.\n\n{{custom_message}}\n\nBest,";
    const john = renderTemplate(body, {
      first_name: "John",
      position: "CTO",
      company: "Acme",
      custom_message: "I noticed your recent AI initiative...",
    });
    assert.match(john, /Hello John/);
    assert.match(john, /CTO at Acme/);
    assert.match(john, /AI initiative/);
    const sarah = renderTemplate(body, {
      first_name: "Sarah",
      position: "Recruiter",
      company: "Globex",
      custom_message: "I am particularly interested in...",
    });
    assert.match(sarah, /Hello Sarah/);
    assert.doesNotMatch(sarah, /John/);
  });

  it("reports missing variables instead of sending blanks unnoticed", () => {
    const missing = missingVariables("Hi {{first_name}} at {{company}}", {
      first_name: "Ada",
    });
    assert.deepEqual(missing, ["company"]);
  });

  it("extracts variables from subject and body", () => {
    const vars = extractVariables("Hello {{ first_name }} and {{email}}");
    assert.deepEqual(vars, ["first_name", "email"]);
  });

  it("returns combined missing list for personalized render", () => {
    const result = renderPersonalized({
      subject: "Hi {{first_name}}",
      body: "{{custom_message}}",
      vars: { first_name: "Ada" },
    });
    assert.equal(result.subject, "Hi Ada");
    assert.deepEqual(result.missing, ["custom_message"]);
  });
});

describe("html sanitizer", () => {
  it("strips scripts, event handlers, and remote image sources", () => {
    const dirty =
      '<p onclick="alert(1)">Hi</p><script>alert(1)</script><a href="javascript:alert(1)">x</a><img src="https://ok.example/a.png">';
    const clean = sanitizeEmailHtml(dirty);
    assert.doesNotMatch(clean, /script/i);
    assert.doesNotMatch(clean, /onclick/i);
    assert.doesNotMatch(clean, /javascript:/i);
    assert.match(clean, /<img>/);
  });

  it("rejects encoded dangerous URL schemes but preserves CID images", () => {
    const clean = sanitizeEmailHtml(
      '<a href="java&#x73;cript:alert(1)">bad</a><img src="cid:logo-1">',
    );
    assert.doesNotMatch(clean, /href=/i);
    assert.match(clean, /<img src="cid:logo-1">/);
  });
});

describe("csv import", () => {
  it("maps columns, validates emails, and reports duplicates", () => {
    const preview = previewFromRecords([
      {
        Email: "john@example.com",
        First_name: "john",
        Company: "Acme",
      },
      {
        Email: "not-an-email",
        First_name: "Bad",
        Company: "Nope",
      },
      {
        Email: "john@example.com",
        First_name: "John",
        Company: "Acme",
      },
    ]);
    assert.equal(preview.rows.length, 1);
    assert.equal(preview.rows[0].first_name, "John");
    assert.equal(preview.invalid.length, 1);
    assert.deepEqual(preview.duplicatesInFile, ["john@example.com"]);
  });
});
