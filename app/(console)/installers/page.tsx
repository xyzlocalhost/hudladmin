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
  downloadUrlLite: string;
};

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
          body="Creating your personal Admin and Lite download links."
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
          Two builds, same account. Links below are <strong>yours only</strong> — stamped so
          devices enroll under you (whether you are admin or not). Profile is baked into the EXE:
          Lite never starts RustDesk.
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

      <div className="install-grid console-install-grid">
        <article className="install-card warn">
          <div className="install-card-top">
            <span className="install-pill warn">Higher detection risk</span>
            <h2>Admin / Full</h2>
            <p className="install-sub">Unattended remote desktop + survives reboot</p>
          </div>
          <ul>
            <li>Windows shows <strong>UAC (Admin)</strong> once when you run it.</li>
            <li>Installs/configures remote desktop (RustDesk) automatically.</li>
            <li>Registers a boot task so the agent comes back after reboot.</li>
            <li>
              After this one setup on the laptop, you can <strong>Connect from anywhere</strong>
              with nobody clicking at home.
            </li>
            <li>
              More likely to be flagged as <strong>“virus / potentially unwanted”</strong> by
              Defender/SmartScreen (Admin + silent remote + persistence). Heuristic noise — not
              proof of malware. Prefer a signed build when you have a cert.
            </li>
          </ul>
          <div className="install-limits">
            <h3>Limits</h3>
            <ul>
              <li>Someone must approve UAC <em>on that laptop</em> once.</li>
              <li>Unsigned builds may need “More info → Run anyway”.</li>
              <li>Corporate PCs with hard AV policies may still block it.</li>
            </ul>
          </div>
          <code className="install-url" title={data.downloadUrl}>
            {data.downloadUrl}
          </code>
          <div className="installer-actions">
            <button
              type="button"
              className="btn primary"
              onClick={() => void copy("Admin link", data.downloadUrl)}
            >
              <Ic name="copy" sm /> Copy your Admin link
            </button>
            <a className="btn" href={data.downloadUrl}>
              <Ic name="download" sm /> Download Admin
            </a>
          </div>
        </article>

        <article className="install-card safe">
          <div className="install-card-top">
            <span className="install-pill safe">Lower detection risk</span>
            <h2>Lite</h2>
            <p className="install-sub">Enroll + file explorer only — no Admin prompt</p>
          </div>
          <ul>
            <li>
              <strong>No UAC</strong> — runs as the normal user.
            </li>
            <li>Registers the device and keeps heartbeats / file tools working.</li>
            <li>
              <strong>Does not</strong> install RustDesk or a SYSTEM boot task (baked{" "}
              <code>HUDL_AGENT_PROFILE=lite</code> — not guessed at runtime).
            </li>
            <li>Better when AV is noisy or you only need files for now.</li>
          </ul>
          <div className="install-limits">
            <h3>Limits</h3>
            <ul>
              <li>No remote screen until you later run the <strong>Admin</strong> installer once.</li>
              <li>Dashboard “Enable remote” refuses on Lite — by design.</li>
              <li>After reboot, someone may need to start Lite again (no boot task).</li>
              <li>Still not immune to Defender; just less “PUA-shaped” than Full.</li>
            </ul>
          </div>
          <code className="install-url" title={data.downloadUrlLite}>
            {data.downloadUrlLite}
          </code>
          <div className="installer-actions">
            <button
              type="button"
              className="btn primary"
              onClick={() => void copy("Lite link", data.downloadUrlLite)}
            >
              <Ic name="copy" sm /> Copy your Lite link
            </button>
            <a className="btn" href={data.downloadUrlLite}>
              <Ic name="download" sm /> Download Lite
            </a>
          </div>
        </article>
      </div>

      <div className="card installer-section">
        <div className="cardhead">
          <h2>Away-from-home flow</h2>
        </div>
        <ol className="installer-steps">
          <li>At the laptop: run <strong>Admin / Full</strong>, approve UAC, wait until remote is ready.</li>
          <li>Leave the laptop on (or reboot — Full comes back via the boot task).</li>
          <li>From outside: Hudl → Connect. No one needs to click at home.</li>
        </ol>
        <p className="team-lead" style={{ marginBottom: 0 }}>
          Use <strong>Lite</strong> only when you accept “files now, remote later” and will run
          Admin once before you need unattended screen share.
        </p>
      </div>

      <div className="card installer-section">
        <div className="cardhead">
          <h2>Why two builds (not auto-detect)</h2>
        </div>
        <p className="team-lead" style={{ marginBottom: 0 }}>
          Profile is baked at build time (<code>HUDL_AGENT_PROFILE=full|lite</code>). We do{" "}
          <strong>not</strong> guess “am I admin?” at runtime — that caused glitches and half-installed
          remotes. Lite never starts RustDesk; Full always does the Admin path. Need remote later?
          Run your Admin link on that same machine once.
        </p>
      </div>

      <div className="card installer-section">
        <div className="cardhead">
          <h2>SmartScreen / Defender</h2>
        </div>
        <ul className="installer-bullets">
          <li>
            Unsigned EXEs often show <strong>“Windows protected your PC”</strong> — More info → Run
            anyway. Expected for new publishers, not confirmation of malware.
          </li>
          <li>
            Defender may quarantine Full more often (Admin + remote + persistence look like PUA).
            Lite is softer but not guaranteed clean on every AV.
          </li>
          <li>
            A code-signing cert (when you have one) reduces SmartScreen friction; re-publish signed
            binaries — your personal links stay the same.
          </li>
        </ul>
      </div>
    </section>
  );
}
