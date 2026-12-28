---
sidebar_position: 10
title: "Corpus — cog 간 프리미티브"
description: "ATS-V의 코퍼스 측: CorpusInvariant 배리언트, @arch_corpus 선언, 추이적 피어 워커(AP-019 / AP-024), 그리고 기반 간 브리지. cog별 Shape보다 한 단계 위에 위치하는 아키텍처 프리미티브입니다."
slug: "/ko/docs/architecture-types/primitives/corpus"
locale: "ko"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus — cog 간 프리미티브 {#corpus-cross-cog-primitives}

여덟 가지 cog별 프리미티브([Capability](./capability.md), [Boundary](./boundary.md), [Composition](./composition.md), [Lifecycle](./lifecycle.md), [Foundation](./foundation.md), [Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))는 *단일 cog*의 아키텍처 의도를 기술합니다. 일부 아키텍처 결함은 cog별로 국한되지 않으며, 둘 이상의 cog가 합성될 때 비로소 드러납니다. **코퍼스(Corpus) 프리미티브**는 이러한 cog 간 검사를 위한 메커니즘입니다.

이 페이지는 프리미티브 카탈로그를 마무리합니다. cog별 프리미티브가 "*이* cog는 어떤 모습인가?"에 답한다면, 코퍼스 프리미티브는 "*전체 cog 그래프가 함께* 어떤 모습인가?"에 답합니다.

## 1. 별도의 프리미티브가 필요한 이유 {#1-why-a-separate-primitive}

cog별 `@arch_module(...)` 검사는 해당 cog 자체의 컴파일 중에 실행되어 Capability 규율, 수명 주기 무결성, 그리고 46개 패턴 카탈로그(`AP-001`..`AP-046`)의 아키텍처 결함을 확인합니다. 그러나 개별 cog는 스스로 다음 사항을 알 수 없습니다.

- 자신의 `composes_with` 체인이 다중 홉 순환을 형성하는지 여부.
- 자신이 주장하는 기반(foundation)이 추이적으로 도달하는 모든 cog와 *일관적인지* 여부.
- 자신이 `requires`하는 Capability가 코퍼스 내 다른 어딘가의 cog에 의해 *노출되는지*(또는 외부 항목으로 등록되어 있는지) 여부.
- 두 홉 이상 떨어진 어떤 cog가 이 cog가 주장하는 순위 아래로 수명 주기를 퇴행시키는지 여부.

이 각각은 전체 합성 그래프의 창발적 속성입니다. ATS-V는 전체 코퍼스 CLI 워커인 `verum audit --arch-corpus`와 함께 `@arch_corpus(...)` 어트리뷰트 스키마 및 `verum_kernel::arch_corpus::verify_corpus`(커널 테스트와 `arch_probe`를 통한 `verum audit --arch-discharges`에서 실행됨)로 이를 모델링합니다. (현재 `parse_arch_corpus`에는 아직 컴파일러/CLI 호출자가 없으며, `verum audit --arch-corpus`는 `verify_corpus`를 직접 호출하는 대신 애너테이션이 달린 모듈에 대해 cog별 안티패턴 엔진을 실행합니다.) Verum 측 표면은 [`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr)에 있으며, 커널 측 구현은 [`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs)에 있습니다.

## 2. 네 가지 정규 코퍼스 불변식 {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

목록 크기는 정확히 **4**로 고정되어 있습니다(Verum 측에서는 `corpus_invariant_roster_size_invariant()`로, 커널에서는 `architectural_pin_4_invariants_in_canonical_list`로 강제됨. [교차 측 핀](../cross-side-pin.md) 참조).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

`composes_with` 간선의 추이적 폐포(transitive closure)는 DAG입니다. 순환 탐지는 전체 그래프를 필요로 하므로 이는 cog별 검사가 아닌 코퍼스별 검사입니다. cog `A`가 `B`와 합성된다는 로컬 선언만으로는 `B`(또는 `B`의 추이적 폐포)가 `A`에 도달하는지 알 수 없기 때문입니다.

커널은 각 cog에서 시작하여 `composes_with` 그래프에 대해 깊이 우선 순환 탐지(`check_no_circular_dependencies`)를 실행하고, 순환에 참여하는 모든 cog를 `affected_cogs`에 나열한 `CorpusViolation`을 보고합니다(직접 자기 루프와 다중 홉 고리 모두 포함).

**참고**: cog별 결함 [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)은 제공된 `composes_graph`에 대해 개별 cog의 순환 참여 여부를 검사하며, `NoCircularDependencies`는 코퍼스 전체의 모든 순환 cog를 단일 코퍼스 수준 보고서로 집계합니다.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

코퍼스 내 모든 cog 쌍 `(A, B)`는 반드시 호환 가능한 기반에 속해야 합니다.

- `A.foundation == B.foundation`이면, 해당 쌍은 자명하게 일관적입니다.
- 정규 포함 관계 `Mltt → Cic` 및 `Hott → Cubical`에 따라 `A.foundation`이 `B.foundation`에 직접 포섭되거나(또는 그 반대인 경우), 해당 쌍은 브리지 없이 일관적입니다.
- 그렇지 않다면 `check_foundation_consistency`가 `CorpusViolation`을 보고합니다(이는 `foundation_bridges`나 `@framework(...)` 마커를 참조하지 않고 코퍼스 Shape 전반의 동등성과 직접 포섭 관계만 검사하며, 명시적 브리지는 사람과 프레임워크 공리 감사를 위해 경계를 문서화하는 역할을 합니다).

브리지가 없으면 `A`의 기반에서 유효한 정제가 `B`의 기반에서는 호환되지 않게 평가될 수 있습니다. 직접 피어 불일치는 [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005)를 발생시키며, 다중 홉 체인은 추이적 피어 워커(§5)를 통해 [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)를 발생시킵니다.

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

코퍼스 내 어떤 cog도 `stratum: MsfsStratum.LAbs`를 선언할 수 없습니다. `LAbs`는 AFN-T α(MSFS 정리 5.1)에 의해 배제되는 비어 있는 절대 경계로, 생산적인 cog가 절대 주장할 수 없습니다. cog별 결함 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)가 로컬 선언을 포착하며, `NoLAbsClaim`은 레지스트리의 모든 cog에 걸친 코퍼스 게이트 안전망 미러입니다.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

