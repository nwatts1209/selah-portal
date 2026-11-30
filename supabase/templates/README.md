# Selah Auth Email Templates

Branded versions of every Supabase sign-in email. Paste each into **Supabase Dashboard → Authentication → Emails → Templates** (Subject + "Message body" in Source view).

| Template file | Subject line |
|---|---|
| confirm-signup | Confirm your Selah Portal account |
| invite | You’re invited to the Selah Portal |
| magic-link | Your Selah Portal sign-in link |
| reset-password | Reset your Selah Portal password |
| change-email | Confirm your new email address |
| reauthentication | Your Selah Portal verification code |

Supabase template names: confirm-signup = "Confirm sign up", invite = "Invite user", magic-link = "Magic link", change-email = "Change email address", reset-password = "Reset password", reauthentication = "Reauthentication".

Variables used: `{{ .ConfirmationURL }}`, `{{ .Token }}`, `{{ .Email }}`, `{{ .NewEmail }}`. Colors match `src/theme` (Selah navy #060A13, yellow #FFC400); emails can't read app tokens, so they're written inline here.
