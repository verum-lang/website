---
sidebar_position: 5
title: 성능
description: Verum 성능을 측정하고 이해하며 개선하는 방법입니다.
locale: "ko"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/ko/docs/guides/performance"
---

# 성능 {#performance}

Verum 코드는 기본적으로 빠르게 시작하며(LLVM AOT, CBGR(권한 기반 세대 참조)
이스케이프 분석), 집중적인 노력을 들이면 매우 빠르게 만들 수 있습니다.
이 가이드에서는 성능을 측정하는 방법과 어디에 노력을 기울여야 하는지 다룹니다.

## 빠른 시작 {#quick-start}

핫한 내부 루프의 슬라이스 또는 고정 배열 매개변수를 Tier 1 `&checked` 참조로
명시적으로 승격하여, 이스케이프 분석이 CBGR 검사 오버헤드 0을 보장하도록 합니다:

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## Verum의 속도 {#the-speed-of-verum}

기본 상태에서 기대할 수 있는 수준은 다음과 같습니다:

| 워크로드 | C 대비 기준 |
|---|---|
| 타이트한 수치 루프 | 1× — 동등 |
| 포인터가 많은 자료구조 | 1× — 동등 (티어 분석으로 CBGR 검사 제거) |
| 비동기 / I/O 바운드 서버 | Rust tokio와 비슷한 수준 |
| 수학 / 텐서 연산 | SIMD 사용 시 ≥1× |
| 할당기 집약적 워크로드 | Mimalloc 급 |

C와의 동등성(parity)은 모든 워크로드 분류의 통과 기준입니다 — 1× 미만인
벤치마크는 공개 목표치로 받아들이는 것이 아니라 해결해야 할 결함으로 취급합니다.
전체 프로그램 최적화(퓨전, 역가상화, 경계 검사 제거)가 C 컴파일러보다
더 많은 정보를 볼 수 있는 영역에서는 동등 수준을 넘어서는 결과가 설계 의도입니다.

해당 범위 내에서의 편차는 특정 코드에서 CBGR 이스케이프 분석이 참조를
얼마나 잘 승격하는지에 따라 달라집니다.

## 먼저 측정합니다 {#measure-first}

```bash
verum bench                              # 모든 @bench 함수 실행
verum profile --cpu [file.vr]            # 경과 컴파일러 시간
verum profile --memory [file.vr]         # 컴파일러 참조 티어와 정적 비용 모델
verum profile --compilation [file.vr]    # 단계별 컴파일 시간
verum analyze --escape                   # 참조 티어 승격 보고서
verum analyze --refinement               # 정제 커버리지
verum build --timings                    # 단계별 빌드 시간
```

인수 없는 `@bench` 함수(`verum bench`가 `benches/`, `tests/`, `src/` 전반에서 탐색)로 벤치마크를 작성합니다:

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench`는 워밍업과 측정 단계에 걸쳐 인수 없는 각 `@bench` 함수를
호출하고 중앙값과 신뢰 구간을 계산합니다. (`verum bench` 외부에서 코드 내
프로그래밍 방식의 타이밍 하네스가 필요한 경우 `core.runtime.Bencher`가
`Bencher.new()`와 `.iter(...)`를 제공합니다.)

프로파일링하기 전에 절대 미세 최적화를 하지 마세요. 특히 다음을 유념하세요:

- **CBGR 오버헤드는 종종 0입니다** (`&checked T`로 승격됨).
- **LLVM은 `[optimization] level = 3`(릴리스 빌드)에서 공격적으로 인라이닝합니다.**
- **`Iterator.fold`는 일반적으로 직접 작성한 루프만큼 빠릅니다.**

## 가장 효과적인 5가지 개선 방법 {#the-top-5-wins}

### 1. 릴리스 모드를 켭니다 {#1-turn-on-release-mode}

```bash
verum build --release
```

기본 디버그 빌드는 2–20× 더 느립니다. 가장 큰 단일 성능 향상이므로
항상 릴리스 빌드에서 측정합니다.

### 2. 릴리스 프로파일에서 LTO를 활성화합니다 {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # 번역 단위 수를 줄여 인라이닝 효율 향상

[lto]
enabled = true
mode = "thin"          # 또는 컴파일 비용을 크게 높여 1% 정도 더 얻으려면 "full"
```

`thin` LTO는 LTO를 껐을 때보다 약 2× 정도의 컴파일 시간으로 대부분의 이점을
제공합니다. `full` LTO는 5–10×의 컴파일 시간으로 몇 퍼센트를 더 끌어올립니다.

