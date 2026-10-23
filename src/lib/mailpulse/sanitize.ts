const ALLOWED_TAGS = new Set([
  "a",
  "b",
  "blockquote",
  "br",
  "code",
  "div",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "hr",
  "i",
  "img",
  "li",
  "ol",
  "p",
  "pre",
  "span",
  "strong",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "u",
  "ul",
]);

const ALLOWED_ATTR: Record<string, Set<string>> = {
  a: new Set(["href", "title", "target", "rel"]),
  img: new Set(["src", "alt", "width", "height"]),
  td: new Set(["colspan", "rowspan"]),
  th: new Set(["colspan", "rowspan"]),
};

function decodeUrlEntities(value: string): string {
  return value
    .replace(/&#(x[0-9a-f]+|[0-9]+);?/gi, (_, encoded: string) => {
      const isHex = encoded[0].toLowerCase() === "x";
      const codePoint = Number.parseInt(encoded.slice(isHex ? 1 : 0), isHex ? 16 : 10);
      return Number.isSafeInteger(codePoint) ? String.fromCodePoint(codePoint) : "";
    })
    .replace(/&colon;?/gi, ":");
}

function isSafeUrl(value: string): boolean {
  const trimmed = decodeUrlEntities(value).trim();
  if (!trimmed) return false;
  const lower = [...trimmed.toLowerCase()]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return (code > 31 && code !== 127 && code !== 160) || character === "\n";
    })
    .join("");
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:")
  ) {
    return false;
  }
  return /^(https?:|mailto:|cid:|\/|#)/i.test(trimmed);
}

function escapeText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function sanitizeEmailHtml(html: string): string {
  if (!html) return "";
  const withoutDanger = html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[\s\S]*?>/gi, "")
    .replace(/<link[\s\S]*?>/gi, "")
    .replace(/<meta[\s\S]*?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  return withoutDanger.replace(
    /<\/?([a-zA-Z0-9]+)([^>]*)>/g,
    (full, rawTag: string, rawAttrs: string) => {
      const closing = full.startsWith("</");
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) return "";
      if (closing) return `</${tag}>`;
      const allowed = ALLOWED_ATTR[tag];
      if (!allowed || !rawAttrs) return `<${tag}>`;
      const attrs: string[] = [];
      const attrRe = /([a-zA-Z_:][a-zA-Z0-9:._-]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g;
      let match: RegExpExecArray | null;
      while ((match = attrRe.exec(rawAttrs))) {
        const name = match[1].toLowerCase();
        if (!allowed.has(name)) continue;
        const value = match[3] ?? match[4] ?? match[5] ?? "";
        if ((name === "href" || name === "src") && !isSafeUrl(value)) continue;
        // Block remote images to prevent tracking pixels and unsolicited fetches;
        // inline CID images remain available for synced Gmail messages.
        if (tag === "img" && name === "src" && !/^cid:/i.test(value.trim())) continue;
        if (name === "target") {
          attrs.push(`target="_blank" rel="noopener noreferrer"`);
          continue;
        }
        attrs.push(`${name}="${escapeText(value)}"`);
      }
      if (tag === "a" && !attrs.some((a) => a.startsWith("rel="))) {
        attrs.push(`rel="noopener noreferrer"`);
      }
      return `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}>`;
    },
  );
}

export function textToHtml(text: string): string {
  return escapeText(text).replace(/\n/g, "<br/>");
}
