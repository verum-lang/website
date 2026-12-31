---
sidebar_position: 3
title: "이론 상호운용"
description: "이론 레지스트리, Kan 확장 번역, 하강 일관성 감사, JSON-RPC 상호교환 프로토콜, MSFS 좌표, Nieuwenhuis-Oliveras 합동 폐포 및 프레임워크 간 Morita 브리지."
status: partial
status_detail: "core-tests/theory_interop의 5개 하위 모듈 전체에서 인터프리터 적합성 테스트가 통과합니다. bridges는 complete 상태(oc_dc_bridge는 자체 partial 스위트를 보유)이며, core, protocol, congruence_closure, coord 및 coord_ordinal은 partial 커버리지를 보유합니다. 네이티브 AOT 동등성 및 MsfsCoord/MsfsTheoremCoord 스위트는 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/ko/docs/stdlib/theory-interop"
---

# `core.theory_interop` — 이론 상호교환 프리미티브 {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop`는 **형식적으로 표현된 이론**을 ∞-토포스의 대상으로 구성, 번역 및 감사합니다. 시스템 간에 형식 이론을 교환하거나 비교하는 증명 인프라 및 외부 도구(정리 증명기 브리지, IDE 플러그인, LLM 보조 번역기)를 위해 설계되었습니다.

- **링 계층:** `core/rings.toml`의 Ring 5 (`domain`); 의존성이 가벼운 `core.theory_interop.coord` 하위 모듈은 `core.math.frameworks.registry`와 감사 도구가 전체 ∞-토포스나 JSON-RPC 계층을 끌어들이지 않고도 좌표를 해석할 수 있도록 더 아래인 **Ring 3 (`runtime`)**에 위치합니다.
- **마운트 경로:** `core.theory_interop` (하위 모듈 `core`, `protocol`, `coord`, `congruence_closure`, `bridges`).

:::caution{title="대상 독자"}
일반적인 애플리케이션 코드를 작성하고 있다면 이 모듈은 필요하지 않습니다. Verum 위에서 검증 도구, 증명 보조기 브리지 또는 자동화된 이론 비교 서비스를 구축하고 있다면 계속 읽어 보십시오.
:::

## 모듈 구성 {#module-layout}

