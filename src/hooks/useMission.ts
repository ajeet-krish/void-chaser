"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { initKernel, runMission, verify, kernelStatus } from "../wasm/kernel";
import { MissionConfig, MissionResult } from "../lib/types";
import { DEFAULT_CFG, DEST_NAMES, PRESETS } from "../lib/presets";
import { playback } from "../scene/playback";
import { VERDICTS, debriefFor } from "../lib/verdict";
import { decodeConfig } from "../lib/share";

type KernelState = "idle" | "loading" | "ready" | "error";
type Phase = "boot" | "ready" | "running" | "verdict";
type VerdictView = { head: string; detail: string; state: string };

const SLIDER_MAX = 100;
const THRUST_MIN = 1500;
const THRUST_RANGE = 4500;
const PROP_MIN = 20000;
const PROP_RANGE = 180000;
const PLAYBACK_MS = 26000;
const TICK_MS = 100;
const VERIFY_PASS = [1, 1, 1, 1];

function withValue(cfg: MissionConfig, index: number, value: number): MissionConfig {
    const next: MissionConfig = [cfg[0], cfg[1], cfg[2], cfg[3], cfg[4]];
    next[index] = value;
    return next;
}

function prefersReducedMotion(): boolean {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useMission() {
    const [status, setStatus] = useState<string>("Loading flight kernel...");
    const [kernel, setKernel] = useState<KernelState>(() => kernelStatus());
    const [cfg, setCfg] = useState<MissionConfig>(DEFAULT_CFG);
    const [result, setResult] = useState<MissionResult | null>(null);
    const [phase, setPhase] = useState<Phase>("boot");
    const [playing, setPlaying] = useState(false);
    const [progress, setProgress] = useState(0);
    const [verdict, setVerdict] = useState<VerdictView | null>(null);
    const [debrief, setDebrief] = useState("");

    const resultRef = useRef<MissionResult | null>(null);
    const cfgRef = useRef<MissionConfig>(DEFAULT_CFG);

    useEffect(() => {
        cfgRef.current = cfg;
    }, [cfg]);

    useEffect(() => {
        let cancelled = false;
        const shared = decodeConfig(window.location.hash);
        if (shared) setCfg(shared);
        setPhase("ready");
        setStatus("Ready for launch");
        setKernel("loading");
        initKernel()
            .then(() => {
                if (!cancelled) setKernel("ready");
            })
            .catch(() => {
                if (!cancelled) {
                    setKernel("error");
                    setStatus("Flight kernel failed to load.");
                }
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const finalize = useCallback((res: MissionResult, config: MissionConfig) => {
        const raw = Math.round(res.summary.status);
        const index = Math.min(VERDICTS.length - 1, Math.max(0, raw));
        const view = VERDICTS[index];
        setVerdict(view);
        setDebrief(debriefFor(config[0], res.summary.status));
        setProgress(1);
        setPlaying(false);
        playback.playing = false;
        setPhase("verdict");
        setStatus("Flight complete: " + view.head);
    }, []);

    useEffect(() => {
        if (phase !== "running") return;
        const id = window.setInterval(() => {
            const p = playback.progress();
            setProgress(p);
            setPlaying(playback.playing);
            if (p >= 1) {
                window.clearInterval(id);
                const res = resultRef.current;
                if (res) finalize(res, cfgRef.current);
            }
        }, TICK_MS);
        return () => {
            window.clearInterval(id);
        };
    }, [phase, finalize]);

    const setPower = useCallback((v: number) => {
        setCfg((prev) => withValue(prev, 1, THRUST_MIN + (v / SLIDER_MAX) * THRUST_RANGE));
    }, []);

    const setFuel = useCallback((v: number) => {
        setCfg((prev) => withValue(prev, 2, PROP_MIN + (v / SLIDER_MAX) * PROP_RANGE));
    }, []);

    const setAngle = useCallback((v: number) => {
        setCfg((prev) => withValue(prev, 3, v));
    }, []);

    const setDest = useCallback((d: number) => {
        const keyByDest: Record<number, string> = { 0: "orbit", 1: "moon", 2: "mars", 3: "deep" };
        const key = keyByDest[d];
        const preset = key ? PRESETS[key] : null;
        if (preset) {
            setCfg([preset[0], preset[1], preset[2], preset[3], preset[4]]);
        } else {
            setCfg((prev) => withValue(prev, 0, d));
        }
        setStatus("Destination: " + (DEST_NAMES[d] || DEST_NAMES[0]));
    }, []);

    const applyPreset = useCallback((key: string) => {
        const preset = PRESETS[key];
        if (!preset) return;
        setCfg([preset[0], preset[1], preset[2], preset[3], preset[4]]);
        setStatus("Preset loaded: " + key);
    }, []);

    const launch = useCallback(() => {
        if (kernel !== "ready") {
            setStatus("Flight kernel is not ready yet.");
            return;
        }
        let res: MissionResult;
        try {
            res = runMission(cfg);
        } catch {
            setStatus("Launch aborted: kernel error.");
            return;
        }
        resultRef.current = res;
        setResult(res);
        playback.setRows(res.rows, PLAYBACK_MS);
        setVerdict(null);
        setDebrief("");
        setProgress(0);
        setPhase("running");
        setStatus("Launch sequence running.");
        if (prefersReducedMotion()) {
            playback.time = playback.duration;
            finalize(res, cfg);
            return;
        }
        playback.playing = true;
        setPlaying(true);
    }, [kernel, cfg, finalize]);

    const togglePlay = useCallback(() => {
        if (phase === "verdict") {
            playback.time = 0;
            playback.playing = true;
            setProgress(0);
            setPlaying(true);
            setPhase("running");
            setStatus("Launch sequence running.");
            return;
        }
        playback.playing = !playback.playing;
        setPlaying(playback.playing);
    }, [phase]);

    const seek = useCallback((fraction: number) => {
        const f = Math.min(1, Math.max(0, fraction));
        playback.time = f * playback.duration;
        setProgress(playback.progress());
    }, []);

    const verifyNow = useCallback(() => {
        const checks = verify();
        const passed =
            checks.length === VERIFY_PASS.length &&
            checks.every((value, i) => value === VERIFY_PASS[i]);
        setStatus(passed ? "All four checks passed." : "Verification is not passing yet.");
    }, []);

    return {
        status,
        kernel,
        cfg,
        result,
        phase,
        playing,
        progress,
        verdict,
        debrief,
        setPower,
        setFuel,
        setAngle,
        setDest,
        applyPreset,
        launch,
        togglePlay,
        seek,
        verifyNow,
    };
}
