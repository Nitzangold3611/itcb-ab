// Sending email through Brevo (BREVO_API_KEY) or Resend (RESEND_API_KEY). Without a key nothing is sent and the caller is told.
export interface Mail { to: string[]; subject: string; html: string; replyTo?: string; files?: { name: string; bytes: Uint8Array }[] }
const env = (k: string) => Netlify.env.get(k) || "";
export const mailReady = () => !!(env("BREVO_API_KEY") || env("RESEND_API_KEY"));
const from = () => { const m = (env("MAIL_FROM") || "ITCB AB <noreply@itcb.org.il>").match(/^(.*?)\s*<(.+)>$/); return m ? { name: m[1], email: m[2] } : { name: "ITCB AB", email: env("MAIL_FROM") }; };

/** Returns null when sent, or a message that explains why not. */
export async function send(m: Mail): Promise<string | null> {
  if (!m.to.length) return "אין נמענים";
  const f = from(), att = (m.files ?? []).map((x) => ({ name: x.name, content: Buffer.from(x.bytes).toString("base64") }));
  try {
    let r: Response;
    if (env("BREVO_API_KEY")) r = await fetch((env("BREVO_API") || "https://api.brevo.com") + "/v3/smtp/email", { method: "POST", headers: { "api-key": env("BREVO_API_KEY"), "content-type": "application/json" },
      body: JSON.stringify({ sender: f, to: m.to.map((email) => ({ email })), subject: m.subject, htmlContent: m.html, ...(m.replyTo || env("REPLY_TO") ? { replyTo: { email: m.replyTo || env("REPLY_TO") } } : {}), ...(att.length ? { attachment: att } : {}) }) });
    else if (env("RESEND_API_KEY")) r = await fetch((env("RESEND_API") || "https://api.resend.com") + "/emails", { method: "POST", headers: { authorization: "Bearer " + env("RESEND_API_KEY"), "content-type": "application/json" },
      body: JSON.stringify({ from: `${f.name} <${f.email}>`, to: m.to, subject: m.subject, html: m.html, ...(m.replyTo || env("REPLY_TO") ? { reply_to: m.replyTo || env("REPLY_TO") } : {}), ...(att.length ? { attachments: att.map((a) => ({ filename: a.name, content: a.content })) } : {}) }) });
    else return "שליחת מיילים עוד לא מחוברת (חסר BREVO_API_KEY או RESEND_API_KEY ב-Netlify)";
    if (!r.ok) { console.error("mail", r.status, await r.text()); return "שירות המייל דחה את ההודעה. אפשר לנסות שוב"; }
    return null;
  } catch (e) { console.error("mail", e); return "לא הצלחנו להגיע לשירות המייל. אפשר לנסות שוב"; }
}
