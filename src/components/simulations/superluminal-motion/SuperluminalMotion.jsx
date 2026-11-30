import { useEffect, useRef, useState } from "react";
import {
  apparentSpeed, bestAngle, maxApparentSpeed, minGamma, dopplerFactor, timeCompression, jetRatio,
  betaFromGamma, speedFromProperMotion, maxDistance, solveTwoSided,
} from "./superluminal";
import "../../../styles/telescopeMagnificationCalculator.css";
import "../../../styles/telescopeTools.css";
import "../../../styles/calculators.css";
import Katex from "../../Katex.jsx";

const rad = (d) => (d * Math.PI) / 180;
const fmt = (x) => (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2));
const BLOB = "#ffb46b";
const LIGHT = "#9fd8ff";

const JET_PRESETS = [
  { label: "M87", logG: 1, theta: 17, note: "In 1999 the Hubble Space Telescope tracked knots in the jet of the galaxy M87, 54 million light-years away, moving across the sky at about 6 c: the first superluminal motion seen in visible light." },
  { label: "3C 273", logG: 1, theta: 10, note: "One of the first two superluminal sources, found in 1971 by radio telescopes linked across the United States. Its blobs appear to move at roughly 5 to 10 c." },
  { label: "3C 279", logG: Math.log10(20), theta: 2.9, note: "A blazar whose jet points within a few degrees of us. Some of its blobs appear to move at around 20 c, which needs a Lorentz factor of at least 20." },
  { label: "GRS 1915+105", logG: Math.log10(2.55), theta: 70, note: "A black hole in our own galaxy. In 1994 Félix Mirabel and Luis Rodríguez watched it fire blobs both ways: one appearing to move at 1.25 c, the other at 0.65 c. Same speed, opposite directions." },
  { label: "Straight at us", logG: 1, theta: 0.5, note: "Aimed almost exactly at us, the blob barely seems to move at all, but its light is crammed into a tiny time and boosted thousands of times: a blazar." },
];

/* ───────────────────────── the illusion ───────────────────────── */

