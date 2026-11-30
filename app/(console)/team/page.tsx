"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/console/toast-context";
import { EmptyState } from "@/components/ui/empty-state";
import { Ic } from "@/components/ui/icons";

type MemberRow = {
  keyId: string;
  slug: string;
  label: string;
  ownerUserId: string;
  displayName: string;
  email: string | null;
  revoked: boolean;
  createdAt: string;
  downloadCount: number;
  lastDownloadedAt: string | null;
  downloadUrl: string;
  downloadUrlLite: string;
  installPageUrl?: string;
};

function formatDownloads(m: MemberRow): string {
  const n = m.downloadCount || 0;
  const base = n === 1 ? "1 download" : `${n} downloads`;
  if (!m.lastDownloadedAt) return base;
  try {
    const when = new Date(m.lastDownloadedAt).toLocaleString();
    return `${base} · last ${when}`;
  } catch {
    return base;
  }
}

export default function TeamPage() {
  const { fireToast } = useToast();
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/team/members");
      if (res.status === 403) {
        setForbidden(true);
        setMembers([]);
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load team");
      setForbidden(false);
      setMembers(data.members ?? []);
    } catch (err) {
      fireToast(err instanceof Error ? err.message : "Failed to load team");
    } finally {
      setLoading(false);
    }
  }, [fireToast]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/team/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, displayName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Create failed");
      setEmail("");
      setPassword("");
      setDisplayName("");
      await refresh();
      if (data.downloadUrl) {
        await navigator.clipboard.writeText(data.downloadUrl);
        fireToast("Teammate created — Admin install link copied");
      } else {
        fireToast("Teammate created");
      }
    } catch (err) {
      fireToast(err instanceof Error ? err.message : "Create failed");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink(label: string, url: string) {
    await navigator.clipboard.writeText(url);
    fireToast(`${label} copied`);
  }

  async function revoke(keyId: string) {
    if (!window.confirm("Revoke this install link? Stamped EXEs will stop enrolling as this user.")) {
      return;
    }
    const res = await fetch(`/api/team/keys/${keyId}/revoke`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      fireToast(data.error || "Revoke failed");
      return;
    }
    fireToast("Link revoked");
    await refresh();
  }

  if (forbidden) {
    return (
      <section className="view active">
        <EmptyState
          icon="lock"
          title="Team is for admins"
          body="Only the platform super-admin can create teammate accounts and install links."
        />
      </section>
    );
  }

  const share = members.find((m) => !m.revoked) ?? null;
  const guideUrl = share?.installPageUrl || "https://hudladmin.vercel.app/install";

  return (
    <section className="view active">
      {share && (
        <div className="team-share">
          <Ic name="download" sm />
          <div className="team-share-links">
            <code title={share.downloadUrl}>Admin: {share.downloadUrl}</code>
            <code title={share.downloadUrlLite}>Lite: {share.downloadUrlLite}</code>
          </div>
          <button
            type="button"
            className="btn small"
            onClick={() => void copyLink("Admin link", share.downloadUrl)}
          >
            <Ic name="copy" sm /> Admin
          </button>
          <button
            type="button"
            className="btn small"
            onClick={() => void copyLink("Lite link", share.downloadUrlLite)}
          >
            <Ic name="copy" sm /> Lite
          </button>
          <a className="btn small" href={guideUrl} target="_blank" rel="noreferrer">
            Guide
          </a>
        </div>
      )}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="cardhead">
          <h2>Add teammate</h2>
        </div>
        <p className="team-lead">
          Creates their Hudl login plus Admin and Lite install links (same account, different EXE
          profile). Share the install guide so they pick the right one — Admin for unattended remote,
          Lite for files with less AV heat.
        </p>
        <form onSubmit={onCreate} className="team-form">
          <label>
            <span>Display name</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Bob"
              autoComplete="off"
            />
          </label>
          <label>
            <span>Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="bob@school.edu"
              autoComplete="off"
            />
          </label>
          <label>
            <span>Temp password</span>
            <input
              type="text"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="min 8 characters"
              autoComplete="off"
            />
          </label>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? "Creating…" : "Create + copy Admin link"}
          </button>
        </form>
      </div>

      {loading && members.length === 0 ? (
        <EmptyState icon="clock" title="Loading team…" body="Fetching install links." />
      ) : members.length === 0 ? (
        <EmptyState
          icon="devices"
          title="No teammates yet"
          body="Create someone above — you’ll get Admin (/get/…) and Lite (?kind=lite) stamped links."
        />
      ) : (
        <div className="card">
          <div className="cardhead">
            <h2>Install links</h2>
            <button type="button" className="btn small" onClick={() => void refresh()}>
              <Ic name="refresh" sm /> Refresh
            </button>
          </div>
          <div className="team-table">
            {members.map((m) => (
              <div key={m.keyId} className={`team-row${m.revoked ? " dim" : ""}`}>
                <div className="team-who">
                  <strong>{m.displayName}</strong>
                  <small>{m.email || m.slug}</small>
                  <small className="team-stats">{formatDownloads(m)}</small>
                </div>
                <div className="team-urls">
                  <code className="team-url" title={m.downloadUrl}>
                    Admin: {m.downloadUrl}
                  </code>
                  <code className="team-url" title={m.downloadUrlLite}>
                    Lite: {m.downloadUrlLite}
                  </code>
                </div>
                <div className="team-acts">
                  <button
                    type="button"
                    className="btn small"
                    disabled={m.revoked}
                    onClick={() => void copyLink("Admin link", m.downloadUrl)}
                  >
                    <Ic name="copy" sm /> Admin
                  </button>
                  <button
                    type="button"
                    className="btn small"
                    disabled={m.revoked}
                    onClick={() => void copyLink("Lite link", m.downloadUrlLite)}
                  >
                    <Ic name="copy" sm /> Lite
                  </button>
                  <button
                    type="button"
                    className="btn small danger"
                    disabled={m.revoked}
                    onClick={() => void revoke(m.keyId)}
                  >
                    {m.revoked ? "Revoked" : "Revoke"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
