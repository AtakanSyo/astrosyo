// Cherenkov radiation: light given off by a charged particle moving through a
// medium faster than light itself travels in that medium (c/n). Nothing beats
// c in vacuum; in water light is slowed to 0.75 c, and an electron at 0.9 c
// outruns it. Each point along the track sends out a wavelet of light; when
// the particle is faster than the wavelets, they pile up into a cone, like the
// wake of a boat or the shock cone of a supersonic jet.
//
// For a particle of speed β = v/c in a medium of refractive index n:
//   threshold          β > 1/n          (γ_th = 1/√(1 − 1/n²))
//   emission angle     cos θ = 1/(n β)  (widest, θ_max = arccos(1/n), as β → 1)
//   photons per length (Frank–Tamm, charge z e, between wavelengths λ₁ and λ₂)
//                      dN/dx = 2π α z² sin²θ (1/λ₁ − 1/λ₂)
//   spectrum           dN/dλ ∝ 1/λ²: most photons are blue and ultraviolet
//
// In air the index falls with height: n − 1 ≈ 2.93 × 10⁻⁴ e^(−h / 8.4 km),
// so the cone is under 1.5° wide and lights a pool on the ground ~120 m across.

export const ALPHA = 1 / 137.035999;
export const AIR_N0 = 2.93e-4; // n − 1 at sea level
export const SCALE_HEIGHT_KM = 8.4;

export const MEDIA = {
  air: { label: "Air (sea level)", n: 1 + AIR_N0 },
  aerogel: { label: "Silica aerogel", n: 1.03 },
  ice: { label: "Ice", n: 1.31 },
  water: { label: "Water", n: 1.333 },
  glass: { label: "Glass", n: 1.5 },
  diamond: { label: "Diamond", n: 2.42 },
};

// rest energies in MeV, charge in units of e
export const PARTICLES = {
  electron: { label: "Electron", m: 0.51099895, z: 1 },
  muon: { label: "Muon", m: 105.6583755, z: 1 },
  pion: { label: "Pion", m: 139.57039, z: 1 },
  proton: { label: "Proton", m: 938.27208816, z: 1 },
  alpha: { label: "Alpha particle", m: 3727.3794, z: 2 },
};

const positive = (x) => typeof x === "number" && Number.isFinite(x) && x > 0;

/** Speed β for kinetic energy K (MeV) and rest energy m (MeV). */
export function betaFromKinetic(K, m) {
  if (!positive(K) || !positive(m)) return null;
  const g = 1 + K / m;
  return Math.sqrt(1 - 1 / (g * g));
}

/** Kinetic energy (MeV) of a particle of rest energy m moving at β. */
export function kineticFromBeta(beta, m) {
  if (!positive(beta) || beta >= 1 || !positive(m)) return null;
  return m * (1 / Math.sqrt(1 - beta * beta) - 1);
}

/** Lowest speed that glows in a medium of index n. */
export const thresholdBeta = (n) => (positive(n) && n > 1 ? 1 / n : null);

/** Lowest kinetic energy (MeV) that glows. */
export function thresholdKinetic(n, m) {
  if (!positive(n) || n <= 1 || !positive(m)) return null;
  return m * (1 / Math.sqrt(1 - 1 / (n * n)) - 1);
}

/** Cone angle θ (radians) between the light and the track, or null below threshold. */
export function coneAngle(n, beta) {
  if (!positive(n) || !positive(beta)) return null;
  const c = 1 / (n * beta);
  return c < 1 ? Math.acos(c) : null;
}

/** The widest cone a medium allows (β → 1). */
export const maxAngle = (n) => coneAngle(n, 1);

/** Photons per centimetre of track between λ1 and λ2 (nm), Frank–Tamm. */
export function photonsPerCm(n, beta, z = 1, l1 = 400, l2 = 700) {
  const th = coneAngle(n, beta);
  if (th === null) return 0;
  const perNm = 2 * Math.PI * ALPHA * z * z * (1 / l1 - 1 / l2);
  return perNm * 1e7 * Math.sin(th) ** 2;
}

/** Relative number of photons per unit wavelength (∝ 1/λ²), normalised at 400 nm. */
export const spectrum = (lambdaNm) => (positive(lambdaNm) ? (400 / lambdaNm) ** 2 : null);

/** Refractive index of air at height h (km). */
export const airIndex = (hKm) => 1 + AIR_N0 * Math.exp(-Math.max(0, hKm) / SCALE_HEIGHT_KM);

/** Radius (m) of the pool of light on the ground from light made at height h (km). */
export function lightPoolRadius(hKm) {
  const th = maxAngle(airIndex(hKm));
  return th === null || !positive(hKm) ? null : hKm * 1000 * Math.tan(th);
}

/** Ring radius on a detector wall a distance d away (same units as d). */
export function ringRadius(n, beta, d) {
  const th = coneAngle(n, beta);
  return th === null || !positive(d) ? null : d * Math.tan(th);
}

/** Format an energy given in MeV. */
export function formatMeV(mev) {
  if (!Number.isFinite(mev)) return "—";
  const ev = mev * 1e6;
  const units = [
    [1e12, "TeV"],
    [1e9, "GeV"],
    [1e6, "MeV"],
    [1e3, "keV"],
    [1, "eV"],
  ];
  const [div, u] = units.find(([d]) => ev >= d) ?? units[units.length - 1];
  const v = ev / div;
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u}`;
}

/** "0.99950" style speeds: enough nines to see how close to c. */
export function formatBeta(beta) {
  if (!Number.isFinite(beta)) return "—";
  if (beta < 0.99) return beta.toFixed(3);
  const nines = Math.min(8, Math.floor(-Math.log10(1 - beta)));
  return beta.toFixed(nines + 2);
}
