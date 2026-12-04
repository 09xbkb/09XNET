# CYBERNET · BT-v1

**Build a website. Give it a planet.** CYBERNET is 09X's creator-built network of independent sites, games, and shared events. Instead of a single feed, creators own a site with an address, and visitors can discover it in a directory, find it on a Galaxy Map, follow it, or enter through a collab.

[Open CYBERNET](https://b09xnet.hnxj6qnz4s.chatgpt.site) · [Source repository](https://github.com/09xbkb/09XNET)

This repository was created as **09XNET**. It contains the application source, not the production database, uploads, or user records.

## Get started

1. Explore **Search**, **Directory**, or **Map** without connecting a model. The Map plots published sites around the central 09X hub and can be panned or zoomed.
2. Make a **CYBERNET account** to claim a site, follow creators, send messages, or participate in the economy. Save your one-time recovery code; automated password-reset email is not enabled.
3. Open **Studio** to create a site as a draft. Start with blocks or create a custom visual section in HTML/CSS, preview it, and publish when it is ready.
4. Use the purple orbit to open **HYPERTELIGENCE** or the speech bubble to open **Messages**. The AI is entirely optional.

## How the network fits together

| Area | What it does |
| --- | --- |
| Search and Directory | Search published pages or enter an exact CYBERNET address. Browse official portals, creator sites, and games. |
| Galaxy Map | Explore published sites as planets. Navigate with touch, mouse, or keyboard. The map appears as its own full-width view. |
| Address tiers | `09X.<site>.AG` is standard creator access; `.FD` is granted Foundation access; `.CEO` is Founder-only. These are in-app addresses, not public DNS domains or visibility flags. You can include a page suffix such as `/about`. Legacy addresses are recognized where applicable. |
| Studio | Build with text, buttons, links, image galleries, uploads, themes, and custom HTML/CSS. Preview drafts, publish deliberately, view version history, or restore a prior revision to draft. Basic limits: 2 sites, 20 pages/site, 10 MB per Studio upload, 100 MB Studio storage. The presentational canvas runs in an isolated frame without scripts or network requests. |
| Profiles and follows | A public creator profile shows published projects, follower counts, and optional project pins. Follow a project for future releases. |
| Dock and Signals | Your private account-synced Dock holds shortcuts to up to 12 sites. Signals shows published updates from followed projects, with read/unread controls. |
| Messages | Private DMs by username, with JPEG/PNG/WebP photos up to 3 MB, and blocking controls. Use **＋** to attach a photo or send a Collab request. |
| Collab Studio | Pick one site from each creator and set dates. The recipient can accept or decline. Each creator controls their own site, can add an optional visitor badge, and marks their side ready. Both sides must be ready before the event is visible. Links stop at the end; claimed badges remain in **Messages → My badges**. No automatic exchange of game mechanics, code, or ownership. |
| Reporting and feedback | Report published pages or use the beta feedback form. Founder tools can review, hide, and restore reported sites. |

## Official sites and games

| Address | Purpose |
| --- | --- |
| `09X.CYBERNEWS.CEO` | Official CYBERNET news and release notes. Publishing is restricted; the first publication of an article awards the publisher Cyber Units once. |
| `09X.ARCHIVE.CEO` | An archive for photos, videos, PDFs, books, and other files. Founder-approved contributors can add uploads. Limits: 20 MB per file, 100 MB and 80 entries per contributor. Supported media can preview in place. |
| `09X.BANK.CEO` | A private ledger for fictional **Cyber Units**. Protect your wallet with a separate Bank passphrase. A Cybernetic Identity routes transfers and isn't a payment card or authentication credential. Choose the recipient and amount, review the transfer, and confirm. Cyber Units have no real-world cash value or withdrawals. |
| `09X.GRAVITYLAB.CEO` | Drive a lunar rover, experiment with gravity, jump through rings, and try landing and distance challenges. |
| `09X.SIGNALRUN.CEO` | Carry a signal across a neon city. Practice, run a delivery, or time-trial three routes. A scored delivery can reveal Luma Outpost on your device. |
| `09X.DEADLINK.CEO` | Solve three chapters of fictional relay puzzles, uncover the story logs, and return to your last save. |

Game Mode supports touch, keyboard/mouse, and standard controllers where supported by the game and browser. A fullscreen fallback is available when native fullscreen is unavailable. Records, unlocks, and checkpoints are local to the current browser/device.

## HYPERTELIGENCE

This is the full-page, signed-in AI workspace. Connect GPT, Gemini, or Claude with your own provider API key; a consumer chat plan is not an API key. Name your agent and set its preferences. Use separate conversations, search or rename them, and open Settings from the gear. The desktop sidebar becomes a tap-to-open drawer on small screens.

- **Chat**: private conversations with the connected agent.
- **Build in Studio**: describe a new site or ask for an edit to a page on a site you own. Review the generated layout and HTML/CSS before applying it. A proposed edit is not a live update.
- **Apply to draft** writes an editable Studio draft. **Discard** leaves Studio unchanged. Only a person can publish from Studio. The agent cannot send DMs, spend Cyber Units, change another creator's sites, execute scripts, or access server code.

Your selected provider receives prompts and the relevant context for the feature you invoke. Provider quotas, charges, and terms apply. Do not put passwords, recovery codes, or keys in chat or generated site instructions. Manage API keys in the dedicated settings field.

## Install and develop

Use your browser's **Install app** / **Add to Home Screen** command where available. There is no separate mobile download. Some resources are cached for offline access; accounts, publishing, messages, payments, and model requests require a connection.

- Node.js **22.13+**, npm, and a Cloudflare Workers-compatible local runtime.
- `npm ci` then `npm run dev` starts the development environment. Open the URL printed by the tool.
- Provision D1 as `DB` and R2 as `BUCKET` for your own instance. Apply the SQL files in `drizzle/` in order. `npm run db:generate` creates migration files from schema changes; it does not apply them.
- `npm run build` builds the bundle. `npm start` runs the built Worker locally using Wrangler. Use `npm run install:ci` if you need the supplied CI installer.
- Set your own securely stored `CYBERNET_HYPER_MASTER_KEY` (a base64-encoded 32-byte secret) before enabling provider keys. Do not reuse a secret across independent deployments. No production hosting configuration or credentials are included in the code export.

Run regression tests from the repository root:

```sh
for suite in tests/*.mjs; do
  node "$suite" || exit 1
done
```

### Architecture and privacy

- `public/`: the installable shell, browser modules, styles, game assets, and service worker. The service worker does not cache signed-in network API results.
- `worker/`: server-side network routes, account/permission checks, storage, official portals, messages, and AI model adapters. Built with Vite/Vinext and served on a Cloudflare Workers-compatible runtime.
- `db/` and `drizzle/`: D1 schema and ordered migrations. `tests/`: regression checks, games/physics checks, and model-provider fixtures.
- Provider keys are encrypted at rest using a deployment-managed secret. Account passwords are hashed, not stored as plaintext. DMs, agent settings, Studio drafts, balances, and private uploads are separate from published pages and public profiles.
- Use fake data while testing. This is beta software, not a place for important personal records or real money. If reporting a bug, include the build and steps, not private messages or any credentials.

## What isn't in BT-v1

Marketplace trading, automatically portable game assets, paying out real currency, site-to-site script execution, and automatic publishing by the AI are not part of this release. Later ideas include more creator templates, richer collab rewards, opt-in crossovers, additional games, and tools for the running community. No dates promised.

## License

The project source is publicly viewable. Unless a separate license says otherwise, no general license to reuse, redistribute, or create derivatives is granted. Third-party assets and libraries keep their own license notices.
