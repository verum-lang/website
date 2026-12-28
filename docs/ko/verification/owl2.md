---
sidebar_position: 21
title: OWL 2 통합
description: "Verum 문서: OWL 2 통합."
locale: "ko"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/ko/docs/verification/owl2"
---

# OWL 2 — 직접 의미론 + 함수형 스타일 구문 {#owl-2-direct-semantics-functional-style-syntax}

> Verum은 OWL 2 직접 의미론(Direct Semantics)을 일급 프레임워크 공리 패키지로 제공합니다.
> Protégé / HermiT / Pellet / FaCT++ / ELK / Konclude가 노출하는 OWL 2 DL 표면은 Verum 표준 라이브러리의 정식 구성원입니다.
> W3C OWL 2 함수형 스타일(Functional Style) 권고안의 모든 연산자는 명명된
> `@framework(owl2_fs, "Shkotin 2019. ...")` 공리로 존재하며,
> `verum audit --framework-axioms`가 `owl2_fs` 프레임워크 그룹 아래에
> 열거합니다.

이 문서는 OWL 2 스택의 전체 표면을 다룹니다.
이는 신뢰 경계 규율을 제공하는 [프레임워크 공리 시스템](framework-axioms.md)과
Diakrisis 격자에서 OWL 2를 `ν=1, τ=intensional` 위치에 배치하는 [MSFS 좌표 투영](msfs-coord.md)을
함께 결합합니다.

---

## 빠른 시작 {#quick-start}

