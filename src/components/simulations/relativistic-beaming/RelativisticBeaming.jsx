import { useEffect, useRef, useState } from "react";
import {
  betaFromGamma, aberrate, beamAngle, doppler, boost, fractionWithin, jetBreakHours, beamingFraction, afterglow,
} from "./beaming";
import "../../../styles/telescopeMagnificationCalculator.css";
import "../../../styles/telescopeTools.css";
import "../../../styles/calculators.css";
import Katex from "../../Katex.jsx";

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const fmt = (x) => (x >= 1000 ? Math.round(x).toLocaleString("en-US") : x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x >= 0.1 ? x.toFixed(2) : x.toPrecision(2));
const ALPHA = 0.7;

/** Colour for a Doppler factor: redder when δ < 1, bluer when δ > 1. */
function shiftColor(delta) {
  const t = clamp01((Math.log10(delta) + 1.5) / 3); // δ 0.03 → red, 30 → violet
  const hue = 5 + t * 255;
  return `hsl(${hue.toFixed(0)}, 95%, ${(58 + 10 * Math.sin(t * Math.PI)).toFixed(0)}%)`;
}

function Sci({ n }) {
  if (!Number.isFinite(n)) return <>—</>;
  const exp = Math.floor(Math.log10(Math.abs(n)));
  if (exp >= -2 && exp < 5) return <>{fmt(n)}</>;
  return (
    <>
      {(n / 10 ** exp).toFixed(1)} × 10<sup>{exp}</sup>
    </>
  );
}

const HEAD_PRESETS = [
  { label: "At rest", logG: 0, note: "Standing still, the source shines equally in every direction." },
  { label: "Microquasar jet", logG: Math.log10(2.5), note: "Jets from stellar black holes like GRS 1915+105 move at around 0.9 c. Even this mild speed makes the approaching side several times brighter than the receding one." },
  { label: "Blazar jet", logG: 1, note: "Quasar jets typically have Lorentz factors around 10. Seen within about 6° of the jet, they are boosted thousands to tens of thousands of times: blazars." },
  { label: "Gamma-ray burst", logG: Math.log10(300), note: "The ejecta of a gamma-ray burst start out with Lorentz factors of a few hundred: their light is squeezed into a cone only about 0.2° from the direction of motion." },
];

/* ───────────────────────── the headlight effect ───────────────────────── */

