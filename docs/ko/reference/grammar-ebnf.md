---
sidebar_position: 1
title: "문법 (EBNF)"
description: "Verum의 전체 어휘 및 구문 문법 — 공식 규범 명세입니다."
locale: "ko"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/ko/docs/reference/grammar-ebnf"
---

# 문법 — EBNF {#grammar-ebnf}

형식 문법(`grammar/verum.ebnf`)은 Verum의 전체 표면 구문(surface syntax)을 정의합니다. 프로젝트의 모든 파서, IDE 통합 및 증명 도구는 이 문법을 준수합니다.

:::info{title="공식 규범 명세"}
버전 3.0 — 형식 문법 명세(Formal Grammar Specification).
모든 파서, IDE 도구 및 증명 도구는 `grammar/verum.ebnf`를 준수합니다.
:::

## 빠른 시작 {#quick-start}

Verum의 핵심 EBNF 생성 규칙(`type ... is` 합 타입, `match` 표현식,
포맷 리터럴 `f"..."`, `fn main()`)이 하나의 파일에서 함께 동작하는 모습을 확인하세요:

```verum
type TokenKind is Ident(Text) | Number(Int);

fn format_tok(tok: &TokenKind) -> Text {
    match tok {
        TokenKind.Ident(name) => f"ident:{name}",
        TokenKind.Number(n) => f"num:{n}",
    }
}

fn main() {
    let a = TokenKind.Ident("main");
    let b = TokenKind.Number(42);
    assert_eq(format_tok(&a), "ident:main");
    assert_eq(format_tok(&b), "num:42");
    print(f"grammar-ebnf ok: {format_tok(&a)}, {format_tok(&b)}");
}
```

## 표기 규약 {#reading-conventions}

이 문법은 다음 메타 기호를 사용하는 **ISO 스타일 EBNF**를 따릅니다.

| 표기 | 의미 |
|---|---|
| `=` | 규칙 정의 |
| `,` | 연접(concatenation) |
| `\|` | 선택(alternation) |
| `[...]` | 선택적(0개 또는 1개) |
| `{...}` | 반복(0개 이상) |
| `(...)` | 그룹화 |
| `'literal'` 또는 `"literal"` | 종단 기호(terminal symbol) |
| `..` | 문자 범위(예: `'a'..'z'`) |
| `(* ... *)` | 소스 내 주석 |
| `epsilon` | 빈 생성 규칙(empty production) |

규칙 이름은 **`snake_case`**를 사용합니다. 종단 기호는 따옴표로 감쌉니다.

## 문법에 내재된 설계 원칙 {#design-principles-encoded-in-the-grammar}

모든 생성 규칙은 의도적인 언어 설계 결정을 반영합니다. 특히 여섯 가지 핵심 원칙이 문법 전반에 관통합니다.

1. **최소화된 핵심 예약어 어휘** — `let`, `fn`, `is`가 3개의 핵심 예약 키워드이며, 변수 바인딩 위치에서 추가로 51개의 토큰이 거부됩니다(바인딩 불가능한 식별자 총 54개). 나머지 모든 키워드는 문맥적(contextual) 키워드입니다. [키워드](/ko/docs/reference/keywords)를 참조하십시오.
2. **통합 타입 정의** — `type T is …` 형식으로 레코드, 배리언트, 프로토콜, 시그마 타입, 귀납적/공귀납적(inductive/coinductive) 타입, 별칭 및 존재 타입(existential type)을 모두 포괄합니다.
3. **명시적 컨텍스트 시스템** — `using [...]`은 함수가 의존하는 런타임 컨텍스트를 선언합니다.
4. **3단계 참조 모델** — `&T`, `&checked T`, `&unsafe T`.
5. **`!` 접미사 매크로 배제** — 모든 컴파일 타임 구문은 `@`를 사용합니다.
6. **`is` 연산자로 패턴 테스트 매크로 대체** — 패턴은 표현식 내에서 일급 시민으로 취급됩니다(`value is Some(x)`).

---

## 계층 1 — 어휘 문법 {#layer-1-lexical-grammar}

### 1.1 공백과 주석 {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

블록 주석은 임의의 깊이까지 **중첩**될 수 있으며(`/* outer /* inner */ still outer */`), 네이티브 순수 Rust 스캐너(`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`)가 `O(1)` 스택 공간으로 이를 반복적으로 추적합니다. 문서 주석은 표면 문법 설탕(surface sugar)입니다(`///` → `@doc("…")`).

### 1.2 식별자 {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter`와 `digit`는 ASCII 외에도 유니코드(`unicode_letter`, `unicode_digit`)를 허용하므로 Verum 소스는 유니코드를 완벽하게 지원합니다. 타입 매개변수 이름은 관례적으로 UpperCamelCase를 사용합니다.

### 1.3 키워드 {#1-3-keywords}

#### 핵심 예약어 (3개) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

이 세 가지 핵심 토큰은 어디서나 예약되어 있으며 식별자로 사용할 수 없습니다.

#### 문법 키워드 그룹과 `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

```ebnf
primary_keyword     = 'type' | 'where' | 'using' ;
control_flow        = 'if' | 'else' | 'match' | 'return'
                    | 'for' | 'while' | 'loop' | 'break' | 'continue' ;
async_keywords      = 'async' | 'await' | 'spawn' | 'defer' | 'errdefer'
                    | 'try' | 'yield' | 'throws' | 'select' | 'nursery' ;
modifiers           = 'pub' | 'mut' | 'const' | 'unsafe' | 'pure' ;
ffi_keywords        = 'ffi' ;
module_keywords     = 'module' | 'mount' | 'implement' | 'context' | 'protocol' | 'extends' ;
additional_keywords = 'self' | 'super' | 'cog' | crate_alias | 'static' | 'meta'
                    | 'provide' | 'finally' | 'recover' | 'invariant'
                    | 'decreases' | 'stream' | 'tensor' | 'affine' | 'linear'
                    | 'public' | 'internal' | 'protected'
                    | 'ensures' | 'requires' | 'result' | 'some' ;
proof_keywords      = 'theorem' | 'lemma' | 'axiom' | 'corollary' | 'proof' | 'calc'
                    | 'have' | 'show' | 'suffices' | 'obtain' | 'by' | 'qed'
                    | 'induction' | 'cases' | 'contradiction' | 'forall' | 'exists' ;

(* Lexer tokens reserved in binding position that do not belong to the groups above *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

변수 바인딩 위치(`let <name> = ...`, 함수 매개변수 및 패턴 바인딩)에서는 **54개의 식별자가 바인딩 불가능**합니다.

- **3개의 핵심 예약 키워드**: `let`, `fn`, `is`.
- `crates/verum_fast_parser/src/pattern.rs`에서 **`error<E071>`로 거부되는 45개의 추가 키워드**(`E071` 키워드 총 48개: 제어 흐름 단어 및 `view`, `checked`, `async`, `move`, `in`, `as`, `type`, `where`, `with`, `const`, `static`, `unsafe`, `public`, `pub`, `private`, `mount`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`, `typeof`, `unknown` 포함).
- **6개의 특수 패턴, 리터럴 또는 수신자(receiver) 토큰**: `mut`, `ref`, `true`, `false`, `self`, `Self`.

