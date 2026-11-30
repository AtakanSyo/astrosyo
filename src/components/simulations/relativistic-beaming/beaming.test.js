import { describe, it, expect } from "vitest";
import {
  betaFromGamma, aberrate, beamAngle, doppler, boost, fractionWithin, jetCounterjet,
  jetBreakHours, beamingFraction, afterglow,
} from "./beaming";

const close = (a, b, pct) => Math.abs((a - b) / b) * 100 < pct;
const deg = (r) => (r * 180) / Math.PI;

describe("Relativistic beaming", () => {
  it("light sent sideways in the source frame ends up at sin θ = 1/γ", () => {
    const g = 10;
    expect(close(deg(aberrate(Math.PI / 2, betaFromGamma(g))), beamAngle(g), 1e-6)).toBe(true);
    expect(close(beamAngle(10), 5.74, 0.1)).toBe(true);
  });

  it("half of the light falls inside the 1/γ cone", () => {
    const g = 7;
    expect(close(fractionWithin(betaFromGamma(g), beamAngle(g)), 0.5, 1e-6)).toBe(true);
  });

  it("at rest nothing changes", () => {
    expect(close(deg(aberrate(1, 0)), deg(1), 1e-9)).toBe(true);
    expect(doppler(0, 37)).toBe(1);
  });

  it("head-on, δ = γ(1 + β) ≈ 2γ; straight behind, δ ≈ 1/(2γ)", () => {
    const g = 10;
    const b = betaFromGamma(g);
    expect(close(doppler(b, 0), g * (1 + b), 1e-6)).toBe(true);
    expect(close(doppler(b, 180), 1 / (g * (1 + b)), 1e-6)).toBe(true);
  });

  it("at γ = 10 a blob looks about 8,000 times brighter head-on (δ³), 60,000 with α = 0.7", () => {
    const d = doppler(betaFromGamma(10), 0);
    expect(close(boost(d, 0, 3), 7940, 1)).toBe(true);
    expect(boost(d, 0.7, 3)).toBeGreaterThan(5e4);
  });

  it("side-on to the motion (θ = 90°), δ = 1/γ: the source looks dimmer", () => {
    expect(close(doppler(betaFromGamma(5), 90), 0.2, 1e-6)).toBe(true);
  });

  it("jet/counterjet ratio for 0.92 c at 70°", () => {
    const r = jetCounterjet(0.92, 70, 0.7, 3);
    expect(r).toBeGreaterThan(8);
    expect(r).toBeLessThan(12);
  });

  it("a 10⁵² erg burst with a 0.1 rad jet in 1 cm⁻³ breaks at 6.2 h, and narrower jets break sooner", () => {
    expect(close(jetBreakHours(1e52, 1, 0.1 * 180 / Math.PI), 6.2, 1e-6)).toBe(true);
    expect(jetBreakHours(1e52, 1, 3)).toBeLessThan(jetBreakHours(1e52, 1, 6));
  });

  it("a 5° jet lights about 0.4% of the sky (two jets)", () => {
    expect(close(beamingFraction(5), 0.0038, 1)).toBe(true);
  });

  it("the light curve steepens from t⁻¹ to t⁻²·³ at the break", () => {
    const early = Math.log10(afterglow(0.01, 10) / afterglow(0.001, 10));
    const late = Math.log10(afterglow(10000, 10) / afterglow(1000, 10));
    expect(close(-early, 1.0, 1)).toBe(true);
    expect(close(-late, 2.3, 1)).toBe(true);
  });
});
