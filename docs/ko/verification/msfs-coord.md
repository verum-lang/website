---
sidebar_position: 20
title: "MSFS 좌표 (Framework, ν, τ)"
description: "Verum 문서: MSFS 좌표 (Framework, ν, τ)."
locale: "ko"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/ko/docs/verification/msfs-coord"
---

# MSFS 좌표 — 정리를 위한 `(Framework, ν, τ)` 격자 {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Verum의 모든 정리는 정규 MSFS 좌표 `(Framework, ν, τ)`를 가집니다:
> 어떤 Rich 기초 체계에 의존하는지, 어떤 Diakrisis ν-계층에 위치하는지,
> 그리고 그 증명이 내포적(intensional, τ=1)인지 외연적(extensional, τ=0)인지 나타냅니다.
> 이 좌표는 감사 시점에 계산되며 정리를 MSFS의 분류 2-스택 `𝔐`으로 사영합니다.


---

## 빠른 시작 {#quick-start}

유한 서수 좌표 삼중쌍을 표현하고 MSFS 계층 위치를 사전순으로 비교합니다:

```verum
/// Finite ordinal coordinate triple modeling an MSFS stratum position.
type Coord is { foundation: Int, stratum: Int, level: Int };

fn coord_le(a: &Coord, b: &Coord) -> Bool {
    if a.foundation != b.foundation { return a.foundation < b.foundation; }
    if a.stratum != b.stratum { return a.stratum < b.stratum; }
    a.level <= b.level
}

fn main() {
    let c0 = Coord { foundation: 0, stratum: 1, level: 0 };
    let c1 = Coord { foundation: 0, stratum: 2, level: 1 };
    assert(coord_le(&c0, &c1));
    print(f"msfs-coord ordered: ({c0.foundation},{c0.stratum},{c0.level}) <= ({c1.foundation},{c1.stratum},{c1.level})");
}
```

## 1. MSFS 분류자 {#1-the-msfs-classifier}

`𝔐`은 형식 시스템의 모듈라이 공간(moduli space)이자 MSFS([Sereda 2026, DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781))의 분류 2-스택입니다: 그 점들은 *Rich 기초 체계*((R1)–(R5)를 만족하는 형식 이론)의 모리타 동치류(Morita-equivalence classes)이며, 그 k-사상들은 충실한 해석과 증명 가능한 자연 동치입니다.

정리 T는 `𝔐`에서 *좌표* `(Fw, ν, τ)`를 가집니다:

- **Fw** — 프레임워크 풋프린트: T가 의존하는 `@framework(name, citation)` 공리의 집합. T의 CoreTerm을 순회하고 모든 `FrameworkAxiom` 노드를 추출하여 계산됩니다.
- **ν** — Diakrisis 깊이 계층화 서수: T의 추론이 얼마나 M-반복적인지 나타냅니다. 일반적인 귀납 증명에서는 유한하며, ∞-범주론적 인프라를 호출하는 증명에서는 ω, 다중 ω-계층 의존성을 합성하는 증명에서는 ω·n+k가 됩니다.
- **τ** — 내포 플래그: 내포적 동치성을 존중하는 증명의 경우 `true`(내포적, MLTT-슬라이스); 연산자 대수적 또는 정의적 붕괴에 의존하는 증명(예: Connes 재구성, Petz 분류)의 경우 `false`(외연적, ETT-슬라이스).

좌표는 다음을 통해 계산되고 표시됩니다:

```bash
verum audit --coord               # 일반 텍스트 출력
verum audit --coord --format json # CI 친화적 출력
```

이 명령은 현재 프로젝트 매니페스트 디렉터리 아래의 모든 `.vr` 파일을
순회합니다(위치 경로 인수는 받지 않습니다).

---

## 2. `Ordinal` 타입 {#2-the-ordinal-type}

