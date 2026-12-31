---
sidebar_position: 2
title: "증명 (proof)"
description: "증명 수반 코드(Proof-Carrying Code) 번들, 정제 반영(refinement reflection), 사전 상태 계약 스냅샷, 표준 전술 라이브러리 및 커널 브리지 선언."
status: partial
status_detail: "인터프리터에서 core.proof.pcc는 안정적(stable)이며 core.proof.{reflection, contracts_old, kernel_bridge}는 부분(partial) 인터프리터 커버리지(정제 반영 가능성, 사전 상태 ContractsSnapshot 및 프레임 의무 분석, K-Refine 캐리어 별칭)를 갖추고 있습니다. core.proof.tactics는 감사 전(unaudited) 상태로 남아 있습니다. 런타임 증명 컨테이너는 아티팩트를 보관할 뿐 그 자체로 논리적 수용을 확립하지는 않습니다."
locale: "ko"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/ko/docs/stdlib/proof"
---

# `core.proof` — 증명 인프라 {#core-proof-proof-infrastructure}

`core.proof`는 **Ring 4 (`core/rings.toml`의 `language-services`)**에 위치하며,
Verum 표준 라이브러리의 증명 인프라(증명 수반 코드 번들, 정제 반영, 사전 상태
계약 프레임 분석, 표준 전술 라이브러리 및 커널 브리지 선언)를 제공합니다.

`core.proof`는 다섯 개의 하위 모듈을 루트에서 다시 내보내지 않고 선언만 하므로,
소비자는 필요한 특정 하위 표면만 마운트할 수 있습니다(예: `mount core.proof.pcc.*;`
또는 `mount core.proof.tactics.*;`).

:::warning{title="컨테이너와 브리지는 논리적 수용을 확립하지 않습니다"}
`core.proof`의 런타임 컨테이너는 증명 아티팩트와 메타데이터를 보관합니다.
`ProofBundle`을 생성하거나 `@verify(certified)`를 부착하거나 `kernel_bridge`
선언을 인용하는 것은 논리적 수용이 **아닙니다**. 이식 가능한 증명 검사기와
범위 지정 소스 정교화기(scoped source elaborator)는 이러한 런타임 전달체(carrier)와
분리되어 있습니다. 자세한 내용은 [검증 프로필](../verification/knowledge-systems.md)을
참고하십시오.

라이브러리의 `core.verify.kernel_v0` 모델 역시 네이티브 검사기와는 별개이며,
프로덕션 커널의 검증된 구현이나 건전성(soundness) 증명으로 해석해서는 안 됩니다.
:::

## 증명 하위 모듈 선택하기 {#choosing-a-proof-submodule}

| 필요한 기능 | 사용할 항목 | 모듈 |
| --- | --- | --- |
| VBC 모듈에서 콘텐츠 주소 지정 SMT 증명 인증서 패키징 및 조회 | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| 순수 Verum 함수를 SMT-LIB 선언 및 정의 공리로 반영 | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| 사전 상태 `old(...)` 계약 스냅샷 추적 및 프레임 의무 계산 | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| 표준 증명 전술(산술, 논리, 구조적, 재작성, 메타) 조합 | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| K-Refine 사전 조건 별칭 및 `@framework` 커널 브리지 타입 참조 | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 브리지 선언 | `core.proof.kernel_bridge` |
| 점진적 검증 수준/인증서 구성 또는 양상/선형/분리 논리 사용 | [`core.verify`](./verify) 또는 [`core.logic`](./logic) | 형제 검증 및 논리 모듈 |

## 빠른 시작 {#quick-start}

`core.proof.pcc`(인터프리터에서 **stable**로 검증됨)를 사용하여 콘텐츠 주소 지정 방식의 `ProofBundle`을 조립합니다:

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## 모듈 맵 {#module-map}

| 하위 모듈 | 역할 | 주요 항목 |
|---|---|---|
| `core.proof.pcc` | 콘텐츠 주소 지정 방식의 Necula 스타일 증명 번들 | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | 순수 함수를 SMT-LIB 선언 및 공리로 반영 | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | 사전 상태 `old(...)` 계약 스냅샷 및 프레임 분석 | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | 표준 전술 라이브러리 (`mount core.proof.tactics.*;`로 재내보내지는 8개 하위 모듈) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | K-Refine 선행 조건 별칭 및 커널 인트린직으로의 `@framework` 브리지 | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 엄격한 매개변수화 브리지 9종, 무인자 브리지 20종 |

