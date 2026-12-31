---
sidebar_position: 9
title: random — secure vs deterministic
description: Cryptographically secure OS entropy (core.random.secure) separated by mount path from reproducible functional and stateful PRNGs and probability distributions (core.random.deterministic).
status: partial
status_detail: "OS CSPRNG helpers (core.random.secure) and deterministic PRNGs, distributions, permutations, and shuffling (core.random.deterministic) are covered under the interpreter across core-tests/random/{secure,deterministic} and core-tests/math/random; native AOT cross-platform parity remains tracked."
---

# `core.random` — Cryptographic and deterministic randomness

`core.random` sits at **Ring 1.5 (byte-primitive)** and deliberately splits randomness into two submodules with **no root re-exports**, forcing every caller to declare its security guarantee at the `mount` line:

## Choosing a randomness module {#choosing-a-randomness-module}

| Module | Guarantee | Seedable / reproducible | Failure mode | Use for |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Unpredictable to an adversary who observes arbitrarily many prior outputs (OS CSPRNG). | No | Fail-closed: process terminates if OS entropy fails (never falls back to a PRNG). | Keys, nonces, IVs, salts, session tokens, key-share blinding, password-reset tokens. |
| `core.random.deterministic` | Exact stream reproduction from an explicit `UInt64` seed; functional splittable keys for parallel tasks. | Yes | Pure computation (assertions on invalid distribution parameters). | Monte Carlo simulations, property tests, games, shuffles, reproducible numerical sampling. |

:::warning{title="The choice rule"}
If an adversary must not predict the output, use `core.random.secure`. If a run must reproduce from a seed, use `core.random.deterministic`. Observing only a handful of outputs from `XorShift128` or `PCG` exposes their internal state — never use `core.random.deterministic` for keys, nonces, salts, or tokens.
:::

## Quick start {#quick-start}

Draw unpredictable integers from the OS CSPRNG via `core.random.secure`, and build reproducible seeded streams or independent PCG substreams via `core.random.deterministic`:

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — Operating-system CSPRNG

`core.random.secure` fills byte buffers directly from the platform CSPRNG via `@intrinsic("random_u64")` (and the runtime `RandomU64` / `RandomFloat` VBC operations):

- **Linux:** direct `getrandom(2)` syscall retrying `EINTR` (no libc).
- **macOS:** `getentropy(3)` through `libSystem`.
- **Windows:** `BCryptGenRandom` (interpreter) / `ProcessPrng` (native AOT).
- **Unsupported targets:** immediate process abort (no clock-seeded or userland fallback).

