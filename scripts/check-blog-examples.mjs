// Run with a trusted build and reviewed sources. Never evaluate shell commands
// taken from a Markdown document. Each negative control changes just one rule.
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseDocumentSync } from '@omnitron-dev/lumen-ast';

const cli = process.env.VERUM_BIN ? resolve(process.env.VERUM_BIN) : 'verum';
const worker = process.env.VERUM_SOURCE_REPLAY && resolve(process.env.VERUM_SOURCE_REPLAY);
const root = mkdtempSync(join(tmpdir(), 'verum-articles-'));

function blocks(name, lang) {
  const file = new URL('../pages/blog/' + name + '.md', import.meta.url);
  return parseDocumentSync(readFileSync(file, 'utf8')).children
    .filter(node => node.type === 'codeBlock' && node.lang === lang)
    .map(node => node.value);
}

function edit(source, from, to) {
  assert.equal(source.split(from).length, 2, 'Expected one occurrence of ' + from);
  return source.replace(from, to);
}

function experiment(name, files) {
  const cwd = join(root, name);
  for (const [file, value] of Object.entries(files)) {
    const dest = join(cwd, file);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, value);
  }
  return (args, expected = 0) => {
    const run = spawnSync(cli, args, {
      cwd, encoding: 'utf8', timeout: 120_000,
    });
    if (run.error) throw run.error;
    console.log(name, ...args, '→', run.status);
    assert.equal(run.status, expected, run.stdout + run.stderr);
    return run;
  };
}

function ports() {
  const post = 'verum-examined';
  const [script, policy, weak] = blocks(post, 'verum');
  const [rows, failure] = blocks(post, 'text');
  const change = text => edit(text, 'n < 65536', 'n < 65535');
  for (const broken of [false, true]) {
    const run = experiment(broken ? 'boundary' : 'ports', {
      'ports.vr': broken ? change(script) : script,
      'policy.vr': broken ? change(policy) : policy,
      'weak.vr': broken ? edit(weak, '!result ||', 'result ==') : weak,
    });
    run(['check', 'ports.vr']);
    const sample = run(['run', '--interp', 'ports.vr'], broken ? 1 : 0);
    if (broken) {
      assert.ok(sample.stdout.trimEnd().endsWith(failure.trimEnd()));
      assert.match(sample.stderr, /Assertion failed.*in sample/);
    } else {
      assert.equal(sample.stdout.trimEnd(), rows.trimEnd());
    }
    for (const file of ['policy.vr', 'weak.vr']) {
      run(['check', file]);
      const report = run(['verify', file], broken ? 105 : 0).stdout;
      if (broken) {
        assert.match(report, /postcondition violation/);
        assert.match(report, /result = false/);
        const n = Number(report.match(/\bn = (\d+)/)?.[1]);
        if (file === 'policy.vr') assert.equal(n, 65535);
        else assert.ok(n >= 1 && n <= 65535);
      } else assert.match(report, /valid_port: Proved/);
    }
  }
}

function recovery() {
  const post = 'architecture-as-types';
  const [model, publisher] = blocks(post, 'verum');
  const [manifest] = blocks(post, 'toml');
  const [earlyRow, rows] = blocks(post, 'text');
  const file = 'tests/recovery.vr';
  const silent = edit(model, '    ack = true;\n', '');
  const early = edit(silent, '    probe("queued"', '    ack = true;\n    probe("queued"');
  const wrongKey = edit(model, 'saved = cache;', 'saved = Row { version: 42, key: 6, body: "blue" };');
  for (const [name, program] of Object.entries({ model, early, wrongKey, silent })) {
    const run = experiment(name, { [file]: program });
    run(['check', file]);
    const result = run(['run', '--interp', file], name === 'model' ? 0 : 1);
    const lines = rows.trimEnd().split('\n');
    const expected = {
      model: rows.trimEnd(), early: earlyRow.trimEnd(),
      wrongKey: lines.slice(0, 2).join('\n'), silent: rows.trimEnd().replace('ack=true', 'ack=false'),
    };
    assert.equal(result.stdout.trimEnd(), expected[name]);
    if (name !== 'model') assert.match(result.stderr, /Assertion failed/);
    if (name === 'early' || name === 'model') {
      const project = experiment(name, { 'Verum.toml': manifest });
      const report = project(['test', '--interp', '--test-threads', '1'], name === 'early' ? 102 : 0);
      assert.match(report.stdout, name === 'early' ? /AssertionFailed.*\.probe/ : /1 passed; 0 failed; 0 ignored/);
    }
  }
  for (const theorem of [false, true]) {
    const run = experiment(theorem ? 'theorem' : 'definition', {
      'publisher.vr': theorem ? edit(publisher, 'Lifecycle.Definition', 'Lifecycle.Theorem("1.0")') : publisher,
    });
    const result = run(['arch', 'check', 'publisher.vr', '--strict', '--format', 'json'], theorem ? 1 : 0);
    const report = JSON.parse(result.stdout);
    assert.equal(report.total_parse_errors, 0);
    assert.equal(report.modules.length, 1);
    const [module] = report.modules;
    assert.equal(module.module_name, 'example.publisher');
    assert.equal(module.annotated, true);
    assert.equal(module.shape.requires[0].Write.resource.Database.name, 'versions');
    assert.deepEqual(module.violations.map(v => v.name), theorem ? ['CveIncomplete'] : []);
  }
}

