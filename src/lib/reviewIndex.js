// Every telescope review, read once per build for the "Similar Choices" picks.
// The files are imported as raw text (and parsed with gray-matter) instead of
// as pages: each review page renders this, and importing the pages themselves
// would make every review import itself.
import matter from 'gray-matter';
import { toReview } from './relatedReviews.js';

const files = import.meta.glob('../pages/posts/*.mdx', { query: '?raw', import: 'default', eager: true });

export const telescopeReviews = Object.entries(files)
  .map(([file, raw]) => [file.split('/').pop().replace(/\.mdx$/, ''), matter(raw).data])
  .filter(([, fm]) => fm.subcategory === 'telescopes')
  .map(([slug, fm]) => toReview(slug, fm));
