// First-order Fermi acceleration, or diffusive shock acceleration (DSA):
// how shock waves turn a few particles into cosmic rays.
//
// A shock moves through gas at speed u₁. In the shock's own frame, gas flows
// in at u₁ and leaves, compressed, at u₂ = u₁/r. Magnetic irregularities
// carried by the gas scatter fast particles back and forth across the shock.
// Every crossing is a head-on collision with gas coming the other way, so a
// particle gains energy each time (Axford, Leer & Skadron 1977; Krymsky 1977;
// Bell 1978; Blandford & Ostriker 1978).
//
// For a fast particle (v ≈ c) and β = u₁/c:
//   compression ratio   r = (γ+1)M² / ((γ−1)M² + 2)   → 4 for a strong shock (γ = 5/3)
//   gain per round trip ⟨ΔE/E⟩ = (4/3)(u₁ − u₂)/c = (4/3)(1 − 1/r) β
//   escape per round trip P = 4u₂/c = 4β/r  (carried away downstream)
//   energy spectrum     N(E) ∝ E^(−s),  s = (r + 2)/(r − 1)   → 2 for r = 4
//   radio spectrum      S_ν ∝ ν^(−α),   α = (s − 1)/2         → 0.5
// The spectrum depends only on r, not on the shock speed or the field.
//
// How high it can go (Bohm diffusion, κ = r_L c/3, strong shock):
//   acceleration time   t_acc ≈ 20 κ / u₁² = 20 E / (3 Z e B u₁²)
//   so in a time t      E_max ≈ (3/20) Z e B u₁² t

export const GAMMA_GAS = 5 / 3;
export const E_CHARGE = 1.602176634e-19; // C
export const SECONDS_PER_YEAR = 365.25 * 86400;
export const KNEE_EV = 3e15;

const positive = (x) => typeof x === "number" && Number.isFinite(x) && x > 0;

/** Compression ratio for sonic Mach number M (null below M = 1, where there is no shock). */
export function compression(M, g = GAMMA_GAS) {
  if (!positive(M) || M < 1) return null;
  return ((g + 1) * M * M) / ((g - 1) * M * M + 2);
}

/** Mach number that gives compression ratio r (inverse of compression). */
export function machFromCompression(r, g = GAMMA_GAS) {
  const rMax = (g + 1) / (g - 1);
  if (!positive(r) || r < 1 || r >= rMax) return null;
  return Math.sqrt((2 * r) / (g + 1 - r * (g - 1)));
}

/** Power-law index s of the energy spectrum, N(E) ∝ E^−s. */
export const spectralIndex = (r) => (positive(r) && r > 1 ? (r + 2) / (r - 1) : null);

/** Index q of the momentum distribution, f(p) ∝ p^−q. */
export const momentumIndex = (r) => (positive(r) && r > 1 ? (3 * r) / (r - 1) : null);

/** Radio (synchrotron) spectral index α, S_ν ∝ ν^−α, from electrons with index s. */
export const radioIndex = (s) => (positive(s) ? (s - 1) / 2 : null);

/** Mean fractional energy gain per round trip across the shock. */
export const gainPerCycle = (beta, r) => (positive(beta) && positive(r) && r > 1 ? (4 / 3) * (1 - 1 / r) * beta : null);

/** Probability of being swept away downstream per round trip. */
export const escapePerCycle = (beta, r) => (positive(beta) && positive(r) ? Math.min(1, (4 * beta) / r) : null);

/** The spectral index that the gain and escape imply: s = 1 + ln(1/(1−P)) / ln(1+g). */
export function indexFromCycles(beta, r) {
  const g = gainPerCycle(beta, r);
  const P = escapePerCycle(beta, r);
  if (g === null || P === null || P >= 1) return null;
  return 1 + Math.log(1 / (1 - P)) / Math.log(1 + g);
}

/** Maximum energy (eV) reached in time t (s) for shock speed u (m/s), field B (tesla), charge Z. */
export function maxEnergy(u, B, t, Z = 1) {
  if (![u, B, t, Z].every(positive)) return null;
  return (0.15 * Z * E_CHARGE * B * u * u * t) / E_CHARGE; // J → eV: divide by e
}

/** Time (s) to reach energy E (eV) at shock speed u (m/s) in field B (tesla). */
export function accelerationTime(E, u, B, Z = 1) {
  if (![E, u, B, Z].every(positive)) return null;
  return (20 * E) / (3 * Z * B * u * u);
}

/** Simulate many particles; returns their final energies (in units of the injection energy). */
export function monteCarlo(beta, r, n = 20000, seed = 1, maxCycles = 4000) {
  const g = gainPerCycle(beta, r);
  const P = escapePerCycle(beta, r);
  if (g === null || P === null) return null;
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    let E = 1;
    for (let k = 0; k < maxCycles; k += 1) {
      E *= 1 + g;
      if (rand() < P) break;
    }
    out[i] = E;
  }
  return out;
}

/** Fit the power-law index of the integral spectrum N(>E) of a sample (log–log least squares). */
export function fitIndex(energies, minE = 1.5) {
  const sorted = Array.from(energies).filter((e) => e >= minE).sort((a, b) => b - a);
  if (sorted.length < 50) return null;
  const xs = [];
  const ys = [];
  const step = Math.max(1, Math.floor(sorted.length / 200));
  for (let i = step; i < sorted.length * 0.99; i += step) {
    xs.push(Math.log(sorted[i]));
    ys.push(Math.log(i + 1));
  }
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (ys[i] - my);
    den += (x - mx) ** 2;
  });
  return 1 - num / den; // N(>E) ∝ E^(1−s)
}

/** Format an energy in eV. */
export function formatEv(ev) {
  if (!Number.isFinite(ev)) return "—";
  const units = [[1e18, "EeV"], [1e15, "PeV"], [1e12, "TeV"], [1e9, "GeV"], [1e6, "MeV"], [1e3, "keV"], [1, "eV"]];
  const [div, u] = units.find(([d]) => ev >= d) ?? units[units.length - 1];
  const v = ev / div;
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u}`;
}
