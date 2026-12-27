---
sidebar_position: 8
title: "증명 코퍼스"
description: "Verum에서 대규모 증명 코퍼스가 구성되는 방식 — 레이아웃, 계층화, 상태 추적, 릴리스 게이트 CI."
locale: "ko"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/ko/docs/verification/proof-corpora"
---

# 증명 코퍼스 {#proof-corpora}

계층화된 `@verify(...)` 디스패치, `@framework(name, "citation")` 공리 귀속,
LCF 스타일의 `verum_kernel`, `verum audit --framework-axioms`,
`verum audit --proof-honesty`, 그리고 `verum check-proof`를 포함한 Verum의 검증 인프라는
**어떠한** 대규모 증명 코퍼스도 지원할 수 있도록 설계되었습니다.

이 페이지에서는 Verum 기반 증명 코퍼스의 모습 — 즉, cog 레이아웃, 신뢰도별 정리 계층화 방식,
CI에서 강제되는 감사 목록, 그리고 모든 신뢰 가정과 인증서를 리플레이 가능하게 유지하는
배포 워크플로를 설명합니다.

## 빠른 시작 {#quick-start}

기본 보조정리(lemma)와 함께 검증되는 파생 정리를 담은 최소 계층화 코퍼스 파일을 실행해 보십시오:

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## 증명 코퍼스란 무엇인가 {#what-a-proof-corpus-is}

증명 코퍼스는 Verum의 패키지 레지스트리에 등록되는 외부 프로젝트(cog)로서 다음을 수행합니다:

1. 정의된 수학적 또는 과학적 주제를 포괄하는 `theorem`, `lemma`, `corollary`,
   그리고 `axiom` 항목 모음을 선언합니다.
2. `verum audit --framework-axioms`를 통해 신뢰 경계를 열거할 수 있고
   `verum audit --framework-conflicts`를 통해 상호 일관성을 검사할 수 있도록
   선언들을 `@framework(name, …)` 태그로 계층화합니다.
3. 릴리스 게이트 정리에 대해서는 `@verify(certified)` 전략을 선택하고,
   내부 보조정리에 대해서는 더 낮은 전략(`fast` / `static` / `formal` /
   `proof` / `thorough`)을 선택합니다.
4. 네이티브 증명 인증서(`verum-native/1`, `.vproof`)를 신뢰 커널(`verum check-proof`)을 통해
   리플레이하여, 허용된(admitted) 모든 가정과 소스 대응 관계를 명시적으로 유지합니다.

코퍼스는 stdlib 확장이 아니라 Verum의 *소비자*입니다.
Verum의 stdlib가 프리미티브(`core.math`, `core.theory_interop`, `core.proof.tactics`, `core.verify`)를
제공하면, 코퍼스는 이를 분야별 정리 라이브러리로 조립합니다.

## 전형적인 레이아웃 {#typical-layout}

Verum 증명 코퍼스는 추가적인 조직 규약을 따르는 일반 cog입니다:

- 연구 프로필 매니페스트가 포함된 `Verum.toml` (타임아웃, `[verify]` 기본값 및 명명된 프로필,
  허용된 프레임워크 공리 집합);
- 기초에서 점차 계층화된 내용으로 나아가는 계층형 하위 디렉터리로 분할된 `src/`.
  물리/범주론 코퍼스에서 사용하는 전형적인 계층 이름:
    - **foundations** — 코퍼스의 원자적 타입, 불변식, 균형 방정식;
    - **combinatorial** — 해석 계층을 뒷받침하는 열거적 또는 유한 구조 내용;
    - **analytical** — 지수, 점근적 성질, 수렴(바나흐 이상);
    - **statistical** — 엔트로피, 거리(metric), 정보 이론적 내용;
    - **categorical** — 그로텐디크 사이트, 응집 양상(cohesive modalities),
      ∞-토포스 폐포 (프레임워크 조건부);
    - **hott** — 로비어(Lawvere) 고정점 스타일의 자기 참조, 경로 값 정리,
      HoTT 특유 동일성 추론;
    - **core_theorems** — 코퍼스가 중심으로 삼는 최상위 결과들;
    - **fundamental_closures** — 하위 소비자가 인용하는 릴리스 게이트 핵심 정리들;