ν는 *가산 서수*이며, `core.theory_interop.coord`는 표준 6종 세트(six-pack)가 필요로 하는 것보다 훨씬 넓은 ε₀ 미만의 모든 서수를 포괄하는 인코딩을 제공합니다. 이 인코딩은 ε₀ 미만의 정규 칸토어 정규형 접두사입니다:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ 유한; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // 가산 나머지
};
```

쌍 `(omega_coefficient, finite_offset)`는 서수 `ω·omega_coefficient + finite_offset`을 인코딩하므로 다음과 같습니다:

| 서수 | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

생성자:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

비교 `ord_lt(a, b)`는 쌍에 대한 사전식 비교로서 ε₀까지의 서수 `<` 관계에 엄밀히 충실합니다: `ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`. `ord_max`는 사전식 최댓값을 반환하며, `ord_eq`는 구조적 동치입니다.

`.vr` 표준 라이브러리와 CLI가 ν-렌더링에 대해 바이트 단위로 일치하도록 동일한 인코딩이 `crates/verum_cli/src/commands/audit.rs`(`CliOrdinal`)에도 위치합니다. 이 공유 인코딩이 단일 진실 공급원입니다.

---

## 3. 표준 6종 세트 ν-테이블 {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework`(`core.theory_interop.coord.coord_of`에서 소비)는 표준 기초 패키지([검증 인터페이스](framework-axioms.md))와 `owl2_fs` 및 중립적 행위적(Actic) 분절에 대해 큐레이션된 `(framework, ν, τ)` 조회 테이블을 제공합니다:

| 프레임워크 | ν | 근거 |
|---|---|---|
| `actic.raw` | 0 | 기초 체계 없음; 격자의 중립원. |
| `lurie_htt` | ω | ∞-범주 완비화, ω-계층 인프라. |
| `schreiber_dcct` | ω + 2 | 응집 ∞-토포스가 `lurie_htt`를 `∫ ⊣ ♭ ⊣ ♯`(두 개의 추가 양상)로 확장함. |
| `connes_reconstruction` | ω | 연산자 대수적 ∞-표현; Lurie HTT와 동일한 깊이. |
| `petz_classification` | 2 | 유한 차원 행렬 계량; 유계 해석. |
| `arnold_catastrophe` | 2 | 여차원 ≤ 4 정규형 분류자; 유계 여차원. |
| `baez_dolan` | ω + 1 | 안정화 가설을 갖춘 n-범주. |
| `owl2_fs` | 1 | SROIQ DL-결정 가능 단편; 유계 양상 깊이를 가진 1차 논리. |

미등록 또는 사용자 정의 프레임워크는 `MsfsCoordOrigin.Unregistered`로 매핑되며(`"diakrisis"`는 `MsfsCoordOrigin.MetaClassifier`로 매핑됨), 이에 대해 `coord_label()`은 기본 `(0, intensional)` 튜플 대신 `Maybe.None`을 반환합니다. `core/theory_interop/coord.vr`의 큐레이션된 카탈로그는 현재 28개의 프레임워크 항목과 `"diakrisis"`를 포함합니다.

---

## 4. τ-플래그 {#4-the-τ-flag}

τ는 *내포적* 기초 체계(Per Martin-Löf — 타입은 명제이며, 동치성은 경로임)와 *외연적* 기초 체계(Bishop — 타입은 집합이며, 동치성은 결정 가능함)를 구분합니다. Verum의 커널은 τ=1(내포적, CCHM 입방체 기준)이며, 프레임워크 공리 패키지는 그 본문이 내포적 구조(동치, 경로, 호모토피)를 다루면 τ=1이고, 외연적 구조(연산자 대수, 힐베르트 공간 사영, 유계 행렬 계량)를 다루면 τ=0입니다.

| 프레임워크 | τ | 비고 |
|---|---|---|
| `actic.raw` | extensional | 자명하게 외연적 — 기초 체계 없음. |
| `lurie_htt` | intensional | 준범주, ∞-범주론적 동치. |
| `schreiber_dcct` | intensional | 응집 ∞-토포스 기본 요소는 경로임. |
| `connes_reconstruction` | extensional | 스펙트럼 삼중항(spectral-triple)의 정의적 붕괴. |
| `petz_classification` | extensional | 정의적 동치까지 결정되는 연산자 단조 함수. |
| `arnold_catastrophe` | intensional | 위상적 격변(catastrophe) 정규형. |
| `baez_dolan` | intensional | n-범주론적 인프라는 내포적임. |
| `owl2_fs` | intensional | DL 구문 트리가 내포적 경로 정보를 운반함. |

`coord_of(α)` 함수는 `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`를 반환하며, 여기서 `origin`은 `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`입니다. `Maybe<MsfsLabel>`(`{ ordinal, tau }`)을 사영하려면 `coord_label(c)`를 호출하십시오.

---

