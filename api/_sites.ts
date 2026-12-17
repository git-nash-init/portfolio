import { proxyGithub } from "./_github.js";
import { HIDDEN_REPOS, HOMEPAGE_OVERRIDES, NOT_HOSTED_REASONS, SELF_HOSTS } from "./_timeMachine.config.js";

// Keep in sync with GH_USER in src/lib/github.ts.
const GH_USER = "git-nash-init";

export type SiteStatus = "live" | "blocked" | "protected" | "down" | "none";

export type SiteEntry = {
  id: number;
  name: string;
  description: string | null;
  html_url: string;
  homepage: string;
  language: string | null;
  topics: string[];
  created_at: string;
  pushed_at: string;
  stargazers_count: number;
  default_branch: string;
  status: SiteStatus;
  reason: string;
};

export type Verdict = { status: SiteStatus; reason: string };

const TIMEOUT_MS = 4500;
const MAX_REDIRECTS = 3;
const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

/** Turns whatever is typed in a repo's Website field into an https URL, or "" if unusable. */
export function normalizeHomepage(raw: string | null | undefined): string {
  let v = (raw || "").trim();
  if (!v) return "";
  if (v.startsWith("//")) v = "https:" + v;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) v = "https://" + v;
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    return "";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  // An http page cannot be shown inside an https page, so always ask for https.
  url.protocol = "https:";
  if (!url.hostname.includes(".")) return "";
  return url.toString();
}

// Only public internet hosts are ever fetched: this endpoint must not become a way
// to reach private addresses, whatever ends up in a repo's Website field.
function isPublicHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h.includes(".") && !h.includes(":")) return false;
  if (h.includes(":")) return false; // IPv6 literal
  if (/^\d+(\.\d+){3}$/.test(h)) return false; // IPv4 literal
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return false;
  return true;
}

function frameAncestorsAllows(csp: string, pageHost: string): boolean | null {
  for (const policy of csp.split(",")) {
    for (const directive of policy.split(";")) {
      const tokens = directive.trim().split(/\s+/);
      if (tokens[0]?.toLowerCase() !== "frame-ancestors") continue;
      const sources = tokens.slice(1).map((t) => t.toLowerCase());
      if (sources.includes("*") || sources.includes("https:")) return true;
      const selfOk = sources.includes("'self'") && SELF_HOSTS.includes(pageHost);
      const named = sources.some((s) => SELF_HOSTS.some((host) => s === host || s === `https://${host}`));
      return selfOk || named;
    }
  }
  return null;
}

/** Decides from one HTTP response whether the page can be shown inside the portfolio. */
export function classifyResponse(status: number, headers: Headers, pageHost: string): Verdict {
  // Bot challenges answer servers with 403 but let real browsers through.
  const challenged = !!(headers.get("cf-mitigated") || headers.get("x-vercel-mitigated"));
  if (status === 401 || (status === 403 && !challenged)) {
    return { status: "protected", reason: "This site sits behind a login, so visitors cannot see it here." };
  }
  if (status === 404 || status === 410) {
    return { status: "down", reason: "The link on GitHub leads to a page that no longer exists." };
  }
  if (status >= 500) {
    return { status: "down", reason: `The site answered with an error (${status}).` };
  }
  if (status >= 400 && !challenged) {
    return { status: "down", reason: `The site refused the request (${status}).` };
  }

  const xfo = (headers.get("x-frame-options") || "").trim().toLowerCase();
  const isSelf = SELF_HOSTS.includes(pageHost);
  if (xfo && !(xfo === "sameorigin" && isSelf)) {
    return { status: "blocked", reason: "This site is live, but its security settings do not allow it to be shown inside another page." };
  }
  const csp = headers.get("content-security-policy");
  if (csp && frameAncestorsAllows(csp, pageHost) === false) {
    return { status: "blocked", reason: "This site is live, but its security settings do not allow it to be shown inside another page." };
  }
  return { status: "live", reason: "" };
}

export async function checkSite(homepage: string, allowHost: (hostname: string) => boolean = isPublicHost): Promise<Verdict> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    let current = homepage;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const url = new URL(current);
      if (!allowHost(url.hostname)) return { status: "down", reason: "The link on GitHub is not a public web address." };
      const res = await fetch(url, {
        method: "GET",
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "User-Agent": BROWSER_UA, Accept: "text/html,application/xhtml+xml" },
      });
      res.body?.cancel().catch(() => {});
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) return { status: "down", reason: "The site redirects without saying where to." };
        const next = new URL(loc, url);
        if (next.hostname === "vercel.com" && /login|sso/i.test(next.pathname)) {
          return { status: "protected", reason: "This site sits behind a Vercel login, so visitors cannot see it here." };
        }
        if (next.protocol !== "https:") return { status: "down", reason: "The site redirects to an insecure (http) address." };
        current = next.toString();
        continue;
      }
      return classifyResponse(res.status, res.headers, url.hostname);
    }
    return { status: "down", reason: "The site redirects too many times." };
  } catch (err) {
    const aborted = (err as { name?: string })?.name === "AbortError";
    return {
      status: "down",
      reason: aborted ? "The site did not answer in time." : "The site could not be reached.",
    };
  } finally {
    clearTimeout(timer);
  }
}

type RawRepo = {
  id: number;
  name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  topics: string[];
  created_at: string;
  pushed_at: string;
  stargazers_count: number;
  default_branch: string;
  fork: boolean;
  archived: boolean;
  private: boolean;
};

async function fetchRepos(token: string): Promise<RawRepo[]> {
  const all: RawRepo[] = [];
  for (let page = 1; page <= 5; page++) {
    const out = await proxyGithub(`users/${GH_USER}/repos?per_page=100&sort=created&page=${page}`, undefined, token);
    if (out.status !== 200) {
      if (page === 1) throw new Error(`github_${out.status}`);
      break;
    }
    const batch = JSON.parse(out.body.toString("utf8")) as RawRepo[];
    if (!Array.isArray(batch)) break;
    all.push(...batch);
    if (batch.filter((r) => !r.private).length < 100) break;
  }
  const seen = new Set<number>();
  return all.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
}

/** Every public repo, oldest first, each with a verdict on whether its site can be shown. */
export async function buildSites(token: string): Promise<SiteEntry[]> {
  const hidden = new Set(HIDDEN_REPOS.map((n) => n.toLowerCase()));
  const repos = (await fetchRepos(token)).filter(
    (r) => !r.private && !r.fork && !r.archived && !hidden.has(r.name.toLowerCase()),
  );

  const entries = await Promise.all(
    repos.map(async (r): Promise<SiteEntry> => {
      // The Website link on GitHub always wins, wherever the site is hosted; the stored
      // address is only a fallback for a repository whose link is empty.
      const homepage = normalizeHomepage(r.homepage) || normalizeHomepage(HOMEPAGE_OVERRIDES[r.name]);
      const verdict: Verdict = homepage
        ? await checkSite(homepage)
        : { status: "none", reason: NOT_HOSTED_REASONS[r.name] ?? "No live link is set on this repository yet." };
      return {
        id: r.id,
        name: r.name,
        description: r.description,
        html_url: r.html_url,
        homepage,
        language: r.language,
        topics: r.topics || [],
        created_at: r.created_at,
        pushed_at: r.pushed_at,
        stargazers_count: r.stargazers_count,
        default_branch: r.default_branch,
        status: verdict.status,
        reason: verdict.reason,
      };
    }),
  );

  return entries.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}
