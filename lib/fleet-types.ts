export type DeviceStatus = "online" | "stale" | "offline";

export type AgentSetupStepStatus = "pending" | "active" | "done" | "error" | "skipped";

export type AgentSetupStep = {
  id: string;
  label: string;
  status: AgentSetupStepStatus;
  at?: string | null;
};

export type AgentSetup = {
  phase: string;
  detail: string;
  error?: string | null;
  updated_at?: string;
  steps: AgentSetupStep[];
};

export type Device = {
  id: string;
  name: string;
  hostname: string;
  os: string;
  icon: string;
  status: DeviceStatus;
  role: string;
  cpu: number | null;
  ramUsedGb: number | null;
  ramTotalGb: number | null;
  battery: number | null;
  uptime: string;
  pingMs: number | null;
  lastSeen: string;
  agentVersion: string;
  lanIp: string;
  rustdeskId?: string | null;
  /** Unattended password — owner-only; used for one-click Connect deep links. */
  rustdeskPassword?: string | null;
  /** Live first-run / EXE setup timeline from the agent. */
  setup?: AgentSetup | null;
  agentProfile?: string | null;
  /** Real probe from agent heartbeat (scheduled task + binary). */
  persistenceEnabled?: boolean | null;
  persistenceMethod?: string | null;
  persistenceDetail?: string | null;
  persistenceCheckedAt?: string | null;
  /** Hardware identity reported by the agent (open-mind capability detection). */
  manufacturer?: string | null;
  model?: string | null;
  cpuModel?: string | null;
  /** Derived server-side from reported hardware. null = not reported yet. */
  oobAvailable?: boolean | null;
  oobMethod?: string | null;
  oobDetail?: string | null;
  oobCheckedAt?: string | null;
};

export type AlertKind =
  | "online"
  | "offline"
  | "stale"
  | "battery"
  | "session"
  | "disk"
  | "agent"
  | "vault"
  | "connect";

export type AlertItem = {
  id: string;
  kind: AlertKind;
  title: string;
  body: string;
  time: string;
  deviceId?: string;
  unread?: boolean;
};

export type ActivityKind = "session" | "agent" | "vault" | "files" | "system";

export type ActivityItem = {
  id: string;
  kind: ActivityKind;
  icon: string;
  title: string;
  detail: string;
  deviceId?: string;
  time: string;
};

export type DbDevice = {
  id: string;
  name: string;
  hostname: string;
  os: string | null;
  agent_version: string | null;
  lan_ip: string | null;
  status: DeviceStatus;
  last_seen_at: string | null;
  rustdesk_id: string | null;
  rustdesk_password: string | null;
  cpu: number | null;
  ram_used_gb: number | null;
  ram_total_gb: number | null;
  battery: number | null;
  ping_ms: number | null;
  uptime_seconds: number | null;
  role: string | null;
  agent_setup?: AgentSetup | null;
  agent_profile?: string | null;
  persistence_enabled?: boolean | null;
  persistence_method?: string | null;
  persistence_detail?: string | null;
  persistence_checked_at?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  cpu_model?: string | null;
  oob_available?: boolean | null;
  oob_method?: string | null;
  oob_detail?: string | null;
  oob_checked_at?: string | null;
};
