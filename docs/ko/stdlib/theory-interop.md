---
sidebar_position: 3
title: "이론 상호운용"
description: "이론 레지스트리, 번역, 일관성 감사, JSON-RPC 교환 프로토콜입니다."
status: partial
locale: "ko"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/ko/docs/stdlib/theory-interop"
---

# `core.theory_interop` — 이론 상호교환 프리미티브 {#core-theoryinterop-theory-interchange-primitives}

**형식적으로 표현된 이론**을 ∞-토포스의 대상으로 구성·번역·감사하는
연구 지향 표준 라이브러리 모듈입니다. 도구 간에 이론을 교환하거나 비교해야
하는 증명 인프라 및 외부 도구(정리 증명기 브리지, IDE 플러그인, LLM 기반
번역기)를 위해 설계되었습니다.

:::note{title="표준 모듈 경로"}
이론 상호운용 API는 `core.theory_interop`(또는 하위 모듈
`core.theory_interop.core`, `protocol`, `coord`,
`congruence_closure`, `bridges`)에서 임포트하십시오.
:::

:::caution{title="대상 독자"}
일반 애플리케이션 코드를 작성하는 경우 이 모듈은 필요하지 않습니다. Verum
위에 정리 증명기를 구축하거나 외부 자동 추론기를 연동하는 경우에 계속
읽으십시오.
:::

## 모듈 구성 {#module-layout}

| 모듈 | 연산 |
|---|---|
| `core` | 이론 로드, 주장(claim) 번역, 일관성 검사 및 의존성 감사 |
| `protocol` | 요청 디스패치 및 JSON 결과 인코딩 |
| `coord` | 공개된 프레임워크를 좌표로 해석 |
| `congruence_closure` | 비해석 함수 기호가 포함된 항 간의 동치 판정 |
| `bridges` | 지원되는 이론 표현 간의 번역 |

## 아키텍처 스택 {#architecture-stack}

`core.theory_interop`은 [`math`](/ko/docs/stdlib/math) 아래에 자리한 훨씬 더
거대한 수학적 스택의 **애플리케이션 계층**입니다. 호출자는 한 줄짜리 API를
사용할 수 있으며, 범주론의 세부 사항은 호출 지점 밖에 머뭅니다.

이러한 분리는 의도적인 설계입니다. `core/math/`는 수학적 프리미티브의
표준 본거지로서 어디서나 재사용 가능하며, 이 모듈은 이론 상호운용을 위한
좁은 사용자 대면 인터페이스 역할을 합니다. `core/math/` 위에 구축된 다른
기능들(검증, 커널 건전성 메타 정리, 분리 논리 등)은 JSON-RPC 서버나
브리지 레지스트리의 임포트 비용을 부담하지 않습니다.

```
이론 상호운용 애플리케이션 계층 (본 모듈)
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — JSON-RPC 서버 (theory/list, claim/translate, …)
        │
        ▼
수학적 기반 (core/math/)
 ├── epistemic.vr       — EpistemicStatus, Theory 및 유한 주장 커버리지
 ├── infinity_topos.vr  — ∞-토포스, 강하(descent), 일관성 위반
 ├── kan_extension.vr   — Lan/Ran, 콤마 범주, 장애물(obstruction)
 ├── quantum_logic.vr   — 양자 인식 상태, 밀도 행렬
 ├── giry.vr            — Giry 모나드, LLM 오라클
 ├── cohesive.vr        — 응집 양상 (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, 인지 확장
 └── hott.vr            — 입방 HoTT, 경로 타입, 동치
```

## 빠른 시작 {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## 핵심 타입 {#core-types}

### 레지스트리 {#registry}

`new_registry()`는 빈 레지스트리를 반환합니다. `list_theories(&registry)`는
로드된 순서대로 이름 목록을 반환합니다. `find_theory(&registry, &name)`은
해당 이름이 존재할 때 빌려온 항목을 반환합니다. `load_theory`는 이름이
비어 있거나 이미 등록되어 있으면 `None`을 반환하며, 다음 성공적인 로드에는
다음 핸들이 부여됩니다.

### `LoadedTheory` {#loadedtheory}

`handle()`은 항목을 식별합니다. `claim_count()`는 진술의 수를 세고
`dependency_count()`는 개별 방향성 간선의 수를 셉니다. `snapshot()`은 상태
전파와 같은 연산을 위해 소유된 그래프를 반환합니다.

### 로딩 {#loading}

`Theory.new(name)`은 비어 있는 이름 있는 주장 그래프를 생성합니다.
`add_claim(claim)`은 비어 있지 않은 각 주장 식별자를 한 번만 허용합니다.
식별자는 삽입 순서를 유지하며, 이 순서가 주장 매핑에서 사용되는 인덱스를
정의합니다. `add_dependency(source, target)`은 알려진 주장으로부터 선행
조건으로 향하는 간선을 기록합니다. 빈 대상과 중복 간선은 거부되며,
누락된 대상은 감사기(auditor)를 위해 유지됩니다.

