// Next, React
import { FC, useState } from 'react';
import pkg from '../../../package.json';

// ❌ DO NOT EDIT ANYTHING ABOVE THIS LINE

export const HomeView: FC = () => {
    return (
        <div className="flex min-h-screen flex-col bg-black text-white">
            {/* HEADER – fake Scrolly feed tabs */}
            <header className="flex items-center justify-center border-b border-white/10 py-3">
                <div className="flex items-center gap-2 rounded-full bg-white/5 px-2 py-1 text-[11px]">
                    <button className="rounded-full bg-slate-900 px-3 py-1 font-semibold text-white">
                        Feed
                    </button>
                    <button className="rounded-full px-3 py-1 text-slate-400">
                        Casino
                    </button>
                    <button className="rounded-full px-3 py-1 text-slate-400">
                        Kids
                    </button>
                </div>
            </header>

            {/* MAIN – central game area (phone frame) */}
            <main className="flex flex-1 items-center justify-center px-4 py-3">
                <div className="relative aspect-[9/16] w-full max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 shadow-[0_0_40px_rgba(56,189,248,0.35)]">
                    {/* Fake “feed card” top bar inside the phone */}
                    <div className="flex items-center justify-between px-3 py-2 text-[10px] text-slate-400">
            <span className="rounded-full bg-white/5 px-2 py-1 text-[9px] uppercase tracking-wide">
              Scrolly Game
            </span>
                        <span className="text-[9px] opacity-70">#NoCodeJam</span>
                    </div>

                    {/* The game lives INSIDE this phone frame */}
                    <div className="flex h-[calc(100%-26px)] flex-col items-center justify-start px-3 pb-3 pt-1">
                        <GameSandbox />
                    </div>
                </div>
            </main>

            {/* FOOTER – tiny version text */}
            <footer className="flex h-5 items-center justify-center border-t border-white/10 px-2 text-[9px] text-slate-500">
                <span>Scrolly · v{pkg.version}</span>
            </footer>
        </div>
    );
};

// ✅ THIS IS THE ONLY PART YOU EDIT FOR THE JAM
// Replace this entire GameSandbox component with the one AI generates.
// Keep the name `GameSandbox` and the `FC` type.

