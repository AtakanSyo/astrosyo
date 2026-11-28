import { useEffect, useRef, useState } from "react";
import { peaks, dominanceFromTb, intrinsicTb, generations, totalOverSync, hump, T_LIMIT } from "./ssc";
import { hzToEv, evToHz, formatField } from "../synchrotron-radiation/synchrotron";
import { formatEnergy, bandOf, BANDS } from "../compton-scattering/compton";
import { bandColor } from "../bremsstrahlung/bremsstrahlung";
import "../../../styles/telescopeMagnificationCalculator.css";
import "../../../styles/telescopeTools.css";
import "../../../styles/calculators.css";
import Katex from "../../Katex.jsx";

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

function Sci({ n, unit = "" }) {
  if (!Number.isFinite(n)) return <>—</>;
  if (n === 0) return <>0</>;
  const exp = Math.floor(Math.log10(Math.abs(n)));
  if (exp >= -2 && exp < 5) return <>{Number(n.toPrecision(3)).toLocaleString("en-US")}{unit && ` ${unit}`}</>;
  return (
    <>
      {(n / 10 ** exp).toFixed(1)} × 10<sup>{exp}</sup>
      {unit && ` ${unit}`}
    </>
  );
}

const BLOB_PRESETS = [
  { label: "Markarian 421", logG: 5, logB: -1, logD: Math.log10(20), logY: 0, note: "The first galaxy seen in TeV gamma rays (1992). Its X-ray and TeV flares rise and fall together, the signature of one set of electrons making both humps." },
  { label: "Markarian 421 flaring", logG: Math.log10(4e5), logB: -1, logD: Math.log10(25), logY: Math.log10(0.6), note: "In a flare the electrons are pushed to higher energies: both humps slide up together. The second one moves less, held back by the Klein–Nishina limit." },
  { label: "Markarian 501 flaring", logG: Math.log10(1.5e5), logB: Math.log10(0.3), logD: Math.log10(15), logY: 0, note: "In its 1997 outburst, Markarian 501's synchrotron hump moved up into hard X-rays, above 100 keV, while it blazed in TeV gamma rays." },
  { label: "GRB 190114C afterglow", logG: Math.log10(2.4e4), logB: 0, logD: 2, logY: Math.log10(0.8), note: "The first gamma-ray burst caught at TeV energies, by the MAGIC telescopes in 2019. Its TeV light is explained as synchrotron self-Compton in the blast wave, moving at nearly the speed of light." },
  { label: "Low-peaked blazar", logG: 3, logB: Math.log10(0.05), logD: 1, logY: Math.log10(0.5), note: "With slower electrons the first hump is in the infrared and the second in X-rays. In many such blazars the gamma rays come mostly from light scattered in from outside the jet instead." },
];

const TB_PRESETS = [
  { label: "Typical radio source", logT: Math.log10(5e10), logD: 0, note: "Most compact radio sources sit well below the limit, near 10¹⁰–10¹¹ K, where the energy in particles and magnetic field is balanced." },
  { label: "Bright blazar core", logT: Math.log10(5e12), logD: 1, note: "Radio telescopes linked across continents often measure blazar cores above 10¹² K. A jet pointed nearly at us, with a Doppler factor around 10, explains it." },
  { label: "3C 273 by RadioAstron", logT: Math.log10(1.4e13), logD: 0, note: "The space radio telescope RadioAstron measured more than 10¹³ K in the quasar 3C 273. Taken at face value that is impossible: try raising the Doppler factor." },
];

/* ───────────────────────── two humps from one blob ───────────────────────── */

