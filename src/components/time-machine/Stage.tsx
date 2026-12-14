import { useEffect, useState } from "react";
import { ExternalLink, Github, Globe } from "lucide-react";
import { LANG_COLORS, fetchReadmePreview, timeAgo, type Repo } from "../../lib/github";
import { STATUS_META, dialDate, hostOf, monthYear, type Site } from "../../lib/timeMachine";

const SLOW_AFTER_MS = 12000;

/** One live website. Stays mounted while it is in the recent list, so coming back to it is instant. */
export function SiteFrame({ site, visible, reloadKey }: { site: Site; visible: boolean; reloadKey: number }) {
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setSlow(false);
    const t = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [reloadKey]);

  return (
    <div className="tm-site" style={{ display: visible ? "block" : "none" }}>
      <iframe
        key={reloadKey}
        src={site.homepage}
        title={`${site.name} live site`}
        className="tm-iframe"
        // No allow-top-navigation: an embedded site can never replace the portfolio page.
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="fullscreen; clipboard-write"
        onLoad={() => setLoaded(true)}
      />
      {!loaded && (
        <div className="tm-loading" role="status">
          <span className="tm-loading-bar" aria-hidden="true" />
          <p className="tm-loading-host">Loading {hostOf(site.homepage)}</p>
          {slow && (
            <p className="tm-loading-slow">
              This is taking longer than usual.{" "}
              <a href={site.homepage} target="_blank" rel="noreferrer">Open it in a new tab</a>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Shown while the dial is moving: just the name and date, so scrubbing stays light. */
export function Passing({ site }: { site: Site }) {
  return (
    <div className="tm-passing" aria-hidden="true">
      <p className="tm-passing-date">{dialDate(site.created_at)}</p>
      <p className="tm-passing-name">{site.name}</p>
      <p className={`tm-chip tm-chip-${site.status}`}>
        <span className="tm-dot" />
        {STATUS_META[site.status].label}
      </p>
    </div>
  );
}

/** Shown instead of a website when a project is not hosted or cannot be embedded. */
export function StatusCard({ site }: { site: Site }) {
  const [img, setImg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setImg(null);
    const repo = { ...site, forks_count: 0, fork: false, archived: false, private: false } as Repo;
    fetchReadmePreview(repo).then((url) => { if (!cancelled) setImg(url); }).catch(() => {});
    return () => { cancelled = true; };
  }, [site]);

  const meta = STATUS_META[site.status];
  const langColor = site.language ? LANG_COLORS[site.language] || "#f4efe8" : null;

  return (
    <div className="tm-card-wrap">
      <article className={`tm-card${img ? " has-img" : ""}`}>
        {img && (
          <div className="tm-card-img">
            <img src={img} alt={`${site.name} preview from its README`} loading="lazy" />
          </div>
        )}
        <div className="tm-card-body">
          <p className={`tm-chip tm-chip-${site.status}`}>
            <span className="tm-dot" />
            {meta.label}
          </p>
          <h2 className="tm-card-title">{site.name}</h2>
          <p className="tm-card-desc">{site.description || "No description on GitHub yet."}</p>
          <p className="tm-card-reason">{site.reason || meta.title}</p>
          <dl className="tm-card-meta">
            <div><dt>Started</dt><dd>{monthYear(site.created_at)}</dd></div>
            <div><dt>Last update</dt><dd>{timeAgo(site.pushed_at)}</dd></div>
            {site.language && (
              <div>
                <dt>Built with</dt>
                <dd><span className="tm-lang-dot" style={{ background: langColor || undefined }} />{site.language}</dd>
              </div>
            )}
          </dl>
          <div className="tm-card-actions">
            {site.homepage && site.status !== "down" && (
              <a className="tm-btn tm-btn-primary" href={site.homepage} target="_blank" rel="noreferrer">
                <Globe size={15} aria-hidden="true" />
                Open site
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            )}
            <a className={`tm-btn${site.homepage && site.status !== "down" ? "" : " tm-btn-primary"}`} href={site.html_url} target="_blank" rel="noreferrer">
              <Github size={15} aria-hidden="true" />
              View code on GitHub
            </a>
          </div>
        </div>
      </article>
    </div>
  );
}
