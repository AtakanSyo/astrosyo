import { useEffect, useRef, useState } from "react";
import {
  MEDIA, PARTICLES, kineticFromBeta, betaFromKinetic, thresholdKinetic, coneAngle, maxAngle,
  photonsPerCm, spectrum, airIndex, lightPoolRadius, formatMeV, formatBeta,
} from "./cherenkov";
import "../../../styles/telescopeMagnificationCalculator.css";
import "../../../styles/telescopeTools.css";
import "../../../styles/calculators.css";
import Katex from "../../Katex.jsx";

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const deg = (r) => (r * 180) / Math.PI;
const speedSlider = (beta) => -Math.log10(1 - beta);
const GLOW = "#6fc4ff";

const MEDIUM_TINT = {
  air: "#05060a",
  aerogel: "#0a0c14",
  ice: "#061320",
  water: "#041425",
  glass: "#0a1418",
  diamond: "#0c0f1c",
};

const S_MIN = 0.12;
const S_MAX = 7;

const WAKE_PRESETS = [
  { label: "Reactor pool", medium: "water", particle: "electron", K: 1, note: "Fission products in a reactor core give off electrons of a few MeV, faster than light in the cooling water: the core glows an eerie blue." },
  { label: "Super-Kamiokande", medium: "water", particle: "muon", K: 500, note: "A muon made by a neutrino in Super-Kamiokande's 50,000 tonnes of water throws a cone of light onto the tank wall, where 11,000 light sensors see it as a ring." },
  { label: "IceCube", medium: "ice", particle: "muon", K: 1e5, note: "At the South Pole, 5,160 sensors frozen into a cubic kilometre of ice watch for the light of muons made by neutrinos from space." },
  { label: "Air shower", medium: "air", particle: "electron", K: 1000, note: "In air light is only 0.03% slower than in vacuum, so the cone is barely 1.4° wide: the light runs almost alongside the particle." },
  { label: "Too slow", medium: "water", particle: "proton", K: 300, note: "This proton moves at 0.65 c, slower than light in water. Every wavelet runs ahead of it, they never pile up, and there is no glow." },
  { label: "Aerogel detector", medium: "aerogel", particle: "pion", K: 1000, note: "Aerogel, a foam of glass that is 99% air, has n just above 1. Detectors use it to tell particles apart: at the same momentum, light pions glow and heavier protons don't." },
];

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

/** Rough colour of light of wavelength λ (nm). */
function wavelengthColor(l) {
  let r = 0;
  let g = 0;
  let b = 0;
  if (l < 440) [r, g, b] = [(440 - l) / 60, 0, 1];
  else if (l < 490) [r, g, b] = [0, (l - 440) / 50, 1];
  else if (l < 510) [r, g, b] = [0, 1, (510 - l) / 20];
  else if (l < 580) [r, g, b] = [(l - 510) / 70, 1, 0];
  else if (l < 645) [r, g, b] = [1, (645 - l) / 65, 0];
  else [r, g, b] = [1, 0, 0];
  const f = l < 420 ? 0.35 + (0.65 * (l - 380)) / 40 : l > 680 ? 0.35 + (0.65 * (720 - l)) / 40 : 1;
  const c = (v) => Math.round(255 * Math.max(0, Math.min(1, v * f)) ** 0.8);
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}

/* ───────────────────────── the wake of light ───────────────────────── */