명시적인 TBox 포섭(subsumption) 공리 목록을 모델링하고 실행 가능한 Verum 코드에서 직접 클래스 계층 소속 여부를 확인해 보십시오:

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. 왜 Verum에서 OWL 2인가? {#1-why-owl-2-in-verum}

OWL 2는 온톨로지 공학을 위한 W3C 표준으로, SNOMED-CT(의학), Gene Ontology(생물학),
DBpedia(백과사전 지식), SUMO / Cyc(범용 상식 추론), DOLCE / BFO(존재론 철학),
FIBO(금융 규제)의 형식적 기반을 이룹니다. 주류 지식 그래프는 모두
OWL 2를 기본으로 지원하거나 OWL 2 내보내기를 제공합니다.

Verum 없이 OWL 2 코퍼스를 타입이 지정된 검증기로 가져오려면 *수작업 변환*(손실 발생)과
*타입이 지정된 코어와 형식적 연결이 없는 블랙박스 DL 추론기*(검증 불가) 중
하나를 선택해야 합니다. Verum의 스택은 이 두 가지 간극을 모두 메웁니다:

- **충실한 변환(Faithful translation)** — [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol)
  표 1–10의 줄 단위 직접 인코딩을 통해 모든 W3C OWL 2 DS 도출이
  Verum 도출이 됩니다.
- **신뢰 경계(Trusted boundary)** — 다른 모든 Verum 프레임워크와 마찬가지로,
  임의의 코퍼스가 갖는 OWL 2 의존성 범위는
  `verum audit --framework-axioms`에 의해 `owl2_fs` 아래에 열거됩니다.
- **MSFS 좌표(MSFS coordinate)** — OWL 2 정리는 Diakrisis 격자의
  `(owl2_fs, ν=1, τ=intensional)`에 위치합니다.
  교차 프레임워크 합성(예: Lurie HTT ∞-범주론 인프라를 호출하는 의학 SNOMED-CT
  포섭 증명)은 단 한 번의 `core.theory_interop.translate` 호출로 가능합니다.

두 가지 상호 보완적인 대응 주장이 동시에 성립합니다:

| 주장 | 방향 | 확립 방법 |
|---|---|---|
| **충실한 변환** | 모든 OWL 2 DS 도출 ⇒ Verum 도출 | Shkotin 축자(literal) 인코딩(`core/theory_interop/bridges/mod.vr`의 `bridge_round_trip_property`는 증명된 정리가 아니라 가정된 `public axiom`임에 유의) |
| **모리타 동치(Morita-equivalence)** | OWL 2 DS ↔ Verum으로 인코딩된 OWL 2 *양방향* | 통합 모리타 브리지 쌍 `(owl2_to_htt, htt_to_owl2)` |

대부분의 사용자에게 필요한 것은 충실한 변환입니다 — Verum에서 증명된 모든 OWL 2
사실은 OWL 2에서도 사실입니다. 모리타 동치는 `core.theory_interop.bridges`의 통합
모리타 쌍 인프라를 통해 이 주장을 *"Verum의 OWL 2는 범주적 동치까지 포함하여 OWL 2 **그 자체**이다"*로
격상시킵니다. 정방향 브리지(`owl2_to_htt.vr`)는 역방향 브리지(`htt_to_owl2.vr`)와
쌍을 이루며(각 방향 31개 마커), `MORITA_PAIR_OWL2_HTT`로 등록되어
모든 모리타 쌍이 공유하는 단일 범용 `bridge_round_trip_property` 공리를 통해 감사됩니다.

---

## 2. 범위 — RDF 기반 의미론이 아닌 직접 의미론 {#2-scope-direct-semantics-not-rdf-based-semantics}

W3C는 두 가지 OWL 2 의미론을 제공합니다:

- **OWL 2 직접 의미론(Direct Semantics, DS)** — 모든 주류 추론기(HermiT, Pellet,
  FaCT++, ELK, Konclude)가 사용하는 모델 이론적 의미론입니다. DS는 W3C 프로파일별로
  알려진 복잡도 프로파일을 가진 SROIQ 기술 논리(description logic)의 결정 가능한 단편입니다
  (EL: P, QL: NL, RL: P, 전체 DL: 2NEXPTIME).
- **OWL 2 RDF 기반 의미론(RDF-Based Semantics, RBS)** — RDF 트리플에 대한
  그래프 기반 의미론입니다. 결정 불가능(undecidable)하며 주로 SPARQL 상호 운용에 사용됩니다.

Verum은 **DS만**을 대상으로 합니다. 세 가지 이유가 있습니다:

- DS는 결정 가능성을 제공하므로 전략별로 예측 가능한 복잡도를 기대하는
  Verum의 검증 사다리(verification ladder)와 일치합니다.
- RBS 트리플은 `core.collections.Map<Text, Set<Text>>`를 중복 구현하는
  그래프 모델링 계층 없이는 Verum의 타입이 지정된 정제 구조에 깔끔하게 매핑되지 않습니다.
- Verum이 가져오는 형식 브리지인 Shkotin 2019는 DS만 형식화합니다.
  RBS에는 이에 상응하는 커널 내 형식화가 존재하지 않습니다.

RBS가 필요한 사용자(예: SPARQL 상호 운용)는 DS 위에 별도의
`core.math.frameworks.owl2_rbs` 패키지를 계층화할 수 있습니다.
여기의 인코딩은 그러한 확장을 배제하지 않으며, 단지 두 의미론을
서로 다른 모듈 진입점 뒤에 분리해 둘 뿐입니다.

---

## 3. 3계층 아키텍처 {#3-three-layer-architecture}

OWL 2 통합은 각각 기존 Verum 아키텍처 슬롯에 매핑되는 세 개의 깔끔한 계층으로
분해됩니다. OWL 2는 새로운 인프라를 도입하는 대신 **기존 표면으로 끌어올려(lift) 통합**됩니다.

| 계층 | 모듈 | 역할 |
|---|---|---|
| **L1 — 의미 프레임워크** | `core.math.frameworks.owl2_fs` | 65개의 신뢰할 수 있는 `@framework(owl2_fs, ...)` 공리(Shkotin 표 1–10을 포괄하는 64개의 W3C OWL 2 FS 연산자 + `count_o_spec`)와 `count_o` 수량 한정사 프리미티브 |
| **L2 — 어휘 어트리뷰트** | 7개의 타입 지정 `Owl2*Attr` 어트리뷰트 | 외부 추론기와의 바이트 단위 동일 왕복 변환을 위해 소스에서 OWL 2 어휘 보존 |
| **L3 — 검증 의무** | `theorem` 선언 + `@verify(...)` 사다리 | 정규 라우팅 테이블에 따라 포섭, 분류, 일관성 디스패치 |

### 3.1 계층 1 — 의미 프레임워크 패키지 {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs`는 W3C OWL 2 FS 권고안의 모든 연산자를
명명된 공리로 제공합니다:

| 하위 모듈 | Shkotin §X.Y / 표 | 연산자 |
|---|---|---|
| `types` | §Notation | Individual(종류 `o`), Literal(종류 `d`), `count_o_spec` 공리 (1) |
| `count` | §21.5 | `count_o` 함수 + `E_OWL2_UNBOUNDED_COUNT` 진단 |
| `object_property` | §2.2.1 표 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 표 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 표 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf`; 8개의 객체 프로퍼티 제약; 9개의 데이터 프로퍼티 제약; 4개의 부정 범위 제약 (25) |
| `class_axiom` | §2.3.1 표 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 표 6 | 계층 + 연쇄(3) + 동치/서로소(2) + 도메인/치역(2) + 7개 특성 플래그 = 14 |
| `data_property_axiom` | §2.3.3 표 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 표 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 표 9 | NAMED 제약을 포함한 `HasKey` (1) |
| `assertion` | §2.3.6 표 10 | Same / Different + 4개 ABox + 2개 부정 ABox (7) |

각 공리는 **신뢰 경계 마커**입니다:

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

공리 본문은 인용 규율입니다. `verum audit --framework-axioms`는
임의의 코퍼스가 가진 `owl2_fs` 의존 범위를 각 공리의 Shkotin 표 인용과 함께
열거합니다(`--format json`을 사용하면 프레임워크 이름으로 필터링할 수 있는
구조화된 JSON 보고서를 출력합니다). 감사 연대기(audit chronicle)는 코퍼스가
정확히 어떤 OWL 2 연산자에 의존하는지 기록하므로 숨겨진 의존성이 존재하지 않습니다.

### 3.2 계층 2 — 타입 지정 어트리뷰트 패밀리(`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

7개의 타입 지정 어트리뷰트는 `verum export --to owl2-fs`가 Protégé / HermiT / Pellet으로
깔끔하게 왕복 변환할 수 있도록 소스 수준에서 OWL 2 어휘를 보존합니다:

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| 어트리뷰트 | 목적 | 거부 조건 |
|---|---|---|
| `@owl2_class` | 타입을 OWL 2 Class로 표시(W3C §5.6에 따른 OWA — semantics 인자는 허용되지 않음) | 어떠한 인자도 거부됨 |
| `@owl2_subclass_of(C)` | 서브클래스 관계 | 인자 개수 오류 |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | 서로소(Disjointness) 관계 | 빈 목록 |
| `@owl2_characteristic(F)` | 7가지 플래그 중 하나 | 알 수 없는 플래그(예: `Idempotent`) |
| `@owl2_property(domain, range, …)` | 객체/데이터 프로퍼티 | domain 또는 range 누락; 알 수 없는 명명 인자 키 |
| `@owl2_equivalent_class(C)` | 동치(Equivalence) 관계 | 인자 개수 오류 |
| `@owl2_has_key(p, …)` | 키 제약 조건(NAMED) | 빈 목록 |

모든 어트리뷰트 파서는 오타를 조용히 무시하지 않고 **거부**합니다.
`@owl2_property(domian = Person, ...)`(`domain`의 오타)은 어트리뷰트 파서에서
`Maybe.None`을 반환합니다. 정교화(elaboration) 패스는 이 `None`을 파싱 시점 진단으로
표면화합니다. 이는 협상의 여지가 없는 원칙입니다. 오타를 조용히 허용하면 잘못된 온톨로지가
컴파일될 수 있기 때문입니다.

### 3.3 계층 3 — 검증 의무 {#3-3-layer-3-verification-obligations}

`@verify` 사다리는 OWL 2 추론 작업을 적절한 전략에 매핑합니다:

| OWL 2 작업 | 전략 | ν-서수 | 근거 |
|---|---|---|---|
| 온톨로지의 일관성(Consistency) | `@verify(formal)` | ω | 결합 정제에 대한 SMT 충족 가능성 |
| 분류(EL/QL/RL) | `@verify(fast)` | 2 | 다항 시간 프로파일; 유한 SMT 타임아웃 |
| 분류(전체 DL) | `@verify(thorough)` | ω·2 | 2NEXPTIME; 포트폴리오 디스패치 |
| 포섭(Subsumption) `C ⊑ D` | `@verify(formal)` | ω | 닫힌 목표 SMT 의무 |
| 인스턴스 검사 `a : C` | `@verify(fast)` 런타임 / `@verify(formal)` 컴파일 | 가변 | 일반 정제 검사 |
| NAMED 제약을 포함한 HasKey | `@verify(proof)` | ω + 1 | Shkotin §2.3.5에 따른 DL 추론기 사례 |
| 온톨로지 정렬(Alignment) | `@verify(reliable)` | ω·2 + 1 | 다중 백엔드 합의 필요 |
| 연합 일관성(Federation coherence, Noesis) | `@verify(certified)` | ω·2 + 2 | 인증서 구체화 + 내보내기 |

이는 사용자 코드가 고정된 대상을 갖도록 디스패치 의미론을 확정합니다.

---

## 4. 열린 세계 가정 — 유일한 의미론 {#4-open-world-assumption-the-only-semantics}

OWL 2 직접 의미론은 정의상 **열린 세계(open-world)**입니다(W3C OWL 2 Direct Semantics §5.6):
해석 `I`가 명시된 모든 공리를 만족하면 그 해석은 모델이며, 명시되지 않은 사실에 대해
완전성을 강제할 필요는 *없습니다*.

`owl2_fs` 프레임워크는 **OWA 전용**입니다:

- `@owl2_class`는 `semantics` 인자를 **전혀** 허용하지 않습니다.
  이 어트리뷰트는 마커 역할만 수행하며, 어떠한 `semantics = ...` 인자도 파싱 오류입니다.
- `@owl2_property` 역시 어떠한 semantics 플래그도 받지 않습니다.
- 감사 JSON(`verum audit --owl2-classify --format json`)은 클래스별 `"semantics"` 필드를
  **내보내지 않습니다**.

### 4.1 닫힌 세계 추론이 위치하는 곳 {#4-1-where-closed-world-reasoning-lives-instead}

유한하고 명명된 도메인에 대한 닫힌 세계 추론(closed-world reasoning)은 일반적인 Verum 기능이지만,
OWL 2 어트리뷰트 계층이 아니라 **정제 타입 / 값** 계층에 위치합니다:

- **유한 증인을 가진 정제 타입.** 사용자는
  `type FinitePerson is List<Person> { is_canonical_universe(self) }`를 선언하고
  OWA 질의를 해당 타입의 정제를 통해 라우팅할 수 있습니다.
  폐쇄(closure)는 명시적이고 증인(witness)을 갖추며 감사로 검사할 수 있습니다.
- **`count_o` + `assert_finite_domain`.**
  `core.math.frameworks.owl2_fs.count` 모듈은 각 기수(cardinality) 질의에 대해
  명시적인 유한 도메인 증인(`List<Individual>`)을 전달합니다.
  HOL 내포 `|{y : I | P(y)}|`는 증인이 제공될 때만 잘 정의되며(well-defined),
  증인이 없으면 세계를 암묵적으로 닫는 대신 `E_OWL2_UNBOUNDED_COUNT`를 발생시킵니다.

두 표면 모두 사용자가 유한 전체집합을 명시적으로 주장하는 곳에서는 닫힌 도메인 추론을
허용하면서도, 어트리뷰트 계층에서는 OWL 2 OWA 입장을 유지합니다.

### 4.2 이 입장이 핵심적인 이유 {#4-2-why-this-stance-is-load-bearing}

세 가지 독립적인 이유가 함께 OWA 전용 입장을 고정합니다:

1. **명세 준수.** `@verify(certified)` 주장은 정리의 해석이 인용된 의미 프레임과
   일치할 것을 요구합니다. 어떠한 CWA 기본값도 이를 깨뜨립니다. CWA 하에서 허용된
   `subClassOf(C, D)`의 Verum 측 증명은 Pellet/HermiT 판정으로 전이되지 않는데,
   Pellet/HermiT는 OWA를 실행하기 때문입니다. 왕복 동일성이 실패합니다.
2. **건전성 연대기(Soundness chronicle).** `verum audit --owl2-classify`는
   추론 결과를 보고합니다. CWA 기본값 렌더링은 외부 OWL 2 추론기로 전이할 수 없는
   추론을 올바른 것으로 표시하게 되며, 이는 감사 연대기를 통해 드러나는 기계적 거짓이 됩니다.
3. **아키텍처 분리.** 어트리뷰트별 semantics 플래그는 동일한 닫힌 도메인 추론을 두고
   Verum의 기존 정제 타입 장치와 경쟁하게 됩니다. 이들을 분리하면 해당 계층이
   충실한 OWL 2 DS 프론트엔드라는 단일 역할에 부합하게 됩니다.

---

## 5. 수량 한정사 `count_o` {#5-the-counto-quantifier-of-quantity}

Shkotin 2019는 수량 한정사 `#y:o P(y)` — 즉 P를 만족하는 OWL 2 Individual의 개수 — 를
도입합니다. Verum은 이를 `core.math.frameworks.owl2_fs.count`에서 제공합니다:

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

이 프레임워크는 블랙박스 결정 가능성보다 구성적 정확성(사용자가 닫힌 도메인을 제공함)을
선택합니다:

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count는 전함수로 계산됩니다 — 도메인이 구성상 유한하기 때문입니다.
```

비유계 질의(명시적 도메인 증인이 없는 경우)를 위해 짝이 되는 `count_o_unbounded`는
`Maybe<Int>`를 반환합니다:

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

`Maybe.None` 분기는 자동으로 승격될 수 있습니다. `count_o_unbounded` 호출이
명시적 기수 상계를 포함하는 정제 타입 내부에 나타나면, 검증기는 `Maybe.None`을
반환하는 대신 유한 모델 탐색(Finite Model Finding)으로 디스패치합니다.

### 5.1 유한 모델 탐색 디스패치 — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

*명시적 기수 상계를 포함하는 정제 타입 내부*에서 `count_o_unbounded`가 `Maybe.None`과 함께
호출될 때 — 정규 형태는 `{ x : Int | x ≤ K ∧ x = count_o(_, P) }`입니다 —
검증기는 SMT 계층의 전담 디스패처를 통해 유한 모델 탐색으로 디스패치합니다.

디스패처는 다음을 포함하는 `CountOQuery`를 구성합니다:

| 필드 | 의미 |
|---|---|
| `individual_sort` | 비해석 종류(uninterpreted-sort) 이름(일반적으로 `Individual`) |
| `predicate_body` | 술어 `pred(y)`의 SMT-LIB 본문 |
| `predicate_var` | 매개변수 변수 이름(일반적으로 `y`) |
| `bound` | 기수 상계 — `LessEq` / `Equal` / `GreaterEq` / `Range` 중 하나 |
| `timeout_ms` | 솔버 타임아웃 |

이는 질의를 기수 ≤ K인 비해석 `Individual` 종류에 대한 유한 모델 탐색 질의로 변환합니다:

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

SMT 백엔드는 만족하는 해석을 열거하며, 디스패처는 모델의 `pred_o` 정의에서
개수를 추출합니다(`(= y @Individual_<n>)` 선언지(disjunct)를 세고, `true` / `false`
단축 표기를 처리하며, 발견된 도메인 크기에서 클램핑합니다).

결과는 네 가지 직교하는 결과로 분류됩니다:

| 결과 | 의미 |
|---------|---------|
| `Decided { count, model_smtlib, elapsed_ms }` | 유한 해석을 찾았으며 `count`가 결정적 근거로 사용됩니다. |
| `BoundExceeded { bound, elapsed_ms }` | 기수 상계를 만족하는 모델이 없습니다 — 정제 타입의 주장이 구조적으로 거짓이며, 하드 오류로 승격됩니다. |
| `Unsupported { reason }` | FMF 백엔드를 사용할 수 없거나 술어가 FMF 인코딩 범위를 벗어납니다. 호출자는 `Maybe.None` 의미론으로 폴백합니다. |
| `Timeout { elapsed_ms }` | FMF 호출이 시간 예산을 소진했습니다. |

기능 라우터 통합: 목표의 특성에 설정된 플래그가 "유한 모델 탐색 필요"를 알리면,
기능 프로파일이 FMF를 지원하는 백엔드로 질의를 라우팅합니다. 디스패처는 기존 SMT 인프라의
모든 부분을 재사용합니다 — 실제 솔버 호출을 위한 FMF 질의 타입 및 `find_finite_model`,
스텁 모드 폴백을 위한 표준 "백엔드가 연결되지 않음" 오류, 그리고 라우팅을 위한 기존 기능 라우터가 모두 재사용됩니다.

### 5.2 인식기 + 검증기 사전 패스 {#5-2-recognizer-verifier-pre-pass}

디스패처는 순수 AST 순회 인식기를 통해 정제 타입 검증기에 연결됩니다.
검증기를 통과하는 모든 정제 술어는 먼저 정규 연언 형태(정제 변수에 대한 기수 비교 +
`count_o_unbounded(_, |y| pred(y))` 호출)인지 검사됩니다.
일치하면 인식기는 기존 식-대-SMT-LIB 변환기를 통해 클로저 본문을 변환하고
`CountOQuery`를 구성합니다. 디스패처의 판정은 검증 결과에 다음과 같이 매핑됩니다:

| 인식기 / 디스패처 결과 | `verify_refinement` 동작 |
|---|---|
| 패턴 일치 → `Decided { count, … }` | `count_o_fmf: count=N` 증명 주석과 함께 `Ok(ProofResult)`를 반환합니다. |
| 패턴 일치 → `BoundExceeded` | `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`를 반환합니다. |
| 패턴 일치 → `Unsupported` / `Timeout` | 표준 SMT 경로로 폴스루(fall through)합니다(순수 가산적 — 기존 흐름을 절대 차단하지 않음). |
| 패턴 불일치 | 표준 SMT 경로로 폴스루합니다. |

`@verify(runtime)`은 사전 패스를 완전히 건너뜁니다("SMT 없음, 런타임 검사만 수행" 의미론 유지).

인식기의 패턴 행렬은 다음을 지원합니다:

- `it ≤ K`, `it < K`, `it ≥ K`, `it > K`, `it = K` 비교 형태 중 하나로 된
  정제 변수에 대한 상계 절. `Lt` / `Gt` 상계는 `LessEq(K-1)` / `GreaterEq(K+1)`로 정규화됩니다.
- 양방향 인자 순서: `it ≤ K`와 `K ≥ it` 모두 인식됩니다.
- 비수식 호출 경로(`mount core.math.frameworks.owl2_fs.count` 이후의
  `count_o_unbounded(...)`)와 완전 수식 호출 경로
  (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`) 모두 지원.
