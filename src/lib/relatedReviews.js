// Picks the "Similar Choices" telescopes shown at the end of each review.
//
// Every review gets up to four cards, each answering a buyer's question:
//   1. Closest alternative: same kind of telescope, similar price and size
//   2. Step up:              one price tier higher
//   3. Cheaper option:       one price tier lower
//   4. Top pick:             one of the site's top 10, rotated per page
// When a slot has nothing to offer (a budget scope has no cheaper option, a
// premium one no step up), a "Different take" fills it: another kind of
// telescope at a similar price. Discontinued models and anything rated under
// RATING_FLOOR are never suggested. A review can force its own picks with a
// `related:` list of slugs in its frontmatter; those come first.
// Everything is deterministic, so a page shows the same cards on every build.

export const TIERS = ['budget', 'entry', 'mid', 'high', 'premium'];
export const RATING_FLOOR = 7;

// Telescope types that a buyer would weigh against each other.
const FAMILY = {
  Dobsonian: 'dobsonian',
  'Tabletop Dobsonian': 'dobsonian',
  Reflector: 'reflector',
  'Bird-Jones Reflector': 'reflector',
  'Schmidt-Cassegrain': 'catadioptric',
  'Maksutov-Cassegrain': 'catadioptric',
  Refractor: 'refractor',
  Astrograph: 'refractor',
  'Smart Telescope': 'smart',
};

export const LABELS = {
  related: 'Also compare',
  closest: 'Closest alternative',
  stepUp: 'Step up',
  cheaper: 'Cheaper option',
  different: 'Different take',
  topPick: 'Top pick',
};

/** Turn a review's frontmatter into the few numbers the picker needs. */
export function toReview(slug, fm) {
  return {
    slug,
    url: `/posts/${slug}/`,
    title: String(fm.title ?? slug).replace(/ (Review|Overview)$/, ''),
    type: fm.telescopeType ?? '',
    family: FAMILY[fm.telescopeType] ?? 'other',
    tier: TIERS.indexOf(fm.priceTier),
    aperture: Number(fm.specs?.aperture) || 0,
    rating: Number(fm.rating?.overall) || 0,
    discontinued: fm.discontinued === true,
    related: Array.isArray(fm.related) ? fm.related : [],
    thumbnail: fm.thumbnail ?? '',
    affiliate: fm.affiliate ?? {},
  };
}

/** Same ranking as /top-telescopes: highest overall rating first. */
export function topTen(reviews) {
  return [...reviews].sort((a, b) => b.rating - a.rating || a.slug.localeCompare(b.slug)).slice(0, 10);
}

// Small, stable string hash, used to rotate the top pick per page.
function hash(s) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

const sizeGap = (a, b) => (a.aperture && b.aperture ? Math.abs(Math.log(a.aperture / b.aperture)) : 1);
const typeGap = (a, b) => (a.type === b.type ? 0 : a.family === b.family ? 0.5 : 2);
// Better-rated telescopes win close calls: 7/10 earns nothing, 10/10 earns 1.
const ratingBonus = (r) => (r.rating - RATING_FLOOR) / 3;

// Cost of each candidate for a slot (lower is better), or null if it doesn't fit.
const SLOTS = {
  closest: (src, c) => {
    const dt = c.tier - src.tier;
    // Two tiers away only wins when nothing nearer is the same kind of scope.
    if (Math.abs(dt) > 2) return null;
    return typeGap(src, c) + Math.abs(dt) + 2 * sizeGap(src, c) - ratingBonus(c);
  },
  stepUp: (src, c) => {
    const dt = c.tier - src.tier;
    if (dt < 1) return null;
    const smaller = c.aperture < src.aperture * 0.9 && c.family === src.family ? 0.5 : 0;
    return typeGap(src, c) + 1.5 * (dt - 1) + 0.7 * sizeGap(src, c) + smaller - ratingBonus(c);
  },
  cheaper: (src, c) => {
    const dt = src.tier - c.tier;
    // A much smaller scope isn't a real alternative (an 8" Dob → a 76 mm toy).
    if (dt < 1 || sizeGap(src, c) > 0.5) return null;
    return typeGap(src, c) + 1.5 * (dt - 1) + sizeGap(src, c) - ratingBonus(c);
  },
  different: (src, c) => {
    const dt = c.tier - src.tier;
    if (c.family === src.family || Math.abs(dt) > 1) return null;
    return Math.abs(dt) + 2 * sizeGap(src, c) - ratingBonus(c);
  },
};

function best(slot, src, pool) {
  let pick = null;
  let pickCost = Infinity;
  for (const c of pool) {
    const cost = SLOTS[slot](src, c);
    if (cost === null) continue;
    if (cost < pickCost || (cost === pickCost && c.slug < pick.slug)) {
      pick = c;
      pickCost = cost;
    }
  }
  return pick;
}

/**
 * @param {string} slug     the review being read
 * @param {Array}  reviews  every review, from toReview()
 * @param {number} count    how many cards to return
 * @returns {Array<{ review, slot, label }>}
 */
export function pickRelated(slug, reviews, count = 4) {
  const src = reviews.find((r) => r.slug === slug);
  if (!src) return [];
  const bySlug = new Map(reviews.map((r) => [r.slug, r]));
  const picks = [];
  const taken = new Set([slug]);
  const add = (review, slot) => {
    if (!review || taken.has(review.slug) || picks.length >= count) return false;
    taken.add(review.slug);
    picks.push({ review, slot, label: LABELS[slot] });
    return true;
  };
  const pool = () =>
    reviews.filter((r) => !taken.has(r.slug) && !r.discontinued && r.rating >= RATING_FLOOR && r.tier >= 0);

  // Hand-picked comparisons always win (even below the floor: the author chose them).
  for (const s of src.related) add(bySlug.get(s), 'related');

  for (const slot of ['closest', 'stepUp', 'cheaper']) {
    if (picks.length >= count - 1) break;
    if (!add(best(slot, src, pool()), slot)) add(best('different', src, pool()), 'different');
  }

  // Top pick: rotate through the available top 10 so pages spread their links.
  const tops = topTen(reviews).filter((r) => !taken.has(r.slug) && !r.discontinued && r.rating >= RATING_FLOOR);
  if (tops.length) add(tops[hash(slug) % tops.length], 'topPick');

  // Anything still missing: the next closest matches.
  while (picks.length < count) {
    if (!add(best('closest', src, pool()), 'closest') && !add(best('different', src, pool()), 'different')) break;
  }
  return picks;
}
