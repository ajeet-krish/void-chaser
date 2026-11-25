import init, { run_mission_wasm, verify as verifyRaw } from "./launch_lab.js";
import { WASM_B64 } from "./launch_lab_b64.js";
import { MissionConfig, MissionResult } from "../lib/types";
import { parseKernelOutput } from "../lib/rows";

export type KernelStatus = "idle" | "loading" | "ready" | "error";
let status: KernelStatus = "idle";

function decodeWasm(): Uint8Array {
  const binary = atob(WASM_B64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function initKernel(): Promise<void> {
  if (status === "ready" || status === "loading") return;
  status = "loading";
  try { await init({ module_or_path: decodeWasm() }); status = "ready"; }
  catch (err) { status = "error"; throw err; }
}

export function runMission(cfg: MissionConfig): MissionResult {
  if (status !== "ready") throw new Error("kernel not ready");
  const out = run_mission_wasm(Float64Array.from(cfg));
  return parseKernelOutput(out);
}

export function verify(): number[] {
  if (status !== "ready") return [];
  return Array.from(verifyRaw());
}

export function kernelStatus(): KernelStatus { return status; }
