"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useFleetContext } from "@/components/console/fleet-context";
import { useToast } from "@/components/console/toast-context";
import { Ic, icons } from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { navIdFromPath, titles, visibleNavItems } from "@/lib/console-nav";

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const navId = navIdFromPath(pathname);
  const [t0, t1] = titles[navId] ?? titles.overview;
  const { devices, alerts, source, loading } = useFleetContext();
  const { toast } = useToast();
  const unreadAlerts = alerts.filter((a) => a.unread).length;

  const [superAdmin, setSuperAdmin] = useState(false);
  const [me, setMe] = useState<{ displayName: string | null; email: string | null }>({ displayName: null, email: null });
  const [loggingOut, setLoggingOut] = useState(false);

  async function onLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      if (isSupabaseConfigured()) {
        await createClient().auth.signOut();
      }
    } catch {
      /* still leave the console */
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const accessRes = await fetch("/api/me/access");
        if (accessRes.ok) {
          const access = await accessRes.json();
          if (!cancelled) {
            setSuperAdmin(Boolean(access.superAdmin));
            setMe({ displayName: access.displayName ?? null, email: access.email ?? null });
          }
          if (access.superAdmin === false && pathname.startsWith("/team")) {
            router.replace("/devices");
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
          <div className="secure">
            <div className="shd"><Ic name="shield" sm />Owner workspace</div>
            <p>Open Installers for your personal Admin and Lite download links.</p>
          </div>
          <div className="profile">
            <div className="avatar">{(me.displayName || me.email || "Y").slice(0, 1).toUpperCase()}</div>
            <div className="profile-meta">
              <strong>{me.displayName || "You"}</strong>
              <small>{me.email || `${devices.length} devices · ${source === "live" ? "live" : "demo"}`}</small>
            </div>
            <button type="button" className="btn small logout-btn iconbtn" onClick={() => void onLogout()} disabled={loggingOut} title={loggingOut ? "Logging out…" : "Log out"} aria-label={loggingOut ? "Logging out…" : "Log out"}>
              <Ic name="logout" sm />
            </button>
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
