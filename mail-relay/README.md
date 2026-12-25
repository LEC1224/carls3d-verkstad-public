# Carls3D contact mail

The Cloudflare Email Routing rule for `info@carls3d.se` invokes this Worker.
Enable subaddressing so replies to `info+reply-…@carls3d.se` reach that same rule.
Leave the catch-all and other addresses alone. This Worker has no HTTP endpoint.

Use **Reply** on a message from **Carls3D kontakt**. Outlook should address it to
the private plus address. The Worker authenticates the owner using the envelope,
the single From address and Cloudflare's first Authentication-Results field.
It sends only to the original Reply-To (or From) through Resend. The customer
sees `info@carls3d.se`. Each KV entry stores a destination and optional original
Message-ID for 180 days. New mail creates a new entry.

Mail is rebuilt as plain text with attachments. Private addresses in quoted
text are replaced, but attachment contents are unchanged. Messages over 15 MiB
including MIME encoding, malformed messages and inbound delivery failures fall
back to ordinary Cloudflare forwarding. **Check the reply address** before
sending. Direct replies to a customer from Outlook reveal the Outlook address.
Private order notifications sent by the website also use direct replies.
Failed or expired private replies are rejected. They never use the fallback.

## Deploy

Use the pinned CLI in this folder with Node.js 24. Run `npm ci`, `npm test`,
then `npx cf deploy --dry-run`. Verify the REPLIES KV binding and deploy with
`npx cf deploy --prebuilt`. For a new Worker, provide a private JSON file via
`--secrets-file` with OWNER (lowercase verified Outlook destination) and
RESEND_API_KEY (authorized to send for carls3d.se). Keep credentials outside Git.
Check that the secret bindings remain present and that the routing rule points
to `carls3d-mail-relay`.

For a round trip, send a unique test from the owner to the public address.
Reply to the received Carls3D kontakt copy. Verify a new message arrives from
the public address with the reply text and no private alias in its body.
To roll back, restore the original forward action to the verified owner
mailbox. Replies via private addresses require the Worker to remain active.