- 회귀 테스트, 수치 참조 교차 검사, 그리고 변경된 결론이 거부되는지 검증하는
  부정 대조군(negative controls)을 담은 `tests/` 트리;
- `verum check-proof`로 검사되는 네이티브 `.vproof` 인증서(및 `verum export --to typed-ir` 또는
  `verum export --to owl2-fs`로 생성된 typed-IR이나 OWL 2 온톨로지 내보내기)를 보관하는
  `certificates/` 트리;
- `verum audit`와 `verum verify --ladder --ladder-format json`에서 방출된
  기계 생성 감사 보고서.

이 레이아웃을 따르는 모든 코퍼스는 아래에 설명된 릴리스 게이트 CI 처리를 받을 수 있습니다.

## 계층화 {#stratification}

엄밀한 코어(rigorous-core)와 프레임워크 조건부(framework-conditional) 내용을 혼합하는 코퍼스는
정리를 네 가지 계층(tier)으로 계층화합니다:

| 계층                          | 설명 |
|-------------------------------|------|
| **엄밀한 코어 (Rigorous core)** | Verum의 의존 / 정제 / 입방(cubical) 타입 이론 내부에서 제1원리로부터 증명 가능. 최고 엄밀도 계층으로, 정리 자체에는 `@framework` 태그가 없음. |
| **프레임워크 조건부 (Framework-conditional)** | 외부 수학 프레임워크(예: Lurie HTT, Schreiber DCCT, Connes 재구성, Petz 분류, Arnold–Mather 파국 이론, Baez–Dolan 일관성)에서 가정한 결과에 의존함. 이러한 모든 의존성은 `@framework(name, "citation")`으로 선언함. |
| **계층적 / 해석적 (Stratified / interpretive)** | 혼합 엄밀도 내용 — 부분적으로 엄밀하고 부분적으로 해석적이며, 인증된 코어와 명확히 분리됨. |
| **기타 (Miscellaneous)** | 역사적 주석, 따름정리(corollaries), 정의적 전개(definitional unpackings). |

`@framework` 마커는 계층을 기계 검사 가능하게 만듭니다.
`verum audit --framework-axioms`는 인용 문헌과 함께 코퍼스 내 모든 프레임워크 조건부 선언을
열거하고, `verum audit --framework-conflicts`는 양립 불가능한 기초 조합(예: UIP와 단가성(univalence)의 결합)을 거부합니다.

## 코퍼스에서 모든 Verum 기능이 중요한 이유 {#why-every-verum-feature-matters-for-a-corpus}

| Verum 기능              | 코퍼스 사용 지점 |
|-------------------------|-----------------|
| **정제 타입 (Refinement types)** | `type FiniteDim is Dimension { self == 7 };`는 타입 수준에서 도메인 제약을 고정합니다. 검증 엔진은 런타임 검사 없이 모든 호출 지점에서 호환성을 해소합니다. |
| **의존 Σ / Π**          | 길이 인덱스 배열(예: Kraus 연산자 배열); 타워 구성을 위한 Π-타입; 스펙트럼 삼중(spectral-triple) 데이터를 위한 Σ-타입. |
| **입방 HoTT (Cubical HoTT)** | 경로 값 정리(`Path<A>(ρ*, φ(ρ*))`는 공리적이 아니라 계산적임). 어려운 문제의 메타 논증(괴델-로비어 양수성)에는 경로 타입이 필요합니다. |
| **`@framework(...)`**   | Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan의 모든 인용은 타입 지정 어트리뷰트입니다. `verum audit --framework-axioms`가 정확한 집합을 열거합니다. |
| **`verum verify`**      | 검증 기능 라우터를 통해 정제 및 `ensures` 의무를 해소하고, 13단계 사다리(`--ladder`) 전반에 걸쳐 `@verify(...)` 주석을 평가합니다. 단계가 실패하면 진단 정보에 반례가 자동으로 표시됩니다. |
| **`verum check-proof`** | 유니버스 리프트(universe-lift) 메타 검사(`--meta-mode`)를 포함하여 `verum_kernel`을 통해 닫힌 `.vproof` 인증서를 리플레이합니다. |
| **`verum export`**      | 버전이 지정된 typed IR(`--to typed-ir`)과 OWL 2 Functional Syntax 온톨로지(`--to owl2-fs`)를 방출합니다. 외부 증명 대상(`coq`, `lean`, `dedukti`, `agda`, `metamath`)은 정확한 명제 보존 증명 변환이 활성화되기 전까지 거부됩니다. **[증명 내보내기](./proof-export.md)**를 참고하십시오. |
| **`verum audit`**       | 릴리스 게이트 감사기입니다. 프레임워크 공리 열거(`--framework-axioms`), 기초 충돌 탐지(`--framework-conflicts`), 구문적 증명 본문 형태 검사(`--proof-honesty`), `@verify(...)` 사다리 단조성 검사(`--verify-ladder`)를 수행합니다. |

