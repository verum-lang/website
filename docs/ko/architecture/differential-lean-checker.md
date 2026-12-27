---
sidebar_position: 11
title: "차분 Lean 체커"
description: "Verum의 신뢰 기반 커널과 독립 Lean 실행 파일(verum_replay_checker) 간의 인증서별 일치 게이트입니다. 24개 인증서 정규 배터리를 두 체커 모두에서 실행하며, 인증서별 판정이 일치해야 합니다. 3중 증명기 리플레이가 건전성 내보내기의 메타이론 형태를 검사하는 반면, 이 게이트는 재구현체와 동일한 수락/거부 판정을 내리는지 운영 커널을 검사합니다."
locale: "ko"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/ko/docs/architecture/differential-lean-checker"
---

# 차분 Lean 체커 {#differential-lean-checker}

> 상태: 핵심 CI 게이트(load-bearing CI gate). 모든 릴리스에서 24개 인증서 정규 배터리를 신뢰 기반 커널과 Lean ReferenceChecker로 실행하며, 인증서별 판정이 하나라도 불일치하면 감사가 실패합니다.

## 빠른 시작 {#quick-start}

독립적인 증명 검사기들이 런타임 검사와 함께 동일하게 검증하는 유계 결합 법칙(bounded associativity law)을 실행해 봅니다:

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. 이 게이트가 존재하는 이유 {#1-why-this-gate-exists}

스키마 감사는 선언된 규칙 목록을 검사하고 추상 타이핑 판정을 내보냅니다. Lean과 Coq는 지원되는 규칙 스키마를 리플레이할 수 있고, Isabelle은 구조적 단편(structural fragment)을 검사하며, Agda는 규칙 목록을 기록합니다. [외부 증명기 검증](./external-prover-verification.md)

차분 체커는 네이티브 체커와 Lean 대응 체커가 동일한 인증서를 수락하거나 거부하는지 여부를 검증합니다.

잘못된 de Bruijn 시프트, 누락된 에타(eta) 사례, 부정확한 치환, 유니버스 산술의 off-by-one 오류처럼 메타이론 형태 불일치로 드러나지 않는 커널 버그는 정확히 메타이론 체커가 잡아내지 못하는 종류의 버그입니다. 이를 해결하는 핵심 수단은 **동일한 인증서를 두 구현체 모두에 통과시켜 판정을 비교하는 것**입니다.

이것이 바로 `--differential-lean-checker`입니다. 이 설계 패턴이 드러내는 대표적인 버그 유형은 [§5](#5-bug-class-this-gate-is-designed-to-catch)를 참고하십시오.

## 2. 두 커널 {#2-the-two-kernels}

| 커널 | 구현 |
|--------|----------------|
| **신뢰 기반(Trusted-base)** | de Bruijn `Term` 계산법 위의 커널 양방향 타입 체커입니다. 판정의 권위 있는 기준(authority)입니다. |
| **Lean 참조(Lean reference)** | 구조적으로 동일한 `Term` ADT 위에 Lean 4로 작성된 독립 재구현체(`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`)입니다. 네 가지 강화된 커널 불변량(η-완전성, 유니버스 오버플로 가드, WHNF fuel 상한, 주장된 타입 검증)을 동일하게 반영합니다. |

두 구현체는 동일한 타이핑 규칙 명세(`crates/verum_kernel/src/proof_tree.rs` 및 `crates/verum_proof/src/proof_checker.rs`)를 기준으로 별도로 작성되었으며, 한쪽에 버그가 있을 때만 서로 다른 판정을 내리도록 설계되었습니다.

## 3. 24개 인증서 정규 배터리 {#3-the-24-cert-canonical-battery}

이 배터리(`crates/verum_kernel/src/canonical_battery.rs`의 `canonical_battery()`)는 핵심 커널 경로를 모두 테스트하도록 수작업으로 구성되었으며, 단일 진실 공급원(single source of truth)으로서 커널 크레이트에 위치합니다. 동일한 24개 인증서가 이 게이트(Rust↔Lean 교차 언어)**와** 인프로세스 N-커널 게이트([3중 커널 차분 검증](./three-kernel-differential.md))를 모두 통과합니다. 배터리를 한 곳에서 수정하면 두 게이트 모두에 새로운 커버리지가 자동으로 반영됩니다.

### 수락 경로 인증서(15개 인증서 — 두 커널 모두 수락해야 함) {#accept-path-certificates-15-certs-both-kernels-must-accept}

| 인증서 ID | 항(Term) | 주장된 타입(Claimed type) | 검증되는 커널 규칙 |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | 최하위 유니버스에서의 T-Univ |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | 중간 계층에서의 T-Univ |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | `U(0)`에서의 T-Lam-Intro + T-Var |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | `U(3)`에서의 T-Lam-Intro + T-Var |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | 다형 항등 함수(깊이 2) |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form(정의역/공역의 `max`) |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | 유니버스 타워 최상단 경계 |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + 외부 바인더 조회 |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | 상위 유니버스에서의 T-Pi-Form |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | `U(0)`에서의 항등 화살표 |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | 깊은 바인더 조회(깊이 3) |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | β/η 축약을 통한 T-Conv |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | 중첩 T-Pi-Form(깊이 2) |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | 중첩 T-Lam-Intro(깊이 2) |

### 거부 경로 인증서(9개 인증서 — 두 커널 모두 거부해야 함) {#reject-path-certificates-9-certs-both-kernels-must-reject}

| 인증서 ID | 항(Term) | 주장된 타입(Claimed type) | 거부 이유 |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | T-Univ 위반(유니버스 레벨을 건너뜀) |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | 빈 컨텍스트에서 자유 변수 T-Var |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | T-Conv 불일치(함수를 `U(0)`으로 주장) |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | T-App-Elim 정의역 불일치(`U(5)` vs `U(0)`) |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | 비함수에 T-App-Elim 적용 |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | 정확한 유니버스 후속자는 결코 `0`으로 래핑되어서는 안 됨 |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | `claimed_type` 검증: 그 자체가 타입이어야 함 |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | 중첩 T-App-Elim 정의역 불일치 |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | T-Conv 불일치(함수를 `U(1)`로 주장) |

합계: 24개 인증서(수락 15개 + 거부 9개). 이 배터리는 회귀에 대해 닫혀 있으며, 커널에서 새로운 결함이 발견될 때마다 회귀 항목이 `canonical_battery()`에 추가됩니다.

## 4. 프로토콜 {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24개 CanonicalCert 항목       │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ 신뢰 기반 커널     │           │ 배터리 직렬화      │
  │                    │           │ → JSON 파일        │
  │ Certificate::      │           └─────────┬──────────┘
  │ verify(cert)       │                     │
  │ (각 인증서별 실행) │                     ▼
  │                    │           ┌────────────────────┐
  │ → Vec<Verdict>     │           │ lake build         │
  └─────────┬──────────┘           │ verum_replay_      │
            │                      │ checker (Lean exe) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Lean exe 실행      │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → JSON 판정 결과   │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ 교차 검증            │
                 │ 인증서별 ok 필드     │
                 │ 일치 여부 확인       │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Total: 24, Agreements:   │
               │ 24, Disagreements: 0     │
               └──────────────────────────┘
```

Lean 실행 파일(`verum_replay_checker`)은 `verification/external/lean/lakefile.toml`에 정의된 Lake 타깃입니다. Rust 감사 하네스(`crates/verum_cli/src/commands/audit.rs`의 `load_differential_battery()`)는 필요할 때 이를 빌드(첫 빌드 이후 캐시됨)한 다음, 첫 번째 명령줄 인자로 배터리 JSON 경로를 전달하여 호출합니다. 출력은 stdout에서 읽어 파싱한 뒤 Rust 판정 결과와 교차 비교합니다.

판정은 `ok : Bool` 필드만으로 비교합니다. 오류 태그는 진단용으로 저장되지만 구현체 간 일치할 필요는 **없습니다**(오류 범주의 차이는 정확성 주장이 아니라 구현 선택의 영역입니다).

## 5. 이 게이트가 탐지하도록 설계된 버그 유형 {#5-bug-class-this-gate-is-designed-to-catch}

차분 패턴은 구조적으로 서로 다른 두 커널이 동일한 입력에 대해 상이한 판정을 내릴 때만 드러나는 알고리즘적 불일치를 포착합니다. 회귀 배터리의 대표적인 사례는 유니버스 타워 최상단 경계입니다. 커널의 인증서 검증기가 `claimed_type`의 카인드를 추론할 때, `Universe(u32::MAX)`는 `claimed_type`이 유니버스 타워 최상단의 유효한 타입임에도 불구하고 그 후속자에서 `UniverseOverflow`를 유발합니다. Lean의 `Nat`은 무제한(unbounded)이므로 단순한 Lean 구현체는 해당 인증서를 수락하는 반면, 신뢰 기반 커널은 정확하게 거부합니다.

Verum의 해결 방식은 다음과 같습니다. 인증서 검증 시 카인드 검사 단계에서 발생한 `UniverseOverflow`를 "`claimed_type`이 유니버스 타워 최상단에 위치함 — 여전히 유효한 타입"으로 처리합니다. 이후 추론된 타입과 주장된 타입 간의 정의적 동치(definitional equality) 검사에서 실제 타입 불일치를 모두 잡아냅니다. 이 경계 인증서(`defect-2-univ-max-minus-one-ok`)는 회귀 배터리에 영구적으로 포함되어 있습니다.

## 일반 트레이스 인증서 {#general-trace-certificates}

이식 가능한 체커는 완전한 1차 데이터타입 선언, 소유 생성자, 의존 생성자 필드, 인덱스 패밀리, 의존 귀납법 및 검사된 지역 정의를 지원합니다. 인덱스 도메인은 의존 텔레스코프(dependent telescope)를 형성하며, 생성자 결과 인덱스와 재귀 필드 인덱스는 이를 기준으로 검사되어야 합니다. `verification/certificates/check_indexed_induction.py`는 일반 인덱스 벡터 길이 정리를 리플레이하며 변경된 인덱스나 귀납 증거를 거부합니다. 독립 Lean 참조 체커는 동일한 직렬화된 인증서를 소비하며, 정리 이름이나 메타데이터로부터 증명 규칙을 선택하지 않습니다.

`verification/certificates/generate_conservative_refinement.py`는 유한 실행 및 관측 보존(observation preservation)에 대한 닫힌 일반 증명을 생성합니다. 이 증명들은 상태 및 액션 타입, 전이 함수, 상태 의존적 액션 리프팅 및 사영(projection)에 대해 전칭 양화합니다. 실행되는 모든 허용 가능한 액션마다 단계 가환(step commutation)이 요구됩니다. 결론은 방문한 상태와 구별되는 계속(continue), 정지(stop), 거부(refuse) 결과(종료 및 거부 페이로드 포함)를 보존합니다. 관측 보존은 추가로 점별 관측 가환(pointwise observation commutation)을 요구합니다.

Verum 리포지토리 루트에서 수락 검사를 실행합니다:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

러너는 실제 바운드 네이티브 프로세스와 독립 Lean 리플레이를 사용합니다. 대조군(control)은 원래의 형식 명세는 유지한 채 연속 상태, 결과 분류, 페이로드, 재귀 허용성 및 관측 증거를 변조합니다. 거부는 반드시 증명 검사 단계에 도달해야 하며, 디코드 오류나 리소스 예산 소진은 성공적인 음성 대조군(negative control)으로 인정되지 않습니다.

이 증명들은 조건부 실행 법칙입니다. 학습, 탐색 또는 선택 품질이나, 초기 리프트 상태의 보편적 가용성, 또는 특정 런타임의 전이 및 전달 전제 구현을 입증하지는 않습니다. 또한 독립 참조 체커와의 일치가 Rust 체커 구현의 정확성에 대한 증명을 구성하는 것은 아닙니다.

## 6. 로컬에서 실행하기 {#6-running-locally}

Verum 리포지토리 루트에서 명령을 실행하십시오. `verification/external/lean/lean-toolchain`이 정확한 Lean 버전을 지정하므로, 별도의 버전을 유지하지 말고 로컬 검사와 CI 모두에서 이 고정 버전을 사용하십시오.

```bash
# 기본 실행 — 신뢰 기반 커널 + Lean 실행 파일을 실행하고 인증서별 판정을 보고합니다.
verum audit --differential-lean-checker

# 기계 소비용 JSON 출력. 배터리 + Rust 판정은
# target/audit-reports/differential-lean/battery.json에 저장되고,
# Lean 판정과 최종 판정은 stdout으로 출력됩니다.
verum audit --differential-lean-checker --format json
```

사전 요구 사항:
- elan을 통한 Lean 4: <https://leanprover.github.io/get_started/>
- Lake 빌드 단계는 증분 빌드입니다. 초기 빌드에서 `verum_replay_checker`를 컴파일하며, 이후 실행에서는 캐시된 바이너리를 재사용합니다.

## 7. CI 연동 {#7-wiring-in-ci}

이 게이트는 `verum audit --bundle`(통합 감사)의 일부입니다. 3중 증명기 리플레이와 함께 GitHub Actions 매트릭스에 추가하십시오:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (두 게이트 모두에 필요)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

CI 실패 모드: 어떤 인증서라도 불일치하면 하네스는 0이 아닌 종료 코드로 종료하며 불일치한 인증서 ID와 양측의 판정을 출력합니다. 디버그 조사 패턴은 다음과 같습니다:

1. 배터리 JSON에서 해당 인증서의 `term`과 `claimed_type`을 확인합니다.
2. 두 구현체를 단계별로 추적합니다(네이티브 체커는 `cargo test -p verum_proof` 및 `cargo test -p verum_kernel canonical_battery -- --nocapture`, Lean은 `ReferenceChecker.lean`에 대해 `lake env lean` 실행).
3. `crates/verum_kernel/src/proof_tree.rs` 및 `crates/verum_proof/src/proof_checker.rs`의 타이핑 규칙에 따라 *잘못된* 판정을 내린 커널에 버그가 있는 것입니다.

## 8. 유지보수 {#8-maintenance}

배터리에 **새 인증서를 추가**할 때:

1. `crates/verum_kernel/src/canonical_battery.rs`의 `canonical_battery()`에 `CanonicalCert::accept(...)` 또는 `CanonicalCert::reject(...)` 항목을 추가합니다. 향후 회귀 참조를 위해 안정적인 kebab-case ID를 사용하십시오. `crates/verum_cli/src/commands/audit.rs`의 `load_differential_battery()`는 이 단일 진실 공급원에서 직접 투영합니다.
2. `verum audit --differential-lean-checker` 및 `verum audit --differential-kernel`을 실행합니다. 병합 전 업데이트된 배터리는 만장일치 합의를 달성해야 합니다.

**커널 불일치를 발견**했을 때(즉, 게이트가 실패한 경우):

1. 최소 재현 실패 회귀 인증서를 `canonical_battery()`에 추가합니다.
2. 오동작하는 커널을 수정하고 결함 유형을 정규 배터리 주석과 커널 단위 테스트에 문서화합니다.
3. 모든 체커에서 해당 인증서가 만장일치 합의로 전환되는지 확인합니다.

## 9. 상호 참조 {#9-cross-references}

- 생성된 규칙 스키마의 범위와 가정은 [외부 증명기 검증](./external-prover-verification.md)에 설명되어 있습니다.
- [신뢰 커널](./trusted-kernel.md) — 이 게이트가 차분 교차 검증(second-opinion) 계층으로 작동하는 대상 TCB입니다.
- [`verum audit` CLI 인터페이스](../tooling/cli.md#kernel-soundness-band-13-gates) — 전체 감사 플래그 표.
