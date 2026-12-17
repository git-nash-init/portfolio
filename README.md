# Avinash Thakur — Portfolio (v2)

Cinematic personal portfolio. Vite + React + TypeScript SPA, deployed on Vercel at [avinashthakur.com](https://avinashthakur.com).

![Preview](docs/preview.webp)

### Stack

- Vite 6, React 18, TypeScript
- `wouter` for client-side routing (`/`, `/projects`)
- Lanyard API (Discord presence) + LeetCode stats API
- GitHub REST API via a server-side proxy (token never leaves the server)
  - Dev: Vite middleware plugin in `vite.config.ts`
  - Prod: Vercel function at `api/gh.ts`
- Web3Forms for the contact inquiry form · Cal.com for booking

## Run

```bash
npm install
echo "GITHUB_TOKEN=ghp_xxx" > .env   # personal access token, repo:read scope
npm run dev
```

Then open <http://localhost:5173>.

## Scripts

- `npm run dev` — start Vite dev server with the GitHub proxy
- `npm run build` — production build to `dist/public`
- `npm run serve` — preview the built bundle
- `npm run typecheck` — `tsc --noEmit`

## Structure

```
src/
  components/Portfolio.tsx   # main page (hero, about, live, projects, time machine, journey, skills, contact)
  components/portfolio.css   # all cinematic styling
  pages/Projects.tsx         # /projects — full GitHub archive with hover README previews
  pages/TimeMachine.tsx      # /time-machine — every repo on a dial, live sites embedded
  components/time-machine/   # dial (WebGL + sound), home section, stage, status cards, styles
  lib/github.ts              # GH types, README image extractor, language colors
  lib/skills.ts              # skill list + icon URLs (devicon / simpleicons)
  lib/seo.ts                 # per-route meta hook
  lib/reveal.ts              # scroll-in fade for [data-reveal], including content added later
api/gh.ts                    # Vercel proxy for GitHub API
api/sites.ts                 # repo list + "can this site be embedded?" check for /time-machine
api/_timeMachine.config.ts   # hide repos from the timeline / override a repo's live link
api/leetcode.ts              # LeetCode stats proxy
vite.config.ts               # also hosts the dev-time GitHub proxy
```

## Time Machine (`/time-machine`)

Every public repo (forks and archived ones excluded) is a stop on the dial, oldest first, so a new
repo appears on its own. The site shown is the repo's **Website** field on GitHub. `/api/sites`
checks each link and marks it `live`, `blocked` (refuses to be embedded), `protected` (login wall),
`down`, or `none` (no link); anything but `live` gets an explanatory card instead of an iframe.
Edit `api/_timeMachine.config.ts` to hide a repo, to set a link without touching GitHub, or to
explain on the card why a repo is not hosted.

The same dial is section 03 of the home page, above Projects (`HomeTimeMachine.tsx`). There it shows the project
under the lens without loading any website; clicking the panel opens `/time-machine?repo=<name>`.

**Sound.** The dial clicks as it turns (`dial/sound.ts`). Nothing is downloaded: the clicks are
computed in the browser. The speaker button turns them off and the choice is remembered.

**Full screen.** The button left of reload fills the screen with the site; the small button at the
top right leaves again. In full screen the timeline floats over the bottom edge and gets out of the
way while the site is in use. A browser never lets one website watch the scrolling inside another,
so there are two behaviours:

- A site that reports its scrolling: the timeline hides on scroll down and returns on scroll up.
  The portfolio itself does this automatically, and every hosted project carries the reporter
  below (see "Making a new project work in the Time Machine").

- Every other site: the timeline slides away a few seconds after the visitor stops using it (or
  clicks into the site), and comes back from the bottom edge of the screen, the "Timeline" tab, or
  the arrow keys.

## Making a new project work in the Time Machine

A public repository appears on the dial by itself. Three things make its site render and behave
well there:

1. **Website link.** Set the repository's Website field on GitHub to the live address. (If that is
   not possible, add the address to `HOMEPAGE_OVERRIDES` in `api/_timeMachine.config.ts`.)
2. **Embedding.** The site must allow being shown inside this one: do not send `X-Frame-Options`,
   and if it sends a `Content-Security-Policy`, its `frame-ancestors` must include
   `'self' https://avinashthakur.com https://www.avinashthakur.com`.
3. **Scroll reporter.** Add the code below so the full-screen timeline hides while a visitor
   scrolls. It reports the page's own scrolling and any scrolling panel inside it, sends only the
   direction, and does nothing when the site is opened on its own.

In a bundled app (React, Next.js, Vite), put the function body in the app's own code and call it
once on the client: in `src/main.*`, or in a `"use client"` component's `useEffect` rendered from
the root layout. That keeps it working under a strict script policy. On a plain HTML page, add it
before `</body>`:

```html
<script>
  (function () {
    if (window.parent === window) return;
    var last = new WeakMap();
    last.set(document, window.scrollY);
    window.addEventListener("scroll", function (event) {
      var target = event.target;
      if (!target) return;
      var y = target === document ? window.scrollY : target.scrollTop;
      if (typeof y !== "number") return;
      var before = last.get(target);
      if (before === undefined) { last.set(target, y); return; }
      var moved = y - before;
      if (Math.abs(moved) < 8) return;
      last.set(target, y);
      window.parent.postMessage({ type: "time-machine:scroll", dir: moved > 0 ? "down" : "up" }, "*");
    }, { capture: true, passive: true });
  })();
</script>
```

## TODO before deploy

- Set `DISCORD_USER_ID` in `src/components/Portfolio.tsx` and join `discord.gg/lanyard`
- Set `WEB3FORMS_ACCESS_KEY` in `src/components/Portfolio.tsx` (free key at web3forms.com)
- Set `GITHUB_TOKEN` in `.env` and Vercel project env — a token **for git-nash-init** with read access to private repos (classic PAT: `repo`; fine-grained: all repos, Metadata read). Needed for the "Private Repos" stat; without it that card falls back to "Total Forks". The `/api/gh` proxy only allows the endpoints the site uses, so private repo names/contents are never exposed.
- Replace placeholder images in `public/` (logo, opengraph, education logos)
