/**
 * Enterprise out-of-band (OOB) capability detection.
 *
 * Open mind: we never assume a machine lacks OOB. The agent reports its
 * hardware identity (manufacturer / model / CPU); the server derives
 * whether built-in out-of-band management is available on that system.
 * AMD-only machines can still have DASH; Intel vPro/AMT is the common path.
 * Hardware reports NONE when the agent has not reported identity yet —
 * the UI must say so honestly instead of guessing.
 */

export type OobVerdict = {
  available: boolean;
  method: string;
  detail: string;
};

const INTEL_VPRO_CPU = /\b(v[a-z]?\s*pro\b|core\s+(i[3579]|ultra)\s+\d{4,5}\s*[a-z]{0,3}\sp\b|core\s+(i[3579]|ultra)\s+\d{4,5}\s*v\b)/i;
const BUSINESS_MODEL = /(elitebook|probook|thinkpad\s*(t|x|p|l|e)|precision|latitude|optiplex|workstation|zbook|mobile workstation|elitedesk|prodesk)/i;
const CONSUMER_MODEL = /(pavilion|envy|omen|victus|yoga|ideapad|inspiron|vostro|surface\s*(laptop|go|pro\s*\d)|thinkpad\s*(s|sl))/i;

export function detectOob(input: {
  manufacturer?: string | null;
  model?: string | null;
  cpuModel?: string | null;
}): OobVerdict | null {
  const cpu = (input.cpuModel ?? "").trim();
  const model = (input.model ?? "").trim();
  const maker = (input.manufacturer ?? "").trim();
  if (!cpu && !model && !maker) return null;

  const intelCpu = /intel/i.test(cpu);
  const amdCpu = /amd|ryzen/i.test(cpu);
  const vproCpu = INTEL_VPRO_CPU.test(cpu);
  const business = BUSINESS_MODEL.test(model) || BUSINESS_MODEL.test(maker);
  const consumer = CONSUMER_MODEL.test(model);

  if (intelCpu && vproCpu && !consumer) {
    return {
      available: true,
      method: "Intel AMT / vPro KVM",
      detail: `${cpu} reports Intel vPro — built-in out-of-band KVM should be available when AMT is provisioned in firmware.`,
    };
  }
  if ((intelCpu || amdCpu) && business) {
    return {
      available: true,
      method: amdCpu ? "AMD DASH / vPro-class" : "Intel AMT capable platform",
      detail: `${maker || "Business platform"} ${model} is a business line with out-of-band management support — enable it in firmware.`,
    };
  }
  return {
    available: false,
    method: "None detected",
    detail:
      (cpu || model || maker) +
      " — no built-in AMT/vPro/DASH signal detected. Use an external KVM-over-IP (JetKVM/PiKVM) for dead-OS recovery.",
  };
}

export function oobBadgeLabel(oobAvailable: boolean | null | undefined): string | null {
  if (oobAvailable === true) return "OOB available";
  if (oobAvailable === false) return "No built-in OOB";
  return null;
}
