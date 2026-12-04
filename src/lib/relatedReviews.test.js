import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { toReview, pickRelated, topTen, RATING_FLOOR, TIERS } from './relatedReviews.js';

const dir = path.resolve(__dirname, '../pages/posts');
const reviews = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.mdx'))
  .map((f) => [f.replace(/\.mdx$/, ''), matter(fs.readFileSync(path.join(dir, f), 'utf8')).data])
  .filter(([, fm]) => fm.subcategory === 'telescopes')
  .map(([slug, fm]) => toReview(slug, fm));
const bySlug = new Map(reviews.map((r) => [r.slug, r]));

describe('pickRelated on the real reviews', () => {
  it.each(reviews.map((r) => [r.slug]))('%s gets 4 valid, distinct picks', (slug) => {
    const picks = pickRelated(slug, reviews);
    expect(picks).toHaveLength(4);
    const slugs = picks.map((p) => p.review.slug);
    expect(new Set(slugs).size).toBe(4);
    expect(slugs).not.toContain(slug);
    for (const { review, slot } of picks) {
      expect(review.discontinued).toBe(false);
      if (slot !== 'related') expect(review.rating).toBeGreaterThanOrEqual(RATING_FLOOR);
    }
  });

  it('gives the same picks every time', () => {
    for (const r of reviews) {
      const a = pickRelated(r.slug, reviews).map((p) => p.review.slug);
      const b = pickRelated(r.slug, [...reviews].reverse()).map((p) => p.review.slug);
      expect(b).toEqual(a);
    }
  });

  it('labels match what the slot promises', () => {
    for (const r of reviews) {
      for (const { review, slot } of pickRelated(r.slug, reviews)) {
        if (slot === 'stepUp') expect(review.tier).toBeGreaterThan(r.tier);
        if (slot === 'cheaper') expect(review.tier).toBeLessThan(r.tier);
        if (slot === 'different') expect(review.family).not.toBe(r.family);
        if (slot === 'topPick') expect(topTen(reviews).map((t) => t.slug)).toContain(review.slug);
      }
    }
  });

  it('pairs obvious siblings', () => {
    const closest = (s) => pickRelated(s, reviews)[0].review.slug;
    expect(closest('celestron-nexstar-evolution-8-review')).toBe('celestron-nexstar-evolution-8-edgehd-review');
    expect(closest('celestron-starsense-10-review')).toBe('skywatcher-flextube-250p-review');
  });
});

describe('pickRelated rules', () => {
  const make = (slug, o = {}) =>
    toReview(slug, {
      title: slug,
      telescopeType: 'Dobsonian',
      priceTier: 'mid',
      rating: { overall: 8 },
      specs: { aperture: 200 },
      ...o,
    });

  it('puts hand-picked `related` slugs first', () => {
    const list = [
      make('a', { related: ['z'] }),
      make('b'),
      make('c'),
      make('z', { telescopeType: 'Refractor', priceTier: 'budget', specs: { aperture: 60 } }),
    ];
    const picks = pickRelated('a', list);
    expect(picks[0]).toMatchObject({ slot: 'related', label: 'Also compare' });
    expect(picks[0].review.slug).toBe('z');
  });

  it('never suggests a much smaller scope as the cheaper option', () => {
    const list = [
      make('big', { priceTier: 'entry', specs: { aperture: 203 } }),
      make('toy', { priceTier: 'budget', specs: { aperture: 76 } }),
    ];
    expect(pickRelated('big', list).find((p) => p.slot === 'cheaper')).toBeUndefined();
  });

  it('skips discontinued and low-rated scopes', () => {
    const list = [make('a'), make('gone', { discontinued: true }), make('bad', { rating: { overall: 4 } })];
    expect(pickRelated('a', list)).toEqual([]);
  });

  it('knows the price tiers in order', () => {
    expect(TIERS).toEqual(['budget', 'entry', 'mid', 'high', 'premium']);
    expect(bySlug.get('zhumell-z12-dobsonian-review').discontinued).toBe(true);
  });
});