모든 예약 키워드, 바인딩 불가능 키워드 및 문맥적 키워드의 전체 3단계 분류는 [키워드](/ko/docs/reference/keywords)를 참조하십시오.

`default`는 렉서 키워드가 아닙니다. 일반 식별자로 파싱되며 `impl_item` 내부에서 문맥적으로 검사되므로 `fn default()`와 `T.default()`가 깔끔하게 파싱됩니다. `cog`는 표준 루트 모듈 키워드이며, `crate_alias = 'crate'`는 호환성을 위해 동일한 토큰으로 렉싱됩니다.

### 1.4 리터럴 {#1-4-literals}

#### 1.4.1 숫자 리터럴 {#1-4-1-numeric}

```ebnf
decimal_lit     = dec_digit , { dec_digit | '_' } ;
hexadecimal_lit = '0x' , hex_digit , { hex_digit | '_' } ;
octal_lit       = '0o' , oct_digit , { oct_digit | '_' } ;
binary_lit      = '0b' , bin_digit , { bin_digit | '_' } ;

int_suffix      = 'i8' | 'i16' | 'i32' | 'i64' | 'i128' | 'isize'
                | 'u8' | 'u16' | 'u32' | 'u64' | 'u128' | 'usize' ;
float_suffix    = 'f32' | 'f64' ;

integer_lit     = ( decimal_lit | hexadecimal_lit | octal_lit | binary_lit )
                , [ int_suffix ] ;
float_lit       = decimal_lit , '.' , decimal_lit , [ exponent ] , [ float_suffix ] ;
exponent        = ( 'e' | 'E' ) , [ '+' | '-' ] , decimal_lit ;
```

숫자 내부 어디에나 밑줄을 사용할 수 있습니다(`1_000_000`). 10진수, 8진수 또는 2진수 접미사 앞에는 밑줄이 필요하지 않습니다(`42i32`). 16진수 리터럴은 16진수 숫자와 모호해지는 것을 방지하기 위해 접미사 앞에 밑줄을 사용합니다(`0xFF_u8`). 렉서는 소수점이 없는 과학적 부동소수점(`1e10`)과 IEEE 754 16진수 부동소수점(`0x1.8p10`)도 지원합니다.

#### 1.4.2 텍스트, 바이트 및 문자 리터럴 {#1-4-2-text-bytes-and-characters}

Verum에는 (의도적으로 최소화된) **두 가지 텍스트 리터럴 형식**이 있습니다.

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

삼중 따옴표(`"""..."""`)는 **항상 원시(raw) 문자열이며 여러 줄을 지원합니다**. 문자 그대로 `"""`를 포함하려면 따옴표를 두 번 겹쳐 씁니다(`"""" ... """"`). Rust 스타일의 `r#"…"#` 원시 문자열은 표준 구문에 포함되지 않습니다. 단일 바이트 리터럴(`b'x'`, `b'\n'`, `b'\x41'`)은 `Byte` (`UInt8`)를 생성하며 표현식과 패턴 모두에서 유효합니다.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 포맷 문자열(보간) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

임의의 표현식을 보간할 수 있습니다: `f"x = {x}, y = {y + 1:.3}"`. 삼중 따옴표 `f"""..."""`는 여러 줄 원시 텍스트와 `{...}` 보간을 결합합니다.

#### 1.4.4 태그된 리터럴 {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

포맷 태그는 범주별로 고유한 명목 시맨틱 타입을 할당합니다.

| 범주 | 태그 |
|---|---|
| 데이터 교환 | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| 질의 언어 | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| 패턴 매칭 | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| 식별자 | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| 시간 | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| 네트워킹 | `ip`, `cidr`, `mac`, `host` |
| 버전 / 인코딩 | `ver`, `semver`, `b64`, `hex`, `pct` |
| 구조화 데이터 | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| 코드 / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| 과학 | `chem`, `music`, `geo` |
| 사용자 정의 | 임의의 `identifier` |

타입 검사 중에 `json#"…"`, `sql#"""…"""`, `rx#"…"`, `url#"…"` 등의 태그는 `Text`가 아니라 대응하는 시맨틱 타입(`JsonValue`, `SqlQuery`, `Regex`, `Url`, …)을 부여받습니다. `LiteralRegistry`를 통한 컴파일 타임 콘텐츠 검증은 `MacroExpansionPhase`(`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`)에서 실행되는 반면, 기본 CLI `verum check` / `verum run` 파이프라인은 현재 리터럴 콘텐츠를 검증하지 않고 명목 타입을 할당합니다. [태그된 리터럴](/ko/docs/language/tagged-literals)을 참조하십시오.

#### 1.4.5 복합 및 컨텍스트 적응형 리터럴 {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token        = identifier | hex_color_literal | at_literal | dollar_literal ;
hex_color_literal = '#' , hex_digit , hex_digit , hex_digit
                  , hex_digit , hex_digit , hex_digit
                  , [ hex_digit , hex_digit ] ;
```

#### 1.4.6 불리언 {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 연산자 {#1-5-operators}

```ebnf
arith_op       = '+' | '-' | '*' | '/' | '%' | '**' ;
compare_op     = '==' | '!=' | '<' | '>' | '<=' | '>=' ;
logical_op     = '&&' | '||' | '!' ;
spec_op        = 'implies' | '<->' ;
bitwise_op     = '&' | '|' | '^' | '<<' | '>>' | '~' ;
assign_op      = '=' | '+=' | '-=' | '*=' | '/=' | '%='
               | '&=' | '|=' | '^=' | '<<=' | '>>=' ;
range_op       = '..' | '..=' ;
pipe_op        = '|>' ;
compose_op     = '>>' | '<<' ;
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies`와 `<->`는 `requires`, `ensures` 및 증명 명제에서 허용되는 명세 연결자(specification connective)입니다. 일반 런타임 표현식에서는 함축(implication)을 나타낼 때 `!a || b`를 작성합니다.

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

전체 우선순위는 [연산자](/ko/docs/reference/operators)를 참조하십시오.

### 1.6 구두점 {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## 계층 2 — 구문 문법 {#layer-2-syntactic-grammar}

### 2.1 프로그램과 항목 {#2-1-programs-and-items}

```ebnf
program      = { program_item } ;
program_item = item | statement ;

item            = function_def
                | type_def
                | impl_block
                | extern_block
                | context_def
                | context_protocol_def
                | context_type_protocol_def
                | context_group_def
                | const_def
                | static_def
                | mount_stmt
                | module_def
                | meta_def
                | pattern_def
                | layer_def
                | ffi_declaration
                | attribute_item ;

