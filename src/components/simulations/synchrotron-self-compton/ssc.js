// Synchrotron self-Compton (SSC): one population of fast electrons, in one
// magnetised blob of plasma, makes light twice. Spiralling in the magnetic
// field they give off synchrotron radiation; then the same electrons collide
// with those synchrotron photons and kick them up to far higher energies by
// inverse Compton scattering. The result is a spectrum with two humps.
//
// In the blob's own frame, for electrons of Lorentz factor γ in field B:
//   synchrotron peak     ν'_s ≈ (3/2) γ² ν_g = 4.2 MHz × γ² × B[G]
//   inverse Compton      ν'_c ≈ (4/3) γ² ν'_s          (Thomson regime)
//   but never above the electron's own energy: h ν'_c ≤ γ mₑc²
//   (the Klein–Nishina limit, reached when γ h ν'_s ≳ mₑc²)
// Seen from Earth, a blob moving towards us with Doppler factor δ has every
// frequency multiplied by δ.
//
// How bright the second hump is compared with the first:
//   L_IC / L_sync = U_rad / U_B   (energy in photons / energy in field)
//
// The inverse Compton limit (Kellermann & Pauliny-Toth 1969): for a radio
// source of brightness temperature T_b, roughly
//   L_IC / L_sync ≈ (T_b / 10¹² K)⁵
// Each scattering generation is that much brighter than the last, so above
// about 10¹² K the electrons lose all their energy almost at once.

import { criticalFrequency, hzToEv, ME_C2_EV } from "../synchrotron-radiation/synchrotron";

export const H_EV = 4.135667696e-15; // eV s
export const T_LIMIT = 1e12; // K

const positive = (x) => typeof x === "number" && Number.isFinite(x) && x > 0;

/** Klein–Nishina parameter γ h ν'_s / mₑc²: above about 1 the scattering weakens. */
export function knParameter(gamma, bGauss) {
  const nu = criticalFrequency(gamma, bGauss);
  return nu === null ? null : (gamma * hzToEv(nu)) / ME_C2_EV;
}

/** The two peaks as seen from Earth (Hz), and which regime the scattering is in. */
export function peaks(gamma, bGauss, doppler) {
  const nuS = criticalFrequency(gamma, bGauss);
  if (nuS === null || !positive(doppler)) return null;
  const thomson = (4 / 3) * gamma * gamma * nuS;
  const cap = (gamma * ME_C2_EV) / H_EV;
  const kn = thomson > cap;
  return {
    sync: doppler * nuS,
    ic: doppler * Math.min(thomson, cap),
    regime: kn ? "klein-nishina" : "thomson",
    x: knParameter(gamma, bGauss),
  };
}

/** L_IC / L_sync for a source at brightness temperature T (K), in its own frame. */
export const dominanceFromTb = (T) => (positive(T) ? (T / T_LIMIT) ** 5 : null);

/** The brightness temperature in the blob's own frame. */
export const intrinsicTb = (Tobs, doppler) => (positive(Tobs) && positive(doppler) ? Tobs / doppler : null);

/** Relative power in synchrotron and each generation of scattering. */
export function generations(Y, n = 3) {
  if (!positive(Y)) return null;
  return Array.from({ length: n + 1 }, (_, k) => Y ** k);
}

/** Total power relative to synchrotron alone (a geometric series; infinite at Y ≥ 1). */
export const totalOverSync = (Y) => (positive(Y) && Y < 1 ? 1 / (1 - Y) : Infinity);

/** A log-parabola hump for drawing: νF_ν relative to its peak. */
export const hump = (logNu, logPeak, width) => 10 ** (-width * (logNu - logPeak) ** 2);
