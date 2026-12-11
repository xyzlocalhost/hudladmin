"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/console/toast-context";
import { EmptyState } from "@/components/ui/empty-state";
import { Ic } from "@/components/ui/icons";

type InstallData = {
  slug: string;
  label?: string;
  downloadCount?: number;
  lastDownloadedAt?: string | null;
  downloadUrl: string;
  downloadUrlRemote: string;
  downloadUrlPortable: string;
  downloadUrlLite: string;
};

type Card = {
  key: string;
  title: string;
  sub: string;
  pill: string;
  pillClass: "warn" | "safe" | "neutral";
  cardClass: "warn" | "safe" | "";
  bullets: string[];
  limits: string[];
  urlKey: keyof Pick<
    InstallData,
    "downloadUrl" | "downloadUrlRemote" | "downloadUrlPortable" | "downloadUrlLite"
  >;
};

const CARDS: Card[] = [
  {
    key: "full",
    title: "Full",
    sub: "Admin on first run · RustDesk + persistence immediately",
    pill: "Highest capability",
    pillClass: "warn",
    cardClass: "warn",
    bullets: [
      "Windows asks for Admin once when you run it.",
      "Installs RustDesk and the boot task right away.",
      "Best when you are at the laptop and want unattended Connect ready now.",
    ],
    limits: [
      "Most likely to trip Defender / SmartScreen (Admin + remote + persist).",
      "Someone must approve UAC on that machine once.",
    ],
    urlKey: "downloadUrl",
  },
  {
    key: "remote",
    title: "Remote",
    sub: "No Admin at first · Enable from dashboard · Admin once for RustDesk + persistence",
    pill: "On-request + persist",
    pillClass: "neutral",
    cardClass: "",
    bullets: [
      "First run: enroll + files only (no UAC yet).",
      "When you Enable remote / Connect setup: Admin once.",
      "That Admin approval installs RustDesk and persistence together.",
      "After that, same unattended story as Full.",
    ],
    limits: [
      "Until you enable remote, there is no screen share.",
      "Someone must be at the laptop to approve UAC when you enable it.",
    ],
    urlKey: "downloadUrlRemote",
  },
  {
    key: "portable",
    title: "Portable",
    sub: "No Admin at first · Enable from dashboard · Admin once for RustDesk only",
    pill: "On-request, no persist",
    pillClass: "safe",
    cardClass: "safe",
    bullets: [
      "First run: enroll + files only.",
      "When you enable remote: Admin once for RustDesk only.",
      "Does not create the boot / persistence task.",
      "Remote works while the agent is running; after reboot, start the agent again.",
    ],
    limits: [
      "Not for leave-and-Connect-after-reboot without someone starting the agent.",
      "Dashboard still shows real persistence = off (by design).",
    ],
    urlKey: "downloadUrlPortable",
  },
  {
    key: "lite",
    title: "Lite",
    sub: "Files only · RustDesk install code stripped from the EXE",
    pill: "Lowest AV heat",
    pillClass: "safe",
    cardClass: "safe",
    bullets: [
      "No UAC, no remote desktop.",
      "Enroll, heartbeats, and file explorer only.",
      "Built without RustDesk install modules (not just skipped at runtime).",
    ],
    limits: [
      "Dashboard Enable remote is refused — download Remote/Portable/Full for screen share.",
    ],
    urlKey: "downloadUrlLite",
  },
];

export default function InstallersPage() {
  const { fireToast } = useToast();
  const [data, setData] = useState<InstallData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/me/install-link");
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Could not load install links");
        if (!cancelled) {
          setData(json);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load install links");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      fireToast(`${label} copied`);
    } catch {
      fireToast(value);
    }
  }

  if (loading && !data) {
    return (
      <section className="view active">
        <EmptyState
          icon="clock"
          title="Loading installers…"
          body="Creating your personal Full, Remote, Portable, and Lite links."
        />
      </section>
    );
  }

  if (error && !data) {
    return (
      <section className="view active">
        <EmptyState icon="alert" title="Install links unavailable" body={error} />
      </section>
    );
  }

  if (!data) return null;

  const oneLiner = `powershell -c "irm ${window.location.origin}/install.ps1?slug=${data.slug} | iex"`;

  const downloads =
    data.downloadCount === 1
      ? "1 download"
      : `${data.downloadCount ?? 0} downloads`;

  return (
    <section className="view active">
      <header className="installer-hero">
        <p className="install-eyebrow">YOUR INSTALLERS</p>
        <h2 className="installer-hero-title">Pick the right installer</h2>
        <p className="team-lead">
          Four builds, same account. Links below are <strong>yours only</strong> (stamped for your
          enroll key). Profile is baked into each EXE — not guessed at runtime. Devices report{" "}
          <strong>real persistence</strong> on each heartbeat (not assumed from setup).
        </p>
        <p className="installer-meta">
          Your key <code>{data.slug}</code>
          {data.label ? ` · ${data.label}` : ""}
          {" · "}
          {downloads}
          {data.lastDownloadedAt
            ? ` · last ${new Date(data.lastDownloadedAt).toLocaleString()}`
            : ""}
        </p>
      </header>

      <div className="install-grid console-install-grid install-grid-4">
        {CARDS.map((card) => {
          const url = data[card.urlKey];
          return (
            <article key={card.key} className={`install-card ${card.cardClass}`.trim()}>
              <div className="install-card-top">
                <span className={`install-pill ${card.pillClass}`}>{card.pill}</span>
                <h2>{card.title}</h2>
                <p className="install-sub">{card.sub}</p>
              </div>
              <ul>
                {card.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
              <div className="install-limits">
                <h3>Limits</h3>
                <ul>
                  {card.limits.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>
              <code className="install-url" title={url}>
                {url}
              </code>
              <div className="installer-actions">
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => void copy(`${card.title} link`, url)}
                >
                  <Ic name="copy" sm /> Copy {card.title}
                </button>
                <a className="btn" href={url}>
                  <Ic name="download" sm /> Download
                </a>
              </div>
            </article>
          );
        })}
      </div>

      <div className="card installer-section">
        <div className="cardhead">
          <h2>One command on your own Windows PC</h2>
        </div>
        <p className="team-lead">
          Paste this into PowerShell on the Windows machine. It approves one UAC prompt, allows
          the agent folder in Defender, downloads your stamped NDASign.exe, and runs it elevated —
          enroll, RustDesk, and persistence included. The script is plain text at{" "}
          <code>/install.ps1</code>.
        </p>
        <code className="install-url" title={oneLiner}>
          {oneLiner}
        </code>
        <div className="installer-actions">
          <button type="button" className="btn primary" onClick={() => void copy("Install command", oneLiner)}>
            <Ic name="copy" sm /> Copy command
          </button>
        </div>
      </div>

      <div className="card installer-section">
        <div className="cardhead">
          <h2>Persistence on the dashboard</h2>
        </div>
        <p className="team-lead" style={{ marginBottom: 0 }}>
          Each heartbeat probes whether the boot task and installed binary are really there.
          Device cards show <strong>Persistence on/off</strong>. If it disappears later, you get an
          alert — we do not mark persistence just because remote setup succeeded.
        </p>
      </div>
    </section>
  );
}
