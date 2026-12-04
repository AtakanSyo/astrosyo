import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Every telescope review needs a priceTier so the "keep comparing" picks
// can find cheaper, similar and step-up alternatives.
// Tiers (typical US street price): budget < $250, entry $250–600,
// mid $600–1,500, high $1,500–3,000, premium > $3,000.
const TIERS = ['budget', 'entry', 'mid', 'high', 'premium'];
const dir = path.resolve(__dirname, '../pages/posts');

const reviews = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.mdx'))
  .map((f) => ({ file: f, fm: fs.readFileSync(path.join(dir, f), 'utf8').split('\n---')[0] }))
  .filter(({ fm }) => /^reviewType:/m.test(fm));

describe('review frontmatter', () => {
  it('finds the reviews', () => {
    expect(reviews.length).toBeGreaterThan(50);
  });

  it.each(reviews.map((r) => [r.file, r.fm]))('%s has a valid priceTier', (_file, fm) => {
    const tier = fm.match(/^priceTier:\s*(\S+)/m)?.[1];
    expect(TIERS).toContain(tier);
  });

  // Optional: `discontinued: true` keeps a review online but out of the
  // "keep comparing" suggestions. Leave it out for models still sold.
  it.each(reviews.map((r) => [r.file, r.fm]))('%s has a valid discontinued flag', (_file, fm) => {
    const v = fm.match(/^discontinued:\s*(.*)$/m)?.[1];
    if (v !== undefined) expect(v).toBe('true');
  });

  // specs standard: plain numbers, no units or quotes.
  // aperture and focalLength in mm (native, without reducers),
  // focalRatio = focalLength / aperture to one decimal, weight in kg.
  it.each(reviews.map((r) => [r.file, r.fm]))('%s has numeric specs in mm', (_file, fm) => {
    const get = (k) => fm.match(new RegExp(`^  ${k}:\\s*(.*)$`, 'm'))?.[1];
    const isNum = (v) => /^\d+(\.\d+)?$/.test(v ?? '');
    const [ap, fl, fr] = ['aperture', 'focalLength', 'focalRatio'].map(get);
    expect(isNum(ap) && isNum(fl) && isNum(fr)).toBe(true);
    expect(Math.abs(Number(fr) - Number(fl) / Number(ap))).toBeLessThanOrEqual(0.0501);
    const w = get('weight');
    if (w !== undefined) expect(isNum(w)).toBe(true);
  });
});
