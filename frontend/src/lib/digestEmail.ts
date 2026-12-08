import { escapeHtml } from "@/lib/renderBody";

export type DigestNotification = { title: string; body: string | null; url: string | null };

// Veckobrevet (cron/digest): the week's unread notifications as one mail.
// Pure, so the text and the escaping are tested on their own. Swedish, the
// site's default language — users have no stored language yet.
export function buildDigestEmail(p: { name: string | null; notifications: DigestNotification[]; base: string }): { subject: string; html: string } {
  const n = p.notifications.length;
  const link = (url: string) => (url.startsWith("/") ? `${p.base}${url}` : null);
  const rows = p.notifications
    .map((x) => {
      const href = x.url ? link(x.url) : null;
      const title = escapeHtml(x.title);
      return `<tr><td style="padding:8px 0;border-bottom:1px solid #eee;">
            ${href ? `<a href="${escapeHtml(href)}" style="color:#E85D4A;text-decoration:none;">${title}</a>` : title}
            ${x.body ? `<br><span style="color:#888;font-size:12px;">${escapeHtml(x.body)}</span>` : ""}
          </td></tr>`;
    })
    .join("");
  return {
    subject: `Veckan på GoodTribes: ${n} ${n === 1 ? "ny händelse" : "nya händelser"}`,
    html: `
        <p>${p.name ? `Hej ${escapeHtml(p.name)}!` : "Hej!"}</p>
        <p>Det här har hänt på GoodTribes den senaste veckan:</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;">${rows}</table>
        <p><a href="${p.base}/notifications" style="background:#E85D4A;color:white;padding:10px 20px;border-radius:4px;text-decoration:none;display:inline-block;">Se alla notiser</a></p>
        <p style="color:#aaa;font-size:11px;margin-top:32px;">
          Du får det här brevet en gång i veckan när något nytt har hänt.
          <a href="${p.base}/settings" style="color:#aaa;">Stäng av veckobrevet</a>
        </p>
      `,
  };
}