코퍼스 내 모든 cog `A`에 대해, `A.requires`의 모든 항목은 다음 중 적어도 하나를 충족해야 합니다.

- 코퍼스 내 어떤 cog `B`가 일치하는 Capability를 노출합니다(`B.exposes`에 포함됨).
- 해당 Capability가 기준 정규 Capability 온톨로지 [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)(`ATS_V_CANONICAL_CAPABILITIES`, 7개 기준 항목: `logger`, `metrics`, `tracing`, `config_read`, `config_admin`, `supervisor_spawn`, `kernel_intrinsic` — 이 중 `config_admin`과 `kernel_intrinsic`은 `transfers_privilege: true`를 설정함)에 태그가 나타나는 사용자 정의 Capability입니다.

닫힘(closure)이 성립하지 않으면 코퍼스에는 *충족되지 않은 요구 사항*이 존재하게 됩니다. 즉, 어떤 피어 cog도 노출하지 않고 기준 온톨로지에도 외부 항목으로 등록되지 않은 Capability를 cog가 요청하고 있는 것입니다.

## 3. 구조화된 진단 타입 {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

Rust 커널 측(`verum_kernel::arch_corpus::CorpusViolation`)에서 첫 번째 필드의 이름은 `invariant: CorpusInvariant`입니다. `CorpusReport`는 집계된 결과입니다. `violations` 리스트가 비어 있으면 코퍼스가 네 가지 불변식을 모두 통과했음을 의미합니다.

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

`core.architecture.corpus`의 동반 순수 데이터 헬퍼에는 `corpus_invariant_tag`, `corpus_invariant_name`, `corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`, 그리고 `corpus_report_empty`가 포함됩니다. CLI에서 `verum audit --arch-corpus`는 전체 코퍼스 cog 간 분석을 실행하고 위반이 발견되면 0이 아닌 종료 코드로 종료합니다.

## 4. 애너테이션 — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

