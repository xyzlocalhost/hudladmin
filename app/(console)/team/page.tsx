"use client";

import Link from "next/link";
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
  downloadUrlRemote: string;
  downloadUrlPortable: string;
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
        fireToast("Teammate created — Full install link copied");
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

  return (
    <section className="view active">
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="cardhead">
          <h2>Create a customer account</h2>
          <Link className="btn small" href="/installers">
            Your installers
          </Link>
        </div>
        <p className="team-lead">
          This is your selling desk: create the customer's login here, then send them their
          email + temporary password. They sign in, open{" "}
          <strong>Installers</strong>, and generate their own Full / Remote / Portable / Lite
          links — stamped to their account, same as yours. Revoke a link any time below.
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
            {busy ? "Creating…" : "Create + copy Full link"}
          </button>
        </form>
      </div>

      {loading && members.length === 0 ? (
        <EmptyState icon="clock" title="Loading team…" body="Fetching install links." />
      ) : members.length === 0 ? (
        <EmptyState
          icon="devices"
          title="No teammates yet"
          body="Create someone above — they get stamped personal installer links for all four profiles."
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
                    Full: {m.downloadUrl}
                  </code>
                  <code className="team-url" title={m.downloadUrlRemote}>
                    Remote: {m.downloadUrlRemote}
                  </code>
                  <code className="team-url" title={m.downloadUrlPortable}>
                    Portable: {m.downloadUrlPortable}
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
                    onClick={() => void copyLink("Full link", m.downloadUrl)}
                  >
                    Full
                  </button>
                  <button
                    type="button"
                    className="btn small"
                    disabled={m.revoked}
                    onClick={() => void copyLink("Remote link", m.downloadUrlRemote)}
                  >
                    Remote
                  </button>
                  <button
                    type="button"
                    className="btn small"
                    disabled={m.revoked}
                    onClick={() => void copyLink("Portable link", m.downloadUrlPortable)}
                  >
                    Portable
                  </button>
                  <button
                    type="button"
                    className="btn small"
                    disabled={m.revoked}
                    onClick={() => void copyLink("Lite link", m.downloadUrlLite)}
                  >
                    Lite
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