function BlobPanel() {
  const p0 = BLOB_PRESETS[0];
  const [logG, setLogG] = useState(p0.logG);
  const [logB, setLogB] = useState(p0.logB);
  const [logD, setLogD] = useState(p0.logD);
  const [logY, setLogY] = useState(p0.logY);
  const [note, setNote] = useState(p0.note);
  const canvasRef = useRef(null);
  const stillRef = useRef(null);

  const gamma = 10 ** logG;
  const B = 10 ** logB;
  const D = 10 ** logD;
  const Y = 10 ** logY;
  const pk = peaks(gamma, B, D);
  const eS = hzToEv(pk.sync);
  const eC = hzToEv(pk.ic);
  const kn = pk.regime === "klein-nishina";

  const stateRef = useRef({});
  stateRef.current = { eS, eC, Y, normB: clamp01((logB + 3) / 4), D };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    let raf = 0;
    let visible = true;
    let W = 1;
    let H = 1;
    let last = performance.now();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let seed = 3;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const LINES = 5;
    const lines = Array.from({ length: LINES }, (_, i) => ({ y: (i + 0.5) / LINES - 0.5, ph: rand() * 6.28, k: 2.5 + rand() * 2 }));
    const electrons = Array.from({ length: 16 }, (_, i) => ({ line: i % LINES, u: rand(), gyr: rand() * 6.28, spd: 0.08 + rand() * 0.06, emit: rand() }));
    let photons = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduce) stillRef.current?.();
    };

    const lineY = (ln, x, cy, R) => cy + ln.y * R * 1.5 + Math.sin(ln.k * (x / R) + ln.ph) * R * 0.12;

    function wiggle(x, y, ux, uy, lam, len, amp, color, blur) {
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = blur;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let d = 0; d <= len; d += 1) {
        const off = Math.sin((d / lam) * Math.PI * 2) * amp * Math.sin((Math.PI * d) / len);
        const xx = x - ux * d - uy * off;
        const yy = y - uy * d + ux * off;
        if (d === 0) ctx.moveTo(xx, yy);
        else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    function draw(now, dt) {
      const st = stateRef.current;
      const s = Math.min(W / 640, H / 360);
      const cx = W * 0.33;
      const cy = H * 0.52;
      const R = Math.min(W, H) * 0.34;
      const colS = bandColor(st.eS);
      const colC = bandColor(st.eC);
      const lamS = s * lerp(22, 9, clamp01((Math.log10(st.eS) + 3) / 9));
      const lamC = s * lerp(9, 3.5, clamp01((Math.log10(st.eC) - 2) / 11));
      const spread = Math.PI / (1 + st.D / 5); // beaming towards us (to the right)
      const cSpeed = s * 230;

      ctx.clearRect(0, 0, W, H);

      // the blob
      const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.15);
      bg.addColorStop(0, "rgba(120,90,220,0.28)");
      bg.addColorStop(0.7, "rgba(80,60,180,0.12)");
      bg.addColorStop(1, "rgba(80,60,180,0)");
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // tangled magnetic field
      ctx.strokeStyle = "rgba(180,160,255,0.22)";
      ctx.lineWidth = 1;
      lines.forEach((ln) => {
        ctx.beginPath();
        for (let x = -R; x <= R; x += 4) {
          const y = lineY(ln, x, cy, R);
          if (x === -R) ctx.moveTo(cx + x, y);
          else ctx.lineTo(cx + x, y);
        }
        ctx.stroke();
      });

      // electrons spiralling along the field, giving off synchrotron photons
      const rg = s * lerp(7, 2.2, st.normB);
      electrons.forEach((e) => {
        e.u = (e.u + e.spd * dt) % 1;
        e.gyr += dt * lerp(5, 16, st.normB);
        const ln = lines[e.line];
        const x = lerp(-R * 0.92, R * 0.92, e.u);
        const ex = cx + x + Math.cos(e.gyr) * rg * 0.5;
        const ey = lineY(ln, x, cy, R) + Math.sin(e.gyr) * rg;
        e.x = ex;
        e.y = ey;
        e.emit -= dt;
        if (e.emit <= 0 && photons.length < 160) {
          const a = (rand() - 0.5) * 2 * spread;
          photons.push({ x: ex, y: ey, ux: Math.cos(a), uy: Math.sin(a), kind: "s", born: now });
          e.emit = 0.25 + rand() * 0.5;
        }
        const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 6 * s);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.4, "rgba(214,204,255,0.85)");
        g.addColorStop(1, "rgba(214,204,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ex, ey, 6 * s, 0, Math.PI * 2);
        ctx.fill();
      });

      // photons: synchrotron ones can be kicked up by an electron while still in the blob
      const scatterRate = Math.min(4, 0.7 * st.Y); // per second, per photon inside the blob
      photons.forEach((p) => {
        p.x += p.ux * cSpeed * dt;
        p.y += p.uy * cSpeed * dt;
        if (p.kind === "s" && Math.hypot(p.x - cx, p.y - cy) < R && rand() < scatterRate * dt) {
          p.kind = "c";
          p.flash = now;
          const a = (rand() - 0.5) * 2 * spread * 0.8;
          p.ux = Math.cos(a);
          p.uy = Math.sin(a);
        }
      });
      photons = photons.filter((p) => p.x > -40 && p.x < W + 40 && p.y > -40 && p.y < H + 40);
      photons.forEach((p) => {
        if (p.kind === "s") wiggle(p.x, p.y, p.ux, p.uy, lamS, lamS * 2.6, 4.5 * s, colS, 5);
        else wiggle(p.x, p.y, p.ux, p.uy, lamC, lamC * 7, 3.2 * s, colC, 12);
        if (p.flash && now - p.flash < 400) {
          const age = (now - p.flash) / 400;
          ctx.strokeStyle = colC;
          ctx.globalAlpha = 1 - age;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(p.x - p.ux * cSpeed * (now - p.flash) / 1000, p.y - p.uy * cSpeed * (now - p.flash) / 1000, 3 + age * 16 * s, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      });

      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.font = "11px system-ui, sans-serif";
      ctx.fillText("magnetised blob", cx - R * 0.55, cy - R * 1.08);
      ctx.textAlign = "right";
      ctx.fillText("towards Earth →", W - 10, cy - 8);
      ctx.textAlign = "left";
      ctx.fillStyle = colS;
      ctx.fillText("● synchrotron photons", 10, H - 26);
      ctx.fillStyle = colC;
      ctx.fillText("● boosted by inverse Compton", 10, H - 10);
    }

    resize();
    if (reduce) {
      stillRef.current = () => {
        photons = [];
        const t = performance.now();
        for (let i = 0; i < 90; i += 1) draw(t + i * 33, 1 / 30);
      };
      stillRef.current();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
    });
    io.observe(canvas);
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (visible) draw(now, dt);
    };
    if (!reduce) raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  useEffect(() => {
    stillRef.current?.();
  }, [logG, logB, logD, logY]);

  // the spectrum: νF_ν against frequency, log–log
  const X0 = 8;
  const X1 = 28;
  const Y0 = -4;
  const Y1 = 2;
  const px = (lnu) => 40 + ((lnu - X0) / (X1 - X0)) * 540;
  const py = (ly) => 18 + ((Y1 - ly) / (Y1 - Y0)) * 150;
  const lS = Math.log10(pk.sync);
  const lC = Math.log10(pk.ic);
  const curve = (peakLog, height, width) => {
    const pts = [];
    for (let l = X0; l <= X1 + 1e-9; l += 0.05) {
      const y = height * hump(l, peakLog, width);
      if (y > 10 ** Y0) pts.push(`${px(l).toFixed(1)},${py(Math.log10(y)).toFixed(1)}`);
    }
    return pts.join(" ");
  };
  const total = [];
  for (let l = X0; l <= X1 + 1e-9; l += 0.05) {
    const y = hump(l, lS, 0.16) + Y * hump(l, lC, kn ? 0.2 : 0.13);
    if (y > 10 ** Y0) total.push(`${px(l).toFixed(1)},${py(Math.log10(y)).toFixed(1)}`);
  }
  const bandStrips = BANDS.map((b) => {
    const a = b.min > 0 ? Math.log10(evToHz(b.min)) : X0;
    const z = Number.isFinite(b.max) ? Math.log10(evToHz(b.max)) : X1;
    return { ...b, a: Math.max(X0, a), z: Math.min(X1, z) };
  }).filter((b) => b.z > b.a);

  return (
    <>
      <div className="tmc-presets" style={{ marginBottom: "0.8rem" }}>
        {BLOB_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="tmc-preset-btn"
            onClick={() => {
              setLogG(p.logG);
              setLogB(p.logB);
              setLogD(p.logD);
              setLogY(p.logY);
              setNote(p.note);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="tmc-fields">
        <div className="tmc-field">
          <label htmlFor="ssc-g">Electron energy: γ = <Sci n={gamma} /> ({formatEnergy(gamma * 510998.95)})</label>
          <input id="ssc-g" type="range" min={2} max={6.5} step={0.01} value={logG} onChange={(e) => { setLogG(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="ssc-b">Magnetic field: {formatField(B)}</label>
          <input id="ssc-b" type="range" min={-3} max={1} step={0.01} value={logB} onChange={(e) => { setLogB(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="ssc-d">Doppler factor (how fast it heads our way): δ = {D >= 10 ? D.toFixed(0) : D.toFixed(1)}</label>
          <input id="ssc-d" type="range" min={0} max={2} step={0.01} value={logD} onChange={(e) => { setLogD(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="ssc-y">Energy in photons ÷ energy in the field: <Sci n={Y} /></label>
          <input id="ssc-y" type="range" min={-2} max={1} step={0.01} value={logY} onChange={(e) => { setLogY(Number(e.target.value)); setNote(""); }} />
        </div>
      </div>
      <div className="chart-wrap" style={{ padding: 0, overflow: "hidden", background: "#05060a" }}>
        <canvas
          ref={canvasRef}
          style={{ width: "100%", aspectRatio: "16 / 9", display: "block" }}
          aria-label={`Animation: electrons spiral in a magnetised blob, giving off ${bandOf(eS)?.label ?? ""} synchrotron photons, some of which they boost to ${bandOf(eC)?.label ?? ""} by inverse Compton scattering`}
        />
      </div>
      <div className="tmc-headline-card tmc-tone-good">
        <div className="tmc-headline">
          {bandOf(eS)?.label} hump at {formatEnergy(eS)} · {bandOf(eC)?.label} hump at {formatEnergy(eC)}
        </div>
        <div className="tmc-headline-sub">
          The second hump is <Sci n={pk.ic / pk.sync} /> times higher in energy and {Y >= 1.05 ? `${Y.toPrecision(2)}× brighter` : Y <= 0.95 ? `${(1 / Y).toPrecision(2)}× fainter` : "about as bright"}
        </div>
        <div className="tmc-verdict">
          <span className="tmc-verdict-title">
            {kn
              ? "Klein–Nishina limit: the electrons can't pass on more than their own energy."
              : "Thomson regime: each scattering multiplies the photon's energy by about γ²."}
          </span>{" "}
          {kn
            ? `So the gamma-ray hump stops near δγmₑc² = ${formatEnergy(D * gamma * 510998.95)}, and is fainter and broader than the simple estimate.`
            : `Here ${formatEnergy(eS / D)} photons in the blob come out at about ${formatEnergy((4 / 3) * gamma * gamma * (eS / D))}, then the Doppler boost raises both humps by ${D >= 10 ? D.toFixed(0) : D.toFixed(1)}×.`}
          {note && <> {note}</>}
        </div>
      </div>
      <div className="chart-wrap">
        <svg viewBox="0 0 600 215" className="tmc-gauge-svg" style={{ maxHeight: 260 }} role="img" aria-label={`Spectrum with two humps, at ${formatEnergy(eS)} and ${formatEnergy(eC)}`}>
          {bandStrips.map((b) => (
            <g key={b.key}>
              <rect x={px(b.a)} y="176" width={px(b.z) - px(b.a)} height="14" fill={bandColor((b.min + (Number.isFinite(b.max) ? b.max : b.min * 10)) / 2 || 1e-6)} opacity="0.18" />
              {px(b.z) - px(b.a) > 34 && (
                <text x={(px(b.a) + px(b.z)) / 2} y="187" fill="rgba(255,255,255,0.7)" fontSize="10" textAnchor="middle">{b.label}</text>
              )}
            </g>
          ))}
          <polyline points={curve(lS, 1, 0.16)} fill="none" stroke={bandColor(eS)} strokeWidth="1.2" strokeDasharray="3 4" opacity="0.8" />
          <polyline points={curve(lC, Y, kn ? 0.2 : 0.13)} fill="none" stroke={bandColor(eC)} strokeWidth="1.2" strokeDasharray="3 4" opacity="0.8" />
          <polyline points={total.join(" ")} fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="2" />
          <text x={Math.min(px(lS), 520)} y={py(0) - 6} fill="rgba(255,255,255,0.8)" fontSize="11" textAnchor="middle">synchrotron</text>
          <text x={Math.min(px(lC), 545)} y={Math.max(14, py(Math.log10(Y)) - 6)} fill="rgba(255,255,255,0.8)" fontSize="11" textAnchor="middle">inverse Compton</text>
          {[[9, "1 GHz"], [Math.log10(evToHz(1)), "1 eV"], [Math.log10(evToHz(1e3)), "1 keV"], [Math.log10(evToHz(1e9)), "1 GeV"], [Math.log10(evToHz(1e12)), "1 TeV"]].map(([l, t]) => (
            <text key={t} x={px(l)} y="205" fill="rgba(255,255,255,0.5)" fontSize="10" textAnchor="middle">{t}</text>
          ))}
        </svg>
        <p className="tmc-chart-caption">
          The light from the blob, energy per log interval (νF<sub>ν</sub>), from radio to TeV gamma rays. Both humps come from the same electrons.
        </p>
      </div>
    </>
  );
}

/* ───────────────────────── the Compton catastrophe ───────────────────────── */

function CatastrophePanel() {
  const p0 = TB_PRESETS[1];
  const [logT, setLogT] = useState(p0.logT);
  const [logD, setLogD] = useState(p0.logD);
  const [note, setNote] = useState(p0.note);
  const Tobs = 10 ** logT;
  const D = 10 ** logD;
  const T = intrinsicTb(Tobs, D);
  const Yc = dominanceFromTb(T);
  const gens = generations(Yc, 3);
  const tot = totalOverSync(Yc);
  const runaway = Yc >= 1;
  const barW = (v) => Math.max(2, Math.min(440, ((Math.log10(v) + 8) / 16) * 440));
  const names = ["Synchrotron", "1st scattering", "2nd scattering", "3rd scattering"];

  return (
    <>
      <div className="tmc-presets" style={{ marginBottom: "0.8rem" }}>
        {TB_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="tmc-preset-btn"
            onClick={() => {
              setLogT(p.logT);
              setLogD(p.logD);
              setNote(p.note);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="tmc-fields">
        <div className="tmc-field">
          <label htmlFor="ssc-t">
            Measured brightness temperature: <Sci n={Tobs} unit="K" />
          </label>
          <input id="ssc-t" type="range" min={10} max={14} step={0.01} value={logT} onChange={(e) => { setLogT(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="ssc-dd">Doppler factor: δ = {D >= 10 ? D.toFixed(0) : D.toFixed(1)}</label>
          <input id="ssc-dd" type="range" min={0} max={1.8} step={0.01} value={logD} onChange={(e) => { setLogD(Number(e.target.value)); setNote(""); }} />
        </div>
      </div>
      <div className={`tmc-headline-card tmc-tone-${runaway ? "warn" : "good"}`}>
        <div className="tmc-headline">
          {runaway ? "Compton catastrophe" : "Stable"} · <Sci n={T} unit="K" /> in the source's own frame
        </div>
        <div className="tmc-headline-sub">
          Each round of scattering is <Sci n={Yc} />× as bright as the one before
        </div>
        <div className="tmc-verdict">
          <span className="tmc-verdict-title">
            {runaway
              ? "Every generation outshines the last, so the electrons would lose their energy almost instantly."
              : `The electrons lose energy ${tot.toPrecision(3)}× as fast as by synchrotron alone.`}
          </span>{" "}
          {runaway
            ? "A source like this would cool below 10¹² K within days. Seeing it brighter means the jet is heading our way and Doppler boosting is making it look hotter."
            : Yc > 0.3
              ? "Close to the limit: the scattered light is already a large share of the energy."
              : "Synchrotron light dominates, and the scattering is a small correction."}
          {note && <> {note}</>}
        </div>
      </div>
      <div className="chart-wrap">
        <svg viewBox="0 0 600 150" className="tmc-gauge-svg" style={{ maxHeight: 200 }} role="img" aria-label="Power in synchrotron light and each generation of scattering">
          {gens.map((v, i) => (
            <g key={names[i]}>
              <text x="0" y={22 + i * 34} fill="rgba(255,255,255,0.7)" fontSize="11">{names[i]}</text>
              <rect x="110" y={10 + i * 34} width={barW(v)} height="16" rx="3" fill={i === 0 ? "#ffb46b" : runaway ? "#ff7a6b" : "#9fe3ff"} opacity={0.85 - i * 0.12} />
              <text x={116 + barW(v)} y={22 + i * 34} fill="rgba(255,255,255,0.6)" fontSize="11">
                {i === 0 ? "1" : v >= 1e4 || v < 1e-2 ? (
                  <>
                    10<tspan dy="-5" fontSize="8">{Math.round(Math.log10(v))}</tspan>
                  </>
                ) : (
                  v.toPrecision(2)
                )}
              </text>
            </g>
          ))}
        </svg>
        <p className="tmc-chart-caption">
          Power in each generation of light, relative to synchrotron (log scale). Above 10<sup>{Math.log10(T_LIMIT)}</sup> K each bar is longer than the last.
        </p>
      </div>
    </>
  );
}

export default function SynchrotronSelfCompton() {
  return (
    <div className="tmc" aria-label="Synchrotron self-Compton visualization">
      <div className="tmc-header">
        <p className="tmc-title">Two humps from one blob</p>
      </div>
      <p className="tmc-explainer">
        <Katex tex="\nu_\text{IC} \approx \tfrac{4}{3}\gamma^2\,\nu_\text{sync}, \qquad \frac{L_\text{IC}}{L_\text{sync}} = \frac{U_\text{rad}}{U_B}" />
      </p>
      <BlobPanel />
      <p className="tmc-title" style={{ marginTop: "1.6rem" }}>The Compton catastrophe</p>
      <p className="tmc-explainer">
        <Katex tex="\frac{L_\text{IC}}{L_\text{sync}} \approx \left(\frac{T_b}{10^{12}\ \text{K}}\right)^5" />
      </p>
      <CatastrophePanel />
    </div>
  );
}
