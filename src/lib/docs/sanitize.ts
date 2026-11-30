/** Allow-list HTML sanitizer for rich text (works on server and client, no DOM needed). */
const ALLOWED = new Set(["p", "br", "b", "strong", "i", "em", "u", "ul", "ol", "li", "a", "div", "span", "h3", "h4", "blockquote"]);
const DROP_WITH_CONTENT = new Set(["script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math", "title", "head", "textarea", "select"]);

const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const decode = (s: string) => s.replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/&#(\d+);?/g, (_, d) => String.fromCharCode(Number(d))).replace(/&colon;/gi, ":").replace(/&tab;|&newline;/gi, "");

export function safeHref(raw: string): string | null {
  const v = decode(raw).replace(/[\u0000-\u001f\u007f\s]+/g, "").trim();
  if (/^(https?:|mailto:|tel:)/i.test(v)) return v;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return null; // javascript:, data:, vbscript: …
  if (/^(\/|#)/.test(v)) return v;
  return v ? `https://${v}` : null;
}

export function sanitizeHtml(html: string | null | undefined): string {
  if (!html) return "";
  let out = "";
  let skipping: string | null = null; let skipDepth = 0;
  const re = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>|<|>|[^<>]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const tok = m[0];
    if (tok.startsWith("<!--")) continue;
    const name = m[1]?.toLowerCase();
    if (skipping) {
      if (name === skipping) { if (tok.startsWith("</")) { if (--skipDepth === 0) skipping = null; } else skipDepth++; }
      continue;
    }
    if (!name) { out += tok === "<" ? "&lt;" : tok === ">" ? "&gt;" : tok; continue; }
    const closing = tok.startsWith("</");
    if (DROP_WITH_CONTENT.has(name)) { if (!closing && !/\/>$/.test(tok)) { skipping = name; skipDepth = 1; } continue; }
    if (!ALLOWED.has(name)) continue;
    if (closing) { if (name !== "br") out += `</${name}>`; continue; }
    if (name === "a") {
      const hm = (m[2] || "").match(/href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const href = hm ? safeHref(hm[2] ?? hm[3] ?? hm[4] ?? "") : null;
      out += href ? `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">` : "<a>";
      continue;
    }
    out += name === "br" ? "<br>" : `<${name}>`;
  }
  return out;
}

/** Plain text version (for search, titles, previews). */
export const htmlToText = (html: string | null | undefined) =>
  sanitizeHtml(html).replace(/<\/(p|div|li|h3|h4)>|<br>/g, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\n{3,}/g, "\n\n").trim();
