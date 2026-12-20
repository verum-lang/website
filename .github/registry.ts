import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile, appendFile, unlink } from 'node:fs/promises';

const registry = 'https://registry.omnitron.dev/';
const user = process.env['OMNITRON_REGISTRY_READ_USER'] || 'verum_website_ci';
const password = process.env['OMNITRON_REGISTRY_READ_PASSWORD'];
const { RUNNER_TEMP, GITHUB_PATH } = process.env;
delete process.env['OMNITRON_REGISTRY_READ_PASSWORD'];
if (!RUNNER_TEMP || !GITHUB_PATH || !password) {
  throw new Error('OMNITRON_REGISTRY_READ_PASSWORD is required to install locked dependencies from registry.omnitron.dev.');
}

const npm = join(dirname(process.execPath), process.platform === 'win32' ? '' : '../lib', 'node_modules/npm');
const profile = createRequire(join(npm, 'package.json'))('npm-profile');
const { token } = await profile.loginCouch(user, password, {
  registry, cache: false, retry: { retries: 1 }, timeout: 30000,
}).catch((error: unknown) => {
  // Registry exceptions may contain request data. Report only known codes
  // and numeric HTTP status, and never chain the original exception.
  const { code, statusCode } = (error ?? {}) as { code?: unknown; statusCode?: unknown };
  const status = typeof statusCode === 'number' && Number.isInteger(statusCode) &&
    statusCode >= 100 && statusCode < 600 ? statusCode : 'unavailable';
  const known = ['EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT',
    'EOTP', 'EJSONPARSE', 'FETCH_ERROR', 'ERR_TLS_CERT_ALTNAME_INVALID', 'CERT_HAS_EXPIRED'];
  const reason = typeof code === 'string' && (known.includes(code) || /^E[45][0-9]{2}$/.test(code))
    ? code : 'unknown';
  throw new Error(`CI registry login failed (HTTP ${status}, code ${reason})`);
});
if (typeof token !== 'string' || !/^[A-Za-z0-9._-]{24,8192}$/.test(token)) {
  throw new Error('Invalid registry session');
}
if (process.env.GITHUB_ACTIONS === 'true') console.log('::add-mask::' + token);

const location = await mkdtemp(join(RUNNER_TEMP, 'registry-session-'));
const file = join(location, 'auth.ini');
const lockfile = await readFile('pnpm-lock.yaml', 'utf8');
const version = JSON.parse(await readFile('package.json', 'utf8')).packageManager.match(/^pnpm@(\d+\.\d+\.\d+)$/)?.[1];
if (!version) throw new Error('Expected an exact pnpm version');
const lock = lockfile.replaceAll('\r\n', '\n').split('\n---\n')[0];
if (!lock) throw new Error('Missing package manager lock');
const name = '@pnpm/exe.' + process.platform + '-' + process.arch;
const relative = name + '/-/' + name.split('/').at(-1) + '-' + version + '.tgz';
const id = name + '@' + version;
const key = "'" + id + "'";
const integrity = lock.split('\n  ' + key + ':\n    resolution: {integrity: ')[1]?.split('}')[0];
if (!integrity || !/^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity)) {
  throw new Error('Missing lock integrity for ' + id);
}

const response = await fetch(registry + relative, {
  headers: { authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(120000),
});
if (!response.ok) throw new Error('Package manager download failed: ' + response.status);
const bytes = Buffer.from(await response.arrayBuffer());
if ('sha512-' + createHash('sha512').update(bytes).digest('base64') !== integrity) {
  throw new Error('Manager integrity mismatch');
}

const archive = join(location, 'pnpm.tgz');
await writeFile(archive, bytes, { flag: 'wx', mode: 0o600 });
const bin = join(location, 'bin');
const executable = process.platform === 'win32' ? 'pnpm.exe' : 'pnpm';
await mkdir(bin, { mode: 0o700 });
execFileSync('tar', ['-xzf', 'pnpm.tgz', '-C', 'bin', '--strip-components=1', 'package/' + executable], { cwd: location, timeout: 30000 });
if (execFileSync(join(bin, executable), ['--version'], { cwd: location, encoding: 'utf8', timeout: 30000 }).trim() !== version) {
  throw new Error('Package manager version mismatch');
}

const env = {
  ...process.env,
  NPM_CONFIG_USERCONFIG: file,
  PNPM_CONFIG_HOME: location,
  NPM_CONFIG_REGISTRY: registry,
  PATH: bin + ':' + process.env.PATH,
};
await writeFile(file, 'registry=' + registry + '\n//registry.omnitron.dev/:_authToken=' + token + '\n', { flag: 'wx', mode: 0o600 });
try {
  execFileSync(join(bin, executable), ['install', '--frozen-lockfile'], { env, stdio: 'inherit', timeout: 900_000 });
} finally {
  await unlink(file);
}
await appendFile(GITHUB_PATH, bin + '\n');
