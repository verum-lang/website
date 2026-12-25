---
sidebar_position: 2
title: "증명 (proof)"
description: "증명 수반 코드(Proof-carrying code) 번들과 정제 반영(refinement reflection) — 모든 공개 타입 안내."
status: regression-only
locale: "ko"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/ko/docs/stdlib/proof"
---

# `core.proof` — 증명 인프라 {#core-proof-proof-infrastructure}

증명 번들 저장, 정제 반영(refinement reflection), 택틱(tactic) 조합기,
그리고 증명 커널 브리징을 위한 런타임 지원 모듈입니다. 이 컨테이너들은
아티팩트를 보관하는 역할을 하며, 번들을 구성하거나 `@verify(certified)`를
부착하는 것 자체가 논리적 수용을 의미하지는 않습니다. 이식 가능한 검사기와
범위 지정 소스 정교화기(scoped source elaborator)는 이러한 런타임
전달체(carrier)와 분리되어 있습니다. 자세한 내용은
[검증 프로필](../verification/knowledge-systems.md)을 참고하십시오.

라이브러리의 구형 `core.verify.kernel_v0` 모델 역시 네이티브 검사기와는
별개입니다. 이 모델의 미완성 대입/축약 루틴을 프로덕션 커널의 검증된
구현이나 건전성(soundness) 증명으로 해석해서는 안 됩니다.

| 파일 | 포함된 내용 |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, 번들 연산 |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, SMT-LIB 검증 및 렌더링 |
| `kernel_bridge.vr` | AST에서 커널 증명 항으로의 변환 프리미티브 |
| `tactics/` | 택틱 조합기, 기본 택틱, 사용자 정의 택틱 등록 |
| `contracts_old.vr` | 스냅샷 `old(...)` 계약 도우미 |

---

## 증명 수반 코드 — `pcc.vr` {#proof-carrying-code-pcc-vr}

Necula 방식의 증명 번들입니다. VBC(Verum 바이트코드) 모듈은 컴파일 과정에서
해소된 SMT 목표(goal)에 대한 인증서를 함께 실어 나를 수 있으므로, 하위
소비자는 전체 컴파일러를 호출하지 않고도 증명을 다시 검증할 수 있습니다.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SMT-LIB 목표의 SHA-256

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // 렌더링된 SMT-LIB 목표
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // 솔버 네이티브 증명 항 (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

실행 통계는 번들 자체의 `b.metadata.certificate_count`와
`b.metadata.total_duration_ms`를 통해 확인할 수 있습니다.
`empty_bundle`은 이를 0으로 초기화하며, `bundle_add`는 목표 해시 충돌 시
멱등적으로 동작하여(이전 항목을 교체하고 `certificate_count`를 중복 증가시키지
않은 채 차이만큼만 `total_duration_ms`를 조정함) 통계를 갱신합니다.
`bundle_remove`는 해당 다이제스트가 존재할 때 두 값을 모두 감소시키며,
`bundle_clear`는 `compiler_version`과 `source_path`를 유지한 채 모든 항목을
초기화합니다. `GoalHash`와 `ProofCertificate`는 `PartialEq`, `Eq`,
`Display`, `Debug`를 구현하며(`GoalHash`는 `Hash`와 `Clone`도 구현합니다),
두 번들을 합치려면 두 번째 번들의 `certificates` 맵 항목에 대해
`bundle_add`를 접기(fold) 연산으로 적용하면 됩니다.

### 예제 {#example}

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### VBC에 임베딩하기 {#embedding-into-vbc}

`@verify(certified)`가 적용되면 `verum_vbc`는 `ProofBundle`을 VBC
아카이브의 `proof_certificates` 섹션에 직렬화합니다. 소비자는 다음 중
하나를 선택할 수 있습니다.

- 인증서를 **신뢰**하고 검증을 건너뜁니다.
- `cert.goal_text`와 `cert.proof_object`를 지정된 `solver`에 다시 입력하여
  오프라인으로 **재검증**합니다.
- 번들이 누락되었거나 유효하지 않으면 **거부**합니다.

---

## 정제 반영 — `reflection.vr` {#refinement-reflection-reflection-vr}

사용자가 정의한 순수 술어(predicate)가 SMT 솔버에 정의로 나타날 수 있도록
합니다. **건전성 게이트(soundness gate)**는 순수하고, 단일 표현식이며,
닫힌(closed) 함수만 반영 가능하도록 강제하며, 나머지는 컴파일러에 의해
미해석(uninterpreted) 상태로 남습니다.

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

`try_reflected_fn`은 매개변수와 정렬(sort)의 길이 일치를 검증하고 안전하지
않은 SMT-LIB 식별자나 정렬을 거부합니다(신뢰할 수 없는 입력에서 패닉을
일으키는 대신 `Maybe.None`을 반환합니다).

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

함수는 세 조건이 모두 참일 때만 반영 가능합니다. 대표적인 실패 사유는
IO 호출, 감소 척도(decreases measure) 없는 비구조적 재귀, 환경으로부터
캡처된 자유 변수입니다.

### SMT-LIB 렌더링 {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl`은 미해석 함수 선언인 `(declare-fun NAME (S₁ … Sₙ) S)`를
  생성합니다.
- `to_smtlib_axiom`은 `(assert (forall ((x₁ S₁) … (xₙ Sₙ)) (= (NAME x₁ … xₙ) BODY)))`를
  생성하며, 영항(nullary) 함수의 경우 `(assert (= (NAME) BODY))`를 생성합니다.
  재귀 정의 대신 보편 정량 등식을 사용하므로, 솔버는 `define-fun-rec` 지원
  없이도 1차 논리 단편(first-order fragment) 내에 머무를 수 있습니다.

### 예제 {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// 컴파일러가 동등한 ReflectedFunction을 생성합니다:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// 솔버가 실제로 보는 형태는 공리(axiom) 형태입니다:
let ax = to_smtlib_axiom(r);
```

이제 `Sorted<Int> is List<Int> { is_sorted(self) }`를 정제 타입으로 사용할 수
있으며, `is_sorted`는 SMT 솔버가 필요에 따라 전개(unfold)할 수 있는 이름 붙은
술어가 됩니다.

---

## 상호 참조 {#cross-references}

- **[검증 → 정제 반영](/ko/docs/verification/refinement-reflection)** — 사용자 인터페이스.
- **[검증 → 증명](/ko/docs/verification/proofs)** — 이 인증서들을 생성하는 정리/보조정리 DSL.
- **[아키텍처 → SMT 통합](/ko/docs/architecture/smt-integration)** — 솔버가 이 타입들을 소비하는 방식.
- **[아키텍처 → VBC 바이트코드](/ko/docs/architecture/vbc-bytecode)** — VBC 아카이브의 `proof_certificates` 섹션.