## 5. `theorem_coord` 사영 {#5-the-theoremcoord-projection}

정리는 일반적으로 **여러** 프레임워크 공리에 의존합니다. `theorem_coord`는 MSFS 좌표 목록을 `MsfsTheoremCoord`로 폴드(fold)합니다:

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = 내포적(intensional), false = 외연적(extensional)
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

격자 이론적 의미론:

- **`dependencies`** (`dependency_coords`) — 입력된 모든 `MsfsCoord`를 `MsfsCoordOrigin`과 함께 순서대로 보존합니다.
- **`dependency_max.ordinal`** — 모든 의존성이 유효한 레이블을 가질 때 공리별 서수의 상한(사전식 최댓값). `lurie_htt`(ω)와 `petz_classification`(2)을 호출하는 정리는 ν = ω를 가지며, `schreiber_dcct`(ω+2)와 `lurie_htt`(ω)를 호출하는 정리는 ν = ω+2를 가집니다.
- **`dependency_max.tau`** — *연언적(conjunctive)*: 모든 의존성이 내포적일 때만 정리가 내포적입니다. 단 하나의 외연적 의존성이라도 전체 정리를 외연적으로 전환합니다 — 외연성은 τ-연언의 *흡수원(absorbing element)*입니다.

비어 있는 입력 — 또는 `Unregistered`, `MetaClassifier`, 혹은 유효하지 않은 서수 항목을 포함한 모든 입력 목록 — 은 `dependency_max: Maybe.None`(`"Empty inputs have no maximum"`)을 반환합니다.

### 5.1 실제 적용 사례 {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// { ω, ω+2, 2 }에 대한 상한(sup) = ω+2이며, petz_classification은 외연적임 (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// 세 개의 의존성이 기록됨.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. `verum audit --coord` CLI {#6-the-verum-audit-coord-cli}

`verum audit --coord`는 프로젝트의 모든 `@framework(name, "citation")` 마커(정리, 보조정리, 따름정리, 공리)를 순회하며 각 고유 프레임워크를 `(Framework, ν, τ)` 좌표로 사영합니다. 일반 텍스트 출력은 정리별 요약 섹션과 함께 프레임워크별로 그룹화하며, JSON 출력(`schema_version: 3`)은 `parsed_files`, `skipped_files`, `frameworks`(각각 `origin`과 구조화된 `ordinal_omega_coefficient` / `ordinal_finite_offset` 쌍 포함), `per_theorem`, `malformed`, 및 `invalid_verify`를 방출합니다:

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

Declared MSFS framework labels (Framework, ν, τ)
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 4 theorem-level marker(s) across 4 framework(s):

  ▸ connes_reconstruction  ν=ω  τ=extensional  (1 marker)
    · axiom spectral_reconstruction  —  Connes-Chamseddine 2008  (src/lib.vr)

  ▸ lurie_htt  ν=ω  τ=intensional  (1 marker)
    · axiom yoneda_full  —  Lurie 2009 — HTT 6.2.2.7  (src/lib.vr)

  ▸ petz_classification  ν=2  τ=extensional  (1 marker)
    · axiom monotone_metrics  —  Petz 1996  (src/lib.vr)

  ▸ schreiber_dcct  ν=ω+2  τ=intensional  (1 marker)
    · axiom cohesive_modalities  —  Schreiber arXiv:1310.7930  (src/lib.vr)
```

JSON 출력(일부 생략):

```json
{
  "schema_version": 3,
  "parsed_files": 1,
  "skipped_files": 0,
  "frameworks": [
    {
      "framework": "lurie_htt",
      "origin": "catalogue",
      "ordinal": "ω",
      "ordinal_omega_coefficient": 1,
      "ordinal_finite_offset": 0,
      "tau": true,
      "usages": [
        {
          "item_kind": "axiom",
          "item_name": "yoneda_full",
          "citation": "Lurie 2009 — HTT 6.2.2.7",
          "file": "src/lib.vr"
        }
      ]
    }
  ],
  "per_theorem": [],
  "malformed": [],
  "invalid_verify": []
}
```

구조화된 쌍 `(ordinal_omega_coefficient, ordinal_finite_offset)`를 통해 대시보드는 유니코드 글리프를 파싱하지 않고도 `{ω, ω+2, 2, 0}`을 올바르게 정렬할 수 있습니다.

---

## 7. 세 가지 이론 상호운용 연산 {#7-the-three-theory-interop-operations}

`core.theory_interop.core`는 세 가지 핵심 이론 상호운용 연산을 제공합니다:

```verum
public fn load_theory(
    registry: &mut TheoryRegistry,
    theory: Theory,
) -> Maybe<LoadedTheory>;                                    // §10.1

