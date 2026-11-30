import { useEffect, useMemo, useRef, useState } from "react";
import {
  compression, spectralIndex, radioIndex, gainPerCycle, escapePerCycle, monteCarlo, maxEnergy,
  formatEv, SECONDS_PER_YEAR, KNEE_EV,
} from "./dsa";
import "../../../styles/telescopeMagnificationCalculator.css";
import "../../../styles/telescopeTools.css";
import "../../../styles/calculators.css";
import Katex from "../../Katex.jsx";

const C_KMS = 299792.458;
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

/** Particle colour by how many times its energy has grown: blue → white → magenta. */
function energyColor(logGain) {
  const t = clamp01(logGain / 2.2);
  const a = [110, 170, 255];
  const b = [255, 255, 255];
  const c = [255, 90, 210];
  const [p, q, k] = t < 0.5 ? [a, b, t * 2] : [b, c, (t - 0.5) * 2];
  return `rgb(${Math.round(lerp(p[0], q[0], k))},${Math.round(lerp(p[1], q[1], k))},${Math.round(lerp(p[2], q[2], k))})`;
}

const SHOCK_PRESETS = [
  { label: "Supernova remnant", logM: 2, u: 5000, note: "A young supernova remnant's blast wave moves at thousands of km/s into gas where sound travels at about 10 km/s: Mach 100s. Its compression ratio is the maximum, 4, and it makes the universal E⁻² spectrum." },
  { label: "Earth's bow shock", logM: Math.log10(8), u: 400, note: "The solar wind hits Earth's magnetic field at about 400 km/s, forming a standing shock. Spacecraft fly through it and measure ions being accelerated there directly: the only shock we can sample in person." },
  { label: "Cluster merger relic", logM: Math.log10(4.6), u: 2500, note: "When galaxy clusters collide, shocks a few million light-years long run through the hot gas between galaxies. The 'Sausage' relic in CIZA J2242.8+5301 glows in radio with an index near 0.6, which points to a Mach number around 4.6." },
  { label: "Weak shock", logM: Math.log10(2), u: 1000, note: "A weak shock compresses the gas only a little, so particles return less often with less to gain, and the spectrum is much steeper: few particles reach high energy." },
];

/* ───────────────────────── ping-pong across the shock ───────────────────────── */