`@arch_module(...)`가 단일 cog에 애너테이션을 다는 반면, `@arch_corpus(...)`는 다중 cog 바이너리나 라이브러리의 루트 수준 어트리뷰트 스키마입니다. 커널 파서(`verum_kernel::arch_parse::parse_arch_corpus` — 현재 커널 단위 테스트에서 실행되며 아직 컴파일러나 CLI 드라이버에는 연결되지 않음)는 두 개의 선택적 명명 필드를 `verum_kernel::arch::ArchCorpusAttr`로 파싱합니다.

- **`invariants`** — 검사할 불변식을 선택하는 `List<CorpusInvariant>`입니다(생략하거나 `[]`를 전달하면 기본값으로 네 가지 기준 불변식 모두에 적용됩니다).
- **`foundation_bridges`** — 명명된 피어에 대해 기반 간 합성을 승인하는 2원소 튜플 `(peer_cog, framework_corpus_label)`의 리스트입니다.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

`@arch_corpus(...)`에 인식되지 않는 필드 이름을 전달하면 `ArchParseError.UnknownField`가 발생합니다. `invariants`가 생략되면 기본적으로 전체 정규 4-불변식 목록이 적용됩니다.

## 5. 추이적 피어 워커(AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

46개 패턴 카탈로그 중 두 가지 안티패턴은 **다중 홉** 코퍼스 분석을 수행합니다. 이들은 길이 `≥ 2`인 `composes_with` 체인이 술어를 위반하는 cog에 도달할 때 발생하며, 단일 홉 검사인 `AP-005`와 `AP-009`를 보완합니다.

| 안티패턴 | 술어 (깊이 ≥ 2) | 리졸버 |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation`이고 어느 쪽도 다른 쪽을 직접 포섭하지 않음 | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | 체인을 따라 `peer.lifecycle.rank() < start.lifecycle.rank()`임 | `resolve_transitive_lifecycle_regressions` |

공유 그래프 이론 프리미티브는 [`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)에 `for_each_transitive_peer`를 노출하는 깊이 우선 워커로 구현되어 있습니다.

| 매개변수 | 역할 |
|-----------|------|
| `start`    | 시작 cog 이름 (`&str`). |
| `registry` | 이름별로 키가 지정된 cog Shape 레지스트리 (`&BTreeMap<String, Shape>`). |
| `visit`    | 도달 가능한 각 피어마다 한 번씩 호출되어 `ControlFlow<()>`를 반환하는 콜백. |

워커는 깊이 `≥ 1`에서 도달 가능한 모든 cog에 대해 `PeerVisit { path, shape }`를 방출하며(`start` 자체는 방출되지 않음), `path`는 `start`부터 방문한 cog까지를 포함한 체인을 기록합니다. 깊이 1은 이미 `AP-005`와 `AP-009`에서 다루므로, 각 안티패턴 리졸버는 `visit.depth() >= 2`(`path.len() >= 3`과 동치)로 필터링합니다.

### 5.1 공유 워커를 사용하는 이유 {#5-1-why-a-shared-walker}

DFS 순회, 순환 중복 제거, 깊이 제한을 하나의 커널 모듈로 통합하면 다중 홉 검사 간의 불일치를 방지할 수 있습니다.

- **일관된 순환 의미론** — 모든 추이적 검사기가 동일한 방문 집합(visited-set) 중복 제거를 공유합니다.
- **공유 깊이 제한** — 하나의 `MAX_TRANSITIVE_DEPTH` 상수가 모든 추이적 순회를 제한합니다.
- **단일 재사용 지점** — 추가적인 다중 홉 검사(예: 다중 홉 `AP-022 CapabilityLaundering` 분석)는 DFS 로직을 복제하지 않고 `for_each_transitive_peer`를 기반으로 구축됩니다.

### 5.2 순환 방지 {#5-2-cycle-prevention}

`composes_with` 그래프는 비순환이어야 합니다(`AP-003`과 `NoCircularDependencies`가 비순환성을 강제함). 그러나 `AP-003`이 아직 실행되지 않았거나 레지스트리가 부분적으로만 채워진 경우에도 워커는 순환에 대비해 방어합니다. 방문한 각 cog 이름은 `BTreeSet<String>`에 기록되며, 이미 본 cog를 다시 방문하면 즉시 단락(short-circuit)합니다.

