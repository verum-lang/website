---
sidebar_position: 9
title: random — secure vs deterministic
description: Two kinds of randomness under one name, so the choice is made once, deliberately, at the mount line.
status: partial
---

# `core.random` — randomness, split by the guarantee it carries

Two kinds of randomness live here, and choosing the wrong one is a
silent, total failure: the output looks equally random in a test and in
a debugger. They sit side by side, under one name, so the choice is
made once, deliberately, at the `mount` line.

| module | guarantee | use for |
|---|---|---|
| `core.random.secure` | unpredictable to an adversary who has seen any amount of previous output | every secret-bearing draw: keys, nonces, IVs, salts, session tokens, key-share blinding, reset tokens |
| `core.random.deterministic` | a seed reproduces the whole stream exactly | Monte Carlo, simulation, property tests, shuffles, tensor initialisation |

## The choice rule

If an adversary must not predict the value, use `secure`. If a run must
be repeatable from a seed, use `deterministic`. Nothing needs both — a
draw that must be unpredictable can never be reproducible.

Speed is not a reason to reach for `deterministic`: the platform CSPRNG
costs one syscall amortised over a buffer, and every real protocol draws
far less randomness than it hashes.

Observing a few outputs of `deterministic` (PCG, XorShift128+,
SplitMix64) reveals its internal state, which is what makes it unusable
for anything secret — and exactly what makes it useful for a
reproducible simulation.

## `core.random.secure`

`core.random.secure` draws from the operating system CSPRNG through the
runtime VBC random operations (`RandomU64`, exposed via
`@intrinsic("random_u64")`, and `RandomFloat`). Both Tier 0 interpretation and
Tier 1 AOT lower these draws through a single checked OS CSPRNG authority:

- **Linux** → direct `getrandom(2)` syscall retrying `EINTR` (no libc).
- **macOS** → `getentropy(3)` through `libSystem`.
- **Windows** → `BCryptGenRandom` (Tier 0) / `ProcessPrng` (Tier 1 AOT).
- **Other targets** → process abort (no clock-seeded or userland PRNG fallback).

Floating-point draws extract a uniform IEEE 754 `Float` in `[0.0, 1.0)` from
the top 53 bits of a cryptographic 64-bit word (`(bits >> 11) * 2^-53`), so
every representable dyadic value in `[0.0, 1.0)` is equally likely and rounding
never produces `1.0`. Range-scaled `RandomFloat` draws validate numeric
`Float`/`Int` bounds (rejecting non-numeric operands with a type mismatch) and
preserve float register typing across both the interpreter and native codegen.

Low-level runtime and allocator code that needs a fallible byte-slice
draw (such as heap pointer-encoding key seeding in
`core.mem.init_encoding_keys`) calls
`core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.
On Linux this issues direct `getrandom(2)` syscalls; on Windows it calls
`BCryptGenRandom`; on macOS it chunks through
`core.sys.darwin.libsystem.safe_getentropy(buf, len)`, which dispatches
via `@intrinsic("sys_getentropy", buf, len)` in both Tier 0 and Tier 1
AOT (validating `0 <= len <= 256` and non-null `buf` for `len > 0`). In
Tier 1 AOT, `verum_sys_getentropy` uses target-triple OS entropy (Darwin
`getentropy` + `__error`, Linux direct `SYS_GETRANDOM` inline syscall
retrying `-EINTR`, Windows `ProcessPrng`, and `-ENOSYS` on unsupported
targets) with no zero-fill stub and no libc outside documented OS ABIs.

These OS CSPRNGs reseed from hardware entropy (RDRAND on x86,
`arch_get_random_*` on ARM, PMU randomness, physical interrupts) and
satisfy `NIST SP 800-90B` random bit generator requirements.

### When you need random bytes

Most of the time, you don't — the high-level APIs handle it:

- `X25519.generate_secret_key()` — uses the CSPRNG.
- `ml_kem_keygen(variant)` — uses the CSPRNG.
- `ml_dsa_sign(...)` — uses the CSPRNG for hedged signing.

When you need raw random bytes directly (for example, generating a nonce
for a custom protocol), use the helpers in `core.random.secure`:

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // fixed-size form
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // dynamic-size in-place form

let salt: List<Byte> = secure_random_bytes(16); // allocating convenience form
```

All three are free functions in `core.random.secure`. Use
`List.from_elem(value, n)` to construct a list of length `n`, and length
is what `fill_secure` fills (it reads `buf.len()`, so a `with_capacity`
list of length zero would come back empty).

Use `fill_secure_array<N>` for a fixed-size key or nonce and supply its
declared length as `N`. Use `fill_secure` to fill an existing list, or
`secure_random_bytes(n)` to allocate a fresh `List<Byte>` of `n` secure
random bytes. A failed OS entropy draw terminates the process before any
of these functions can return to its caller. Key and nonce generators
therefore publish their result only after all required draws succeed.

### What NOT to use

**Do not** use `core.random.deterministic` or any other userland PRNG for
cryptographic purposes. Those are deterministic, reproducible,
optimised for speed — perfect for simulation and tests, fatal for
crypto.

Rule of thumb: **if the output is ever going to be used as a key,
nonce, IV, salt, or signature randomness**, it must come from
`core.random.secure` (or `core.sys.common.random_bytes` for low-level
fallible OS entropy draws).

### Failure is not silent

A request for secure randomness either succeeds or the process stops.
There is deliberately no PRNG fallback and no "best effort" path: a
caller asks for secure randomness because a key, nonce, salt or session
token depends on it, and a guessable answer is worse than no answer —
it fails silently, passes every test, and is found by an attacker
rather than by us.

### Bytecode wire encoding and checked unsigned arithmetic

- **`0xFF`-escaped wire envelope.** `RandomU64` and `RandomFloat` encode inside
  the length-prefixed `0xFF`-escaped extended-opcode envelope, and the decoder
  rejects trailing operand bytes within an envelope. Legacy unescaped bare RNG
  opcodes remain decodable only for migration and are rejected before execution
  until re-encoded.
- **Checked unsigned division and modulo.** Across both the VBC interpreter and
  native AOT lowering, unsigned integer division and modulo (`UDivI` and
  `UModI`) check operand types across inline integers, boxed 64-bit integers,
  and 128-bit integers. Mixing a narrow 64-bit unsigned integer with a 128-bit
  operand zero-extends the 64-bit bit pattern (preserving bit 63 rather than
  sign-extending), non-integer operands raise a type-mismatch error, and a zero
  divisor raises division-by-zero cleanly.

## `core.random.deterministic`

Reproducible generators (PCG, XorShift128+, SplitMix64) and probability
distributions (uniform, normal, exponential), plus shuffling and
permutation utilities. Written in pure Verum; a `RandomKey` makes a
stream functional and parallelisable.

## See also

- [`core.subtle`](/docs/stdlib/subtle) — constant-time comparison and zeroization
- [`core.hash`](/docs/stdlib/hash) — digests, grouped by guarantee
