import { getShikiHighlighter } from '@omnitron-dev/lumen-ast';
import verumGrammar from '../data/verum.tmLanguage.json' with { type: 'json' };

const tomlGrammar = {
  name: 'toml',
  scopeName: 'source.toml',
  patterns: [
    { name: 'comment.line.number-sign.toml', match: '#.*$' },
    { name: 'entity.name.section.toml', match: '^\\s*\\[\\[?[^\\]]+\\]?\\]' },
    { name: 'string.quoted.double.toml', begin: '"""', end: '"""' },
    { name: 'string.quoted.double.toml', begin: '"', end: '"', patterns: [{ name: 'constant.character.escape.toml', match: '\\\\.' }] },
    { name: 'string.quoted.single.toml', begin: "'", end: "'" },
    { name: 'constant.language.boolean.toml', match: '\\b(?:true|false)\\b' },
    { name: 'constant.numeric.toml', match: '\\b(?:0x[0-9a-fA-F_]+|0o[0-7_]+|0b[01_]+|[+-]?\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?)\\b' },
    { name: 'variable.other.key.toml', match: '^\\s*[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)*(?=\\s*=)' },
    { name: 'keyword.operator.assignment.toml', match: '=' },
  ],
};

const ebnfGrammar = {
  name: 'ebnf',
  scopeName: 'source.ebnf',
  patterns: [
    { name: 'comment.block.ebnf', begin: '\\(\\*', end: '\\*\\)' },
    { name: 'comment.line.double-slash.ebnf', match: '//.*$' },
    { name: 'comment.line.number-sign.ebnf', match: '#.*$' },
    { name: 'string.quoted.single.ebnf', match: "'(?:[^'\\\\]|\\\\.)*'" },
    { name: 'string.quoted.double.ebnf', match: '"(?:[^"\\\\]|\\\\.)*"' },
    { name: 'entity.name.function.ebnf', match: '^\\s*[a-zA-Z_][a-zA-Z0-9_-]*(?=\\s*(?:::=|=))' },
    { name: 'keyword.operator.ebnf', match: '::=|[=|?*+,;]' },
    { name: 'variable.other.ebnf', match: '\\b[a-z_][a-z0-9_-]*\\b' },
    { name: 'entity.name.type.ebnf', match: '\\b[A-Z][A-Z0-9_]*\\b' },
  ],
};

let initialized = false;

/** Register Verum, TOML and EBNF grammars on Lumen's shared Shiki engine. */
export function registerVerumGrammars(): void {
  if (initialized) return;
  initialized = true;
  const engine = getShikiHighlighter();
  const loaded = new Set(engine.getLoadedLanguages());
  if (!loaded.has('verum')) {
    engine.loadLanguageSync({
      ...(verumGrammar as unknown as Parameters<typeof engine.loadLanguageSync>[0]),
      name: 'verum',
      aliases: ['vr'],
    });
  }
  if (!loaded.has('toml')) {
    engine.loadLanguageSync(tomlGrammar as unknown as Parameters<typeof engine.loadLanguageSync>[0]);
  }
  if (!loaded.has('ebnf')) {
    engine.loadLanguageSync(ebnfGrammar as unknown as Parameters<typeof engine.loadLanguageSync>[0]);
  }
}

registerVerumGrammars();
