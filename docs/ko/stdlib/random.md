---
sidebar_position: 9
title: "random — 보안 난수 vs 결정적 난수"
description: "암호학적으로 안전한 OS 엔트로피(core.random.secure)를 재현 가능한 함수형 및 상태 유지 PRNG와 확률 분포(core.random.deterministic)로부터 마운트 경로로 분리합니다."
status: partial
status_detail: "OS CSPRNG 헬퍼(core.random.secure)와 결정적 PRNG, 분포, 순열 및 셔플링(core.random.deterministic)은 core-tests/random/{secure,deterministic}와 core-tests/math/random 전반에서 인터프리터 커버리지를 갖추고 있으며, 크로스 플랫폼 네이티브 AOT 동등성은 계속 추적 중입니다."
locale: "ko"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/ko/docs/stdlib/random"
---

# `core.random` — 암호학적 난수와 결정적 난수 {#core-random-cryptographic-and-deterministic-randomness}

`core.random`은 **Ring 1.5(byte-primitive)**에 위치하며 **루트 재내보내기 없이**
난수를 두 개의 하위 모듈로 의도적으로 분리하여, 모든 호출자가 `mount` 줄에서
보안 보증 수준을 명시적으로 선언하도록 강제합니다:

## 난수 모듈 선택하기 {#choosing-a-randomness-module}

| 모듈 | 보증 | 시드 지정 / 재현 가능성 | 실패 모드 | 용도 |
| --- | --- | --- | --- | --- |
| `core.random.secure` | 임의의 많은 이전 출력을 관측한 공격자도 예측 불가 (OS CSPRNG). | 아니오 | Fail-closed: OS 엔트로피 획득 실패 시 프로세스 종료 (절대 PRNG로 폴백하지 않음). | 키, 논스(nonce), IV, 솔트(salt), 세션 토큰, 키 공유 블라인딩, 비밀번호 재설정 토큰. |
| `core.random.deterministic` | 명시적 `UInt64` 시드로부터 정확한 스트림 재현; 병렬 태스크를 위한 함수형 분할 가능 키. | 예 | 순수 계산 (잘못된 분포 매개변수에 대한 단언). | 몬테카를로 시뮬레이션, 속성 테스트, 게임, 셔플, 재현 가능한 수치 샘플링. |

:::warning{title="선택 규칙"}
공격자가 출력을 예측해서는 안 된다면 `core.random.secure`를 사용하십시오. 시드로부터 실행을 재현해야 한다면 `core.random.deterministic`을 사용하십시오. `XorShift128`이나 `PCG`는 출력 몇 개만 관측해도 내부 상태가 노출되므로, 키, 논스, 솔트 또는 토큰에는 절대 `core.random.deterministic`을 사용하지 마십시오.
:::

## 빠른 시작 {#quick-start}

`core.random.secure`를 통해 OS CSPRNG에서 예측 불가능한 정수를 추출하고, `core.random.deterministic`을 통해 재현 가능한 시드 기반 스트림이나 독립적인 PCG 하위 스트림을 구성합니다:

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

## `core.random.secure` — 운영체제 CSPRNG {#core-random-secure-operating-system-csprng}

`core.random.secure`는 `@intrinsic("random_u64")`(및 런타임 `RandomU64` /
`RandomFloat` VBC 연산)를 통해 플랫폼 CSPRNG에서 바이트 버퍼를 직접 채웁니다:

- **Linux:** `EINTR`를 재시도하는 직접 `getrandom(2)` 시스템 호출 (libc 미사용).
- **macOS:** `libSystem`을 통한 `getentropy(3)`.
- **Windows:** `BCryptGenRandom` (인터프리터) / `ProcessPrng` (네이티브 AOT).
- **지원되지 않는 타겟:** 즉시 프로세스 중단 (클록 기반 시드 또는 유저랜드 폴백 없음).

실패 가능한 바이트 슬라이스 추출이 필요한 저수준 런타임 코드는
`core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`를
사용합니다.

### 보안 난수 API 레퍼런스 {#secure-api-reference}

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | `buf.len()`바이트 전체를 새 OS CSPRNG 바이트로 제자리에서 덮어씁니다. 길이가 0인 리스트에서는 아무 동작도 하지 않습니다 (`List.with_capacity(n)`만 쓰지 말고 `List.from_elem(0_u8, n)`을 사용하십시오). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | 스택 할당 고정 크기 바이트 배열을 `buf.len()`개의 CSPRNG 바이트로 덮어씁니다. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | 임의의 가변 바이트 슬라이스(또는 부분 슬라이스)를 새 OS CSPRNG 바이트로 제자리에서 덮어씁니다. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | `n`바이트의 새 CSPRNG `List<Byte>`를 할당해 반환합니다(`n <= 0`이면 빈 `List`를 반환합니다). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | OS CSPRNG에서 암호학적으로 안전한 부호 없는 정수 하나를 추출합니다. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | 거부 샘플링을 통해 `[0, bound)`에서 암호학적으로 안전하고 편향 없는 정수를 균등하게 추출합니다(`bound <= 1_u64`이면 `0_u64`를 반환합니다). |

