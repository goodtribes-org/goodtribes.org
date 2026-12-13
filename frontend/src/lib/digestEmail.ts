import { escapeHtml } from "@/lib/renderBody";
import { SDG_LABELS_SV } from "@/lib/sdg";
import type { MatchReason } from "@/lib/taskMatchRules";

export type DigestNotification = { title: string; body: string | null; url: string | null };
// An open task that fits the person (#709), with why.
export type DigestTask = { title: string; projectTitle: string; url: string; reason: MatchReason };

/** Why a task fits, in the mail's Swedish. */
export function reasonText(reason: MatchReason): string {
  if (reason.kind === "skill") return `Du har markerat ${reason.skill}.`;
  const label = SDG_LABELS_SV[reason.goal];
  return label ? `Du har markerat mål ${reason.goal}, ${label}.` : `Du har markerat mål ${reason.goal}.`;
}

// Veckobrevet (cron/digest): the week's unread notifications as one mail,
// and, for those who said yes (#709), open tasks that fit what they marked.
// Pure, so the text and the escaping are tested on their own. Swedish, the
// site's default language — users have no stored language yet.
export function buildDigestEmail(p: { name: string | null; notifications: DigestNotification[]; tasks?: DigestTask[]; base: string }): { subject: string; html: string } {
  const n = p.notifications.length;
  const tasks = p.tasks ?? [];
  const link = (url: string) => (url.startsWith("/") ? `${p.base}${url}` : null);
  const row = (href: string | null, title: string, sub: string | null) => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee;">
            ${href ? `<a href="${escapeHtml(href)}" style="color:#E85D4A;text-decoration:none;">${escapeHtml(title)}</a>` : escapeHtml(title)}
            ${sub ? `<br><span style="color:#888;font-size:12px;">${escapeHtml(sub)}</span>` : ""}
          </td></tr>`;
  const rows = p.notifications.map((x) => row(x.url ? link(x.url) : null, x.title, x.body)).join("");
  const taskRows = tasks.map((x) => row(link(x.url), x.title, `${x.projectTitle} · ${reasonText(x.reason)}`)).join("");
  const subject =
    n > 0
      ? `Veckan på GoodTribes: ${n} ${n === 1 ? "ny händelse" : "nya händelser"}`
      : `${tasks.length === 1 ? "En uppgift" : `${tasks.length} uppgifter`} som passar dig på GoodTribes`;
  const notificationPart =
    n > 0
      ? `<p>Det här har hänt på GoodTribes den senaste veckan:</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;">${rows}</table>
        <p><a href="${p.base}/notifications" style="background:#E85D4A;color:white;padding:10px 20px;border-radius:4px;text-decoration:none;display:inline-block;">Se alla notiser</a></p>`
      : "";
  const taskPart =
    tasks.length > 0
      ? `<p>Uppgifter som passar dig, utifrån det du har markerat i din profil:</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;">${taskRows}</table>
        <p><a href="${p.base}/micro-tasks" style="color:#E85D4A;">Se alla öppna uppgifter</a></p>`
      : "";
  return {
    subject,
    html: `
        <p>${p.name ? `Hej ${escapeHtml(p.name)}!` : "Hej!"}</p>
        ${notificationPart}
        ${taskPart}
        <p style="color:#aaa;font-size:11px;margin-top:32px;">
          Du får det här brevet en gång i veckan${n > 0 ? " när något nytt har hänt" : ""}.
          <a href="${p.base}/settings" style="color:#aaa;">Ändra vad du får i inställningarna</a>
        </p>
      `,
  };
}
