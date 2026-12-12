// Story tags for the "read next" picks at the end of each story.
//
// Every story (category: simulation, not a calculator) sets in its frontmatter:
//   storyType: one of STORY_TYPES (the filter chips on /stories)
//   topics:    2–4 tags from TOPICS (1 is fine when nothing else fits)
//   series:    optional, with seriesOrder 1, 2, 3 … for stories meant to be read in order
// The list is fixed so the same idea is never spelled two ways.

export const STORY_TYPES = ['solar', 'size', 'stars', 'physics', 'history'];

export const TOPICS = [
  'solar-system',
  'rocky-planets',
  'giant-planets',
  'dwarf-planets',
  'moons',
  'orbits',
  'scale',
  'star-systems',
  'exoplanets',
  'galaxies',
  'black-holes',
  'neutron-stars',
  'radiation',
  'particles',
  'relativity',
  'jets',
  'history',
  'machine-learning',
];


// How each storyType is named on the page (the /stories filter chips use the same names).
export const STORY_TYPE_LABELS = {
  solar: 'Solar System',
  size: 'Size comparisons',
  stars: 'Stars & galaxies',
  physics: 'Physics',
  history: 'History',
};