고수준 암호화 API(`X25519.generate_secret_key()`, `ml_kem_keygen`, `ml_dsa_sign`)는
내부적으로 CSPRNG에서 추출합니다. 사용자 지정 논스, 솔트 또는 토큰을 생성할
때는 `core.random.secure`를 직접 호출하십시오:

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

### 런타임, 하드웨어 엔트로피 및 와이어 인코딩 보장 {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **하드웨어 기반 OS CSPRNG:** 플랫폼 CSPRNG는 하드웨어 엔트로피 소스(x86의 RDRAND, ARM 엔트로피 명령어 및 OS 인터럽트 풀)로부터 재시드되며 NIST SP 800-90B 요구 사항을 충족합니다.
- **IEEE 754 균등 부동소수점 추출:** 런타임 `RandomFloat` 추출은 53개의 암호학적 비트로부터 `(bits >> 11) * 2^-53`을 계산하므로 `[0.0, 1.0)` 내의 모든 표현 가능한 이진 분수 값이 균등하며 반올림으로 `1.0`이 생성되는 일이 없습니다. 범위 스케일링된 추출은 인터프리터와 네이티브 AOT 로어링(lowering) 양쪽 모두에서 수치 범위를 검증합니다.
- **Fail-closed 계약:** OS 엔트로피를 얻을 수 없으면 런타임은 부분적이거나 약한 바이트를 반환하지 않고 종료합니다.
- **`0xFF` 이스케이프 VBC 와이어 봉투:** `RandomU64`와 `RandomFloat`는 길이 접두사가 붙은 `0xFF` 이스케이프 확장 연산코드 봉투 내부에 인코딩되며, 실행 전에 후행 피연산자 바이트와 레거시 비이스케이프 연산코드를 거부합니다.

## `core.random.deterministic` — 재현 가능한 PRNG 및 분포 {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic`은 순수 Verum으로 구현되며 두 가지 스타일을 지원합니다:

1. **함수형 분할 가능 키 (`RandomKey`)** — 공유 가변 상태 없이 결정적인 병렬 샘플링을 위해 독립적인 하위 키로 분할되는 JAX 스타일 128비트 키.
2. **명령형 상태 유지 생성기 (`XorShift128`, `PCG`, `Rng`)** — 순차 루프를 위한 가변 생성기.

*(내부적으로 `RandomKey`와 `XorShift128`은 시드 확장과 키 분할을 위해 비공개 SplitMix64 혼합 함수를 사용합니다. SplitMix64는 내부 헬퍼이며 공개 타입이 아닙니다.)*

### 생성기와 키 {#generators-and-keys}

#### `RandomKey` (함수형 128비트 키) {#randomkey-functional-128-bit-key}

| 메서드 | 시그니처 | 설명 |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | 64비트 시드를 128비트 `RandomKey`로 확장합니다. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | 두 개의 독립적인 하위 키로 분할합니다. 추출 전에 항상 분할하고, 동일한 키를 두 번의 추출에 절대 전달하지 마십시오. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | (병렬 워커 또는 벡터화된 샘플용) `n`개의 독립적인 하위 키를 생성합니다. |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | 스텝 인덱스나 워커 ID를 새 하위 키에 결정적으로 혼합합니다. |

#### `XorShift128` (상태 유지 XorShift128+, 주기 $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| 메서드 | 시그니처 | 설명 |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | 64비트 시드로부터 상태를 초기화합니다. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 다음 64비트 부호 없는 워드를 반환합니다. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `[0.0, 1.0)` 범위의 균등 `Float` (53비트). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | `[0.0, 1.0)` 범위의 균등 `Float32` (24비트). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | 거부 샘플링을 통한 `[0, bound)` 범위의 편향 없는 정수 (`bound == 0`이면 `0` 반환). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | 최상위 비트로부터 균등 `Bool`을 반환합니다. |

#### `PCG` (독립 스트림을 지원하는 PCG-XSH-RR 32/64) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| 메서드 | 시그니처 | 설명 |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | PCG 스트림을 초기화합니다(`inc = (stream << 1) \| 1`). 서로 다른 `stream` ID는 동일한 `seed`에서도 통계적으로 독립적인 수열을 생성합니다. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | 다음 32비트 치환 출력을 반환합니다. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 두 번의 `next_u32()` 추출로 조립한 64비트 워드입니다. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `[0.0, 1.0)` 범위의 균등 `Float`. |

#### `Rng` (`RandomKey` 위의 명령형 래퍼) {#rng-imperative-wrapper-over-randomkey}

