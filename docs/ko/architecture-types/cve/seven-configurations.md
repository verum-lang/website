---
sidebar_position: 3
title: "CVE — 일곱 가지 구성"
description: "정확히 일곱 가지 표준 CVE 기호를 산출하는 C/V/E 축의 진리표와, 왜 다른 셀들은 안정적인 상태에 대응되지 않는지를 설명합니다."
slug: "/ko/docs/architecture-types/cve/seven-configurations"
locale: "ko"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE — 일곱 가지 구성 {#cve-seven-configurations}

## 문서 CVE 자기 적용 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[T]` 7개 셀 폐쇄 정리(Theorem of seven-cell closure) —
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ 인 27개 셀 구성 공간
$\mathcal{M}^3$ 은 마이그레이션 사상(migration map) 아래에서 §1의 생산적
구성들(여섯 개의 생산적 기호 및 $\mathcal{M}^3$ 외부의 `[✗]` 철회(Retracted)
메타 상태)로 수렴합니다. 구성적 증인: 아래 §9에서 27개 셀 전체와 그 명시적
마이그레이션 대상을 나열합니다. 검증기:
`crates/verum_kernel/tests/k_arch_v_alignment.rs`의 교차 측 고정 검사(cross-side pin)
`pin_seven_configurations_closure_exhaustive`가 테스트 시점에 경우 분석을
재실행합니다. 실행 가능성: `core/architecture/types.vr`의 증인 함수
`seven_configurations_closure_witness(c, v, e)`(`crates/verum_kernel/src/arch.rs`에
미러링됨)가 모든 입력 셀에 대해 표준 생산적 기호를 반환합니다.

세 축 C / V / E는 각각 세 가지 값(존재 / 부분적 또는 조건부 / 부재)을
취하여 27개의 셀로 이루어진 공간을 만듭니다. 이 27개 셀 중 실제로
**생산적인 것은 오직 일곱 개**뿐입니다. 나머지는 비정합적이거나(생성자가
없는 검증 가능한 주장은 퇴화되어 있음) 불안정합니다(생성자가 없는 실행
가능한 주장은 운용상 스텁에 불과함).

이 일곱 개의 생산적 셀이 바로 일곱 가지 표준 CVE 구성입니다. 이 페이지는
진리표의 의미론을 제시하고, 비생산적 셀들이 걸러지는 이유를 설명하며,
각 생산적 셀에 대한 구체적 예시를 제공합니다.

## 1. 일곱 가지 생산적 구성 {#1-the-seven-productive-configurations}

| # | C | V | E | 기호 | 상태 |
|---|---|---|---|---|---|
| 1 | 존재 | 존재 | 존재 | `[T]` | 정리(Theorem) |
| 2 | 존재 | 자명 | 존재 | `[D]` | 정의(Definition) |
| 3 | 조건부 | 조건부 | 조건부 | `[C]` | 조건부(Conditional) |
| 4 | 존재 | 외부 | 존재 | `[P]` | 공준(Postulate) |
| 5 | 부분적 | 부재 | 부재 | `[H]` | 가설(Hypothesis) |
| 6 | 부재 | 부재 | 부재 | `[I]` | 해석(Interpretation) |
| 7 | 해당 없음 | 해당 없음 | 해당 없음 | `[✗]` | 철회(Retracted) |

각 생산적 셀은 서로 다른 *공학적 질문*에 답합니다.

## 2. 셀 1 — C∧V∧E = `[T]` 정리 {#2-cell-1-c-v-e-t-theorem}

**질문:** *이 산출물은 실질적인 기반을 이루는가(load-bearing)?*

`[T]` 정리(Theorem)는 가능한 가장 강력한 상태입니다. 세 축이 모두
긍정적입니다. 생성자가 존재하고, 검사가 존재하며, 산출물은 실행 가능한
코드로 축약됩니다. 정리 등급의 산출물은 어떤 컨텍스트에서도 인용할 수
있으며 어떤 타겟으로도 추출할 수 있습니다.

**구체적 예시:** 길이 보존과 원소 순서 역전을 증명하는 `ensures` 계약이
결합된 제자리(in-place) 또는 함수형 `List<T>` 역순 연산(예: `List.reverse`)의
`@verify(certified)` 구현으로, 두 성질을 모두 만족하는 실행 가능한 AOT
바이너리로 컴파일됩니다.

## 3. 셀 2 — C∧trivial(V)∧E = `[D]` 정의 {#3-cell-2-c-trivial-v-e-d-definition}

**질문:** *이것은 경계인가, 정리인가?*

`[D]` 정의(Definition)는 선언에 의해(by fiat) 경계를 설정합니다.
증명해야 할 정리는 없습니다(V 축이 *자명*합니다 — 산출물 자체가 자기
자신의 검사입니다). 생성자는 존재합니다(정의 그 자체). E 축은 자명한
의미에서 존재합니다(정의는 자기 자신으로 축약됩니다).

**구체적 예시:** `type Probability is Float { 0.0 <= self && self <= 1.0 };`.
이 정제(refinement)는 경계를 설정할 뿐, 이 계층에서는 어떠한 정리도
단언되지 않습니다.

정의와 정리를 가르는 것은 바로 V 축의 "자명(trivial)" 셀입니다. 정의의
검증기는 "정의가 선언된 형상과 일치한다"라는 항진 명제입니다. 반면
정리의 검증기는 비자명한 결정 절차입니다.

## 4. 셀 3 — cond(C)∧cond(V)∧cond(E) = `[C]` 조건부 {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**질문:** *어떠한 가정 하에서 이 산출물이 성립하는가?*

`[C]` 조건부(Conditional)는 *나열된 가정들에 대해 상대적으로* `[T]`
등급입니다. 가정 밖에서는 산출물이 정의되지 않으며, 가정 안에서는
`[T]` 정리처럼 읽힙니다.

**구체적 예시:** `fn realpath(path: &Text) -> Result<Text, Error>`는
호스트 OS가 POSIX `realpath(3)` 의미론을 만족한다는 *조건 하에서*
정리 등급의 산출물입니다. POSIX 밖에서는 이 산출물이 정의되지 않습니다.

감사 연대기(audit chronicle)는 조건을 원문 그대로 기록하므로, 외부에서
조건을 검증한 감사자는 해당 감사의 특정 범위에 한해 cog의 판정을
`[C]`에서 `[T]`로 끌어올릴 수 있습니다.

## 5. 셀 4 — C∧external(V)∧E = `[P]` 공준 {#5-cell-4-c-external-v-e-p-postulate}

**질문:** *이것은 내부적으로 증명되었는가, 외부에서 인용되었는가?*

`[P]` 공준(Postulate)은 C 축과 E 축이 긍정적이지만(생성자가 존재하고,
산출물이 실행됨) V 축이 *외부(external)*입니다. 즉, 검증이 인용을 통해
신뢰할 수 있는 외부 기반(trusted external base)에 위임됩니다.

**구체적 예시:** 신뢰 기반 커널 규칙 `K-Universe-Ascent`는
`@framework(verum_internal_meta, "K-Universe-Ascent")` 아래에서 인용되는
`[P]` 공준입니다. 이 규칙의 건전성이 내부에서 재유도되는 대신 메타이론으로부터
수용된다는 점에서 검증은 *외부적*입니다.

외부 V와 내부 V의 구분은 실질적입니다. 증명 인증서 리플레이로 *내부적으로*
검증된 주장은 `[T]`이고, 인용으로 *외부적으로* 검증된 주장은 `[P]`입니다.
둘은 감사 연대기에서 서로 다르게 취급됩니다.

## 6. 셀 5 — partial(C)∧absent(V)∧absent(E) = `[H]` 가설 {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**질문:** *이것은 추측인가, 초안인가, 프로덕션인가?*

`[H]` 가설(Hypothesis)은 오직 *부분적인* C만을 가집니다. 즉, 산출물이
*정식화(formulated)*는 되었지만 실현(realised)되지는 않았습니다. V 축과
E 축은 부재합니다. 가설은 성숙 계획([`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h))을
포함하도록 설계되었으며, 이는
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)에
의해 검사됩니다. (현재 컴파일러 패스에서는 `@plan(...)`이 아직
`DiagnosticContext.has_plan_attribute`로 파싱되지 않으므로, 현재 `AP-034`는
부착된 `@plan(...)` 속성과 무관하게 모든 `Lifecycle.Hypothesis` cog에서
발생합니다.)

**구체적 예시:** 연구용 cog `my_app.experimental.zk_proof`는 향후 영지식
증명 기능을 정식화하지만 구현도, 테스트도, 증명도 없습니다. 이 cog는
성숙 계획(`@plan(target: "v0.5", ...)`)이 동반된 `[H]`
`Lifecycle.Hypothesis(ConfidenceLevel.High)`입니다.

## 7. 셀 6 — absent(C)∧absent(V)∧absent(E) = `[I]` 해석 {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**질문:** *이것은 단순한 산문 이상의 무언가인가?*

`[I]` 해석(Interpretation)은 *세 축이 모두 부재*합니다. 이는 기술적
산문에 불과합니다. 즉, 기록되기는 했으나 실현되지도, 검증되지도,
추출되지도 않았습니다.

`[I]` 해석은 **과도기적 상태에 한해서만** 사용됩니다. 성숙한 코퍼스에는
`[I]` 항목이 0개여야 합니다. `strict: true` 모드나 성숙한 코퍼스 내부에서
cog를 `[I]`로 선언하면
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)가
촉발됩니다.

**이 상태가 존재하는 이유:** 탐색 단계에서는 C/V/E 중 어느 것도 실현되기
전에 일부 산출물이 먼저 기록됩니다. 이를 "todo"나 "초안" 대신 `[I]`라고
명명함으로써 조용히 방치되어 부패하는 대신 명시적인 전이를 강제합니다.

## 8. 셀 7 — n/a = `[✗]` 철회 {#8-cell-7-n-a-retracted}

**질문:** *무엇이 시도되었고 거부되었는가?*

`[✗]` 철회(Retracted)는 CVE 구성이 아니라 구성 공간의 *부정(negation)*입니다.
해당 산출물은 의도적으로 거두어졌습니다(반박됨, 사용 중단됨, 범위에서
제거됨). 이 기록은 감사 연대기에 *부정적 예시(negative example)*로 보존됩니다.

`[✗]` cog를 인용하는 것은
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)에
해당합니다.

**구체적 예시:** 레거시 DES 암호화를 구현하는 cog가 "취약한 기본 연산 —
NIST SP 800-131A에 의해 사용 중단됨"이라는 사유와 대체 대상
`my_app.crypto.aes256_gcm`과 함께 철회됩니다.

## 9. 폐쇄 정리 — 망라적 경우 분석 {#closure-theorem}

> **정리 (CVE 7개 셀 폐쇄).** $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$가
> 축별 모드(`CveAxisMode.Positive`, `Partial`, `Absent`)를 나타낸다고 하자.
> 구성 공간 $\mathcal{M}^3$은 27개의 셀을 가진다. 모든 셀은
> `seven_configurations_closure_witness` 아래에서 §1의 여섯 가지 생산적 기호
> (`[T]`, `[D]`, `[C]`, `[P]`, `[H]`, `[I]`) 중 하나로 유일하게 마이그레이션되며,
> 일곱 번째 기호 `[✗]` 철회(Retracted)는 메타 상태(의도적 거둠)로서
> $\mathcal{M}^3$의 밖에 위치한다.

증명은 $\mathcal{M}^3$에 대한 망라적 경우 분석(exhaustive case analysis)으로
이루어집니다. 경우 모드는 다음과 같습니다.
- $\checkmark$ (`Positive`) — 축이 긍정적임(생성자 존재, 검증기 존재, 실행 가능);
- $\blacklozenge$ (`Partial`) — 축이 부분적임(정식화된 증인, 조건부 검증,
  외부 위임, 또는 정의에 의한 자명성);
- $\times$ (`Absent`) — 축이 부재함.

마이그레이션 사상은 운용적입니다. 각 셀은 생산적 셀과 *일치*하거나,
산출물이 성숙할 때([결정 규칙 §10](#deciding-rule)에 따라) 생산적 셀로
*마이그레이션*됩니다.

| # | C | V | E | 증인 기호 | 이유 |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` 정리(Theorem) | 완전 폐쇄 — §1의 셀 1과 일치 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` 조건부(Conditional) | 부분적 E는 명시된 환경 하에서의 E-조건부로 승격됨 |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` 조건부(Conditional) | 종이와 연필 수준의 증명; 조건은 누락된 추출기를 기록함 |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]` (기본값; V-부분 종류에 따라 `[D]` 또는 `[P]`로 특수화) | 부분적 V는 부분성의 종류에 따라 분류됨 — 아래 V-부분 하위 분류 참조 |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` 조건부(Conditional) | V와 E 모두 부분적임; 그 논리곱은 조건부 폐쇄로 읽힘 |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` 조건부(Conditional) | V-부분 및 E-부재 상태를 기록하는 조건부 폐쇄 |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` 가설(Hypothesis) | 검증 없이 실행되는 코드 — 증명될 때까지 성숙 계획을 갖춘 `[H]`로 강등 |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` 가설(Hypothesis) | 생성자 존재, V 없음, 부분적 E — 명세 없는 추측성 구현 |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` 가설(Hypothesis) | V나 E가 없는 생성자 — 컴파일은 되는 최소한의 정식화 |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` 조건부(Conditional) | 부분적 C는 조건부 구성(타입이 부여된 스키마 또는 유계 참조 구현)으로 읽힘 |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` 조건부(Conditional) | V가 존재하는 부분적 C 및 E — 조건부 폐쇄 |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` 조건부(Conditional) | 부분적 C, 존재하는 V, 부재하는 E — 실행 없는 증명 |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` 조건부(Conditional) | 부분적 C 및 V, 존재하는 E — 가정 하에서 실행되는 프로토타입 |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` 조건부(Conditional) | 모두 부분적 — §1의 셀 3과 일치 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` 가설(Hypothesis) | 부분적 C+V, E 없음 — 성숙 계획을 요구하는 가설적 시도(bet) |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` 가설(Hypothesis) | 부분적 C, V 없음, 존재하는 E — 명세 없이 실행되는 프로토타입, 계획을 동반한 시도 |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` 가설(Hypothesis) | 부분적 C, V 없음, 부분적 E — 가설 상태 |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` 가설(Hypothesis) | 부분적 C 단독 — §1의 셀 5와 일치 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` 해석(Interpretation) *(과도기)* | C 없는 V와 E는 구성적 증인이 없는 런타임 검사임; C-증인을 추가하거나 제거해야 함 |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *(과도기)* | 더 약한 E를 지닌 셀 19와 동일 — 성숙시키거나 제거해야 함 |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *(과도기)* | V 단독으로는 운용상 공허함; 과도기 상태 |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *(과도기)* | C 없는 E는 블랙박스 산출물임; (`C-계획`을 갖추어) `[H]`로 성숙시키거나 제거해야 함 |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *(과도기)* | C 없는 부분적 V와 E — 기술(descriptive) 전용 |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *(과도기)* | 부분적 V 단독 — 기술 전용 |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *(과도기)* | 명세나 증인 없이 실행되는 코드 — 성숙 계획(`@plan(...)`)을 갖추어 `[H]`로 성숙시켜야 함 |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *(과도기)* | 부분적 E 단독 — 기술 전용 |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` 해석(Interpretation) | 빈 셀 — §1의 셀 6과 일치 |
| $\bot$ | 해당 없음 | 해당 없음 | 해당 없음 | `[✗]` 철회(Retracted) | $\mathcal{M}^3$ 밖의 메타 상태: 의도적 거둠; 부정적 예시로 기록 보존 |

**V-부분 하위 분류(셀 4에서 사용):**

| V-부분 모드 | 마이그레이션 대상 |
|---|---|
| `trivial` (선언에 의한 정의) | `[D]` 정의(Definition) (§1의 셀 2) |
| `external` (신뢰할 수 있는 인용에 위임) | `[P]` 공준(Postulate) (§1의 셀 4) |
| `conditional` (명시된 가정 하에서) | `[C]` 조건부(Conditional) (§1의 셀 3) |

**폐쇄(증명 끝).** $\mathcal{M}^3$의 모든 셀에 유일한 생산적 마이그레이션
대상이 할당되었습니다. $\mathcal{M}^3$에서의 직접 대표 셀은 셀 1(`[T]`),
셀 4(V-부분 종류에 따라 `[D]` / `[P]` / `[C]`), 셀 14(`[C]`), 셀 18(`[H]`),
그리고 셀 27(`[I]`)입니다. 그 밖의 모든 셀은 *과도기적*이며 결정 규칙(§10)이
이들을 생산적 셀로 이끌거나(조치 A — 보충, 또는 조치 B — 강등) 철회/삭제
(조치 C)로 이끕니다. `[✗]` 철회 메타 상태와 함께, §1의 일곱 가지 구성은
전체 구성 공간의 **안정 끌개(stable attractors)**입니다. ∎

Verum 측 폐쇄 증인은 `core/architecture/types.vr`의
`seven_configurations_closure_witness(c, v, e)`(모든 입력 셀에 대해 가장
일반적인 생산적 기호 — V-부분의 경우 `[C]` — 를 반환)이며,
`crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`에
미러링되고 `crates/verum_kernel/tests/k_arch_v_alignment.rs`의
`pin_seven_configurations_closure_exhaustive`에 의해 고정 테스트됩니다.

## 10. 결정 규칙 — 세 가지 조치 {#deciding-rule}

**산출물의 선언된 목적에 비추어** CVE-폐쇄가 **위반될 때**
([감사 종료](./overview.md#purpose-disclosure) 참조) 감사는 세 가지 결정
조치 중 하나를 적용합니다. 선언된 목적이 충족되고 그에 비추어 결함이
없다면 어떠한 조치도 적용되지 않으며, 산출물은 그대로 보존되고 감사는
닫힙니다([네 번째 해결](./overview.md#purpose-disclosure): 변경 없이 보존).

### 조치 A — 누락된 구성 요소의 보충 {#action-a-replenishment-of-the-missing-component}

누락된 구성 요소를 합리적인 시간 내에 구축할 수 있다면 이를 구축합니다.

- **수학 예시.** 축약 사상 $\mathcal{T}$에 대해 *"연산자 $\mathcal{T}$의
  고정점이 존재한다"*라는 명제는 V 축(바나흐 고정점 정리)을 만족하지만
  C 축(명시적 증인이 없음)은 만족하지 않습니다. 보충: 반복 절차
  $x_{n+1} = \mathcal{T}(x_n)$을 서술하고 수렴을 증명합니다. 극한점이 곧
  구성적 증인이 되며, E 축은 자동으로 따라옵니다. 구성 V → CVE⁺.
- **소프트웨어 공학 예시.** 명세가 참조 구현 없이 API를 단언한다면 C 축이
  위반된 것입니다. 보충: 참조 구현을 작성하고 테스트 스위트를 통해 검증합니다.
  구성 V → CVE⁺.
- **법률 체계 예시.** 법령이 실현 절차 없이 권리를 선언한다면 E 축이 위반된
  것입니다. 보충: 적용 절차를 수립하고 하위 법령을 통해 비준합니다.
  구성 CV → CVE⁺.

### 조치 B — 상태 강등 {#action-b-status-downgrade}

합리적인 시간 내에 보충이 불가능하다면, 산출물의 상태는 실제 구성을
반영하는 상태로 강등됩니다. 증명이나 반례가 없는 가설은 `[H]` 상태(또는
해당 도메인의 대응물: 백로그 항목, 미해결 과학적 질문, 계류 중인 법안)로
이동합니다.

### 조치 C — 삭제 {#action-c-deletion}

보충도 강등도 의미 있는 결과를 낳지 못한다면 산출물은 삭제됩니다. 전형적인
사례는 동일시가 일어나는 범주도 지정하지 않고 개념들 사이의 형식적 함자도
제시하지 않은 채 *"X는 Y이다"*라고 주장하는 형이상학적 단언입니다. 이는
CVE 구성을 가지지 않으므로 삭제합니다.

### 불명확한 상태 단언의 보편적 제거 {#universal-removal-of-unclear-status-assertions}

`[T]`-성숙 총합 상태를 주장하는 모든 CVE-L5 코퍼스는 **명확한 CVE-L0 구성이
없는** 단언을 제거합니다. 이 메커니즘은 도메인에 따라 구체화됩니다. 수학
이론에서는 표준판 발행 전에 `[I]` 상태의 CVE-L0 단언을 제거합니다.
소프트웨어 공학에서는 릴리스 전에 *"TODO: 나중에 파악"* 주석을 정리합니다.
법률 체계에서는 성문화 시점에 명확한 적용 절차가 결여된 규범을 제거합니다.
표준 제정에서는 최종 확정 시점에 모호한 문구를 제거합니다. CVE-L5 성숙도
술어는 다음과 같습니다. **코퍼스 내의 모든 CVE-L0 산출물은
[일곱 가지 기호 분류학](./seven-symbols.md)에서 선택된 명시적 상태로
고정된, 정밀하게 결정된 CVE 구성을 가집니다.**

### 표 형식의 해결 규칙 {#solving-rule-in-tabular-form}

[감사 프로토콜](../audit-protocol.md#purpose-termination)에 따릅니다
(여기서 `C`는 Verum/커널 임계치 타입의 `CveThresholdK`에 해당합니다).

| C / V / E 질문에 대한 응답 구성 | 조치 |
|---|---|
| 세 축 모두 "예" | CVE-폐쇄됨, 성숙한 상태, 보존 |
| 두 축 "예" + 한 축 "아니오" 또는 "부분적" | 조치 A (보충) 또는 조치 B (강등) |
| 한 축 "예" + 두 축 "아니오" 또는 "부분적" | 조치 B (가설로 강등) 또는 조치 C (삭제) |
| 세 축 모두 "아니오" | 조치 C (삭제) |

결정 규칙은 도메인 전반에 걸쳐 균일하며, 각 축에 대한 "예" / "부분적" /
"아니오" 기준만이 도메인에 따라 달라집니다.

## 11. 진리표는 *닫혀 있습니다* {#11-the-truth-table-is-closed}

새로운 생산적 구성을 추가하려면 C/V/E 모드의 새로운 조합이나 축들 중
하나에 대한 새로운 모드(존재 / 부분적 / 조건부 / 외부 / 부재 외의 모드)가
필요할 것입니다. Verum의 설계 제약은 일곱 가지 구성이 *닫혀 있다(closed)*는
것입니다. C/V/E 모드에 대한 상응하는 확장 없이는 어떠한 새 배리언트도
허용되지 않습니다.

이 폐쇄성은 *L6에서의 프레임의 C-긍정성*입니다. 즉, CVE 프레임워크에게
자기 자신에 대해 물으면 "일곱 가지 표준 구성이 정확히 진리표의 생산적
셀들이다"라고 답합니다. 새로운 구성이 등장한다면 그 답은 반증될 것입니다.

## 12. 교차 참조 {#12-cross-references}

[세 축 §5](./three-axes.md#5-cross-references)에서 도입된 관례에 따른
관계 표지입니다.

- *프레임:* [CVE 개요](./overview.md) — 보편적 프레임.
- *프레임:* [세 축](./three-axes.md) — 이 페이지가 진리표로 나열하는 C / V / E 차원.
- *구체화:* [일곱 가지 표준 기호](./seven-symbols.md) — 일곱 셀에 대한 기호 레퍼런스.
- *정교화:* [일곱 개 계층](./seven-layers.md) — 동일한 구성들을 통한 CVE의 계층별 적용.
- *정교화:* [발화 위생](./articulation-hygiene.md) — CVE-L6 레지스터 금지 규율.
- *운용화:* [생명주기 기본 요소](../primitives/lifecycle.md) — 일곱 기호를 담는 ATS-V 기본 요소.
