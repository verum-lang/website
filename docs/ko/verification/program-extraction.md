---
sidebar_position: 14
title: "프로그램 추출"
description: "realize=를 통한 네이티브 바인딩 래퍼와 함께 구성적 증명을 실행 가능한 코드(Verum / OCaml / Lean / Coq)로 커리-하워드 리프팅합니다."
locale: "ko"
canonicalId: "verification/program-extraction"
canonicalSha256: "2464196067b288f7"
slug: "/ko/docs/verification/program-extraction"
---

# 프로그램 추출 {#program-extraction}

`verum extract`는 프로젝트 내의 모든 `@extract` / `@extract_witness` /
`@extract_contract` 마커를 순회하여 표시된 각 선언의 **계산적 내용(computational content)**을
실행 가능한 대상 언어 코드로 방출합니다. 이는 `verum export`(`typed-ir`과 `owl2-fs`를
내보내며, 외부 증명 보조기 인증서 형식은 종료 코드 `106`으로 거부함;
[증명 내보내기](./proof-export.md) 참조)의 운영상 보완 기능입니다.

## 빠른 시작 {#quick-start}

런타임에 증명 의무가 소거되는 정형 검증된 순수 함수로부터 실행 가능한 코드를 직접 추출해 보겠습니다:

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. 이론적 토대 — 커리-하워드 대응 {#1-theoretical-underpinning-the-curry-howard-correspondence}

*증명*과 *프로그램*을 동일시하는 타입 이론의 기초적 원리가 추출을 가능하게 합니다:

```text
                  논리 측                       계산 측
      ----------------------------       ------------------------------
      명제                A              타입                      A
      A의 증명            a : A          타입 A의 항               a : A
      함의                A → B          함수 타입                 A → B
      연언                A ∧ B          곱 타입                   A × B
      선언                A ∨ B          합 타입                   A + B
      전칭 한정자         ∀ x:A. P(x)    의존 함수            Π x:A. P(x)
      존재 한정자         ∃ x:A. P(x)    의존 쌍              Σ x:A. P(x)
      부정                ¬A             ⊥로의 함수                A → Empty
      동치 (HoTT)         a = b          경로 타입                 Path<A>(a,b)
      정제                {x:A | P(x)}   Bool 위의 시그마          Σ x:A. P(x)
```

따라서 `∀x. ∃y. P(x, y)`의 증명은 임의의 `x`가 주어졌을 때 `y`와 `P(x, y)`가 성립한다는 증거를
모두 생성하는 함수입니다. 여기서 *계산적 내용*은 함수 `λ x → y` 자체이며,
나머지는 모두 검증기의 증거입니다.

`verum extract`는 방출되는 헤더 주석에 추출 종류(`@extract` / `@extract_witness` /
`@extract_contract`)를 태그하고, 선택한 대상 언어용 스캐폴드를 방출합니다.
(현재 방출기에서는 세 마커 모두 동일한 `emit_scaffold` 본문 로어링을 사용하며,
`@extract_contract`에 대한 런타임 계약 단언문을 합성하거나 `@extract_witness`에
대한 증명 본문을 추출하지 않습니다.)

### 실무에서 이것이 중요한 이유 {#why-this-matters-in-practice}

- 프로덕션에 배포되는 코드는 Verum의 검증기에서 *이미 정확성이 증명된* 코드입니다.
  추출은 별도의 증명 단계가 아니라 검증된 항을 실행 가능한 표면으로 투영하는 것입니다.
- 추출된 코드는 런타임에 Verum에 의존하지 않습니다. OCaml / Lean / Coq을 컴파일하거나
  Verum을 직접 실행하는 모든 환경에 배포할 수 있습니다.
- 버그 표면이 *로어러(lowerer)*, *대상 컴파일러*, 그리고 *런타임*으로 축소되며,
  이들 중 어느 것도 증명 TCB(신뢰 컴퓨팅 기반)에 포함되지 않습니다.

## 2. 세 가지 추출 모드 {#2-the-three-extraction-modes}

| 마커 | 방출되는 내용 | 전형적인 용도 |
|--------|-------------------|-------------|
| `@extract` | 선언 본문 (로어링된 순수 코어 또는 스캐폴드) | 검증된 사전/사후 조건을 갖춘 구체적 알고리즘 |
| `@extract_witness` | 선언 명제 표현식 (헤더에 `@extract_witness`로 태그됨) | 구성적 존재 명세 |
| `@extract_contract` | 헤더에 `@extract_contract`로 태그된 선언 본문 (런타임 계약 단언문 합성은 아직 방출되지 않음) | 계약 보존용으로 표시된 경계 선언 |

각 마커는 다음을 인자로 받습니다:

- 선택적 위치 인자 **대상(target)**: `verum`(기본값), `ocaml`,
  `lean`, 또는 `coq`.
- 본문을 합성하는 대신 직접 작성한 네이티브 함수에 위임하는
  선택적 **`realize="<fn_name>"`** 키워드.

단일 선언에 여러 `@extract` 마커를 붙일 수 있으며, 모든 대상은 단일 평면 출력
디렉터리(`extracted/<decl>.<ext>`)에 기록됩니다.

### 2.1 `@extract` — 전체 본문 추출 {#2-1-extract-full-body-extraction}

함수나 정리에 실행 가능한 코드로 얻고자 하는 의미 있는 계산적 내용이 있을 때 사용합니다:

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

`verum extract` 실행 후 `extracted/factorial.vr`은 Verum 대상 스캐폴드를 방출합니다.
비-Verum 대상(`ocaml`, `lean`, `coq`)의 경우, 현재 `emit_scaffold`는 매개변수 목록이나
반환 타입을 로어링하지 않고 0-인자 유닛 스캐폴드(`let factorial () = …`,
`def factorial : Unit := …`, `Definition factorial := … .`)를 방출하므로,
매개변수가 있는 선언은 `dune`, `lake`, 또는 `coqc`에서 컴파일하기 전에 매개변수를
연결해야 합니다.

### 2.2 `@extract_witness` — 증인 전용 추출 {#2-2-extractwitness-witness-only-extraction}

구성적 정리에 증인 추출을 표시할 때 사용합니다. 현재 방출기에서는 `collect_extract_requests`가
`proof` 본문으로부터 실행 가능한 증인을 합성하는 대신 정리의 `proposition` 표현식을
`@extract_witness`로 태그된 0-인자 스캐폴드로 로어링합니다:

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

### 2.3 `@extract_contract` — 계약 보존 추출 {#2-3-extractcontract-contract-preserving-extraction}

정제 조건이 FFI 또는 타입 검증 수준이 낮은 경계에서 검사되도록 의도된 선언을 표시합니다:

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

현재 방출기(`emit_scaffold`)에서 `@extract_contract`는 파일 헤더 주석에 마커 종류를 기록하고
`@extract`와 동일하게 로어링된 본문 스캐폴드를 방출합니다 — 자동 런타임 단언문 삽입은 아직 생성되지 않습니다.

## 3. 대상 언어 및 대상별 규약 {#3-targets-and-per-target-conventions}

| 대상 | 확장자 | 주석 | 블록 구문 | 모듈 형태 |
|--------|-----------|---------|--------------|--------------|
| `verum` | `.vr` | `//` | `{ … }` | `verum check`로 재검사 |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

출력 경로의 기본값은 `<project>/extracted/<decl-name>.<ext>`이며,
`--output <dir>`로 재정의할 수 있습니다.

### 3.1 지원 범위 매트릭스 {#3-1-coverage-matrix}

OCaml / Lean / Coq 로어러는 *설계상 부분 지원(partial-coverage)* 방식입니다.
즉, 순수 함수형 코어는 관용적으로 변환하고 어휘 범위를 벗어나는 형태에 대해서는
메타데이터 주석 스캐폴드로 폴백합니다. `verum` 대상은 구조적(시그니처 + 본문 그대로)이며
`verum check`가 허용하는 모든 것을 지원합니다.

| 구문 | Verum | OCaml | Lean 4 | Coq |
|-----------|:-----:|:-----:|:------:|:---:|
| 리터럴 (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| 변수 / 경로 | ✓ | ✓ (맹글링됨) | ✓ | ✓ |
| 이항 연산 (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| 비교 (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| 비트 연산 (&, \|, ^, <<, >>) | ✓ | `land` / `lor` / 등 | `&&&` / `\|\|\|` | ✗ (접두사만 지원) |
| 논리 연산 && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| 연결 `++` | ✓ | `@` | `++` | `++` |
| 단항 연산 `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| 함수 호출 | ✓ | ✓ | ✓ | ✓ |
| 메서드 호출 `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| 필드 접근 `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| 파이프라인 `\|>` | ✓ | ✓ (네이티브) | ✓ (네이티브) | `(f x)` (재작성) |
| 튜플 `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| 튜플 인덱스 `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| 인덱스 `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (기본값 필요) |
| Null 병합 `a ?? b` | ✓ | Option 매치 | `some` 매치 | `Some` 매치 |
| Match 표현식 | ✓ | ✓ | ✓ | ✓ |
| 클로저 `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Match 분기 가드 | ✓ | ✗ | ✗ | ✗ |
| `async` / `move` / 컨텍스트를 포함한 클로저 | ✓ | ✗ | ✗ | ✗ |
| `<T>`가 포함된 제네릭 메서드 | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| 가변성(Mutation), async, await | ✓ | ✗ | ✗ | ✗ |
| 레코드 패턴 / 슬라이스 / 범위 | ✓ | ✗ | ✗ | ✗ |

하위 형태가 지원되지 않으면 로어러는 `None`을 반환하고, 방출기는 수동 번역을 위해
원본 Verum 소스를 담은 메타데이터 주석으로 폴백합니다:

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

이를 통해 잘못된 코드를 조용히 방출하지 않으면서도 파일이 구조적으로 정형(스텁으로 컴파일 가능)을 유지하도록 합니다.

### 3.2 식별자 맹글링 {#3-2-identifier-mangling}

OCaml은 Verum보다 엄격한 식별자 규칙을 갖습니다:

- 영숫자 + 밑줄로 구성된 Verum 식별자는 OCaml에서도 이미 유효합니다.
- 숫자로 시작하는 Verum 이름 앞에는 `_`가 붙습니다 (예: `1foo` → `_1foo`).
- 사용자 정의 이름의 영숫자가 아닌 문자는 `_`로 매핑됩니다 (예: `plus.comm` → `plus_comm`).
- 최상위 OCaml 바인딩 이름(`mangle_ocaml_ident`)은 ASCII 대문자로 시작하는 이름 앞에
  `_`를 붙이고 첫 글자를 소문자로 변환하는 반면(예: `Foo` → `_foo`), 표현식 수준의
  `ocaml_lower::mangle_ident`는 대문자 배리언트 생성자를 보존합니다.

Lean과 Coq 방출기는 식별자를 맹글링하지 않습니다.

### 3.3 문자열 이스케이프 {#3-3-string-escaping}

각 대상의 따옴표 및 이스케이프 규약이 준수됩니다:

| 대상 | `"` | `\` | 줄바꿈 | 비ASCII |
|--------|-----|-----|---------|-----------|
| OCaml  | `\"` | `\\` | `\n` | 그대로 통과 (UTF-8) |
| Lean   | `\"` | `\\` | `\n` | 그대로 통과 (UTF-8) |
| Coq    | `""` | 그대로 통과 | 그대로 통과 | 그대로 통과 |

## 4. `realize="<fn_name>"` 지시어 {#4-the-realize-directive}

`realize=`는 본문 합성 경로를 단락(short-circuit)시킵니다. 증명 항을 로어링하는 대신,
방출기는 지정된 네이티브 함수에 위임하는 얇은 래퍼를 생성합니다. 검증된 표면 시그니처는
보존되며, 본문은 단일 위임 호출이 됩니다.

이는 경계에서 증명 검사된 타입을 잃지 않으면서도, 검증된 명세를 런타임 인트린식(intrinsic),
외부 시스템 콜 래퍼, 또는 직접 작성한 SIMD/어셈블리 프리미티브에 바인딩하는 표준 패턴입니다.

### 4.1 사용 시기 {#4-1-when-to-use-it}

- 증명이 다른 런타임(libc, OpenSSL, 하드웨어 인트린식)에 이미 존재하는 프리미티브의 *계약*을 포착할 때.
- Verum 본문이 의도된 런타임 경로가 아닌 플레이스홀더 또는 의사코드일 때.
- 검증기가 호출 지점에서 정제 조건을 강제하기를 원하지만, 실제 계산은 직접 튜닝된 구현을 실행해야 할 때.

### 4.2 대상별 래퍼 형태 {#4-2-per-target-wrapper-shapes}

| 대상 | 래퍼 |
|--------|---------|
| Verum  | `@extracted public fn name(...) { native_fn() }` |
| OCaml  | `let name () = native_fn ()` |
| Lean   | `def name : Unit := native_fn ()` |
| Coq    | `Definition name := native_fn tt.` |

### 4.3 실전 예제 — 네이티브 `realize` 바인딩 {#4-3-worked-example-x25519-binding}

```verum
// X25519 스칼라 곱셈 래퍼를 위한 `@extract(ocaml, realize = ...)` 바인딩 예시입니다
// (표준 라이브러리에서는 `core/security/ecc/x25519.vr`이 `@extract`가 아니라
// `@intrinsic("verum.x25519.scalar_mult")`를 통해 직접 바인딩합니다).
// `ocaml`을 명시적으로 전달하면 `.ml` 출력이 선택되며, 대상을 생략하면 기본값은
// `verum`(`.vr`)입니다.

@extract(ocaml, realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // 본문은 플레이스홀더입니다 — 추출 시점에 realize 바인딩이 대체합니다.
    // 검증기는 여전히 표면의 타입을 검사하므로, 호출자는 Verum 내 참조 포트 비용을
    // 지불하지 않고도 증명 검사된 시그니처를 얻습니다.
    ...
}
```

`verum extract` 실행 후 OCaml 출력은 다음과 같습니다:

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(ocaml)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

명시적 대상과 `realize=`를 결합할 수도 있습니다:

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 다중 대상, 단일 바인딩 {#4-4-multiple-targets-one-binding}

`@extract` 마커를 중첩하여 단일 realize 바인딩을 여러 대상 제품군으로 확장할 수 있습니다:

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. CLI 워크플로 — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| 인자 | 의미 |
|----------|---------|
| (인자 없음) | 매니페스트 디렉터리 아래의 모든 `.vr` 순회 |
| `<file.vr>` | 지정된 파일만 스캔 |
| `--output <dir>` | `<dir>/`에 기록 (기본값 `extracted/`) |

종료 코드:

- `0` — 끝까지 실행 완료 (마커를 찾지 못한 경우나 파싱할 수 없는 개별 파일이 `skipped`로 집계된 경우 포함).
- 0이 아닌 값 — IO 오류 또는 심각한 CLI 인자 오류.

`discover_vr_files`는 `walkdir::WalkDir`을 통해 프로젝트 트리를 순회하며
(정렬되지 않은 파일시스템 순서) 추출된 선언마다 하나의 파일을 `<output>/<decl>.<ext>`에 기록합니다.

## 6. 감사 추적과 신뢰 경계 {#6-audit-trail-and-trusted-boundary}

방출되는 모든 파일에는 다음을 명시하는 헤더가 포함됩니다:

1. 추출 종류 (`@extract` / `@extract_witness` / `@extract_contract`).
2. 대상 언어.
3. 선언이 유래한 소스 `.vr` 파일.
4. `realize=` 바인딩 적용 여부 및 바인딩된 네이티브 함수 이름.
5. 본문 로어링 성공 여부 또는 메타데이터 주석 스캐폴드 폴백 여부.

이 다섯 줄은 안정적이고 기계 판독이 가능하며, 하위 감사자가 `grep`으로 검색할 수 있도록 설계되었습니다:

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

Realize 바인딩은 신뢰 경계의 일부입니다. 검증기는 네이티브 구현이 아니라 *표면*을 증명했습니다.
공급망 감사에서 이를 명시적으로 추적하십시오.

## 7. 비교 — extract 대 export {#7-comparison-extract-vs-export}

| 기준 | `verum extract` | `verum export` |
|------|-----------------|----------------|
| 출력 | 실행 가능한 코드 / 스캐폴드 | 버전이 지정된 타입화 IR (`typed-ir`) 또는 OWL 2 함수형 구문 온톨로지 (`owl2-fs`) |
| 기본 대상 | Verum (재검사 가능) | 없음 (`--to` 필수 전달) |
| 지원 대상 | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs` (외부 증명 보조기 형식 `dedukti`, `coq`, `lean`, `agda`, `metamath`는 기록 전에 종료 코드 `106`으로 거부됨) |
| 선언별 드라이버 | `@extract*` 타입 어트리뷰트 | 단일 검사된 파일 (`typed-ir`) 또는 프로젝트 `@owl2_*` 어트리뷰트 (`owl2-fs`) |
| 기본 출력 경로 | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) 또는 `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| `realize=` 지원 | 예 | 아니오 |

검증된 선언으로부터 파생된 **실행 가능한 코드**가 필요할 때는 `verum extract`를
사용하십시오. 타입화 AST나 OWL 2 온톨로지 아티팩트에는 `verum export --to typed-ir`
또는 `--to owl2-fs`를 사용하고, 검증된 네이티브 증명 인증서(`verum-native/1` / `.vproof`)에
대해서는 [증명 내보내기](./proof-export.md)와
[네이티브 증명 리플레이](../tooling/native-proof-replay.md)를 참조하십시오.

## 8. 일반적인 패턴과 레시피 {#8-common-patterns-and-recipes}

### 8.1 다중 대상 추출 {#8-1-multi-target-extraction}

`@extract` 마커를 중첩하여 동일한 검증된 정의를 여러 대상 언어로 방출합니다:

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

CI 파이프라인(비-Verum 유닛 스캐폴드에 매개변수 시그니처를 연결한 후):

```bash
verum extract --output build/extracted
verum check build/extracted/safe_div.vr
```

### 8.2 `@extract_contract`로 FFI 내보내기 표시 {#82-refinement-preserving-ffi-export}

하위 검토 및 도구가 정제 조건이 계약을 포함하고 있음을 알 수 있도록 경계 선언에
`@extract_contract` 태그를 붙이십시오(현재 `emit_scaffold`는 아직 런타임 단언문을
합성하지 않고 헤더 주석에 `@extract_contract`만 기록한다는 점에 유의하십시오):

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

### 8.3 검증된 명세, 직접 튜닝된 구현 {#8-3-verified-spec-hand-tuned-implementation}

증명 검사된 시그니처를 잃지 않으면서 검증된 표면을 직접 튜닝된 루틴에 고정합니다:

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // Verum 본문은 사후 조건을 증명하며, realize 바인딩은
    // 런타임 호출을 SIMD 프리미티브로 라우팅합니다.
    ...
}
```

### 8.4 선택적 추출 {#8-4-selective-extraction}

단일 파일만 순회합니다:

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

전체 프로젝트 순회가 과도한 긴밀한 내부 CI 루프에 유용합니다.

## 9. 흔한 함정 {#9-common-pitfalls}

- **로어러 폴백은 실패가 아닙니다.** OCaml/Lean/Coq 출력의 메타데이터 주석 스캐폴드는
  해당 구문이 부분 지원 하위 집합을 벗어났음을 의미하며, 검증된 Verum 소스는 주석에 보존됩니다.
  수동으로 번역하거나 Verum 대상을 유지하십시오.
- **`realize=`는 본문 로어링을 완전히 건너뜁니다.** `realize="..."`를 설정하면
  본문은 무조건 위임 래퍼로 대체되며 로어러는 전혀 참조되지 않습니다.
  명시적으로 바인딩을 *원할 때*에만 사용하십시오.
- **대상 구문은 문자 그대로의 Verum이 아니라 대상 언어의 관용적 표현입니다.**
  `Eq`는 OCaml에서 `=`, Lean에서 `==`(결정 가능한 런타임 동치), Coq에서 `=?`(mathcomp Bool 동치)로 로어링됩니다.
  특정 표면에 의존하기 전에 §3.1의 지원 범위 표를 읽으십시오.
- **맹글링된 식별자 (OCaml 전용).** 최상위 OCaml 출력은 `plus.comm`을 `plus_comm`으로,
  대문자로 시작하는 `Foo`를 `_foo`로 맹글링합니다. Lean과 Coq 방출기는 Verum 식별자
  이름을 맹글링 없이 그대로 보존합니다.
- **Match 가드는 폴백됩니다.** `when` 가드가 있는 `match` 분기는 로어러에서 `None`을 반환합니다(우아한 폴백).
  부분 로어러가 처리할 수 있도록 본문 내부에서 중첩된 `if`로 재구성하십시오.

## 10. 참고 항목 {#10-see-also}

- **[레퍼런스 → 어트리뷰트 레지스트리](/ko/docs/reference/attribute-registry#program-extraction)** — 전체 어트리뷰트 표.
- **[레퍼런스 → CLI 명령](/ko/docs/reference/cli-commands#verum-extract-file-output-dir)** — 플래그 레퍼런스.
- **[검증 → 증명 내보내기](/ko/docs/verification/proof-export)** — (프로그램 내용이 아닌) *증명 인증서* 내보내기.
- **[검증 → CLI 워크플로](/ko/docs/verification/cli-workflow)** — 전체 검증 CLI 인터페이스.
- **[언어 → 어트리뷰트](/ko/docs/language/attributes)** — 어트리뷰트 사용 수준 가이드.