layer_def       = visibility , 'layer' , identifier ,
                  ( '{' , { provide_stmt } , '}'
                  | '=' , identifier , { '+' , identifier } , ';' ) ;
```

**레이어(layer)**는 이름을 가진 `provide` 바인딩 그룹이며, 레이어는 `+`로 합성됩니다.

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

합성 형식은 레이어를 왼쪽에서 오른쪽으로 취합니다. 초기화 순서는 제공된 컨텍스트 간의 의존성에서 도출되므로, 작성된 순서가 실행 순서와 같지는 않습니다.

### 2.2 가시성과 어트리뷰트 {#2-2-visibility-and-attributes}

```ebnf
visibility             = ( 'public' | 'pub' ) , [ visibility_restriction ]
                       | 'internal' | 'protected' | 'private' | epsilon ;
visibility_restriction = '(' , ( 'cog' | crate_alias | 'super' | 'in' , path ) , ')' ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute        = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute     = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy      =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify`는 특정 솔버가 아니라 **시맨틱 전략(semantic strategy)**을 선택합니다. 컴파일러는 라우터에 따라 어댑터나 포트폴리오를 선택합니다. [SMT 라우팅](/ko/docs/verification/smt-routing)을 참조하십시오.

`verify_strategy`에 있는 13개의 표준 전략은 엄격하게 단조로운(strictly monotone) ν-서수(ν-ordinal) 사다리 위에 배치됩니다(전체 사다리는 [점진적 검증](/ko/docs/verification/gradual-verification) 참조). 리스트 형식은 폴백(fallback) 시퀀스를 연결합니다: `@verify([proof, static, runtime])`은 먼저 `proof`를 실행하고, 실패하면 `static`, 그다음 `runtime`으로 폴백합니다. 체인은 신뢰도가 가장 높은 것에서 가장 낮은 것 순으로 작성하며, 커널은 `@verify([runtime, proof])`와 같이 단조성을 위반하는 체인을 거부합니다.

#### 어트리뷰트 분류 {#attribute-classification}

Verum의 어트리뷰트는 두 가지 아키텍처 부류로 나뉩니다.

**1. 컴파일러 내부 타입 지정 어트리뷰트(Compiler-internal typed attributes)** — 파서에서 이름으로 인식되며, 컴파일러 패스(TCB, 파이프라인, 감사 워커(audit walker) 및 CLI 드라이버)가 컴파일 타임에 이를 기반으로 디스패치하므로 시맨틱 형태가 `verum_ast::attr::typed::*`에 위치합니다.

| 어트리뷰트 | 역할 | 디스패치 지점 |
|---|---|---|
| `@verify(strategy)` | 검증 사다리 선택 | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | 신뢰 경계 프레임워크 공리 | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | 프레임워크 간 번역 브리지 | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | 프로그램, 증거(witness) 및 계약 추출 | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | 행위적(actic) 실행 주석 | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis 접근성 마커 | 감사 워커(audit walker) |
| `@quantity(0 \| 1 \| omega)` | 양적 타입 다중도(multiplicity) | 타입 체커 |
| `@derive(Protocol, ...)` | 프로토콜 파생 | 파생 매크로 |
| `@cfg(...)` | 조건부 컴파일(단일 항목 또는 `@cfg(...) { ... }` 커버) | 조건부 컴파일 패스 |
| `@inline` / `@cold` / `@repr(C)` / 등 | 코드 생성 및 레이아웃 힌트 | 코드 생성 |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) 아키텍처 모듈 형태 | `verum_kernel::arch` 및 ATS-V 컴파일러 패스 |

**2. 메타 시스템 권고 어트리뷰트(Meta-system advisory attributes)** — 일반 `identifier(args)` 형식으로 파싱되며, 시맨틱 검증은 `core/meta/diakrisis_attrs.vr`(및 기타 메타 모듈)에 위치합니다. 파서 확장이 필요하지 않으며, 사용자는 자신의 메타 모듈에서 유사한 분류기를 정의할 수 있습니다.

| 어트리뷰트 | 역할 | 메타 함수 |
|---|---|---|
| `@effect(kind)` | 행위적 계산 범주 마커 | `parse_effect_attr` |
| `@infinity_category(level)` | 고차 범주(higher-categorical) 계층 마커 | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | 자기 유지(self-maintaining) 시스템 주석 | `parse_autopoietic` |
| `@ludic_design` | 루딕스(Ludics) 설계 분류 | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | 컷 제거(cut-elimination) 정규화 바운드 | `parse_cut_elimination` |

**아키텍처 원칙:** *타입 지정 어트리뷰트는 성능이나 TCB 제약이 중요한 컴파일러 내부 디스패치에만 예약됩니다*. 컴파일러 내부 디스패치에 참여하지 않는 권고 마커는 메타 시스템에 속하며, 이를 통해 문법 비대화가 없고, 사용자가 확장 가능하며, `.vr` 소스 내 단일 진실 공급원(single source of truth)을 유지할 수 있습니다.

#### ATS-V `@arch_module(...)` — 아키텍처 타입 시스템 {#ats-v-archmodule-architectural-type-system}

`@arch_module(...)` 타입 지정 어트리뷰트는 일반 `attribute_args = named_arg_list` 형식을 통해 파싱되는 **이름 있는 인자(named arguments)**를 받습니다(새로운 문법 생성 규칙 없음). 모든 필드는 표준 Verum 구문을 재사용합니다: 열거형 타입 필드에는 배리언트 생성자를, 컬렉션에는 리스트 리터럴을, 참조에는 식별자 경로를 사용합니다.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — 구성적(Constructive)
    cve_closure_V_strategy = certified,          // V — @verify 사다리
    cve_closure_E = AuthenticationServer,        // E — 실행 가능 진입점
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

ATS-V 단계는 `@arch_module(...)` 이름 있는 인자를 표준 `Shape` 레코드로 파싱하고, 카탈로그 전반에 걸쳐 아키텍처 안티패턴 검사를 실행하며, 기계와 사람 소비자 모두를 위해 설계된 구조화된 진단을 출력합니다.

전체 아키텍처 타입 시스템 표면은 [아키텍처 타입 시스템(Architecture-as-Types)](../architecture-types/index.md)을, 패턴 레퍼런스는 [안티패턴 카탈로그](../architecture-types/anti-patterns/overview.md)를 참조하십시오.

### 2.3 모듈과 임포트 {#2-3-modules-and-imports}

```ebnf
mount_stmt   = visibility , ( 'mount' | 'link' ) , mount_tree
             , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment = identifier | 'self' | 'super' | 'cog' | crate_alias ;