function IllusionPanel() {
  const p0 = JET_PRESETS[0];
  const [logG, setLogG] = useState(p0.logG);
  const [theta, setTheta] = useState(p0.theta);
  const [note, setNote] = useState(p0.note);
  const canvasRef = useRef(null);
  const stillRef = useRef(null);

  const gamma = 10 ** logG;
  const beta = betaFromGamma(gamma);
  const bApp = apparentSpeed(beta, theta);
  const best = bestAngle(beta);
  const bMax = maxApparentSpeed(gamma);
  const dop = dopplerFactor(beta, theta);
  const squeeze = timeCompression(beta, theta);

  const stateRef = useRef({});
  stateRef.current = { beta, theta };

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
    let t = 0;
    let pulses = [];
    let nextPulse = 0;
    let seen = null; // latest blob position to reach Earth (apparent offset)
    let trail = [];
    let holdUntil = 0;
    let lastKey = "";

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduce) stillRef.current?.();
    };

    const geo = () => {
      const screenX = W * 0.7;
      const core = { x: W * 0.07, y: H * 0.78 };
      return { screenX, core, c: (screenX - core.x) / 4.2 }; // light crosses the diagram in 4.2 s
    };

    function reset() {
      t = 0;
      pulses = [];
      nextPulse = 0;
      seen = null;
      trail = [];
      holdUntil = 0;
    }

    function step(dt) {
      const { beta: b, theta: th } = stateRef.current;
      const key = `${b.toFixed(5)}|${th}`;
      if (key !== lastKey) {
        lastKey = key;
        reset();
      }
      const { screenX, core, c } = geo();
      t += dt;
      const bx = core.x + b * c * t * Math.cos(rad(th));
      const by = core.y - b * c * t * Math.sin(rad(th));
      const done = bx > screenX - 4 || by < 14;
      while (!done && t >= nextPulse) {
        const tp = nextPulse;
        pulses.push({ x: core.x + b * c * tp * Math.cos(rad(th)), y: core.y - b * c * tp * Math.sin(rad(th)), t0: tp, off: b * c * tp * Math.sin(rad(th)) });
        nextPulse += 0.35;
      }
      pulses.forEach((p) => {
        p.front = p.x + c * (t - p.t0);
        if (!p.arrived && p.front >= screenX) {
          p.arrived = true;
          if (!seen || p.off > seen.off) seen = { off: p.off, at: t };
          trail.push(p.off);
        }
      });
      pulses = pulses.filter((p) => !p.arrived || t - p.t0 < 12);
      if ((done || t > 14) && !holdUntil) holdUntil = t + 2;
      if (holdUntil && t > holdUntil) reset();
      return { bx, by, done };
    }

    function draw({ bx, by, done }) {
      const { theta: th } = stateRef.current;
      const { screenX, core } = geo();
      ctx.fillStyle = "#05060b";
      ctx.fillRect(0, 0, W, H);

      // the jet's path
      ctx.strokeStyle = "rgba(255,180,107,0.25)";
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(core.x, core.y);
      ctx.lineTo(core.x + 2000 * Math.cos(rad(th)), core.y - 2000 * Math.sin(rad(th)));
      ctx.stroke();
      ctx.setLineDash([]);

      // light from each moment, heading for Earth (to the right)
      pulses.forEach((p) => {
        if (p.arrived) return;
        ctx.strokeStyle = LIGHT;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Math.max(p.x, p.front - 16), p.y);
        ctx.lineTo(p.front, p.y);
        ctx.stroke();
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.front - 16, p.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(255,180,107,0.35)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        ctx.fill();
      });

      // core and blob
      const glow = (x, y, r, col) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "#fff");
        g.addColorStop(0.35, col);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };
      glow(core.x, core.y, 14, "rgba(255,230,190,0.9)");
      if (!done) glow(bx, by, 10, BLOB);

      // the "screen": light arriving at Earth
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(screenX, 0, W - screenX, H);
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.moveTo(screenX, 0);
      ctx.lineTo(screenX, H);
      ctx.stroke();
      const skyX = (screenX + W) / 2;
      glow(skyX, core.y, 12, "rgba(255,230,190,0.9)");
      trail.forEach((off) => {
        ctx.fillStyle = "rgba(255,180,107,0.35)";
        ctx.beginPath();
        ctx.arc(skyX, core.y - off, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });
      if (seen) {
        glow(skyX, core.y - seen.off, 9, BLOB);
        ctx.strokeStyle = "rgba(255,255,255,0.3)";
        ctx.beginPath();
        ctx.moveTo(skyX + 18, core.y);
        ctx.lineTo(skyX + 18, core.y - seen.off);
        ctx.stroke();
      }

      ctx.font = "11px system-ui, sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.fillText("black hole", core.x - 18, core.y + 24);
      ctx.fillText(`blob at ${(stateRef.current.beta).toFixed(stateRef.current.beta > 0.99 ? 4 : 3)} c, ${th}° from our line of sight`, 10, 18);
      ctx.fillText("light heading to Earth →", screenX - 150, H - 10);
      ctx.textAlign = "center";
      ctx.fillText("what Earth sees", skyX, 18);
      ctx.fillText("(on the sky)", skyX, 32);
      ctx.textAlign = "left";
    }

    resize();
    if (reduce) {
      stillRef.current = () => {
        reset();
        let out = null;
        for (let i = 0; i < 600; i += 1) {
          out = step(1 / 30);
          if (holdUntil && t > holdUntil - 0.5) break;
        }
        draw(out);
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
      if (visible) draw(step(dt));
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
  }, [logG, theta]);

  // apparent speed against angle, for this γ
  const X1 = 90;
  const Y1 = Math.max(2, Math.ceil(bMax * 1.15));
  const px = (th) => 46 + (th / X1) * 520;
  const py = (v) => 16 + (1 - v / Y1) * 150;
  const pts = [];
  for (let th = 0.2; th <= X1; th += 0.2) pts.push(`${px(th).toFixed(1)},${py(apparentSpeed(beta, th)).toFixed(1)}`);

  return (
    <>
      <div className="tmc-presets" style={{ marginBottom: "0.8rem" }}>
        {JET_PRESETS.map((p) => (
          <button key={p.label} type="button" className="tmc-preset-btn" onClick={() => { setLogG(p.logG); setTheta(p.theta); setNote(p.note); }}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="tmc-fields">
        <div className="tmc-field">
          <label htmlFor="sl-g">Jet speed: Lorentz factor γ = {fmt(gamma)} ({beta.toFixed(beta > 0.99 ? 4 : 3)} c)</label>
          <input id="sl-g" type="range" min={Math.log10(1.05)} max={Math.log10(40)} step={0.002} value={logG} onChange={(e) => { setLogG(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="sl-t">Angle to our line of sight: {theta}°</label>
          <input id="sl-t" type="range" min={0.5} max={90} step={0.1} value={theta} onChange={(e) => { setTheta(Number(e.target.value)); setNote(""); }} />
        </div>
      </div>
      <div className="chart-wrap" style={{ padding: 0, overflow: "hidden", background: "#05060b" }}>
        <canvas
          ref={canvasRef}
          style={{ width: "100%", aspectRatio: "16 / 9", display: "block" }}
          aria-label={`Animation: a blob shoots out at ${beta.toFixed(3)} c, ${theta} degrees from our line of sight, chasing its own light, so on the sky it appears to move at ${fmt(bApp)} c`}
        />
      </div>
      <div className={`tmc-headline-card tmc-tone-${bApp > 1 ? "good" : "warn"}`}>
        <div className="tmc-headline">Appears to move at {fmt(bApp)} c{bApp > 1 ? ": faster than light" : ""}</div>
        <div className="tmc-headline-sub">
          Its light from {fmt(1 / squeeze)} years of travel reaches us in 1 year · Doppler boost δ = {fmt(dop)}
        </div>
        <div className="tmc-verdict">
          <span className="tmc-verdict-title">
            The blob nearly keeps up with its own light, so we see years of motion squeezed into months.
          </span>{" "}
          At this speed it looks fastest at {best.toFixed(1)}° from the line of sight, at {fmt(bMax)} c. Seeing {fmt(bApp)} c means the jet's Lorentz factor must be at least {fmt(minGamma(bApp))}.
          {note && <> {note}</>}
        </div>
      </div>
      <div className="chart-wrap">
        <svg viewBox="0 0 600 205" className="tmc-gauge-svg" style={{ maxHeight: 250 }} role="img" aria-label={`Apparent speed against angle for γ = ${fmt(gamma)}, peaking at ${fmt(bMax)} c at ${best.toFixed(1)} degrees`}>
          <line x1={px(0)} x2={px(90)} y1={py(1)} y2={py(1)} stroke="rgba(255,255,255,0.35)" strokeDasharray="4 4" />
          <text x={px(90)} y={py(1) - 5} fill="rgba(255,255,255,0.6)" fontSize="10" textAnchor="end">speed of light</text>
          <polyline points={pts.join(" ")} fill="none" stroke={BLOB} strokeWidth="2" />
          <circle cx={px(theta)} cy={py(bApp)} r="5" fill="#fff" />
          <line x1={px(best)} x2={px(best)} y1={py(bMax)} y2="166" stroke="rgba(255,180,107,0.4)" strokeDasharray="3 3" />
          {[0, 15, 30, 45, 60, 75, 90].map((th) => (
            <text key={th} x={px(th)} y="182" fill="rgba(255,255,255,0.55)" fontSize="10" textAnchor="middle">{th}°</text>
          ))}
          {[0, Y1 / 2, Y1].map((v) => (
            <text key={v} x="38" y={py(v) + 4} fill="rgba(255,255,255,0.55)" fontSize="10" textAnchor="end">{fmt(v)} c</text>
          ))}
          <text x="306" y="200" fill="rgba(255,255,255,0.55)" fontSize="10" textAnchor="middle">angle between the jet and our line of sight</text>
        </svg>
        <p className="tmc-chart-caption">
          Apparent speed against viewing angle for this jet. It peaks at βγ when the angle's cosine equals β, and fast jets look superluminal over a wide range of angles.
        </p>
      </div>
    </>
  );
}

/* ───────────────────────── two jets, one answer ───────────────────────── */

const TWO_PRESETS = [
  { label: "GRS 1915+105 (1994)", muA: 17.6, muR: 9.0, d: 12.5, note: "The first superluminal source found in our galaxy, by Mirabel and Rodríguez with the Very Large Array. Its distance has since been revised down to about 8.6 kpc." },
  { label: "GRO J1655−40 (1995)", muA: 54, muR: 45, d: 3.2, note: "Found by Robert Hjellming and Michael Rupen months later: two jets at about 0.92 c, almost side-on to us, so the two sides look nearly alike." },
];

function TwoSidedPanel() {
  const p0 = TWO_PRESETS[0];
  const [muA, setMuA] = useState(p0.muA);
  const [muR, setMuR] = useState(p0.muR);
  const [d, setD] = useState(p0.d);
  const [note, setNote] = useState(p0.note);
  const muRr = Math.min(muR, muA);
  const sol = solveTwoSided(muA, muRr, d);
  const dMax = maxDistance(muA, muRr);
  const bA = speedFromProperMotion(muA, d);
  const bR = speedFromProperMotion(muRr, d);
  const ok = sol && sol.physical;
  const ratio = ok ? jetRatio(sol.beta, sol.theta) : null;

  // schematic: jets at θ to the line of sight (Earth to the right)
  const cx = 300;
  const cy = 95;
  const L = 120;
  const th = ok ? sol.theta : (Math.acos(Math.min(1, sol?.betaCos ?? 0)) * 180) / Math.PI;
  const ax = cx + L * Math.cos(rad(th));
  const ay = cy - L * Math.sin(rad(th));
  const rx = cx - L * Math.cos(rad(th));
  const ry = cy + L * Math.sin(rad(th));

  return (
    <>
      <div className="tmc-presets" style={{ marginBottom: "0.8rem" }}>
        {TWO_PRESETS.map((p) => (
          <button key={p.label} type="button" className="tmc-preset-btn" onClick={() => { setMuA(p.muA); setMuR(p.muR); setD(p.d); setNote(p.note); }}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="tmc-fields">
        <div className="tmc-field">
          <label htmlFor="sl-ma">Approaching blob: {muA.toFixed(1)} milliarcseconds per day</label>
          <input id="sl-ma" type="range" min={1} max={80} step={0.1} value={muA} onChange={(e) => { setMuA(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="sl-mr">Receding blob: {muRr.toFixed(1)} milliarcseconds per day</label>
          <input id="sl-mr" type="range" min={0.5} max={80} step={0.1} value={muR} onChange={(e) => { setMuR(Number(e.target.value)); setNote(""); }} />
        </div>
        <div className="tmc-field">
          <label htmlFor="sl-d">Distance: {d.toFixed(1)} kpc ({(d * 3.2616).toFixed(1)} thousand light-years)</label>
          <input id="sl-d" type="range" min={0.5} max={25} step={0.1} value={d} onChange={(e) => { setD(Number(e.target.value)); setNote(""); }} />
        </div>
      </div>
      <div className="chart-wrap" style={{ background: "#05060b" }}>
        <svg viewBox="0 0 600 190" className="tmc-gauge-svg" style={{ maxHeight: 240 }} role="img" aria-label={ok ? `Two jets at ${sol.beta.toFixed(2)} c, ${sol.theta.toFixed(0)} degrees from our line of sight` : "No consistent solution at this distance"}>
          <line x1="20" x2="580" y1={cy} y2={cy} stroke="rgba(255,255,255,0.15)" strokeDasharray="4 4" />
          <text x="580" y={cy - 6} fill="rgba(255,255,255,0.55)" fontSize="10" textAnchor="end">to Earth →</text>
          <line x1={cx} y1={cy} x2={ax} y2={ay} stroke={BLOB} strokeWidth={ok ? 2 + Math.min(6, Math.log10(ratio)) * 1.2 : 2} strokeLinecap="round" />
          <line x1={cx} y1={cy} x2={rx} y2={ry} stroke={BLOB} strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />
          <circle cx={cx} cy={cy} r="7" fill="#fff" />
          <path d={`M ${cx + 40} ${cy} A 40 40 0 0 0 ${cx + 40 * Math.cos(rad(th))} ${cy - 40 * Math.sin(rad(th))}`} fill="none" stroke="rgba(255,255,255,0.5)" />
          <text x={cx + 48} y={cy - 12} fill="rgba(255,255,255,0.75)" fontSize="11">θ = {th.toFixed(0)}°</text>
          <text x={ax + 6} y={ay - 6} fill="rgba(255,255,255,0.75)" fontSize="11">approaching: looks like {bA.toFixed(2)} c</text>
          <text x={rx - 6} y={ry + 16} fill="rgba(255,255,255,0.6)" fontSize="11" textAnchor="end">receding: {bR.toFixed(2)} c</text>
        </svg>
        <p className="tmc-chart-caption">
          Side view of the two jets. Both move at the same speed; the one heading our way looks faster and brighter.
        </p>
      </div>
      <div className={`tmc-headline-card tmc-tone-${ok ? "good" : "warn"}`}>
        <div className="tmc-headline">
          {ok ? `True speed ${sol.beta.toFixed(2)} c at ${sol.theta.toFixed(0)}° to our line of sight` : "Impossible at this distance"}
        </div>
        <div className="tmc-headline-sub">
          β cos θ = {(sol?.betaCos ?? 0).toFixed(3)} from the two speeds alone · farthest possible distance {dMax.toFixed(1)} kpc
        </div>
        <div className="tmc-verdict">
          <span className="tmc-verdict-title">
            {ok
              ? `The approaching blob should look about ${ratio >= 100 ? ratio.toFixed(0) : ratio.toPrecision(2)}× brighter than the receding one.`
              : "Placed this far away, the blobs would have to move faster than light."}
          </span>{" "}
          Comparing the two blobs cancels the unknowns: their ratio fixes β cos θ, and the distance turns angular speed into real speed. No source can be farther than c / √(μ<sub>a</sub>μ<sub>r</sub>).
          {note && <> {note}</>}
        </div>
      </div>
    </>
  );
}

export default function SuperluminalMotion() {
  return (
    <div className="tmc" aria-label="Superluminal motion visualization">
      <div className="tmc-header">
        <p className="tmc-title">Chasing its own light</p>
      </div>
      <p className="tmc-explainer">
        <Katex tex="\beta_\text{app} = \frac{\beta \sin\theta}{1 - \beta\cos\theta} \;\le\; \beta\gamma" />
      </p>
      <IllusionPanel />
      <p className="tmc-title" style={{ marginTop: "1.6rem" }}>Two jets, one answer</p>
      <p className="tmc-explainer">
        <Katex tex="\beta\cos\theta = \frac{\mu_a - \mu_r}{\mu_a + \mu_r}" />
      </p>
      <TwoSidedPanel />
    </div>
  );
}