`Rng`는 `RandomKey`를 감싸고 각 추출마다 자동으로 분할합니다:

- 생성자: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- 샘플링 메서드: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### 확률 분포 {#probability-distributions}

17개의 모든 함수형 분포 샘플러는 `RandomKey`를 소비합니다:

| 함수 | 시그니처 | 분포 및 비고 |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | `[0.0, 1.0)`에서의 연속 균등 분포. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | `[low, high)`에서의 연속 균등 분포. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | 거부 샘플링을 통한 `[0, bound)`에서의 이산 균등 분포. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | `[low, high)`에서의 이산 균등 분포. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Box-Muller 변환을 통한 표준 정규 분포 $\mathcal{N}(0, 1)$. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | 정규 분포 $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | `[low, high]`에서 거부 샘플링된 정규 분포; `max_attempts` 후 마지막 추출값을 클램핑합니다. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | 비율 $\lambda$(평균 $1/\lambda$)인 지수 분포. |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | 확률 `p`로 `true`를 반환하는 단일 시행. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n`회의 독립 베르누이 시행. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | 첫 성공까지의 실패 횟수; `0.0 < p && p <= 1.0`을 단언합니다(`p == 1.0`이면 `0`을 반환합니다). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | 푸아송($\lambda$); $\lambda < 30$에는 Knuth 알고리즘, $\lambda \ge 30$에는 정규 거부 샘플링 사용; `lambda >= 0.0`을 단언합니다. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Ahrens-Dieter($\alpha < 1$) 및 Marsaglia-Tsang($\alpha \ge 1$)을 통한 감마($\alpha, \beta$); `shape > 0.0 && rate > 0.0`을 단언합니다. `core.math.special.gamma`와의 충돌을 피하기 위해 `gamma_sample`로 명명되었습니다. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | 두 개의 독립 감마 표본으로부터 `[0, 1]`에서의 베타($\alpha, \beta$). |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | `gamma_sample(key, k / 2.0, 0.5)`를 통한 카이제곱 $\chi^2(k)$. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | 자유도 $\nu$의 스튜던트 $t$ 분포. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | 역 CDF를 통한 코시($x_0, \gamma$) 분포. |

### 셔플링, 순열 및 샘플링 {#shuffling-permutations-and-sampling}

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | `0..n`의 균등 Fisher-Yates 순열. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | 제자리 Fisher-Yates 셔플. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | `v`에서 균등하게 선택한 단일 원소. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | 복원 추출을 통한 `n`개의 독립 표본. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `permutation`을 통한 `n`개의 서로 다른 비복원 표본; `n <= v.len()`을 단언합니다. |

### 재현 가능한 몬테카를로 예제 {#reproducible-monte-carlo-example}

`RandomKey.fold_in`을 사용하면 실행 순서나 병렬성과 무관하게 각 시행에
독립적인 하위 키가 부여됩니다:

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
    assert_eq(a, b);  // 실행 간 비트 단위 동일성

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="RandomKey를 절대 재사용하지 마십시오"}
`RandomKey` 값은 가변 커서가 아니라 결정적 시드입니다. 동일한 키를 두 번의 추출(`uniform_01(key)`와 `uniform_01(key)`)에 전달하면 동일한 숫자가 생성되므로, 항상 `split()`, `split_n(n)` 또는 `fold_in(tag)`으로 새 하위 키를 파생하십시오.
:::

### 명령형 다중 스트림 `PCG` 및 `Rng` 셔플링 {#imperative-multi-stream-pcg-and-rng-shuffling}

순차 루프나 독립적인 워커 스트림을 작성할 때는 서로 다른 `stream` ID를 가진
`PCG`를 사용하거나, 키 분할을 자동으로 관리하는 `Rng`를 사용하십시오:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // 동일한 시드로부터 두 개의 독립적인 PCG 스트림.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // 상태 유지 Rng는 추출할 때마다 내부 RandomKey를 자동으로 분할합니다.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## 상태 {#status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — 인터프리터에서 `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32` 및 편향 없는 `secure_range`를 다룹니다. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) 및 [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — 인터프리터에서 `RandomKey`, `XorShift128`, 다중 스트림 `PCG`, `Rng`, 모든 분포 샘플러, 순열, 셔플링 및 샘플링을 다룹니다. |

## 참고 항목 {#see-also}

- [`core.id`](/ko/docs/stdlib/id) — UUID, ULID, NanoID 및 Snowflake 식별자 생성기.
- [`core.subtle`](/ko/docs/stdlib/subtle) — 상수 시간 비교 및 비밀 영점화.
- [`core.hash`](/ko/docs/stdlib/hash) — 암호학적 및 비암호학적 다이제스트.
- [`core.math`](/ko/docs/stdlib/math) — 초등 함수, 상수 및 텐서 샘플링.
