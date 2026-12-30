---
sidebar_position: 3
title: "텍스트 (text)"
description: "Text, Char, 포맷 문자열, 정규 표현식, 태그 리터럴, 대소문자 폴딩, TextBuilder, 수치 텍스트 표현."
status: partial
status_detail: "Text 및 문자 API는 인터프리터와 네이티브 백엔드에서 부분적인 지원 범위를 갖습니다. 지원되는 모듈 범위에는 핵심 텍스트, 문자, 대소문자 폴딩, 빌더, 포매팅, 정규 표현식, 태그 리터럴, 바이트, 쓰기 시 복사(copy-on-write) 및 저장소가 포함됩니다. 수치 포매팅과 프로세스 공유 회귀 테스트 사례에는 여전히 제한 사항이 있습니다."
status_defects:
  - area: "텍스트"
    summary: "두 개의 고정 결함이 남아 있으며, 둘 다 여러 테스트가 하나의 프로세스를 공유할 때만 나타납니다. 즉, Less를 반환하는 비교를 통한 정렬과 포맷된 문자열을 생성하는 폴드(fold) 연산입니다. 두 경우 모두 단독 프로그램에서는 재현되지 않습니다."
  - area: "문자"
    summary: "대소문자를 구분하지 않는 ASCII 비교와 하나의 일반 범주(general-category) 분류에 대한 두 개의 조사 항목이 유지되고 있습니다."
  - area: "수치"
    summary: "decimal은 트리에서 가장 취약한 모듈입니다. 정수 수신자(receiver)에 대한 부정(negation) 연산이 디스패치되지 않으며, 그 하위 실패 사례들은 모두 이 문제에서 비롯됩니다. bigint는 완료되었습니다."
locale: "ko"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/ko/docs/stdlib/text"
---

# `core.text` — UTF-8 텍스트, Char, 포매팅, 정규 표현식 {#core-text-utf-8-text-char-formatting-regex}

> **상태 범례.** [표준 라이브러리 상태 배지 체계](/ko/docs/stdlib/overview#stdlib-status-badge-system)를 참고하십시오.
>
> `Text` 수신자는 표준 라이브러리에서 `Int` 다음으로 가장 많이 사용되는 타입이므로,
> `Text`의 결함은 전반적으로 광범위한 영향을 미칩니다. `core-tests/text/`에 위치한
> 적합성 테스트 스위트는 모든 공개 API 동작을 `@test`로, 모든 대수적 법칙을
> `@property`/전수 탐색으로, 모든 표준 라이브러리 간 통합을 `@test`로, 그리고 모든
> 활성 결함을 `@ignore` 처리된 회귀 테스트로 고정합니다. 결함이 해결되면 `@ignore`를
> 제거하는 즉시 해당 테스트가 통과해야 합니다.

`Text`는 Verum의 UTF-8 문자열 타입입니다. `&mut`를 통해 제자리에서(in-place)
변경할 수 있으며, 짧은 값에는 작은 문자열 저장소(small-string storage)를 사용합니다.
소스 필드는 `{ptr: &unsafe Byte, len: Int, cap: Int}`입니다. 런타임은 저장소
소유권도 함께 추적합니다. 용량(capacity) 값만으로는 할당자를 식별하거나 버퍼를
해제할 수 없습니다. 이러한 필드는 이식 가능한 외부 ABI를 정의하지 않습니다.

- **링 배치(`core/rings.toml`):** `text.text`, `text.char`, `text.binary64`(IEEE 754 10진수-binary64 파싱)는 **Ring 0(`primitive`)**에 위치하며, `Text`는 `core.prelude`에 의해 자동으로 다시 내보내집니다. `core.text` 엄브렐러와 `format`, `regex`, `builder`, `case_fold`, `tagged_literals`, `numeric`은 **Ring 2(`data`)**에 위치합니다.
- **마운트 경로:** `Text`는 마운트 없이 사용할 수 있습니다. 추가 도우미는 `core.text.{...}`, `core.text.prelude.*`, 또는 개별 하위 모듈(`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`)에서 마운트하십시오.

### 텍스트 API 선택하기 {#choosing-a-text-api}

| 요구 사항 | API / 하위 모듈 | 이유 |
|---|---|---|
| 일반 UTF-8 문자열 | `Text` (`core.prelude`) | `&mut` 제자리(in-place) 변경, 작은 문자열 저장소, 완전한 UTF-8 슬라이싱 및 이터레이터 |
| 루프 내 점진적 조립 | `TextBuilder` (`core.text.builder`) | 추가(append) 시 2차 재할당을 방지하는 사전 할당 버퍼 |
| 패턴 매칭 및 추출 | `Regex` (`core.text.regex`) | 순수 Verum 기반의 티어 비의존 정규 표현식 엔진 |
| 보간 및 사용자 정의 포매팅 | `f"..."` / `core.text.format` | 컴파일 타임 포맷 리터럴과 `Formatter`, 진법 변환, `Display`/`Debug` 헬퍼 |
| 대소문자를 구분하지 않는 ASCII 비교 | `core.text.case_fold` | SQLite 호환 ASCII `NOCASE` 폴딩 및 비교 |
| 임의 정밀도 수치 문자열 | `core.text.numeric.{bigint, decimal, rational}` | 정확한 정수(`BigInt`), 십진수(`Decimal`, `BigDecimal`) 및 유리수 |

## 빠른 시작 {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### 한눈에 보는 변환 {#text-conversions}

| 변환 방향 | 관용적 표현식 | 비고 |
|---|---|---|
| `Text` → `&Text` | `&s` (또는 `&"literal"`) | 제로 카피 대여; `&Text` 매개변수에 필요 |
| `Text` → `&[Byte]` | `s.as_bytes()` | 할당 없는 UTF-8 바이트 슬라이스 |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | UTF-8 유효성 검증 |
| 반복 연결 → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | 루프 내 2차 재할당 방지 |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | `Result`를 반환하는 검사된 파싱 |
| 임의 정밀도 정수 / 십진수 | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) 및 `Decimal` |