Low-level runtime code that needs a fallible byte-slice draw uses `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.

### Secure API reference

| Function | Signature | Behavior |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Overwrites all `buf.len()` bytes in place with fresh OS CSPRNG bytes. Zero-length lists are a no-op (use `List.from_elem(0_u8, n)`, not `List.with_capacity(n)` alone). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Overwrites a stack-allocated fixed-size byte array with `buf.len()` CSPRNG bytes. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Overwrites any mutable byte slice (or subslice) in place with fresh OS CSPRNG bytes. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | Allocates and returns a fresh `List<Byte>` of `n` CSPRNG bytes (returns an empty `List` when `n <= 0`). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | Draws a single cryptographically secure unsigned integer from the OS CSPRNG. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Draws a cryptographically secure, unbiased integer uniformly in `[0, bound)` via rejection sampling (returns `0_u64` if `bound <= 1_u64`). |

High-level cryptographic APIs (`X25519.generate_secret_key()`, `ml_kem_keygen`, `ml_dsa_sign`) draw from the CSPRNG internally; call `core.random.secure` directly when constructing custom nonces, salts, or tokens:

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### Runtime, hardware entropy, and wire-encoding guarantees

- **Hardware-backed OS CSPRNGs:** The platform CSPRNGs reseed from hardware entropy sources (RDRAND on x86, ARM entropy instructions, and OS interrupt pools) and satisfy NIST SP 800-90B requirements.
- **IEEE 754 uniform float draws:** Runtime `RandomFloat` draws compute `(bits >> 11) * 2^-53` from 53 cryptographic bits so every representable dyadic value in `[0.0, 1.0)` is uniform and rounding never produces `1.0`. Range-scaled draws validate numeric bounds across both the interpreter and native AOT lowering.
- **Fail-closed contract:** If OS entropy cannot be obtained, the runtime terminates rather than returning partial or weak bytes.
- **`0xFF`-escaped VBC wire envelope:** `RandomU64` and `RandomFloat` encode inside the length-prefixed `0xFF`-escaped extended-opcode envelope, rejecting trailing operand bytes and legacy unescaped opcodes before execution.

## `core.random.deterministic` — Reproducible PRNGs and distributions

`core.random.deterministic` is pure Verum and supports two styles:

1. **Functional splittable keys (`RandomKey`)** — JAX-style 128-bit keys that split into independent subkeys for deterministic parallel sampling without shared mutable state.
2. **Imperative stateful generators (`XorShift128`, `PCG`, `Rng`)** — mutable generators for sequential loops.

*(Internally, `RandomKey` and `XorShift128` use a private SplitMix64 mixing function for seed expansion and key splitting; SplitMix64 is an internal helper and not a public type.)*

### Generators and keys

#### `RandomKey` (functional 128-bit key)

| Method | Signature | Description |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | Expand a 64-bit seed into a 128-bit `RandomKey`. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | Split into two independent subkeys. Always split before sampling; never pass the same key to two draws. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | Produce `n` independent subkeys (for parallel workers or vectorized samples). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Deterministically mix a step index or worker ID into a new subkey. |

#### `XorShift128` (stateful XorShift128+, period $2^{128} - 1$)

| Method | Signature | Description |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Initialize state from a 64-bit seed. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Next 64-bit unsigned word. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | Uniform `Float` in `[0.0, 1.0)` (53 bits). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | Uniform `Float32` in `[0.0, 1.0)` (24 bits). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | Unbiased rejection-sampled integer in `[0, bound)` (returns `0` if `bound == 0`). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | Uniform `Bool` from the top bit. |

#### `PCG` (PCG-XSH-RR 32/64 with independent streams)

| Method | Signature | Description |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Initialize a PCG stream (`inc = (stream << 1) \| 1`). Distinct `stream` IDs produce statistically independent sequences even for the same `seed`. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Next 32-bit permuted output. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 64-bit word assembled from two `next_u32()` draws. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | Uniform `Float` in `[0.0, 1.0)`. |

#### `Rng` (imperative wrapper over `RandomKey`)

`Rng` wraps a `RandomKey` and splits it automatically on each draw:

- Constructors: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Sampling methods: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Probability distributions

All 17 functional distribution samplers consume a `RandomKey`:

| Function | Signature | Distribution & notes |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | Continuous uniform on `[0.0, 1.0)`. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | Continuous uniform on `[low, high)`. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Discrete uniform on `[0, bound)` via rejection sampling. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | Discrete uniform on `[low, high)`. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Standard normal $\mathcal{N}(0, 1)$ via Box-Muller transform. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Normal $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | Rejection-sampled normal on `[low, high]`; clamps final draw after `max_attempts`. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | Exponential with rate $\lambda$ (mean $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | Single trial returning `true` with probability `p`. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` independent Bernoulli trials. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | Failures before first success; asserts `0.0 < p && p <= 1.0` (returns `0` when `p == 1.0`). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poisson($\lambda$); Knuth algorithm for $\lambda < 30$, normal rejection for $\lambda \ge 30$; asserts `lambda >= 0.0`. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Gamma($\alpha, \beta$) via Ahrens-Dieter ($\alpha < 1$) and Marsaglia-Tsang ($\alpha \ge 1$); asserts `shape > 0.0 && rate > 0.0`. Named `gamma_sample` to avoid collision with `core.math.special.gamma`. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | Beta($\alpha, \beta$) on `[0, 1]` from two independent gamma samples. |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | $\chi^2(k)$ via `gamma_sample(key, k / 2.0, 0.5)`. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | Student's $t$ with $\nu$ degrees of freedom. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Cauchy($x_0, \gamma$) via inverse CDF. |

### Shuffling, permutations, and sampling

| Function | Signature | Behavior |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | Uniform Fisher-Yates permutation of `0..n`. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | In-place Fisher-Yates shuffle. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | Single uniform element from `v`. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` independent samples with replacement. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` distinct samples via `permutation`; asserts `n <= v.len()`. |

### Reproducible Monte Carlo example

Using `RandomKey.fold_in` gives each trial an independent subkey regardless of execution order or parallelism:

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // bit-identical across runs

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Never reuse a RandomKey"}
`RandomKey` values are deterministic seeds, not mutable cursors. Passing the same key to two draws (`uniform_01(key)` and `uniform_01(key)`) produces identical numbers; always derive fresh subkeys with `split()`, `split_n(n)`, or `fold_in(tag)`.
:::

### Imperative multi-stream `PCG` and `Rng` shuffling

When writing sequential loops or independent worker streams, use `PCG` with distinct `stream` IDs or `Rng` to manage key splitting automatically:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Two independent PCG streams from the same seed.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // Stateful Rng automatically splits its internal RandomKey on every draw.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Status

| File | Status | Notes |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — covers `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32`, and unbiased `secure_range` under the interpreter. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) and [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — covers `RandomKey`, `XorShift128`, multi-stream `PCG`, `Rng`, all distribution samplers, permutations, shuffling, and sampling under the interpreter. |

## See also

- [`core.id`](/docs/stdlib/id) — UUID, ULID, NanoID, and Snowflake identifier generators.
- [`core.subtle`](/docs/stdlib/subtle) — constant-time comparison and secret zeroization.
- [`core.hash`](/docs/stdlib/hash) — cryptographic and non-cryptographic digests.
- [`core.math`](/docs/stdlib/math) — elementary functions, constants, and tensor sampling.
