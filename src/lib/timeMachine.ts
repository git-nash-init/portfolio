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

export async function fetchSites(signal?: AbortSignal): Promise<Site[]> {
  const res = await fetch("/api/sites", { signal });
  if (!res.ok) throw new Error(`sites_${res.status}`);
  const data = (await res.json()) as { sites?: Site[] };
  if (!Array.isArray(data.sites)) throw new Error("sites_malformed");
  return data.sites;
}
