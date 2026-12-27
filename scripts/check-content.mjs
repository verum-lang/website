#!/usr/bin/env node
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const isDocument = (file) => /\.(?:md|mdx|pdx)$/i.test(file);
const privatePath = /(?:\/Users\/(?!me\b|alice\b|user\b)|file:\/\/\/Users\/|internal\/(?:specs|holon|website)\b)/m;

/**
 * Lumen container titles use attributes: :::note{title="..."}.
 * Bare Docusaurus-style titles become ordinary prose text; code fences remain literal.
 */
function checkMarkdown(source) {
  const titles = [];
  const rawBackticks = [];
  const paths = [];
  let fence;
  let inFrontmatter = false;
  const lines = source.split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    if (index === 0 && line === '---') {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (line === '---') {
        inFrontmatter = false;
      } else if (/`/.test(line)) {
        rawBackticks.push(index + 1);
      }
      continue;
    }
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
      continue;
    }
    if (fence) continue;
    if (privatePath.test(line)) paths.push(index + 1);
    const header = /^ {0,3}:{3,}(note|tip|warning|danger|info|caution|important)(.*)$/.exec(line);
    if (!header || /^[a-z-]/i.test(header[2])) continue;
    if (header[1] === 'important' || (header[2].trim() && !/^\{.*\}\s*$/.test(header[2]))) {
      titles.push(index + 1);
    } else if (/title="[^"]*`/.test(header[2])) {
      rawBackticks.push(index + 1);
    }
  }
  return { titles, rawBackticks, paths };
}

assert.deepEqual(checkMarkdown(':::tip Bare title\n:::important{title="Boundary"}').titles, [1, 2]);
assert.deepEqual(checkMarkdown(':::note\n:::tip{title="Supported"}\n```markdown\n:::tip Example source\n```').titles, []);
assert.deepEqual(checkMarkdown('---\ndescription: "Uses `foo`"\n---\n:::note{title="Uses `bar`"}\n').rawBackticks, [2, 4]);
assert.deepEqual(checkMarkdown('---\ndescription: "Uses foo"\n---\n:::note{title="Uses bar"}\nBody `code` ok.\n').rawBackticks, []);

const failures = [];
let count = 0;

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const file = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(file);
      continue;
    }
    if (!entry.isFile()) continue;
    const document = isDocument(file);
    if (!document && !/\.([cm]?js|tsx?|css|ya?ml|json|svg)$/.test(file)) continue;
    count++;
    const original = readFileSync(file, 'utf8');
    if (document) {
      const { titles, rawBackticks, paths } = checkMarkdown(original);
      for (const line of titles) {
        failures.push(`${relative(root, file)}:${line}: unsupported admonition header; use a Lumen kind and {title="..."}`);
      }
      for (const line of rawBackticks) {
        failures.push(`${relative(root, file)}:${line}: literal backtick in plain-text frontmatter or admonition title attribute`);
      }
      for (const line of paths) {
        failures.push(`${relative(root, file)}:${line}: local-only or non-public path in public content`);
      }
    } else if (/\.tsx?$/.test(file) && privatePath.test(original)) {
      failures.push(`${relative(root, file)}: local-only or non-public path in source`);
    }
  }
}

for (const dir of ['docs', 'pages', 'src', 'static']) {
  walk(join(root, dir));
}

if (!count) throw new Error('No public content was scanned');
for (const failure of failures) console.error(failure);
console.log(`${count} public files scanned; ${failures.length} content violations`);
process.exitCode = failures.length ? 1 : 0;
