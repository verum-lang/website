---
sidebar_position: 7
title: 프레임워크 공리
description: "외부 수학 결과를 신뢰 공리로 가정하고 명시적 출처를 부여하며, verum audit --framework-axioms를 통해 생성되는 신뢰 경계를 나열하는 방법을 설명합니다."
locale: "ko"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/ko/docs/verification/framework-axioms"
---

# 프레임워크 공리 {#framework-axioms}

> 일부 정리는 나머지 수학 영역에서 유래합니다. Verum에서는 신뢰 경계를
> **완전히 명시적으로** 유지하면서 이러한 결과를 공리로 가정할 수 있습니다.
> 증명이 의존하는 모든 외부 결과는 `verum audit --framework-axioms`와
> `verum audit --coord`에 이름과 인용과 함께 표시됩니다.

## 빠른 시작 {#quick-start}

도메인 가정을 검사되지 않은 공리로 숨기지 말고 `requires` 절에 명시적으로 드러내십시오:

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## 프레임워크 공리가 존재하는 이유 {#why-framework-axioms-exist}

모든 정리를 제1원리부터 다시 증명할 수 있는 것도 아니고, 그래야만 하는 것도 아닙니다.

- **HTT 6.2.2.7**(Lurie의 *Higher Topos Theory*)은 작은 ∞-사이트 위의 층(sheaf)들로
  이루어진 ∞-범주가 ∞-토포스임을 명시합니다. 어떤 증명 보조기에도 HTT의
  기계화된 증명은 존재하지 않습니다.
- **Connes 2008 공리 (vii)**(Connes–Chamseddine의 스펙트럼 삼중항 재구성
  정리에 등장하는 1차 조건)는 잘 알려진 7공리 패키지이며, 그 주변의
  재구성 증명 역시 아직 누구도 기계화하지 못했습니다.
- **Petz 1996**은 행렬 공간 위의 단조 계량을 분류합니다. 이 역시 널리
  알려져 있으나 기계화되지는 않았습니다.

이 모든 결과를 순수 타입 이론에서 다시 증명할 때까지 진행을 거부한다면,
장난감 수준을 넘어서는 물리학이나 수학을 형식화하는 일은 사실상 불가능해집니다.
그렇다고 그 결과들이 증명의 지역적 결과인 것처럼 취급한다면, 외부 검토자에게
신뢰 경계가 보이지 않게 됩니다.

Verum의 해법은 타입이 지정된 애트리뷰트입니다. **공리 위치에서 조회 가능한
인용과 함께 의존성을 명시적으로 선언하십시오.**

## 프레임워크 공리 선언하기 {#declaring-a-framework-axiom}

문법은 `axiom`(또는 외부 결과에 추이적으로 의존함을 표시하고자 하는 모든
theorem / lemma / corollary)에 붙이는 일반 애트리뷰트 형식입니다.

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

두 개의 인자를 항상 다음 순서로 지정합니다.

1. **프레임워크 식별자** — 짧고 기계 판독이 가능한 `snake_case` 이름입니다.
   관례상 해당 프레임워크의 전체 공리 패키지가 위치한
   `core/math/frameworks/<name>.vr` 파일 이름과 일치시킵니다. 표준 라이브러리는
   11개의 표준 패키지를 제공하며, 오른쪽 열에는 각 패키지의 공리 수가
   나열되어 있습니다.

   | 식별자                    | 출처                                                      | 표준 라이브러리 파일                                 | 공리 수 |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|-------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7      |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5      |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Theorem 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8      |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4      |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8      |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4      |
   | `diakrisis`               | Diakrisis 기초 정리 (108.T α/ε 쌍대성 핵심)               | `core/math/frameworks/diakrisis.vr`                  | 5      |
   | `diakrisis_acts`          | Diakrisis Acts 목록 (Articulation Calculus 연산)          | `core/math/frameworks/diakrisis_acts.vr`             | 16     |
   | `diakrisis_biadjunction`  | Diakrisis 쌍수반 정리                                     | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2      |
   | `diakrisis_extensions`    | Diakrisis 기초 확장                                       | `core/math/frameworks/diakrisis_extensions.vr`       | 4      |
   | `diakrisis_stack_model`   | Diakrisis 스택 모델 정리                                  | `core/math/frameworks/diakrisis_stack_model.vr`      | 5      |

   표준 라이브러리는 `core/math/frameworks/` 아래 **11개의 단일 파일 프레임워크에 걸쳐
   총 68개의 프레임워크 공리**(`core/math/frameworks/registry.vr`의 공리 2개
   추가)를 제공하며, 이와 함께 다중 모듈 프레임워크 패키지
   (`owl2_fs/`, `msfs/`, `bounded_arithmetic/`)도 제공합니다.
   새 프레임워크를 추가하려면 `core/math/frameworks/`에 새 파일을 넣고
   증명에서 이를 인용하기만 하면 됩니다. 감사 CLI는 이 파일들을 자동으로
   탐색하며, `verum audit --framework-axioms`는 전체 목록을 나열합니다.

   각 표준 라이브러리 파일은 공통 형식을 따릅니다.

   - 공리들이 다루는 최소한의 대수적 데이터를 증언하는 운반체(carrier) 프로토콜
     (예: `Site`, `InfinityTopos`, `SpectralTriple`,
     `OperatorMonotoneFunction`, `FunctionGerm`, `Tricategory`);
   - 원저작에 이름이 붙은 정리 하나당 하나의 `@framework(name, "citation")` 공리;
   - 후속 `apply` 기반 증명이 실제로 이를 사용할 수 있도록 각 정리의
     전제 조건과 결론을 담는 `requires` / `ensures` 절.

