# Content studio

Staff edit the home-page numbers, the helpline, and campaign or event cards at `/studio`. Publish saves those changes into the website repository. That save updates the live site in a few minutes. There is no separate deploy step.

## What editors do

1. Open `/studio` and enter the shared password.
2. Change the numbers, helpline, or event cards. Leave a picture as it is unless you are replacing it. New pictures must be JPEG, PNG, or WebP and 4 MB or smaller.
3. Set each item to Preparing, Coming soon, or Live. Preparing stays off the public site.
4. Press **Save draft** to keep working later. The public site does not change.
5. Press **Publish** when Coming soon and Live items should go on the site. You can open the draft again and edit it.
6. Wait a few minutes, then check the public site.

**Rebuild site** only appears when a rebuild link is configured. Use it when the live site should be rebuilt without a content change. If the button is missing, Publish already updates the live site.

## Settings on Vercel

| Name | Purpose |
| --- | --- |
| `STUDIO_PASSWORD` | Shared password for `/studio`. If this is missing, the studio says it is not configured. |
| `STUDIO_SECRET` | Optional extra key used to sign the sign-in cookie. If it is missing, the password is used to sign the cookie. |
| `GITHUB_TOKEN` | Token that can write to `main`. If this is missing, the form still opens but Publish explains that publishing is not set up. |
| `GITHUB_REPO` | Optional. Defaults to `hailemichael121/aura-website--2-`. |
| `VERCEL_DEPLOY_HOOK` | Optional `https://api.vercel.com/...` link. Shows the Rebuild site button. |

The token needs permission to update files on `main`. Do not put these values in the repository.
