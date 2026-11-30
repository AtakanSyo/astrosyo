import { describe, it, expect } from "vitest";
import {
  apparentSpeed, bestAngle, maxApparentSpeed, minGamma, dopplerFactor, timeCompression, jetRatio,
  betaFromGamma, speedFromProperMotion, maxDistance, solveTwoSided,
} from "./superluminal";

const close = (a, b, pct) => Math.abs((a - b) / b) * 100 < pct;

describe("Superluminal motion", () => {
  it("side-on, a jet appears to move at its true speed", () => {
    expect(close(apparentSpeed(0.9, 90), 0.9, 1e-9)).toBe(true);
  });

  it("at the best angle cos θ = β, the apparent speed is βγ", () => {
    const g = 10;
    const b = betaFromGamma(g);
    expect(close(apparentSpeed(b, bestAngle(b)), maxApparentSpeed(g), 1e-6)).toBe(true);
    expect(close(maxApparentSpeed(g), 9.95, 0.1)).toBe(true);
  });

  it("no angle beats βγ", () => {
    const b = betaFromGamma(5);
    for (let th = 1; th < 90; th += 1) expect(apparentSpeed(b, th)).toBeLessThanOrEqual(maxApparentSpeed(5) + 1e-9);
  });

  it("an apparent speed of 6c needs γ of at least 6.1", () => {
    expect(close(minGamma(6), 6.08, 0.1)).toBe(true);
  });

  it("pointing straight at us, a blob hardly moves on the sky but is hugely boosted", () => {
    const b = betaFromGamma(10);
    expect(apparentSpeed(b, 0.01)).toBeLessThan(0.1);
    expect(close(dopplerFactor(b, 0), 2 * 10 * b + 1 / 10, 0.5)).toBe(true); // δ = γ(1+β) head-on
  });

  it("time is squeezed by 1 − β cos θ", () => {
    expect(close(timeCompression(0.99, 0), 0.01, 1e-6)).toBe(true);
  });

  it("GRS 1915+105: 0.92 c at 70° looks like 1.25 c towards us and 0.65 c away", () => {
    expect(close(apparentSpeed(0.92, 70), 1.26, 1.5)).toBe(true);
    expect(close(apparentSpeed(0.92, 250) * -1, 0.66, 1.5)).toBe(true);
  });

  it("solving GRS 1915+105 from its proper motions gives about 0.92 c at 70°", () => {
    const s = solveTwoSided(17.6, 9.0, 12.5);
    expect(close(s.beta, 0.92, 1.5)).toBe(true);
    expect(close(s.theta, 70, 1.5)).toBe(true);
    expect(close(maxDistance(17.6, 9.0), 13.7, 1)).toBe(true);
  });

  it("GRO J1655−40 solves to about 0.91 c at 84°", () => {
    const s = solveTwoSided(54, 45, 3.2);
    expect(close(s.beta, 0.91, 1.5)).toBe(true);
    expect(close(s.theta, 84, 1.5)).toBe(true);
  });

  it("beyond the maximum distance the solution would need β > 1", () => {
    expect(solveTwoSided(17.6, 9.0, 15).physical).toBe(false);
  });

  it("1 mas/day at 1 kpc is about 0.0058 c", () => {
    expect(close(speedFromProperMotion(1, 1), 0.005776, 0.1)).toBe(true);
  });

  it("the approaching jet outshines the receding one", () => {
    expect(jetRatio(0.92, 70)).toBeGreaterThan(5);
  });
});