## 번역 {#translation}

### `TranslationResult` {#translationresult}

각 대상(target)은 결과 내에 자신의 자리를 가집니다.
`optimistic_rank(index)`는 해당 위치로 매핑된 주장들 중 가장 강한 상태를
반환하고, `conservative_rank(index)`는 가장 약한 상태를 반환합니다. 대상에
기여하는 주장이 없거나 인덱스가 범위를 벗어나면 둘 다 `None`을 반환합니다.
`target_count()`에는 매핑되지 않은 대상도 포함됩니다.

매핑된 대상의 장애물(obstruction)은 보수적 상태 순위와 원래 상태 순위
사이의 절대 거리를 `1`과 원래 순위 중 큰 값으로 나눈 뒤 `1`을 상한으로
제한한 값입니다. 매핑되지 않은 대상은 `1`을 기여합니다. `quality()`는 `1`에서
평균 장애물을 뺀 값과 같습니다. 대상이 비어 있으면 품질은 `1`입니다.

### 연산 {#operations}

`translate(&source, &target, &mapping)`은 유효한 부분 함수에 대해
`Some(result)`를 반환합니다. 각 쌍은 원본 인덱스를 대상 인덱스에 연결하며,
여러 원본이 하나의 대상에 매핑될 수 있습니다. 중복된 원본 인덱스나 범위를
벗어난 인덱스가 있으면 `None`을 반환합니다.

`registry.translate_claims(&source_name, &target_name, &mapping)`은
일관성 검사를 위해 해당 대응 관계도 함께 기록합니다. 호출에 성공하면 해당
순서 쌍에 대한 이전 대응 관계가 대체되며, 유효하지 않은 매핑을 전달하면
이전 기록이 그대로 유지됩니다.

## 일관성 {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)`는 판정 결과를 보고합니다.
`coherence_quality(&result)`는 전역 품질을 보고합니다. 장애물이 발생한
결과는 `violation_count()`와 `obstruction_severity()`도 함께 노출합니다.

### 연산 {#operations-1}

`check_coherence(&registry, &pairs)`는 전달된 순서 있는 이론 이름 쌍들에
대해 기록된 번역을 검사합니다. 기록이 누락되어 있으면 위반을 생성합니다.
합성 가능한 쌍에 대해서는 매핑된 주장이 다음 이론으로 이어질 수 있는지
검사합니다. 직접 번역이 존재하는 경우에는 실제 주장 대상과 직접 번역 및
합성 번역 간의 편차를 비교합니다.

## 감사 {#auditing}

`audit_theory(&mut theory)`는 주장 그래프 전반에 걸쳐 상태를 전파합니다.
선행 조건이 더 약한 주장은 등급이 하향 조정될 수 있습니다. 결과는 상태
변경 횟수, 탐지된 의존성 순환(cycle) 및 매달린(dangling) 참조 수와 함께
주장 수 및 간선 수를 보고합니다. RPC 연산은 소유된 스냅샷을 감사하며,
`audit_meta()`는 내장된 3-주장 그래프를 감사합니다.

## JSON-RPC 프로토콜 (`protocol.vr`) {#json-rpc-protocol-protocol-vr}

### 엔벨로프 타입 {#envelope-types}

`JsonRpcRequest.new(id, method, params)`로 요청을 생성합니다. ID는
정수이고 매개변수는 JSON 객체 텍스트입니다. 응답은 이 ID를 보존합니다.
성공한 응답은 `result()`에 JSON 텍스트를 담으며, 실패 시에는
`error_code(&response)`가 숫자 오류 코드를 반환합니다.

### 타입 지정 매개변수 레코드 {#typed-parameter-records}

디코더는 완전한 JSON 문서를 읽으며 디코딩된 객체에 중복 키가 있으면
거부합니다. 로드 본문에는 선택적 `claims` 및 `dependencies` 배열이
포함됩니다. 주장은 `core.math.epistemic`의 배리언트 이름을 사용하여 고유한
`id`, `claim_type`, 텍스트 `content`, `status`를 제공합니다. 각 의존성은
주장 식별자 쌍입니다. 번역 맵은 정수 인덱스 쌍을 포함합니다. 일관성 요청은
이론 이름 쌍을 포함합니다. 본문이나 쌍 배열은 JSON으로 인코딩된 문자열로도
제공할 수 있습니다.

### 서버 {#server}