| 파일 | 포함된 내용 | 상태 |
|---|---|---|
| [`text.vr`](#text) | `Text` UTF-8 API, 이터레이터(`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` 분류, UTF-16 인코딩, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — 순수 Verum 엔진(`regex_engine.vr`) 기반 7가지 연산, 티어 비의존 | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | `validate_json` / `validate_sql` / `validate_uri` 런타임 검증기 | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (ASCII 전용 SQLite `NOCASE`) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — 점진적 문자열 생성 | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **stable / partial** (`BigInt`, `modular`, `Rational` stable; `Decimal`, `BigDecimal` partial) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

상태 어휘는 적합성 인벤토리(`core-tests/INVENTORY.md`)와 공유되며, 위 표와 [적합성 및 알려진 제한 사항](#conformance-defects)의 모든 모듈 행은 해당 적합성 스위트 폴더로 직접 연결됩니다:

| 상태 | 의미 |
|---|---|
| **complete** | **stable**이 요구하는 모든 조건에 더해, 적합성 인벤토리가 최고 등급을 위해 설정한 커버리지 기준을 충족합니다. 즉, 속성 테스트로 고정된 대수적 법칙, 검증된 표준 라이브러리 간 통합, 그리고 해당 모듈의 감사(audit) 결과 반영 또는 라우팅을 포함합니다. **stable** 모듈이 이러한 조건을 모두 충족하면 **complete**로 승격되며, 두 상태는 동의어가 아닙니다. |
| **stable** | 모든 공개 메서드가 적합성 테스트를 거쳤습니다. 대수적 법칙은 전수 테스트 또는 대규모 도메인 속성 테스트로 고정되어 있습니다. 표준 라이브러리 간 통합이 검증되었습니다. 인터프리터와 AOT가 모든 테스트에서 일치합니다. 프로덕션 환경에서 안전하게 의존할 수 있습니다. |
| **partial** | 공개 API의 일부가 적합성 테스트를 거쳤으며 안정적입니다. 나머지는 커버리지를 가로막는 특정 결함을 고정하기 위해 `regression_test.vr`에서 `@ignore` 처리된 테스트로 검증됩니다. 무시되지 않은 API 표면은 안전하며, 그 외의 모든 사항은 모듈별 "적합성 및 알려진 제한 사항" 아래에 문서화되어 있습니다. |
| **regression-only** | 모듈이 상위 표준 라이브러리 또는 언어 수준의 결함에 의해 차단되어 있습니다. 공개 API 테스트는 아직 통과하지 않으며, 버그 형태를 고정하기 위한 `@ignore` 처리된 회귀 테스트만 존재합니다. 승격될 때까지 프로덕션 사용을 피하십시오. |
| **undocumented** | 이 레퍼런스의 문서가 권위 있는 기준이지만, 해당 모듈은 아직 `core-tests/` 적합성 스위트를 통해 라우팅되지 않았습니다. 현재 페이지는 소스를 기반으로 한 최선의 스냅샷이며, 런타임 동작과 차이가 있을 수 있습니다. |
| **unverified** | 이 모듈에 대해 적합성 스위트가 실행되지 않았으므로, 해당 행의 어떠한 내용도 측정된 결과가 아닙니다. **undocumented**와 달리 이 모듈은 `core-tests/`에 라우팅되어 **있지만**, 실행 기록을 요구하는 활성성 검사(liveness check)가 도입된 이후 기록된 결과가 없습니다. |

`Text`는 다음 프로토콜을 구현합니다: `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr`(및 `Text`를 통한 모든 원시 타입에 대한 `FromStr`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### 생성 {#construction}

```verum
let s: Text = "hello";                 // 정적 리터럴 (cap = 0)
let s2 = Text.new();                   // 빈 텍스트
let s3 = Text.with_capacity(64);       // 사전 할당; len() == 0
let s4 = Text.try_with_capacity(1024); // 실패 가능한(fallible) 대응 메서드
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // from_utf8의 별칭 (호환용 별칭)
let s6 = Text.from_utf8_lossy(bytes);  // 잘못된 UTF-8을 U+FFFD로 대체
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // 쌍을 이루지 않은 서로게이트를 U+FFFD로 대체
let s9 = Text.from_char('A');          // 단일 문자 Text
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // 포맷 리터럴
```

### 길이 및 용량 {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()`은 내장된 NUL 바이트를 포함하여 초기화된 UTF-8 바이트 수를 셉니다.
`char_count()`는 유니코드 스칼라 값의 수를 셉니다. `as_bytes()`는 초기화된
바이트를 빌립니다. 여유 용량과 후행 NUL 종단 문자는 해당 뷰의 범위 밖에 있습니다.

#### 용량 추적 {#capacity-tracking}

`capacity()`는 현재 저장소가 보관할 수 있는 바이트 수입니다. 고정 텍스트 값은
자신의 바이트 길이를 보고합니다. `Text.with_capacity(n)`은 `n`이 양수일 때
최소 `n`바이트를 수용할 수 있는 빈 텍스트를 생성합니다. 양수가 아닌 요청은
용량이 0인 빈 텍스트를 생성합니다.

예약된 용량을 초과하여 추가하면 동일한 텍스트 값이 커집니다. 예를 들어
`Text.with_capacity(1)`에 `a`와 `b`에 해당하는 바이트를 푸시하면 해당 값은
바이트 길이가 2인 `"ab"`가 됩니다.

`Text.try_with_capacity(n)`은 할당 실패를 `AllocError`로 보고합니다.
종단 문자를 추가할 때 오버플로가 발생하면 할당을 시도하기 전에
`AllocError.CapacityOverflow { requested: n }`를 반환합니다.
`Text.with_capacity(n)`은 할당 실패 시 패닉을 일으킵니다.

소유된 복사본은 초기화된 바이트를 보존합니다. 여유 용량은 해당 특정 버퍼에
속합니다. 복사본에 더 많은 바이트를 담을 공간이 필요하면 `reserve`를 사용하십시오.

네이티브 복사는 살아 있고 유효한 `Text` 레코드와 백킹 버퍼를 가정하며,
임의의 안전하지 않은 포인터를 검증하지는 않습니다. 소유된 지역 변수와
매개변수는 할당 연산이 제공하는 저장소 소유권과 함께 타입 지정 정리(typed cleanup)를
사용합니다. 소유된 지역 변수 및 레코드 필드에 대한 대입은 이전 저장소를 해제하며,
풀링된 리터럴 바이트는 공유 상태로 남습니다. 모든 컨테이너 및 예외 종료 경로에
걸친 완전한 회수는 아직 검증되지 않았습니다.
[소유된 값 복사](../language/references.md#copying-owned-values)를 참고하십시오.

### 인덱싱 (바이트 및 문자 기반) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // 원시 바이트
s.char_at(byte_idx)  -> Maybe<Char>            // byte_idx에서 시작하는 문자
s.nth_char(n)        -> Maybe<Char>            // n번째 유니코드 스칼라
s.byte_index_of_char(n) -> Maybe<Int>          // n번째 문자의 바이트 오프셋
s.is_char_boundary(idx) -> Bool                // 안전한 바이트 분할 지점 여부
```

`Text`는 문자 인덱싱을 지원하지 **않습니다** — UTF-8 위에서 `s[i]`는 모호하므로
의도적으로 제공되지 않습니다.

### 순회 {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> ('\n' 기준 분할)
s.matches(pat)    -> TextMatches       // Iterator<Text>       — 아래 참고
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — 아래 참고
s.to_chars()     -> List<Char>     // 리스트로 수집하는 단축 메서드, 구체화됨(MATERIALISED)
```

반환되는 리스트에는 소스 순서대로 유니코드 스칼라 값당 하나의 요소가 들어 있습니다. 예를 들어 `"Aλ🙂".to_chars()`는 `['A', 'λ', '🙂']`를 생성합니다. 빈 텍스트는 빈 리스트를 생성합니다.

:::danger{title="Tier 0에서 matches와 match_indices가 빈 결과를 반환합니다"}
확인된 사항이며, 충돌이 아니라 잘못된 결과를 반환합니다:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // 0번 실행됨
```

이터레이터를 수동으로 구동해 보면 첫 번째 `next()`가 이미 `Maybe.None`을 반환하지만,
본문이 수행하는 두 단계(`slice` 다음 `find`)는 같은 프로그램의 호출 지점에 직접
작성하면 모두 성공합니다. 따라서 일치 횟수를 세는 호출자는 0을 얻고 그대로
실행을 이어가게 됩니다.

이 문제가 해결될 때까지는 루프 안에서 `find`를 사용하고 각 일치 지점을 지나쳐
진행하는 방식을 사용하십시오.
:::

`lines`, `matches`, `match_indices`는 `&Text`가 아니라 소유된 `Text`를 산출합니다.
즉, `Lines.next`는 `Maybe<Text>`를 반환합니다. 각 줄은 새로 할당되므로, 큰 파일을
줄 단위로 분할하면 파일 크기만큼의 할당 비용이 추가로 듭니다. 수신자는 `&self`이며
이터레이터의 수명 동안 빌린 상태로 유지되지만, 산출되는 **항목들**은 소유된 값입니다.

네 가지 핵심 이터레이터 타입(`Chars`, `ByteIter`, `CharIndices`, `Lines`)은
`Iterator`, `IntoIterator`, `FusedIterator`를 구현하며, `TextMatches`와
`TextMatchIndices`는 `Iterator`와 `IntoIterator`를 구현합니다.

### 슬라이싱 {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // 바이트 범위
s.substring(start_byte, end_byte) -> Text      // 바이트 범위 (slice로 위임)
s.split_at(mid: Int) -> (Text, Text)           // 바이트 분할
```

`slice(start_byte, end_byte)`는 바이트 범위(`0 <= start <= end <= s.len()`)와 양 끝단의 UTF-8 문자 경계를 모두 검증하며, 어느 인덱스라도 범위를 벗어나거나 멀티바이트 코드 포인트 내부에 위치하면 패닉을 일으킵니다:

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### 술어 {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // 모든 문자가 is_numeric
s.is_alphabetic() -> Bool              // 모든 문자가 is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // 모든 문자가 is_whitespace; "" → false
s.is_blank() -> Bool                   // 비어 있거나 공백만으로 구성
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### 검색 {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // 첫 번째 바이트 인덱스 (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // 마지막 바이트 인덱스
s.find_char(ch: Char) -> Maybe<Int>            // 문자의 첫 번째 바이트
s.index_of(needle: &Text) -> Maybe<Int>        // find의 별칭
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // 겹치지 않는 일치 횟수
s.count_matches(pattern: &Text) -> Int         // count의 별칭
```

### 분할 {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // 오른쪽 끝부터 순서대로 조각 반환
s.rsplitn(n: Int, sep: &Text) -> List<Text> // 오른쪽 끝부터; 분할되지 않은
                                            //   나머지가 마지막(LAST) 요소
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // 구분자 포함
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // split_whitespace의 별칭
s.lines() -> Lines
```

> **`rsplit` 순서 계약.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]`이며,
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]`입니다 — 이는 업계 표준인
> 오른쪽 끝 우선(rightmost-first) 순서이며,
> `core-tests/text/text/regression_test.vr`의 `regression_z_rsplit*` 대조 테스트로 고정되어 있습니다.

### 다듬기 및 접두/접미사 제거 {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // 1문자 Text 할당 없이 단일 Char 다듬기
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // 일치 시 Some(나머지), 아니면 None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // 일치 시 나머지, 아니면 self
s.remove_suffix(suffix: &Text) -> Text
```

### 대소문자 변환 {#case-conversion}

```verum
s.to_uppercase() -> Text                       // 전체 유니코드
s.to_lowercase() -> Text
s.to_upper() -> Text                           // 별칭
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // 더 빠름; ASCII 전용
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // 첫 글자 대문자
s.to_title_case() -> Text                      // 모든 단어 첫 글자 대문자
s.swapcase() -> Text                           // 대소문자 반전
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // 제자리(in-place), &mut self
s.make_ascii_lowercase()
```

> **제자리 대소문자 변환.** `make_ascii_*`는 재구축 후 대입(`*self = self.to_ascii_*()`)으로
> 구현되어 있어, 모든 `Text` 형태(SSO 인라인 값, 정적 리터럴, 힙 레코드)에서 올바르게
> 동작합니다. 테스트 커버리지는 `regression_z_make_ascii_*`(표현 클래스당 하나의 가드)를
> 통해 각 표현을 구분합니다.

### 치환 {#replacement}

`Text.replace`는 왼쪽에서 오른쪽으로 검색하며 각 일치 항목을 건너뛰며 진행합니다.
예를 들어 `"ababa".replace(&"aba", &"X")`는 `"Xba"`를 반환합니다. 빈 패턴은
입력을 그대로 유지합니다. 할당자가 치환 텍스트의 크기를 거부하면 호출은 할당
패닉을 일으킵니다.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // 모든 일치 항목
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### 변경 (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | 현재 버퍼에 부호 있는 10진수 숫자를 추가합니다. |
| `s.push_byte(b: Byte)` | 유효한 UTF-8 컨텍스트를 가정합니다. |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### 채우기 및 가운데 정렬 {#padding-centering}

`pad_left`, `pad_right`, `pad_center`는 너비를 유니코드 스칼라 값 단위로
측정합니다. 각 채움 위치에는 하나의 완전한 `Char`가 들어갑니다. `é7`을 `界`로
너비 4가 되도록 왼쪽에 채우면 `界界é7`이 됩니다.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // 오른쪽 정렬, 왼쪽 채움
s.pad_right(width: Int, fill: Char) -> Text    // 왼쪽 정렬, 오른쪽 채움
s.pad_start(width: Int, fill: Char) -> Text    // pad_left의 별칭
s.pad_end(width: Int, fill: Char) -> Text      // pad_right의 별칭
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // 수치적 0 채움
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size개의 공백
```

### 연결 / 결합 / 반복 / 뒤집기 {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // 유니코드 스칼라 기준
```

### 파싱 및 변환 {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // 유효하지 않으면 패닉
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // 값 소비
s.encode_utf16() -> List<Int>
```

`parse_float()`는 선택적 소수점과 지수를 포함하는 완전한 부호 있는 10진수를
허용합니다. 가장 가까운 binary64 값으로 반올림하며, 정확한 중간점에서는
짝수 가수부(significand)를 선택합니다. 예를 들어 `"0.75"`는 정확하게 표현되며
`"5e-324"`는 가장 작은 양의 비정규화 수(subnormal)로 반올림됩니다. 오버플로
임계값을 초과하는 값은 부호 있는 무한대로 반올림됩니다.

`to_float()`는 선행 공백 뒤의 10진수 접두사를 읽습니다. 예를 들어
`"  +.75tail".to_float()`는 `0.75`를 반환합니다. 같은 입력은 `parse_float()`에서는
`ParseError`를 반환합니다.

`FromStr`은 `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool` 및 `Text` 자체에 대해 구현되어 있습니다(`Int64`/`ISize`, `USize`, `Float64`는
각각 프로토콜 일관성(protocol-coherence) 별칭 `Int`, `UInt64`, `Float`를 통해
`FromStr`을 상속받습니다).

### 구축 (점진적 생성) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // AddAssign을 통해 연결

// 대량 문자열 연결: TextBuilder 사용을 권장 (아래 참고)
```

### 주의 사항 {#pitfalls}

- **바이트 인덱스 ≠ 문자 인덱스** — `s.find(&"…") -> Maybe<Int>`는
  바이트 오프셋을 반환합니다. 문자 오프셋으로 슬라이싱하려면 `byte_index_of_char`
  또는 `char_indices()`가 필요합니다.
- **리터럴 저장소는 공유됨** — `truncate`는 리터럴 기반 값을 줄이기 전에
  소유된 저장소를 생성합니다. UTF-8 문자 경계를 보존하며 음수 길이를 거부합니다.
  `clear`도 동일한 자르기(truncation) 연산을 사용합니다.
- **가변 `Text`에서의 삽입 / 꺼내기** — `&mut Char` 역참조가 관여하는 문자
  삽입 및 제거 메서드는 일부 디스패치 경로에서 알려진 제한 사항이 있습니다.
  문자열을 점진적으로 생성할 때는 `TextBuilder` 또는 슬라이스 기반 생성을
  권장합니다.

### 오류 타입 {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // Display, Debug, Eq 구현
public type Utf16Error is { index: Int };              // Display, Debug, Eq 구현
public type ParseError is { public message: Text };    // Display, Debug, Eq 구현
```

---

## `Char` {#char}

`Char`는 유니코드 스칼라 값입니다(서로게이트를 제외한 최대 `U+10FFFF`).

### ASCII 분류 {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### 유니코드 분류 {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### 변환 {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // 전체 유니코드
c.make_ascii_uppercase()                                        // &mut self, 제자리(in-place)
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### UTF-8 / UTF-16 인코딩 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3 또는 4
c.len_utf16() -> Int                 // 1 또는 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // 기록된 바이트 수 반환
c.encode_utf16(buf: &mut [Int])  -> Int     // 기록된 코드 유닛 수 반환
```

### 유니코드 범주 {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()`는 유니코드 17.0에서 정의한 30개 범주 중 하나를 반환합니다.
예를 들어 `'ǅ'`는 제목 대문자(`GeneralCategory.Lt`)이고, `'Ⅻ'`는
문자 숫자(`GeneralCategory.Nl`)입니다. `Cs` 범주는 유효한 `Char` 값의
범위 밖에 있는 서로게이트 코드 포인트를 나타냅니다.
[유니코드 General_Category 데이터](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // 문자 (Letter)
    | Mn | Mc | Me                                // 결합 기호 (Mark)
    | Nd | Nl | No                                // 숫자 (Number)
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // 문장 부호 (Punctuation)
    | Sm | Sc | Sk | So                           // 기호 (Symbol)
    | Zs | Zl | Zp                                // 구분자 (Separator)
    | Cc | Cf | Cs | Co | Cn;                     // 기타 (Other)
```

그룹 술어(`public pure fn`): `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. `Debug`를 구현합니다.

### `CharPattern` — 문자 술어 프로토콜 {#charpattern-character-predicate-protocol}

`CharPattern`은 `Char`(자기 자신과 일치), `fn(Char) -> Bool`
(임의의 술어), `AnyChar`(`char_any_of(&[c1, c2, ...])`로 생성),
및 `CharRange`(`char_range(start, end)`로 생성)에 의해 구현됩니다.

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // 별칭
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// CharPattern으로 개별 문자 검사:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches는 &Text를 받으며, 단일 Char에는 trim_matches_char를 사용:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## 포맷 문자열 — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // Debug 포맷
let hex = f"{byte:02X}";                 // 2자리 대문자 16진수
let pct = f"{ratio:.2%}";                // 소수점 둘째 자리 백분율
let pad = f"{name:>20}";                 // 너비 20 오른쪽 정렬
let lz  = f"{n:05}";                     // 너비 5, 0으로 채움
```

### 포맷 지정자 문법 {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| 필드 | 값 |
|---|---|
| `fill` | 임의의 문자 (기본값: 공백) |
| `align` | `<` 왼쪽, `>` 오른쪽, `^` 가운데 |
| `sign` | `+` 항상 표시, `-` 음수일 때만 (기본값), 공백은 선행 공백 |
| `#` | 대체 형식 (16진수에 `0x`, 2진수에 `0b` 등) |
| `0` | 숫자를 0으로 채움 |
| `width` | 정수; 또는 다음 인자에서 읽으려면 `*` |
| `precision` | 정수; 부동소수점 자릿수 / 문자열 자르기 제어 |
| `type` | `?` Debug, `x`/`X` 16진수, `o` 8진수, `b` 2진수, `e`/`E` 과학적 표기, `%` 백분율 |

### 예시 {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // 5글자로 자름
```

---

## 포매팅 {#formatting-write}

:::note{title="바이트 싱크 Write 프로토콜"}
`core.text.format`은 별도의 `Write` 프로토콜을 정의하지 않습니다 — [`core.io.protocols.Write`](/ko/docs/stdlib/io)가 표준 라이브러리 전체에서 사용하는 단일 바이트 싱크 프로토콜입니다. `core.text.format`은 `WriteError` / `WriteErrorKind`를 제공하고, `core.base.protocols`의 표준 포매팅 타입들을 다시 내보내며, 특수 수치 포매팅 프로토콜과 출력 도우미를 정의합니다.
:::

### `WriteError` 및 `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()`와 `WriteError.buffer_full()`은 공개 생성자입니다.
`WriteErrorKind`와 `WriteError`는 모두 `PartialEq`, `Eq`, `Display`, `Debug`를 구현합니다.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // 기본값 Left
public type Sign is Minus | Plus | Space;                 // 기본값 Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| 연산 | 결과 |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | 왼쪽 정렬, 공백 채움, 음수에 대한 마이너스 부호 및 10진 정수 출력. |
| `spec.with_width(w)` | 최소 필드 너비를 설정합니다. |
| `spec.with_precision(p)` | 정밀도를 설정합니다. |
| `spec.with_align(a)` | 왼쪽, 오른쪽 또는 가운데 정렬을 선택합니다. |
| `spec.with_fill(c)` | 채움 문자를 선택합니다. |
| `spec.zero_padded()` | 오른쪽 정렬과 0 채움을 선택합니다. |
| `spec.with_type(t)` | `'b'`, `'o'`, `'x'` 또는 `'X'`로 정수 기수(radix)를 선택합니다. |
| `spec.alternate_form()` | 0인 경우에도 기수 접두사를 포함합니다. |

각 빌더는 업데이트된 사양을 반환합니다. 예를 들어 `FormatSpec.new().with_type('x').alternate_form()`을
사용하는 포매터는 0에 대해 `0x0`을, `Int.MIN`에 대해 `-0x8000000000000000`을 기록합니다.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

모든 `Display` / `Debug` 구현의 수신자(receiver)입니다(`TextFormatter`는 `core.base.protocols`에 정의되어 `core.text.format`에서 다시 내보내는 `Formatter`의 별칭입니다). `Formatter`는 고유 쓰기 메서드(`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), 사양 접근자(`width`, `precision`, `align`, `fill`, `alternate`), 그리고 구조화된 디버그 빌더(`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`)를 제공합니다.

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### 특수 포매팅 프로토콜 {#specialized-formatting-protocols}

`core.text.format`은 대체 수치 표현을 위한 6가지 특수 포매팅 프로토콜을 정의합니다:

| 프로토콜 | 포맷 사양 | 메서드 | 내장 구현 |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

`core.text.format`의 편의 포매팅 함수:

```verum
int_to_text(n: Int) -> Text                      // 10진수; Int.MIN을 안전하게 처리
int_to_text_radix(n: Int, radix: Int) -> Text    // 기수 2..=36, 소문자 숫자
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // 기본 정밀도 6
format_upper_exp(value: &Float) -> Text          // 기본 정밀도 6
```

### 디버그 헬퍼 {#debug-helpers}

빌더는 포매팅이 끝날 때까지 대상(destination)을 빌립니다. 레코드나 튜플에는
`field`를, 리스트나 맵에는 `entry`를 사용하고, 표현을 기록하려면 `finish()`를
사용하십시오. 멤버 순서는 값을 추가한 순서와 같습니다.

| 빌더 | 멤버 | 출력 예시 |
|---|---|---|
| `DebugStruct` | 레이블이 있는 필드 | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | 위치 기반 필드 | `Pair(12, 7)` |
| `DebugList` | 값 목록 | `[start, a, bc]` |
| `DebugMap` | 키/값 쌍 | `{left: 1, right: 2}` |

예를 들어, 함수는 가변 튜플 빌더를 받아 두 좌표를 각자의 `Debug` 구현을
통해 포매팅할 수 있습니다.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

`let mut fields = out.debug_tuple("Pair")`로 빌더를 생성한 다음, `&mut fields`와
두 좌표를 `pair_fields`에 전달하십시오.

`DebugList.entries`는 항목이 `Debug`를 구현하는 `Iterator`를 받습니다.
맵 빌더는 각 키를 포매팅한 뒤 값을 포매팅합니다. 멤버가 `FormatError`를
반환하면 빌더는 해당 오류를 보존하고 후속 멤버를 건너뛴 다음 `finish()`에서
해당 오류를 반환합니다. 대상은 이전 텍스트를 유지합니다. 성공 시 대상
포매터는 기록하는 각 구성 요소에 활성 포맷 사양을 적용합니다.

### 출력 함수 (`[IO]` 필요) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // 순수 함수
format_debug_text(s: &Text) -> Text                   // 순수 함수; 따옴표/이스케이프된 Text
format_display<T: Display>(value: &T) -> Text         // 순수 함수
dbg<T: Debug>(value: T) -> T                          // stderr에 출력 후 값 그대로 전달
```

`FmtResult`는 `Result<(), FormatError>`이며, `Display.fmt`와 `Debug.fmt_debug`의
표준 반환 타입입니다.

### 모듈 상수와 `core.text.prelude` {#module-constants-and-core-text-prelude}

`core/text/mod.vr`에 정의되어 있습니다:

```verum
public const SSO_CAPACITY: Int = 23;                // 인라인 작은 문자열 바이트 용량
public const MAX_UTF8_BYTES: Int = 4;               // Char당 최대 UTF-8 바이트 수
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

포매팅과 stdout/stderr 출력을 많이 사용하는 파일에서는 `mount core.text.prelude.*;`를 통해 한 번에 `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter`, `FormatSpec`을 스코프로 가져올 수 있습니다.

---

## 정규 표현식 {#regex}

`Regex.new(pattern)`은 패턴을 한 번 컴파일합니다. 반환 타입은 `Result<Regex, RegexError>`입니다.
파싱 오류는 파싱이 중단된 바이트 오프셋을 보고합니다. 여러 텍스트를 검색하거나 같은
텍스트에 여러 연산을 적용하려면 `Regex` 값을 보관하여 재사용하십시오.

| 메서드 | 결과 | 의미 |
|--------|--------|---------|
| `is_match(text)` | `Bool` | 일치 항목 존재 여부 |
| `find(text)` | `Maybe<Text>` | 첫 번째 일치 항목 |
| `find_all(text)` | `List<Text>` | 겹치지 않는 모든 일치 항목 |
| `replace(text, replacement)` | `Text` | 첫 번째 일치 항목 치환 |
| `replace_all(text, replacement)` | `Text` | 모든 일치 항목 치환 |
| `split(text)` | `List<Text>` | 일치 항목 사이의 텍스트 조각들 |
| `captures(text)` | `Maybe<List<Text>>` | 전체 일치 항목과 뒤따르는 번호별 캡처 그룹 |
| `as_str()` | `Text` | 원래 패턴 문자열 |

### 엔진 {#engine}

일곱 가지 매칭 연산 모두 동일한 컴파일된 프로그램을 빌려 사용합니다. [매처는 Verum으로 작성되어 있습니다](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

매처는 다음 구문을 지원합니다.

| 기능 | 비고 |
|---------|-------|
| 리터럴, `\.` `\$` `\\` `\n` `\t` `\r` | 이스케이프된 리터럴 |
| `[a-z]`, `[^…]` | 범위 및 문자 클래스 내부 이스케이프 |
| `\d \w \s` / `\D \W \S` | ASCII 시맨틱 |
| `.` | `\n`을 제외한 모든 바이트 |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | 탐욕적(greedy), 그룹을 포함한 모든 원자(atom)에 적용 가능 |
| `(…)` | 위치 기반 캡처; 그룹 수량자는 마지막 반복의 캡처를 사용 |
| `a\|b` (최상위 및 그룹 내부) | 왼쪽 우선(leftmost-first) 선택 |
| `^` `$` | 앵커 |

매처는 역추적(backtracking)을 사용합니다. 모호한 반복은 입력 길이에 대해 지수적인
시간이 걸릴 수 있습니다.

### 치환 문법 {#replacement-syntax}

두 치환 메서드 모두 `$0`을 전체 일치로, `$1`, `$2` 및 그 이후 번호를 캡처 그룹으로,
`$$`를 하나의 리터럴 달러 기호로 읽습니다. 그룹 번호에서는 연속된 모든 10진수 숫자를
소비합니다. 존재하지 않거나 매칭에 참여하지 않은 그룹은 빈 문자열이 됩니다. `$x`처럼
일반 텍스트가 뒤따르는 달러 기호는 리터럴로 유지됩니다.

### 캡처 그룹 {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

매칭에 참여하지 않은 그룹은 빈 문자열이 됩니다.

---

## 태그 리터럴 {#tagged-literals}

태그된 문자열 리터럴을 위한 컴파일 타임 및 런타임 검증기입니다.
인식되는 태그는 다음과 같습니다(각 태그는 `validate_<tag>(literal_text)` 런타임
검사로 컴파일되며, `false`이면 패닉을 일으킵니다):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (기본 이스케이프 적용)
url#"https://example.com/search?q=${q}"        // → Url (URL 인코딩됨)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### 런타임 검증기 {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // { } / [ ] / " "로 시작해야 함
public fn validate_sql(s: Text)  -> Bool   // SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH로 시작해야 함 (대소문자 무관);
public fn validate_uri(s: Text)  -> Bool   // ://를 포함해야 함;
```

이 검증기들은 완전한 파서가 아니라 **구조적 형태** 검사입니다. 명백히 형식이
잘못된 입력은 거부하지만 구문적 유효성을 보장하지는 않습니다. 완전한 검증을
위해서는 전용 파서(`json.parse(&t)`, `sql.parse(&t)`, ...)를 통해 값을 처리하십시오.

알려지지 않은 태그는 `@meta_macro`를 통해 사용자 정의할 수 있습니다.
[메타프로그래밍](/ko/docs/language/meta/overview)을 참고하십시오.

---

## `TextBuilder` {#textbuilder}

반복적인 메모리 할당 없이 점진적으로 텍스트를 구성합니다. 점점 커지는 단일 `Text`
버퍼로 뒷받침되며, 바이트당 상각(amortised) O(1) 비용을 갖습니다.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // '\n' 추가

let s = b.build();                       // 버퍼 복제 (빌더 재사용 가능)
let s2 = b.into_text();                  // 빌더를 소비함
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // text + '\n' 추가
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // 복제
b.into_text() -> Text                      // 소비
b.clone()     -> TextBuilder
```

`Debug`, `Display`, `Clone`, `Default`, `Length`를 구현합니다.

---

## 대소문자 폴딩 비교 {#case-folded-comparison}

ASCII 부분 집합 대소문자 폴딩(case folding)으로, SQLite의 문서화된 `NOCASE`
정렬(collation) 시맨틱과 일치합니다. 비-ASCII 바이트는 변경되지 않고 그대로
통과합니다. 전체 유니코드 대소문자 폴딩(`CaseFolding.txt`, status = C+S+T)이
필요한 경우 `cog.verum.collation-icu` 패키지를 선택적으로 사용하십시오.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// 폴딩
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// 비교 — 할당 없음; 바이트 단위 대소문자 무시 비교
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| 함수 | 동작 |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; 그 외에는 항등 변환 |
| `fold_byte_ascii(b)` | 바이트 변형 — 호출자가 ASCII임을 사전 검증함 (`b < 0x80`) |
| `fold_text_ascii(s)` | 문자열 전체 ASCII 소문자 변환; 비-ASCII는 건드리지 않음 |
| `compare_ascii_nocase(a, b)` | `Ordering` — 폴딩된 바이트에 대한 사전순 비교 |
| `equal_ascii_nocase(a, b)` | 불리언 동등 비교, 조기 종료(early-exit) |

네이티브 SQLite 포트가 기본적으로 노출하는 정렬 방식인
`core.database.sqlite.native.l2_record.collation.NOCASE`에서 사용됩니다.

---

## 수치 텍스트 표현 {#numeric-text-representations}

`core.text.numeric` 아래에 다섯 개의 하위 모듈이 있습니다 (전체 레퍼런스는 [`core.text.numeric`](./decimal.md) 참고):

| 모듈 | 타입 | 용도 |
|---|---|---|
| `decimal` | `Decimal` *(비공개 `coefficient`, `scale`)* | 고정 정밀도 (스케일 0..=18, 64비트 부호 있는 `Int` 계수). PG `NUMERIC` 코덱. 금융 워크로드. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | 임의 정밀도 부호 있는 정수 (`10^9` 진법 청크, 리틀 엔디안). |
| `bigdecimal` | `BigDecimal` *(비공개 `coefficient`, `scale`)* | `BigInt` 계수를 사용하는 `Decimal`의 형제 타입. 최대 스케일 1024. |
| `rational` | `Rational` *(비공개 `numerator`, `denominator`)* | 정규 기약 형식의 정확한 유리수 산술 (유클리드 GCD). |
| `modular` | (자유 함수들) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

`core.text.numeric` 전반의 표준 프로토콜 지원 범위:

- `Decimal`은 `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` 및 `Ord`를 구현합니다.
- `RoundingMode`는 `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다.
- `BigInt`, `BigDecimal`, `Rational`은 각각 `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` 및 `Ord`를 구현합니다.
- 다섯 개의 오류 타입(`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) 모두 `Clone`, `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다.

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`. `RoundingMode`는 `HalfEven | HalfUp | HalfDown | Truncate`입니다.

`DecimalError`는 다음 중 하나입니다:
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`.

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

상수: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
곱셈은 교과서적 O(N×M) 방식을 사용하며, 나눗셈은 Knuth Algorithm D를 사용합니다.

### `BigDecimal` {#bigdecimal}

`Decimal`과 동일한 API 표면을 가지지만 `BigInt` 계수를 사용합니다. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

정확한 유리수 산술입니다. 항상 정규화(GCD 약분)된 상태를 유지합니다. API에는
`add` / `sub` / `mul` / `div` / `reciprocal` 및 `parse_rational`이 포함됩니다.

### `modular` {#modular}

`BigInt` 기반의 정수론 자유 함수들입니다:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // a*x + b*y = g를 만족하는 (g, x, y)
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## 구현 참고 사항 {#implementation-notes}

- **저장소**: 인터프리터는 최대 6바이트의 UTF-8 데이터를 값 내부에 직접 인코딩할 수
  있습니다. 더 큰 값은 디스크립터와 바이트 저장소를 사용합니다. 네이티브 저장소는
  별도의 표현 방식을 가지며, 두 레이아웃 모두 이식 가능한 소스 수준 ABI가 아닙니다.
- **UTF-8 디코딩.** 실패 시 `from_utf8`은 `valid_up_to()` 메서드가 유효한 접두사의
  바이트 길이를 반환하는 `Utf8Error`를 반환합니다. `from_utf8_lossy`는 잘못된 형식의
  시퀀스에서 최대 부분 시퀀스(maximal subpart)마다 하나의 `U+FFFD`를 방출합니다.
  예를 들어 `E2 82 41`은 `�A`로, `FF FF`는 `��`로 디코딩됩니다. 공개 `push_byte`
  메서드는 호출자가 유효한 UTF-8을 유지할 것으로 기대합니다. 임의의 입력에는 바이트
  컬렉션을 사용하십시오.
  [유니코드 표준 §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` vs `Text`**: `&Text`는 빌린 형태(전달 비용이 낮음)이고, `Text`는
  소유된 형태입니다. `AsRef<Text>`와 같은 프로토콜을 통해 대부분의 API가 둘 중 어느
  형태든 받을 수 있습니다.
- **연결 비용**: `s + &t`는 새 `Text`를 할당합니다. 대량으로 문자열을 조합할 때는
  `TextBuilder`를 사용하십시오.

## 예시 — 단어 빈도 카운터 {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## 적합성 및 알려진 제한 사항 {#conformance-defects}

`core-tests/text/` 스위트는 각 하위 모듈에 걸쳐 계약을 고정합니다:

| 하위 모듈 | 상태 | 적합성 스위트 및 현재 비고 |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — AOT 사용자 코드에서 `core.text.ParseError`와 `core.cli.error.ParseError` 간의 `mount` 스코프 이름 모호성 해소가 여전히 제한적입니다. |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — 핵심 유니코드 분류 및 인코딩은 인터프리터에서 통과하며, 사소한 경계 사례 회귀가 추적되고 있습니다. |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — ASCII 전용 대소문자 폴딩(SQLite `NOCASE` 시맨틱; 비-ASCII 바이트는 변경 없이 통과)이 인터프리터에서 통과합니다. |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — 점진적 텍스트 생성이 인터프리터에서 통과합니다. |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — `&Primitive` 포매팅 헬퍼에 대해 명시적 지역 역참조 바인딩을 사용합니다(아래 참고). |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — 순수 Verum 정규 표현식 컴파일, 검색, 캡처, 분할 및 치환이 인터프리터에서 통과합니다. |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — JSON, SQL, URI 태그 리터럴용 구조적 검증기가 인터프리터에서 통과합니다. |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — 산술 부정 및 이에 의존하는 연산들이 부분적으로만 지원됩니다. |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — 임의 정밀도 정수 산술이 인터프리터에서 통과합니다. |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — 생성자와 부호 가드는 통과하며, 덧셈과 곱셈은 부분적으로 지원됩니다. |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — 정확한 기약 유리수 산술이 인터프리터에서 통과합니다. |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — GCD, 모듈러 거듭제곱/역원/제곱근, 소수 판별 및 CRT가 인터프리터에서 통과합니다. |

### 주요 컴파일러 및 런타임 제한 사항 {#highest-leverage-open-defects}

두 가지 컴파일러 수준 제한 사항이 하위 `core.text` 사용자에게 영향을 미칩니다:

| 영역 | 현재 제한 사항 |
|---|---|
| AOT `mount` 스코프 이름 해석 | 네이티브 AOT 빌드에서 사용자 코드의 비정규화된(unqualified) `ParseError`가 `core.text.ParseError`와 `core.cli.error.ParseError` 사이에서 충돌할 수 있습니다. 두 모듈이 모두 마운트된 경우 경로를 명시적으로 지정하십시오. |
| 원시 타입에 대한 참조 자동 역참조 | `&Primitive` 매개변수에서 값 수신자(value-receiver) 메서드를 직접 호출하면(`value.to_hex()`) 역참조된 스칼라 대신 참조 비트가 전달될 수 있습니다. `core.text.format`은 명시적 지역 역참조 바인딩을 통해 이를 회피합니다. |

#### 포매팅 계약 {#formatting-contract}

`value`에 대해 값-셀프(value-self) 메서드를 호출하는 `public fn f(value: &Primitive)`
형태의 표준 라이브러리 자유 함수는 지역 바인딩을 통해 역참조를 구체화합니다:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // 새 Int 레지스터로 구체화
    v.to_hex()
}
```

`value.to_hex()`를 직접 호출하면 역참조된 `Int` 값이 아니라 CBGR(권한 기반 세대 참조)
레지스터가 전달되며, `(*value).to_hex()`는 인터프리터에서 동일한 디스패치 형태로 다시
폴딩됩니다. `let v: Int = *value;`를 구체화하면 스칼라 값이 깔끔하게 전달됩니다
(`format_lower_exp`와 `format_upper_exp`가 `float_to_exp(*value, 6, false)`를 통해
사용하는 것과 동일한 패턴입니다).

#### 원시 타입 메서드 디스패치 계약 {#architectural-rule-pinned-by-the-b-close}

기저의 NaN-boxed 런타임 종류를 공유하는 원시 타입(`Char → Int`, `Byte → Int`,
`Float32 → Float`)은 동적 메서드 디스패치가 수신자의 런타임 종류를 키로 삼기 때문에,
일반적인 사용자 메서드 호출 지점(`ch.encode_utf8(...)` 등)에서 `@intrinsic("...")`
로어링이 트리거되지 않는 `&mut` 인자 메서드에 대해 명시적인 메서드 디스패치 핸들러를
필요로 합니다.

## 함께 보기 {#see-also}

- [`base`](/ko/docs/stdlib/base) — `Display`, `Debug`, `FromStr`, `ToString` 프로토콜.
- [`io`](/ko/docs/stdlib/io) — 스트리밍 텍스트 I/O를 위한 `Read` / `Write`.
- [`collections`](/ko/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [언어 → 정제 타입](/ko/docs/language/refinement-types) — 예: `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
