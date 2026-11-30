// Relativistic beaming: a source moving near the speed of light throws its
// light forward, like a headlight, and looks far brighter to anyone in front
// of it and far dimmer to anyone behind.
//
// For speed β = v/c and Lorentz factor γ = 1/√(1 − β²):
//   aberration   cos θ = (cos θ' + β) / (1 + β cos θ')    (θ' in the source's frame)
//                light sent out sideways (θ' = 90°) arrives at sin θ = 1/γ,
//                so half of all the light goes into a cone of half-angle 1/γ
//   Doppler      δ = 1 / (γ (1 − β cos θ))   frequencies × δ
//   brightness   a moving blob:    S = S' δ^(3+α)   (spectrum S ∝ ν^−α)
//                a steady jet:     S = S' δ^(2+α)
//   jet/counterjet ratio for blobs  R = ((1 + β cos θ)/(1 − β cos θ))^(3+α)
//
// Gamma-ray burst jets (Rhoads 1999; Sari, Piran & Halpern 1999): the
// afterglow's γ falls with time; once 1/γ is wider than the jet's opening
// angle θ_j we see its edge and the light curve steepens, at roughly
//   t_jet ≈ 6.2 h (E_iso/10⁵² erg)^(1/3) (n/1 cm⁻³)^(−1/3) (θ_j/0.1)^(8/3)
// (in the burst's frame). The true energy is only E_iso (1 − cos θ_j).

const positive = (x) => typeof x === "number" && Number.isFinite(x) && x > 0;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export const betaFromGamma = (g) => (positive(g) && g >= 1 ? Math.sqrt(1 - 1 / (g * g)) : null);

/** Lab-frame angle (radians) of light sent at angle θ' (radians) in the source frame. */
export function aberrate(thetaPrime, beta) {
  if (!Number.isFinite(thetaPrime) || !(beta >= 0 && beta < 1)) return null;
  const c = (Math.cos(thetaPrime) + beta) / (1 + beta * Math.cos(thetaPrime));
  return Math.acos(Math.max(-1, Math.min(1, c)));
}

/** Half-angle (degrees) of the cone holding half the light: sin θ = 1/γ. */
export const beamAngle = (gamma) => (positive(gamma) && gamma >= 1 ? deg(Math.asin(1 / gamma)) : null);

/** Doppler factor at angle θ (degrees) from the direction of motion. */
export function doppler(beta, thetaDeg) {
  if (!(beta >= 0 && beta < 1) || !Number.isFinite(thetaDeg)) return null;
  const g = 1 / Math.sqrt(1 - beta * beta);
  return 1 / (g * (1 - beta * Math.cos(rad(thetaDeg))));
}

/** Brightness boost δ^(k+α): k = 3 for a blob, 2 for a steady jet. */
export const boost = (delta, alpha = 0.7, k = 3) => (positive(delta) ? delta ** (k + alpha) : null);

/** Fraction of the light (counted in photons in the source frame) inside angle θ (degrees). */
export function fractionWithin(beta, thetaDeg) {
  if (!(beta >= 0 && beta < 1)) return null;
  // invert aberration: cos θ' = (cos θ − β)/(1 − β cos θ); isotropic → fraction = (1 − cos θ')/2
  const c = Math.cos(rad(thetaDeg));
  const cp = (c - beta) / (1 - beta * c);
  return (1 - cp) / 2;
}

/** Brightness ratio of the approaching to the receding side. */
export function jetCounterjet(beta, thetaDeg, alpha = 0.7, k = 3) {
  if (!(beta > 0 && beta < 1)) return null;
  const c = beta * Math.cos(rad(thetaDeg));
  return ((1 + c) / (1 - c)) ** (k + alpha);
}

/** Jet-break time (hours, burst frame). */
export function jetBreakHours(eIso, n, thetaJetDeg) {
  if (![eIso, n, thetaJetDeg].every(positive)) return null;
  return 6.2 * (eIso / 1e52) ** (1 / 3) * n ** (-1 / 3) * (rad(thetaJetDeg) / 0.1) ** (8 / 3);
}

/** Fraction of the sky lit by two opposite jets of half-angle θ_j (also true energy / E_iso). */
export const beamingFraction = (thetaJetDeg) => (positive(thetaJetDeg) ? 1 - Math.cos(rad(thetaJetDeg)) : null);

/** Afterglow flux (arbitrary units) against time (hours): t^−a1 before the break, t^−a2 after, smoothly joined. */
export function afterglow(tHours, tBreak, a1 = 1.0, a2 = 2.3, sharp = 3) {
  if (!positive(tHours) || !positive(tBreak)) return null;
  const x = tHours / tBreak;
  return ((x ** (a1 * sharp) + x ** (a2 * sharp)) ** (-1 / sharp));
}
