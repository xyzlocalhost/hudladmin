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
  installPageUrl: string;
  downloadUrl: string;
  downloadUrlLite: string;
  masterUrl?: string;
  masterUrlLite?: string;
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
        <EmptyState icon="clock" title="Loading installers…" body="Fetching your stamped Admin and Lite links." />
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
      <div className="installer-intro card">
        <div className="cardhead">
          <h2>Your stamped links</h2>
          <a className="btn small" href={data.installPageUrl} target="_blank" rel="noreferrer">
            Public guide
          </a>
        </div>
        <p className="team-lead">
          Same account, two EXEs. Share the <strong>public guide</strong> when you can so people read
          virus / limit notes first. Use Admin when you need unattended remote; Lite for files with
          less AV heat. Profile is baked in — Lite never starts RustDesk.
        </p>
        <p className="installer-meta">
          Key <code>{data.slug}</code>
          {data.label ? ` · ${data.label}` : ""}
          {" · "}
          {downloads}
          {data.lastDownloadedAt
            ? ` · last ${new Date(data.lastDownloadedAt).toLocaleString()}`
            : ""}
        </p>
      </div>

      <div className="install-grid console-install-grid">
        <article className="install-card warn">
          <div className="install-card-top">
            <span className="install-pill warn">Higher detection risk</span>
            <h2>Admin / Full</h2>
            <p className="install-sub">UAC once · RustDesk · boot persistence · unattended Connect</p>
          </div>
          <ul>
            <li>Windows Admin prompt once on that laptop.</li>
            <li>Sets up remote desktop automatically.</li>
            <li>Comes back after reboot via the boot task.</li>
            <li>More likely to trip Defender / SmartScreen heuristics — expected for unsigned Admin + remote + persist.</li>
          </ul>
          <div className="install-limits">
            <h3>Limits</h3>
            <ul>
              <li>Someone must approve UAC on the machine once.</li>
              <li>Unsigned builds may need “More info → Run anyway”.</li>
            </ul>
          </div>
          <code className="install-url" title={data.downloadUrl}>
            {data.downloadUrl}
          </code>
          <div className="installer-actions">
            <button type="button" className="btn primary" onClick={() => void copy("Admin link", data.downloadUrl)}>
              <Ic name="copy" sm /> Copy Admin link
            </button>
            <a className="btn" href={data.downloadUrl}>
              <Ic name="download" sm /> Download
            </a>
          </div>
        </article>

        <article className="install-card safe">
          <div className="install-card-top">
            <span className="install-pill safe">Lower detection risk</span>
            <h2>Lite</h2>
            <p className="install-sub">No UAC · enroll + files only · no RustDesk (baked)</p>
          </div>
          <ul>
            <li>Runs as a normal user — no Admin prompt.</li>
            <li>Device shows up for heartbeats and file explorer.</li>
            <li>
              Will <strong>not</strong> install RustDesk or a SYSTEM boot task
              (<code>HUDL_AGENT_PROFILE=lite</code>).
            </li>
            <li>Dashboard “Enable remote” is refused on Lite — by design.</li>
          </ul>
          <div className="install-limits">
            <h3>Limits</h3>
            <ul>
              <li>No remote screen until you run Admin once on that PC.</li>
              <li>May need a manual start after reboot (no boot task).</li>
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
              <Ic name="copy" sm /> Copy Lite link
            </button>
            <a className="btn" href={data.downloadUrlLite}>
              <Ic name="download" sm /> Download
            </a>
          </div>
        </article>
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="cardhead">
          <h2>Away-from-home flow</h2>
        </div>
        <ol className="installer-steps">
          <li>At the laptop: run <strong>Admin</strong>, approve UAC, wait until remote is ready.</li>
          <li>Leave it on (or reboot — Full comes back via the boot task).</li>
          <li>From outside: Hudl → Connect. Nobody needs to click at home.</li>
        </ol>
        <p className="team-lead" style={{ marginBottom: 0 }}>
          Prefer sharing{" "}
          <a href={data.installPageUrl} target="_blank" rel="noreferrer">
            {data.installPageUrl}
          </a>{" "}
          so people read SmartScreen / Defender notes before grabbing an EXE.
        </p>
      </div>
    </section>
  );
}
