export type SiteStatus = "live" | "blocked" | "protected" | "down" | "none";

/** One stop on the Time Machine dial, as returned by /api/sites (oldest first). */
export type Site = {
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

export const STATUS_META: Record<SiteStatus, { label: string; title: string }> = {
  live: { label: "Live", title: "Live site" },
  blocked: { label: "Opens in new tab", title: "This site can only be opened in its own tab" },
  protected: { label: "Login required", title: "This site is behind a login" },
  down: { label: "Not responding", title: "This site is not responding" },
  none: { label: "Not hosted", title: "This project is not hosted yet" },
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "NOV '26": the short date engraved on the dial. */
export function dialDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${MONTHS[d.getUTCMonth()].toUpperCase()} '${String(d.getUTCFullYear()).slice(2)}`;
}

/** "Nov 2026" */
export function monthYear(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function yearOf(iso: string): number {
  return new Date(iso).getUTCFullYear();
}

/** "Real-Estate-CRM-2.0" becomes "REAL ESTATE CRM 2.0" for the dial. */
export function dialLabel(name: string): string {
  return name.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().toUpperCase();
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** The server keeps its answer this long before it checks GitHub and every site again. */
const LIST_FRESH_MS = 5 * 60 * 1000;
/** When a stored copy was served, the server is rebuilding it: these are the moments to look again. */
const RECHECK_AFTER_MS = [6000, 12000, 22000];

type SiteList = { sites: Site[]; generatedAt: number };

async function requestSites(signal: AbortSignal | undefined, bypassBrowserCache: boolean): Promise<SiteList> {
  const res = await fetch("/api/sites", { signal, cache: bypassBrowserCache ? "no-store" : "default" });
  if (!res.ok) throw new Error(`sites_${res.status}`);
  const data = (await res.json()) as { sites?: Site[]; generatedAt?: string };
  if (!Array.isArray(data.sites)) throw new Error("sites_malformed");
  const at = data.generatedAt ? Date.parse(data.generatedAt) : NaN;
  return { sites: data.sites, generatedAt: Number.isFinite(at) ? at : Date.now() };
}

/** What a visitor can see of the list: a change here is worth redrawing for. */
const signature = (sites: Site[]) =>
  sites.map((s) => [s.id, s.name, s.homepage, s.status, s.reason, s.description, s.language].join("\u0001")).join("\u0002");

/**
 * Loads the project list. The answer comes instantly from a stored copy, which can predate a
 * project or live link added minutes ago. When the copy is old, the server is already rebuilding
 * it, so this looks again a few seconds later and hands a changed list to `onNewer`.
 */
export async function fetchSites(signal?: AbortSignal, onNewer?: (sites: Site[]) => void): Promise<Site[]> {
  const first = await requestSites(signal, false);
  if (onNewer && first.sites.length && Date.now() - first.generatedAt > LIST_FRESH_MS) {
    void (async () => {
      for (const wait of RECHECK_AFTER_MS) {
        await new Promise((r) => window.setTimeout(r, wait));
        if (signal?.aborted) return;
        try {
          const next = await requestSites(signal, true);
          if (next.generatedAt <= first.generatedAt) continue; // still the stored copy
          if (next.sites.length && signature(next.sites) !== signature(first.sites)) onNewer(next.sites);
          return;
        } catch {
          return; // the list already on screen stays
        }
      }
    })();
  }
  return first.sites;
}