crate_alias  = 'crate' ;
```

`cog`는 표준 루트 모듈 철자이며(`cog.math.Vector`, `public(cog)`), `crate`는 호환성을 위해 동일한 토큰으로 렉싱됩니다. `public` 가시성이 지정된 `mount`는 마운트된 항목을 둘러싼 모듈의 공개 표면에 다시 내보냅니다(re-export).

### 2.4 타입 정의 — 통합 `is` 구문 {#2-4-type-definitions-unified-is-syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;

type_definition_body = type_expr , [ type_refinement ] , ';'
                     | sigma_bindings , ';'
                     | '(' , type_list , ')' , ';'
                     | '{' , field_list , '}' , [ type_refinement ] , ';'
                     | variant_list , ';'
                     | inductive_def , ';'
                     | coinductive_def , ';'
                     | protocol_def , ';' ;

inductive_def   = 'inductive' , '{' , [ variant_list ] , '}' ;
coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;
```

**귀납적(inductive)** 타입은 생성자(constructor)로 정의되며 정초(well-founded)되어 있습니다. 즉, 모든 값은 유한하므로 이에 대한 구조적 재귀는 항상 종료됩니다.

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

**공귀납적(coinductive)** 타입은 소멸자(destructor) — 즉, 해당 타입에서 수행할 수 있는 관측(observation) — 로 정의되며, 그 값은 무한할 수 있습니다. 이는 `cofix` 함수가 생성하는 대상이며, 종료성(termination)이 아니라 생산성(productivity)으로 판정됩니다.

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata`는 각 필드가 하나의 관측인 레코드 형식으로 동일한 개념을 표기할 때 허용되는 철자입니다. 이는 키워드가 아니라 렉서에게 일반 식별자로 취급됩니다.

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### 레코드, 배리언트 및 고차 귀납적 타입 {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Record types in type position accept an optional trailing row extension
   for row polymorphism. A closed record omits `| r`; an extensible record
   captures additional fields in the row variable. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

고차 귀납적 타입(HIT, Higher inductive types)은 범위 끝점(`= a..b`, 고차 셀의 경우 괄호로 감싼 범위를 중첩)을 사용하거나 `core/math/hott.vr`에서 사용되는 경로 타입 주석을 통해 경로 생성자(path constructor)를 선언합니다.

```verum
type Interval is Zero | One | Seg() = Zero..One;

type S1 is
    | base
    | loop_path() = base..base;

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

배리언트 이름은 자체 네임스페이스(`Type.Variant`)에 존재하므로, 문맥적 단어나 생성자 이름이 지역 변수와 충돌하지 않습니다.

#### 시그마(의존 쌍) 타입 {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### 프로토콜 {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### 정제 타입 {#refinements}

```ebnf
type_refinement       = inline_refinement | value_where_clause ;
inline_refinement     = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause    = 'where' , [ 'value' ] , refinement_expr ;
```

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };
type SortedList<T: Ord> is List<T> where self.is_sorted();
```

### 2.5 함수 {#2-5-functions}

```ebnf
function_def = visibility , function_modifiers , fn_keyword , identifier
             , [ generics ] , '(' , param_list , ')'
             , [ throws_clause ]
             , [ '->' , type_expr ]
             , { function_contract_clause }
             , [ context_clause ]
             , [ generic_where_clause ]
             , [ meta_where_clause ]
             , function_body ;

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = generator *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Runtime-function contracts: a sequence of clauses after the signature,
   independent of the return type. `@ghost` marks proof-only erased clauses. *)
function_contract_clause =
      [ '@ghost' ] , requires_clause
    | [ '@ghost' ] , ensures_clause
    | [ '@ghost' ] , where_ensures_clause
    | contract_literal ;
requires_clause      = 'requires' , expression , { ',' , expression } ;
ensures_clause       = 'ensures' , expression , { ',' , expression } ;
where_ensures_clause = 'where' , ensures_item , { ',' , ensures_item } ;
ensures_item         = 'ensures' , expression ;

function_body       = copattern_body | block_expr | '=' , expression , ';' | ';' ;
copattern_body      = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm       = '.' , identifier , '=>' , expression ;
```

**수정자 순서(Modifier order)**는 문법에 의해 고정되고 강제됩니다: `pure → meta(N) → async → cofix → unsafe`.

| 수정자 | 시맨틱스 |
|---|---|
| `pure` | 컴파일러가 검증한 순수 계산 속성(I/O 또는 외부 변이 없음) |
| `meta`, `meta(N)` | 컴파일 타임 실행; 스테이지 `N`에서 단계화됨 |
| `async` | 본문에서 `.await`를 허용하는 비동기 함수 컨텍스트(호출은 즉시 실행되어 선언된 결과 타입을 반환하며, 지연 실행에는 `spawn` 또는 명시적 `Future<Output = T>` 값을 사용함) |
| `cofix` | 공귀납적 부동점(coinductive fixpoint); 본문은 `copattern_body`여야 함 |
| `unsafe` | 수동 안전성 증명이 필요한 안전하지 않은 연산 허용 |

#### 매개변수 {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

안전한 동기 함수는 이름 있는 관리형 참조 또는 관리형 수신자에 `@noescape`를 적용할 수 있습니다. 대여(borrow)는 호출 경계에서 종료됩니다. 프로토콜 재정의(override)는 해당 수신자 또는 인자에 대한 요구사항을 상속합니다.

### 2.6 제네릭 {#2-6-generics}

```ebnf
generics       = '<' , generic_params , '>' ;
generic_params = generic_param , { ',' , generic_param } ;
generic_param  = extended_generic_param ;

extended_generic_param =
      kind_annotated_param
    | extended_type_param
    | hk_type_param
    | meta_param
    | context_param
    | universe_param
    | level_param ;

extended_type_param = identifier , [ hk_params ] , [ ':' , bounds ] , [ '=' , type ] ;
hk_params           = '<' , hk_placeholder_list , '>' ;
kind_expr           = 'Type' , [ '->' , kind_expr ]
                    | '(' , kind_expr , ')' ;

