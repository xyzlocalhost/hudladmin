"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Ic } from "@/components/ui/icons";

type Line = { id: number; kind: "cmd" | "out" | "err" | "meta"; text: string };

type Props = {
  deviceId: string;
  hostname: string;
  onToast: (msg: string) => void;
};

let seq = 0;
function line(kind: Line["kind"], text: string): Line {
  seq += 1;
  return { id: seq, kind, text };
}

/**
 * Standby CMD for the owner's own enrolled device. Commands run via the
 * agent command queue (cmd.run) in cmd.exe on that machine. Open it from
 * the session controls; it stays ready while the remote view is open.
 */
export function CmdPanel({ deviceId, hostname, onToast }: Props) {
  const [lines, setLines] = useState<Line[]>([
    line("meta", `Hudl CMD — ${hostname}. Type a command and press Enter.`),
    line("meta", "Runs in cmd.exe on that machine via the Hudl agent."),
  ]);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const outRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    outRef.current?.scrollTo({ top: outRef.current.scrollHeight });
  }, [lines]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  async function run(e: FormEvent) {
    e.preventDefault();
    const command = value.trim();
    if (!command || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setValue("");
    setLines((ls) => [...ls, line("cmd", `C:\\> ${command}`)]);
    try {
      const res = await fetch(`/api/devices/${deviceId}/cmd`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "CMD failed");
      const out: Line[] = [];
      if (data.stdout) out.push(line("out", String(data.stdout).trimEnd()));
      if (data.stderr) out.push(line("err", String(data.stderr).trimEnd()));
      if (typeof data.exitCode === "number") out.push(line("meta", `[exit ${data.exitCode}]`));
      if (!out.length) out.push(line("meta", "(no output)"));
      setLines((ls) => [...ls, ...out]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "CMD failed";
      setLines((ls) => [...ls, line("err", msg)]);
      onToast(msg);
    } finally {
      busyRef.current = false;
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div className="cmd-panel" role="region" aria-label={`CMD on ${hostname}`}>
      <div className="cmd-panel-bar">
        <span>
          <b>CMD</b> · {hostname} · standby
        </span>
        <span className="cmd-meta">{busy ? "Running…" : "Ready"}</span>
      </div>
      <div className="cmd-output" ref={outRef} aria-live="polite">
        {lines.map((l) => (
          <div key={l.id} className={`cmd-${l.kind}`}>
            {l.text}
          </div>
        ))}
        {busy && <div className="cmd-meta">Running…</div>}
      </div>
      <form className="cmd-form" onSubmit={(e) => void run(e)}>
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="e.g. ipconfig — Enter to run on that machine"
          aria-label="CMD command"
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
        />
        <button className="btn primary small" type="submit" disabled={busy || !value.trim()}>
          <Ic name="terminal" sm /> Run
        </button>
      </form>
    </div>
  );
}
