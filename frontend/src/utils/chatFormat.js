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
  });
}
