// "Keep exploring" picks at the end of a story: 4 other stories.
//
// 1. Next in series: the story with seriesOrder + 1 in the same series.
// 2. Related: the stories with the most in common. Shared topics count more the
//    rarer they are ("dwarf planets" says more than "solar system"). Ties go to
//    the story whose title shares a name ("Jupiter and Saturn …" with
//    "Saturn and Uranus …"), then the same storyType, then the newer story,
//    then the alphabetically earlier slug.
// 3. Fallback, when fewer than 4 share a topic: the newest stories of the same
//    type, then the newest stories overall.
// The tags themselves are described in storyTopics.js.

export const LABELS = {
  next: 'Next in series',
  related: 'Related',
  more: 'More stories',
};

const topicName = (t) => t.replace(/-/g, ' ');

/** Turns a story's slug and frontmatter into what the picks need. */
export function toStory(slug, fm) {
  return {
    slug,
    url: `/posts/${slug}/`,
    title: fm.title ?? slug,
    thumbnail: fm.thumbnail ?? '',
    storyType: fm.storyType ?? '',
    topics: Array.isArray(fm.topics) ? fm.topics : [],
    series: fm.series ?? null,
    seriesOrder: fm.seriesOrder ?? null,
    date: new Date(fm.pubDate ?? 0).getTime() || 0,
  };
}

// Words in titles that say nothing about the subject.
const FILLER = new Set(['and', 'the', 'of', 'a', 'an', 'in', 'if', 'what', 'were', 'as', 'how', 'size', 'comparison', 'simulation', 'system', 'systems']);
const titleWords = (title) => new Set(title.toLowerCase().match(/[a-z0-9]+/g)?.filter((w) => !FILLER.has(w)) ?? []);

const newerFirst = (a, b) => b.date - a.date || a.slug.localeCompare(b.slug);

/**
 * @param {string} slug the story being read
 * @param {ReturnType<typeof toStory>[]} stories every story
 * @returns {{story, slot, label}[]}
 */
export function pickStories(slug, stories, count = 4) {
  const me = stories.find((s) => s.slug === slug);
  if (!me) return [];

  const picks = [];
  const taken = new Set([slug]);
  const add = (story, slot, label) => {
    picks.push({ story, slot, label });
    taken.add(story.slug);
  };

  if (me.series) {
    const next = stories.find((s) => s.series === me.series && s.seriesOrder === me.seriesOrder + 1);
    if (next) add(next, 'next', LABELS.next);
  }

  // How many stories carry each topic: rarer topics weigh more.
  const storiesWith = {};
  for (const s of stories) for (const t of s.topics) storiesWith[t] = (storiesWith[t] ?? 0) + 1;
  const weight = (t) => Math.log((stories.length + 1) / storiesWith[t]);
  const myWords = titleWords(me.title);

  const related = stories
    .filter((s) => !taken.has(s.slug))
    .map((s) => {
      const shared = s.topics.filter((t) => me.topics.includes(t));
      return {
        s,
        shared,
        // rounded, so the same topics in another order score exactly the same
        score: Math.round(shared.reduce((sum, t) => sum + weight(t), 0) * 1e6),
        names: [...titleWords(s.title)].filter((w) => myWords.has(w)).length,
      };
    })
    .filter(({ shared }) => shared.length > 0)
    .sort((a, b) =>
      b.score - a.score
      || b.names - a.names
      || (b.s.storyType === me.storyType) - (a.s.storyType === me.storyType)
      || newerFirst(a.s, b.s));
  for (const { s, shared } of related) {
    if (picks.length >= count) break;
    // Name the most specific topic they share.
    const topic = [...shared].sort((a, b) => storiesWith[a] - storiesWith[b] || a.localeCompare(b))[0];
    add(s, 'related', `Also on ${topicName(topic)}`);
  }

  const fallback = [
    ...stories.filter((s) => s.storyType === me.storyType).sort(newerFirst),
    ...[...stories].sort(newerFirst),
  ];
  for (const s of fallback) {
    if (picks.length >= count) break;
    if (!taken.has(s.slug)) add(s, 'more', LABELS.more);
  }

  return picks;
}
