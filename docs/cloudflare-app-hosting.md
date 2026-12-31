# The editor on Cloudflare (app.petsciigraphicslab.com)

Status: **live since 30 December 2026.**

A Cloudflare Worker with static files (`workers/app/`) serves the editor at https://app.petsciigraphicslab.com. The product website at https://petsciigraphicslab.com/ is a different repository and is not touched.

## Set it up

Done on 30 December 2026. Kept for a new account, token or repository.

1. In Cloudflare, open **My Profile → API Tokens → Create Token** and use the template **Edit Cloudflare Workers**. Limit it to the account and to the zone `petsciigraphicslab.com`. The token needs three permissions: **Workers Scripts: Edit** and **Account Settings: Read** on the account, and **Workers Routes: Edit** on the zone. Without the account ones, the deploy fails with "Authentication error [code: 10000]".
2. In this repository, open **Settings → Secrets and variables → Actions → Secrets**. Add `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID`.
3. On the **Variables** tab, add `CLOUDFLARE_APP_DEPLOY` with the value `on`.
4. Run the **Publish site** workflow, or merge anything to `main`.

**Done when** https://app.petsciigraphicslab.com/ opens the editor, and Help or the Project panel shows the new commit.

The first deploy creates the Worker, its DNS record and its certificate (`custom_domain: true`).

## The old address

Browsers keep the autosaved drawing per address, so **drawings do not carry over by themselves**.

| At https://meadestreet.github.io/petscii-graphics-lab/ | What happens |
| --- | --- |
| Nothing saved in this browser | Goes to the new address, keeping the query and hash |
| A drawing is saved in this browser | Shows how to take it along, with links to both addresses |
| `lab.html` | The editor itself, still able to read what was saved there |

The page is `pages/moved.html`, checked by `tests/moved-page.unit.mjs`. It remembers in `petscii-moved-seen` that the new address was opened from it.

**The repository moved on 30 December 2026**, from `funkatron/petscii-graphics-lab` to `meadestreet/petscii-graphics-lab`. GitHub Pages addresses are not forwarded, so the page above moved with it:

- https://funkatron.github.io/petscii-graphics-lab/ no longer works. Drawings saved in a browser at that address can no longer be reached. No `funkatron.github.io` repository was made to keep it alive (Edward, 30 December 2026).
- Links to the repository itself at `github.com/funkatron/petscii-graphics-lab` are forwarded by GitHub.

**Before moving this repository again:** the same applies to `meadestreet.github.io/petscii-graphics-lab/`.

## How a deploy runs

`.github/workflows/pages.yml` has two jobs. `cloudflare` stages the editor with `scripts/stage-app.mjs` and runs `wrangler deploy`. `deploy` publishes to GitHub Pages: the editor while the switch is off, the page for the old address once Cloudflare has deployed. If the Cloudflare deploy fails, GitHub Pages keeps what it had.

## Turning it off

Delete the variable `CLOUDFLARE_APP_DEPLOY` and run **Publish site**: the editor is back at the old address. Then delete the Worker `petsciigraphicslab-app` in Cloudflare; its DNS record goes with it. Drawings saved at the new address stay behind there.
