---
sidebar_position: 13
title: "속성 기반 퍼징"
description: "표준 배터리 시드 목록을 대상으로 한 변이 기반 + 생성형 속성 퍼징(property fuzz)입니다. 각 반복마다 시드를 선택하고, 1~3개 요소로 구성된 변이 체인을 샘플링해 적용한 뒤, 변이체를 기본 커널 레지스트리(Slot A / B / C)에 통과시킵니다. 불일치는 최소 실패 사례로 자동 축소(auto-shrink)되며, 샘플링 편향은 변이별, 시드별, 체인 길이 분포 커버리지 계측을 통해 관측할 수 있습니다."
locale: "ko"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/ko/docs/architecture/property-fuzz"
---

# 속성 기반 퍼징 {#property-fuzz}

> 상태: 핵심 CI 게이트. 매 릴리스마다 500회 퍼징 반복을 실행합니다.
> 불일치는 분류(triage)를 위해 최소 실패 사례로 자동 축소되며, 게이트가
> 통과할 때 커버리지 계측이 샘플링 편향을 드러냅니다.

## 빠른 시작 {#quick-start}

Verum의 속성 기반 테스트 및 퍼징 불변식을 대표하는 결정론적 대수 대합(involution) 속성(`reverse(reverse(xs)) == xs`)을 실행해 봅니다:

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. 이 게이트가 존재하는 이유 {#1-why-this-gate-exists}

24개 인증서로 구성된 표준 배터리는 커널 작성자가 테스트할 생각했던
큐레이션된 표면을 검증합니다. 하지만 커널이 큐레이션된 모든 인증서에서
일치하더라도 큐레이터가 고려하지 못한 코너 케이스에서 분기할 수 있습니다.
알고리즘적으로 구별되는 두 커널이 빠른 거부 경로를 공유하는 것이 전형적인
사각지대입니다. 둘 다 같은 계열의 잘못된 항(term)을 조기에 거부하여
겉보기에 동일해 보이지만, 정상 타입에 가까운 형태에서는 미묘하게 다르게
동작할 수 있습니다.

**속성 기반 퍼징(Property fuzz)**은 롱테일(long-tail) 보완책입니다.
수락 경로(accept-path) 표준 인증서를 **시드(seed)**로 삼아 구조적
변이(반복당 1~3개)를 적용하고, 각 변이체를 등록된 모든 커널에 통과시킵니다.
속성 불변식은 다음과 같습니다.

> *모든 변이체에 대해, 등록된 모든 커널은 동일한 판정(수락 또는 거부)에 도달한다.*

불일치는 감사 실패 신호이며, 커널 구현 버그가 바로 그러한 경우에 해당합니다.
500회의 반복은 모두 외부 의존성 없이 프로세스 내에서 순수하게 실행되므로
CI에서 게이트를 가볍게 유지할 수 있습니다.

이 게이트는 [`--differential-kernel`](./three-kernel-differential.md)(*큐레이션된*
표준 배터리를 동일한 레지스트리에서 실행)과
[`--differential-lean-checker`](./differential-lean-checker.md)(큐레이션된
배터리를 Rust↔Lean 교차 언어로 실행)를 보완합니다.

## 2. 아키텍처 {#2-architecture}

```
        seed_certificates() (수락 경로 표준 인증서 15개 +
                             수동 구성 K-콤비네이터 심층 시드 1개 = 총 16개 시드)
                       ↓
     [반복 N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 11개 문법에서 뽑은 1~3개의 변이
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (판정 + 축소 보고서 + 커버리지)
```

## 3. 시드 목록 {#3-seed-roster}

시드 집합은 **표준 배터리의 수락 경로 인증서** — 등록된 모든 커널이 수락하는
15개의 인증서에서 가져옵니다. 이는 `--differential-kernel`과 시드 목록을
공유하므로, 어느 게이트에서든 회귀가 발생하면 동일한 항 표면을 검증하게
됩니다.

여기에 수동으로 구성한 시드 1개 — **K 콤비네이터**(`λA. λB. λa. λ_. a`,
타입 `ΠA. ΠB. Πa. Π_. A`)를 추가했습니다. 이 시드는 4중 바인더 중첩 구조를
갖고 있어 표준 배터리의 어떤 인증서보다 깊습니다. 이를 통해 얕은 표준
시드만으로는 만들어 낼 수 없던 새로운 형태까지 변이 체인이 도달할 수 있는
여지를 제공합니다.

총계는 16개 시드입니다. 표준 배터리에 새로운 수락 경로 인증서를 추가하면
퍼징 시드 목록에도 자동으로 반영됩니다.

## 4. 변이 문법 {#4-mutation-grammar}

11가지 변이가 커널의 핵심 경계를 다룹니다.

| 변이 | 동작 | 일반적 효과 |
|----------|--------------|----------------|
| `LiftAllUniverses { delta }` | 항(term)과 타입 양쪽의 모든 `Universe(level)`에 `delta`를 더함(`Level::Succ`/`Max`의 `Concrete` 피가수들을 순회) | 보통 타입 가능성을 유지함(누적성(cumulativity) 테스트) |
| `LiftTermUniversesOnly { delta }` | 항 쪽의 유니버스만 올림 | 보통 깨짐 — 두 커널 모두 동일하게 거부해야 함 |
| `LiftClaimedTypeUniversesOnly { delta }` | 타입 쪽의 유니버스만 올림 | 보통 깨짐 — 동일함 |
| `ReplaceTermWithUniverseZero` | 항을 `Universe(Concrete(0))`으로 대체 | 보통 깨짐 |
| `ReplaceClaimedTypeWithUniverseZero` | 타입을 `Universe(Concrete(0))`으로 대체 | 보통 깨짐 |
| `ReplaceTermWithFreeVariable { idx }` | 항을 `Var(idx)`(빈 컨텍스트에서 자유 변수)로 대체 | `UnboundVariable`로 반드시 거부되어야 함 |
| `AppToNonFunction` | 항을 `App(term, Universe(0))`으로 감쌈 | 반드시 거부되어야 함(비함수에 대한 App) |
| `WrapTermInExtraLam { domain }` | 항을 추가 람다 계층으로 감쌈 | 보통 깨짐(항 타입이 변경됨) |
| `SwapTermAndType` | `term`과 `claimed_type` 필드를 맞바꿈 | 보통 깨짐 |
| `PiDomainToUniverseZero` | 최상위 Pi-바인더의 도메인을 `Universe(0)`으로 대체 | 종종 본문 호환성이 깨짐 |
| `LamDomainToUniverseZero` | 최상위 Lam-바인더의 도메인을 `Universe(0)`으로 대체 | 종종 깨짐 |

**변이 체인(mutation chain)**은 순차적으로 적용되는 1~3개의 변이입니다.
길이가 3을 초과하는 체인은 포화 상태에 이르러(변이가 더 이상 새로운 형태를
만들어내지 못함) CI 예산만 낭비합니다. `MAX_MUTATION_CHAIN_LEN = 3`이 상수로
고정되어 있습니다.

## 5. 결정론과 재현성 {#5-determinism-reproducibility}

PRNG는 캠페인의 `base_seed` 상수(`0xA174_F022_5EE7_DEAD`)로 시드된
xorshift64*입니다. 커널이 의존성 표면을 최소화하도록 `rand` 크레이트
의존성은 두지 않습니다.

**같은 시드 → 같은 변이체 시퀀스.** CI에서 발견된 불일치는 기록된 시드로
로컬에서 재실행하여 이분 탐색(bisect)할 수 있으며, 감사 보고서에 기록된
정확한 `(iteration, seed_index, chain_tags)` 삼중쌍이 실패한 변이체를
고유하게 식별합니다.

## 6. 축소(Shrinking) {#6-shrinking}

불일치가 발견되면 하네스가 체인을 최소 실패 사례로 **자동 축소**합니다.

알고리즘: 고정점(fixpoint)에 도달할 때까지 반복하는 탐욕적 1-요소 제거
방식입니다. 각 단계에서 체인으로부터 하나의 변이를 제거해 보고(모든 위치 시도)
레지스트리를 통해 재실행합니다. 불일치를 *유지하는* 첫 번째 제거 결과가 새로운
체인이 되며, 이를 반복합니다. 어떤 단일 요소 제거도 불일치를 유지하지 못하면
종료합니다.

`MAX_MUTATION_CHAIN_LEN = 3`일 때 이는 축소당 최대 6회의 레지스트리 호출만
필요하므로 CI 실행 시간 예산 대비 비용이 무시할 만합니다.

빈 체인으로 축소된 경우는 최우선 순위 버그 분류에 해당합니다. 시드 자체에서
불일치가 발생한다는 뜻으로, *변이되지 않은* 큐레이션 표면에 커널 구현 간
차이(drift)가 존재함을 의미합니다. 이는 감사 출력에 별도로 보고됩니다.

## 7. 커버리지 계측 {#7-coverage-instrumentation}

모든 캠페인에 대해 세 가지 커버리지 축이 기록됩니다.

* **`per_mutation_hits`** — 변이 태그별 적중 횟수. 500회 반복 동안
  적중 횟수가 0인 변이가 있다면 의심스러운 신호입니다(`sample_mutation`
  버그나 태그 이름 변경일 가능성이 높음).
* **`per_seed_hits`** — 시드 인덱스별 적중 횟수. 16개 시드에 걸친 500회
  반복 캠페인에서는 모든 시드가 약 31회의 적중 횟수를 가져야 합니다
  (라운드 로빈 스케줄링).
* **`chain_length_distribution`** — 관측된 체인 길이의 히스토그램.
  인덱스 `i`는 체인 길이가 `i+1`이었던 반복 횟수를 담습니다. 분포는
  `1..=MAX_MUTATION_CHAIN_LEN`에 걸쳐 대략 균등해야 합니다.

게이트가 **통과할 때** 일반 형식 출력에 표시되어, 커널 버그를 가리기 전에
샘플링 편향을 포착할 수 있습니다.

## 8. 이 게이트가 포착하도록 설계된 결함 {#8-defects-this-gate-is-designed-to-catch}

`--differential-kernel`(큐레이션된 배터리)이 포착할 수 없는 버그 유형 중
이 게이트가 잡아내는 사례는 다음과 같습니다.

* **한 커널에서의 잘못된 드 브루인 시프트(de Bruijn shift)** — 자기 자신과는
  일관되지만 클로저 기반 커널과는 어긋나는 시프트. 유니버스를 깊게 들어 올리는
  변이 체인이 시프트 연쇄를 검증합니다.
* **유니버스 산술의 오프바이원(off-by-one) 오류** — `LiftAllUniverses`로
  시작하는 모든 체인이 유니버스 사다리를 탐색합니다.
* **η-동치성 차이(drift)** — `WrapTermInExtraLam`은 η-리덱스(redex) 형태를
  생성하므로, η-동치성이 누락된 커널은 분기합니다.
* **가려진(shadowed) 바인더에서의 치환 포획(substitution capture)** — 연쇄적인
  도메인 재작성(`PiDomainToUniverseZero` 다음 `WrapTermInExtraLam`)이
  섀도잉 패턴을 구성합니다.

## 9. 로컬에서 실행하기 {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# JSON 출력 (전체 불일치 상세 정보 + 커버리지 행렬).
verum audit --differential-kernel-fuzz --format json
```

출력 예시(발췌 — 게이트 통과 시):

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. CI 연동 {#10-wiring-in-ci}

`verum audit --bundle`의 일부입니다. 외부 의존성이 없으며 순수 인프로세스
Rust로 동작합니다.

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. 유지 관리 {#11-maintenance}

**시드 추가**: 표준 배터리에 수락 경로 인증서를 추가하세요. 퍼징 시드
목록이 이를 자동으로 반영합니다.

**변이 추가**:

1. 차등 퍼징(differential-fuzz) 모듈의 `Mutation` 열거형에 배리언트를
   추가합니다.
2. 해당 배리언트의 `apply_mutation` 분기를 구현합니다.
3. 배리언트의 안정적인 진단 태그를 확장합니다.
4. 이를 뽑을 수 있도록 `sample_mutation`을 확장합니다.
5. `verum audit --differential-kernel-fuzz`를 실행하여 새 태그가 커버리지
   행렬에 0이 아닌 적중 횟수로 나타나는지 확인합니다.

**불일치 분류(Triaging)**:

1. 감사 보고서에서 불일치 상세 정보와 축소된 최소 체인을 읽습니다.
2. `seed_certificates()[seed_index]`에 최소 체인을 적용해 변이체를
   재구성합니다.
3. 불일치한 커널들을 독립적으로 단계별 추적합니다 —
   `crates/verum_kernel/src/proof_tree.rs` 및
   `crates/verum_proof/src/proof_checker.rs`의 타이핑 규칙에 따라 잘못된
   판정을 내린 커널이 버그입니다.
4. 버그가 조용히 재발하지 않도록 최소 변이체를 반영한 회귀 인증서를 표준
   배터리에 추가합니다.

## 12. 상호 참조 {#12-cross-references}

- [신뢰 커널](./trusted-kernel.md) — Slot A.
- [삼중 커널 차등 검증](./three-kernel-differential.md) —
  큐레이션된 배터리 자매 게이트(동일한 레지스트리, 다른 입력 분포).
- [차등 Lean 검사기](./differential-lean-checker.md) —
  교차 언어 보완 게이트.
- [`verum audit` CLI 인터페이스](../tooling/cli.md#kernel-soundness-band-13-gates)
  — 전체 감사 플래그 표.