### 3. 타깃별 CPU 지정 {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # 직접 배포할 머신용
# 또는 특정 ISA 기준선 지정:
target_cpu = "x86_64-v3"
```

`native`는 AVX2 / AVX-512 / BMI / FMA 등 해당 타깃이 지원하는 명령어를
모두 활성화합니다. 이기종 하드웨어에 배포하는 릴리스 바이너리에는 핫 함수에
`@multiversion`을 사용하세요(아래 참고).

### 4. CBGR 티어 승격 {#4-cbgr-tier-promotion}

`verum analyze --escape` 결과 핫 함수의 승격률이 낮다면, 컴파일러가
지역 스코프를 증명할 수 있도록 코드를 재작성합니다. 이스케이프가 발생하는
흔한 원인은 다음과 같습니다:

- 스코프보다 오래 사는 레코드에 참조를 저장하는 경우(소유하려면 `Heap<T>`,
  공유하려면 `Shared<T>`를 사용).
- 불투명(opaque) 함수에 참조를 전달하는 경우(컴파일러가 해당 참조에
  무슨 일이 일어나는지 볼 수 없음).
- 모든 입력이 소유된 값인 함수에서 참조를 반환하는 경우(참조가 빌려올
  대상이 없음).

재작성한 뒤에는 명시적으로 `&checked T`를 요청해 보세요 — 승격이 가능했는지
컴파일러가 확인해 줍니다.

### 5. 올바른 자료구조 선택 {#5-choose-the-right-data-structure}

- **작은 n에서의 선형 탐색**: 해싱 비용이 상쇄될 만큼 집합이 커지기 전까지는
  `List<T>`가 `Set<T>`보다 빠릅니다. 경험칙: 16개 미만이면 `List`를 우선합니다.
- **정렬된 순회 + 조회**: `Map`보다 `BTreeMap`을 사용합니다. Rust와 동일한
  O(log n) 대 O(1) 트레이드오프입니다.
- **생산자/소비자**: `Mutex<List<T>>` + `Condvar`보다 `channel`(MPSC)을 우선합니다.

## 표적 최적화 {#targeted-optimisations}

### `core.simd`를 통한 명시적 SIMD {#explicit-simd-via-core-simd}

명시적 SIMD는 알려진 배포 타깃을 필요로 합니다. 플랫폼 CPU 기능 조회에는
실행 가능한 구현이 없으므로, `@cfg(target_has_feature("avx2"))`로는 타깃이
AVX2를 지원하는지 판별할 수 없습니다. 배포 타깃이 해당 명령어를 보장할 때만
명령어를 선택하세요.

[`simd`](/ko/docs/stdlib/simd)를 참고하세요.

### `@multiversion`을 이용한 런타임 CPU 디스패치 {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="단일 버전 컴파일"}

`@multiversion`은 하나 이상의 이름 있는 `variant = "features"` 항목을 필요로
합니다. 프론트엔드가 변형들을 기록하지만, 컴파일러는 런타임 CPUID 디스패치 없이
단일 컴파일 본문만 생성합니다. 기본 구현만이 실행되는 유일한 버전이므로, 그
자체로 완전하고 올바르게 동작하도록 작성하세요.

:::

### `@inline(always)`와 `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

남용하지 마세요 — LLVM 자체 휴리스틱이 매우 뛰어납니다. 프로파일링에서
실제로 중요하다고 드러난 경우에만 아껴 사용합니다.

### 루프 언롤링 및 벡터화 힌트 {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // 위치 지정 횟수 N, 또는 @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // 또는 위치 지정 @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### 프로파일 기반 최적화 {#profile-guided-optimisation}

