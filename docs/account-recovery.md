# Account recovery

## Staff (Owner, Centre Heads, Tele-counsellors)

1. Staff Login → **Forgot password?** → `/forgot-password`. The person enters their work email.
2. The page always answers: “If this email belongs to an active staff account, we’ve sent a link…”. It is the same for known, unknown and inactive addresses, and the email is sent after the response, so timing does not reveal the answer either.
3. `public.allow_recovery_request` (service role only) decides whether to send. It requires an active staff profile that can sign in today (the Owner, or staff whose branch is active), and allows at most 3 requests per address and 10 per network in 15 minutes. Only SHA-256 hashes of the address and network are stored, and they are deleted after a day.
4. Supabase Auth sends the branded **Reset password** email. The link is `{{ .SiteURL }}/reset-password#token_hash=…&type=recovery`. The token sits after `#`, so browsers never send it to the server: it cannot appear in Vercel or Next.js request logs, and email link scanners cannot use it up.
5. `/reset-password` reads the token, removes it from the address bar, and asks for the new password twice (at least 8 characters). The server verifies the one-time token, checks the staff profile is still active, and changes only the password. Supabase Auth ends the other devices' sessions as part of the password change, so they cannot renew their sign-in. The app then asks Supabase to sign out every device and checks the result:
   - Confirmed: “You’re signed out on all devices.”
   - Not confirmed: it signs out this browser and says so, without claiming the other devices were signed out.
   - Neither confirmed: it says this browser may still be signed in and to close the window.
   The page then shows “Your password has been updated.” and, in every case, “An already-open session may remain active until it expires.” It makes no promise about how long that is: that depends on the session token lifetime (JWT expiry), which is a separate setting from the email link's expiry.
6. Expired (over 1 hour), reused or incomplete links show “This link can’t be used” with **Request a new link**.

Recovery never creates a staff profile, reactivates an account, or changes a role or branch. After resetting, the person signs in normally and is routed by role.

## Students

Students have no password. They sign in with the registration number on their login slip and their date of birth.

- The Student Login tab has **Forgot registration number or need login help?** It explains this and tells the student to ask the Centre Head at the branch where they registered to resend the login slip. It has no form and shows no student data.
- On the student record, Centre Heads (and the Owner) see **Resend login slip ↓** for registered students. It jumps to the existing sharing buttons (WhatsApp to the registered number, Copy, Email, Download) with a reminder to verify the caller first. A wrong date of birth is fixed with **Correct date of birth** before resending.
- Branch scoping is unchanged: a Centre Head cannot see, search, resend or correct a student from another branch.

## Production settings that need your approval

None of these have been changed. Each needs checking in the Supabase dashboard for project `qgthfsoiigfcbiwqdtdl` before Release 1 goes live.

| Setting | Where | Value needed |
|---|---|---|
| Site URL | Authentication → URL Configuration | `https://student-counsellor-portal.vercel.app`. Every reset link is built from it. |
| Redirect URLs | Authentication → URL Configuration | Keep only the live domain (and any custom domain). Not needed by this flow, but it limits other redirects. |
| Reset password template | Authentication → Emails → Reset password | Subject “Reset your staff password – The Career Solutions”. Body from `supabase/templates/recovery.html`. The link must stay `{{ .SiteURL }}/reset-password#token_hash={{ .TokenHash }}&type=recovery`. |
| Custom SMTP | Authentication → Emails → SMTP settings | Required. Supabase’s built-in sender only delivers to the project’s team members and only a few emails an hour, so staff would not receive links without it. Set a sender such as `no-reply@<your domain>` with SPF and DKIM. |
| Email rate limit | Authentication → Rate Limits | At least 30 emails an hour once custom SMTP is on. The app also limits each address to 3 requests in 15 minutes. |
| Minimum password length | Authentication → Providers → Email | 8, matching the app. |
| Email link expiry (Email OTP expiry) | Authentication → Sign In / Providers → Email | 3600 seconds. The request page, the reset email and the invalid-link page all say the link expires in 1 hour, so change those texts if this setting changes. |
| JWT expiry (session token lifetime) | Project Settings → JWT Keys (access token expiry) | Separate from the email link expiry. The reset page doesn’t promise a duration; this setting decides how long an already-open session can stay active after a reset. 3600 seconds is Supabase’s default. |
| `TRUSTED_IP_HEADER` | Vercel environment variables | The header Vercel overwrites with the client IP (for example `x-real-ip`), so the per-network limit applies per network. Without it, all requests share one network bucket (3 per address still applies). |
| Migration | `supabase db push` | `20261202090000_staff_password_recovery.sql` |

Local test inbox: Mailpit at http://127.0.0.1:59324. Local links use `site_url = http://127.0.0.1:3000`.