public fn translate(
    source: &LoadedTheory,
    target: &LoadedTheory,
    partial_map: &List<(Int, Int)>,
) -> Maybe<TranslationResult>;                               // §10.2

public fn check_coherence(
    registry: &TheoryRegistry,
    translation_pairs: &List<(Text, Text)>,
) -> CoherenceResult;                                        // §10.3
```

### 7.1 `load_theory` — 요네다 매장 {#7-1-loadtheory-yoneda-embedding}

이름이 있는 `Theory`(주장 및 의존성 그래프)를 `TheoryRegistry`에 등록하고, 단조 레지스트리 핸들을 담은 `Maybe.Some(LoadedTheory)`를 반환합니다(이름이 비어 있거나 이미 등록된 경우 `Maybe.None`을 반환합니다).

### 7.2 `translate` — 칸 확장 {#7-2-translate-kan-extension}

`source`와 `target` 사이의 부분 주장 인덱스 매핑 `partial_map`으로부터 보수적/낙관적 주장 경계와 장애 심각도 `Obs(F) ∈ [0, 1]`을 계산하여 `Maybe.Some(TranslationResult)`를 반환합니다(인덱스가 유효하지 않거나 중복된 소스가 있으면 `Maybe.None` 반환).

§10.2 판정 임계값(`core.theory_interop.coord.TranslationVerdict`):

| 범위 | 판정 | 승인 여부 |
|---|---|---|
| `Obs(F) == 0` | 모리타 동치 증거 | 예 |
| `(0, 0.05]` | 강한 번역 | 예 |
| `(0.05, 0.20]` | 중간 번역 | 예 |
| `(0.20, 0.50]` | 약한 번역 | 예 |
| `(0.50, 1]` | 번역 불가(거부) | 아니오 |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — 체흐 강하 {#7-3-checkcoherence-čech-descent}

`registry`를 기준으로 `translation_pairs`에 나열된 등록된 쌍별 번역을 검사하고 중첩 구간에 대한 삼각형/합성 일관성을 검증하여, 기록된 위반 사항과 장애 심각도를 담은 `CoherenceResult`를 반환합니다.

이는 이론 번역의 *네트워크*가 전역적으로 일관된 그림을 형성할 수 있게 하는 **강하 연산(descent operation)**입니다: 번역들이 삼중 중첩에서 일치하므로 단일 전역 단면(global section)으로 접합됩니다.

---

## 8. 코드베이스 내 위치 {#8-where-to-look-in-the-codebase}

| 인터페이스 | 소스 |
|---------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` 및 `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` 및 `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` 다중 프레임워크 상한 | `core/theory_interop/coord.vr` |
| `verum audit --coord` 일반 텍스트 + JSON 출력 | `crates/verum_cli/src/commands/audit.rs` |
| 구조화된 `Ordinal` 타입 (칸토어 정규형) | `core/theory_interop/coord.vr` |
| 자동 유도 ε(α) 보존 헬퍼 | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. 더 읽을거리 {#9-further-reading}

- [프레임워크 공리](framework-axioms.md) — 여기서 소비되는 Articulation을 생성하는 `@framework(name, citation)` 시스템.
- [OC / DC 이중 표준 라이브러리](actic-dual.md) — 이원성(duality)의 의존성 중심 측면; `Articulation`과 `Enactment`의 출처.
- [분절 위생(Articulation Hygiene)](articulation-hygiene.md) — 프레임워크 공리 계층과 상호작용하는 자기 참조적 구성을 위한 표면 위생.
- [신뢰 커널](trusted-kernel.md) — 프레임워크 공리를 소비하는 커널 규칙(`K-FwAx`, `K-Refine`).
- MSFS 명세 — 이 모듈의 API가 따르는 모듈라이 2-스택 `𝔐`과 `(Fw, ν, τ)` 사영을 정의합니다. 상위 문서(Sereda 프리프린트, MSFS)는 네 개의 계층 `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs`와 `L_Abs == ∅`에 대한 AFN-T 증명의 규범적 참조입니다.
