import type { VercelRequest, VercelResponse } from "@vercel/node";
import { buildSites } from "./_sites.js";

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  try {
    const sites = await buildSites(process.env.GITHUB_TOKEN || "");
    res.status(200);
    res.setHeader("content-type", "application/json");
    // Checking every site takes a few seconds, so the CDN keeps the answer and refreshes it in the background.
    res.setHeader("cache-control", "public, s-maxage=1800, stale-while-revalidate=86400");
    res.send(JSON.stringify({ generatedAt: new Date().toISOString(), sites }));
  } catch (err) {
    res.status(502).json({ error: "sites_failed", detail: String(err) });
  }
}
