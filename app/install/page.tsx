import Link from "next/link";

const ORIGIN = "https://hudladmin.vercel.app";

export const metadata = {
  title: "Hudl installers — Admin vs Lite",
  description: "Choose the Admin or Lite NDASign installer and understand limits before you run it.",
};

export default function InstallPage() {
  return (
    <main className="install-page">
      <header className="install-hero">
        <p className="install-eyebrow">HUDL · INSTALLERS</p>
        <h1>Pick the right installer</h1>
        <p>
          Two builds, same enroll account. Choose based on whether you need unattended remote
          desktop later, or only files with less Windows friction.
        </p>
        <p className="install-note">
          Prefer sharing this page (<code>{ORIGIN}/install</code>) instead of a raw .exe link so
          people read the limits first.
        </p>
      </header>

      <section className="install-grid">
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
              (restaurant, phone) with nobody clicking at home.
            </li>
            <li>
              More likely to be flagged as <strong>“virus / potentially unwanted”</strong> by
              Defender/SmartScreen because of Admin + silent remote install + persistence — that is
              heuristic noise, not proof of malware. Prefer a code-signed build when you have a cert.
            </li>
          </ul>
          <div className="install-limits">
            <h3>Limits</h3>
            <ul>
              <li>Someone must approve UAC <em>on that laptop</em> once.</li>
              <li>Unsigned builds may be blocked until “More info → Run anyway”.</li>
              <li>Corporate PCs with hard AV policies may still block it.</li>
            </ul>
          </div>
          <a className="install-cta primary" href={`${ORIGIN}/get`}>
            Download Admin installer
          </a>
          <code className="install-url">{ORIGIN}/get</code>
        </article>

        <article className="install-card safe">
          <div className="install-card-top">
            <span className="install-pill safe">Lower detection risk</span>
            <h2>Lite</h2>
            <p className="install-sub">Enroll + file explorer only — no Admin prompt</p>
          </div>
          <ul>
            <li><strong>No UAC</strong> — runs as the normal user.</li>
            <li>Registers the device and keeps heartbeats / file tools working.</li>
            <li>
              <strong>Does not</strong> install RustDesk, does not create a SYSTEM boot task
              (baked as <code>HUDL_AGENT_PROFILE=lite</code> — not guessed at runtime).
            </li>
            <li>Better when AV is noisy or you only need files for now.</li>
          </ul>
          <div className="install-limits">
            <h3>Limits</h3>
            <ul>
              <li>No remote screen until you later run the <strong>Admin</strong> installer once.</li>
              <li>Dashboard “Enable remote” will refuse on a Lite agent — by design.</li>
              <li>If the PC reboots, someone may need to start Lite again (no boot task).</li>
              <li>Still not immune to Defender; just less “PUA-shaped” than Full.</li>
            </ul>
          </div>
          <a className="install-cta" href={`${ORIGIN}/get/lite`}>
            Download Lite installer
          </a>
          <code className="install-url">{ORIGIN}/get/lite</code>
        </article>
      </section>

      <section className="install-section">
        <h2>Personalized links</h2>
        <p>
          From the Hudl console, each account gets stamped links (same EXE + their enroll key inside):
        </p>
        <ul>
          <li>
            Admin: <code>{ORIGIN}/get/&lt;slug&gt;</code>
          </li>
          <li>
            Lite: <code>{ORIGIN}/get/&lt;slug&gt;?kind=lite</code>
          </li>
        </ul>
        <p>
          Open the console → copy your install links (or open the Install page from the sidebar).
          Teammates only see their own links; Team management stays admin-only.
        </p>
      </section>

      <section className="install-section">
        <h2>Recommended flow (away-from-home)</h2>
        <ol>
          <li>At the laptop: run <strong>Admin / Full</strong>, approve UAC, wait until remote shows ready.</li>
          <li>Leave the laptop on (or let it reboot — Full comes back via the boot task).</li>
          <li>From outside: open Hudl → Connect. No one needs to click at home.</li>
        </ol>
        <p>
          Use <strong>Lite</strong> only when you accept “files now, remote later” and will run Admin
          once before you need unattended screen share.
        </p>
      </section>

      <section className="install-section">
        <h2>Why two builds (not auto-detect)</h2>
        <p>
          The profile is baked into the EXE at build time (<code>HUDL_AGENT_PROFILE=full|lite</code>).
          We do <strong>not</strong> guess “am I admin?” at runtime — that caused glitches and
          half-installed remotes. Lite never starts RustDesk; Full always does the Admin path.
          If you need remote later, run the Admin installer on that same machine once.
        </p>
      </section>

      <section className="install-section">
        <h2>SmartScreen / Defender</h2>
        <ul>
          <li>
            Unsigned EXEs often show <strong>“Windows protected your PC”</strong> — click More info →
            Run anyway. That is expected for new publishers, not a confirmation of malware.
          </li>
          <li>
            Defender may quarantine Full more often (Admin + remote install + persistence look like
            “PUA” heuristics). Lite is softer but still not guaranteed clean on every AV.
          </li>
          <li>
            A code-signing certificate (when you have one) reduces SmartScreen friction for both
            builds — see your signing notes; the download links stay the same after you re-publish
            signed binaries.
          </li>
        </ul>
      </section>

      <footer className="install-foot">
        <Link href="/login">Sign in to Hudl</Link>
        <span>·</span>
        <a href={`${ORIGIN}/get`}>Admin download</a>
        <span>·</span>
        <a href={`${ORIGIN}/get/lite`}>Lite download</a>
      </footer>
    </main>
  );
}
