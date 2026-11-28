import { describe, it, expect } from "vitest";
import { peaks, knParameter, dominanceFromTb, intrinsicTb, generations, totalOverSync, H_EV } from "./ssc";
import { hzToEv, ME_C2_EV } from "../synchrotron-radiation/synchrotron";

const close = (a, b, pct) => Math.abs((a - b) / b) * 100 < pct;

describe("Synchrotron self-Compton physics", () => {
  it("synchrotron peak is about 4.2 MHz × γ² × B (no Doppler boost)", () => {
    expect(close(peaks(1e4, 1, 1).sync, 4.2e14, 1)).toBe(true);
  });

  it("in the Thomson regime the second hump sits (4/3) γ² higher", () => {
    const p = peaks(100, 1, 1);
    expect(p.regime).toBe("thomson");
    expect(close(p.ic / p.sync, (4 / 3) * 100 * 100, 1e-6)).toBe(true);
  });

  it("no scattered photon carries more than the electron's own energy", () => {
    const g = 1e6;
    const d = 10;
    const p = peaks(g, 1, d);
    expect(p.regime).toBe("klein-nishina");
    expect(close(hzToEv(p.ic), d * g * ME_C2_EV, 0.01)).toBe(true);
  });

  it("Markarian 421-like blob: X-ray synchrotron, TeV-ish gamma rays", () => {
    const p = peaks(1e5, 0.1, 20);
    const eS = hzToEv(p.sync);
    const eC = hzToEv(p.ic);
    expect(eS).toBeGreaterThan(124); // X-rays
    expect(eS).toBeLessThan(1e5);
    expect(eC).toBeGreaterThan(1e11); // above 100 GeV
  });

  it("GRB 190114C-like afterglow scatters in the Thomson regime", () => {
    const p = peaks(2.4e4, 1, 100);
    expect(p.regime).toBe("thomson");
    expect(hzToEv(p.ic)).toBeGreaterThan(1e11);
  });

  it("at 10¹² K the two humps are equally bright, and twice as hot is 32× brighter", () => {
    expect(close(dominanceFromTb(1e12), 1, 1e-9)).toBe(true);
    expect(close(dominanceFromTb(2e12), 32, 1e-9)).toBe(true);
  });

  it("Doppler boosting lets an observed 10¹³ K source be 5 × 10¹¹ K in its own frame", () => {
    expect(close(intrinsicTb(1e13, 20), 5e11, 1e-9)).toBe(true);
  });

  it("each scattering generation multiplies the power by Y", () => {
    expect(generations(2, 3)).toEqual([1, 2, 4, 8]);
    expect(close(totalOverSync(0.5), 2, 1e-9)).toBe(true);
    expect(totalOverSync(1.2)).toBe(Infinity);
  });

  it("the Klein–Nishina parameter grows as γ³ B", () => {
    expect(close(knParameter(2e4, 1) / knParameter(1e4, 1), 8, 1e-6)).toBe(true);
  });

  it("h is consistent with the synchrotron module", () => {
    expect(close(hzToEv(1) / H_EV, 1, 1e-6)).toBe(true);
  });
});