## 상태 추적 {#status-tracking}

코퍼스는 수동으로 관리하는 표 대신 기계 판독 가능한 CLI 출력에서 직접 정리 상태를 추적합니다:

- `verum audit --framework-axioms --format json` — 모든 `@framework` 의존성과 인용;
- `verum audit --proof-honesty --format json` — 모든 최상위 `axiom`, `theorem`, `lemma`,
  `corollary`에 대한 구문적 분류 (파싱 및 소스 진단 포함);
- `verum verify --ladder --ladder-format json` — 검증 사다리 전반에 걸친 선언별
  `@verify(strategy)` 디스패치 판정.

코퍼스 CI 스크립트는 이러한 JSON 보고서를 커밋된 기준선(baseline)과 비교하여,
엄밀한 코어 정리가 더 거친 `@verify(...)` 전략으로 떨어지거나, 새로운 `@framework` 의존성이
조용히 추가되거나, 예기치 않은 `axiom`이나 `admit`이 유입되는 등의 회귀 발생 시 빌드를 명시적으로 실패시킵니다.

## 릴리스 게이트 CI 통합 {#release-gate-ci-integration}

Verum 기반 증명 코퍼스의 전형적인 CI 파이프라인은 네 개의 게이트를 실행합니다:

1. **파싱 + 타입 검사** — `verum check`. 파싱 또는 타입 오류가 발생하면 실패합니다.
2. **전체 검증** — `verum verify --mode proof` (및 선언별 지정된 `@verify(...)` 전략을
   강제하기 위한 `verum verify --ladder --ladder-format json`). 미해결 의무나 검증 실패가 있으면 실패합니다.
3. **프레임워크 공리 및 충돌 감사** —
   `verum audit --framework-axioms --format json` 및 `verum audit --framework-conflicts`.
   출력을 커밋된 기준선과 비교하며, 신뢰 공리 집합이 변경되거나 양립 불가능한 기초 쌍이 도입되면 CI가 실패합니다.
4. **증명 정직성 목록 + 인증서 리플레이** —
   누락된 증명 본문, 허용(admission) 또는 공허한 계약을 표시하는 `verum audit --proof-honesty --format json`과,
   코퍼스에 커밋된 `.vproof` 인증서에 대한 `verum check-proof` 및 변경된 결론이 거부되는지 확인하는
   부정 대조군 테스트를 함께 실행합니다.

대규모 코퍼스는 정리별 폐포 해시 캐시(`verum verify --closure-cache`) 또는 공유 분산 검증 캐시
(`verum verify --distributed-cache <URL>`)를 활성화하여 CI 실행 간에 검증된 결과를 재사용할 수 있습니다.

## 배포 및 재검사 {#publication-and-re-check}

코퍼스는 세 가지 아티팩트로 배포됩니다:

