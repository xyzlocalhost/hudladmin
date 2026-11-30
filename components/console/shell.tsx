"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useFleetContext } from "@/components/console/fleet-context";
import { useToast } from "@/components/console/toast-context";
import { Ic, icons } from "@/components/ui/icons";
import { navIdFromPath, titles, visibleNavItems } from "@/lib/console-nav";

type InstallLinks = {
  installPageUrl: string;
  downloadUrl: string;
  downloadUrlLite: string;
};

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const navId = navIdFromPath(pathname);
  const [t0, t1] = titles[navId] ?? titles.overview;
  const { devices, alerts, source, loading } = useFleetContext();
  const { toast, fireToast } = useToast();
  const unreadAlerts = alerts.filter((a) => a.unread).length;

  const [superAdmin, setSuperAdmin] = useState(false);
  const [links, setLinks] = useState<InstallLinks | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [accessRes, linkRes] = await Promise.all([
          fetch("/api/me/access"),
          fetch("/api/me/install-link"),
        ]);
        if (accessRes.ok) {
          const access = await accessRes.json();
          if (!cancelled) setSuperAdmin(Boolean(access.superAdmin));
          if (access.superAdmin === false && pathname.startsWith("/team")) {
            router.replace("/devices");
          }
        }
        if (linkRes.ok) {
          const link = await linkRes.json();
          if (!cancelled && link.downloadUrl) {
            setLinks({
              installPageUrl: link.installPageUrl,
              downloadUrl: link.downloadUrl,
              downloadUrlLite: link.downloadUrlLite,
            });
          }
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  const nav = visibleNavItems(superAdmin);

  async function copyText(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      fireToast(`${label} copied`);
    } catch {
      fireToast(value);
    }
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <Link href="/" className="brand">
          <div className="logo"><svg viewBox="0 0 24 24">{icons.logo}</svg></div>
          <div className="brandtext"><strong>HUDL</strong><small>YOUR FLEET</small></div>
        </Link>
        <div className="navlabel">WORKSPACE</div>
        <nav className="nav">
          {nav.map((n) => (
            <Link key={n.id} href={n.href} className={navId === n.id ? "active" : ""}>
              <Ic name={n.icon} /><span className="navtext">{n.label}</span>
              {n.id === "alerts" && unreadAlerts > 0 && <span className="navbadge">{unreadAlerts}</span>}
            </Link>
          ))}
        </nav>
        <div className="sidebottom">
          {links && (
            <div className="secure install-link-box">
              <div className="shd"><Ic name="download" sm />Installers</div>
              <p className="install-link-url" title={links.downloadUrl}>Admin: {links.downloadUrl}</p>
              <p className="install-link-url" title={links.downloadUrlLite}>Lite: {links.downloadUrlLite}</p>
              <button type="button" className="btn small" onClick={() => void copyText("Admin link", links.downloadUrl)}>
                <Ic name="copy" sm /> Copy Admin
              </button>
              <button type="button" className="btn small" onClick={() => void copyText("Lite link", links.downloadUrlLite)}>
                <Ic name="copy" sm /> Copy Lite
              </button>
              <a className="btn small" href={links.installPageUrl} target="_blank" rel="noreferrer">
                Open install guide
              </a>
            </div>
          )}
          <div className="secure">
            <div className="shd"><Ic name="shield" sm />Owner workspace</div>
            <p>Admin build = unattended remote. Lite = files only, less AV heat. Read the install guide before sharing.</p>
          </div>
          <div className="profile">
            <div className="avatar">Y</div>
            <div><strong>You</strong><small>{devices.length} devices · {source === "live" ? "live" : "demo"}</small></div>
          </div>
        </div>
      </aside>

      <main>
        <div className="top">
          <div>
            <div className="eyebrow">PERSONAL CONTROL CENTER</div>
            <h1>{t0}</h1>
            <p>{t1}</p>
          </div>
          <div className="actions">
            {links && (
              <>
                <a className="btn small" href={links.installPageUrl} target="_blank" rel="noreferrer">
                  Install guide
                </a>
                <button type="button" className="btn small" onClick={() => void copyText("Admin link", links.downloadUrl)}>
                  <Ic name="copy" sm /> Admin
                </button>
                <button type="button" className="btn small" onClick={() => void copyText("Lite link", links.downloadUrlLite)}>
                  <Ic name="copy" sm /> Lite
                </button>
              </>
            )}
            <span className={`chip ${source === "live" ? "ok" : "neutral"} livechip`}>
              {loading ? "Syncing…" : source === "live" ? "Live heartbeats" : "Mock fleet"}
            </span>
            <Link href="/alerts" className="iconbtn">
              <Ic name="bell" sm />
              {unreadAlerts > 0 && <span className="dot" />}
            </Link>
          </div>
        </div>

        {children}

        <div className="foot">Hudl · owner fleet</div>
      </main>

      <div className={toast.show ? "toast show" : "toast"}>
        <svg className="i i-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></svg>
        <span>{toast.msg}</span>
      </div>
    </div>
  );
}