---

## 증명 수반 코드 — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc`는 Necula 스타일 증명 번들을 표현합니다. VBC 모듈이 컴파일
과정에서 방출(discharge)한 SMT 목표들에 대한 인증서를 함께 실어 보낼 수 있어,
하위 소비자가 전체 컴파일러를 호출하지 않고도 오프라인으로 증명을 재검증할 수
있습니다.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // SMT-LIB 목표의 결정론적 해시

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // 렌더링된 SMT-LIB 목표
    public solver: Text,                 // 예: "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // 솔버 네이티브 증명 항 (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` 및 `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

인증서는 목표 해시 다이제스트를 키로 하는 `Map<Text, ProofCertificate>`에
저장되므로, **상각 O(1)** 조회(`bundle_lookup`)와 **O(1)** 크기 질의
(`bundle_size`)를 제공합니다. 누적 통계는 `b.metadata`에 유지됩니다:

- `empty_bundle`은 `certificate_count`와 `total_duration_ms`를 `0`으로 초기화합니다.
- `bundle_add`는 목표 해시 충돌 시 멱등적으로 동작합니다. 기존 다이제스트를
  교체할 때 `certificate_count`를 중복 계산하지 않고 `total_duration_ms`를
  소요 시간 차이만큼 갱신합니다.
- `bundle_remove`는 오래된 항목을 제거하고 해당 다이제스트가 존재하면 두 카운터를
  모두 감소시킵니다(그렇지 않으면 번들을 변경 없이 반환합니다).
- `bundle_clear`는 `compiler_version`과 `source_path`를 보존한 채 모든 인증서를
  삭제하고 두 카운터를 재설정합니다.

`GoalHash`와 `ProofCertificate`는 `PartialEq`, `Eq`, `Display`, `Debug`를
구현하며, `GoalHash`는 `Hash`와 `Clone`도 구현합니다. 두 번들을 병합하려면
두 번째 번들의 `certificates` 맵 항목들에 대해 `bundle_add`를 폴드(fold)하십시오.

### 예제 {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### VBC에 내장하기 {#embedding-into-vbc}

`verum_vbc`는 `@verify(certified)`가 적용될 때 `ProofBundle`을 VBC 아카이브의
`proof_certificates` 섹션에 직렬화합니다. 소비자는 배포 정책에 따라 인증서를
신뢰하거나, `cert.goal_text`와 `cert.proof_object`를 검사기에 전달해 오프라인으로
재검증하거나, 번들이 누락되었거나 유효하지 않은 아카이브를 거부할 수 있습니다.

---

## 정제 반영 — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection`은 순수하고 전함수적(total)이며 닫힌(closed) 사용자
술어가 미해석 심볼로 남는 대신 SMT 솔버에서 정의 공리(defining axiom)로
나타나도록 하는 데이터 모델과 SMT-LIB 렌더러를 노출합니다.

### `ReflectedFunction`과 SMT-LIB 인젝션 가드 {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

반영된 공리는 모든 하위 솔버 질의에 들어가므로, 절 인젝션(clause injection)을
방지하기 위해 생성 시 엄격한 SMT-LIB v2.6 검증을 강제합니다:

- `parameters.len()`은 `parameter_sorts.len()`과 같아야 합니다.
- `name`과 모든 매개변수 이름은 `is_smtlib_simple_symbol`을 만족해야 합니다
  (비어 있지 않고, ASCII 문자 또는 SMT-LIB v2.6 단순 심볼 구두점으로 시작하며
  동일한 문자와 숫자가 뒤따라야 함; 따옴표로 감싼 `|...|` 심볼은 의도적으로
  거부됩니다).
