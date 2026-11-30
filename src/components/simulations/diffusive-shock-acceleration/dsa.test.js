import { describe, it, expect } from "vitest";
import {
  compression, machFromCompression, spectralIndex, momentumIndex, radioIndex, gainPerCycle,
  escapePerCycle, indexFromCycles, maxEnergy, accelerationTime, monteCarlo, fitIndex, SECONDS_PER_YEAR,
} from "./dsa";

const close = (a, b, pct) => Math.abs((a - b) / b) * 100 < pct;

describe("Diffusive shock acceleration", () => {
  it("a strong shock compresses gas four times, a Mach 1 'shock' not at all", () => {
    expect(close(compression(1000), 4, 0.01)).toBe(true);
    expect(close(compression(1), 1, 1e-9)).toBe(true);
    expect(compression(0.5)).toBeNull();
  });

  it("Mach number and compression ratio invert each other", () => {
    expect(close(machFromCompression(compression(4.6)), 4.6, 1e-6)).toBe(true);
  });

  it("a strong shock makes the universal E⁻² spectrum, f(p) ∝ p⁻⁴, and radio index 0.5", () => {
    expect(spectralIndex(4)).toBe(2);
    expect(momentumIndex(4)).toBe(4);
    expect(radioIndex(2)).toBe(0.5);
  });

  it("weaker shocks make steeper spectra: Mach 4.6 gives a radio index near 0.6", () => {
    const a = radioIndex(spectralIndex(compression(4.6)));
    expect(a).toBeGreaterThan(0.57);
    expect(a).toBeLessThan(0.63);
  });

  it("gain and escape per cycle give the same index as the formula (small β)", () => {
    const beta = 1e-4;
    expect(close(indexFromCycles(beta, 4), spectralIndex(4), 0.1)).toBe(true);
    expect(close(indexFromCycles(beta, 2.5), spectralIndex(2.5), 0.1)).toBe(true);
  });

  it("a 5000 km/s shock gains about 1.7% per round trip", () => {
    expect(close(gainPerCycle(5e6 / 299792458, 4), 0.0167, 1)).toBe(true);
    expect(close(escapePerCycle(5e6 / 299792458, 4), 0.0167, 1)).toBe(true);
  });

  it("the Monte Carlo spectrum has the predicted slope", () => {
    const beta = 0.02;
    const sample = monteCarlo(beta, 4, 40000, 7);
    const s = fitIndex(sample, 3);
    expect(Math.abs(s - indexFromCycles(beta, 4))).toBeLessThan(0.12);
  });

  it("a young supernova remnant with an amplified field reaches about a PeV", () => {
    const E = maxEnergy(5e6, 1e-8, 1000 * SECONDS_PER_YEAR); // 5000 km/s, 100 µG, 1000 yr
    expect(E).toBeGreaterThan(5e14);
    expect(E).toBeLessThan(2e15);
  });

  it("iron nuclei (Z = 26) reach 26 times higher energy", () => {
    expect(close(maxEnergy(5e6, 1e-9, 1e10, 26) / maxEnergy(5e6, 1e-9, 1e10, 1), 26, 1e-9)).toBe(true);
  });

  it("acceleration time and maximum energy agree", () => {
    const t = 3e10;
    const E = maxEnergy(4e6, 3e-10, t);
    expect(close(accelerationTime(E, 4e6, 3e-10), t, 1e-9)).toBe(true);
  });
});
