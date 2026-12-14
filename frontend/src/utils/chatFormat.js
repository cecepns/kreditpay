import DOMPurify from "dompurify";

const ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "ol",
  "ul",
  "li",
  "blockquote",
  "div",
  "span",
  "a",
];

const ALLOWED_ATTR = ["class", "href", "target", "rel"];

export function isRichHtml(raw) {
  return typeof raw === "string" && /<\/?[a-z][\s\S]*>/i.test(raw);
}

export function stripChatHtml(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|li|div|blockquote)>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function hasMeaningfulChatContent(raw) {
  return stripChatHtml(raw).length > 0;
}

export function sanitizeChatHtml(raw) {
  if (!raw) return "";
  return DOMPurify.sanitize(String(raw), {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
  }).replace(/&nbsp;|\u00A0/gi, " ");
}

/**
 * Mengonversi HTML clipboard (Word, Docs, Notes, Keyboard) agar tag/style bold,
 * italic, dan underline tetap terjaga setelah disanitasi.
 */
export function normalizePastedHtml(rawHtml) {
  if (!rawHtml || typeof document === "undefined") return "";
  const doc = new DOMParser().parseFromString(rawHtml, "text/html");

  // Hapus tag non-konten (meta, style, script)
  doc.querySelectorAll("style, script, meta, link, title").forEach((el) => el.remove());

  // Konversi inline style bold/italic/underline ke tag semantik sebelum sanitasi
  doc.body.querySelectorAll("[style]").forEach((el) => {
    const style = el.getAttribute("style") || "";
    const fwMatch = style.match(/font-weight\s*:\s*([^;]+)/i);
    if (fwMatch) {
      const val = fwMatch[1].trim().toLowerCase();
      const num = parseInt(val, 10);
      if (val === "bold" || val === "bolder" || (!Number.isNaN(num) && num >= 600)) {
        const strong = doc.createElement("strong");
        while (el.firstChild) strong.appendChild(el.firstChild);
        el.appendChild(strong);
      }
    }
    if (/font-style\s*:\s*italic/i.test(style)) {
      const em = doc.createElement("em");
      while (el.firstChild) em.appendChild(el.firstChild);
      el.appendChild(em);
    }
    if (/text-decoration[^;]*underline/i.test(style)) {
      const u = doc.createElement("u");
      while (el.firstChild) u.appendChild(el.firstChild);
      el.appendChild(u);
    }
    el.removeAttribute("style");
  });

  return sanitizeChatHtml(doc.body.innerHTML);
}

/**
 * Mengubah **teks** dan *teks* pada text node HTML menjadi elemen <strong> secara aman.
 */
function applyMarkdownBoldToHtml(sanitizedHtml) {
  if (!sanitizedHtml || !sanitizedHtml.includes("*") || typeof document === "undefined") {
    return sanitizedHtml;
  }

  const template = document.createElement("template");
  template.innerHTML = sanitizedHtml;

  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.nodeValue && node.nodeValue.includes("*")) {
      textNodes.push(node);
    }
  }

  const boldRegex = /(?:\*\*([^*\n]+)\*\*|(^|[\s(>])\*([^*\n]+)\*(?=$|[\s.,!?:;)<"']))/gm;

  textNodes.forEach((textNode) => {
    const value = textNode.nodeValue;
    boldRegex.lastIndex = 0;
    let lastIndex = 0;
    let match;
    let hasMatch = false;
    const frag = document.createDocumentFragment();

    while ((match = boldRegex.exec(value)) !== null) {
      hasMatch = true;
      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(value.slice(lastIndex, match.index)));
      }
      const prefix = match[2] || "";
      const boldText = match[1] || match[3] || "";
      if (prefix) {
        frag.appendChild(document.createTextNode(prefix));
      }
      const strong = document.createElement("strong");
      strong.textContent = boldText;
      frag.appendChild(strong);
      lastIndex = match.index + match[0].length;
    }

    if (!hasMatch) return;
    if (lastIndex < value.length) {
      frag.appendChild(document.createTextNode(value.slice(lastIndex)));
    }
    textNode.parentNode?.replaceChild(frag, textNode);
  });

  return template.innerHTML;
}

/**
 * Mengubah markdown/WhatsApp bold (*teks* / **teks**) pada pesan teks biasa menjadi HTML aman.
 */
export function formatPlainChatToHtml(raw) {
  if (!raw) return "";
  const escaped = String(raw)
    .replace(/&nbsp;|\u00A0/gi, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const withBold = escaped
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(>])\*([^*\n]+)\*(?=$|[\s.,!?:;)<"'])/gm, "$1<strong>$2</strong>")
    .replace(/\n/g, "<br />");

  return sanitizeChatHtml(withBold);
}

/**
 * Merender pesan chat (baik rich HTML dari contentEditable maupun plain text dengan *bold*).
 */
export function renderChatMessageHtml(raw) {
  if (!raw) return "";
  if (isRichHtml(raw)) {
    return applyMarkdownBoldToHtml(sanitizeChatHtml(raw));
  }
  return formatPlainChatToHtml(raw);
}
