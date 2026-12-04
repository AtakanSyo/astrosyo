import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { calculatorSlugs } from '../config/calculatorSlugs.js';
import { STORY_TYPES, TOPICS } from './storyTopics.js';

// Every story needs storyType and topics for the "read next" picks
// (see storyTopics.js for the rules).
const dir = path.resolve(__dirname, '../pages/posts');
const calculators = new Set(calculatorSlugs);

const stories = fs
  .readdirSync(dir)
  .filter((f) => /\.mdx?$/.test(f))
  .map((f) => ({ slug: f.replace(/\.mdx?$/, ''), fm: matter(fs.readFileSync(path.join(dir, f), 'utf8')).data }))
  .filter(({ slug, fm }) => {
    const cats = [].concat(fm.category ?? fm.categories ?? []).map((c) => String(c).toLowerCase());
    return !fm.hidden && cats.includes('simulation') && !calculators.has(slug);
  });

describe('story frontmatter', () => {
  it('finds the stories', () => {
    expect(stories.length).toBeGreaterThan(40);
  });

  it.each(stories.map((s) => [s.slug, s.fm]))('%s has storyType and topics', (_slug, fm) => {
    expect(STORY_TYPES).toContain(fm.storyType);
    expect(Array.isArray(fm.topics)).toBe(true);
    expect(fm.topics.length).toBeGreaterThanOrEqual(1);
    expect(fm.topics.length).toBeLessThanOrEqual(4);
    for (const t of fm.topics) expect(TOPICS).toContain(t);
    expect(new Set(fm.topics).size).toBe(fm.topics.length);
  });

  it.each(stories.map((s) => [s.slug, s.fm]))('%s has series and seriesOrder together', (_slug, fm) => {
    expect(fm.series === undefined).toBe(fm.seriesOrder === undefined);
    if (fm.series !== undefined) {
      expect(typeof fm.series).toBe('string');
      expect(Number.isInteger(fm.seriesOrder) && fm.seriesOrder >= 1).toBe(true);
    }
  });

  it('numbers each series 1, 2, 3 … with no gaps or repeats', () => {
    const bySeries = {};
    for (const { fm } of stories) if (fm.series) (bySeries[fm.series] ??= []).push(fm.seriesOrder);
    for (const [name, orders] of Object.entries(bySeries)) {
      const sorted = [...orders].sort((a, b) => a - b);
      expect(sorted, name).toEqual(sorted.map((_, i) => i + 1));
      expect(sorted.length, name).toBeGreaterThanOrEqual(2);
    }
  });
});
