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
  components/Portfolio.tsx   # main page (hero, about, live, projects, shipped, journey, skills, contact)
  components/portfolio.css   # all cinematic styling
  pages/Projects.tsx         # /projects — full GitHub archive with hover README previews
  pages/TimeMachine.tsx      # /time-machine — every repo on a dial, live sites embedded
  components/time-machine/   # dial (WebGL), stage, status cards, styles
  lib/github.ts              # GH types, README image extractor, language colors
  lib/skills.ts              # skill list + icon URLs (devicon / simpleicons)
  lib/seo.ts                 # per-route meta hook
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
Edit `api/_timeMachine.config.ts` to hide a repo or to set a link without touching GitHub.

## TODO before deploy

- Set `DISCORD_USER_ID` in `src/components/Portfolio.tsx` and join `discord.gg/lanyard`
- Set `WEB3FORMS_ACCESS_KEY` in `src/components/Portfolio.tsx` (free key at web3forms.com)
- Set `GITHUB_TOKEN` in `.env` and Vercel project env — a token **for git-nash-init** with read access to private repos (classic PAT: `repo`; fine-grained: all repos, Metadata read). Needed for the "Private Repos" stat; without it that card falls back to "Total Forks". The `/api/gh` proxy only allows the endpoints the site uses, so private repo names/contents are never exposed.
- Replace placeholder images in `public/` (logo, opengraph, education logos)