### 5.3 깊이 제한 {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32`는 적대적이거나 퇴화된 그래프에서 재귀 깊이를 제한합니다. `path.len() >= MAX_TRANSITIVE_DEPTH`에 도달하면 워커는 해당 분기를 따라 더 깊이 내려가는 것을 중단하고 더 깊은 방문을 방출하지 않은 채 나머지 순회를 계속합니다.

## 6. 기반 간 브리지 — `@framework(...)` {#6-cross-foundation-bridges-framework}

코퍼스가 정규 포섭 관계에 있지 않은 기반들(예: `Foundation.ZfcTwoInacc`과 `Foundation.Cic`)을 혼합할 때, 브리지 인용은 브리지 선언에 `@framework(bridge_corpus, "...")`로 기록되며, 티어 간 전이는 전용 `@bridge_tier(from: ..., to: ...)` 어트리뷰트를 사용합니다.

```verum
@framework(bridge_corpus, "Curry-Howard 해석을 통한 ZfcTwoInacc → Cic")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "코퍼스 검증을 위한 ATS-V 커널 방전 인용")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| 어트리뷰트 / 종류 | 방전 / 표시 대상 | 비고 |
|---|---|---|
| `@framework(bridge_corpus, "...")` | 기반 브리지 인용 | `verum audit --framework-axioms`에 의해 열거되며, 커널 내에서 다시 증명하지 않고 인용된 해석 함자를 명명합니다 (`AP-005` / `FoundationConsistency`를 억제하지는 않음) |
| `@arch_corpus(foundation_bridges: [...])` | 코퍼스 수준의 `(peer_cog, corpus_label)` 브리지 리스트 | `verum_kernel::arch_parse::parse_arch_corpus`에 의해 파싱됨 (커널 단위 테스트 완료; 아직 컴파일러/CLI 검사에는 연결되지 않음) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | 티어 간 호출 애너테이션 | `verum_kernel::arch_parse::parse_bridge_tier`에 의해 파싱됨 (`check_tier_mixing`에서는 아직 참조하지 않음) |
| `@framework(ats_v, "...")` | ATS-V 커널 방전 인용 | 커널 측 방전 계약을 문서화함 |

`@framework(...)` 마커는 감사자(또는 [`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/) 아래의 외부 증명 아티팩트)가 `verum audit --framework-axioms` 및 `verum audit --foundation-profiles`를 통해 모든 기반 간 약속을 검토할 수 있도록 신뢰 경계를 투명하게 기록합니다.

## 7. 코퍼스를 닫아주는 cog별 규율 {#7-per-cog-discipline-that-closes-the-corpus}

여러 cog별 ATS-V 애너테이션은 cog별 사실을 선언하면서도 코퍼스 검사에서 핵심적인 역할을 합니다.

| cog별 선언 | 이를 소비하는 코퍼스 닫힘 검사 |
|---|---|
| `composes_with: [...]` | `NoCircularDependencies` 그래프 간선 + 추이적 피어 워커 |
| `foundation: F` | `FoundationConsistency` 쌍별 검사 + `AP-019` |
| `stratum: S` | `NoLAbsClaim` 필터 (`LAbs` 거부) |
| `requires: [...]` / `exposes: [...]` | `CapabilityClosure` 생산자/소비자 짝짓기 |
| `lifecycle: L` | `AP-024` 추이적 수명 주기 퇴행 체인 분석 |

이것이 바로 ATS-V의 지렛대 효과입니다. 모든 cog별 주장이 코퍼스 수준 불변식으로 직접 흘러 들어갑니다. 개별 cog는 자신의 로컬 `ModuleShape`만 선언하며, 코퍼스 검사기는 레지스트리로부터 cog 간 속성을 도출합니다.

## 8. `@arch_module`과의 합성 {#8-composition-with-archmodule}

다중 cog 코퍼스의 각 cog는 `@arch_module(...)`을 통해 cog별 의도를 선언하고, 코퍼스 루트는 `@arch_corpus(...)`를 통해 cog 간 규율을 선언합니다. 이 둘은 *집계(aggregation)*에 의해 합성됩니다.

