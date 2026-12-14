import React, { useEffect, useRef, useState, useCallback } from "react";
import { Link } from "wouter";
import { Code, Github, Linkedin, ExternalLink, ArrowRight, Star, GraduationCap, Briefcase, Youtube, Mail, CalendarClock, Send, Globe, Phone } from "lucide-react";

const PHONE_NUMBER = "+919395977954";
const PHONE_DISPLAY = "+91 93959 77954";
const WHATSAPP_MESSAGE = "Hi Avinash, I came across your portfolio and I'd like to discuss a build for my project. Are you available?";
const WHATSAPP_URL = `https://wa.me/919395977954?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;
import { usePageMeta } from "../lib/seo";
import { GH_USER, LANG_COLORS, fetchReadmePreview, timeAgo, type Repo } from "../lib/github";
import { SKILLS, CATEGORIES, type SkillCategory } from "../lib/skills";
import "./portfolio.css";

// Shown until the live GitHub count loads; the real figure is GH_USER's public repo count.
const SHIPPED_FALLBACK = 35;
const shippedLabel = (n: number) => `${n}+ WEBSITES SHIPPED`;

const marqueeItems = (shipped: number) => {
  const set = [
    "FULL-STACK DEVELOPER","SAAS BUILDER","ANDROID & iOS APPS","NEXT.JS & SUPABASE","AI/ML UNDERGRAD",
    shippedLabel(shipped),"OPEN FOR PROJECTS",
  ];
  return [...set, ...set];
};

const MINI_MARQUEE = [
  "FULL-STACK DEVELOPER","SAAS BUILDER","ANDROID & iOS APPS","NEXT.JS","SUPABASE","AI/ML",
  "FULL-STACK DEVELOPER","SAAS BUILDER","ANDROID & iOS APPS","NEXT.JS","SUPABASE","AI/ML",
];

const TONE_CYCLE = ["cyan", "red", "gold", "violet", "steel"] as const;

const terminalLines = (shipped: number) => [
  "avinash.dev/init --mode production",
  "saas.pipeline.gym-crm: building",
  `websites.shipped: ${shipped}+ ✓`,
  "mobile.apps.android.ios: shipping ✓",
  "stack.next.supabase.razorpay: ready",
  "btech.aiml.saitm: 2024 → 2028",
];

type JourneyEntry = {
  kind: "education" | "work";
  logo: string;
  title: string;
  org: string;
  url: string;
  period: string;
  status: "current" | "completed";
  detail: string;
  tags: string[];
};

const JOURNEY: JourneyEntry[] = [
  {
    kind: "work",
    logo: "/educations/freelance.png",
    title: "Freelance Full-Stack Developer & SaaS Builder",
    org: "Self-Employed",
    url: "https://avinashthakur.com",
    period: "2025 — Present",
    status: "current",
    detail: "Shipped websites, web apps, and Android & iOS mobile apps for paying clients — EdTech, fintech, gyms, and B2B ordering. Now converting the best of them into multi-tenant SaaS products (Gym CRM, Super Stockist) on Next.js, Supabase, and Razorpay.",
    tags: ["Freelance", "SaaS", "Mobile Apps", "Next.js", "Supabase"],
  },
  {
    kind: "education",
    logo: "/educations/saitm.png",
    title: "B.Tech, Artificial Intelligence & Machine Learning",
    org: "St. Andrews Institute of Technology & Management, Gurugram",
    url: "https://saitm.ac.in",
    period: "Aug 2024 — Aug 2028",
    status: "current",
    detail: "Pursuing B.Tech in AI & ML — data analysis, scikit-learn, and LLM integration alongside full-time client work.",
    tags: ["AI/ML", "Undergraduate"],
  },
  {
    kind: "education",
    logo: "/educations/vkv.png",
    title: "Schooling — KG to Class XII (CBSE)",
    org: "Vivekanand Kendra Vidyalaya, Dibrugarh",
    url: "https://vkvdibrugarh.org",
    period: "2009 — 2022",
    status: "completed",
    detail: "Completed full schooling, CBSE board. House Captain — Ranapratap House: led cultural, academic, and athletic events across the school.",
    tags: ["CBSE", "House Captain"],
  },
];

const SHIPPED = [
  { project: "TheStockMarket.io", desc: "EdTech platform for Indian investors — courses, tools, and market education", stack: "React · Firebase", status: "LIVE", url: "https://thestockmarket.io" },
  { project: "MyOptionTrading", desc: "Options-trading education platform with structured learning paths", stack: "Next.js · Tailwind", status: "LIVE", url: "https://myoptiontrading.com" },
  { project: "CloudWise Avenue", desc: "Community & creator platform with courses, chat, and events", stack: "React · Vite", status: "LIVE", url: "https://cloudwiseavenue.vercel.app" },
  { project: "CreativeBee", desc: "Motion-heavy marketing site for an AI agency", stack: "React · TypeScript", status: "LIVE", url: "https://creativebee.app" },
  { project: "Eco Wipe Chain", desc: "Green-IT compliance tool for certified data wiping", stack: "React · TypeScript", status: "LIVE", url: "https://eco-wipe-chain.vercel.app" },
  { project: "Gym CRM", desc: "Members, classes, attendance & payments for independent gyms — multi-tenant SaaS", stack: "Next.js · Supabase · Razorpay", status: "BUILDING", url: "https://github.com/git-nash-init" },
];

function useCounter(target: number, suffix: string, isVisible: boolean): string {
  const [val, setVal] = useState("0" + suffix);
  const started = useRef(false);
  useEffect(() => {
    if (!isVisible || started.current) return;
    started.current = true;
    const duration = 1800;
    let startTs: number | null = null;
    let raf: number;
    function step(ts: number) {
      if (!startTs) startTs = ts;
      const p = Math.min((ts - startTs) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(eased * target) + suffix);
      if (p < 1) raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isVisible, target, suffix]);
  return val;
}

function MetricCard({ value, label, delay = 0 }: { value: string; label: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const numMatch = value.match(/^(\d+)(.*)$/);
  const num = numMatch ? parseInt(numMatch[1]) : 0;
  const suffix = numMatch ? numMatch[2] : "";
  const isStatic = !numMatch;
  const counted = useCounter(num, suffix, visible);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setTimeout(() => { setVisible(true); setRevealed(true); }, delay);
          obs.disconnect();
        }
      },
      { threshold: 0.4 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [delay]);

  return (
    <div
      ref={ref}
      className="pf-metric-card"
      style={{
        opacity: revealed ? 1 : 0,
        transform: revealed ? "translateY(0)" : "translateY(32px)",
        transition: `opacity 0.75s cubic-bezier(0.16,1,0.3,1) ${delay}ms, transform 0.75s cubic-bezier(0.16,1,0.3,1) ${delay}ms`,
      }}
    >
      <span className="pf-metric-value">{isStatic ? value : counted}</span>
      <span className="pf-metric-label">{label}</span>
    </div>
  );
}

function ProjectShowcase() {
  const showcaseRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const state = useRef({ y: 0, curY: 0, raf: 0 });

  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<Repo | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/gh/users/${GH_USER}/repos?per_page=100&sort=updated`)
      .then(async (r) => { if (!r.ok) throw new Error(`GitHub ${r.status}`); return r.json(); })
      .then((data: Repo[]) => {
        if (cancelled) return;
        const filtered = data
          .filter((r) => !r.fork && !r.archived)
          .sort((a, b) => new Date(b.pushed_at).getTime() - new Date(a.pushed_at).getTime())
          .slice(0, 5);
        setRepos(filtered);
      })
      .catch((err) => { if (!cancelled) setError(String(err.message || err)); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    function animate() {
      state.current.curY += (state.current.y - state.current.curY) * 0.11;
      if (previewRef.current) previewRef.current.style.transform = `translateY(${state.current.curY}px)`;
      state.current.raf = requestAnimationFrame(animate);
    }
    state.current.raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(state.current.raf);
  }, []);

  function onMouseMove(e: React.MouseEvent) {
    const rect = showcaseRef.current!.getBoundingClientRect();
    state.current.y = e.clientY - rect.top - 120;
  }

  async function onRowEnter(repo: Repo) {
    if (previewRef.current) previewRef.current.classList.add("is-visible");
    setHovered(repo);
    setPreviewImg(null);
    setPreviewLoading(true);
    const img = await fetchReadmePreview(repo);
    setPreviewLoading(false);
    setHovered((current) => {
      if (current && current.name === repo.name) setPreviewImg(img);
      return current;
    });
  }

  function onRowLeave() {
    if (previewRef.current) previewRef.current.classList.remove("is-visible");
  }

  return (
    <div className="pf-project-showcase" ref={showcaseRef} onMouseMove={onMouseMove}>
      <div ref={previewRef} className="pf-hover-preview">
        <div className="pf-project-artwork" data-tone={hovered ? TONE_CYCLE[((repos || []).findIndex((r) => r.name === hovered.name) || 0) % TONE_CYCLE.length] : "cyan"}>
          {previewImg ? (
            <img src={previewImg} alt={hovered?.name || ""} className="pf-hover-preview-img" draggable={false} />
          ) : (
            <>
              <div className="pf-art-grid" />
              <div className="pf-art-sigil">
                <span>{previewLoading ? "…" : hovered ? String((repos || []).findIndex((r) => r.name === hovered.name) + 1).padStart(2, "0") : "01"}</span>
              </div>
              <div className="pf-art-lines"><span /><span /><span /></div>
            </>
          )}
          <p className="pf-art-label">{hovered ? hovered.name : ""}</p>
        </div>
      </div>

      <div className="pf-project-list">
        {error && !repos && <p className="pf-repo-loading">⚠ {error}</p>}
        {!error && !repos && <p className="pf-repo-loading">SYNCING WITH GITHUB…</p>}
        {repos && repos.length === 0 && <p className="pf-repo-loading">No repositories found.</p>}
        {repos && repos.map((p, i) => {
          const tone = TONE_CYCLE[i % TONE_CYCLE.length];
          const index = String(i + 1).padStart(2, "0");
          const tags = (p.topics || []).slice(0, 3);
          if (tags.length === 0 && p.language) tags.push(p.language);
          const primaryUrl = p.homepage || (!p.private ? p.html_url : "");
          return (
            <article
              key={p.id}
              className="pf-project-row"
              data-tone={tone}
              data-reveal="true"
              data-cursor-link={primaryUrl ? true : undefined}
              tabIndex={primaryUrl ? 0 : undefined}
              role={primaryUrl ? "link" : undefined}
              style={{ transitionDelay: `${i * 0.08}s` }}
              onMouseEnter={() => onRowEnter(p)}
              onMouseLeave={onRowLeave}
              onClick={() => { if (primaryUrl) window.open(primaryUrl, "_blank", "noopener,noreferrer"); }}
              onKeyDown={(e) => { if (primaryUrl && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); window.open(primaryUrl, "_blank", "noopener,noreferrer"); } }}
            >
              <span className="pf-project-index">{index}</span>
              <div className="pf-project-main">
                <span className="pf-project-eyebrow">{p.language || "Repository"} · {timeAgo(p.pushed_at)}{p.private ? " · PRIVATE" : ""}</span>
                <h3>{p.name}</h3>
                <p>{p.description || "No description provided."}</p>
              </div>
              <div className="pf-project-tags">
                {tags.map((t) => <span key={t}>{t}</span>)}
                {!p.private && <span className="pf-project-stars"><Star size={12} aria-hidden="true" /> {p.stargazers_count}</span>}
              </div>
              <div className="pf-project-links">
                {p.homepage && (
                  <a
                    href={p.homepage}
                    target="_blank"
                    rel="noreferrer"
                    className="pf-project-icon pf-project-icon-live"
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Open ${p.name} live site`}
                    data-cursor-link
                  >
                    <Globe size={18} />
                  </a>
                )}
                {!p.private && (
                  <a
                    href={p.html_url}
                    target="_blank"
                    rel="noreferrer"
                    className="pf-project-icon"
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Open ${p.name} on GitHub`}
                    data-cursor-link
                  >
                    <ExternalLink size={18} />
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function SkillCarousel() {
  const [filter, setFilter] = useState<SkillCategory | "All">("All");
  const filtered = filter === "All" ? SKILLS : SKILLS.filter((s) => s.category === filter);
  const loop = [...filtered, ...filtered];

  return (
    <div className="pf-skill-deck">
      <div className="pf-skill-filters" data-reveal="true">
        {(["All", ...CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            className={`pf-skill-filter${filter === c ? " is-active" : ""}`}
            onClick={() => setFilter(c)}
            data-cursor-link
          >
            {c}
          </button>
        ))}
      </div>
      <div className="pf-skill-carousel" data-reveal="true">
        <div className="pf-skill-carousel-track" key={filter}>
          {loop.map((s, i) => (
            <div key={`${s.name}-${i}`} className="pf-skill-chip" title={s.name}>
              <div className="pf-skill-chip-icon">
                <img
                  src={s.icon}
                  alt={s.name}
                  draggable={false}
                  loading="lazy"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.opacity = "0.25";
                  }}
                />
              </div>
              <span className="pf-skill-chip-name">{s.name}</span>
              <span className="pf-skill-chip-cat">{s.category}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="pf-skill-carousel pf-skill-carousel-reverse" data-reveal="true" aria-hidden="true">
        <div className="pf-skill-carousel-track pf-skill-carousel-track-reverse" key={`r-${filter}`}>
          {[...loop].reverse().map((s, i) => (
            <div key={`r-${s.name}-${i}`} className="pf-skill-chip pf-skill-chip-mini">
              <div className="pf-skill-chip-icon">
                <img
                  src={s.icon}
                  alt=""
                  draggable={false}
                  loading="lazy"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.opacity = "0.25";
                  }}
                />
              </div>
              <span className="pf-skill-chip-name">{s.name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

type LangBucket = { name: string; count: number; bytes: number; color: string };

function LanguageStats() {
  const [buckets, setBuckets] = useState<LangBucket[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/gh/users/${GH_USER}/repos?per_page=100&sort=updated`)
      .then((r) => r.json())
      .then((data: Repo[]) => {
        if (cancelled || !Array.isArray(data)) return;
        const tally = new Map<string, number>();
        data
          .filter((r) => !r.fork && !r.archived && !r.private && r.language)
          .forEach((r) => tally.set(r.language!, (tally.get(r.language!) || 0) + 1));
        const sorted = Array.from(tally.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([name, count]) => ({
            name,
            count,
            bytes: count,
            color: LANG_COLORS[name] || "#f4efe8",
          }));
        setBuckets(sorted);
      })
      .catch(() => { if (!cancelled) setBuckets([]); });
    return () => { cancelled = true; };
  }, []);

  const total = (buckets || []).reduce((s, b) => s + b.count, 0) || 1;

  return (
    <div className="pf-lang-stats" data-reveal="true">
      <div className="pf-lang-stats-head">
        <span className="pf-lang-stats-meta">{buckets ? `${buckets.length} languages · ${total} repos` : "SYNCING…"}</span>
      </div>
      <div className="pf-lang-stats-bar">
        {(buckets || []).map((b) => (
          <span
            key={b.name}
            className="pf-lang-stats-bar-seg"
            style={{ width: `${(b.count / total) * 100}%`, background: b.color }}
            title={`${b.name} — ${b.count} repos`}
          />
        ))}
      </div>
      <div className="pf-lang-stats-list">
        {(buckets || []).map((b) => (
          <div key={b.name} className="pf-lang-stats-row">
            <span className="pf-lang-stats-dot" style={{ background: b.color }} />
            <span className="pf-lang-stats-name">{b.name}</span>
            <span className="pf-lang-stats-count">{b.count}</span>
            <span className="pf-lang-stats-pct">{Math.round((b.count / total) * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function JourneyTimeline({ shipped }: { shipped: number }) {
  return (
    <div className="pf-journey">
      <div className="pf-journey-spine" aria-hidden="true" />
      {JOURNEY.map((j, i) => (
        <article
          key={`${j.org}-${j.period}`}
          className={`pf-journey-entry pf-journey-${j.kind}${j.status === "current" ? " is-current" : ""}`}
          data-reveal="true"
          style={{ transitionDelay: `${i * 0.08}s` }}
        >
          <div className="pf-journey-node" aria-hidden="true">
            {j.kind === "education" ? <GraduationCap size={14} /> : <Briefcase size={14} />}
          </div>
          <div className="pf-journey-period">
            <span>{j.period}</span>
            {j.status === "current" && <span className="pf-journey-current-dot" />}
          </div>
          <a
            href={j.url}
            target="_blank"
            rel="noreferrer"
            className="pf-journey-card"
            data-cursor-link
          >
            <div className="pf-journey-card-head">
              <div className="pf-journey-logo">
                <img src={j.logo} alt={j.org} draggable={false} />
              </div>
              <div className="pf-journey-meta">
                <span className="pf-journey-kind">{j.kind === "education" ? "Education" : "Work"}</span>
                <h3 className="pf-journey-title">{j.title}</h3>
                <span className="pf-journey-org">{j.org}</span>
              </div>
              <ExternalLink size={14} className="pf-journey-link-icon" />
            </div>
            <p className="pf-journey-detail">
              {j.kind === "work" && j.status === "current" ? j.detail.replace("Shipped websites", `Shipped ${shipped}+ websites`) : j.detail}
            </p>
            <div className="pf-journey-tags">
              {j.tags.map((t) => <span key={t}>{t}</span>)}
            </div>
          </a>
        </article>
      ))}
    </div>
  );
}

function Terminal({ lines }: { lines: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState<boolean[]>(Array(lines.length).fill(false));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          lines.forEach((_, i) => {
            setTimeout(() => {
              setRevealed((prev) => { const n = [...prev]; n[i] = true; return n; });
            }, 120 + i * 160);
          });
          obs.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [lines.length]);

  return (
    <div ref={ref} className="pf-terminal-panel" data-reveal="true">
      <div className="pf-terminal-topline">
        <Code size={16} aria-hidden="true" />
        <span>AVINASH_CONSOLE</span>
      </div>
      <div className="pf-terminal-lines">
        {lines.map((line, i) => (
          <span key={i} className={`pf-terminal-line${revealed[i] ? " is-visible" : ""}`}>
            {line}
          </span>
        ))}
      </div>
    </div>
  );
}

function Preloader({ onDone }: { onDone: () => void }) {
  const [pct, setPct] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let start: number | null = null;
    const duration = 1400;
    let raf: number;
    function step(ts: number) {
      if (!start) start = ts;
      const progress = Math.min((ts - start) / duration, 1);
      const eased = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;
      setPct(Math.round(eased * 100));
      if (progress < 1) { raf = requestAnimationFrame(step); }
      else { setTimeout(() => { setDone(true); setTimeout(onDone, 700); }, 200); }
    }
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [onDone]);

  return (
    <div className={`pf-preloader${done ? " is-done" : ""}`}>
      <div className="pf-preloader-panel pf-preloader-panel-left" />
      <div className="pf-preloader-panel pf-preloader-panel-right" />
      <div className="pf-preloader-grid" />
      <div className="pf-preloader-grain" />
      <div className="pf-preloader-scan" />
      <div className="pf-preloader-accent pf-preloader-accent-red" />
      <div className="pf-preloader-accent pf-preloader-accent-cyan" />
      <div className="pf-preloader-content">
        <div className="pf-preloader-meta">
          <span>FULL-STACK DEVELOPER</span>
          <span>SAAS BUILDER</span>
        </div>
        <div className="pf-preloader-brand-wrap">
          <div className="pf-preloader-brand">avinash</div>
        </div>
        <div className="pf-preloader-meta" style={{ flexDirection: "column" as const, alignItems: "flex-end" }}>
          <span>GURUGRAM, INDIA</span>
          <span>ONLINE</span>
        </div>
        <div className="pf-preloader-status-row">
          <span>INITIALIZING CORE</span>
          <span className="pf-preloader-percentage">{String(pct).padStart(3, "0")}%</span>
        </div>
        <div className="pf-preloader-mini-marquee">
          <div className="pf-preloader-mini-marquee-inner">
            {MINI_MARQUEE.map((s, i) => <span key={i}>{s}</span>)}
          </div>
        </div>
        <div className="pf-preloader-progress-bottom">
          <div className="pf-preloader-progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}

export function Cursor() {
  const glowRef = useRef<HTMLDivElement>(null);
  const scopeRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const gx = { cur: -100, target: -100 };
    const gy = { cur: -100, target: -100 };
    let raf: number;

    function move(e: MouseEvent) {
      gx.target = e.clientX; gy.target = e.clientY;
      const s = `translateX(${e.clientX}px) translateY(${e.clientY}px)`;
      if (scopeRef.current) scopeRef.current.style.transform = s;
      if (dotRef.current) dotRef.current.style.transform = s;
    }

    function animate() {
      gx.cur += (gx.target - gx.cur) * 0.14;
      gy.cur += (gy.target - gy.cur) * 0.14;
      if (glowRef.current) glowRef.current.style.transform = `translateX(${gx.cur}px) translateY(${gy.cur}px)`;
      raf = requestAnimationFrame(animate);
    }

    function onOver(e: MouseEvent) {
      if ((e.target as Element).closest("a,button,[data-cursor-link]") && glowRef.current)
        glowRef.current.classList.add("is-link");
    }
    function onOut(e: MouseEvent) {
      if ((e.target as Element).closest("a,button,[data-cursor-link]") && glowRef.current)
        glowRef.current.classList.remove("is-link");
    }

    window.addEventListener("mousemove", move, { passive: true });
    document.addEventListener("mouseover", onOver);
    document.addEventListener("mouseout", onOut);
    raf = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener("mousemove", move);
      document.removeEventListener("mouseover", onOver);
      document.removeEventListener("mouseout", onOut);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <>
      <div ref={glowRef} className="pf-cursor-glow" style={{ transform: "translateX(-100px) translateY(-100px)" }} />
      <div ref={scopeRef} className="pf-cursor-scope" style={{ transform: "translateX(-100px) translateY(-100px)" }}>
        <span className="pf-cursor-scope-ring" />
        <span className="pf-cursor-scope-core" />
        <span className="pf-cursor-scope-line pf-cursor-scope-line-x" />
        <span className="pf-cursor-scope-line pf-cursor-scope-line-y" />
        <span className="pf-cursor-blade pf-cursor-blade-a" />
        <span className="pf-cursor-blade pf-cursor-blade-b" />
      </div>
      <div ref={dotRef} className="pf-cursor-dot" style={{ transform: "translateX(-100px) translateY(-100px)" }} />
    </>
  );
}

// TODO(avinash): paste your Web3Forms access key from https://web3forms.com (free, ties to your email).
const WEB3FORMS_ACCESS_KEY = "YOUR_WEB3FORMS_ACCESS_KEY";

const PROJECT_TYPES = ["SaaS Product", "Website / Landing Page", "Web App", "Mobile App (Android / iOS)", "E-Commerce", "Other"];
const BUDGETS = ["₹50k — ₹1L", "₹1L — ₹3L", "₹3L+", "Not sure yet"];
const TIMELINES = ["2 weeks", "1 month", "2—3 months", "Flexible"];

function ContactForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    setStatus("sending");
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: WEB3FORMS_ACCESS_KEY,
          subject: `Portfolio inquiry — ${data.project_type}`,
          from_name: "avinashthakur.com",
          ...data,
        }),
      });
      const json = await res.json();
      if (json.success) { setStatus("sent"); form.reset(); }
      else setStatus("error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <form className="pf-contact-form" data-reveal="true" onSubmit={onSubmit}>
      <div className="pf-contact-form-head">
        <span>PROJECT INQUIRY</span>
        <span>RESPONSE WITHIN 24H</span>
      </div>
      <div className="pf-contact-form-grid">
        <label className="pf-field">
          <span>Name</span>
          <input name="name" type="text" placeholder="Your name" required data-cursor-link />
        </label>
        <label className="pf-field">
          <span>Email</span>
          <input name="email" type="email" placeholder="you@company.com" required data-cursor-link />
        </label>
        <label className="pf-field">
          <span>Project Type</span>
          <select name="project_type" required data-cursor-link defaultValue="">
            <option value="" disabled>Select…</option>
            {PROJECT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="pf-field">
          <span>Budget</span>
          <select name="budget" required data-cursor-link defaultValue="">
            <option value="" disabled>Select…</option>
            {BUDGETS.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
        <label className="pf-field">
          <span>Timeline</span>
          <select name="timeline" required data-cursor-link defaultValue="">
            <option value="" disabled>Select…</option>
            {TIMELINES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="pf-field pf-field-full">
          <span>Project Description</span>
          <textarea name="message" rows={4} placeholder="What are we building?" required data-cursor-link />
        </label>
      </div>
      <div className="pf-contact-form-foot">
        <button type="submit" className="pf-contact-form-submit" disabled={status === "sending"} data-cursor-link>
          <Send size={14} aria-hidden="true" />
          <span>{status === "sending" ? "TRANSMITTING…" : "SEND INQUIRY"}</span>
        </button>
        {status === "sent" && <span className="pf-contact-form-status is-ok">SIGNAL RECEIVED — I'LL REPLY WITHIN 24H.</span>}
        {status === "error" && <span className="pf-contact-form-status is-err">TRANSMISSION FAILED — EMAIL ME INSTEAD.</span>}
      </div>
    </form>
  );
}

export function Portfolio() {
  const [ready, setReady] = useState(false);
  const [activeChapter, setActiveChapter] = useState("hero");
  const navLinksRef = useRef<HTMLDivElement>(null);
  const navProgressRef = useRef<HTMLSpanElement>(null);
  const heroWordRef = useRef<HTMLHeadingElement>(null);
  const heroSubRef = useRef<HTMLParagraphElement>(null);
  const onPreloaderDone = useCallback(() => setReady(true), []);
  const [ghStats, setGhStats] = useState<{ repos: number; followers: number; stars: number; forks: number; privateRepos: number | null } | null>(null);
  const shipped = ghStats?.repos ?? SHIPPED_FALLBACK;
  usePageMeta({
    title: "Avinash Thakur — Full-Stack Developer & SaaS Builder",
    description: `Avinash Thakur — full-stack developer, SaaS builder, and Android & iOS app developer from Gurugram, India. ${shipped}+ websites shipped, now building multi-tenant SaaS products on Next.js, Supabase, and Razorpay. B.Tech AI/ML @ SAITM.`,
    path: "/",
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [userRes, reposRes, meRes] = await Promise.all([
          fetch(`/api/gh/users/${GH_USER}`),
          fetch(`/api/gh/users/${GH_USER}/repos?per_page=100&sort=updated`),
          fetch(`/api/gh/user`).catch(() => null),
        ]);
        const user = await userRes.json();
        const repos: Repo[] = await reposRes.json();
        // Private counts are only exposed on the authenticated /user endpoint, so they
        // appear only when GITHUB_TOKEN belongs to GH_USER and has repo scope.
        let privateRepos: number | null = null;
        if (meRes?.ok) {
          const me = await meRes.json();
          if (me?.login?.toLowerCase() === GH_USER.toLowerCase() && typeof me.total_private_repos === "number") {
            privateRepos = me.total_private_repos;
          }
        }
        if (cancelled) return;
        const owned = Array.isArray(repos) ? repos.filter((r) => !r.fork && !r.archived && !r.private) : [];
        const stars = owned.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);
        const forks = owned.reduce((sum, r) => sum + (r.forks_count || 0), 0);
        setGhStats({
          repos: typeof user?.public_repos === "number" ? user.public_repos : owned.length,
          followers: typeof user?.followers === "number" ? user.followers : 0,
          stars,
          forks,
          privateRepos,
        });
      } catch {
        // leave null; Numbers section falls back to a loading placeholder.
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const word = heroWordRef.current;
    const sub = heroSubRef.current;
    if (word) {
      requestAnimationFrame(() => {
        word.style.transition = "opacity 1s cubic-bezier(0.16,1,0.3,1), transform 1s cubic-bezier(0.16,1,0.3,1)";
        word.style.opacity = "1";
        word.style.transform = "none";
      });
    }
    if (sub) {
      setTimeout(() => {
        sub.style.transition = "opacity 0.9s cubic-bezier(0.16,1,0.3,1) 0.18s, transform 0.9s cubic-bezier(0.16,1,0.3,1) 0.18s";
        sub.style.opacity = "1";
        sub.style.transform = "none";
      }, 60);
    }
  }, [ready]);

  useEffect(() => {
    if (!ready) return;

    let rafScheduled = false;
    function updateProgress() {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
      if (navProgressRef.current) navProgressRef.current.style.width = pct + "%";
    }
    function onScroll() {
      if (rafScheduled) return;
      rafScheduled = true;
      requestAnimationFrame(() => {
        updateProgress();
        rafScheduled = false;
      });
    }
    function onAnchorClick(e: MouseEvent) {
      const a = (e.target as Element).closest("a[href^='#']") as HTMLAnchorElement | null;
      if (!a) return;
      const id = a.getAttribute("href")!.slice(1);
      if (!id) return;
      const el = document.getElementById(id);
      if (!el) return;
      e.preventDefault();
      const top = el.getBoundingClientRect().top + window.scrollY - 60;
      window.scrollTo({ top, behavior: "smooth" });
    }

    updateProgress();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("click", onAnchorClick);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onAnchorClick);
    };
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    const sections = document.querySelectorAll("[data-chapter]");
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActiveChapter((e.target as HTMLElement).dataset.chapter || "");
        });
      },
      { threshold: 0.25 }
    );
    sections.forEach((s) => obs.observe(s));
    return () => obs.disconnect();
  }, [ready]);

  useEffect(() => {
    const container = navLinksRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLAnchorElement>("a.is-active");
    if (!active) return;
    const cRect = container.getBoundingClientRect();
    const aRect = active.getBoundingClientRect();
    const offset = aRect.left - cRect.left - (cRect.width / 2 - aRect.width / 2);
    container.scrollTo({ left: container.scrollLeft + offset, behavior: "smooth" });
  }, [activeChapter]);

  useEffect(() => {
    if (!ready) return;
    const els = Array.from(document.querySelectorAll("[data-reveal]"));
    els.forEach((el) => {
      const parent = el.parentElement;
      if (!parent) return;
      const siblings = Array.from(parent.querySelectorAll(":scope > [data-reveal]"));
      const idx = siblings.indexOf(el as Element);
      const existing = parseFloat((el as HTMLElement).style.transitionDelay || "0") * 1000;
      if (idx > 0 && existing === 0) {
        (el as HTMLElement).style.transitionDelay = `${idx * 0.12}s`;
      }
    });
    const obs = new IntersectionObserver(
      (entries) => { entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add("is-visible"); }); },
      { threshold: 0.1 }
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [ready]);

  // Repos and followers always show (with a placeholder while loading). Stars,
  // forks and private repos appear only once loaded and above zero.
  const optionalMetric = (id: string, label: string, n: number | null | undefined) =>
    typeof n === "number" && n > 0 ? [{ id, label, value: String(n) }] : [];
  const metrics = [
    { id: "repos", label: "Public GitHub Repos", value: ghStats ? String(ghStats.repos) : "—" },
    { id: "followers", label: "GitHub Followers", value: ghStats ? String(ghStats.followers) : "—" },
    ...optionalMetric("stars", "Total Stars Earned", ghStats?.stars),
    ...(ghStats?.privateRepos != null
      ? optionalMetric("private", "Private Repos", ghStats.privateRepos)
      : optionalMetric("forks", "Total Forks", ghStats?.forks)),
  ];

  const chapters = [
    { id: "hero", label: "Hero" },
    { id: "about", label: "About" },
    { id: "numbers", label: "Numbers" },
    { id: "projects", label: "Projects" },
    { id: "work", label: "Shipped" },
    { id: "journey", label: "Journey" },
    { id: "skills", label: "Skills" },
    { id: "contact", label: "Contact" },
  ];

  return (
    <div className="pf-root">
      <Preloader onDone={onPreloaderDone} />
      <Cursor />

      <nav className={`pf-chapter-nav${ready ? " is-ready" : ""}`} aria-label="Chapter navigation">
        <a href="#hero" className="pf-chapter-nav-brand" data-cursor-link>
          <img src="/nobg.png" alt="Avinash Thakur" />
          <span>avinash</span>
        </a>
        <div className="pf-chapter-nav-links" ref={navLinksRef}>
          {chapters.map((c, i) => (
            <a
              key={c.id}
              href={`#${c.id}`}
              className={activeChapter === c.id ? "is-active" : ""}
              data-cursor-link
            >
              <span>{String(i).padStart(2, "0")}</span>
              <span>{c.label}</span>
            </a>
          ))}
        </div>
        <a
          href="https://github.com/git-nash-init"
          target="_blank"
          rel="noreferrer"
          className="pf-chapter-nav-cta"
          data-cursor-link
        >
          <Github size={12} aria-hidden="true" />
          <span>GitHub</span>
        </a>
        <span
          ref={navProgressRef}
          className="pf-chapter-nav-progress"
          aria-hidden="true"
        />
      </nav>

      <div className={`pf-shell${ready ? " is-ready" : ""}`}>
        <div className="pf-noise-overlay" />
        <div className="pf-command-grid" />

        <section id="hero" data-chapter="hero" className="pf-hero">
          <div className="pf-hero-kicker" data-reveal="true">
            <span>Avinash Thakur</span>
            <span>Gurugram, India</span>
            <span>git-nash-init</span>
          </div>
          <div className="pf-hero-layout">
            <div className="pf-hero-copy">
              <h1
                ref={heroWordRef}
                className="pf-hero-word"
                style={{ opacity: 0, transform: "translateY(80px) rotateX(16deg)" }}
              >
                avinash
              </h1>
              <p
                ref={heroSubRef}
                className="pf-hero-subtitle"
                style={{ opacity: 0, transform: "translateY(30px)" }}
              >
                Full-Stack Dev <span aria-hidden="true">.</span> Android &amp; iOS Apps <span aria-hidden="true">.</span> SaaS Builder <span aria-hidden="true">.</span> AI/ML Undergrad <span aria-hidden="true">.</span> Freelancer
              </p>
            </div>
            <div className="pf-hero-visual" data-reveal="true">
              <div className="pf-portrait-frame">
                <img
                  className="pf-portrait-photo"
                  src="/avinash-hero.webp"
                  alt="Avinash Thakur in a cream suit"
                  width={900}
                  height={1600}
                  loading="eager"
                  decoding="async"
                />
                <div className="pf-portrait-tint" aria-hidden="true" />
                <div className="pf-portrait-bg" />
                <div className="pf-portrait-readout">
                  <span>{shippedLabel(shipped)}</span>
                  <span>WEB · ANDROID · iOS</span>
                </div>
              </div>
            </div>
          </div>
          <div className="pf-marquee" aria-hidden="true">
            <div className="pf-marquee-track">
              {marqueeItems(shipped).map((s, i) => <span key={i}>{s}</span>)}
            </div>
          </div>
        </section>

        <section id="about" data-chapter="about" className="pf-chapter pf-about-section">
          <div className="pf-section-shell">
            <p className="pf-chapter-label" data-reveal="true">01 / About</p>
            <div className="pf-about-grid">
              <h2 data-reveal="true">I SHIP PRODUCTS THAT PAY FOR THEMSELVES.</h2>
              <div className="pf-about-copy" data-reveal="true">
                <p>I'm Avinash Thakur — a full-stack developer and SaaS builder based in Gurugram, India. I ship websites, web apps, and mobile apps for both Android and iOS for paying clients, and turn the best of them into multi-tenant SaaS products.</p>
                <p>My work spans EdTech and fintech platforms, gym and community products, and B2B ordering systems — built on Next.js, React, Supabase, Firebase, and Razorpay. Currently pursuing a B.Tech in AI/ML at SAITM (2028) while freelancing full-time.</p>
              </div>
            </div>
            <Terminal lines={terminalLines(shipped)} />
          </div>
        </section>

        <section id="numbers" data-chapter="numbers" className="pf-chapter pf-numbers-section">
          <div className="pf-section-shell">
            <p className="pf-chapter-label" data-reveal="true">02 / Numbers</p>
            <div className="pf-metrics-grid" style={{ "--metric-cols": metrics.length } as React.CSSProperties}>
              {metrics.map((m, i) => (
                <MetricCard key={`${m.id}-${m.value}`} value={m.value} label={m.label} delay={i * 100} />
              ))}
            </div>
            <p className="pf-numbers-live-tag">LIVE FROM GITHUB.COM/{GH_USER.toUpperCase()}</p>
          </div>
        </section>

        <section id="projects" data-chapter="projects" className="pf-chapter">
          <div className="pf-section-shell">
            <div className="pf-section-heading">
              <p className="pf-chapter-label" data-reveal="true">03 / Projects</p>
              <h2 data-reveal="true">Systems that feel sharp before they speak.</h2>
            </div>
            <ProjectShowcase />
            <Link href="/time-machine" className="pf-tm-teaser" data-reveal="true" data-cursor-link aria-label="Enter the Time Machine: every project on one dial, live">
              <span className="pf-tm-teaser-copy">
                <span className="pf-tm-teaser-kicker">New / Time Machine</span>
                <span className="pf-tm-teaser-title">Every project. One dial. All live.</span>
                <span className="pf-tm-teaser-text">Turn the dial through everything I have built and use each website right on the page.</span>
              </span>
              <span className="pf-tm-teaser-dial" aria-hidden="true">
                <span className="pf-tm-teaser-stop">SEP '24</span>
                <span className="pf-tm-teaser-stop">OCT '25</span>
                <span className="pf-tm-teaser-stop is-lit">NOW</span>
                <span className="pf-tm-teaser-stop">NEXT</span>
              </span>
              <span className="pf-tm-teaser-go">
                <span>Enter the Time Machine</span>
                <ArrowRight size={16} />
              </span>
            </Link>
            <div className="pf-projects-cta" data-reveal="true">
              <Link href="/projects" className="pf-projects-cta-btn" data-cursor-link>
                <span>See All Projects</span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>

        <section id="work" data-chapter="work" className="pf-chapter pf-about-section">
          <div className="pf-section-shell">
            <p className="pf-chapter-label" data-reveal="true">04 / Shipped Work</p>
            <h2 data-reveal="true">PRODUCTS IN THE WILD.</h2>
            <div className="pf-oss-grid">
              {SHIPPED.map((w, i) => (
                <a
                  key={i}
                  href={w.url}
                  target="_blank"
                  rel="noreferrer"
                  className="pf-oss-card"
                  data-reveal="true"
                  data-cursor-link
                >
                  <div className="pf-oss-header">
                    <span className="pf-oss-project">{w.project}</span>
                    <span className="pf-oss-badge">{w.status}</span>
                  </div>
                  <p className="pf-oss-desc">{w.desc}</p>
                  <div className="pf-oss-footer">
                    <span className="pf-oss-pr">{w.stack}</span>
                    <ExternalLink size={14} />
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section id="journey" data-chapter="journey" className="pf-chapter pf-journey-section">
          <div className="pf-section-shell">
            <div className="pf-section-heading">
              <p className="pf-chapter-label" data-reveal="true">05 / Journey</p>
              <h2 data-reveal="true">EDUCATION &amp; WORK — TRAJECTORY ON RECORD.</h2>
            </div>
            <JourneyTimeline shipped={shipped} />
          </div>
        </section>

        <section id="skills" data-chapter="skills" className="pf-chapter pf-skills-section">
          <div className="pf-section-shell">
            <p className="pf-chapter-label" data-reveal="true">06 / Skills</p>
            <div className="pf-skill-layout">
              <h2 data-reveal="true">Tools sharpened for shipping SaaS, end to end.</h2>
              <LanguageStats />
            </div>
            <SkillCarousel />
          </div>
        </section>

        <section id="contact" data-chapter="contact" className="pf-contact-section">
          <div className="pf-contact-panel" data-reveal="true">
            <p className="pf-chapter-label">07 / Contact</p>
            <h2>LET'S BUILD SOMETHING TOGETHER</h2>
            <div className="pf-contact-actions">
              <a href="https://cal.com/avinashthakur" target="_blank" rel="noreferrer" className="pf-contact-book" data-cursor-link>
                <CalendarClock size={18} aria-hidden="true" />
                <span>Book a 30-min Call</span>
              </a>
              <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className="pf-contact-whatsapp" aria-label="Message me on WhatsApp" data-cursor-link>
                <svg role="img" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>
                <span>WhatsApp</span>
              </a>
              <a href={`tel:${PHONE_NUMBER}`} aria-label={`Call ${PHONE_DISPLAY}`} data-cursor-link>
                <Phone size={18} aria-hidden="true" />
                <span>{PHONE_DISPLAY}</span>
              </a>
              <a href="mailto:avinash.saitm@gmail.com" data-cursor-link>
                <Mail size={18} aria-hidden="true" />
                <span>Email</span>
              </a>
              <a href="https://github.com/git-nash-init" target="_blank" rel="noreferrer" data-cursor-link>
                <Github size={18} aria-hidden="true" />
                <span>GitHub</span>
              </a>
              <a href="https://www.linkedin.com/in/avinash-ai/" target="_blank" rel="noreferrer" data-cursor-link>
                <Linkedin size={18} aria-hidden="true" />
                <span>LinkedIn</span>
              </a>
              <a href="https://x.com/Avinash_ai" target="_blank" rel="noreferrer" data-cursor-link>
                <svg role="img" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                <span>X</span>
              </a>
              <a href="https://youtube.com/@avinashthakur" target="_blank" rel="noreferrer" data-cursor-link>
                <Youtube size={18} aria-hidden="true" />
                <span>Youtube</span>
              </a>
            </div>
            <ContactForm />
            <p className="pf-contact-username">Avinash Thakur — Gurugram, India · Open for projects</p>
            <a
              href="https://avinashthakur.vercel.app/"
              target="_blank"
              rel="noreferrer"
              className="pf-old-portfolio-link"
              data-cursor-link
            >
              View the older version of this portfolio →
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}

export default Portfolio;
