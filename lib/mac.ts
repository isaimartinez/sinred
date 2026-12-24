// What is read from this Mac: the machine, and the memory of the model's process.
// Only system commands with fixed arguments, never through a shell.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mlxBaseUrl } from "./mlx.ts";
import type { Mac, ProcessMemory } from "./types.ts";

const execute = promisify(execFile);

async function run(command: string, args: string[]): Promise<string> {
  const { stdout } = await execute(command, args, { timeout: 5000 });
  return stdout.trim();
}

let cached: Promise<Mac> | null = null;

/** The machine does not change while the app runs, so it is read once. */
export function readMac(): Promise<Mac> {
  cached ??= loadMac().catch((error: unknown) => {
    cached = null;
    throw error;
  });
  return cached;
}

async function loadMac(): Promise<Mac> {
  const [chip, memory, macos, hardware] = await Promise.all([
    run("/usr/sbin/sysctl", ["-n", "machdep.cpu.brand_string"]),
    run("/usr/sbin/sysctl", ["-n", "hw.memsize"]),
    run("/usr/bin/sw_vers", ["-productVersion"]),
    run("/usr/sbin/system_profiler", ["SPHardwareDataType"]).catch(() => ""),
  ]);
  // The report also holds the serial number. Only the name leaves this function.
  const model = /Model Name: (.+)/.exec(hardware)?.[1]?.trim() ?? null;
  return {
    chip,
    memoryBytes: Number(memory),
    macos,
    model,
    hasFan: model === null ? null : !model.includes("MacBook Air"),
  };
}

/** "phys_footprint_peak: 2527 MB" to bytes. `footprint` uses base 1024. */
export function parseFootprint(output: string, field: "phys_footprint" | "phys_footprint_peak"): number | null {
  const match = new RegExp(`^\\s*${field}: ([\\d.]+) (B|KB|MB|GB)$`, "m").exec(output);
  if (!match) return null;
  const power = { B: 0, KB: 1, MB: 2, GB: 3 }[match[2] as "B" | "KB" | "MB" | "GB"];
  return Number(match[1]) * 1024 ** power;
}

/** The memory of the mlx_lm.server listening on the port, or null if there is none. */
export async function readProcessMemory(): Promise<ProcessMemory | null> {
  const port = mlxBaseUrl().port || "80";
  let pid: number;
  let rssBytes: number;
  try {
    pid = Number((await run("/usr/sbin/lsof", ["-nP", `-tiTCP:${port}`, "-sTCP:LISTEN"])).split("\n")[0]);
    const [rss = "", ...command] = (await run("/bin/ps", ["-o", "rss=,command=", "-p", String(pid)])).split(/\s+/);
    // Another program may hold the port. Its memory is not the model's.
    if (!command.join(" ").includes("mlx_lm")) return null;
    rssBytes = Number(rss) * 1024;
  } catch {
    return null;
  }
  const footprint = await run("/usr/bin/footprint", ["-p", String(pid)]).catch(() => "");
  return {
    pid,
    rssBytes,
    footprintBytes: parseFootprint(footprint, "phys_footprint"),
    footprintPeakBytes: parseFootprint(footprint, "phys_footprint_peak"),
  };
}
