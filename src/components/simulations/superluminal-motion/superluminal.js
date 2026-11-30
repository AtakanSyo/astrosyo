// Superluminal motion: blobs in radio jets that seem to cross the sky faster
// than light. They aren't; it is an illusion of light-travel time, predicted
// by Martin Rees in 1966 and first seen in 1971 (3C 279, 3C 273).
//
// A blob moving at β = v/c at angle θ to our line of sight chases its own
// light. Light it sends out a time t apart reaches us only t(1 − β cos θ)
// apart, while the blob has moved β c t sin θ across the sky. So it appears
// to move at
//   β_app = β sin θ / (1 − β cos θ)
// This is largest at cos θ = β, where β_app = βγ; so seeing β_app means the
// jet's Lorentz factor is at least γ_min = √(1 + β_app²).
//
// Doppler factor δ = 1 / (γ (1 − β cos θ)): frequencies are multiplied by δ,
// and a blob's brightness by about δ³ (δ^(3+α) for a spectrum S ∝ ν^−α).
//
// Two-sided jets (Mirabel & Rodríguez 1994): with proper motions μ_a, μ_r of
// the approaching and receding blobs,
//   β cos θ = (μ_a − μ_r) / (μ_a + μ_r)
// and with the distance D, β_app = μ D / c gives β and θ separately. D can't
// exceed c / √(μ_a μ_r), or β would exceed 1.

const positive = (x) => typeof x === "number" && Number.isFinite(x) && x > 0;
const rad = (deg) => (deg * Math.PI) / 180;

// 1 mas/day at 1 kpc = 1 au/day = 1731.5 km/s
export const MAS_DAY_KPC_IN_C = 149597870.7 / 86400 / 299792.458;

export const betaFromGamma = (g) => (positive(g) && g >= 1 ? Math.sqrt(1 - 1 / (g * g)) : null);

/** Apparent transverse speed in units of c, for speed β at angle θ (degrees) to the line of sight. */
export function apparentSpeed(beta, thetaDeg) {
  if (!positive(beta) || beta >= 1 || !Number.isFinite(thetaDeg)) return null;
  const t = rad(thetaDeg);
  return (beta * Math.sin(t)) / (1 - beta * Math.cos(t));
}

/** The angle (degrees) that makes a jet of speed β look fastest. */
export const bestAngle = (beta) => (positive(beta) && beta < 1 ? (Math.acos(beta) * 180) / Math.PI : null);

/** The fastest a jet of Lorentz factor γ can appear: βγ. */
export const maxApparentSpeed = (gamma) => {
  const b = betaFromGamma(gamma);
  return b === null ? null : b * gamma;
};

/** Smallest Lorentz factor that can produce an apparent speed β_app. */
export const minGamma = (betaApp) => (Number.isFinite(betaApp) && betaApp >= 0 ? Math.sqrt(1 + betaApp * betaApp) : null);

/** Doppler factor δ for speed β at angle θ (degrees). */
export function dopplerFactor(beta, thetaDeg) {
  if (!positive(beta) || beta >= 1) return null;
  const g = 1 / Math.sqrt(1 - beta * beta);
  return 1 / (g * (1 - beta * Math.cos(rad(thetaDeg))));
}

/** How much time is squeezed: Earth time between snapshots ÷ the jet's own (lab-frame) time. */
export const timeCompression = (beta, thetaDeg) => (positive(beta) && beta < 1 ? 1 - beta * Math.cos(rad(thetaDeg)) : null);

/** Brightness ratio of the approaching to the receding jet, for blobs (exponent 3 + α). */
export function jetRatio(beta, thetaDeg, alpha = 0.7) {
  if (!positive(beta) || beta >= 1) return null;
  const c = beta * Math.cos(rad(thetaDeg));
  return ((1 + c) / (1 - c)) ** (3 + alpha);
}

/** Apparent speed (c) of a proper motion μ (mas/day) at distance D (kpc). */
export const speedFromProperMotion = (mu, dKpc) => (positive(mu) && positive(dKpc) ? mu * dKpc * MAS_DAY_KPC_IN_C : null);

/** Largest distance (kpc) consistent with both jets moving slower than light. */
export const maxDistance = (muA, muR) => (positive(muA) && positive(muR) ? 1 / (MAS_DAY_KPC_IN_C * Math.sqrt(muA * muR)) : null);

/** Solve a two-sided jet: β and θ (degrees) from both proper motions (mas/day) and distance (kpc). */
export function solveTwoSided(muA, muR, dKpc) {
  if (!positive(muA) || !positive(muR) || !positive(dKpc) || muR > muA) return null;
  const bc = (muA - muR) / (muA + muR);
  const bs = speedFromProperMotion(muA, dKpc) * (1 - bc);
  const beta = Math.hypot(bc, bs);
  const theta = (Math.atan2(bs, bc) * 180) / Math.PI;
  return { beta, theta, betaCos: bc, physical: beta < 1 };
}
