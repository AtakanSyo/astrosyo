// Every story, read once per build for the end-of-story picks.
// Raw text + gray-matter instead of importing the pages, so a story page
// rendering this doesn't import itself (same as reviewIndex.js).
import matter from 'gray-matter';
import { calculatorSlugs } from '../config/calculatorSlugs.js';
import { toStory } from './storyPicks.js';

const files = import.meta.glob('../pages/posts/*.{md,mdx}', { query: '?raw', import: 'default', eager: true });
const calcSet = new Set(calculatorSlugs);

const posts = Object.entries(files).map(([file, raw]) => [
  file.split('/').pop().replace(/\.mdx?$/, ''),
  matter(raw).data,
]);

const categories = (fm) => [].concat(fm.category ?? fm.categories ?? []).map((c) => String(c).toLowerCase());

export const stories = posts
  .filter(([slug, fm]) => !fm.hidden && categories(fm).includes('simulation') && !calcSet.has(slug))
  .map(([slug, fm]) => toStory(slug, fm));
