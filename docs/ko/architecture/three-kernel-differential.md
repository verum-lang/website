---
sidebar_position: 12
title: "3커널 차분 검증"
description: "표준 24-인증서 배터리에 대한 N-방향 일치 게이트: Slot A(proof_checker 양방향 + WHNF), Slot B(proof_checker_nbe 평가에 의한 정규화), Slot C(kernel_v0 매니페스트 기반 검증기). 두 가지 항 검사 알고리즘과 직접 검사기 정책 래퍼를 인증서별로 비교하며, 불일치 시 감사가 실패합니다."
locale: "ko"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "a1dd892da0c354b9"
slug: "/ko/docs/architecture/three-kernel-differential"
---

# 3커널 차분 검증 {#three-kernel-differential}

> 상태: 핵심 CI 게이트. 24-인증서(24-cert) 표준 배터리는 모든 릴리스마다
> 등록된 세 개의 인프로세스 검증 슬롯을 통해 실행되며, 쌍별(pairwise)
> 판정 불일치가 발생하면 감사가 실패합니다.

## 빠른 시작 {#quick-start}

세 차분 커널이 모두 동일하게 검사하는 깔끔한 분배 산술 항등식을 검증해 봅니다:

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. 이 게이트가 존재하는 이유 {#1-why-this-gate-exists}

커널 스키마 감사는 38개 규칙의 목록을 작성합니다. 외부 리플레이는
선택된 각 증명기가 인코딩한 하위 집합을 검사합니다. [외부 증명기 검증](./external-prover-verification.md)

차분 Lean 검사기 게이트는 **언어 간에 걸쳐 독립적인 Lean 재구현과
런타임 커널 판정을 비교 검사**합니다
([차분 Lean 검사기](./differential-lean-checker.md)).

그러나 이 두 가지 모두 다음 질문은 검사하지 않습니다.

> *여러 인프로세스 커널 구현들이 서로 일관성을 유지하고 있는가?*

신뢰 기반(`crates/verum_proof/src/proof_checker.rs`, `verum_kernel`이 재내보냄,
[커널 신뢰 경계](./trusted-kernel.md) 참조)은 명시적 치환 + WHNF를 사용한
양방향 타입 검사를 수행합니다.
레지스트리에는 두 개의 검증 슬롯도 포함되어 있습니다.

* **`proof_checker_nbe.rs`** (`crates/verum_proof/src/proof_checker_nbe.rs`) —
  평가에 의한 정규화(Normalisation by Evaluation). 클로저 기반 의미 평가 +
  레벨 인덱스 인용(level-indexed quote)을 사용합니다. 알고리즘은 다르지만 입출력 관계는 동일합니다.
* **`kernel_v0` 매니페스트 검증기** — 신뢰 기반의 구조적 판정에 고정한 다음,
  **직교하는(orthogonal)** 메타 건전성 검사를 수행합니다: 모든 `kernel_v0` 규칙은
  감사에 결함이 없어야(audit-clean) 하며, 메타 건전성 풋프린트는 `ZFC + 2 strongly-inaccessibles`에
  맞아야 하고, 모든 규칙별 엄격 인트린식은 표준 레지스트리를 통해 긍정적으로 디스패치되어야 합니다.

Slot B는 평가 알고리즘이 다르기 때문에 Slot A의 항 검사 결함을 드러낼 수 있습니다.
Slot C는 Slot A를 호출한 뒤 정책 검사를 추가하므로, 해당 호출의 모든 항 판정을 공유합니다.
따라서 세 슬롯 간의 일치가 세 개의 독립적인 도출을 의미하는 것은 아닙니다.
또한 항 알고리즘들은 구문 및 우주 레벨 헬퍼를 공유합니다.

이 설계가 드러내는 대표적인 버그 유형은
[§4](#4-bug-class-this-gate-is-designed-to-catch)를 참조하십시오.

## 2. 세 가지 커널 {#2-the-three-kernels}

| 슬롯 | 알고리즘 |
|------|-----------|
| **A** | 명시적 치환 + WHNF를 사용한 양방향 타입 검사(`proof_checker.rs`). 신뢰 기반입니다. |
| **B** | 클로저 + 레벨 인덱스 인용을 사용한 평가에 의한 정규화(`proof_checker_nbe.rs`). Slot A와 구조적으로 다릅니다. |
| **C** | 매니페스트 기반 메타 건전성 검증기(`kernel_v0`). Slot A의 구조적 판정에 고정한 뒤 부트스트랩 규칙 레지스트리를 순회하며 감사 무결성 + 메타 건전성 풋프린트 + 엄격 인트린식 디스패치를 단언합니다. |

기본 `KernelRegistry`는 세 가지 모두를 등록합니다. 새 슬롯이 비교에 의미 있게
합류하려면 먼저 해당 슬롯의 계산체계(calculus), 신뢰 의존성 및 완료 동작을
명시해야 합니다.

## 3. 표준 배터리 {#3-the-canonical-battery}

단일 24-인증서 라이브러리(표준 배터리 레지스트리)가 **모든** 커널 차분 감사의
단일 진실 공급원입니다.
이 게이트와 `--differential-lean-checker` 모두가 이를 소비하며,
전자는 Slot A / B / C를 통해, 후자는 Rust 커널 + Lean ReferenceChecker 실행 파일을
통해 실행합니다. 하나의 배터리, 두 개의 게이트, 상호 보완적인 커버리지입니다.

배터리는 다음 항목을 다룹니다.

| 영역 | 인증서 ID | 실행되는 커널 규칙 |
|---------|----------|------------------------|
| 우주 형성(Universe formation) | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + 우주 타워 상단 경계 |
| 변수 조회(Variable lookup) | `var0-empty-ctx-fails` | T-Var (부정 제어) |
| 항등 함수(Identity) | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| 다형성 항등 함수(Polymorphic identity) | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (깊이 2) |
| Pi 형성(Pi formation) | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| 함수 적용(Application) | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| 우주 오버플로 경계(Universe-overflow boundary) | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX)` 거부 + 타워 상단 탈출구 |
| 주장 타입 검증(Claimed-type validation) | `defect-4-claimed-is-value` | `claimed_type` 자체가 타입이어야 함 |
| 상수 함수(Const function) | `const-fn` | T-Lam-Intro 깊이 2 |
| 깊은 바인더(Deep binder) | `deep-var` | T-Var 깊이 3 |
| η-리덱스(η-redex) | `eta-via-id-application` | η를 통한 T-Conv |
| 타입 불일치(Type mismatch) | `id-claimed-as-universe` | T-Conv (부정 제어) |

총 24개 인증서입니다. 새 항목을 추가하면 모든 커널에 대한 회귀 테스트가
고정됩니다 — 인증서는 Slot A / B / C와 Lean ReferenceChecker를
자동으로 통과합니다.

## 4. 이 게이트가 포착하도록 설계된 버그 유형 {#4-bug-class-this-gate-is-designed-to-catch}

차분 패턴은 구조적으로 다른 두 커널이 동일한 입력에 대해 서로 다른 판정을 내릴 때만
드러나는 알고리즘적 버그를 포착합니다.
이 게이트가 포착한 두 가지 대표 사례는 다음과 같습니다.

1. **타워 상단에서의 우주 오버플로.** NbE 커널(Slot B)은
   `Term::Universe(n)` 분기에서 단순한 `n + 1` 산술을 사용하여 릴리스 빌드에서
   0으로 래핑(wrapping)되었기 때문에 `Universe(u32::MAX) : Universe(0)`을
   수락했습니다 — 반면 양방향 커널(Slot A)은 올바르게 거부했습니다.
   이제 두 커널 모두 `Level::checked_succ`를 거치며, 구체적 캐리어가 `u32::MAX`에
   도달하면 `None`(→ `UniverseOverflow`)을 반환합니다. 심볼릭 캐리어(`Var`/`Succ`/`Max`)는
   상한이 없으므로 구성상 오버플로가 불가능합니다.

2. **함수가 아닌 헤드에 대한 적용.** NbE 커널은 `apply_value`의 폴백이
   적용을 조용히 버렸기 때문에 `App(Universe(MAX-1), x) ≡ Universe(MAX-1)`을
   수락했습니다. Slot A는 `NotAFunction`으로 거부했지만, Slot B의 조용한 축약은
   거짓 수락(false accept)을 초래했습니다. `Neutral::NStuck(Arc<Value>)`를 도입하여
   해결했습니다. 이제 함수가 아닌 헤드는 `NApp(NStuck(f), x)`로 감싸지므로 `def_eq`가
   적용을 구조적으로 인식하고 `App(stuck, x)`를 단순한 `stuck`과 절대 동일시하지 않습니다.
   동일한 게이트가 이제 비정규 스크루티니(scrutinee)에 대한 `Fst`/`Snd` 및
   `J(_, _, scrutinee)`도 감쌉니다.

두 경우 모두 NbE의 릴리스 빌드에서 버그가 조용히 배포될 수 있었습니다.
차분 게이트는 표준 배터리에 대한 첫 번째 실행에서 이를 포착했으며,
두 경계 사례는 이제 회귀 테스트 + 속성 퍼즈(property-fuzz) 불변량으로 고정되었습니다.

## 5. 로컬에서 실행하기 {#5-running-locally}

```bash
# 기본 — 세 커널을 모두 실행하고 인증서별 판정 매트릭스를 출력합니다.
verum audit --differential-kernel

# 기계 소비용 JSON 출력. 보고서는 target/audit-reports/differential-kernel.json에 기록됩니다.
verum audit --differential-kernel --format json
```

외부 의존성이 없으며 — 세 커널 모두 Rust 내에서 인프로세스로 실행됩니다.

## 6. CI 연동 {#6-wiring-in-ci}

`verum audit --bundle`(통합 감사)의 일부입니다.

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

CI 실패 모드: 보고서는 불일치하는 각 인증서와 어느 커널이 수락했고 어느 커널이
거부했는지를 열거합니다. 디버그 조사 절차는 다음과 같습니다.

1. `crates/verum_kernel/src/canonical_battery.rs`에서 해당 인증서의 `term`과
   `claimed_type`을 읽습니다.
2. 불일치하는 커널들을 독립적으로 단계별 실행합니다. 각 커널에는 자체 `verify`
   진입점이 있으므로 실패하는 축약 단계를 표시합니다.
3. `crates/verum_kernel/src/proof_tree.rs` 및 `crates/verum_proof/src/proof_checker.rs`의
   타이핑 규칙에 따라 *잘못된* 판정을 내린 커널이 버그입니다.

## 7. 유지보수 {#7-maintenance}

표준 배터리에 **인증서를 추가할 때**:

1. `crates/verum_kernel/src/canonical_battery.rs`의 `canonical_battery()`에
   `CanonicalCert::accept(id, term, claimed_type)`(또는 `::reject(...)`)를 추가합니다.
   각 인증서는 `expected_outcome: ReplayOutcome` 필드(`ReplayOutcome::Accepted`,
   `ReplayOutcome::Rejected` 등)를 통해 예상 결과를 지니므로, 동기화를 유지해야 할
   병렬 판정 테이블이 없습니다.
2. 병합하기 전에 `verum audit --differential-kernel`과
   `verum audit --differential-lean-checker`를 실행합니다. 두 게이트 모두
   만장일치에 도달해야 하며, 커널별 온전성(sanity) 테스트가
   `cert.expected_outcome`과 일치해야 합니다.

**커널 불일치를 발견했을 때**:

1. 보고서를 감사하여 *어느* 슬롯이 불일치하는지 확인합니다.
2. 타이핑 규칙을 기준으로 Slot A의 판정을 교차 검증합니다 — 타이핑 규칙 자체가
   변경되지 않았다면 Slot A가 신뢰 기반이므로 옳아야 합니다.
3. 오작동하는 슬롯을 수정하고 표준 배터리 주석과 커널 단위 테스트에
   결함 유형을 문서화합니다.
4. 불일치가 만장일치로 전환되었는지 확인합니다.

## 8. 상호 참조 {#8-cross-references}

- [신뢰 커널](./trusted-kernel.md) — Slot A.
- [차분 Lean 검사기](./differential-lean-checker.md) —
  동일한 표준 배터리에 대한 언어 간 상호 보완(신뢰 기반 커널 ↔ Lean ReferenceChecker).
- 내보낸 규칙 스키마의 백엔드별 커버리지는 [외부 증명기 검증](./external-prover-verification.md)을 참조하십시오.
- [`verum audit` CLI 인터페이스](../tooling/cli.md#kernel-soundness-band-13-gates)
  — 전체 감사 플래그 표.
