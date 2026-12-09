import { escapeHtml, type BatchMail } from "./resend";
import { excerpt, type JournalEntry } from "./journal";
import { newsletterLinkQuery } from "./newsletter-token";

/**
 * One newsletter mail for one subscriber: the Journal entry's title and
 * opening, a link to read it, and that subscriber's own unsubscribe link
 * (also as List-Unsubscribe, so mail apps show their own button).
 * Subscribers have no saved language, so the mail is Polish with the
 * English title underneath when the entry has one.
 */
export function buildNewsletterMail(
  entry: Pick<JournalEntry, "slug" | "title" | "title_en" | "content">,
  email: string,
  origin: string
): BatchMail {
  const read = `${origin}/pl/journal/${encodeURIComponent(entry.slug)}`;
  const unsubscribe = `${origin}/api/newsletter/unsubscribe?${newsletterLinkQuery(email, "unsubscribe")}`;
  const lead = excerpt(entry.content, 300);
  const subject = `${entry.title} - Two Steps Studio`;
  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td style="padding:32px 20px;max-width:560px;margin:0 auto;">
        <p style="font-size:14px;color:#666;margin:0 0 24px;">Two Steps Studio - Journal</p>
        <h1 style="font-size:22px;line-height:1.3;margin:0 0 8px;">${escapeHtml(entry.title)}</h1>
        ${entry.title_en ? `<p style="font-size:14px;color:#666;margin:0 0 16px;">${escapeHtml(entry.title_en)}</p>` : ""}
        ${lead ? `<p style="font-size:15px;line-height:1.6;margin:0 0 16px;">${escapeHtml(lead)}</p>` : ""}
        <p style="margin:0 0 24px;"><a href="${escapeHtml(read)}" style="color:#1bbdbd;">Czytaj dalej / Read more</a></p>
        <p style="font-size:12px;color:#999;line-height:1.6;margin:32px 0 0;">Dostajesz ten mail, bo zapisałeś się do newslettera Two Steps Studio. / You signed up for the Two Steps Studio newsletter.<br><a href="${escapeHtml(unsubscribe)}" style="color:#999;">Wypisz się / Unsubscribe</a></p>
      </td>
    </tr>
  </table>
</body>
</html>`;
  const text = `${entry.title}\n${entry.title_en ? `${entry.title_en}\n` : ""}\n${lead}\n\n${read}\n\n--\nWypisz się / Unsubscribe: ${unsubscribe}`;
  return {
    to: email,
    subject,
    html,
    text,
    headers: { "List-Unsubscribe": `<${unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