function transition() {
  const [original] = blocks('ai-agents-tests-and-proofs', 'verum');
  const file = 'contracted_transition.vr';
  const branch = edit(original, 'if ready && requested', 'if requested');
  const test = edit(original, 'assert(publish(true, true, true))', 'assert(!publish(true, true, true))');
  let selected;
  for (const [name, program] of Object.entries({ original, branch, test })) {
    const run = experiment(name, { [file]: program });
    run(['check', file]);
    const execution = run(['run', '--interp', file], name === 'test' ? 1 : 0);
    if (name === 'test') assert.match(execution.stderr, /Assertion failed.*\.main/);
    else assert.equal(execution.stdout.trimEnd(), 'contracted-transition: all input cases passed');
    const report = run(['verify', file], name === 'branch' ? 105 : 0).stdout;
    assert.match(report, /main: no obligations/);
    for (const fn of ['finish', 'checked_finish']) assert.ok(report.includes('✓ ' + fn + ': Proved'));
    if (name === 'branch') {
      assert.match(report, /publish: Failed/);
      assert.match(report, /ready = false/);
      assert.match(report, /requested = true/);
      assert.match(report, /call to 'checked_finish' requires ready/);
    } else assert.match(report, /publish: Proved/);

    if (!worker) continue;
    const replay = spawnSync(worker, ['--worker'], {
      input: JSON.stringify({profile: 'verum-source-finite/1', source: program, declaration: 'publish'}),
      cwd: root, encoding: 'utf8', timeout: 30_000,
    });
    if (replay.error) throw replay.error;
    assert.equal(replay.status, 0, replay.stderr);
    const proof = JSON.parse(replay.stdout);
    console.log(name, 'publish', proof.status);
    assert.equal(proof.source.declaration, 'publish');
    assert.equal(proof.source.sha256, createHash('sha256').update(program).digest('hex'));
    if (name === 'branch') {
      assert.equal(proof.status, 'rejected');
      assert.equal(proof.native.accepted, false);
      assert.equal(proof.diagnostic.code, 'type_mismatch');
      assert.match(proof.diagnostic.message, /BodyCall obligation in publish/);
      continue;
    }
    assert.equal(proof.status, 'verified');
    assert.equal(proof.native.accepted, true);
    assert.equal(proof.implementation.input_cases, 8);
    const obligations = proof.implementation.obligations;
    assert.equal(obligations.length, 5);
    assert.deepEqual(obligations.filter(v => v.kind === 'function_contract')
      .map(v => v.owner.declaration).sort(), ['checked_finish', 'finish', 'publish']);
    assert.deepEqual(obligations.filter(v => v.kind === 'body_call')
      .map(v => v.owner.declaration + '/' + v.callee.declaration).sort(),
      ['checked_finish/finish', 'publish/checked_finish']);
    if (name === 'original') selected = proof.source;
    else {
      assert.notEqual(proof.source.sha256, selected.sha256);
      assert.equal(proof.source.span.sha256, selected.span.sha256);
    }
  }
}

try {
  ports();
  recovery();
  transition();
  if (!worker) console.warn('Replay not checked. Set VERUM_SOURCE_REPLAY to test proof evidence.');
} finally {
  rmSync(root, {recursive: true, force: true});
}