function WakePanel() {
  const p0 = WAKE_PRESETS[1];
  const [medium, setMedium] = useState(p0.medium);
  const [particle, setParticle] = useState(p0.particle);
  const [s, setS] = useState(speedSlider(betaFromKinetic(p0.K, PARTICLES[p0.particle].m)));
  const [note, setNote] = useState(p0.note);
  const canvasRef = useRef(null);
  const stillRef = useRef(null);

  const beta = 1 - 10 ** -s;
  const { n } = MEDIA[medium];
  const P = PARTICLES[particle];
  const theta = coneAngle(n, beta);
  const glows = theta !== null;
  const K = kineticFromBeta(beta, P.m);
  const Kth = thresholdKinetic(n, P.m);
  const yieldCm = photonsPerCm(n, beta, P.z);

  const stateRef = useRef({});
  stateRef.current = { beta, n, theta, glow: clamp01(yieldCm / 400), medium };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    let raf = 0;
    let visible = true;
    let W = 1;
    let H = 1;
    let last = performance.now();
    let t = 0;
    let marks = [];
    let nextMark = 0;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduce) stillRef.current?.();
    };

    function step(dt) {
      const st = stateRef.current;
      const c = W / 2.6; // light in vacuum, px per second
      const x0 = -W * 0.05;
      t += dt;
      const x = x0 + st.beta * c * t;
      if (x > W * 1.25) {
        t = 0;
        marks = [];
        nextMark = 0;
      }
      while (t >= nextMark) {
        marks.push(nextMark);
        nextMark += 0.07;
      }
      marks = marks.filter((te) => (c / st.n) * (t - te) < W * 1.3);
      return { c, x0, x };
    }

    function draw({ c, x0, x }) {
      const st = stateRef.current;
      const cy = H * 0.5;
      const sc = Math.min(W / 640, H / 360);
      ctx.fillStyle = MEDIUM_TINT[st.medium] ?? "#05060a";
      ctx.fillRect(0, 0, W, H);

      // the wavelets: light sent out from each point on the track, spreading at c/n
      ctx.lineWidth = 1;
      marks.forEach((te) => {
        const ex = x0 + st.beta * c * te;
        const r = (c / st.n) * (t - te);
        const a = Math.max(0, 0.32 - r / (W * 3));
        ctx.strokeStyle = `rgba(160,200,255,${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ex, cy, Math.max(0.5, r), 0, Math.PI * 2);
        ctx.stroke();
      });

      // the track behind the particle
      const trail = ctx.createLinearGradient(Math.max(x0, x - W * 0.6), 0, x, 0);
      trail.addColorStop(0, "rgba(255,255,255,0)");
      trail.addColorStop(1, "rgba(255,255,255,0.5)");
      ctx.strokeStyle = trail;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.max(x0, x - W * 0.6), cy);
      ctx.lineTo(x, cy);
      ctx.stroke();

      if (st.theta !== null) {
        // the wavelets pile up into a cone: the shock front, and light leaving along θ
        const len = W * 1.5;
        const fx = -Math.sin(st.theta);
        const fy = Math.cos(st.theta);
        const glowW = lerp(1.5, 4, st.glow) * sc;
        [1, -1].forEach((side) => {
          const g = ctx.createLinearGradient(x, cy, x + fx * len * 0.5, cy + side * fy * len * 0.5);
          g.addColorStop(0, `rgba(111,196,255,${lerp(0.55, 1, st.glow)})`);
          g.addColorStop(1, "rgba(111,196,255,0)");
          ctx.strokeStyle = g;
          ctx.lineWidth = glowW;
          ctx.shadowColor = GLOW;
          ctx.shadowBlur = 14 * sc;
          ctx.beginPath();
          ctx.moveTo(x, cy);
          ctx.lineTo(x + fx * len, cy + side * fy * len);
          ctx.stroke();
        });
        ctx.shadowBlur = 0;

        // photons riding out on the front, at angle θ to the track
        const ux = Math.cos(st.theta);
        const uy = Math.sin(st.theta);
        ctx.fillStyle = "rgba(190,228,255,0.95)";
        marks.forEach((te, i) => {
          if (i % 2) return;
          const ex = x0 + st.beta * c * te;
          const r = (c / st.n) * (t - te);
          [1, -1].forEach((side) => {
            const px = ex + ux * r;
            const py = cy + side * uy * r;
            if (px < -5 || px > W + 5 || py < -5 || py > H + 5) return;
            ctx.beginPath();
            ctx.arc(px, py, 1.8 * sc, 0, Math.PI * 2);
            ctx.fill();
          });
        });

        // the angle marker
        if (x > W * 0.45 && x < W * 0.98) {
          const r = 46 * sc;
          const bx = x - W * 0.3;
          ctx.strokeStyle = "rgba(255,255,255,0.5)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(bx, cy, r, -st.theta, 0);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(bx, cy);
          ctx.lineTo(bx + ux * r * 1.6, cy - uy * r * 1.6);
          ctx.stroke();
          ctx.fillStyle = "rgba(255,255,255,0.75)";
          ctx.font = "11px system-ui, sans-serif";
          ctx.fillText(`θ = ${deg(st.theta).toFixed(1)}°`, bx + r + 6, cy - Math.max(8, r * Math.sin(st.theta) * 0.5));
        }
      }

      // the particle
      const g = ctx.createRadialGradient(x, cy, 0, x, cy, 9 * sc);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.4, "rgba(255,226,170,0.9)");
      g.addColorStop(1, "rgba(255,226,170,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, cy, 9 * sc, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.font = "11px system-ui, sans-serif";
      ctx.fillText("rings: light sent out from each point the particle passed", 10, 18);
      if (st.theta === null) {
        ctx.fillStyle = "rgba(255,190,150,0.85)";
        ctx.fillText("slower than light in this medium: the rings run ahead, no glow", 10, H - 12);
      } else {
        ctx.fillStyle = "rgba(160,215,255,0.9)";
        ctx.fillText("faster than light in this medium: the rings pile up into a cone of blue light", 10, H - 12);
      }
    }

    const tick = (dt) => draw(step(dt));

    resize();
    if (reduce) {
      stillRef.current = () => {
        t = 0;
        marks = [];
        nextMark = 0;
        for (let i = 0; i < 60; i += 1) step(1 / 30);
        draw(step(0));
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
      if (visible) tick(dt);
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
  }, [s, medium, particle]);

  const lambdas = [];
  for (let l = 300; l <= 700; l += 10) lambdas.push(l);
  const top = spectrum(300);

  return (
    <>
      <div className="tmc-presets" style={{ marginBottom: "0.8rem" }}>
        {WAKE_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="tmc-preset-btn"
            onClick={() => {
              setMedium(p.medium);
              setParticle(p.particle);
              setS(Math.min(S_MAX, speedSlider(betaFromKinetic(p.K, PARTICLES[p.particle].m))));
              setNote(p.note);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="tmc-fields">
        <div className="tmc-field">
          <label htmlFor="ck-medium">Medium (light travels at c/n = {(1 / n).toFixed(n < 1.01 ? 5 : 3)} c)</label>
          <select id="ck-medium" className="tmc-input" value={medium} onChange={(e) => { setMedium(e.target.value); setNote(""); }}>
            {Object.entries(MEDIA).map(([k, m]) => (
              <option key={k} value={k}>{m.label}, n = {m.n < 1.01 ? m.n.toFixed(5) : m.n}</option>
            ))}
          </select>
        </div>
        <div className="tmc-field">
          <label htmlFor="ck-particle">Particle</label>
          <select id="ck-particle" className="tmc-input" value={particle} onChange={(e) => { setParticle(e.target.value); setNote(""); }}>
            {Object.entries(PARTICLES).map(([k, p]) => (
              <option key={k} value={k}>{p.label}</option>
            ))}
          </select>
        </div>
        <div className="tmc-field">
          <label htmlFor="ck-speed">Speed: {formatBeta(beta)} c ({formatMeV(K)} for this {P.label.toLowerCase()})</label>
          <input id="ck-speed" type="range" min={S_MIN} max={S_MAX} step={0.01} value={s} onChange={(e) => { setS(Number(e.target.value)); setNote(""); }} />
        </div>
      </div>
      <div className="chart-wrap" style={{ padding: 0, overflow: "hidden", background: "#05060a" }}>
        <canvas
          ref={canvasRef}
          style={{ width: "100%", aspectRatio: "16 / 9", display: "block" }}
          aria-label={glows
            ? `Animation: a ${P.label.toLowerCase()} outruns light in ${MEDIA[medium].label.toLowerCase()}, and its light piles up into a cone at ${deg(theta).toFixed(1)} degrees`
            : `Animation: a ${P.label.toLowerCase()} moves slower than light in ${MEDIA[medium].label.toLowerCase()}, and makes no Cherenkov light`}
        />
      </div>
      <div className={`tmc-headline-card tmc-tone-${glows ? "good" : "warn"}`}>
        <div className="tmc-headline">
          {glows ? `Glows · cone at ${deg(theta).toFixed(1)}° to the track` : "Too slow to glow"}
        </div>
        <div className="tmc-headline-sub">
          {glows
            ? <>About <Sci n={yieldCm} /> visible photons per centimetre{P.z > 1 && " (four times as many, for twice the charge)"}</>
            : <>Needs at least {formatMeV(Kth)} in {MEDIA[medium].label.toLowerCase()}; it has {formatMeV(K)}</>}
        </div>
        <div className="tmc-verdict">
          <span className="tmc-verdict-title">
            {glows
              ? `It outruns light in ${MEDIA[medium].label.toLowerCase()} by ${(((beta * n) - 1) * 100).toPrecision(2)}%.`
              : `Light in ${MEDIA[medium].label.toLowerCase()} travels at ${(1 / n).toFixed(n < 1.01 ? 5 : 3)} c, faster than this particle.`}
          </span>{" "}
          {glows
            ? `A ${P.label.toLowerCase()} starts to glow here above ${formatMeV(Kth)}. However fast it goes, the cone can't open wider than ${deg(maxAngle(n)).toFixed(1)}°.`
            : `Speed it up past ${(1 / n).toFixed(n < 1.01 ? 5 : 3)} c and the rings will start to pile up.`}
          {note && <> {note}</>}
        </div>
      </div>
      <div className="chart-wrap">
        <svg viewBox="0 0 600 150" className="tmc-gauge-svg" style={{ maxHeight: 200 }} role="img" aria-label="Cherenkov photons per wavelength: most are blue and ultraviolet">
          {lambdas.map((l, i) => {
            const h = (spectrum(l) / top) * 105 * (glows ? 1 : 0.15);
            return <rect key={l} x={40 + i * 13.2} y={118 - h} width="11" height={h} rx="2" fill={wavelengthColor(l)} opacity={l < 380 ? 0.55 : 0.9} />;
          })}
          {[300, 400, 500, 600, 700].map((l) => (
            <text key={l} x={40 + ((l - 300) / 10) * 13.2 + 5.5} y="136" fill="rgba(255,255,255,0.55)" fontSize="10" textAnchor="middle">{l} nm</text>
          ))}
          <text x="60" y="16" fill="rgba(255,255,255,0.7)" fontSize="11">ultraviolet</text>
          <text x="560" y="16" fill="rgba(255,255,255,0.7)" fontSize="11" textAnchor="end">red</text>
        </svg>
        <p className="tmc-chart-caption">
          Photons per wavelength, rising as 1/λ²: there are three violet photons for every red one, and even more in the ultraviolet. That is why the glow looks blue.
        </p>
      </div>
    </>
  );
}

