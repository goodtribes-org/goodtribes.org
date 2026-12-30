import DOMPurify from "isomorphic-dompurify";

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html);
}

/**
 * A message's body (chat, forum): cleaned when it is HTML, left alone when it is
 * plain text, which is shown as text. Used both when it is saved and when it is
 * shown, since older rows and other writers didn't always pass through here.
 */
export function sanitizeMessage(body: string): string {
  return body.trimStart().startsWith("<") ? sanitizeHtml(body) : body;
}
