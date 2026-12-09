# Waitlist email (Resend)

`api/waitlist.js` is a Vercel serverless function. The form on the cover page POSTs `email` (+ hidden `website` honeypot) to it.
It emails the signup to `NOTIFY_TO` (default hello@wearluum.com), adds the address to Resend Contacts, and sends the subscriber a short confirmation.

Env vars (Vercel project settings):
- `RESEND_API_KEY` (required, Sending access key)
- `RESEND_FROM` (default `LUUM <waitlist@luumstudio.co.uk>`; the sending domain verified in Resend is luumstudio.co.uk, DNS at AEserver, region eu-west-1. Until it verifies, Resend only delivers to the account owner's address, so set it to `LUUM <onboarding@resend.dev>` and `SEND_CONFIRMATION=false`)
- `NOTIFY_TO` (default `hello@wearluum.com`)
- `SEND_CONFIRMATION` (`false` to skip the subscriber email; keep it `false` until luumstudio.co.uk is verified in Resend)
- `ALLOWED_ORIGINS` (optional, comma-separated extra CORS origins)

The cover page itself is still served by GitHub Pages; the form calls the Vercel URL set in `index.html` (`action`) and `site.js`.