`new_server()`는 빈 서버를 반환합니다. `handle_request(&mut server,
request)`(우산 모듈 루트에서 `serve_request`로도 재내보내짐)는 요청을
소비하여 응답을 반환합니다. 잘못된 주장, 매핑 또는 의존성은 서버가 새
상태를 게시하기 전에 오류 `-32602`를 발생시킵니다. 이미 존재하는 이름을
로드하는 것도 오류입니다. 알 수 없는 이론은 `1001`을, 기록된 번역이 없는
일관성 요청은 `1002`를, 알 수 없는 메서드는 `-32601`을 생성합니다.

### 메서드 카탈로그 {#method-catalogue}

| 메서드 | 매개변수 | 결과 |
|---|---|---|
| `theory/list` | 객체 | 로드 순서대로 정렬된 등록 이론 이름 목록 |
| `theory/load` | `name`, `body` | 등록된 이름 및 핸들 |
| `theory/audit` | `theory` | 개수, 상태 변경 횟수, 순환 및 매달린 참조 수, 건전성 |
| `claim/translate` | `source`, `target`, 선택적 `map` | 확장 개수, 평균 및 최대 장애물, 품질 |
| `theory/coherence` | `pairs` | 일관성 판정 및 전역 품질 또는 심각도 |
| `meta/audit` | 객체 | 내장 감사 결과 |

## 예제 {#example}

로드 요청은 본문으로 일반 JSON 객체를 전달할 수 있습니다.

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## 프레임워크 간 브리지 (`bridges/`) {#cross-framework-bridges-bridges}

