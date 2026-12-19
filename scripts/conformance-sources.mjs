// Use the same frontmatter semantics as the build, including nested defect
// lists and multiline details, independently of the local Python packages.
import { globSync, readFileSync } from 'node:fs';
import { parseSafeFrontmatter } from '@omnitron-dev/lumen-ast';

const pages = [];
for (const file of globSync('docs/**/*.md').sort()) {
  const { frontmatter: fm, diagnostics } = parseSafeFrontmatter(readFileSync(file, 'utf8'), file);
  for (const diagnostic of diagnostics) {
    if (diagnostic.severity === 'error') throw new Error(file + ': ' + diagnostic.message);
  }
  if (!Object.hasOwn(fm, 'status') || fm.draft) continue;
  const { slug, status, status_detail, status_defects } = fm;
  pages.push({ file, slug, status, status_detail, status_defects });
}
process.stdout.write(JSON.stringify(pages));