| 하위 모듈 | 링 | 연산 |
| --- | --- | --- |
| `core.theory_interop.core` | Ring 5 | 이론 로드, 명제 번역(수동 또는 오라클 보조), 하강 일관성 검사, 의존성 그래프 감사 및 판정 분류 |
| `core.theory_interop.protocol` | Ring 5 | JSON-RPC 2.0 와이어 타입, 타입 지정 매개변수 파서, 상태 유지 서버 및 메서드 디스패처 |
| `core.theory_interop.coord` | Ring 3 | 장애(obstruction) 판정 분류(`TranslationVerdict`), 가산 `Ordinal` 대수 및 MSFS `(framework, ν, τ)` 좌표 |
| `core.theory_interop.congruence_closure` | Ring 5 | 유한 기저 항 DAG 위의 Nieuwenhuis–Oliveras 합동 폐포 |
| `core.theory_interop.bridges` | Ring 5 | 프레임워크 간 Morita 브리지 레지스트리(`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) 및 방향성 번역 마커 |

## 아키텍처 스택 {#architecture-stack}

`core.theory_interop`는 [`core.math`](/ko/docs/stdlib/math) 아래의 수학적 기초 위에 놓인 **애플리케이션 계층**입니다. 검증, 커널 건전성 메타 정리, 분리 논리 등 `core.math`의 다른 소비자는 JSON-RPC 서버나 브리지 레지스트리의 임포트 비용을 부담하지 않습니다.

```text
이론 상호운용 애플리케이션 계층 (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — JSON-RPC 서버 (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Ring 3)
 ├── congruence_closure.vr — Nieuwenhuis-Oliveras 기저 항 합동 폐포
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, MoritaBridgePair 레지스트리
        │
        ▼
수학적 기초 (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, 상태 전파
 ├── infinity_topos.vr  — ∞-토포스, 하강(descent), 일관성 위반
 ├── kan_extension.vr   — Lan/Ran, 쉼표 범주(comma categories), 장애(obstruction)
 ├── quantum_logic.vr   — 양자 인식 상태, 밀도 행렬
 ├── giry.vr            — Giry 모나드, LlmOracle, sample_above
 ├── cohesive.vr        — 응집 양상(cohesive modalities: Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, 인지 확장
 └── hott.vr            — 입방(cubical) HoTT, 경로 타입, 동치(equivalence)
```

## 이론 상호운용 하위 모듈 선택하기 {#choosing-a-theory-interop-submodule}

| 필요한 기능 | 사용할 항목 | 주요 표면 |
| --- | --- | --- |
| 명제 그래프 로드, 수동 또는 오라클 보조 번역 실행, 하강 일관성 검사 및 순환/매달린 참조 감사 | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| 엄격한 JSON-RPC 2.0 경계 위로 이론 레지스트리, 번역, 감사 및 일관성 검사 노출 | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Ring 3에서 MSFS `(framework, ν, τ)` 좌표 해석, 가산 서수 비교 또는 장애(obstruction) 판정 분류 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| 종료를 보장하며 유한 DAG 위의 기저 항 동등성 결정 | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| 양방향 Morita 브리지 레지스트리(`OC ↔ DC`, `OWL 2 ↔ HTT`) 조회 또는 구성적 게이지 판정 실행 | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| JSON-RPC나 브리지 없이 기반 수학 프리미티브 또는 독립 실행형 커널 증명 방출 사용 | [`core.math`](/ko/docs/stdlib/math), [`core.proof`](/ko/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## 빠른 시작 {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## 핵심 연산 (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### 레지스트리와 이론 로딩 {#registry-and-theory-loading}

`new_registry()`는 빈 `TheoryRegistry`를 반환합니다. `list_theories(&registry)`는 등록된 이름을 로드 순서대로 반환합니다. `find_theory(&registry, &name)`은 `Maybe<&LoadedTheory>`를 반환합니다. `load_theory(&mut registry, theory)`는 비어 있거나 중복된 이름에 대해 핸들을 소비하지 않고 `Maybe.None`을 반환하며, 수락된 각 이론은 `1`부터 시작하는 다음 순차 정수 핸들을 부여받습니다.

`Theory.new(name)`은 비어 있는 명명된 명제 그래프를 생성합니다. `add_claim(claim)`은 비어 있지 않은 각 명제 식별자를 삽입 순서(명제 매핑에 사용되는 정수 인덱스를 정의함)대로 한 번만 수락합니다. `add_dependency(source, target)`는 알려진 명제로부터 선수 조건 간선을 기록하며, 비어 있는 대상과 중복 간선은 거부하지만 감사기(auditor)가 매달린 참조로 보고할 수 있도록 누락된 대상은 유지합니다.

| 타입 / 함수 | 시그니처 | 의미 |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | 로드된 이론과 기록된 번역의 인메모리 레지스트리 |
| `new_registry` | `fn() -> TheoryRegistry` | 빈 레지스트리 생성 (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | 메서드: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | 고유하고 비어 있지 않은 이론 이름 등록 |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | 이름으로 등록된 이론 항목 대여 |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | 수락 순서대로 등록된 이름 반환 |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `(source, target)`에 대한 번역 레코드가 존재할 때만 `true` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | 명제 매핑을 검증하고 기록(또는 원자적으로 교체); 유효하지 않은 매핑은 이전 레코드를 보존 |

### 번역 및 오라클 보조 매핑 {#translation-and-oracle-assisted-mapping}

각 대상 명제는 `TranslationResult`에 하나의 슬롯을 할당받습니다. `optimistic_rank(index)`는 해당 대상에 매핑된 가장 강한 소스 상태 순위를 반환하고, `conservative_rank(index)`는 가장 약한 순위를 반환합니다(매핑되지 않은 대상이나 범위를 벗어난 인덱스에 대해서는 둘 다 `Maybe.None` 반환). `target_count()`는 매핑되지 않은 명제를 포함한 모든 대상 명제의 수를 셉니다.

매핑된 각 대상에 대해 지역 장애(local obstruction)는 `min(|conservative - original| / max(original, 1), 1.0)`입니다. 매핑되지 않은 각 대상은 `1.0`을 기여합니다. `quality()`는 `1.0 - average_obstruction()`과 같으며, 비어 있는 대상 이론의 품질은 `1.0`입니다.

| 타입 / 함수 | 시그니처 | 의미 |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | 두 명명된 이론 간의 저장된 대응 관계 |
| `TranslationResult` | 메서드: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | 대상별 상태 경계 및 집계 장애 통계 |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | `(source_idx, target_idx)` 쌍의 부분 함수 평가; 중복 소스 인덱스나 범위 초과 인덱스에 대해 `Maybe.None` 반환 |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | 명제 ID로부터 파생된 `ContextEmbedding`을 사용해 각 소스 명제에 대해 `sample_above(oracle, &ctx, confidence)`를 질의하고, 일치하는 대상 명제 ID를 해석하며, 어휘 외 또는 저신뢰 항목을 건너뛴 뒤 `translate`에 위임 |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | `verdict_of`를 통해 `result.average_obstruction()` 분류 |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `TranslationVerdict.Untranslatable`을 제외한 모든 판정에 대해 `true` |

### 일관성 검사 {#coherence-checking}

`check_coherence(&registry, &pairs)`는 전달된 순서 있는 이론 이름 쌍에 대해 기록된 번역을 검사합니다. 누락된 레코드는 위반을 생성하며, 합성 가능한 쌍에 대해서는 매핑된 명제가 다음 이론으로 이어지는지 확인하고 직접 번역과 합성된 번역 및 편차를 비교합니다.

`CoherenceResult`는 `Display`와 `Debug`를 구현합니다(`Obstruction`이 `List<CoherenceViolation>`을 가지므로 `Eq`는 의도적으로 생략되어 있습니다).

| 타입 / 함수 | 시그니처 | 의미 |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | 메서드: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | 기록된 번역에 대한 하강 일관성 검사 |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `Coherent`이면 `true`, (`severity == 0.0`이더라도) `Obstruction`이면 `false` |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | `Coherent`일 때 `global_quality`, `Obstruction`일 때 `max(0.0, 1.0 - severity)` 반환 |

### 의존성 감사 (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)`는 명제 그래프 전체에 상태를 전파하고(선수 조건의 상태가 더 약한 명제의 상태를 하향 조정), 그래프를 반복적으로 순회하여 순환과 매달린 참조(dangling reference)를 탐지합니다. 건전성(health)은 `1.0 - min(total_issues / claim_count, 1.0)`로 계산됩니다(`claim_count == 0`일 때는 `1.0`). `audit_meta()`는 내장된 3-명제 메타 이론 `T_meta`를 감사합나다.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

`AuditResult`(필드는 모듈 비공개)의 접근자 메서드: `name(&self) -> Text`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`, `dangling_count(&self) -> Int`, `health(&self) -> Float`.

내부에서 증명된 형식 정리(`@verify(formal)`, `proof by auto`, `core.theory_interop.core`에서 모듈 비공개): `yoneda_fully_faithful`, `translation_quality_bounded`, `coherent_translations_compose`, `meta_audit_succeeds`, `zero_obstruction_exact`.

## JSON-RPC 와이어 프로토콜 (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### 엔벨로프 타입 및 응답 헬퍼 {#envelope-types-and-response-helpers}

| 타입 / 함수 | 시그니처 / 필드 | 의미 |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(비공개 필드)* | 생성자 `JsonRpcRequest.new(id, method, params)`; `id = -1`은 알림(notification) 표시 |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(비공개 필드)* | 접근자 `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; `result`와 `error` 중 정확히 하나만 채워짐 |
| `JsonRpcError` | `{ code: Int, message: Text }` *(비공개 필드)* | `Display`, `Debug`, `PartialEq`, `Eq` 구현 |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | `id = 1`을 할당하는 편의 생성자 |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `resp.result`가 `Maybe.Some(_)`일 때만 `true` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `resp.error`가 `Maybe.Some(_)`일 때만 `true` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | 숫자 오류 코드 반환, 오류가 없으면 `0` |

### 타입 지정 매개변수 레코드 및 파서 {#typed-parameter-records-and-parsers}

매개변수 디코더는 엄격한 JSON 파싱(`core.encoding.json.parse_strict`)을 통해 완전한 JSON 문서 하나를 파싱하며 중복 객체 키, 이론 본문 내부의 알 수 없는 필드, 빈 식별자를 거부합니다. 로드 `body` 또는 쌍 배열(`map` / `pairs`)은 JSON으로 직접 전달하거나 JSON으로 인코딩된 문자열로 중첩하여 전달할 수 있습니다.

| 레코드 | 필드 | 파서 함수 |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(비공개 필드)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — `name` 및 `body` (`claims` 및/또는 `dependencies`) 기대 |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(비공개 필드)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — `source`, `target` 및 선택적 `map` 기대 |
| `AuditParams` | `{ theory_name: Text }` *(비공개 필드)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — `theory` 기대 |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(비공개 필드)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — `pairs` 기대 |

`body.claims`의 각 명제 객체는 정확히 네 개의 필드를 가져야 합니다: `id`, `claim_type`(`ClaimType` 배리언트 이름), `content`, `status`(`EpistemicStatus` 배리언트 이름).

### 서버 및 메서드 카탈로그 {#server-and-method-catalogue}

`new_server()`는 빈 `TheoryInteropServer`를 반환합니다. `handle_request(&mut server, req)`(엄브렐러 루트 `core.theory_interop`에서 재내보내기되는 `serve_request`로 래핑됨)는 하나의 요청을 디스패치하고 그 응답을 반환합니다.

| 메서드 | 매개변수 | 성공 시 JSON 결과 |
| --- | --- | --- |
| `theory/list` | JSON 객체 (`{}`) | 로드 순서대로 등록된 이론 이름 배열 |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, 개수(`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) 및 `health` (소유된 스냅샷을 감사) |
| `claim/translate` | `source`, `target`, 선택적 `map` | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` 또는 `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | JSON 객체 (`{}`) | 내장 `T_meta` 감사 결과 |

**디스패처가 반환하는 오류 코드:**

| 코드 | 의미 |
| --- | --- |
| `-32601` | 알 수 없는 메서드 |
| `-32602` | 유효하지 않거나 잘못된 형식의 매개변수, 중복 이론 이름, 또는 범위를 벗어난 명제 매핑 |
| `1001` | 레지스트리에서 명명된 이론을 찾을 수 없음 |
| `1002` | `theory/coherence` 중 요청된 이론 쌍에 기록된 번역이 없음 |

`theory/load` 매개변수 페이로드 예시:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## 프레임워크 간 브리지 (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges`는 방향성 번역 마커 패키지를 `verum audit --bridge-discharge`로 감사되는 통합 `MoritaBridgePair` 항목으로 등록합니다.

| 항목 | 시그니처 / 값 | 의미 |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | 양방향 브리지 쌍을 위한 메타데이터 레코드 |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `pair.verdict`가 `TranslationVerdict.Morita`일 때만 `true` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | `verdict_admits(pair.verdict)`에 위임 |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `pair.forward_markers == pair.inverse_markers`일 때만 `true` |
| `bridge_round_trip_property` | `@framework(diakrisis, ...)` `axiom` | 균형 잡힌 쌍과 허용 가능한 왕복을 단언하는 제네릭 건전성 명제 |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, `1` / `1` 마커 | 등록된 AC/OC Morita 쌍 |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, `31` / `31` 마커 | DL-결정 가능 단편을 위한 등록된 OWL 2 ↔ HTT Morita 쌍 |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` 반환 |

### `bridges.owl2_to_htt` 및 `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

정방향 브리지(`owl2_to_htt.vr`)는 OWL 2 직접 의미론 연산자(`core.math.frameworks.owl2_fs`)를 Lurie HTT 범주론적 상(프레시프, 단사 사상, 수반 쌍, 극한/여극한, 풍부화된 함자)으로 매핑하고, 역방향 브리지(`htt_to_owl2.vr`)는 DL-결정 가능 단편에 대해 해당 HTT 상을 OWL 2 원상으로 되돌려 매핑합니다. 두 브리지 모두 `MORITA_PAIR_OWL2_HTT`(`forward_markers: 31`, `inverse_markers: 31`)와 일치하는 **31쌍의 공개 번역 공리**를 6개 계층에 걸쳐 선언합니다: 클래스 수준 공리 5개, 객체 프로퍼티 공리 6개, 특성 플래그 공리 8개, 클래스 표현식 공리 7개, 개체 공리 2개, 데이터 프로퍼티 공리 3개(`DataProperty`, `DataSomeValuesFrom`, `DataAllValuesFrom`).

`owl2_to_htt.vr`와 `htt_to_owl2.vr`의 모든 공리는 비공허한(non-vacuous) `Interpretation`-게이트 `ensures` 절을 갖추어 OWL 2 `Interpretation` 프로토콜과 소스 표현식에 대해 증거 매개변수화되어 있습니다.

:::note{title="OWL 2 ↔ HTT 단편 범위"}
이 Morita 동치는 폐쇄 세계 가정(closed-world assumption)을 주입하지 않고 OWL 2 DL 직접 의미론 단편에 대해 충실합니다. DL-결정 가능 단편 바깥의 고차 HTT 대상은 근사적으로만 다뤄집니다.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

`core.action`의 `Articulation` 및 `Enactment`에서 동작합니다:

| 항목 | 종류 / 시그니처 | 의미 |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | 좌수반 함자 `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | 우수반 함자 `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | 현재 단편에서의 항등 정규 대표원 |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | 구성적 동치/분리 증거 |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | 정규화된 articulation을 구성적으로 비교 |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | 조작적 결정 가능성 분류 |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | 현재 모든 쌍에 대해 보수적으로 `GaugeVerdict.SemiDecidable` 반환 |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | 증거 레코드 | Diakrisis 16장 공리(`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`)를 위한 구조화된 증거 |

## MSFS 좌표 및 순서수 대수 (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal`은 사전순으로 정렬된 `{ public omega_coefficient: Int, public finite_offset: Int }`를 사용하여 `ε_0` 미만의 `ω · n + k` 형식의 가산 순서수를 인코딩합니다. 두 성분은 모두 음수가 아니어야 하며, 생성자는 진단을 위해 원시 `Int` 입력을 보존하는 반면 유효하지 않은 음수 쌍에는 순서수 순서나 유효한 레이블이 없습니다.

| 함수 | 시그니처 | 의미 |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | 유한 순서수 `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | 사전순 엄격 순서 (`omega_coefficient` 다음 `finite_offset`); 어느 한 피연산자에 음수 성분이 있으면 `false` |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | 구조적 성분별 동등성 (유효하지 않은 쌍 포함) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | 사전순 최댓값; 한쪽이 유효하지 않으면 유효하지 않은 피연산자를 전파 |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `o`가 유효하고 `o.omega_coefficient == 0`일 때만 `true` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `o`가 유효하고 `o.omega_coefficient > 0`일 때만 `true` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"` 등으로 렌더링, 또는 어느 한 성분이 음수이면 `"invalid"` |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord` 및 `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

좌표 선언은 알 수 없는 프레임워크에 대해 폴백 레이블을 만들어 내는 대신 프레임워크의 `(ν, τ)` 레이블(`tau == true`이면 내포적, `false`이면 외연적)의 출처(provenance)를 구분합니다:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — 유효한 `(ν, τ)` 좌표 레이블.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — 프레임워크 이름과 출처를 쌍으로 묶습니다(`msfs_coord(framework, ordinal, tau)`는 `MsfsCoordOrigin.Supplied` 항목을 생성하고, `coord_of(articulation)`은 내장 카탈로그에서 articulation의 프레임워크를 조회합니다).
- 접근자: `coord_framework(c) -> Text`, `coord_origin(c) -> MsfsCoordOrigin`, `coord_label(c) -> Maybe<MsfsLabel>` (`Unregistered`, `MetaClassifier` 또는 제공된 유효하지 않은 음수 순서수에 대해서는 `Maybe.None` 반환), `coord_as_text(c) -> Text`, `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)`는 동일한 `MsfsCoord`를 보존합니다(`auto_induced_epsilon_coord_preserves(c)`로 검증됨).

| 프레임워크 | 출처 / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (레이블 해당 없음) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | 외연적 (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | 외연적 (`false`) |
| `owl2_fs` | `Catalogue(1)` | 내포적 (`true`) |
| `petz_classification` | `Catalogue(2)` | 외연적 (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | 내포적 (`true`) |
| `lurie_htt` | `Catalogue(ω)` | 내포적 (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | 외연적 (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | 내포적 (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | 내포적 (`true`) |
| 기타 프레임워크 이름 | `Unregistered` (`coord_label`이 `Maybe.None` 반환) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`는 `theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord`를 통해 정리의 다중 프레임워크 의존성을 집계하고 `theorem_coord_as_text(t)`를 통해 렌더링합니다:

- `dependency_coords(t) -> List<MsfsCoord>`는 입력 좌표를 순서대로 반환합니다(중복과 출처 포함).
- `dependency_label(t) -> Maybe<MsfsLabel>`은 `coords`가 비어 있지 않고 모든 의존성이 유효한 `coord_label`을 가질 때 모든 입력에 걸친 순서수 최댓값(`ord_max`)과 `tau` 논리곱을 담은 `Maybe.Some`을 반환하며, 빈 입력이나 레이블이 없거나 유효하지 않은 의존성이 하나라도 있으면 `Maybe.None`을 반환합니다. 이 접기(fold) 연산은 의존성 상한을 계산할 뿐 판정 하한(`minimum_status=unproven`)을 확립하지는 않습니다.

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`, `Untranslatable`; `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`, `Debug` 구현)는 `verdict_of(obstruction: Float)`를 통해 장애 점수를 분류합니다. `verdict_as_text`는 소문자 태그(`"morita"`, `"strong"`, `"moderate"`, `"weak"`, `"untranslatable"`)를 렌더링하며, `verdict_admits`는 `Untranslatable`을 제외한 모든 배리언트에 대해 `true`를 반환합니다.

| 장애(Obstruction) | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## 합동 폐포 (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure`는 `core.collections.union_find.UnionFindInt` 위에서 **Nieuwenhuis–Oliveras** 기저 항 합동 폐포(congruence closure) 절차를 구현합니다. Knuth–Bendix 완비는 발산할 수 있으므로 의도적으로 피했으며, 유한 기저 항 DAG 위의 시그니처 테이블 합동 폐포는 항상 최대 `O(|terms|)` 라운드 내에 종료됩니다(각 라운드는 `O(|terms| · α(|terms|) · arity_avg · log|terms|)`에 비상수 항 시그니처 `"symbol|c0,c1,..."`를 해싱합니다).

### API 레퍼런스 {#api-reference}

| 타입 / 함수 | 시그니처 / 필드 | 의미 |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(비공개 필드)* | 정수 인덱스 기저 항 DAG (`0..n`)의 노드 |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | 항 생성 및 `arity` 캐싱 |
| `term_is_constant` | `fn(t: Term) -> Bool` | `t.arity == 0`일 때만 `true` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | `symbol`, `arity` 및 `args`에 대한 폐포 전 구문적 동등성 |
| `Equation` | `{ lhs: Int, rhs: Int }` *(비공개 필드)* | 항 ID 간의 입력 등식 `lhs ≡ rhs` |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | 등식 생성 |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(비공개 필드)* | 닫을 전체 유한 항 우주와 등식 집합 |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | 등식 집합 생성 |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(비공개 필드)* | 최종 동치류 및 수렴 반복 횟수 |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | `eqs.equations`로 `UnionFindInt`를 초기화하고 고정점에 도달할 때까지 시그니처 테이블 병합을 반복 |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | `t_id`의 동치류에 대한 정규 대표원 ID |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `t1_id`와 `t2_id`가 같은 대표원을 공유할 때만 `true` |

`congruence_closure.vr`의 신뢰 경계 `@framework(diakrisis, ...)` 공리: `congruence_close_terminates`, `congruence_close_sound`, `congruence_close_complete`, `gauge_decidability_via_congruence_closure`.

### 예제: `a ≡ b`로부터 `f(a) ≡ f(b)` 도출하기 {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## 상태 {#status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core)가 `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta` 및 판정 헬퍼를 커버 |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol)가 JSON-RPC 2.0 매개변수 파서, 6개 서버 메서드 전체 및 `-32601`/`-32602`/`1001`/`1002` 오류 경로를 커버 |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure)가 `Term` 생성자, 구문적 동등성, Nieuwenhuis–Oliveras 합동 전파 및 고정점 수렴을 커버 |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) 및 `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal))가 인터프리터에서 통과함; `MsfsCoord` / `MsfsTheoremCoord` 스위트는 별도로 추적됨 |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges)가 `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` 및 `registered_morita_pairs()`를 커버하고, [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge)가 `translate`, `inverse`, `canonicalize` 및 `decide_gauge_on_fragment`를 커버; `htt_to_owl2`는 `owl2_to_htt`와 1대1로 쌍을 이루는 31개의 증거 매개변수화 역방향 마커를 갖추고 DL-결정 가능 단편에서 충실하게 동작함 |

## 함께 보기 {#see-also}

- **[표준 라이브러리 → math](/ko/docs/stdlib/math)** — 기반이 되는 ∞-토포스, Kan 확장, 인식 논리 및 Giry 구성.
- **[표준 라이브러리 → action](/ko/docs/stdlib/action)** — `oc_dc_bridge`와 `coord`가 사용하는 `Articulation` 및 `Enactment` 타입.
- **[표준 라이브러리 → proof](/ko/docs/stdlib/proof)** — 번역된 정리를 위한 증명 인증서.
- **[검증 → proofs](/ko/docs/verification/proofs)** — 번역된 정리가 Verum `theorem` 선언으로 노출되는 방식.
- **[검증 → MSFS coord](/ko/docs/verification/msfs-coord)** — 조작적 좌표 일관성 감사.
- **[검증 → OWL 2](/ko/docs/verification/owl2)** — `owl2_to_htt` 브리지의 OWL 2 측면.
- **[검증 → framework axioms](/ko/docs/verification/framework-axioms)** — `@framework` 및 `@framework_translate` 경계 감사.
- **[검증 → actic-dual](/ko/docs/verification/actic-dual)** — `oc_dc_bridge`로 구현되는 AC/OC 이중성.
- **[쿡북 → OWL 2 reasoning](/ko/docs/cookbook/owl2-reasoning)** — 종단 간 온톨로지 추론 예제.