이름이 지정된 외부 프레임워크 간의 구체적인 번역입니다. 각 브리지는
`@framework(...)` 마커로 등록되고 `verum audit --bridge-discharge`로 감사되는
핵심 아티팩트입니다.

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — Morita 쌍 {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

OWL 2 Direct Semantics ↔ Higher Topos Theory **Morita 동치 쌍**입니다.
정방향 브리지(`owl2_to_htt.vr`)는 모든 OWL 2 연산자를 HTT의 범주론적
상(준층 / 단사 사상 / 수반 쌍 / 함자 범주)으로 매핑하며, 역방향 브리지
(`htt_to_owl2.vr`)는 모든 HTT 상을 다시 OWL 2 원상으로 매핑합니다.
**각 방향으로 31개의 마커**가 1대1로 쌍을 이룹니다.

**단일 레지스트리 항목.** 이 쌍은 `bridges/mod.vr`에 `MORITA_PAIR_OWL2_HTT`로
등록되어 있으며, Verum이 제공하는 모든 브리지 쌍을 아우르는 통합
`MoritaBridgePair` 레코드를 사용합니다. 브리지별 `Fidelity` 분류기나
브리지별 왕복(round-trip) 모듈은 따로 존재하지 않으며,
`core.theory_interop.coord`의 표준 `TranslationVerdict` 열거형이 모든 쌍을
균일하게 분류하고 단일 `bridge_round_trip_property` 공리가 등록된 모든 쌍의
건전성 주장을 뒷받침합니다.

**건전성 주장.** W3C OWL 2 Direct Semantics §5.6을 따르는 충실한 번역이며,
닫힌 세계 가정(closed-world assumption)을 암묵적으로 주입하지 않습니다.
Morita 동치는 통합 마커 쌍과 등록된 모든 쌍을 뒷받침하는 단일
`bridge_round_trip_property` 공리를 통해 구조적으로 보장됩니다.

**상호 참조:**

- [검증 → OWL 2 통합](/ko/docs/verification/owl2)
  — 전체 OWL 2 스택.
- [쿡북 → OWL 2 추론](/ko/docs/cookbook/owl2-reasoning)
  — 피자 온톨로지 스타일의 종단간 데모.
- [`owl2_fs` 프레임워크 패키지](/ko/docs/verification/framework-axioms)
  — 프레임워크 공리 목록.

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

이 브리지는 `core.action`의 `Articulation`과 `Enactment` 레코드에 대해
동작합니다. `translate(articulation)`은 전달된 발화(articulation)를 담은
실행(enactment)을 생성합니다. `inverse(enactment)`는 저장된 발화를
반환하며, 프레임워크·인용(citation)·계보(lineage)를 보존합니다.

`canonicalize(articulation)`는 입력값을 그대로 반환합니다.
`decide_gauge_on_fragment`는 정규화된 발화들을 비교하여 구성적
`GaugeDecision`(`Equivalent { canonical_rep }` 또는
`Distinct { left_normal, right_normal }`)을 반환합니다. 게이지 술어
`gauge_verdict_for(&left, &right)`는 두 발화를 받아 모든 쌍에 대해
`GaugeVerdict.SemiDecidable`을 반환합니다. 또한 이 모듈은 이러한 타입들에 대한
Diakrisis 프레임워크 공리와 함께 증거 레코드 `RoundTripCertificate`,
`Sigma1Certificate`, `UndecidabilityReduction`을 정의합니다.
`bridges/mod.vr`은 `registered_morita_pairs()`에 `MORITA_PAIR_OC_DC`와
`MORITA_PAIR_OWL2_HTT`를 모두 등록합니다.

---

## MSFS 좌표 (`coord.vr`) {#msfs-coordinate-coord-vr}

`coord_of(articulation)`은 프레임워크 이름, 서수 ν 및 불리언 τ를 담은
`MsfsCoord`를 반환합니다. τ가 참이면 내포적(intensional)으로, 거짓이면
외연적(extensional)으로 표현됩니다. 좌표는 프레임워크 이름에 의해 결정됩니다.
프레임워크가 같고 인용(citation)만 다른 두 발화는 동일한 좌표를 가집니다.

| 프레임워크 | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | extensional |
| `petz_classification` | 2 | extensional |
| `arnold_catastrophe` | 2 | intensional |
| `owl2_fs` | 1 | intensional |
| `lurie_htt` | ω | intensional |
| `connes_reconstruction` | ω | extensional |
| `baez_dolan` | ω + 1 | intensional |
| `schreiber_dcct` | ω + 2 | intensional |
| 그 외 모든 프레임워크 이름 | 0 | intensional |

`Ordinal`은 ω의 정수 계수와 유한 오프셋을 저장합니다.
`ord_omega_times_plus(n, k)`는 ω·n + k를 생성합니다. `ord_lt`는 계수를 먼저
비교한 뒤 오프셋을 비교합니다. `theorem_coord`는 프레임워크 이름을 입력
순서대로 유지하고 가장 큰 서수를 취합니다. 모든 입력이 내포적일 때 τ는
내포적이 되며, 빈 입력은 서수 0과 내포적 τ를 가집니다.

`verdict_of(obstruction)`은 장애물 점수에 따라 번역을 분류합니다.
`verdict_admits`는 표에서 처음 네 가지 판정을 허용합니다.

| 장애물(Obstruction) | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| 0 초과 ~ 0.05 이하 | `Strong` |
| 0.05 초과 ~ 0.20 이하 | `Moderate` |
| 0.20 초과 ~ 0.50 이하 | `Weak` |
| 0.50 초과 | `Untranslatable` |

---

## 합동 폐포 (`congruence_closure.vr`) {#congruence-closure-congruenceclosure-vr}

임포트된 이론의 등식 단편(equality fragment)을 다루기 위한 유니온-파인드
기반 합동 폐포(congruence-closure) 장치입니다. 신뢰 기반(trusted base)이
외부 증명기의 증명 객체에서 끌어올린 구조적 동치를 인식해야 할 때 SMT
리플레이 경로에서 사용됩니다. 구현은 표준 Nelson-Oppen 스타일의 E-그래프와
몫 대표자(quotient representative)를 따릅니다.

---

## 상태 {#status}

| 파일 | 상태 | 비고 |
|---|---|---|
| `core.vr` | **undocumented** | 전체 load / translate / check_coherence / audit 지원 — `core-tests/`에 적합성 스위트 없음 |
| `protocol.vr` | **undocumented** | 6개 JSON-RPC 메서드(`theory/list`, `theory/load`, `theory/audit`, `claim/translate`, `theory/coherence`, `meta/audit`) — `core-tests/`에 적합성 스위트 없음 |
| `congruence_closure.vr` | **undocumented** | 유니온-파인드 + 합동 규칙 + 포화(saturation) — `core-tests/`에 적합성 스위트 없음 |
| `coord.vr` | **unverified** | 전체 레지스트리 + 서수 좌표 해석기 — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complete** / 혼재 | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges)가 `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` 및 `registered_morita_pairs()`를 포괄함; `htt_to_owl2`는 ∞-군준동(∞-groupoid) 없는 DL-판정 가능 단편을 포괄함 |

## 함께 보기 {#see-also}

- **[math → infinity_topos](/ko/docs/stdlib/math)** — 기반이 되는 ∞-토포스 구성.
- **[math → kan_extension](/ko/docs/stdlib/math)** — 정리를 보존하는 함자적 번역.
- **[proof](/ko/docs/stdlib/proof)** — 번역된 정리를 위한 증명 인증서.
- **[검증 → 증명](/ko/docs/verification/proofs)** — 상호운용으로 번역된 정리가 Verum `theorem` 선언이 되는 방식.
- **[검증 → MSFS 좌표](/ko/docs/verification/msfs-coord)** — 운영 수준의 좌표 일관성 장치.
- **[검증 → OWL 2](/ko/docs/verification/owl2)** — `owl2_to_htt` 브리지의 OWL 2 측 구성.
- **[검증 → actic-dual](/ko/docs/verification/actic-dual)** — `oc_dc_bridge`가 실현하는 AC/OC 쌍대성.