- 중첩 연언 — `(it ≤ K ∧ B) ∧ count_call`.

거부 사례는 원격 측정을 위해 분류됩니다: `NotCountOPredicate`(`count_o_unbounded` 호출 없음),
`NoBoundClause`(정제 변수를 바인딩하는 비교 없음), `UnsupportedClosure`(두 번째 인자가
단일 식별자 클로저가 아님), 또는 `UnsupportedPredicateBody`(본문을 SMT-LIB으로 변환할 수 없음).

기수 상계는 Verum 정제 타입 수준의 주장이며, 어떠한 OWL 수준의 CWA 플래그와도 구별됩니다
(프레임워크는 [§4](#4-open-world-assumption-the-only-semantics)에 따라 이를 허용하지 않음).
OWL 2 직접 의미론은 여전히 열린 세계로 유지됩니다.

---

## 6. 실전 예제 — 소규모 온톨로지 {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// 클래스 계층: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// 서로소 관계: Salad는 Pizza도 아니고 IceCream도 아닙니다.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// 대칭적 + 추이적 객체 프로퍼티.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// 함수적 데이터 프로퍼티.
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: Citizen은 (ssn, birth_date)로 식별됩니다.
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// 동치 관계.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// 포섭 검사.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

컴파일러는 다음을 수행합니다:

1. 타입 지정 어트리뷰트에서 참조된 각 `@framework(owl2_fs, ...)` 공리를 설치합니다.
2. 검증 사다리에 따라 포섭 / 서로소 / 특성 플래그 의무를 방출합니다.
3. 각 의무를 적절한 SMT 백엔드로 라우팅합니다.
4. `verum audit --framework-axioms` 및 `verum audit --coord`를 위해 빌드 영수증에
   프레임워크 공리 집합을 기록합니다.

---

## 7. 그래프 감사 의미론 — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify`는 단순한 평면적 마커 열거가 아니라 **그래프 인식(graph-aware)**
감사입니다. 프로젝트의 모든 `Owl2*Attr`을 순회하여 정규 OWL 2 분류 그래프를 구성하고,
그 위에서 네 가지 그래프 이론 알고리즘을 실행하며, DL 불만족성(unsatisfiability) 조건이
발견되면 0이 아닌 종료 상태로 종료합니다.

이 그래프 타입은 정규 `Owl2Graph`로, OWL 2 함수형 구문 내보내기 도구
([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs))와 공유되는 단일 진실 공급원입니다.
두 소비자 모두 프로젝트를 한 번만 파싱하고 동일한 정규 그래프를 읽습니다.

### 7.1 그래프 구성 {#7-1-graph-construction}

`Owl2Graph`는 네 가지 구성 요소를 가진 평면 레코드입니다:

| 필드 | 저장 내용 |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — 선언된 모든 클래스 / 프로퍼티 |
| `subclass_edges` | `Set<(Text, Text)>` — 직접 서브클래스 관계 |
| `equivalence_pairs` | `Set<(Text, Text)>` — 대칭화된 동치 쌍 |
| `disjoint_pairs` | `Set<(Text, Text)>` — 대칭화된 서로소 쌍 |

동치 쌍과 서로소 쌍은 **대칭화(symmetrised)**되어 저장됩니다. 사용자가 `Salad`에
`@owl2_disjoint_with([Pizza, IceCream])`를 작성하면 그래프는 `(Salad, Pizza)`와
`(Pizza, Salad)`를 모두 저장합니다. 이를 통해 폐포 순회기가 방향에 무관하게 동작합니다.

각 엔티티는 Class 또는 Property입니다. 다중 어트리뷰트 병합이 기본으로 내장되어 있어,
하나의 선언이 `@owl2_class`, `@owl2_subclass_of`, `@owl2_disjoint_with`, `@owl2_has_key`를
모두 지니고 있어도 이전 메타데이터를 덮어쓰지 않고 네 가지 모두 동일한 `Owl2Entity` 레코드로
병합됩니다. 프로퍼티 어트리뷰트 역시 마찬가지로, 플래그만 있는 `@owl2_characteristic` 블록의
특성 플래그를 동일한 `fn`의 더 풍부한 `@owl2_property` 블록으로 병합합니다.

### 7.2 서브클래스 폐포 {#7-2-subclass-closure}

`subclass_closure()`는 반복적 고정점(iterative fixed-point) 연산을 통해 모든 클래스의
**반사적-추이적(reflexive-transitive)** 조상 집합을 계산합니다. 가능한 조상 집합의 격자는
유한하므로(상한이 엔티티 수의 제곱) 종료가 보장됩니다.

각 패스는 한 수준 더 깊이 전파하며, 최대 `depth(graph)`회 반복 후 고정점에 도달합니다.
정규 Pizza 온톨로지(약 200개 클래스, 깊이 약 5)의 경우 폐포는 마이크로초 단위로 수렴합니다.

### 7.3 순환 탐지 {#7-3-cycle-detection}

추이적으로 `C ⊑* C`를 만족하는 모든 클래스 C는 DL에서 불만족(unsatisfiable)입니다.
`detect_cycles`는 서브클래스 간선을 순회하며 모든 순환의 양쪽 절반을 모두 표시합니다:

- 직접 자기 루프(`@owl2_subclass_of(self)`)는 간선 끝점의 단순 동등성 비교로 탐지됩니다.
- 추이적 순환은 폐포를 통해 탐지됩니다: `parent`가 `child`의 조상 폐포에 있고
  `child`가 `parent`의 조상 폐포에 있으면 둘 다 순환 집합에 추가됩니다.

추이적 순환이 탐지되면 `child`와 `parent`가 모두 추가되므로, 사용자는 간선 하나만이 아니라
전체 고리(ring)를 확인할 수 있습니다. 고리 길이는 폐포에 암묵적으로 반영됩니다 — 순환의
모든 구성원은 동일한 폐포 집합을 얻습니다.

### 7.4 동치 분할 {#7-4-equivalence-partition}

OWL 2 동치 관계는 쌍 단위(pairwise)이며, 이에 대응하는 정규 수학적 객체는
*동치류 분할(equivalence-class partition)*입니다.
`equivalence_partition`은 유니온-파인드(union-find)를 통해 이를 계산합니다:

1. 동치 쌍에 언급된 모든 클래스에 대해 `parent[c] = c`로 초기화합니다.
2. `equivalence_pairs`의 각 `(a, b)`에 대해 두 루트를 합칩니다(union).
3. 최종 루트별로 그룹화하고, 크기가 2 이상인 그룹을 내보냅니다.

출력은 `List<Set<Text>>`이며, 각 집합이 하나의 동치류입니다.
하위 단계의 OWL 2 FS 내보내기 도구는 이 투영을 사용하여 선언마다 중복된 쌍 단위 간선을
내보내는 대신 분할당 정확히 하나의 `EquivalentClasses(...)` 공리를 내보냅니다.

### 7.5 서로소/서브클래스 충돌 탐지 {#7-5-disjoint-subclass-conflict-detection}

정규 DL 비일관성: 클래스 C가 D와 *서로소*로 선언되었으면서 동시에 C가 D의
*서브클래스*(직접 또는 추이적)인 경우입니다. 이러한 온톨로지에는 모델이 존재하지 않습니다.

`detect_disjoint_violations`는 위반하는 모든 쌍을 반환합니다 — 자기 자신과의 서로소 형태와
서브클래스 충돌 형태가 모두 표면화됩니다. 양방향이 모두 검사되며(서로소는 대칭임),
각 위반은 정확히 한 번씩만 보고됩니다.

### 7.6 비일관성 정책 {#7-6-inconsistency-policy}

`audit --owl2-classify`는 순환과 서로소 위반을 **0이 아닌 종료 코드**로 전파합니다.
CLI는 엄격하여 어떠한 비일관성이든 빌드를 실패시킵니다. JSON 출력을 소비하는 CI 대시보드는
동일한 `cycles[]` 및 `disjoint_violations[]` 배열을 확인하므로, 감사를 다시 실행하지 않고도
온톨로지 결함을 유발하는 PR을 실패 처리할 수 있습니다.

---

## 8. OWL 2 함수형 구문 내보내기 — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs`는 감사([§7](#7-graph-audit-semantics-verum-audit-owl2-classify))와
공유하는 동일한 `Owl2Graph`를 순회하고, W3C OWL 2 함수형 스타일 구문 권고안
(제2판, 2012년 12월 11일)에 따라 Pellet / HermiT / Protégé / FaCT++ / ELK / Konclude와
호환되는 `.ofn` 파일을 내보냅니다.

### 8.1 출력 구조 {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

기본 IRI는 `Verum.toml`의 `name = "..."` 필드(일반적으로 `[cog]` 아래에 있으며,
폴백 값은 `"verum-export"`)에서 파생된
`http://verum-lang.org/ontology/<cog-name>`입니다. `:` 접두사 선언은
로컬 네임스페이스를 해당 IRI 기본 주소에 매핑하므로, 본문의 모든 로컬 이름 참조
(`:Animal`, `:knows`)는 공리마다 IRI를 반복하지 않고도 올바르게 해석됩니다.

### 8.2 바이트 결정성 {#8-2-byte-determinism}

본문에 기여하는 모든 컬렉션은 알파벳순으로 정렬됩니다. 동일한 프로젝트는 실행 환경,
파일 시스템, 플랫폼에 관계없이 동일한 바이트를 생성하므로 내보내기 결과를 CI 친화적인
아티팩트로 활용할 수 있습니다. 기본적으로 `verum export --to owl2-fs`는
`certificates/owl2-fs/export.ofn`에 기록하며, 명시적인 파일 경로를 지정하려면
`-o <PATH>`를 전달하십시오:

```bash
verum export --to owl2-fs -o old.ofn
# ... 온톨로지 선언 편집 ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

이렇게 하면 사용자의 변경 사항만을 정확히 강조하는 최소 diff가 생성됩니다.

`DisjointClasses` 방출 시의 비대칭화(de-symmetrisation) 단계는 주목할 만합니다.
그래프에는 `(Pizza, IceCream)`과 `(IceCream, Pizza)`가 모두 대칭화되어 저장되지만,
내보내기 도구는 사전순 최소 정렬(`IceCream < Pizza`이므로 `(IceCream, Pizza)`)만 유지하여
출력에 선언된 쌍당 두 개가 아닌 정확히 하나의 `DisjointClasses(...)` 공리만 포함되도록 합니다.

### 8.3 어트리뷰트별 매핑 {#8-3-per-attribute-mapping}

| Verum 어트리뷰트 | OWL 2 FS 공리 |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + 플래그별 공리 |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | 분할별 `EquivalentClasses(...)` |
| `@owl2_disjoint_with([...])` | 쌍별 `DisjointClasses(...)`, 사전순 최소 정렬 |
| `@owl2_characteristic(F)` | 플래그별 `<F>ObjectProperty(:Name)` |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

특성 플래그는 정규 W3C 공리 이름에 직접 매핑됩니다: `Symmetric` → `SymmetricObjectProperty`,
`Transitive` → `TransitiveObjectProperty`, `Functional` → `FunctionalObjectProperty` 등
(Shkotin 표 6 기준 총 7개).

### 8.4 외부 도구와의 왕복 변환 {#8-4-round-trip-with-external-tools}

`verum export --to owl2-fs` / `verum import --from owl2-fs <file.ofn>` 쌍은 모든 주류 OWL 2
추론기를 거쳐 왕복 변환됩니다. 왕복 동일성 계약은 다음과 같습니다: `verum import`로
소비한 Pellet 호환 `foaf.owl`을 `verum export`로 다시 내보내면 입력과 바이트 단위로
동일한 출력이 생성됩니다. `verum audit --round-trip`은 프로젝트의 OWL 2 내보내기/가져오기
검사와 함께 코퍼스 수준의 왕복 마커를 감사하며 검증합니다.

---

## 9. CLI 워크플로 {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # OWL 2 의존 범위 (owl2_fs 아래)
verum audit --coord                                    # MSFS 좌표 투영
verum audit --owl2-classify                            # 그래프 인식 분류 (§7)
verum audit --hygiene                                  # 표현 위생
verum audit --epsilon                                  # Actic ε-분포 (ε_classify 포함)
verum audit --hygiene-strict                           # 바인딩 위생 (CI)
verum verify --mode proof                              # 포섭 / 분류
verum export --to owl2-fs                              # OWL 2 FS 방출기 (§8)
verum import --from owl2-fs ontology.ofn               # OWL 2 FS 가져오기 도구
```

`verum audit --epsilon`은 여덟 번째 Actic 프리미티브로 `ε_classify`를 인식합니다 —
`@enact(epsilon: "ε_classify")`로 데코레이트된 함수는 온톨로지 분류 작업으로 분류되어
ε-분포의 고유한 버킷에 표시됩니다. 전체 프리미티브 표는
[OC/DC 이중 표준 라이브러리](actic-dual.md#2-the-eight-ε-primitives)를 참조하세요.

`verum audit --coord`는 모든 `owl2_fs` 정리를 SROIQ DL 결정 가능 단편인 MSFS 좌표
`(owl2_fs, ν=1, τ=intensional)`로 투영합니다. 전체 격자 산술은
[MSFS 좌표](msfs-coord.md)를 참조하세요.

---

## 10. 교차 프레임워크 합성 {#10-cross-framework-composition}

정규 브리지 `owl2_fs → lurie_htt`는 `@framework_translate` 공리 패밀리를 통해
OWL 2 사실을 ∞-토포스 / 범주론 세계로 전달합니다:

| OWL 2 연산자 | HTT 상(image) |
|---|---|
| Class | 개체들의 이산 범주 위의 준층(Presheaf) (HTT 1.2.1) |
| ObjectProperty | 클래스-준층 간의 함자(Functor) |
| SubClassOf | 준층 토포스에서의 단사(Monomorphism) |
| EquivalentClasses | 동형사상(Isomorphism) |
| ObjectPropertyChain | 함자 합성 |
| HasKey | 표현 가능 준층 조건 (HTT 5.1) |

동일한 브리지 패턴이 표준 기초 6종 세트(`baez_dolan`, `schreiber_dcct`,
`connes_reconstruction`, `petz_classification`)의 나머지에도 확장됩니다 —
각 새 브리지는 고유한 `@framework_translate` 공리를 제공하고, OWL 2 코퍼스는
대상 프레임워크에서 해석 가능해집니다.

### 모리타 쌍 구성 — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

정방향 브리지 `owl2_to_htt.vr`은 `htt_to_owl2.vr`과 쌍을 이룹니다(각 방향 31개 마커).
이 쌍은 `core/theory_interop/bridges/mod.vr`에 `MORITA_PAIR_OWL2_HTT`로 등록되며,
Verum이 제공하는 모든 모리타 쌍을 뒷받침하는 **단일 통합** `bridge_round_trip_property`
공리에 의해 소비됩니다. 브리지별 충실도 분류기나 브리지별 왕복 모듈은 따로 없으며,
`core.theory_interop.coord`의 정규 `TranslationVerdict` 열거형(`Morita | Strong | Moderate |
Weak | Untranslatable`)이 모든 브리지 쌍을 일관되게 분류합니다. 새로운 모리타 쌍을
추가하는 작업은 `registered_morita_pairs()`에 한 항목을 넣고 두 개의 방향별
변환 마커 파일을 추가하는 것뿐이므로 보일러플레이트가 없습니다.

---

## 11. 운영 보장 사항 {#11-operational-guarantees}

OWL 2 스택은 다음과 같은 관찰 가능한 계약을 제공합니다:

1. **정규 결정론적 내보내기.** `verum export --to owl2-fs`는 Verum 헤더 주석,
   `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`, `ObjectProperty` 선언,
   정규화된 `HasKey(:C (:p) ())` 공리를 포함하여 정렬되고 바이트 결정론적인
   OWL 2 함수형 스타일 구문을 방출합니다(임의의 입력 파일을 바이트 단위로 그대로
   재현하는 대신 외부 OWL 파일을 정규화함).
2. **그래프 수준 분류 검사.** `verum audit --owl2-classify`는 `Owl2Graph` 위에서
   직접 반사적-추이적 `SubClassOf` 폐포, 동치 분할(유니온-파인드), 서브클래스
   순환 탐지, 서로소/서브클래스 비일관성 탐지를 계산합니다(복잡한 클래스
   표현식이나 역할 연쇄를 위한 HermiT 같은 전체 DL/EL 추론기가 아니라 빠른
   그래프 분류기임).
3. **감사 연대기 완전성.** `verum audit --framework-axioms`(`owl2_fs` 기준 기계
   필터링을 위해 `--format json` 함께 사용)는 사용된 모든 OWL 2 연산자를
   Shkotin 2019 표/행 인용과 함께 열거합니다(`verum audit --round-trip`은
   OWL 2 내보내기/가져오기가 아니라 Diakrisis AC/OC 이중성 인용을 별도로 감사함).
4. **교차 프레임워크 비간섭성.** `@framework(lurie_htt, …)` 정리와
   `@framework(owl2_fs, …)` 온톨로지를 혼합한 Verum 코퍼스는 깔끔하게 컴파일되고
   검증됩니다.
5. **교차 이론 변환.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3개 인자: 소스, 대상, 명시적인 `List<(Int, Int)>` 부분 매핑)은
   `Maybe<TranslationResult>`를 생성합니다.

---

## 12. 참고 자료 {#12-further-reading}

- [프레임워크 공리](framework-axioms.md) — OWL 2가 자리잡은 신뢰 경계를 생성하는
  `@framework(name, citation)` 시스템.
- [MSFS 좌표](msfs-coord.md) — OWL 2를 `ν=1, τ=intensional`에 배치하는 격자 투영.
- [표현 위생](articulation-hygiene.md) — OWL 2 자기 참조 클래스 표현식과
  상호작용하는 표면 위생.
- [신뢰 커널](trusted-kernel.md) — OWL 2 공리를 소비하는 커널 규칙
  (`K-FwAx`, `K-Refine`).
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from HOL point of view* —
  이 모듈의 인코딩이 따르는 OWL 2 직접 의미론과 고차 논리(HOL) 간의 형식 브리지.
- W3C OWL 2 Direct Semantics (Second Edition) Recommendation,
  11 December 2012. <https://www.w3.org/TR/owl2-semantics/>
- W3C OWL 2 Functional-Style Syntax (Second Edition) Recommendation.
  <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition).
  <https://www.w3.org/TR/owl2-primer/>