function ShockPanel() {
  const p0 = SHOCK_PRESETS[0];
  const [logM, setLogM] = useState(p0.logM);
  const [u, setU] = useState(p0.u);
  const [note, setNote] = useState(p0.note);
  const canvasRef = useRef(null);
  const stillRef = useRef(null);

  const M = 10 ** logM;
  const r = compression(M);
  const s = spectralIndex(r);
  const alpha = radioIndex(s);
  const beta = u / C_KMS;
  const gain = gainPerCycle(beta, r);
  const esc = escapePerCycle(beta, r);
  const cyclesToPeV = Math.log(1e6) / Math.log(1 + gain);
  const survivors = 1e6 ** (1 - s); // N(>E) ∝ E^(1−s), from 1 GeV to 1 PeV

  const stateRef = useRef({});
  stateRef.current = { r };

  // the spectrum, from many simulated particles (β only sets the step size, not the slope)
  const spec = useMemo(() => {
    const sample = monteCarlo(0.01, r, 30000, 11);
    const L0 = 0;
    const L1 = 4;
    const nb = 24;
    const counts = new Array(nb).fill(0);
    sample.forEach((E) => {
      const k = Math.floor(((Math.log10(E) - L0) / (L1 - L0)) * nb);
      if (k >= 0 && k < nb) counts[k] += 1;
    });
    const pts = counts.map((c, k) => {
      const lo = 10 ** (L0 + (k * (L1 - L0)) / nb);
      const hi = 10 ** (L0 + ((k + 1) * (L1 - L0)) / nb);
      return { logE: Math.log10(Math.sqrt(lo * hi)), dens: c / (hi - lo) / sample.length };
    });
    return pts.filter((p) => p.dens > 0);
  }, [r]);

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
    let seed = 9;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const SPEED = 240; // particle speed, px/s
    const U1 = 70; // upstream flow in the shock frame, px/s
    const TAU = 0.12; // time between scatterings, s
    let kinks = [];
    let parts = [];
    let best = 0;

    const shockX = () => W * 0.42;
    const flow = (x) => (x < shockX() ? U1 : U1 / stateRef.current.r);
    const spawn = () => {
      const a = rand() * Math.PI * 2;
      return { x: shockX() + 6 + rand() * 20, y: 30 + rand() * (H - 60), vx: Math.cos(a), vy: Math.sin(a), t: rand() * TAU, logG: 0, trail: [], cross: 0 };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      kinks = Array.from({ length: 90 }, () => ({ x: rand() * W, y: rand() * H, ph: rand() * 6.28 }));
      parts = Array.from({ length: 34 }, spawn);
      parts.forEach((p) => {
        p.x = shockX() + (rand() - 0.5) * W * 0.3;
      });
      if (reduce) stillRef.current?.();
    };

    function step(dt) {
      const { r: rr } = stateRef.current;
      const sx = shockX();
      // magnetic kinks ride with the gas
      kinks.forEach((k) => {
        k.x += flow(k.x) * dt;
        if (k.x > W + 10) {
          k.x = -10;
          k.y = rand() * H;
        }
      });
      parts.forEach((p, i) => {
        const before = p.x < sx;
        p.t -= dt;
        if (p.t <= 0) {
          const a = rand() * Math.PI * 2;
          p.vx = Math.cos(a);
          p.vy = Math.sin(a);
          p.t = TAU * (0.5 + rand());
        }
        p.x += (p.vx * SPEED + flow(p.x)) * dt;
        p.y += p.vy * SPEED * dt;
        if (p.y < 8) p.vy = Math.abs(p.vy);
        if (p.y > H - 8) p.vy = -Math.abs(p.vy);
        if (p.x < sx !== before) {
          // a head-on meeting with the gas on the other side: energy gain ≈ (2/3)(u₁−u₂)/v per crossing
          p.logG += Math.log10(1 + (2 / 3) * (1 - 1 / rr) * (U1 / SPEED) * (0.6 + 0.8 * rand()));
          p.cross += 1;
          p.flash = 0.25;
        }
        if (p.flash) p.flash = Math.max(0, p.flash - dt);
        p.trail.push(p.x, p.y);
        if (p.trail.length > 40) p.trail.splice(0, 2);
        best = Math.max(best, p.logG);
        if (p.x > W + 10) parts[i] = spawn(); // swept away downstream: a new particle is injected
        if (p.x < -10) p.x = -10;
      });
    }

    function draw() {
      const sx = shockX();
      const { r: rr } = stateRef.current;
      ctx.fillStyle = "#06070c";
      ctx.fillRect(0, 0, W, H);
      const down = ctx.createLinearGradient(sx, 0, W, 0);
      down.addColorStop(0, `rgba(255,140,80,${0.05 + 0.05 * rr})`);
      down.addColorStop(1, "rgba(255,140,80,0.03)");
      ctx.fillStyle = down;
      ctx.fillRect(sx, 0, W - sx, H);

      // magnetic irregularities ride with the gas; they slow down at the shock, so they bunch up downstream
      ctx.lineWidth = 1;
      kinks.forEach((k) => {
        ctx.strokeStyle = k.x > sx ? "rgba(255,190,150,0.28)" : "rgba(150,180,255,0.22)";
        ctx.beginPath();
        for (let d = -9; d <= 9; d += 1.5) {
          const yy = k.y + d;
          const xx = k.x + Math.sin(d * 0.5 + k.ph) * 3;
          if (d === -9) ctx.moveTo(xx, yy);
          else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
      });

      // the shock
      const g = ctx.createLinearGradient(sx - 14, 0, sx + 14, 0);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, "rgba(255,240,220,0.85)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(sx - 14, 0, 28, H);

      // particles and their trails
      parts.forEach((p) => {
        const col = energyColor(p.logG);
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let k = 0; k < p.trail.length; k += 2) {
          if (k === 0) ctx.moveTo(p.trail[k], p.trail[k + 1]);
          else ctx.lineTo(p.trail[k], p.trail[k + 1]);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
        const rad = 2.2 + p.logG * 2.2;
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 6 + p.logG * 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        if (p.flash) {
          ctx.strokeStyle = `rgba(255,255,255,${p.flash * 3})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad + 8 * (1 - p.flash * 4), 0, Math.PI * 2);
          ctx.stroke();
        }
      });

      ctx.font = "11px system-ui, sans-serif";
      ctx.fillStyle = "rgba(170,195,255,0.75)";
      ctx.fillText("upstream: gas rushes in at u₁ →", 10, 18);
      ctx.fillStyle = "rgba(255,200,170,0.8)";
      ctx.textAlign = "right";
      ctx.fillText(`downstream: compressed ${rr.toFixed(2)}×, leaving at u₁/${rr.toFixed(1)} →`, W - 10, 18);
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(255,240,220,0.8)";
      ctx.fillText("shock", sx, H - 10);
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.fillText(`best so far: ×${(10 ** best).toFixed(best > 2 ? 0 : 1)} energy`, 10, H - 10);
    }

    resize();
    if (reduce) {
      stillRef.current = () => {
        parts = Array.from({ length: 34 }, spawn);
        for (let i = 0; i < 240; i += 1) step(1 / 30);
        draw();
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
      if (visible) {
        step(dt);
        draw();
      }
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
  }, [logM]);

  // spectrum chart: log dN/dE against log E
  const X0 = 0;
  const X1 = 4;
  const top = Math.log10(spec[0]?.dens ?? 1);
  const Y0 = top - 9;
  const px = (l) => 46 + ((l - X0) / (X1 - X0)) * 520;
  const py = (l) => 16 + ((top + 0.3 - l) / (top + 0.3 - Y0)) * 150;
  const ref = (l) => top - s * (l - (spec[0]?.logE ?? 0));
  const refPts = [];
  for (let l = spec[0]?.logE ?? 0; l <= X1; l += 0.1) if (ref(l) > Y0) refPts.push(`${px(l).toFixed(1)},${py(ref(l)).toFixed(1)}`);

  return (
    <>
      <div className="tmc-presets" style={{ marginBottom: "0.8rem" }}>
        {SHOCK_PRESETS.map((p) => (
          <button key={p.label} type="button" className="tmc-preset-btn" onClick={() => { setLogM(p.logM); setU(p.u); setNote(p.note); }}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="tmc-fields">
        <div className="tmc-field">
          <label htmlFor="dsa-m">Shock strength: Mach {M >= 10 ? M.toFixed(0) : M.toFixed(1)} (gas compressed {r.toFixed(2)}×)</label>
          <input id="dsa-m" type="range" min={Math.log10(1.3)} max={2.5} step={0.005} value={logM} onChange={(e) => { setLogM(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="dsa-u">Shock speed: {u.toLocaleString("en-US")} km/s</label>
          <input id="dsa-u" type="range" min={100} max={15000} step={100} value={u} onChange={(e) => { setU(Number(e.target.value)); setNote(""); }} />
        </div>
      </div>
      <div className="chart-wrap" style={{ padding: 0, overflow: "hidden", background: "#06070c" }}>
        <canvas
          ref={canvasRef}
          style={{ width: "100%", aspectRatio: "16 / 9", display: "block" }}
          aria-label={`Animation: fast particles bounce back and forth across a shock that compresses the gas ${r.toFixed(1)} times, gaining energy at every crossing, until the flow sweeps them away downstream`}
        />
      </div>
      <div className="tmc-headline-card tmc-tone-good">
        <div className="tmc-headline">
          Spectrum E<sup>−{s.toFixed(2)}</sup> · radio index {alpha.toFixed(2)}
        </div>
        <div className="tmc-headline-sub">
          Each round trip: +{(gain * 100).toPrecision(2)}% energy, {(esc * 100).toPrecision(2)}% chance of being swept away
        </div>
        <div className="tmc-verdict">
          <span className="tmc-verdict-title">
            From 1 GeV to 1 PeV takes about {Math.round(cyclesToPeV).toLocaleString("en-US")} round trips; about 1 particle in <Sci n={1 / survivors} /> makes it.
          </span>{" "}
          {s < 2.05
            ? "That is the universal spectrum of strong shocks: equal energy in every factor of ten."
            : "A weaker shock gives a steeper spectrum, with far fewer particles at high energy."}{" "}
          The animation exaggerates the gains: real particles take hundreds of round trips, not a handful.
          {note && <> {note}</>}
        </div>
      </div>
      <div className="chart-wrap">
        <svg viewBox="0 0 600 205" className="tmc-gauge-svg" style={{ maxHeight: 250 }} role="img" aria-label={`Energy spectrum of 30,000 simulated particles, a power law with index ${s.toFixed(2)}`}>
          {[0, 1, 2, 3, 4].map((l) => (
            <g key={l}>
              <line x1={px(l)} x2={px(l)} y1="16" y2="166" stroke="rgba(255,255,255,0.08)" />
              <text x={px(l)} y="182" fill="rgba(255,255,255,0.55)" fontSize="10" textAnchor="middle">{["1×", "10×", "100×", "1000×", "10⁴×"][l]}</text>
            </g>
          ))}
          <polyline points={refPts.join(" ")} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" strokeDasharray="4 4" />
          {spec.map((p) => (
            <circle key={p.logE} cx={px(p.logE)} cy={py(Math.log10(p.dens))} r="3.4" fill={energyColor(p.logE / 1.8)} />
          ))}
          <text x="566" y="30" fill="rgba(255,255,255,0.7)" fontSize="11" textAnchor="end">dashed: E<tspan dy="-5" fontSize="8">−{s.toFixed(2)}</tspan></text>
          <text x="306" y="200" fill="rgba(255,255,255,0.55)" fontSize="10" textAnchor="middle">energy, relative to injection</text>
        </svg>
        <p className="tmc-chart-caption">
          The energies of 30,000 simulated particles after they escape (number per unit energy, log–log). They fall on a straight line, a power law, whose slope is set only by how hard the shock squeezes the gas.
        </p>
      </div>
    </>
  );
}

/* ───────────────────────── how high can it go ───────────────────────── */

const EMAX_PRESETS = [
  { label: "Cassiopeia A", u: 5000, B: 250, age: 350, note: "The youngest known remnant in our galaxy, about 350 years old. Its thin X-ray rims point to a magnetic field amplified to a few hundred µG." },
  { label: "Tycho (SN 1572)", u: 4500, B: 300, age: 450, note: "The supernova Tycho Brahe saw in 1572. Stripes in its X-ray rims have been read as the paths of protons near a PeV." },
  { label: "SN 1006", u: 5000, B: 90, age: 1000, note: "The brightest supernova in recorded history. In 1995 Japan's ASCA satellite found X-ray synchrotron light from its rims: electrons at about 100 TeV, the first direct evidence of shocks accelerating particles to such energies." },
  { label: "Without amplification", u: 5000, B: 3, age: 1000, note: "With only the galaxy's ordinary 3 µG field, the same shock tops out far below the knee. Getting to PeV needs the cosmic rays themselves to amplify the field ahead of the shock." },
];

const MARKS = [
  { e: 6.8e12, label: "LHC proton" },
  { e: KNEE_EV, label: "the knee" },
  { e: 5e18, label: "the ankle" },
  { e: 3.2e20, label: "Oh-My-God particle" },
];

function EmaxPanel() {
  const p0 = EMAX_PRESETS[2];
  const [logU, setLogU] = useState(Math.log10(p0.u));
  const [logB, setLogB] = useState(Math.log10(p0.B));
  const [logT, setLogT] = useState(Math.log10(p0.age));
  const [iron, setIron] = useState(false);
  const [note, setNote] = useState(p0.note);
  const u = 10 ** logU;
  const B = 10 ** logB;
  const age = 10 ** logT;
  const Z = iron ? 26 : 1;
  const E = maxEnergy(u * 1e3, B * 1e-10, age * SECONDS_PER_YEAR, Z);
  const ratio = E / KNEE_EV;

  const L0 = 9;
  const L1 = 21;
  const px = (e) => 20 + ((Math.log10(e) - L0) / (L1 - L0)) * 560;

  return (
    <>
      <div className="tmc-presets" style={{ marginBottom: "0.8rem" }}>
        {EMAX_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="tmc-preset-btn"
            onClick={() => {
              setLogU(Math.log10(p.u));
              setLogB(Math.log10(p.B));
              setLogT(Math.log10(p.age));
              setNote(p.note);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="tmc-fields">
        <div className="tmc-field">
          <label htmlFor="dsa-su">Shock speed: {Math.round(u).toLocaleString("en-US")} km/s</label>
          <input id="dsa-su" type="range" min={2} max={4.3} step={0.01} value={logU} onChange={(e) => { setLogU(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="dsa-b">Magnetic field: {B >= 10 ? B.toFixed(0) : B.toFixed(1)} µG</label>
          <input id="dsa-b" type="range" min={-0.5} max={3} step={0.01} value={logB} onChange={(e) => { setLogB(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="dsa-t">Age: {age >= 100 ? Math.round(age).toLocaleString("en-US") : age.toFixed(0)} years</label>
          <input id="dsa-t" type="range" min={0} max={5} step={0.01} value={logT} onChange={(e) => { setLogT(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="dsa-z">Particle</label>
          <select id="dsa-z" className="tmc-input" value={iron ? "fe" : "p"} onChange={(e) => setIron(e.target.value === "fe")}>
            <option value="p">Proton (charge 1)</option>
            <option value="fe">Iron nucleus (charge 26)</option>
          </select>
        </div>
      </div>
      <div className={`tmc-headline-card tmc-tone-${ratio >= 1 ? "good" : "warn"}`}>
        <div className="tmc-headline">Up to about {formatEv(E)}</div>
        <div className="tmc-headline-sub">
          {ratio >= 1 ? `${ratio.toPrecision(2)}× the knee (3 PeV)` : `${(1 / ratio).toPrecision(2)}× short of the knee (3 PeV)`}
        </div>
        <div className="tmc-verdict">
          <span className="tmc-verdict-title">Faster shocks, stronger fields and more time all help.</span>{" "}
          A particle's orbit in the field sets how far it wanders before turning back, so stronger fields shorten every round trip. This is a best case, assuming the particles are scattered as often as physics allows.
          {note && <> {note}</>}
        </div>
      </div>
      <div className="chart-wrap">
        <svg viewBox="0 0 600 120" className="tmc-gauge-svg" style={{ maxHeight: 160 }} role="img" aria-label={`Maximum energy ${formatEv(E)} on a scale from 1 GeV to 10²¹ eV`}>
          <rect x={px(1e9)} y="40" width={Math.max(2, px(Math.min(E, 1e21)) - px(1e9))} height="18" rx="4" fill={ratio >= 1 ? "#ff7ad6" : "#9fc0ff"} opacity="0.85" />
          {MARKS.map((m, i) => (
            <g key={m.label}>
              <line x1={px(m.e)} x2={px(m.e)} y1="30" y2="68" stroke="rgba(255,255,255,0.6)" strokeDasharray="3 3" />
              <text x={px(m.e)} y={i % 2 ? 84 : 24} fill="rgba(255,255,255,0.75)" fontSize="10" textAnchor="middle">{m.label}</text>
            </g>
          ))}
          {[[9, "1 GeV"], [12, "1 TeV"], [15, "1 PeV"], [18, "1 EeV"], [21, "10²¹ eV"]].map(([l, t]) => (
            <text key={l} x={px(10 ** l)} y="108" fill="rgba(255,255,255,0.5)" fontSize="10" textAnchor={l === 21 ? "end" : "middle"}>{t}</text>
          ))}
        </svg>
        <p className="tmc-chart-caption">
          The highest energy the shock can reach, against the energies of cosmic rays. Below the knee, cosmic rays are thought to come mostly from our galaxy; above the ankle, from beyond it.
        </p>
      </div>
    </>
  );
}

export default function DiffusiveShockAcceleration() {
  return (
    <div className="tmc" aria-label="Diffusive shock acceleration visualization">
      <div className="tmc-header">
        <p className="tmc-title">Ping-pong across a shock</p>
      </div>
      <p className="tmc-explainer">
        <Katex tex="\left\langle\frac{\Delta E}{E}\right\rangle = \frac{4}{3}\frac{u_1 - u_2}{c}, \qquad N(E) \propto E^{-s},\ \ s = \frac{r+2}{r-1}" />
      </p>
      <ShockPanel />
      <p className="tmc-title" style={{ marginTop: "1.6rem" }}>How high can it go?</p>
      <p className="tmc-explainer">
        <Katex tex="E_\text{max} \approx \tfrac{3}{20}\, Z e B\, u_1^2\, t" />
      </p>
      <EmaxPanel />
    </div>
  );
}