1. **Verum 소스** (cog 자체). Verum 툴체인을 가진 누구나 `verum check`와 `verum verify`를
   다시 실행하여 정확한 검증 판정을 재현할 수 있습니다.
2. **네이티브 증명 인증서** (`.vproof` / `verum-native/1` 아티팩트의 `certificates/` 트리).
   검토자는 `verum check-proof`(`--meta-mode` 포함)를 통해 이를 리플레이하고 동반되는
   `typed-ir` 또는 `owl2-fs` 내보내기를 교차 확인할 수 있습니다.
3. **감사 보고서** (`verum audit --framework-axioms --format json` 및
   `verum audit --proof-honesty --format json`에서 생성). 이를 읽는 사람은 누구나
   전체 신뢰 경계와 선언 목록을 한눈에 볼 수 있습니다.

이 조합을 통해 모든 주장은 Verum 검증 파이프라인, 신뢰 커널 검사기, 그리고 사람이 검토할 수 있는
공리 목록 전반에서 검사 가능하게 유지됩니다.

## 승격 진행: `axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty`는 모든 최상위 `axiom`, `theorem`, `lemma`, `corollary`를
아홉 가지 종류(`axiom-placeholder`, `theorem-admitted`, `theorem-vacuous`,
`theorem-no-proof-body`, `theorem-trivial-true`, `theorem-axiom-only`,
`theorem-single-application`, `theorem-single-step`, `theorem-multi-step`)로 분류하고
일반 텍스트 또는 JSON(`--format json`)을 stdout으로 출력하는 **구문 전용(syntax-only)** 목록
(`schema_version: 3`, `evidence: "syntax-only"`, `kernel_replayed: false`)을 제공합니다.
이는 인증서를 리플레이하는 대신 구문을 검사하므로, 증명 권위로서가 아니라 검토를 체계화하는 데 사용하십시오.

가정된 `axiom`을 진정한 `theorem`으로 승격하려면 다음이 필요합니다:

1. **수학적 주장을 완전하게 서술하십시오** — 공허한 `ensures true`나 불리언 접근자 검사로
   축소하지 말고 한정자, 스코프, 명시적 가정을 모두 보존하십시오.
2. **형식적 캐리어(carrier)와 관계를 정의하십시오** — 정리의 항들을 실제 불변식을 갖춘
   `core.math.*`(또는 코퍼스 자체의 기초 모듈) 아래에 제공된 인터페이스에 연결하십시오.
3. **해당 정확한 명제의 검사된 증명 항을 구성하십시오** — 남아 있는 모든 전제를 정리의 시그니처에
   가시적으로 유지하고 조용한 허용(admission) 없이 증명을 해소하십시오.
4. **인증서 리플레이와 부정 대조군으로 검증하십시오** — 커널을 통해 인증서를 리플레이하고
   실질적으로 변경된 결론이나 약화된 전제가 거부되는지 확인하십시오.

감사 워커(walker), 아홉 가지 분류 종류 전체, v3 JSON 스키마, 그리고 구문 목록과 인증서 리플레이 간의
경계에 대해서는 **[증명 정직성 감사](./proof-honesty.md)**를 참고하십시오.

## 참고 항목 {#see-also}

- **[신뢰 커널](./trusted-kernel.md)** — 모든 코퍼스의 인증서가 통과하는 LCF 코어입니다.
- **[프레임워크 공리](./framework-axioms.md)** — `@framework(name, "citation")`이 계층화를 드러내는 방식입니다.
- **[증명 내보내기](./proof-export.md)** — 허용된 내보내기 대상, 네이티브 인증서 형식, 그리고 외부 증명 내보내기 조건입니다.
- **[증명 정직성 감사](./proof-honesty.md)** — `verum audit --proof-honesty` 워커, 9종 분류, 그리고 `axiom` → `theorem` 승격 규율입니다.
- **[CLI 워크플로](./cli-workflow.md)** — `verum audit`, `verum verify`, `verum check-proof`, 그리고 `verum export` 명령 레퍼런스입니다.