function HeadlightPanel() {
  const p0 = HEAD_PRESETS[2];
  const [logG, setLogG] = useState(p0.logG);
  const [ours, setOurs] = useState(true);
  const [note, setNote] = useState(p0.note);
  const canvasRef = useRef(null);
  const stillRef = useRef(null);

  const gamma = 10 ** logG;
  const beta = betaFromGamma(gamma);
  const cone = beamAngle(gamma);
  const dF = doppler(beta, 0);
  const dB = doppler(beta, 180);
  const d90 = doppler(beta, 90);
  const within10 = fractionWithin(beta, 10);

  const stateRef = useRef({});
  stateRef.current = { beta, ours, cone };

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
    let seed = 4;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let photons = [];
    let acc = 0;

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
      const { beta: b, ours: o } = stateRef.current;
      const speed = Math.min(W, H) * 0.42; // px per second
      acc += dt * 70;
      while (acc >= 1) {
        acc -= 1;
        const thp = Math.acos(2 * rand() - 1); // isotropic in the source's frame (3D), angle from the motion
        const side = rand() < 0.5 ? 1 : -1;
        const th = o ? aberrate(thp, b) : thp;
        const delta = o ? doppler(b, deg(th)) : 1;
        photons.push({ r: 0, a: side * th, delta });
      }
      photons.forEach((p) => {
        p.r += speed * dt;
      });
      photons = photons.filter((p) => p.r < Math.hypot(W, H) / 2 + 20);
    }

    function draw() {
      const { ours: o, cone: cn } = stateRef.current;
      const cx = W * 0.5;
      const cy = H * 0.5;
      ctx.fillStyle = "#05060b";
      ctx.fillRect(0, 0, W, H);

      if (o) {
        // the 1/γ cone
        ctx.fillStyle = "rgba(160,190,255,0.07)";
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, Math.hypot(W, H), -rad(cn), rad(cn));
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(160,190,255,0.35)";
        ctx.setLineDash([4, 5]);
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(rad(cn)) * W, cy + s * Math.sin(rad(cn)) * W);
          ctx.stroke();
        });
        ctx.setLineDash([]);
      }

      photons.forEach((p) => {
        const x = cx + Math.cos(p.a) * p.r;
        const y = cy + Math.sin(p.a) * p.r;
        const b = o ? clamp01(0.25 + Math.log10(boost(p.delta, ALPHA)) / 6) : 0.7;
        ctx.fillStyle = o ? shiftColor(p.delta) : "hsl(50, 90%, 70%)";
        ctx.globalAlpha = b;
        ctx.beginPath();
        ctx.arc(x, y, o ? 1.5 + 2.2 * b : 2.4, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 16);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.4, "rgba(255,230,180,0.9)");
      g.addColorStop(1, "rgba(255,230,180,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fill();
      if (stateRef.current.beta > 0.01) {
        ctx.strokeStyle = "rgba(255,255,255,0.7)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + 22, cy);
        ctx.lineTo(cx + 52, cy);
        ctx.lineTo(cx + 45, cy - 5);
        ctx.moveTo(cx + 52, cy);
        ctx.lineTo(cx + 45, cy + 5);
        ctx.stroke();
        ctx.lineWidth = 1;
      }

      ctx.font = "11px system-ui, sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.fillText(o ? "as we see it: light crowded forward, bluer and brighter ahead" : "in the source's own frame: light in every direction", 10, 18);
      if (o) ctx.fillText(`dashed: the 1/γ cone (${cn < 1 ? cn.toFixed(2) : cn.toFixed(1)}°), holding half the light`, 10, H - 10);
    }

    const tick = (dt) => {
      step(dt);
      draw();
    };

    resize();
    if (reduce) {
      stillRef.current = () => {
        photons = [];
        for (let i = 0; i < 60; i += 1) step(1 / 30);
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
  }, [logG, ours]);

  // polar plot of apparent brightness, δ^(3+α), on a log scale
  const cx = 300;
  const cy = 118;
  const Rmax = 100;
  const top = Math.log10(boost(dF, ALPHA));
  const floor = top - 4;
  const rr = (th) => Math.max(0, (Math.log10(boost(doppler(beta, th), ALPHA)) - floor) / (top - floor)) * Rmax;
  const polar = [];
  for (let th = -180; th <= 180; th += 1) {
    const r = rr(Math.abs(th));
    polar.push(`${(cx + r * Math.cos(rad(th))).toFixed(1)},${(cy + r * Math.sin(rad(th))).toFixed(1)}`);
  }

  return (
    <>
      <div className="tmc-presets" style={{ marginBottom: "0.8rem" }}>
        {HEAD_PRESETS.map((p) => (
          <button key={p.label} type="button" className="tmc-preset-btn" onClick={() => { setLogG(p.logG); setNote(p.note); }}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="tmc-fields">
        <div className="tmc-field">
          <label htmlFor="rb-g">Speed: Lorentz factor γ = {fmt(gamma)} ({beta.toFixed(beta > 0.999 ? 6 : beta > 0.99 ? 4 : 3)} c)</label>
          <input id="rb-g" type="range" min={0} max={Math.log10(500)} step={0.002} value={logG} onChange={(e) => { setLogG(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="rb-frame">View</label>
          <select id="rb-frame" className="tmc-input" value={ours ? "ours" : "own"} onChange={(e) => setOurs(e.target.value === "ours")}>
            <option value="ours">As we see it</option>
            <option value="own">In the source's own frame</option>
          </select>
        </div>
      </div>
      <div className="chart-wrap" style={{ padding: 0, overflow: "hidden", background: "#05060b" }}>
        <canvas
          ref={canvasRef}
          style={{ width: "100%", aspectRatio: "16 / 9", display: "block" }}
          aria-label={ours ? `Animation: a source moving at Lorentz factor ${fmt(gamma)} throws half its light into a cone ${cone.toFixed(1)} degrees wide` : "Animation: in its own frame the source shines equally in all directions"}
        />
      </div>
      <div className="tmc-headline-card tmc-tone-good">
        <div className="tmc-headline">Half its light in a {cone < 1 ? cone.toFixed(2) : cone.toFixed(1)}° cone</div>
        <div className="tmc-headline-sub">
          Head-on: frequencies ×{fmt(dF)}, brightness ×<Sci n={boost(dF, ALPHA)} /> · from behind: ×{fmt(dB)}, brightness ×<Sci n={boost(dB, ALPHA)} />
        </div>
        <div className="tmc-verdict">
          <span className="tmc-verdict-title">{(within10 * 100).toFixed(within10 > 0.995 ? 1 : 0)}% of its light goes within 10° of straight ahead.</span>{" "}
          {gamma > 1.05
            ? `Seen side-on, at 90°, it actually looks dimmer and redder than at rest: δ = ${fmt(d90)}. Only observers inside the cone see the boost.`
            : "Speed it up to see the light crowd forward."}
          {note && <> {note}</>}
        </div>
      </div>
      <div className="chart-wrap">
        <svg viewBox="0 0 600 240" className="tmc-gauge-svg" style={{ maxHeight: 280 }} role="img" aria-label="Polar plot of apparent brightness against direction">
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <circle key={f} cx={cx} cy={cy} r={f * Rmax} fill="none" stroke="rgba(255,255,255,0.08)" />
          ))}
          <polygon points={polar.join(" ")} fill="rgba(140,170,255,0.18)" stroke="#9fb6ff" strokeWidth="1.5" />
          <line x1={cx} x2={cx + Rmax + 40} y1={cy} y2={cy} stroke="rgba(255,255,255,0.4)" />
          <text x={cx + Rmax + 44} y={cy + 4} fill="rgba(255,255,255,0.6)" fontSize="10">direction of motion</text>
          <circle cx={cx} cy={cy} r="4" fill="#fff" />
          <text x="300" y="234" fill="rgba(255,255,255,0.55)" fontSize="10" textAnchor="middle">each ring: 10× brighter, up to ×{fmt(boost(dF, ALPHA))} head-on</text>
        </svg>
        <p className="tmc-chart-caption">
          How bright the source looks from each direction (log scale, for a blob with a typical radio spectrum). At γ = 1 it is a circle; as γ grows it becomes a narrow spike pointing forward.
        </p>
      </div>
    </>
  );
}

/* ───────────────────────── gamma-ray burst jets ───────────────────────── */

const GRB_PRESETS = [
  { label: "Typical long burst", th: 5, logE: 53, logN: 0, note: "Long bursts come from collapsing massive stars. Most afterglows steepen within a few days, pointing to jets a few degrees wide." },
  { label: "Narrow jet", th: 2, logE: 54, logN: 0, note: "The most extreme bursts look like they released more energy than a star's mass, until you correct for a very narrow jet." },
  { label: "Neutron-star merger", th: 6, logE: 51, logN: -2, note: "Short bursts from merging neutron stars are less energetic, but they go off in much thinner gas, which slows the jet less, so the break can still come days later." },
];

function GrbPanel() {
  const p0 = GRB_PRESETS[0];
  const [th, setTh] = useState(p0.th);
  const [logE, setLogE] = useState(p0.logE);
  const [logN, setLogN] = useState(p0.logN);
  const [note, setNote] = useState(p0.note);
  const eIso = 10 ** logE;
  const n = 10 ** logN;
  const tj = jetBreakHours(eIso, n, th);
  const f = beamingFraction(th);
  const eTrue = eIso * f;

  const L0 = -1;
  const L1 = 4; // hours, 0.1 h to 10⁴ h
  const px = (l) => 46 + ((l - L0) / (L1 - L0)) * 520;
  const Ftop = Math.log10(afterglow(10 ** L0, tj));
  const py = (l) => 16 + ((Ftop - l) / 7) * 150;
  const curve = [];
  const noBreak = [];
  for (let l = L0; l <= L1 + 1e-9; l += 0.05) {
    const y = Math.log10(afterglow(10 ** l, tj));
    if (py(y) < 166) curve.push(`${px(l).toFixed(1)},${py(y).toFixed(1)}`);
    const y0 = Ftop - (l - L0) * 1.0;
    if (py(y0) < 166) noBreak.push(`${px(l).toFixed(1)},${py(y0).toFixed(1)}`);
  }
  const lb = Math.log10(tj);
  const tText = tj < 48 ? `${tj.toFixed(tj < 10 ? 1 : 0)} hours` : `${(tj / 24).toFixed(1)} days`;

  return (
    <>
      <div className="tmc-presets" style={{ marginBottom: "0.8rem" }}>
        {GRB_PRESETS.map((p) => (
          <button key={p.label} type="button" className="tmc-preset-btn" onClick={() => { setTh(p.th); setLogE(p.logE); setLogN(p.logN); setNote(p.note); }}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="tmc-fields">
        <div className="tmc-field">
          <label htmlFor="rb-th">Jet half-angle: {th.toFixed(1)}°</label>
          <input id="rb-th" type="range" min={1} max={20} step={0.1} value={th} onChange={(e) => { setTh(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="rb-e">Energy if it shone in all directions: 10<sup>{logE.toFixed(1)}</sup> erg</label>
          <input id="rb-e" type="range" min={50} max={55} step={0.1} value={logE} onChange={(e) => { setLogE(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="rb-n">Surrounding gas: {n >= 1 ? n.toFixed(0) : n.toPrecision(1)} atoms per cm³</label>
          <input id="rb-n" type="range" min={-3} max={2} step={0.1} value={logN} onChange={(e) => { setLogN(Number(e.target.value)); setNote(""); }} />
        </div>
      </div>
      <div className="chart-wrap">
        <svg viewBox="0 0 600 205" className="tmc-gauge-svg" style={{ maxHeight: 250 }} role="img" aria-label={`Afterglow light curve steepening at ${tText}`}>
          <polyline points={noBreak.join(" ")} fill="none" stroke="rgba(255,255,255,0.3)" strokeDasharray="4 4" />
          <polyline points={curve.join(" ")} fill="none" stroke="#ffb46b" strokeWidth="2.2" />
          {lb > L0 && lb < L1 && <line x1={px(lb)} x2={px(lb)} y1="16" y2="166" stroke="rgba(159,182,255,0.6)" strokeDasharray="3 3" />}
          {lb > L0 && lb < L1 && <text x={px(lb) + 5} y="28" fill="#9fb6ff" fontSize="11">jet break</text>}
          {/* cone sketches, angles exaggerated: the jet (orange) and the beaming cone (blue), before and after the break */}
          {[[{ x: 110, y: 118 }, 0.45, "early: 1/γ inside the jet"], [{ x: 440, y: 50 }, 1.9, "late: edges in view"]].map(([o, k, label]) => {
            const j = Math.tan(rad(Math.min(28, 8 + th * 1.4)));
            const c = Math.min(0.8, j * k);
            return (
              <g key={label} transform={`translate(${o.x} ${o.y})`}>
                {[[j, "rgba(255,180,107,0.35)", "#ffb46b"], [c, "rgba(159,182,255,0.4)", "rgba(159,182,255,0.8)"]]
                  .sort((m, n) => n[0] - m[0])
                  .map(([w, fill, stroke]) => (
                    <path key={stroke} d={`M0 0 L60 ${-60 * w} L60 ${60 * w} Z`} fill={fill} stroke={stroke} />
                  ))}
                <text x="0" y={Math.max(60 * j, 60 * c) + 14} fill="rgba(255,255,255,0.6)" fontSize="10">{label}</text>
              </g>
            );
          })}
          {[-1, 0, 1, 2, 3, 4].map((l) => (
            <text key={l} x={px(l)} y="182" fill="rgba(255,255,255,0.55)" fontSize="10" textAnchor="middle">{["6 min", "1 h", "10 h", "4 d", "6 wk", "1 yr"][l + 1]}</text>
          ))}
          <text x="306" y="200" fill="rgba(255,255,255,0.55)" fontSize="10" textAnchor="middle">time after the burst (log scale); dashed: a jet with no edges</text>
        </svg>
        <p className="tmc-chart-caption">
          The afterglow fades as t<sup>−1</sup> while the beaming cone (blue) is narrower than the jet (orange). When the slowing jet's cone grows past the jet's edge, the light curve bends down to about t<sup>−2.3</sup>.
        </p>
      </div>
      <div className="tmc-headline-card tmc-tone-good">
        <div className="tmc-headline">Jet break after about {tText}</div>
        <div className="tmc-headline-sub">
          True energy <Sci n={eTrue} /> erg, {(f * 100).toPrecision(2)}% of what it seems
        </div>
        <div className="tmc-verdict">
          <span className="tmc-verdict-title">Its two jets light up just {(f * 100).toPrecision(2)}% of the sky, so for every burst we see, about {fmt(1 / f)} point elsewhere.</span>{" "}
          Narrower jets break sooner. Measuring the break gives the jet's width, and so the burst's real energy.
          {note && <> {note}</>}
        </div>
      </div>
    </>
  );
}

export default function RelativisticBeaming() {
  return (
    <div className="tmc" aria-label="Relativistic beaming visualization">
      <div className="tmc-header">
        <p className="tmc-title">The headlight effect</p>
      </div>
      <p className="tmc-explainer">
        <Katex tex="\sin\theta_\text{beam} = \frac{1}{\gamma}, \qquad \delta = \frac{1}{\gamma(1-\beta\cos\theta)}, \qquad S = S'\,\delta^{3+\alpha}" />
      </p>
      <HeadlightPanel />
      <p className="tmc-title" style={{ marginTop: "1.6rem" }}>Gamma-ray burst jets</p>
      <p className="tmc-explainer">
        <Katex tex="t_\text{jet} \approx 6.2\ \text{h}\left(\frac{E_\text{iso}}{10^{52}\,\text{erg}}\right)^{1/3}\left(\frac{n}{1\ \text{cm}^{-3}}\right)^{-1/3}\left(\frac{\theta_j}{0.1}\right)^{8/3}" />
      </p>
      <GrbPanel />
    </div>
  );
}