- `return_sort`와 모든 매개변수 정렬(sort)은 `is_smtlib_sort_safe`를 만족해야
  합니다(비어 있지 않고, 최대 256바이트이며, 괄호가 짝이 맞고, `;`, `|`, `"`,
  `\`, DEL, 또는 공백과 탭을 제외한 C0 제어 바이트가 없어야 함).
- `reflected_fn`은 위반 시 패닉하며, `try_reflected_fn`은 신뢰할 수 없거나
  역직렬화된 입력에 대해 `Maybe.None`을 반환합니다.

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

함수는 세 조건이 모두 성립할 때만 건전성 게이트를 통과합니다: 순수함(`Mutates` /
`IO` / `Async` / `Fallible` 계산 속성 없음), 증명 가능하게 전함수적(total)임,
그리고 닫혀 있음(매개변수와 이미 반영된 심볼만 참조함). `ReflectabilityVerdict`는
`PartialEq`, `Eq`, `Display`, `Debug`를 구현합니다.

### SMT-LIB 렌더링 {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl`은 `(declare-fun NAME (S1 ... Sn) S)`를 방출합니다.
- `to_smtlib_axiom`은
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`를,
  인자가 없는 함수(nullary function)의 경우 `(assert (= (NAME) BODY))`를
  방출하여 `define-fun-rec` 없이 1차 논리 단편(fragment) 내부에 머무릅니다.

### 예제 {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## 사전 상태 계약 스냅샷 — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old`는 Eiffel, JML, Dafny, SPARK에서처럼 `old(expr)`을
통해 실행 후 상태와 실행 전 상태를 비교하는 사후 조건(postcondition)을 위한
표준 라이브러리 자료 구조 및 프레임 분석 검사기를 제공합니다.

:::note{title="모듈 이름이 contracts_old인 이유"}
`_old` 접미사는 함수 사후 조건의 **`old(expr)` 사전 상태 스냅샷 연산자**를
가리키며, 사용 중단(deprecation) 표식이 **아닙니다**. 이 모듈은 `ensures`
절이 호출 전 값을 참조하는 가변 함수를 위한 현행 핵심 모듈입니다.
:::

### 타입 및 연산 {#types-and-operations}

스냅샷은 `Map<Text, Text>`로, 사후 조건과 프레임은 `Set<Text>`로 뒷받침되므로
조회와 멤버십 검사는 **상각 O(1)** 시간에, 프레임 분석은 **O(|old_refs| + |modifies|)**
시간에 실행됩니다.

| 타입 | 생성자 및 함수 | 의미 |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | 위치 이름을 키로 하는 사전 상태 맵; 마지막 쓰기가 우선하며 `Maybe.None`(미추적)은 `Maybe.Some("")`(추적된 빈 문자열)과 구별됩니다 |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | `old(...)`에 의해 캡처된 위치에 대한 추상 참조 |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | `old(...)`로 읽힌 위치와 사후 상태에서 제약된 위치를 추적합니다 |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | 함수가 수정할 수 있도록 허용된 위치 집합을 선언합니다 |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | `locations_to_snapshot`, `unconstrained_modifications`(프레임에서 수정되지만 `old(...)`로 참조되지 않음), `redundant_old_refs`(프레임 밖에서 `old(...)`로 참조되어 사후 상태와 항등적으로 같음)를 보고합니다 |

### 예제: 가변 계약의 프레임 의무 검사하기 {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // 모델: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // 제약되지 않은 수정 위치를 추가하면 경고가 발생함
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## 표준 전술 라이브러리 — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics`는 Verum의 내장 증명 전술을 주제별 8개의 하위 모듈로
구성하고 이를 모두 공개적으로 다시 내보내므로, 단일 `mount core.proof.tactics.*;`로
전체 라이브러리를 스코프로 가져올 수 있습니다. 프로젝트 로컬 전술 정의는
임포트된 cog를 가리고, 임포트된 cog는 표준 라이브러리를 가립니다.

### 1. 기본 (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

방출(discharge) 사다리에서 가장 먼저 시도되는 SMT 없는 구조적 종결자입니다:

| 전술 | 동작 |
|---|---|
| `refl()` | 구문적 반사성(`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`)을 닫습니다. 단순화는 수행하지 않습니다 |
| `assumption()` | 가장 최근에 선언된 일치하는 지역 가설을 사용해 목표를 닫습니다 |
| `trivial()` | `first { refl; assumption; simp }`를 실행합니다 |
| `exact(term: Expr)` | 커널이 구조적으로 검사하는 명시적으로 제공된 증명 항으로 목표를 닫습니다 |
| `by_axiom(name: Text)` | 등록된 공리를 이름으로 찾아 적용하며 감사를 위해 프레임워크 출처를 보존합니다 |

### 2. 산술 (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

`first { ... }` 블록에서는 가장 비용이 적은 것(`norm_num` / `omega`)부터 가장
비용이 큰 것(`nlinarith`) 순서로 산술 시도를 배치하십시오:

| 전술 | 단편(Fragment) |
|---|---|
| `norm_num()` | 상수 리터럴 정규화 (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | 상수 스케일링을 포함한 `Int` 위의 한정자 없는 선형 정수 산술(LIA) |
| `linarith()` | `Float` / `Real` 위의 선형 실수/유리수 산술(LRA) |
| `nlinarith()` | 정수 및 실수 위의 비선형 다항식 산술 |
| `ring()` | 가환환 다항식 정규화 (순수 환 항등식에서는 비선형 SMT보다 빠름) |
| `field()` | 나눗셈을 허용하는 체 정규화; `denominator != 0` 부가 조건 방출 |

### 3. 논리 (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| 전술 | 동작 |
|---|---|
| `intro()` / `intro_as(name: Text)` | 함의 전건(`P -> Q`) 또는 전칭 바인더(`forall x: T. P(x)`) 도입 |
| `split()` | 연언 목표 `P && Q`를 하위 목표 `P`와 `Q`로 분할 |
| `left()` / `right()` | 선언 목표 `P \|\| Q`의 왼쪽 또는 오른쪽 분기로 확정 |
| `witness(term: Expr)` | 존재 목표 `exists x: T. P(x)`에 대한 증거 `t` 제공 |
| `auto()` | 기본 주력 전술: `trivial` → `simp` → `intro` → 구조적 연결사 → `smt` 폴백 |
| `smt()` | 기능(capability) 기반 라우팅 SMT 솔버 디스패치 |
| `blast()` | 여러 전술에 걸친 병렬 포트폴리오 탐색 (첫 번째 성공 채택) |
| `by_contradiction()` | 고전적 귀류법 (목표를 부정하고 `False` 도출) |

### 4. 구조적 (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Verum 귀납적 합 타입(`type T is A | B(...)`)으로부터 도출된 귀납법 및 경우
분할 원리를 사용합니다:

| 전술 | 동작 |
|---|---|
| `induction(var: Hypothesis)` | `var`에 대한 구조적 귀납법으로, 재귀 위치에 대한 귀납 가설과 함께 생성자당 하나의 하위 목표를 엽니다 |
| `induction_on(measure: Expr)` | 감소하는 측도 `m: T -> Nat`에 대한 정초(well-founded) 귀납법 |
| `destruct(var: Hypothesis)` | 새로운 페이로드 이름을 사용하는 `var`의 배리언트에 대한 비귀납적 경우 분할 |
| `destruct_as(var: Hypothesis, names: List<Text>)` | 각 생성자 페이로드에 명시적으로 이름을 부여하는 경우 분할 |
| `case(prop: Expr)` | 명제에 대한 고전적 경우 분할 (`P` 및 `¬P`) |
| `cases(var: Hypothesis)` | `destruct` 후 모든 분기를 `trivial` / `auto`로 닫는 축약형 |

### 5. 재작성 (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| 전술 | 동작 |
|---|---|
| `simp()` | 고정점(fixpoint)에 도달할 때까지 활성 단순화 집합으로 정규화 |
| `simp_with(lemmas: List<Expr>)` | 명시적 보조정리 목록으로 제한하여 단순화기 실행 |
| `rewrite(eq: Expr)` | `eq: a == b`가 주어졌을 때 `a`의 출현을 `b`로 재작성 |
| `rewrite_reverse(eq: Expr)` | `eq: a == b`가 주어졌을 때 `b`의 출현을 `a`로 재작성 |
| `unfold(name: Text)` / `fold(name: Text)` | `@logic` 어노테이션이 붙은 정의를 펼치거나 다시 접음 |
| `change(new_goal: Expr)` | 목표를 정의적으로 동등한(definitionally equal) 표현식으로 교체 |
| `symm()` | `a == b`를 `b == a`로 뒤집음 |
| `trans(mid: Expr)` | `a == c`를 `a == mid`와 `mid == c`로 분할 |
| `congr()` | 일치하는 헤드 심볼에 대한 합동성 (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. 조합기 (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| 전술 | 표면 / 프로그래밍 방식 시맨틱 |
|---|---|
| `skip()` / `fail()` | 모노이드 항등원: `skip`은 상태를 변경하지 않고 성공하며, `fail`은 항상 실패합니다 |
| `seq(first: Tactic, then: Tactic)` | `first`가 생성한 모든 하위 목표에 대해 `then`을 실행하는 순차 합성 (`first; then`) |
| `orelse(primary: Tactic, fallback: Tactic)` | `primary`를 시도하고 실패 시 `fallback` 실행 (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | 최선 노력 `try { body }` (`body \| skip`과 동등) |
| `repeat_n(count: Int, body: Tactic)` | 최대 `count`단계까지의 유계 반복 (실패하거나 목표가 변하지 않으면 중지) |
| `repeat_until_done(body: Tactic)` | 목표가 더 이상 변하지 않을 때 자동으로 중지하는 무계(unbounded) 반복 |
| `first_of(alternatives: List<Tactic>)` | 대안들을 순서대로 시도하고 첫 번째 성공을 유지합니다 |
| `all_goals(body: Tactic)` | 열려 있는 모든 하위 목표에 `body`를 독립적으로 적용하며, 하나라도 실패하면 실패합니다 |
| `focus(index: Int, body: Tactic)` | `index`번째 하위 목표로 실행을 제한합니다 |
| `case_focus(label: Text, body: Tactic)` | `intro_as` 또는 `case`로 도입된 이름 있는 하위 목표에 집중합니다 |
| `per_goal_split(branches: List<Tactic>)` | `branches`를 열린 하위 목표에 일대일로 분배합니다 (개수 불일치 시 실패) |
| `solve(body: Tactic)` | 완전 방출 가드: `body`를 실행하고 열린 목표가 남으면 실패합니다 |

전술 단순화기가 강제하는 조합기 대수 법칙:

- `skip ; t ≡ t` 및 `t ; skip ≡ t` (순차 합성의 좌/우 항등원)
- `(t ; u) ; v ≡ t ; (u ; v)` (결합 법칙)
- `fail | t ≡ t` 및 `t | fail ≡ t` (선택 합성의 좌/우 항등원)
- `repeat_n(0, t) ≡ skip` 및 `repeat_n(1, t) ≡ t`
- 열린 목표가 남아 있을 때마다 `solve { skip } ≡ fail`

### 7. 순방향 추론 (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| 전술 | 동작 |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | `proof`를 통해 중간 사실 `ty`를 증명하고 지역 가설 컨텍스트에 `name`으로 바인딩합니다 |
| `apply_with(lemma_name: Text, args: List<Expr>)` | 선언 순서대로 명시적 타입/항 인스턴스화 인자를 사용하여 보조정리를 적용합니다 |

### 8. 전술 메타 프리미티브 (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| 전술 | 동작 |
|---|---|
| `quote(body: Tactic)` | 전술 표현식을 조작 가능한 핸들로 지연시킵니다 |
| `unquote(handle: Tactic)` | 인용된 전술 핸들을 실행합니다 (구조적 왕복 법칙 `unquote(quote(t)) ≡ t` 충족) |
| `goal_intro()` | 형태 기반 디스패치를 위해 현재 목표 표현식의 불변 값 스냅샷을 캡처합니다 |
| `hypotheses_intro()` | 현재 지역 가설 목록의 값 스냅샷을 캡처합니다 |

### 예제: 순방향 연쇄와 방출 가드 결합하기 {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## 커널 브리지 — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge`는 `crates/verum_kernel/`의 알고리즘적 커널
디스패처와 짝을 이루는 `@framework` 공리 선언을 노출합니다(`verum audit --kernel-intrinsics`
및 `verum audit --kernel-discharged-axioms`로 검사 가능).

:::warning{title="신뢰 경계"}
`core.proof.kernel_bridge`의 모든 선언은 독립형 Verum 증명 본문이 아닌
`@framework` 공리입니다. 브리지 공리를 인용하면 감사 그래프에 해당 Rust 커널
모듈에 대한 의존성이 기록되며, 구체적인 시맨틱 모델을 구성하거나 독립적인
정리 전제를 방출하지는 않습니다.
:::

### K-Refine 선행 조건 별칭 {#k-refine-precondition-aliases}

네 개의 정제 타입 별칭은 커널 디스패처의 선행 조건을 인자 타입으로 직접
끌어올려, 잘못된 호출이 디스패처에 도달하기 전에 커널의 `K-Refine` 규칙에
따라 타입 생성 시점에 실패하도록 합니다:

| 별칭 | 정의 | 역할 |
|---|---|---|
| `StrictPos` | `Int{> 0}` | 비어 있지 않은 다이어그램 크기, 파이버 개수 및 증거 레벨 개수 |
| `NonNegInt` | `Int{>= 0}` | 음이 아닌 서수 레벨, 절단 인덱스 및 우주 인덱스 |
| `CatLevelGte1` | `Int{>= 1}` | $(\infty, 1)$-범주 이상 레벨 (예: straightening, epi-mono 분해) |
| `True` | `Bool{== true}` | 필수 불리언 선행 조건 증거 (Giraud 공리, Pronk BF1–BF5, SAFT 조건) |

### 엄격한 매개변수화 브리지 {#strict-parameterised-bridges}

| 공리 | 매개변수 | 기반 커널 루틴 |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | `identity_is_equivalence` 커널 규칙 |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### 무인자 커널 브리지 {#zero-argument-kernel-bridges}

| 계열 | 공리 |
|---|---|
| 요네다 및 칸 확장 | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| 올다발(Fibration) 및 straightening | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| 수반 및 반사 부분범주 | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| 동치, 극한 및 절단 | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| 분해, 분수 및 토포스 | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| 기초, 전술 및 감사 게이트 | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## 적합성 상태 {#conformance-status}

| 하위 모듈 | 상태 | 적합성 스위트 및 비고 |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — `GoalHash`, `ProofCertificate`, `ProofBundle` add/lookup/remove/clear/idempotence |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` 및 `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — 사전 상태 `ContractsSnapshot`(`None` 대 `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame`, 및 `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | 8개 표준 전술 하위 모듈 |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — K-Refine 캐리어 별칭(`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); `@framework` 커널 브리지 공리는 별도입니다 |

## 함께 보기 {#see-also}

- **[검증 → 정제 반영](/ko/docs/verification/refinement-reflection)** — `@logic` 반영 사용자 가이드.
- **[검증 → 증명](/ko/docs/verification/proofs)** — 증명 인증서를 생성하는 정리 및 보조정리 문법.
- **[검증 → 전술 DSL](/ko/docs/verification/tactic-dsl)** — 사용자 정의 전술 및 조합기 작성.
- **[검증 → 계약](/ko/docs/verification/contracts)** — `requires`, `ensures` 및 `old(...)` 사후 조건.
- **[검증 → 신뢰 커널](/ko/docs/verification/trusted-kernel)** — 네이티브 증명 검사기 아키텍처.
- **[아키텍처 → SMT 통합](/ko/docs/architecture/smt-integration)** — 솔버가 반영된 공리와 인증서를 소비하는 방식.
- **[아키텍처 → VBC 바이트코드](/ko/docs/architecture/vbc-bytecode)** — VBC 아카이브의 `proof_certificates` 섹션.
- **[표준 라이브러리 → verify](/ko/docs/stdlib/verify)** — 검증 수준, 시도 정책, 인증서 및 건전성 인벤토리.
- **[표준 라이브러리 → meta](/ko/docs/stdlib/meta)** — `core.meta.tactic` 및 컴파일 타임 메타프로그래밍.