2. **인용** — 자유 형식의 문자열 리터럴입니다. 감사자가 정확한 결과를 찾을 수
   있을 만큼 구체적이어야 합니다(절 번호, 정리 번호, 공리 이름, 페이지 참조 등).
   표준 라이브러리에 포함된 모든 공리는 `"<short-ref> (<short-description>)"`
   패턴을 따릅니다. 예: `"HTT 6.2.2.7"`, `"DCCT §3.9 (cohesive hexagon)"`,
   `"Connes 2008 axiom (vii) — Poincaré duality"`.

이 애트리뷰트는 일반 애트리뷰트 생성 규칙 `identifier , [ '(' , attribute_args , ')' ]`를
통해 문법적으로 유효하며([문법 레퍼런스 — 가시성과 애트리뷰트](../reference/grammar-ebnf.md#2-2-visibility-and-attributes) 참조),
`verum_ast::attr::FrameworkAttr`로 타입 지정됩니다. 잘못된 형식의
`@framework(...)`(잘못된 인자 개수, 문자열이 아닌 인용 등)는 조용히 허용되지 않고
보고 가능한 사용자 오류가 됩니다.

## 신뢰 경계 나열하기 {#enumerating-the-trusted-boundary}

증명 코퍼스를 출판, 감사 또는 후속 용도로 승인하기 전에 모든 검토자는 그 코퍼스가
의존하는 정확한 외부 결과 집합을 확인하고자 합니다. Verum은 요청 시 해당 집합을
출력합니다.

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- 이 도구는 프로젝트 루트 아래의 모든 `.vr` 파일을 순회하며 `target/`, 숨김
  디렉터리, `node_modules/`는 건너뜁니다.
- `axiom`, `theorem`, `lemma`, `corollary` 선언에 붙은 모든 마커가 수집됩니다.
- `Item.attributes`와 `{Theorem,Axiom}Decl.attributes`를 모두 순회하므로
  애트리뷰트 배치 위치(키워드 바깥쪽 또는 선언 내부)가 가시성에 영향을 주지
  않습니다.
- 잘못된 형식의 `@framework(...)` 애트리뷰트가 있으면 명령이 0이 아닌 종료 코드로
  종료되므로 CI에서 "숨겨진 공리 없음" 게이트를 걸 수 있습니다.

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## 내보내기 및 인증서 경계 {#export-and-certificate-boundaries}

`verum export`는 현재 두 가지 대상만 활성화되어 있습니다: `--to typed-ir`(버전이
지정된 타입화 AST)과 `--to owl2-fs`(OWL 2 함수형 스타일 구문). 외부 증명 대상
(`coq`, `lean`, `dedukti`, `agda`, `metamath`)은 출력을 기록하기 전에 종료 코드
`106`으로 실패-닫힘(fail-closed) 거부되며, `isabelle`은 인식되는 CLI 대상이
아닙니다. 정확한 거부 정책 및 승인 기준은 [증명 내보내기](./proof-export.md)를
참고하십시오.

`verum export --to owl2-fs --with-provenance`로 OWL 2 온톨로지를 내보내면,
함께 생성되는 `<output>.provenance.json` 사이드카가 각 선언의
`framework_name`과 `framework_citation`을(리플레이된 증명 인증서가 아닌)
출처 메타데이터로 기록합니다. 최소 네이티브 인증서 미적분(`.vproof` /
`verum-native/1`)에는 프레임워크 공리 생성자가 없으므로, 가정된 모든 전제는
닫힌 판단 안에 명시적으로 서술되거나 별도의 프로파일 아래에서 검사되어야 합니다.

## 계층화된 정리 태그 {#stratified-theorem-tags}

*엄밀(rigorous)* 정리, *프레임워크 조건부(framework-conditional)* 정리,
*계층화된(stratified)* 정리를 구분하는 코퍼스의 워크플로는 다음과 같습니다.

1. 엄밀 코어 정리는 자체적으로 `@framework`를 갖지 않으며 `@framework`로
   표시된 공리에만 의존합니다. 증명은 인용된 결과만큼 강력합니다.
2. 프레임워크 조건부 정리는 자체 `@framework` 마커를 가지므로 소비자는 해당
   정리가 X를 조건으로 함을 즉시 알 수 있습니다.
3. 계층화된 정리는 관련된 모든 마커를 나열하며, 감사 출력으로 인해 간단한
   `grep`만으로 계층 구분이 가능해집니다.

이 관례에 따라 모든 정리의 신뢰 기반은 어떤 검토자에게든 몇 초 만에 파악되며,
출처 정보가 절대 누락되지 않습니다.

## 신뢰 커널과의 상호작용 {#interaction-with-the-trusted-kernel}

네이티브 이름 기반 항 검사기(named-term checker)에서 `infer`는 제공된
`AxiomRegistry`에서 이름으로 `CoreTerm::Axiom`을 해석합니다. 조회에 성공하면
레지스트리에 저장된 타입을 반환합니다. 알 수 없는 이름이면 실패합니다. 현재 정리와
등록된 공리가 모두 좌표를 갖는 경우, 검사기는 좌표 정책도 함께 적용합니다.
이 사용에 대한 권한은 등록된 선언에서 비롯됩니다. 인용은 가정의 기원을
기록합니다.
[검사 API](../architecture/verification-pipeline.md#checking-apis)

## IOU 공리 레지스트리 — 커널 규칙 신뢰 확장 {#the-iou-axiom-registry-kernel-rule-trust-extension}

`@framework`로 표시된 사용자 선언은 증명이 수행한 가정을 기록합니다.
커널 규칙 목록(kernel-rule inventory)은 어떤 추론 규칙이 추상 스키마를 갖고
있으며, 해당 규칙에 어떤 의무가 남아 있는지를 설명합니다.
내보내기 도구는 `verum_kernel::soundness`의 `canonical_rules()`를 읽습니다.

| 상태 | 목록이 기록하는 내용 |
|---|---|
| `Proved` | 내보낸 타입 관계에 대한 로컬 규칙-스키마 유도. |
| `UnverifiedFrameworkReference` | `lemma_path`, `framework`, `citation`을 포함한 상위 참조. 구현에 대한 적용 가능성은 미해결 상태로 남아 있음. |
| `Admitted` | 명시적으로 미해결된 규칙 의무와 그 사유. 내보내기 도구는 해당 정리를 생략함. 이름 붙은 IOU 목록은 `iou_axiom_specs()`를 통해 확인 가능. |
| `Unsupported` | 실행 가능한 거부 또는 네이티브 규칙이 없는 추론. |
| `ModelUnavailable` | 필요한 증거가 내보내기에 부재한 네이티브 판단. |

예를 들어, 참조가 있는 일곱 개의 의존 함수 및 쌍 규칙은 Lean 및 Coq 모델에
생성자 증명을 갖고 있습니다. 이러한 생성자 중 하나를 적용하면 선언된 스키마가
증명됩니다. 구체적인 검사기를 위해 인용된 상위 결과를 가져와 인스턴스화하는
작업은 별도의 증명이 될 것입니다. `K_FwAx` 자체는 네이티브 검사기가 사용하는
권위 있는 레지스트리 조회 및 좌표 정책이 내보내기에 없기 때문에
`ModelUnavailable`입니다.

### `--trust-extension-report` 감사 {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json`은 규칙 분류, 참조 및
사유를 나열합니다. 38개의 항목에는 `Proved`로 분류된 21개, 미검증 참조 7개,
미지원 규칙 5개, 모델 외부의 네이티브 판단 5개가 포함됩니다. 명시적
`Admitted` 개수와 이름 붙은 IOU 목록은 모두 0입니다. 이 두 개수는 해당 메커니즘을
통해 등록된 명시적 가정만을 다룹니다. 외부 리플레이는 백엔드별로 적용 범위가
다릅니다. [외부 증명기 검증](../architecture/external-prover-verification.md)

## 실전 예제 — 두 증명 시스템 연결하기 {#worked-example-bridging-two-proof-systems}

```verum
// 파일: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// HTT 의미에서의 Grothendieck 사이트.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// HTT 6.2.2.7 공리 — 핵심 결과.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// 이 공리를 소비하는 정리. 자체적으로는 @framework로 표시되지 않으며
/// 등록된 공리를 *법으로 하여(modulo)* Verum 내에서 엄밀하고,
/// 추이적 의존성은 `verum audit --framework-axioms`에 표시됩니다.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

이 파일에 대해 `verum audit --framework-axioms`를 실행하면 다음이 출력됩니다.

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— 이는 외부 검토자가 `bures_topology_is_topos`를 유효한 결과로 승인하기 전에
필요한 정확한 신뢰 경계 정보입니다.

## 참고 항목 {#see-also}

- **[점진적 검증](/ko/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — 13-전략 스펙트럼의 맥락에서 이 애트리뷰트를 소개하는 절.
- **[아키텍처 → 신뢰 커널](/ko/docs/architecture/verification-pipeline#trusted-kernel)**
  — `AxiomRegistry::register`가 LCF 검사 루프에 연결되는 방식.
- **[계약](/ko/docs/verification/contracts)** — 공리 선언에서 사용하는
  `requires` / `ensures` 문법.
- **[증명](/ko/docs/verification/proofs)** — `apply`를 통해 전술 스크립트
  내부에서 공리를 적용하는 방법.
