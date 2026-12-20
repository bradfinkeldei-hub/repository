# Sparkz of Courage website: handoff notes

Paste this into the Sparkz of Courage project so Claude knows where things stand.

## The site
- Domain: www.sparkzofcourage.com (Cloudflare account; zone sparkzofcourage.com)
- Main site: Cloudflare Pages project `sparkz-courage-web` (direct upload). Its source isn't in GitHub, so don't redeploy it. A full backup was made on Dec 19, 2026. To roll back: Cloudflare dashboard → sparkz-courage-web → Deployments → 1f89bda3 → Rollback.
- Look: Anton headings, DM Sans body, Pen script accents. Red #ff4239, black #000/#101010, cream #faf8f2, yellow #ffce52.

## Worker `sparkz-booking` (does all the new features)
- Routes (added by hand in the dashboard): `www.sparkzofcourage.com/book*` and `www.sparkzofcourage.com/speaking*`
- Files: worker.js, book-page.js, book-assets.js. The code can be downloaded from Cloudflare → Workers → sparkz-booking.
- Settings: LIVE=1, plus the secrets GOOGLE_SERVICE_ACCOUNT and CALENDAR_ID.

What it does:
1. **Booking pages:** /book/ for coaching and /book/event/ for speaking.
   - Times come from Google Calendar: Central time, weekdays 9–6, Saturday 9–noon, booked at least 2 hours ahead.
   - People see 3 suggested times plus "More times".
   - The confirmation screen has add-to-calendar buttons, with Google first.
   - Fallback link: the old Google appointment page.
   - To turn it off: set LIVE to 0.
2. **Speaking page fix:** fixes the iPhone layout on /speaking.
3. **Book page:** /books/the-mindset-shift/
   - Uses Brad's wording and a thin paperback cover.
   - Amazon link: amazon.com/dp/B095JHS5HH (still needs a check).

## Open issue (most important)
- Bookings go to the service account's own calendar, not Brad's. `CALENDAR_ID` is set to the service account email.
- Fix: set `CALENDAR_ID` to Brad's Gmail address, and make sure the calendar is shared with the service account as "Make changes to events".
- Then do one test booking, confirm it shows on Brad's calendar, and delete it.

## Ideas not done yet
- Email Brad when someone books (not built yet).
- Add "The book" to the homepage menu. This needs another route or a Pages edit.
- "Read an excerpt" button, once there's an excerpt.