const GameSandbox: FC = () => {
    type Phase = "IDLE" | "PLAY" | "WIN" | "OVER";
    type Lane = 0 | 1 | 2;
    type Kind = "CANDY" | "BROCCOLI" | "SHIELD";

    type Obj = { id: string; kind: Kind; lane: Lane; y: number; v: number; size: number };
    type Floater = { id: string; lane: Lane; y: number; text: string; good: boolean; ttl: number };

    type Engine = {
        phase: Phase;
        lane: Lane;
        visualLane: number;
        score: number;
        lives: number;
        combo: number;
        shieldT: number;
        message: string;

        objects: Obj[];
        floaters: Floater[];

        lastT: number;
        spawnAcc: number;
        bg: number;

        fieldW: number;
        fieldH: number;
        startedMs: number;
        timeLeftMs: number;
        intervalId?: any;

        musicOn: boolean;
        sfxOn: boolean;
    };

    // ---- Tunables (stable 30s casual) ----
    const ROUND_MS = 30_000;
    const GOAL = 28;
    const MAX_LIVES = 3;

    const HUD_H = 132; // fixed: prevents layout shifts
    const CONTROLS_H = 58;
    const CONTROLS_PAD = 10;
    const SAFE_BOTTOM = CONTROLS_H + CONTROLS_PAD + 10;

    const PLAYER_SIZE = 64;

    // ---- Sounds ----
    const BGM_ID = "laneDashBgm";
    const SFX_CANDY_ID = "laneDashSfxCandy";
    const SFX_HIT_ID = "laneDashSfxHit";
    const SFX_SHIELD_ID = "laneDashSfxShield";


    // ---- Helpers ----
    const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
    const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
    const rint = (n: number) => Math.floor(Math.random() * n);
    const pickLane = (): Lane => (rint(3) as Lane);
    const getAudio = (id: string) => {
        if (typeof document === "undefined") return null;
        return document.getElementById(id) as HTMLAudioElement | null;
    };

    const playSfx = (id: string) => {
        const eng = getEngine();
        if (!eng || !eng.sfxOn) return;
        const a = getAudio(id);
        if (!a) return;

        try {
            // SFX тихіше, щоб BGM домінувала
            a.volume = 0.22; // <-- підкручуй: 0.15..0.35
            a.currentTime = 0;

            const p = a.play();
            if (p && typeof (p as any).catch === "function") (p as any).catch(() => {});
        } catch {}
    };


    const setMusicOn = (on: boolean) => {
        const eng = getEngine();
        if (!eng) return;

        eng.musicOn = on;
        const bgm = getAudio(BGM_ID);

        if (bgm) {
            bgm.volume = 0.78; // <-- підкручуй: 0.6..0.9 (головніше)
            if (on) {
                const p = bgm.play();
                if (p && typeof (p as any).catch === "function") (p as any).catch(() => {});
            } else {
                bgm.pause();
                bgm.currentTime = 0;
            }
        }

        setView(snap(eng));
    };



    // ---- Global store (no imports, no useEffect/useRef) ----
    const GLOBAL_KEY = "__SCROLLY_LANE_DASH_ENGINE__";
    const API_KEY = "__SCROLLY_LANE_DASH_API__";
    const KEY_FLAG = "__SCROLLY_LANE_DASH_KEYS_INSTALLED__";
    const MOUNT_KEY = "__SCROLLY_LANE_DASH_MOUNT__";
    const FIELD_ID = "laneDashField";

    const getEngine = (): Engine | null => (typeof globalThis === "undefined" ? null : (globalThis as any)[GLOBAL_KEY] || null);
    const setEngine = (e: Engine | null) => {
        if (typeof globalThis === "undefined") return;
        (globalThis as any)[GLOBAL_KEY] = e;
    };
    const stop = () => {
        const e = getEngine();
        if (e?.intervalId) {
            clearInterval(e.intervalId);
            e.intervalId = null;
        }
    };
    const snap = (e: Engine): Engine => ({ ...e, objects: e.objects.slice(), floaters: e.floaters.slice() });

    const measureFieldOnce = (e: Engine) => {
        if (typeof document === "undefined") return;
        const el = document.getElementById(FIELD_ID);
        if (!el) return;
        const r = el.getBoundingClientRect();
        // Ignore bogus measurements that cause "everything in a pile"
        if (r.width < 260 || r.height < 320) return;
        e.fieldW = clamp(r.width, 280, 520);
        e.fieldH = clamp(r.height, 360, 900);
    };

    const initEngine = (): Engine => ({
        phase: "IDLE",
        lane: 1,
        visualLane: 1,
        score: 0,
        lives: MAX_LIVES,
        combo: 0,
        shieldT: 0,
        message: "30 seconds. Tap lanes or use ◀/▶.",
        objects: [],
        floaters: [],
        lastT: Date.now(),
        spawnAcc: 0,
        bg: 0,
        fieldW: 320,
        fieldH: 520,
        startedMs: 0,
        timeLeftMs: ROUND_MS,
        intervalId: null,
        musicOn: false,
        sfxOn: true,
    });

    const [view, setView] = useState<Engine>(() => {
        const e = getEngine();
        return e ? snap(e) : initEngine();
    });

    const [mountId] = useState(() => uid());
    if (typeof window !== "undefined") (window as any)[MOUNT_KEY] = mountId;

    const endRound = (e: Engine, forced?: Phase) => {
        const won = e.score >= GOAL;
        e.phase = forced ? forced : won ? "WIN" : "OVER";
        e.message =
            e.phase === "WIN" ? "TIME! You hit the goal 🏆" : e.lives <= 0 ? "Broccoli KO 💥🥦" : "TIME UP! Run it back 😼";
    };

    const addFloater = (e: Engine, lane: Lane, y: number, text: string, good: boolean) => {
        e.floaters.push({ id: uid(), lane, y, text, good, ttl: 0.55 });
    };

    const restart = () => {
        stop();
        const e = initEngine();
        setEngine(e);
        setView(snap(e));
    };

    const start = () => {
        stop();
        const e = initEngine();
        e.phase = "PLAY";
        e.startedMs = Date.now();
        e.lastT = e.startedMs;
        e.timeLeftMs = ROUND_MS;
        e.message = "GO! 🍬 +1 | 🛡️ blocks 1 hit | 🥦 hurts";

        setEngine(e);
        setView(snap(e));

        // Measure once right after start (no re-measure later)
        setTimeout(() => {
            const eng = getEngine();
            if (!eng || eng.phase !== "PLAY") return;
            measureFieldOnce(eng);
        }, 30);

        const tick = () => {
            if (typeof window !== "undefined" && (window as any)[MOUNT_KEY] !== mountId) {
                stop();
                return;
            }

            const eng = getEngine();
            if (!eng || eng.phase !== "PLAY") {
                stop();
                return;
            }

            const now = Date.now();
            const elapsed = now - eng.startedMs;
            eng.timeLeftMs = Math.max(0, ROUND_MS - elapsed);
            if (eng.timeLeftMs <= 0) {
                endRound(eng);
                stop();
                setView(snap(eng));
                return;
            }

            let dt = (now - eng.lastT) / 1000;
            dt = clamp(dt, 0.001, 0.05);
            eng.lastT = now;

            // smooth lane motion
            const k = clamp(dt * 16, 0, 1);
            eng.visualLane = eng.visualLane + (eng.lane - eng.visualLane) * k;

            // background scroll
            eng.bg = (eng.bg + dt * 170) % 2000;

            // difficulty curve
            const t01 = 1 - eng.timeLeftMs / ROUND_MS; // 0..1
            const lvl = 1 + Math.floor(t01 * 4 + eng.score / 10);

            if (eng.shieldT > 0) eng.shieldT = Math.max(0, eng.shieldT - dt);

            // spawn
            eng.spawnAcc += dt;
            const cadence = clamp(0.55 - lvl * 0.05 - t01 * 0.12, 0.20, 0.65);

            while (eng.spawnAcc >= cadence) {
                eng.spawnAcc -= cadence;

                const baseSize = clamp(Math.round(eng.fieldW / 6.3), 46, 66);
                const shieldP = 0.09;
                const brocP = clamp(0.30 + t01 * 0.22 + lvl * 0.03, 0.30, 0.82);
                const roll = Math.random();

                let kind: Kind = "CANDY";
                if (roll < shieldP) kind = "SHIELD";
                else if (roll < shieldP + brocP) kind = "BROCCOLI";

                const size = kind === "BROCCOLI" ? Math.round(baseSize * 1.08) : baseSize;

                const baseSpeed = eng.fieldH * (0.46 + lvl * 0.025) + t01 * 60 + Math.min(eng.combo, 12) * 7;
                const jitter = eng.fieldH * 0.08;
                const v = baseSpeed + (Math.random() * jitter - jitter / 2);

                eng.objects.push({ id: uid(), kind, lane: pickLane(), y: -size - 12, v, size });
            }

            // floaters
            eng.floaters = eng.floaters
                .map((f) => ({ ...f, y: f.y - 60 * dt, ttl: f.ttl - dt }))
                .filter((f) => f.ttl > 0);

            // collision zone near player (wide so taps feel counted)
            const playerTop = eng.fieldH - SAFE_BOTTOM - PLAYER_SIZE;
            const playerMid = playerTop + PLAYER_SIZE / 2;

            const hitTop = playerMid - 48;
            const hitBot = playerMid + 48;

            const next: Obj[] = [];
            for (const o of eng.objects) {
                const ny = o.y + o.v * dt;
                const mid = ny + o.size / 2;
                const hits = o.lane === eng.lane && mid >= hitTop && mid <= hitBot;

                if (hits) {
                    if (o.kind === "CANDY") {
                        playSfx(SFX_CANDY_ID);
                        eng.combo += 1;
                        const bonus = eng.combo % 6 === 0 ? 2 : 1;
                        eng.score += bonus;
                        addFloater(eng, o.lane, playerTop - 6, bonus === 2 ? "+2!" : "+1", true);
                    } else if (o.kind === "SHIELD") {
                        playSfx(SFX_SHIELD_ID);
                        eng.shieldT = 3.2;
                        eng.combo += 1;
                        eng.message = "Shield ON (blocks 1 hit)";
                        addFloater(eng, o.lane, playerTop - 6, "SHIELD!", true);
                    } else {
                        if (eng.shieldT > 0) {
                            eng.shieldT = 0;
                            eng.combo = Math.max(0, eng.combo - 2);
                            eng.message = "Shield broke! 😼";
                            addFloater(eng, o.lane, playerTop - 6, "BLOCK!", true);
                        } else {
                            playSfx(SFX_HIT_ID);
                            eng.lives -= 1;
                            eng.combo = 0;
                            eng.message = eng.lives <= 0 ? "Broccoli KO 💥🥦" : "DODGE the broccoli!";
                            addFloater(eng, o.lane, playerTop - 6, "OUCH!", false);
                            if (eng.lives <= 0) {
                                endRound(eng, "OVER");
                                stop();
                                setView(snap(eng));
                                return;
                            }
                        }
                    }
                    continue;
                }

                if (ny > eng.fieldH + 160) continue;
                next.push({ ...o, y: ny });
            }
            eng.objects = next;

            if (eng.score >= GOAL) {
                endRound(eng, "WIN");
                stop();
                setView(snap(eng));
                return;
            }

            setView(snap(eng));
        };

        e.intervalId = setInterval(tick, 16);
        setEngine(e);
    };

    const tapAssist = (lane: Lane) => {
        const eng = getEngine();
        if (!eng || eng.phase !== "PLAY") return;

        const playerTop = eng.fieldH - SAFE_BOTTOM - PLAYER_SIZE;
        const playerMid = playerTop + PLAYER_SIZE / 2;

        const hitTop = playerMid - 62;
        const hitBot = playerMid + 62;

        let bestI = -1;
        let bestD = 1e9;

        for (let i = 0; i < eng.objects.length; i++) {
            const o = eng.objects[i];
            if (o.lane !== lane) continue;
            if (o.kind === "BROCCOLI") continue;
            const mid = o.y + o.size / 2;
            if (mid < hitTop || mid > hitBot) continue;
            const d = Math.abs(mid - playerMid);
            if (d < bestD) {
                bestD = d;
                bestI = i;
            }
        }

        if (bestI < 0) return;

        const o = eng.objects[bestI];
        eng.objects.splice(bestI, 1);

        if (o.kind === "CANDY") {
            eng.combo += 1;
            const bonus = eng.combo % 6 === 0 ? 2 : 1;
            eng.score += bonus;
            addFloater(eng, lane, playerTop - 6, bonus === 2 ? "+2!" : "+1", true);
        } else if (o.kind === "SHIELD") {
            eng.shieldT = 3.2;
            eng.combo += 1;
            eng.message = "Shield ON (blocks 1 hit)";
            addFloater(eng, lane, playerTop - 6, "SHIELD!", true);
        }

        if (eng.score >= GOAL) {
            endRound(eng, "WIN");
            stop();
        }
        setView(snap(eng));
    };

    const moveLeft = () => {
        if (view.phase === "IDLE") start();
        const e = getEngine();
        if (!e || e.phase !== "PLAY") return;
        e.lane = (e.lane === 0 ? 0 : ((e.lane - 1) as Lane));
        tapAssist(e.lane);
        setView(snap(e));
    };

    const moveRight = () => {
        if (view.phase === "IDLE") start();
        const e = getEngine();
        if (!e || e.phase !== "PLAY") return;
        e.lane = (e.lane === 2 ? 2 : ((e.lane + 1) as Lane));
        tapAssist(e.lane);
        setView(snap(e));
    };

    // Keyboard (install once)
    if (typeof window !== "undefined") {
        (window as any)[API_KEY] = { moveLeft, moveRight, start, restart, getPhase: () => view.phase };
        if (!(window as any)[KEY_FLAG]) {
            (window as any)[KEY_FLAG] = true;
            window.addEventListener("keydown", (ev: KeyboardEvent) => {
                const api = (window as any)[API_KEY];
                if (!api) return;

                if (ev.key === "ArrowLeft") {
                    ev.preventDefault();
                    api.moveLeft();
                } else if (ev.key === "ArrowRight") {
                    ev.preventDefault();
                    api.moveRight();
                } else if ((ev.key === "Enter" || ev.key === " ") && api.getPhase?.() === "IDLE") {
                    ev.preventDefault();
                    api.start();
                } else if ((ev.key === "r" || ev.key === "R") && (api.getPhase?.() === "WIN" || api.getPhase?.() === "OVER")) {
                    ev.preventDefault();
                    api.restart();
                    api.start();
                }
            });
        }
    }

    const onTapField = (ev: any) => {
        ev.preventDefault?.();
        if (view.phase === "IDLE") start();
        const e = getEngine();
        if (!e || e.phase !== "PLAY") return;

        const rect = (ev.currentTarget as HTMLDivElement).getBoundingClientRect();
        const x = ev.clientX - rect.left;
        const rel = clamp(x / rect.width, 0, 0.999);
        const lane = Math.floor(rel * 3) as Lane;

        e.lane = lane;
        tapAssist(lane);
        setView(snap(e));
    };

    const hearts = Array.from({ length: MAX_LIVES }).map((_, i) => (i < view.lives ? "❤️" : "🖤")).join("");
    const shieldOn = view.shieldT > 0.01;
    const shieldSec = shieldOn ? Math.max(1, Math.ceil(view.shieldT)) : 0;

    const timeLeftSec = Math.max(0, Math.ceil(view.timeLeftMs / 1000));
    const timePct = clamp(view.timeLeftMs / ROUND_MS, 0, 1);
    const goalPct = clamp(view.score / GOAL, 0, 1);

    const title = view.phase === "WIN" ? "YOU WIN! 🏆" : view.phase === "OVER" ? "GAME OVER 💥" : "LANE DASH";
    const msg = view.phase === "IDLE" ? "30 seconds. Tap lanes or ◀/▶. 🍬 good, 🥦 bad." : view.message;

    const playerLeftPct = ((view.visualLane + 0.5) / 3) * 100;
    const laneCenterPct = (lane: Lane) => ((lane + 0.5) / 3) * 100;

    return (
        <div className="flex h-full w-full min-h-0 flex-col gap-2 overflow-hidden">
            {/* HUD (fixed height, never changes) */}
            <audio id={BGM_ID} src="/sfx/bgm.mp3" loop preload="auto" />
            <audio id={SFX_CANDY_ID} src="/sfx/candy.mp3" preload="auto" />
            <audio id={SFX_HIT_ID} src="/sfx/hit.mp3" preload="auto" />
            <audio id={SFX_SHIELD_ID} src="/sfx/shield.mp3" preload="auto" />

            <div className="shrink-0 rounded-2xl border border-white/10 bg-white/5 p-3 shadow-[0_18px_55px_rgba(0,0,0,0.25)] overflow-hidden" style={{ height: HUD_H }}>
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <div className="text-white text-lg font-black tracking-tight truncate">{title}</div>

                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation?.();
                                    const eng = getEngine();
                                    if (!eng) return;
                                    setMusicOn(!eng.musicOn);
                                }}
                                className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-black text-white/80 active:scale-[0.99]"
                                title="Music"
                            >
                                {view.musicOn ? "🔊" : "🔈"}
                            </button>

                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation?.();
                                    const eng = getEngine();
                                    if (!eng) return;
                                    eng.sfxOn = !eng.sfxOn;
                                    setView(snap(eng));
                                }}
                                className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-black text-white/80 active:scale-[0.99]"
                                title="SFX"
                            >
                                {view.sfxOn ? "🔔" : "🔕"}
                            </button>
                        </div>

                        <div className="mt-1 h-8 overflow-hidden text-white/70 text-[11px] leading-snug">{msg}</div>
                    </div>

                    <div className="text-right shrink-0">
                        <div className="text-[10px] text-white/60 uppercase tracking-widest whitespace-nowrap">Score</div>
                        <div className="text-white font-black text-2xl tabular-nums leading-none whitespace-nowrap">{view.score}</div>
                        <div className="mt-1 flex items-center justify-end gap-2">
              <span className="min-w-[58px] text-center whitespace-nowrap rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-extrabold text-white/90 tabular-nums">
                ⏳ {view.phase === "PLAY" ? `${timeLeftSec}s` : "30s"}
              </span>
                            <span className="text-[11px] whitespace-nowrap">{hearts}</span>
                        </div>
                    </div>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-white/10 bg-white/5 p-2 overflow-hidden">
                        <div className="flex items-center justify-between text-[10px] text-white/60 uppercase tracking-widest whitespace-nowrap">
                            <span className="truncate">Goal {GOAL}</span>
                            <span className="ml-2 min-w-[92px] text-right tabular-nums whitespace-nowrap">
                {shieldOn ? `🛡️ ${shieldSec}s` : "no shield"}
              </span>
                        </div>
                        <div className="mt-1 h-2 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-indigo-400 transition-all" style={{ width: `${goalPct * 100}%` }} />
                        </div>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/5 p-2 overflow-hidden">
                        <div className="flex items-center justify-between text-[10px] text-white/60 uppercase tracking-widest whitespace-nowrap">
                            <span>Time</span>
                            <span className="text-white/70 whitespace-nowrap">30s sprint</span>
                        </div>
                        <div className="mt-1 h-2 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full rounded-full bg-gradient-to-r from-amber-300 via-rose-300 to-fuchsia-300 transition-all" style={{ width: `${timePct * 100}%` }} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Field */}
            <div className="relative flex-1 min-h-0 overflow-hidden rounded-[26px] border border-white/10 shadow-[0_30px_90px_rgba(0,0,0,0.35)]">
                <div
                    id={FIELD_ID}
                    className="absolute inset-0"
                    onPointerDown={onTapField}
                    style={{
                        touchAction: "none",
                        backgroundImage:
                            "radial-gradient(900px 360px at 50% 0%, rgba(99,102,241,0.22), transparent 60%)," +
                            "radial-gradient(700px 320px at 30% 20%, rgba(34,211,238,0.16), transparent 55%)," +
                            "radial-gradient(700px 420px at 70% 70%, rgba(16,185,129,0.14), transparent 60%)," +
                            "repeating-linear-gradient(180deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 32px)",
                        backgroundPosition: `0px ${-(view.bg % 200)}px`,
                        backgroundColor: "#070A16",
                    }}
                />

                {/* lane lines */}
                <div className="pointer-events-none absolute inset-0 flex">
                    <div className="flex-1 border-r border-white/10" />
                    <div className="flex-1 border-r border-white/10" />
                    <div className="flex-1" />
                </div>

                {/* Start modal */}
                {view.phase === "IDLE" && (
                    <div className="absolute inset-0 z-50 grid place-items-center p-4">
                        <div className="w-full max-w-[360px] rounded-[26px] border border-white/10 bg-slate-950/70 backdrop-blur p-5 shadow-[0_35px_110px_rgba(0,0,0,0.55)] text-center overflow-hidden">
                            <div className="text-white font-black text-xl">30-Second Lane Dash ⚡</div>
                            <div className="mt-2 text-white/70 text-sm">Tap lanes or use ◀/▶.</div>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation?.();
                                    start();
                                }}
                                className="mt-4 w-full rounded-2xl bg-white text-slate-900 font-black py-4 text-base shadow-[0_18px_48px_rgba(255,255,255,0.18)] active:scale-[0.99] transition"
                            >
                                START
                            </button>
                            <div className="mt-4 text-3xl">😼</div>
                        </div>
                    </div>
                )}

                {/* Objects */}
                {view.phase === "PLAY" &&
                    view.objects.map((o) => {
                        const emoji = o.kind === "CANDY" ? "🍬" : o.kind === "SHIELD" ? "🛡️" : "🥦";
                        const box =
                            o.kind === "CANDY"
                                ? "bg-gradient-to-b from-amber-300/30 to-rose-400/10 border-amber-200/30"
                                : o.kind === "SHIELD"
                                    ? "bg-gradient-to-b from-cyan-300/24 to-indigo-400/10 border-cyan-200/25"
                                    : "bg-gradient-to-b from-emerald-300/22 to-emerald-500/10 border-emerald-200/25";

                        const x = laneCenterPct(o.lane);
                        return (
                            <div
                                key={o.id}
                                className="pointer-events-none absolute z-10"
                                style={{
                                    left: `calc(${x}% - ${o.size / 2}px)`,
                                    top: `${o.y}px`,
                                    width: `${o.size}px`,
                                    height: `${o.size}px`,
                                }}
                            >
                                <div className={`w-full h-full rounded-[26px] border ${box} grid place-items-center shadow-[0_10px_30px_rgba(0,0,0,0.25)]`}>
                                    <div className="text-[30px] leading-none drop-shadow">{emoji}</div>
                                </div>
                            </div>
                        );
                    })}

                {/* Floaters */}
                {view.phase === "PLAY" &&
                    view.floaters.map((f) => (
                        <div
                            key={f.id}
                            className={[
                                "pointer-events-none absolute z-30 text-sm font-black drop-shadow tabular-nums",
                                f.good ? "text-emerald-200" : "text-rose-200",
                            ].join(" ")}
                            style={{
                                left: `calc(${laneCenterPct(f.lane)}% - 18px)`,
                                top: `${f.y}px`,
                                opacity: clamp(f.ttl / 0.55, 0, 1),
                                transform: `translateY(${(1 - clamp(f.ttl / 0.55, 0, 1)) * -16}px)`,
                            }}
                        >
                            {f.text}
                        </div>
                    ))}

                {/* Player */}
                <div
                    className="pointer-events-none absolute z-[999]"
                    style={{
                        left: `${playerLeftPct}%`,
                        bottom: `${SAFE_BOTTOM}px`,
                        width: `${PLAYER_SIZE}px`,
                        height: `${PLAYER_SIZE}px`,
                        transform: "translateX(-50%)",
                    }}
                >
                    <div className="relative w-full h-full rounded-[28px] overflow-hidden">
                        <div className={`absolute -inset-2 rounded-[34px] ${shieldOn ? "bg-emerald-400/25" : "bg-indigo-400/20"}`} />
                        <div className="absolute inset-0 rounded-[28px] border border-white/15 bg-gradient-to-b from-white/14 to-white/6 shadow-[0_22px_60px_rgba(0,0,0,0.42)]" />
                        <div className="absolute inset-0 grid place-items-center text-4xl leading-none">{shieldOn ? "😺" : "😼"}</div>
                        {shieldOn && (
                            <div className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full border border-white/20 bg-white/10 text-[12px] shadow">
                                🛡️
                            </div>
                        )}
                    </div>
                </div>

                {/* Controls */}
                <div className="absolute inset-x-0 bottom-0 z-[1000] px-3 pb-3">
                    <div className="grid grid-cols-3 gap-2" style={{ height: CONTROLS_H }}>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation?.();
                                moveLeft();
                            }}
                            className="h-full rounded-2xl border border-white/10 bg-white/10 text-white font-black text-lg shadow-[0_14px_40px_rgba(0,0,0,0.30)] active:scale-[0.99] transition"
                        >
                            ◀
                        </button>

                        <div className="h-full rounded-2xl border border-white/10 bg-white/5 text-center text-[11px] text-white/70 shadow-[0_14px_40px_rgba(0,0,0,0.22)] grid place-items-center overflow-hidden">
                            <div>
                                Tap lanes<br />
                                <span className="text-white/85 font-semibold whitespace-nowrap">◀ · TAP · ▶</span>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation?.();
                                moveRight();
                            }}
                            className="h-full rounded-2xl border border-white/10 bg-white/10 text-white font-black text-lg shadow-[0_14px_40px_rgba(0,0,0,0.30)] active:scale-[0.99] transition"
                        >
                            ▶
                        </button>
                    </div>
                </div>

                {/* End modal */}
                {(view.phase === "WIN" || view.phase === "OVER") && (
                    <div className="absolute inset-0 z-[2000] grid place-items-center p-4">
                        <div className="w-full max-w-[380px] rounded-[26px] border border-white/10 bg-slate-950/75 backdrop-blur p-5 shadow-[0_35px_110px_rgba(0,0,0,0.55)] overflow-hidden">
                            <div className="flex items-start justify-between gap-4">
                                <div className="min-w-0">
                                    <div className="text-white font-black text-2xl truncate">{view.phase === "WIN" ? "Sweet Victory! 🏆" : "Round Over ⏳"}</div>
                                    <div className="mt-1 text-white/70 text-sm">
                                        {view.phase === "WIN"
                                            ? `Goal ${GOAL} reached in 30s. Record a clip!`
                                            : view.lives <= 0
                                                ? "Broccoli ended it early. Revenge?"
                                                : `Goal is ${GOAL}. You got ${view.score}.`}
                                    </div>
                                </div>

                                <div className="text-right shrink-0">
                                    <div className="text-[10px] text-white/60 uppercase tracking-widest whitespace-nowrap">Final</div>
                                    <div className="text-white font-black text-4xl tabular-nums leading-none whitespace-nowrap">{view.score}</div>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation?.();
                                    restart();
                                    start();
                                }}
                                className="mt-5 w-full rounded-2xl bg-white text-slate-900 font-black py-4 text-base shadow-[0_18px_48px_rgba(255,255,255,0.18)] active:scale-[0.99] transition"
                            >
                                RESTART
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
