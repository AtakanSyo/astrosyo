import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { calculatorSlugs } from '../config/calculatorSlugs.js';
import { pickStories, toStory } from './storyPicks.js';

const dir = path.resolve(__dirname, '../pages/posts');
const calcSet = new Set(calculatorSlugs);
const posts = fs
  .readdirSync(dir)
  .filter((f) => /\.mdx?$/.test(f))
  .map((f) => [f.replace(/\.mdx?$/, ''), matter(fs.readFileSync(path.join(dir, f), 'utf8')).data]);
const cats = (fm) => [].concat(fm.category ?? fm.categories ?? []).map((c) => String(c).toLowerCase());
const stories = posts
  .filter(([slug, fm]) => !fm.hidden && cats(fm).includes('simulation') && !calcSet.has(slug))
  .map(([slug, fm]) => toStory(slug, fm));
const pick = (slug) => pickStories(slug, stories);
const slugs = (slug) => pick(slug).map((p) => p.story.slug);

describe('story picks on the real stories', () => {
  it.each(stories.map((s) => [s.slug]))('%s gets 4 distinct other stories', (slug) => {
    const got = slugs(slug);
    expect(got).toHaveLength(4);
    expect(new Set(got).size).toBe(4);
    expect(got).not.toContain(slug);
    for (const s of got) expect(stories.some((x) => x.slug === s)).toBe(true);
  });

  it('is the same on every build', () => {
    for (const s of stories) expect(pick(s.slug)).toEqual(pick(s.slug));
  });

  it('leads with the next story in a series', () => {
    expect(slugs('superluminal-motion')[0]).toBe('relativistic-beaming');
    expect(slugs('earth')[0]).toBe('moon');
    expect(slugs('thomson-scattering')[0]).toBe('compton-scattering');
    expect(pick('earth')[0].slot).toBe('next');
  });

  it('has no "next" after the last story of a series', () => {
    expect(pick('pluto').some((p) => p.slot === 'next')).toBe(false);
  });

  it('keeps size comparisons of giant planets together', () => {
    for (const s of slugs('saturn-jupiter-size-comparison')) {
      expect(stories.find((x) => x.slug === s).topics).toContain('giant-planets');
    }
  });
});

describe('story picks on made-up stories', () => {
  const s = (slug, topics, extra = {}) => toStory(slug, { title: slug, topics, storyType: 'physics', pubDate: '2026-01-01', ...extra });

  it('prefers more shared topics, then the same type, then newer', () => {
    const all = [
      s('me', ['jets', 'relativity']),
      s('one', ['jets'], { pubDate: '2026-06-01' }),
      s('two', ['jets', 'relativity']),
      s('other-type', ['jets'], { storyType: 'stars', pubDate: '2026-09-01' }),
      s('older', ['jets'], { pubDate: '2025-01-01' }),
    ];
    expect(pickStories('me', all, 3).map((p) => p.story.slug)).toEqual(['two', 'one', 'older']);
  });

  it('falls back to the newest of the same type when nothing shares a topic', () => {
    const all = [
      s('me', ['history']),
      s('a', ['jets'], { pubDate: '2026-03-01' }),
      s('b', ['jets'], { storyType: 'stars', pubDate: '2026-12-01' }),
      s('c', ['jets'], { pubDate: '2026-05-01' }),
      s('d', ['jets'], { storyType: 'stars', pubDate: '2026-02-01' }),
    ];
    const got = pickStories('me', all, 3);
    expect(got.map((p) => p.story.slug)).toEqual(['c', 'a', 'b']);
    expect(got.every((p) => p.slot === 'more')).toBe(true);
  });

  it('names the shared topic in the label', () => {
    const all = [s('me', ['black-holes', 'jets']), s('x', ['jets'])];
    expect(pickStories('me', all)[0].label).toBe('Also on jets');
  });

  it('returns nothing for an unknown slug', () => {
    expect(pickStories('nope', [s('a', ['jets'])])).toEqual([]);
  });
});
