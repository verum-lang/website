import { createHash } from 'node:crypto';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// This corpus needs the Japanese boundary corrections in both Pagefind clients.
// Keep the build and the deployed generation subject to the same checks.
export function segmentFile(files) {
  const names = files.filter(name => name.startsWith('lumen-segments.ja.'));
  if (names.length !== 1 || !/^lumen-segments\.ja\.[a-f0-9]{16}\.json$/.test(names[0])) {
    throw new Error('Expected one Japanese segmentation table');
  }
  return names[0];
}

export function checkSegments(name, bytes, entry, clients) {
  const hash = digest(bytes);
  if (name !== 'lumen-segments.ja.' + hash.slice(0, 16) + '.json') {
    throw new Error('Incorrect Japanese segmentation table hash');
  }
  const { schema, language, index, rules } = JSON.parse(bytes);
  if (schema !== 1 || language !== 'ja' || index !== digest(entry)) {
    throw new Error('Japanese segmentation table does not match the Pagefind index');
  }
  if (!Array.isArray(rules) || !rules.length || rules.some((rule, i) =>
    typeof rule !== 'string' || !rule.trim() || (i > 0 && rules[i - 1] >= rule))) {
    throw new Error('Invalid Japanese segmentation rules');
  }
  for (const [file, client] of clients) {
    if (!client.includes(name) || !client.includes(hash) || !client.includes(index)) {
      throw new Error(file + ' does not reference the current Japanese segmentation table');
    }
  }
}
