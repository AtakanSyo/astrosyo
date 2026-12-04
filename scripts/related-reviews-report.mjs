// Prints the "Keep comparing" picks for every review: node scripts/related-reviews-report.mjs
import fs from 'node:fs';
import matter from 'gray-matter';
import { toReview, pickRelated, TIERS } from '../src/lib/relatedReviews.js';

const dir = 'src/pages/posts/';
const reviews = fs.readdirSync(dir)
  .filter((f) => f.endsWith('.mdx'))
  .map((f) => [f.replace(/\.mdx$/, ''), matter(fs.readFileSync(dir + f, 'utf8')).data])
  .filter(([, fm]) => fm.subcategory === 'telescopes')
  .map(([slug, fm]) => toReview(slug, fm));

const short = (r) => `${r.title} (${r.aperture}mm ${TIERS[r.tier]} ${r.rating})`;
const counts = new Map();
for (const r of reviews) {
  const picks = pickRelated(r.slug, reviews);
  console.log(`\n${short(r)}${r.discontinued ? ' [discontinued]' : ''}`);
  for (const p of picks) {
    console.log(`   ${p.label.padEnd(20)} ${short(p.review)}`);
    counts.set(p.review.slug, (counts.get(p.review.slug) ?? 0) + 1);
  }
}
const eligible = reviews.filter((r) => !r.discontinued && r.rating >= 7);
console.log(`\nLinked to at least once: ${counts.size} of ${eligible.length} eligible reviews`);
console.log('Most linked:', [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([s, n]) => `${s} ×${n}`).join(', '));
console.log('Never linked:', eligible.filter((r) => !counts.has(r.slug)).map((r) => r.slug).join(', '));