/* ───────────────────────── light pool from the sky ───────────────────────── */

const POOL_PRESETS = [
  { label: "1 TeV gamma ray", h: 8, note: "A TeV gamma ray hitting the top of the atmosphere sets off a shower of electrons and positrons, brightest about 8 km up. Its flash lights a patch of ground around 250 m across for a few billionths of a second." },
  { label: "100 GeV gamma ray", h: 11, note: "Fainter showers peak higher, where the air is thinner and the cone narrower, but the light spreads over about the same pool on the ground." },
  { label: "Muon near a telescope", h: 0.5, note: "A lone muon passing close to a telescope lights only a small patch, but the telescope sees its cone as a neat ring, which observatories use to calibrate their cameras." },
];

const TELESCOPES = [-180, -60, 60, 180]; // metres from the shower axis

function PoolPanel() {
  const p0 = POOL_PRESETS[0];
  const [h, setH] = useState(p0.h);
  const [note, setNote] = useState(p0.note);
  const n = airIndex(h);
  const th = maxAngle(n);
  const r = lightPoolRadius(h);
  const Kth = thresholdKinetic(n, PARTICLES.electron.m);
  const KthMu = thresholdKinetic(n, PARTICLES.muon.m);
  const lit = TELESCOPES.filter((x) => Math.abs(x) <= r).length;

  const ground = 220;
  const ky = 190 / 20; // px per km
  const kx = 1.2; // px per m (stretched sideways about 125×)
  const cx = 300;
  const yH = ground - h * ky;

  return (
    <>
      <div className="tmc-presets" style={{ marginBottom: "0.8rem" }}>
        {POOL_PRESETS.map((p) => (
          <button key={p.label} type="button" className="tmc-preset-btn" onClick={() => { setH(p.h); setNote(p.note); }}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="tmc-fields">
        <div className="tmc-field">
          <label htmlFor="ck-h">Height where the light is made: {h < 1 ? `${(h * 1000).toFixed(0)} m` : `${h.toFixed(1)} km`}</label>
          <input id="ck-h" type="range" min={0.3} max={20} step={0.1} value={h} onChange={(e) => { setH(Number(e.target.value)); setNote(""); }} />
        </div>
      </div>
      <div className="chart-wrap" style={{ background: "#05060a" }}>
        <svg viewBox="0 0 600 250" className="tmc-gauge-svg" style={{ maxHeight: 320 }} role="img" aria-label={`Side view: light made ${h.toFixed(1)} km up spreads into a cone and lights a pool ${(2 * r).toFixed(0)} m across on the ground`}>
          <defs>
            <linearGradient id="ck-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#020208" />
              <stop offset="1" stopColor="#0d1830" />
            </linearGradient>
            <linearGradient id="ck-cone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={GLOW} stopOpacity="0.15" />
              <stop offset="1" stopColor={GLOW} stopOpacity="0.45" />
            </linearGradient>
            <radialGradient id="ck-pool" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor={GLOW} stopOpacity="0.9" />
              <stop offset="1" stopColor={GLOW} stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="600" height={ground} fill="url(#ck-sky)" />
          {[5, 10, 15, 20].map((k) => (
            <g key={k}>
              <line x1="0" x2="600" y1={ground - k * ky} y2={ground - k * ky} stroke="rgba(255,255,255,0.07)" />
              <text x="6" y={ground - k * ky - 3} fill="rgba(255,255,255,0.45)" fontSize="10">{k} km</text>
            </g>
          ))}
          <line x1={cx} x2={cx} y1="0" y2={yH} stroke="rgba(255,226,170,0.8)" strokeWidth="1.5" strokeDasharray="4 3" />
          <polygon points={`${cx},${yH} ${cx - r * kx},${ground} ${cx + r * kx},${ground}`} fill="url(#ck-cone)" />
          <line x1={cx} y1={yH} x2={cx - r * kx} y2={ground} stroke={GLOW} strokeWidth="1.2" />
          <line x1={cx} y1={yH} x2={cx + r * kx} y2={ground} stroke={GLOW} strokeWidth="1.2" />
          <circle cx={cx} cy={yH} r="4" fill="#fff" />
          <ellipse cx={cx} cy={ground} rx={r * kx * 1.1} ry="6" fill="url(#ck-pool)" />
          <rect x="0" y={ground} width="600" height={250 - ground} fill="#0a0d12" />
          {TELESCOPES.map((x) => {
            const on = Math.abs(x) <= r;
            const X = cx + x * kx;
            return (
              <g key={x}>
                <line x1={X} x2={X} y1={ground} y2={ground - 9} stroke="rgba(255,255,255,0.6)" strokeWidth="1.5" />
                <path d={`M ${X - 8} ${ground - 15} Q ${X} ${ground - 7} ${X + 8} ${ground - 15}`} fill="none" stroke={on ? GLOW : "rgba(255,255,255,0.45)"} strokeWidth="2.5" />
              </g>
            );
          })}
          <line x1={cx - r * kx} x2={cx + r * kx} y1={ground + 14} y2={ground + 14} stroke="rgba(255,255,255,0.5)" />
          <text x={cx} y={ground + 26} fill="rgba(255,255,255,0.75)" fontSize="10" textAnchor="middle">{(2 * r).toFixed(0)} m</text>
          <text x="594" y="14" fill="rgba(255,255,255,0.45)" fontSize="10" textAnchor="end">width stretched ~125×</text>
        </svg>
        <p className="tmc-chart-caption">
          Side view of the atmosphere. The telescopes are 120 m apart; those inside the pool catch the flash.
        </p>
      </div>
      <div className="tmc-headline-card tmc-tone-good">
        <div className="tmc-headline">
          Pool of light {(2 * r).toFixed(0)} m across · {lit} of 4 telescopes lit
        </div>
        <div className="tmc-headline-sub">
          Light leaves at {deg(th).toFixed(2)}° to the track, in air with n − 1 = <Sci n={n - 1} />
        </div>
        <div className="tmc-verdict">
          <span className="tmc-verdict-title">
            Here an electron needs {formatMeV(Kth)} to glow, a muon {formatMeV(KthMu)}.
          </span>{" "}
          Higher up the air is thinner, light is slowed less, and the cone narrows, but the light has farther to travel, so above about 5 km the pool stays about 200–300 m across.
          {note && <> {note}</>}
        </div>
      </div>
    </>
  );
}

export default function CherenkovRadiation() {
  return (
    <div className="tmc" aria-label="Cherenkov radiation visualization">
      <div className="tmc-header">
        <p className="tmc-title">Faster than light in water</p>
      </div>
      <p className="tmc-explainer">
        <Katex tex="\cos\theta = \frac{1}{n\beta}, \qquad \beta > \frac{1}{n}" />
      </p>
      <WakePanel />
      <p className="tmc-title" style={{ marginTop: "1.6rem" }}>A flash in the sky</p>
      <p className="tmc-explainer">
        <Katex tex="r_\text{pool} \approx h \tan\theta_\text{max}, \qquad n - 1 \approx 2.9\times10^{-4}\,e^{-h/8.4\ \text{km}}" />
      </p>
      <PoolPanel />
    </div>
  );
}