context_param       = 'using' , identifier ;                  (* context polymorphism *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### 타입 수준 기능 {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 타입 {#2-7-types}

```ebnf
type_expr       = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
                | grouped_type
                | tuple_type
                | record_type
                | array_type
                | slice_type
                | managed_reference_type
                | checked_reference_type
                | unsafe_reference_type
                | pointer_type
                | function_type
                | rank2_function_type
                | generic_type
                | genref_type
                | higher_kinded_type
                | existential_type
                | inferred_type
                | dynamic_type
                | static_protocol_type
                | capability_type ;

primitive_type  = 'Int' | 'Float' | 'Bool' | 'Char' | 'Text' | '()' | 'Interval' | 'Prop' ;
never_type      = '!' ;
unknown_type    = 'unknown' ;
grouped_type    = '(' , type_expr , ')' ;
array_type      = '[' , type_expr , ';' , ( '_' | expression ) , ']' ;
slice_type      = '[' , type_expr , ']' ;
```

#### 참조(3단계), 원시 포인터 및 수명 {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — Tier 0 관리형 CBGR(권한 기반 세대 참조) 참조(`ThinRef` 16바이트 또는 `FatRef` 32바이트).
- `&checked T` / `&checked mut T` — Tier 1 이스케이프 검증 완료 참조(런타임 검사 0 ns).
- `&unsafe T` / `&unsafe mut T` — Tier 2 미검사 참조(0 ns, 수동 안전성 증명).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — FFI 및 베어메탈 시스템 코드를 위한 원시(raw) 및 MMIO 포인터.
- `lifetime` (`'a`, `'static`) — 호환성과 진단을 위해 렉싱 및 파싱된 후 **CBGR에 의해 폐기(discard)**됩니다. 메모리 안전성은 CBGR 세대(generation)를 통해 강제되므로 수명 주석은 타입 검사 제약을 부과하지 않습니다.

#### 함수 타입 {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Rank-2: function type quantifies its own type parameters *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

`callable_input`의 이름 있는 매개변수는 뒤따르는 매개변수 타입과 반환 타입에 걸쳐 스코프를 가지므로 의존 함수 시그니처를 지원합니다.

#### 정적 및 동적 프로토콜 타입 {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P`는 표준 정적 프로토콜 타입이며(항목 수준의 `implement P for T`와 일치하며 컴파일 타임에 단형화(monomorphise)됨), `impl P`는 같은 위치에서 문맥적 식별자로 허용됩니다. `dyn P`는 동적 디스패치를 선택합니다.

#### 의존 함수 타입(Π) {#dependent-function-types-π}

`Pi` 표면 구문이 없으므로 `Pi` 생성 규칙도 존재하지 않습니다. `Π`는 의존 함수 타입에 대한 커널 내부 명칭이며, 프로그램에서는 의존 함수 자체를 작성하여 정교화(elaborate)되도록 합니다.

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v;
    out.push(x);
    out
}
```

두 형식 모두 동일한 `Ty::Pi` 노드로 정교화됩니다. `type X is Pi (n: Int) . T;`는 파스 오류이며 파서는 `.`에서 멈춥니다. [의존 타입](../language/dependent-types.md#the-two-surface-forms-of-π)을 참조하십시오.

#### 유니버스 계층 {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...`는 서술적(predicative) 계층 구조입니다.
- `Prop : Type(1)`은 명제를 분류합니다. 유니버스 검사만으로는 증명 소거(proof erasure)가 성립하지 않습니다.
- `max(u, v)`는 두 레벨 피연산자를 모두 유지합니다. `imax`는 지원되지 않습니다.
- 레벨 다형성은 제네릭에서 `universe u` 또는 `u: Level`을 사용합니다.

[language/universes.md](../language/universes.md)를 참조하십시오.

#### 텐서 리터럴과 표준 라이브러리 텐서 {#tensor-literals-and-standard-library-tensors}

고정 형상 CPU 텐서 리터럴은 `tensor<shape> Element { ... }` 표현식 생성 규칙(`tensor_literal_expr`, §2.11)을 사용하며, 구체적인 크기가 추론되어 `let` 바인딩과 원소별 연산 전반에서 형상이 검사됩니다. 표준 라이브러리의 동적 형상 텐서는 `core.math.tensor.Tensor<T>`(`DynTensor<T>`의 별칭)를 사용합니다.

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

[language/tensor-types.md](../language/tensor-types.md)를 참조하십시오.

#### 타입 정의의 선형성 {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

`type_def`(§2.4 참조)에 부착됩니다. `linear T`는 정확히 한 번 소비되어야 하며, `affine T`는 최대 한 번 소비되어야 합니다. 수식어가 없는 타입은 무제한(unrestricted)입니다. 전염 규칙(contagion rule)은 필드와 배리언트를 통해 선형성을 상위로 전파합니다. [language/linearity.md](../language/linearity.md)를 참조하십시오.

#### 큐비컬 / 의존 타입 {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* generalises Path<A>(a, b) to arbitrary dependent
                        type constructors indexed by runtime values:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### 권한 제한 타입 {#capability-restricted-types}

```ebnf
capability_type    = path_type , 'with' , capability_list ;
capability_list    = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item    = capability_name | capability_or_expr ;
capability_name    = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                   | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                   | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                   | identifier ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

서브타이핑 규칙: 권한이 상위 집합(superset)일 때 `T with [A, B, C] <: T with [A, B]`가 성립합니다.

### 2.8 프로토콜과 구현 {#2-8-protocols-and-implementations}

```ebnf
protocol_item     = protocol_function
                  | protocol_type
                  | protocol_const
                  | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type      = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                   , [ protocol_type_tail ] , ';' ;
