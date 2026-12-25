import PostalMime, { addressParser } from "postal-mime";

const INFO = "info@carls3d.se";
const SENDER = "Carl's 3D-verkstad <info@carls3d.se>";
const PRIVATE = /^info\+reply-([a-f0-9]{32})@carls3d\.se$/i;
const TTL = 180 * 86400;
const clean = value => String(value ?? "").replace(/[\x00-\x1f\x7f]/g, " ").trim();
const fields = (mail, key) => mail.headers.filter(h => h.key === key);
const valid = value => typeof value === "string" && value.length <= 254 &&
  /^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value);
const isRelay = address => /^info(?:\+.*)?@carls3d\.se$/i.test(address);

// Cloudflare prepends its own RFC 8601 field. Never search subsequent headers
// or a comma-joined Headers value for a pass supplied by the sender.
function authenticated(mail, envelope, owner) {
  const from = fields(mail, "from");
  if (envelope.toLowerCase() !== owner || from.length !== 1 ||
      addressParser(from[0].value).length !== 1 || mail.from?.address?.toLowerCase() !== owner) return false;
  const auth = fields(mail, "authentication-results")[0]?.value || "";
  const [authority, ...methods] = auth.split(";").map(v => v.trim());
  if (authority.toLowerCase() !== "mx.cloudflare.net") return false;
  const dmarc = methods.filter(m => /^dmarc\s*=/i.test(m));
  return dmarc.length === 1 && /^dmarc\s*=\s*pass(?:\s|$)/i.test(dmarc[0]) &&
    methods.some(m => /^(dkim|spf)\s*=\s*pass(?:\s|$)/i.test(m));
}

function attachments(mail, sanitize = clean) {
  return mail.attachments.map((part, i) => ({
    filename: sanitize(clean(part.filename) || "attachment-" + (i + 1)),
    content: part.content,
    content_type: clean(part.mimeType),
  }));
}

async function send(env, payload, key) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || !(await response.json()).id) throw new Error("Delivery failed " + response.status);
}

async function receive(mail, env) {
  const sender = mail.from?.address;
  const target = mail.replyTo?.[0]?.address ?? sender;
  if (!valid(target) || isRelay(target) || isRelay(sender)) throw new Error("No external return address");
  const token = crypto.randomUUID().replaceAll("-", "");
  const reference = /^<[^<>\s]{1,250}>$/.test(mail.messageId) ? mail.messageId : undefined;
  await env.REPLIES.put(token, JSON.stringify({ target, reference }), { expirationTtl: TTL });

  // Rebuild the message instead of signing a stranger's HTML and headers.
  const source = clean(mail.from?.name) + " <" + clean(sender) + ">";
  const destination = target !== sender ? "\nReply-To: " + target : "";
  await send(env, {
    from: "Carls3D kontakt <info@carls3d.se>",
    to: [env.OWNER],
    reply_to: "info+reply-" + token + "@carls3d.se",
    subject: clean(mail.subject) || "(utan ämne)",
    text: "Från: " + source.trim() + destination + "\n\n" + (mail.text || ""),
    attachments: attachments(mail),
    headers: { "X-Auto-Response-Suppress": "All" },
  }, "contact-" + token);
}

async function reply(mail, message, env, token) {
  if (!authenticated(mail, message.from, env.OWNER) ||
      fields(mail, "auto-submitted").some(h => h.value.toLowerCase() !== "no") ||
      fields(mail, "x-autoreply").length || fields(mail, "x-autorespond").length) {
    return message.setReject("Only manual replies from the authenticated mailbox are allowed.");
  }
  const route = await env.REPLIES.get(token, "json");
  if (!route || !valid(route.target) || isRelay(route.target)) {
    return message.setReject("Unknown or expired reply address. The message was not sent.");
  }
  // Outlook quotes the private recipient in the original message footer.
  // Only rebuild from the text version. Never pass through Outlook headers.
  const scrub = value => value.replaceAll(/info\+reply-[a-f0-9]{32}@carls3d\.se/gi, INFO)
    .replaceAll(new RegExp(env.OWNER.replaceAll(".", "\\."), "gi"), INFO);
  const headers = route.reference ? { "In-Reply-To": route.reference, References: route.reference } : {};
  const identity = token + "\n" + (mail.messageId || crypto.randomUUID());
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity)));
  const key = Array.from(digest, n => n.toString(16).padStart(2, "0")).join("");
  await send(env, {
    from: SENDER, reply_to: INFO, to: [route.target],
    subject: scrub(clean(mail.subject)) || "Re: (utan ämne)",
    text: scrub(mail.text || " "), headers,
    attachments: attachments(mail, scrub),
  }, "reply-" + key);
}

export default {
  async email(message, env) {
    const address = message.to.toLowerCase();
    const token = address.match(PRIVATE)?.[1];
    if (!isRelay(address) || (!token && address.startsWith("info+reply-"))) {
      return message.setReject("Invalid reply address.");
    }
    try {
      if (message.rawSize > 15 * 1024 * 1024) throw new Error("Message too large for relay");
      const mail = await PostalMime.parse(await new Response(message.raw).arrayBuffer(), { attachmentEncoding: "base64", rfc822Attachments: true });
      if (token) return await reply(mail, message, env, token);
      await receive(mail, env);
    } catch {
      // Preserve inbound mail even if parsing, storage or Resend is unavailable.
      // Never forward a failed private reply back to the owner or a third party.
      if (token) return message.setReject("Reply not delivered. Check attachments and retry.");
      await message.forward(env.OWNER);
    }
  },
};