프로파일 기반 최적화(`--pgo`)는 `verum build`에서 지원되지 않습니다. 릴리스
빌드에서는 대신 링크 타임 최적화와 빌드 프로파일을 사용하세요:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build`는 `--release`, `--profile <NAME>`, `--lto thin|full`, 그리고
`--emit-*` 검사 플래그(`--emit-llvm`, `--emit-asm`, `--emit-bc`, `--emit-vbc`)를
제공합니다. `--pgo`와 `--opt-level`은 명령줄에서 허용되지 않습니다.

## 메모리 / 할당 {#memory-allocation}

### `Shared<T>` / `Heap<T>`를 의도적으로 사용합니다 {#use-shared-heap-deliberately}

모든 `Heap.new` / `Shared.new`는 할당을 발생시킵니다. 수명이 짧은 힙 값을
많이 생성하는 핫 경로에서는 다음을 고려하세요:

1. 반복문 사이에서 재사용되는 **지역 버퍼**.
2. **아레나(Arena)** (`core.mem.arena.GenerationalArena`) — 청크 단위 피닝(pinning)
   성장과 O(1) 일괄 재설정을 지원하는 비제네릭 바이트 범프(bump) 아레나입니다.

### 매개변수에서는 `List<T>`보다 `&[T]`를 선호합니다 {#prefer-t-over-list-in-parameters}

`&List<T>`를 받으면 호출자가 반드시 구체적인 `List`를 가지고 있어야 하지만,
`&[T]`를 받으면 더 일반적이어서 호출자가 슬라이스, 배열, 또는 `List`의
하위 범위를 넘길 수 있습니다.

### 크기를 알 때는 사전 할당합니다 {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

대:

```verum
let out: List<_> = iter.map(transform).collect();   // size_hint()를 통해 크기를 올바르게 할당함
```

이터레이터가 정확한 크기 힌트를 제공한다면 두 번째 형태도 동일한 성능을
낼 수 있습니다. 두 방식 모두 프로파일링해 보세요.

## 비동기 성능 {#async-performance}

### `Mutex` 가드 안에서 `await`하지 마세요 {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()`은 동기식이며 OS 스레드를 차단합니다.
`MutexGuard`를 `.await` 지점을 가로질러 보유하면 워커 스레드가 차단되고
다른 태스크들이 직렬화됩니다. 필요한 작업을 모은 뒤 가드를 해제하고
`await`하세요:

```verum
// 피해야 할 방식
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // .await 동안 워커 스레드를 차단함
guard.commit(data);

// 권장하는 방식
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### CPU 바운드 작업에는 `spawn_blocking`을 사용합니다 {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

비동기 실행기가 다른 태스크를 계속 처리할 수 있도록 스레드 풀 스레드를
예약합니다.

### 알맞은 실행기를 선택합니다 {#pick-the-right-executor}

`verum.toml`의 `[runtime].async_scheduler` 아래에서 비동기 스케줄러를
구성합니다. `work_stealing`이 기본값입니다(`multi_threaded`도 사용 가능).
지연 시간에 민감한 단일 스레드 워크로드(게임, GUI, 임베디드)에는
`single_threaded`를 선택하세요 — 태스크가 깨어날 때마다 발생하는 스레드 간
동기화 오버헤드를 제거합니다.

## 검증 성능 {#verification-performance}

### SMT 증명을 캐시합니다 {#cache-smt-proofs}

기본적으로 활성화되어 있으며 — 결과는 검증 의무의 SMT-LIB 지문을 키로
캐시됩니다. 빌드 전반에서 약 85%의 적중률이 일반적입니다. 확인 명령:

```bash
verum smt-stats
```

### 비유계 한정사를 피합니다 {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)`는 솔버가 트리거(trigger)를 합성하도록 강제합니다.
가능한 한 한정사에 범위를 지정하세요: `forall x in 0..n. P(x)`.

### 공통 술어를 리플렉션으로 분리합니다 {#reflect-common-predicates}

10줄짜리 술어를 서로 다른 50개의 정제 조건에 인라인으로 넣는 대신,
리플렉션된(reflected) 함수로 추출하세요. 솔버가 여러 검증 의무에 걸쳐
해당 공리를 재사용합니다.

## 컴파일 타임 성능 {#compile-time-performance}

클린 빌드에서 `verum build`가 느리다면 다음과 같이 설정합니다:

```toml
[profile.dev]
codegen_units = 256      # 병렬성 증가
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings`는 시간이 어디에 쓰이는지 보여줍니다. 전형적인
병목 지점은 다음과 같습니다:

- 제네릭이 많은 코드에서의 의미 분석 및 CBGR 이스케이프 분석.
- 많은 `@verify(formal)` 함수가 큰 검증 의무를 지니고 있을 때의 형식 검증.
- LTO가 `full`일 때의 네이티브 AOT 로워링(VBC에서 LLVM으로 변환).

## 함께 보기 {#see-also}

- **[intrinsics](/ko/docs/stdlib/intrinsics)** — 저수준 성능
  원시 연산.
- **[simd](/ko/docs/stdlib/simd)** — 이식 가능한 벡터화.
- **[문제 해결](/ko/docs/guides/troubleshooting)** — 성능이 치명적으로
  나쁠 때.
- **[아키텍처 → 런타임 티어](/ko/docs/architecture/runtime-tiers)**
  — 인터프리터 / AOT 실행 모델, CBGR 안전 티어, 그리고 다섯 가지 런타임
  프로파일.