protocol_type_tail = where_clause , [ default_type ]
                   | default_type , [ where_clause ] ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* Implementation block — supports specialization, default items, and axiom proofs *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (inherent impl) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Discharges a named axiom declared in the implemented protocol *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Associated type binding inside `implement` / `protocol` blocks.
   Top-level type definitions always use `is`; only associated-type
   bindings use `=`. *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 컨텍스트 {#2-9-contexts}

#### 컨텍스트 정의 {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### 이중 성격 컨텍스트 프로토콜 {#dual-kind-context-protocols}

```ebnf
(* Primary form *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Alternative (full symmetry with type defs) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

컨텍스트 프로토콜은 타입 바운드(`T: Logger`, 0 ns)와 주입 가능한 컨텍스트(`using [Logger]`, 5–30 ns) **모두**로 사용할 수 있습니다.

#### 컨텍스트 절(`using [...]` 시스템 — 5가지 형식) {#context-clauses-the-using-system-5-forms}

```ebnf
context_clause      = 'using' , context_spec ;
context_spec        = single_context_spec | extended_context_list ;
single_context_spec = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;

extended_context_list = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;
extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

negative_context     = '!' , context_path ;                                 (* using [!IO] *)
conditional_context  = context_path , [ context_alias ] , 'if' , compile_time_condition ;
transformed_context  = context_path , context_transform , { context_transform } , [ context_alias ] ;
named_context        = identifier , ':' , context_path
                     | context_path , 'as' , identifier ;
simple_context       = context_path , [ context_alias ] ;

context_transform    = '.' , identifier , [ '(' , [ transform_args ] , ')' ] ;
context_alias        = 'as' , identifier ;
context_condition    = 'if' , compile_time_condition ;

compile_time_condition = config_condition       (* cfg.foo *)
                       | const_condition
                       | type_constraint_condition
                       | platform_condition
                       | boolean_condition ;
```

```verum
fn handler(req: Request) -> Response
    using [
        Database.transactional(),               // 변환됨
        Logger as primary,                      // 별칭 지정
        Analytics if cfg.analytics_enabled,     // 조건부
        !Random,                                // 부정 — Random 금지
    ]
{ ... }
```

#### 컨텍스트 그룹과 `provide` {#context-groups-provide}

```ebnf
context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;

provide_stmt      = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
provide_layer     = provide_context , ';' ;
provide_single    = provide_binding , ( ';' | [ 'in' ] , block_expr ) ;
provide_multi     = provide_binding , ',' , provide_binding ,
                    { ',' , provide_binding } , block_expr ;
provide_binding   = provide_context , [ ':' , type_expr ] ,
                    [ 'as' , identifier ] , '=' , expression ;
provide_context   = identifier , { '.' , identifier } , [ type_args ] ;
```

```verum
using Pure = [!IO, !State<_>, !Random];

provide AppLayer;                                   // 레이어 확장
provide Database = db;                              // 문장 스코프 바인딩
provide Database = db in { fetch_user(id) };        // 명시적 블록 스코프
provide Db = prod_db, Logger = stderr_log { run() } // 다중 provide 블록
```

### 2.10 FFI {#2-10-ffi}

```ebnf
ffi_declaration = visibility , 'ffi' , identifier , [ 'extends' , identifier ]
                , '{' , ffi_items , '}' ;

ffi_item = ffi_function_decl
         | ffi_requires_clause
         | ffi_ensures_clause
         | ffi_memory_effects
         | ffi_thread_safety
         | ffi_error_protocol
         | ffi_ownership_spec ;

ffi_function_decl = '@extern' , '(' , string_lit , [ ',' , calling_convention_attr ] , ')' ,
                    'fn' , identifier , [ generics ] , '(' , ffi_param_list , ')' ,
                    [ '->' , type_expr ] , ';' ;

(* A foreign declaration may end in `...`, mirroring variadic C prototypes
   such as `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* Boundary contracts *)
ffi_memory_effects = 'memory_effects' , '=' , memory_effect_spec , ';' ;
memory_effect_spec = 'Pure'
                   | 'Reads' , '(' , path , ')'
                   | 'Writes' , '(' , path , ')'
                   | 'Allocates'
                   | 'Deallocates' , '(' , path , ')'
                   | memory_effect_spec , '+' , memory_effect_spec ;

ffi_error_protocol = 'errors_via' , '=' , error_mechanism , ';' ;
error_mechanism    = 'None'
                   | 'Errno'
                   | 'ReturnCode' , '(' , pattern , ')'
                   | 'ReturnValue' , '(' , expression , ')' , [ 'with' , 'Errno' ]
                   | 'Exception' ;

ffi_ownership_spec = '@ownership' , '(' , ownership_mode , ')' ;
ownership_mode     = 'transfer_to' , '=' , string_lit
                   | 'transfer_from' , '=' , string_lit
                   | 'borrow'
                   | 'shared' ;
```

모든 FFI 경계는 사전 조건, 사후 조건, 메모리 효과 주석, 스레드 안전성, 오류 프로토콜 및 소유권 이전을 포함하는 **타입 지정 계약(typed contract)**을 지닙니다. [FFI](/ko/docs/language/ffi)를 참조하십시오.

### 2.11 표현식 {#2-11-expressions}

위에서 아래로 내려가는 우선순위 사다리(가장 느슨한 결합 → 가장 강한 결합):

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
pipe_method_call    = '.' , identifier , [ type_args ] , '(' , [ arg_list ] , ')' ;
assignment_expr     = destructuring_assign | simple_assign ;

simple_assign       = implication_expr , [ assign_op , assignment_expr ] ;
implication_expr    = null_coalesce_expr , [ implication_op , implication_expr ] ;
implication_op      = '->' | 'implies' | '=>' | '<->' | 'iff' ;
null_coalesce_expr  = range_expr , [ '??' , null_coalesce_expr ] ;
range_expr          = logical_or_expr , [ range_op , logical_or_expr ] ;
logical_or_expr     = logical_and_expr , { '||' , logical_and_expr } ;
logical_and_expr    = comparison_expr , { '&&' , comparison_expr } ;
comparison_expr     = bitor_expr ,
                      { ( comparison_op , bitor_expr )
                      | ( 'is' , [ 'not' ] , pattern ) } ;
comparison_op       = '==' | '!=' | '<' | '>' | '<=' | '>=' | 'in' ;
bitor_expr          = bitxor_expr , { '|' , bitxor_expr } ;
bitxor_expr         = bitand_expr , { '^' , bitand_expr } ;
bitand_expr         = shift_expr  , { '&' , shift_expr } ;
shift_expr          = additive_expr , { ( '<<' | '>>' ) , additive_expr } ;
additive_expr       = mult_expr , { ( '+' | '-' ) , mult_expr } ;
mult_expr           = power_expr , { ( '*' | '/' | '%' ) , power_expr } ;
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* right-assoc *)
cast_expr           = unary_expr , { 'as' , type_expr } ;

unary_expr          = unary_op , unary_expr | postfix_expr ;
unary_op            = '!' | '-' | '~'
                    | '&' | '&' , 'mut'
                    | '&' , 'checked' | '&' , 'checked' , 'mut'
                    | '&' , 'unsafe'  | '&' , 'unsafe'  , 'mut'
                    | '*' ;

postfix_expr        = primary_expr , { postfix_op } ;
postfix_op          = '.' , identifier , [ type_args ] , [ call_args ]
                    | '?.' , identifier , [ type_args ] , [ call_args ]
                    | '.' , integer_lit          (* tuple index *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* propagation *)

(* `as` is NOT postfix: a prefix operator binds tighter than it, so
   `-a as Int` parses as `(-a) as Int`. *)
```

`x |> .method(args)` (`pipe_method_call`)는 `x.method(args)`로 디슈가링됩니다.

:::warning{title="연쇄 비교 불가"}
`a < b < c`는 `(a < b) < c`(좌결합)로 파싱되어 타입 오류가 발생합니다. `a < b && b < c`를 사용하십시오. 문법은 예측 가능성을 위해 Python 스타일의 연쇄 비교를 의도적으로 거부합니다.
:::

#### 구조 분해 할당 {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### 기본 표현식 {#primary-expressions}

```ebnf
primary_expr    = literal_expr
                | path_expr
                | '(' , ')'
                | '(' , expression , ')'
                | tuple_expr
                | array_expr
                | tensor_literal_expr
                | map_expr
                | set_expr
                | comprehension_expr
                | map_comprehension
                | set_comprehension
                | generator_expr
                | stream_expr
                | record_expr
                | block_expr
                | if_expr
                | match_expr
                | loop_expr
                | try_expr
                | closure_expr
                | meta_expr
                | meta_call
                | meta_function
                | quote_expr
                | async_expr
                | unsafe_expr
                | return_expr
                | throw_expr
                | break_expr
                | continue_expr
                | spawn_expr
                | yield_expr
                | select_expr
                | nursery_expr
                | forall_expr
                | exists_expr
                | inject_expr
                | typeof_expr ;

inject_expr         = 'inject' , path ;
tensor_literal_expr = 'tensor' , '<' , [ shape_params ] , '>' , type_expr , '{' , [ tensor_elements ] , '}' ;
```

`using [Log]`는 `Log.note(...)`를 이름으로 호출할 수 있게 하며, `inject Log`는 제공된 컨텍스트 인스턴스를 전달하거나 저장할 수 있는 값으로 지칭합니다.

#### 제어 흐름 {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* if-let chains *)
if_condition   = let_condition , { '&&' , let_condition } ;
let_condition  = 'let' , pattern , '=' , expression | expression ;

match_expr     = [ expression , '.' ] , 'match' , [ expression ] , '{' , match_arms , '}' ;
match_arm      = { attribute } , pattern , [ guard ] , '=>' , expression ;
guard          = 'if' , expression | 'where' , expression ;

loop_expr      = infinite_loop | while_loop | for_loop | for_await_loop ;
while_loop     = 'while' , expression , { loop_annotation } , block_expr ;
for_loop       = 'for' , pattern , 'in' , expression , { loop_annotation } , block_expr ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
               , { loop_annotation } , block_expr ;

loop_annotation = 'invariant' , expression | 'decreases' , expression ;
```

#### 클로저 {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### 비동기 / 구조적 동시성 {#async-structured-concurrency}

```ebnf
async_expr      = 'async' , block_expr ;
spawn_expr      = 'spawn' , [ 'using' , '[' , identifier_list , ']' ] , expression ;
yield_expr      = 'yield' , expression ;

select_expr     = 'select' , [ 'biased' ] , '{' , select_arms , '}' ;
select_arm      = { attribute } , pattern , '=' , await_expr , [ select_guard ] , '=>' , expression ;
await_expr      = expression , '.' , 'await' ;
select_else     = 'else' , '=>' , expression , [ ',' ] ;

nursery_expr    = 'nursery' , [ nursery_options ] , block_expr , [ nursery_handlers ] ;
nursery_options = '(' , nursery_option , { ',' , nursery_option } , ')' ;
nursery_option  = 'timeout' , ':' , expression
                | 'on_error' , ':' , ( 'cancel_all' | 'wait_all' | 'fail_fast' )
                | 'max_tasks' , ':' , expression ;
nursery_cancel  = 'on_cancel' , block_expr ;
nursery_recover = 'recover' , recover_body ;
```

#### Try / recover / finally {#try-recover-finally}

```ebnf
try_expr        = 'try' , block_expr , [ try_handlers ] ;
try_handlers    = try_recovery , [ try_finally ] | try_finally ;
try_recovery    = 'recover' , recover_body ;
recover_body    = recover_match_arms | recover_closure ;
```

#### 스트림 리터럴 및 컴프리헨션 {#stream-literals-comprehensions}

```ebnf
stream_expr     = stream_comprehension_expr | stream_literal_expr ;

comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Quote / 단계별 메타프로그래밍 {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* one $ per stage level escaped *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var`는 바로 바깥쪽의 인용 블록(스테이지 `N - 1`)으로 스플라이스(splice)되며, `$$var`는 그 상위(`N - 2`), `$$$var`는 `N - 3`으로 스플라이스됩니다.

#### 한정자(명세 및 증명) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

타입 기반(`x: Int`), 컬렉션 기반(`x in items`), 그리고 결합 형식(`x: Int in 0..100 where x > 0`)의 세 가지 형태가 지원됩니다.

#### `typeof`와 패턴 테스트 {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* runtime type info *)

(* `is` is an alternative of comparison_expr (§2.11): it binds at comparison
   precedence and takes a pattern on its right. *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 패턴 {#2-12-patterns}

```ebnf
pattern         = or_pattern ;
or_pattern      = guarded_pattern , { '|' , guarded_pattern } ;
guarded_pattern = and_pattern , [ guard ] ;
and_pattern     = primary_pattern , { '&' , primary_pattern } ;
primary_pattern = simple_pattern | active_pattern ;

simple_pattern  = literal_pattern
                | type_test_pattern
                | identifier_pattern
                | wildcard_pattern
                | rest_pattern
                | tuple_pattern
                | array_pattern
                | slice_pattern
                | stream_pattern
                | record_pattern
                | variant_pattern
                | reference_pattern
                | range_pattern ;

literal_pattern    = [ '-' ] , ( integer_lit | float_lit )
                   | string_lit | char_lit | byte_lit | bool_lit ;
type_test_pattern  = identifier , 'is' , type_expr ;
identifier_pattern = [ 'ref' ] , [ 'mut' ] , identifier , [ '@' , pattern ] ;
wildcard_pattern   = '_' ;
rest_pattern       = '..' ;
slice_pattern      = '[' , slice_pattern_elements , ']' ;
slice_pattern_elements = [ pattern , { ',' , pattern } , ',' ] , '..'
                       , [ ',' , pattern , { ',' , pattern } ] ;
stream_pattern     = 'stream' , '[' , stream_pattern_elements , ']' ;
record_pattern     = path , '{' , field_patterns , '}' ;
variant_pattern    = path , [ variant_pattern_data ] ;
variant_pattern_data = '(' , pattern_list , ')' | '{' , field_patterns , '}' ;
reference_pattern  = '&' , [ 'mut' ] , pattern ;
range_pattern      = range_bound , range_op , [ range_bound ]
                   | range_op , range_bound ;
range_bound        = [ '-' ] , integer_lit | char_lit | byte_lit ;
```

#### 활성 패턴(F# 스타일) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* total, no params *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* partial, no params *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* with params *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

전체 패턴(total pattern)은 `Bool`을 반환하고, 부분 패턴(partial pattern)은 값 추출을 위해 `Maybe<T>`를 반환합니다.

### 2.13 문장 {#2-13-statements}

```ebnf
statement       = let_stmt
                | let_else_stmt
                | provide_stmt
                | item
                | defer_stmt
                | expression_stmt ;

let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
defer_stmt      = 'defer' , defer_body | 'errdefer' , defer_body ;
defer_body      = expression , ';' | block_expr ;
expression_stmt = expression , ';' ;
```

### 2.14 상수와 정적 변수 {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 메타프로그래밍 {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Macro invocation — @ prefix only *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Built-in compile-time functions *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

`@` 접두사 파싱 우선순위(파서에 의해 결정됨):
1. `@name item …` → `attribute_item`
2. `@builtin` (`builtin ∈ meta_function_name`인 경우) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. 단독 `@name` → `at_literal`

컴파일 타임 `@name(...)` 함수의 전체 레지스트리는 [메타 함수](/ko/docs/reference/meta-functions)를 참조하십시오.

### 2.16 타입 속성(컴파일 타임 인트로스펙션) {#2-16-type-properties-compile-time-introspection}

```ebnf
type_property_expr = type_expr , '.' , type_property_name ;
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min'  | 'max'       | 'bits'
                   | 'name' | 'id' ;
```

```verum
const PTR_SIZE: Int = (&Int).size;            // 16 (ThinRef)
const FLOAT_ALIGN: Int = Float.alignment;     // 8
```

타입 속성은 선언된 레이아웃과 식별 정보를 조회하는 표준 표면 구문입니다.

### 2.17 내장 함수(`!` 접미사 없음) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

이들은 매크로가 아니라 **함수**입니다. `!` 접미사 매크로 없이 일반적인 함수 호출 구문을 사용하여 `print(f"x = {x}")`와 같이 작성합니다. [내장 함수](/ko/docs/reference/builtins)를 참조하십시오.

### 2.18 형식 증명 및 검증 {#2-18-formal-proofs-and-verification}

```ebnf
theorem_decl = { attribute } , visibility , 'theorem' , theorem_tail ;
lemma_decl   = { attribute } , visibility , 'lemma' , theorem_tail ;

theorem_tail =
    theorem_name , [ generics ] , [ '(' , [ param_list ] , ')' ] ,
    [ '->' , type_expr ] ,
    ( ':' , expression , [ where_clause ] , theorem_proof_tail
    | { theorem_contract_clause } , [ ':' , expression ] ,
      [ where_clause ] , theorem_proof_tail
    ) ;

theorem_name = identifier | keyword ;

theorem_contract_clause =
      [ 'ghost' ] , 'requires' , expression , { ',' , expression }
    | [ 'ghost' ] , 'ensures' , expression , { ',' , expression }
    | 'given' , identifier , ':' , expression
    | 'from' , identifier
    | attribute ;

(* Proof tails may be brace-delimited, bare `proof ...`, or bodyless `;`.
   Both braces are required on a braced proof body (missing `}` is E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Axioms may appear at module scope or inside protocol bodies, where they
   become proof obligations discharged via `proof_clause` at each `implement`
   site (§2.8). *)
axiom_decl     = 'axiom' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;

tactic_decl    = 'tactic' , identifier , [ generics ]
               , '(' , [ tactic_param_list ] , ')'
               , [ where_clause ] , tactic_body ;

tactic_param_list = tactic_param , { ',' , tactic_param } ;
tactic_param      = identifier , ':' , tactic_param_type
                  , [ '=' , expression ] ;
tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body       = tactic_expr | '{' , { tactic_stmt } , '}' ;
tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;

requires_clause = 'requires' , expression , { ',' , expression } ;

proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;

proof_step          = have_step | show_step | obtain_step | calc_chain | tactic_application ;
have_step           = 'have'   , identifier , ':' , expression , proof_justification ;
show_step           = 'show'   , expression , proof_justification ;
obtain_step         = 'obtain' , pattern , 'from' , expression ;
tactic_application  = tactic_expr , ';' ;

(* In a structured step, an ungrouped semicolon ends the justification;
   use commas or a parenthesized/braced tactic sequence for intermediate steps. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Tactic expressions and combinators — see Verification → Tactic DSL *)
tactic_expr =
      rewrite_tactic
    | intro_tactic
    | ( 'cases' | 'induction' ) , identifier
    | 'exact' , expression
    | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
    | tactic_expr , ';' , tactic_expr
    | '(' , tactic_expr , ')'
    | '{' , { tactic_expr , [ ';' ] } , '}'
    | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
    | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
    | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
    | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
    | 'all_goals' , '{' , tactic_expr , '}'
    | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

rewrite_tactic = ( 'rewrite' | 'rw' ) , [ '<' ] , expression ,
                 [ 'at' , identifier ] ;
intro_tactic   = 'intro' , [ identifier | '(' , [ identifier ,
                 { ',' , identifier } ] , ')' ] ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Calculational proof chains *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

계산적 증명 연쇄(calculational proof chain)를 사용한 정리 예제:

```verum
theorem sum_first_n(n: Int { self >= 0 })
    ensures sum(0..=n) == n * (n + 1) / 2
{
    proof by induction n {
        case 0 => qed
        case k + 1 => calc {
            sum(0..=k + 1)
            == { by unfold(sum) }
            sum(0..=k) + (k + 1)
            == { by ih }
            k * (k + 1) / 2 + (k + 1)
            == { by ring }
            (k + 1) * (k + 2) / 2
        }
    }
}
```

---

## 계층 3 — 오류 복구 {#layer-3-error-recovery}

파서의 복구 전략은 도구가 구현 간에 일관되게 동작하도록 문법에 인코딩되어 있습니다.

```ebnf
error_recovery  = synchronize_on_semicolon
                | synchronize_on_brace
                | synchronize_on_keyword
                | insert_missing_delimiter
                | skip_invalid_tokens ;

synchronize_on_semicolon = { token - ';' } , ';' ;
synchronize_on_brace     = { token - '}' } , '}' ;
synchronize_on_keyword   = { token - keyword } , keyword ;

insert_missing_delimiter = insert_semicolon | insert_closing_brace | insert_closing_paren ;

unclosed_delimiter_error = '(' , { token - ')' } , end_of_file
                         | '[' , { token - ']' } , end_of_file
                         | '{' , { token - '}' } , end_of_file ;
```

복구 지점: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`, `mount`. 파서는 이러한 지점 중 하나에 도달할 때까지 토큰을 건너뛴 뒤 재개하며, 연쇄적인 오류(cascading error) 없이 복구당 하나의 진단을 출력합니다.

---

## 상호 참조 {#cross-references}

| 다루고 싶은 주제가… | 참조 |
|---|---|
| 이 생성 규칙들에 대한 친절한 해설 | [언어 → 구문](/ko/docs/language/syntax) |
| 타입 시스템 표면 | [언어 → 타입](/ko/docs/language/types), [정제 타입](/ko/docs/language/refinement-types), [의존 타입](/ko/docs/language/dependent-types) |
| 패턴 심층 안내 | [언어 → 패턴](/ko/docs/language/patterns) |
| 함수, 계약 | [언어 → 함수](/ko/docs/language/functions) |
| 참조, CBGR(권한 기반 세대 참조) | [언어 → 참조](/ko/docs/language/references), [CBGR](/ko/docs/language/cbgr) |
| 컨텍스트 시스템 시맨틱스 | [언어 → 컨텍스트 시스템](/ko/docs/language/context-system) |
| 비동기 / nursery / select | [언어 → 비동기](/ko/docs/language/async-concurrency) |
| 매크로 / quote 시스템 | [언어 → 메타프로그래밍](/ko/docs/language/meta/overview) |
| FFI 경계 계약 | [언어 → FFI](/ko/docs/language/ffi) |
| 증명 DSL 시맨틱스 | [검증 → 증명](/ko/docs/verification/proofs) |
| 연산자 우선순위 표 | [레퍼런스 → 연산자](/ko/docs/reference/operators) |
| 전체 키워드 색인 | [레퍼런스 → 키워드](/ko/docs/reference/keywords) |
| 어트리뷰트 시맨틱스 | [레퍼런스 → 어트리뷰트 레지스트리](/ko/docs/reference/attribute-registry) |

## 도구 {#tooling}

`verum check`로 모든 `.vr` 소스 파일을 실제 파서 및 타입 체커에 대해 검증하십시오.

```bash
verum check path/to/file.vr
```

구문 오류는 정확한 토큰 스팬(span)과 기대된 문법 구문을 보고합니다. 기계 판독 가능한 전체 문법 소스를 직접 확인하려면 컴파일러 저장소의 `grammar/verum.ebnf`를 여십시오.
