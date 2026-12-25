import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "./relay.mjs";

const owner = "owner@outlook.com";
const info = "info@carls3d.se";
const customer = "client@example.org";
const pass = "mx.cloudflare.net; dkim=pass header.d=outlook.com;\r\n dmarc=pass header.from=outlook.com";

function setup(t) {
  const routes = new Map(), sent = [], forwarded = [], rejected = [];
  const env = {
    OWNER: owner,
    REPLIES: {
      put(key, value, options) {
        assert.equal(options.expirationTtl, 180 * 86400);
        routes.set(key, JSON.parse(value));
      },
      get(key) { return routes.get(key); },
    },
  };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://api.resend.com/emails");
    sent.push({ ...JSON.parse(init.body), key: init.headers["Idempotency-Key"] });
    return Response.json({ id: "sent" });
  });
  async function deliver(to, from, { auth = pass, extra = "", body = "Hej", envelope = from } = {}) {
    const raw = "Authentication-Results: " + auth + "\r\nFrom: " + from +
      "\r\nTo: " + to + "\r\nSubject: Test\r\nMessage-ID: <123@example.org>\r\n" + extra + "\r\n" + body;
    await worker.email({
      from: envelope, to, rawSize: raw.length, raw: new Response(raw).body,
      setReject(reason) { rejected.push(reason); },
      forward(target) { forwarded.push(target); },
    }, env);
  }
  return { deliver, routes, sent, forwarded, rejected };
}

test("private reply routes only to the original Reply-To and scrubs quoted private addresses", async t => {
  const { deliver, sent, routes, rejected } = setup(t);
  await deliver(info, customer, { extra: "Reply-To: team@example.org\r\n" });
  assert.equal(routes.size, 1);
  assert.deepEqual(sent[0].to, [owner]);
  const alias = sent[0].reply_to;
  assert.match(alias, /^info\+reply-[a-f0-9]{32}@carls3d\.se$/);
  const options = { body: "Hej!\r\nTo: " + owner + " and " + alias, extra: "Cc: leak@example.net\r\n" };
  await deliver(alias, owner, options);
  await deliver(alias, owner, options);
  assert.equal(rejected.length, 0);
  assert.equal(sent[1].key, sent[2].key);
  assert.deepEqual(sent[1].to, ["team@example.org"]);
  assert.equal(sent[1].reply_to, info);
  assert.equal(sent[1].headers["In-Reply-To"], "<123@example.org>");
  assert.match(sent[1].from, /<info@carls3d.se>$/);
  assert.doesNotMatch(JSON.stringify(sent[1]), /owner@|info\+reply-|leak@/);
});

test("rejects forged, automated and expired replies without forwarding", async t => {
  const { deliver, sent, rejected, routes, forwarded } = setup(t);
  await deliver(info, customer);
  const alias = sent[0].reply_to;
  await deliver(alias, customer);
  await deliver(alias, owner, { envelope: customer });
  await deliver(alias, owner, { auth: "mx.cloudflare.net; dmarc=fail", extra: "Authentication-Results: " + pass + "\r\n" });
  await deliver(alias, owner, { auth: "evil.example; spf=pass; dmarc=pass" });
  await deliver(alias, owner, { extra: "From: forged@example.org\r\n" });
  await deliver(alias, owner, { extra: "Auto-Submitted: auto-replied\r\n" });
  routes.clear();
  await deliver(alias, owner);
  assert.equal(sent.length, 1);
  assert.equal(rejected.length, 7);
  assert.equal(forwarded.length, 0);
});

test("keeps attachments, isolates conversations, and falls back only on inbound failure", async t => {
  const { deliver, sent, forwarded, rejected } = setup(t);
  const file = {
    extra: 'Content-Type: multipart/mixed; boundary="BOUND"\r\n',
    body: '--BOUND\r\nContent-Type: text/plain\r\n\r\nHello\r\n--BOUND\r\nContent-Type: application/pdf\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename="test.pdf"\r\n\r\nYWJj\r\n--BOUND--',
  };
  await deliver(info, customer, file);
  await deliver(info, "second@example.net");
  assert.notEqual(sent[0].reply_to, sent[1].reply_to);
  await deliver(sent[0].reply_to, owner, file);
  assert.deepEqual(sent[2].to, [customer]);
  assert.equal(sent[2].attachments[0].content, "YWJj");
  assert.deepEqual(sent[2].attachments, sent[0].attachments);
  fetch.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  await deliver(info, customer);
  await deliver(sent[0].reply_to, owner);
  assert.deepEqual(forwarded, [owner]);
  assert.equal(rejected.length, 1);
});
