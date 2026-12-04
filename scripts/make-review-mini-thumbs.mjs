// Small square thumbnails for the compact "Similar choices" box under each
// telescope review's header: public/images/review-mini/<review>.webp (96×96).
// Run after adding or changing a review thumbnail:
//   node scripts/make-review-mini-thumbs.mjs
import fs from 'node:fs';
import matter from 'gray-matter';
import sharp from 'sharp';

const dir = 'src/pages/posts/';
const out = 'public/images/review-mini/';
fs.mkdirSync(out, { recursive: true });

let made = 0;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.mdx'))) {
  const fm = matter(fs.readFileSync(dir + f, 'utf8')).data;
  if (fm.subcategory !== 'telescopes' || !fm.thumbnail) continue;
  const src = 'public' + fm.thumbnail;
  const dest = out + f.replace(/\.mdx$/, '.webp');
  if (!fs.existsSync(src)) { console.warn('missing thumbnail:', src); continue; }
  if (fs.existsSync(dest) && fs.statSync(dest).mtimeMs > fs.statSync(src).mtimeMs) continue;
  await sharp(src).resize(96, 96, { fit: 'cover' }).webp({ quality: 78 }).toFile(dest);
  made++;
}
console.log(`made ${made} mini thumbnails in ${out}`);