```verum
// cog별 (코퍼스 내 모든 cog에 하나씩 있음)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// 코퍼스 루트 (바이너리/라이브러리당 하나)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

컴파일 중에 ATS-V 단계는 모듈마다 `verum_kernel::arch_phase::run_arch_phase_one_with(...)`를 실행하여 안정적인 `ATS-V-AP-NNN` 코드를 지닌 `AntiPatternViolation` 진단을 생성합니다. 커널-코퍼스 수준에서는 `verum_kernel::arch_corpus::verify_corpus(...)`(`verum audit --arch-discharges` 하의 `arch_probe`와 커널 단위 테스트에서 실행됨)가 Shape 레지스트리에 대해 네 가지 `CorpusInvariant` 검사를 모두 평가하고 불변식 태그(`"no_circular_dependencies"`, `"foundation_consistency"`, `"no_l_abs_claim"`, 또는 `"capability_closure"`)를 담은 구조화된 `CorpusViolation` 레코드를 방출합니다.

## 9. 감사 번들 통합 {#9-audit-bundle-integration}

cog별 검사와 cog 간 검사는 모두 `verum audit`를 통해 노출됩니다.

- **`verum audit --arch-corpus`**는 애너테이션이 달린 모든 `.vr` 파일을 순회하며 해석된 `mount` 간선을 `composes_graph`로 집계하고, mount된 피어, 피어의 티어/기반/수명 주기, 그리고 추이적 피어 해석과 함께 안티패턴 검사기를 실행한 뒤(`verify_corpus`를 호출하거나 아직 연결되지 않은 본문 순회 필드를 채우지는 않음) `target/audit-reports/arch-corpus.json`을 작성합니다.
- **`verum audit --arch-discharges`**는 20개의 ATS-V 커널 방전 인트린식(`arch_probe`를 통해 `verify_corpus`를 실행하는 `kernel_arch_corpus_verify` 포함)을 디스패치하고 `target/audit-reports/arch-discharges.json`을 작성합니다.
- **`verum audit --bundle`**은 감사 게이트 스위트를 실행하고 실행에 종속된 진단을 `target/audit-reports/bundle.json`에 기록합니다.

깨끗한 `CorpusReport`(`corpus_report_is_load_bearing(r) == true`)와 `verum audit --arch-corpus`에서의 위반 0건은 검사된 cog 간 아키텍처 속성을 확립합니다.

## 10. 자기 적용 — 코퍼스가 스스로를 타입 검사함 {#10-self-application-the-corpus-types-itself}

`core.architecture.corpus` cog *자체도* `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum: MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`을 선언합니다. 코퍼스 검사기를 포함하는 코퍼스 역시 코퍼스 검사기에 의해 검사됩니다. 이것이 [자기 적용(self-application)](../self-application.md) 규율입니다. ATS-V는 사용자 코드에 제공하는 것과 동일한 메커니즘으로 자기 자신의 구현을 타입 검사합니다. 네 가지 정규 불변식은 모든 사용자 cog와 마찬가지로 `core.architecture.corpus`에도 동일하게 적용됩니다.

- **`NoCircularDependencies`** — `core.architecture.corpus`는 자신을 추이적으로 다시 임포트하는 어떤 것과도 합성되지 않습니다.
- **`FoundationConsistency`** — `core.architecture.corpus`의 모든 추이적 피어는 `ZfcTwoInacc`를 사용합니다.
- **`NoLAbsClaim`** — `core.architecture.corpus`는 `LAbs`가 아닌 `LFnd`를 선언합니다.
- **`CapabilityClosure`** — `core.architecture.corpus`는 생성되지 않은 Capability를 요구하지 않습니다.

## 11. 상호 참조 {#11-cross-reference}

- [안티패턴 카탈로그 개요](../anti-patterns/overview.md)
- [Capability 프리미티브 — AT-1 온톨로지](./capability.md)
- [교차 측 핀 테스트](../cross-side-pin.md)
- [운영 가능화 표면](../operationalisation.md)
- [자기 적용](../self-application.md)
- [적대적 위협 모델링](../red-team.md)
