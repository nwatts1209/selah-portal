"use client";
/** Allow-list HTML sanitizer for rendering rich text and converted documents (browser only). */
const ALLOWED = new Set(["P", "BR", "B", "STRONG", "I", "EM", "U", "S", "UL", "OL", "LI", "A", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "CODE", "PRE", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "SPAN", "DIV", "HR", "IMG", "SUP", "SUB"]);
const ATTRS: Record<string, string[]> = { A: ["href", "title"], IMG: ["src", "alt"], TD: ["colspan", "rowspan"], TH: ["colspan", "rowspan"] };

export function sanitizeHtml(html: string): string {
  if (typeof window === "undefined") return "";
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const walk = (el: Element) => {
    [...el.children].forEach((c) => {
      if (!ALLOWED.has(c.tagName)) {
        if (["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED"].includes(c.tagName)) { c.remove(); return; }
        c.replaceWith(...[...c.childNodes]); return walk(el);
      }
      [...c.attributes].forEach((a) => { if (!(ATTRS[c.tagName] ?? []).includes(a.name)) c.removeAttribute(a.name); });
      const href = c.getAttribute("href"); if (href && !/^(https?:|mailto:|tel:|#)/i.test(href)) c.removeAttribute("href");
      const src = c.getAttribute("src"); if (src && !/^(https?:|data:image\/)/i.test(src)) c.removeAttribute("src");
      if (c.tagName === "A") { c.setAttribute("target", "_blank"); c.setAttribute("rel", "noreferrer"); }
      walk(c);
    });
  };
  const root = doc.body.firstElementChild!;
  walk(root);
  return root.innerHTML;
}
