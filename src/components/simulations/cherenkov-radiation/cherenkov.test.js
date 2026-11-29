import { describe, it, expect } from "vitest";
import {
  MEDIA, PARTICLES, betaFromKinetic, kineticFromBeta, thresholdBeta, thresholdKinetic,
  coneAngle, maxAngle, photonsPerCm, spectrum, airIndex, lightPoolRadius, ringRadius, formatBeta,
} from "./cherenkov";

const close = (a, b, pct) => Math.abs((a - b) / b) * 100 < pct;
const deg = (r) => (r * 180) / Math.PI;

describe("Cherenkov radiation physics", () => {
  it("in water, light travels at 0.75 c, so that is the threshold speed", () => {
    expect(close(thresholdBeta(MEDIA.water.n), 0.75, 0.1)).toBe(true);
  });

  it("an electron glows in water above about 0.26 MeV, a muon above 54 MeV, a proton above 480 MeV", () => {
    expect(close(thresholdKinetic(MEDIA.water.n, PARTICLES.electron.m), 0.262, 1)).toBe(true);
    expect(close(thresholdKinetic(MEDIA.water.n, PARTICLES.muon.m), 54.1, 1)).toBe(true);
    expect(close(thresholdKinetic(MEDIA.water.n, PARTICLES.proton.m), 480, 1)).toBe(true);
  });

  it("an electron needs about 21 MeV to glow in sea-level air", () => {
    expect(close(thresholdKinetic(MEDIA.air.n, PARTICLES.electron.m), 20.6, 2)).toBe(true);
  });

  it("the widest cone in water is about 41°, in air about 1.4°", () => {
    expect(close(deg(maxAngle(MEDIA.water.n)), 41.4, 0.5)).toBe(true);
    expect(close(deg(maxAngle(MEDIA.air.n)), 1.39, 1)).toBe(true);
  });

  it("below threshold there is no cone and no light", () => {
    expect(coneAngle(MEDIA.water.n, 0.7)).toBeNull();
    expect(photonsPerCm(MEDIA.water.n, 0.7)).toBe(0);
  });

  it("the cone opens as the particle speeds up", () => {
    expect(coneAngle(MEDIA.water.n, 0.8)).toBeLessThan(coneAngle(MEDIA.water.n, 0.99));
  });

  it("a fast muon in water gives about 210 visible photons per cm (Frank–Tamm)", () => {
    const n = photonsPerCm(MEDIA.water.n, 0.9999);
    expect(n).toBeGreaterThan(200);
    expect(n).toBeLessThan(225);
  });

  it("an alpha particle (charge 2) makes four times as many photons at the same speed", () => {
    expect(close(photonsPerCm(1.5, 0.95, 2) / photonsPerCm(1.5, 0.95, 1), 4, 1e-9)).toBe(true);
  });

  it("speed and kinetic energy convert back and forth", () => {
    const b = betaFromKinetic(1, PARTICLES.electron.m);
    expect(close(b, 0.941, 0.1)).toBe(true);
    expect(close(kineticFromBeta(b, PARTICLES.electron.m), 1, 1e-6)).toBe(true);
  });

  it("violet outnumbers red about three to one", () => {
    expect(close(spectrum(400) / spectrum(700), 3.06, 0.5)).toBe(true);
  });

  it("air thins with height, and a shower at 10 km lights a pool about 130 m in radius", () => {
    expect(airIndex(10) - 1).toBeLessThan(AIRN(0));
    const r = lightPoolRadius(10);
    expect(r).toBeGreaterThan(110);
    expect(r).toBeLessThan(150);
  });

  it("a ring on a detector wall 10 m away from a fast muon in water is about 8.8 m in radius", () => {
    expect(close(ringRadius(MEDIA.water.n, 0.9999, 10), 8.8, 1.5)).toBe(true);
  });

  it("speeds close to c show enough digits", () => {
    expect(formatBeta(0.5)).toBe("0.500");
    expect(formatBeta(0.99951)).toBe("0.99951");
  });
});

function AIRN(h) {
  return airIndex(h) - 1;
}
