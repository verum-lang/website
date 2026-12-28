---
sidebar_position: 1
title: Граматика (EBNF)
description: Повна лексична та синтаксична граматика Verum — авторитетна специфікація.
locale: "uk"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/uk/docs/reference/grammar-ebnf"
---

# Граматика — EBNF {#grammar-ebnf}

Формальна граматика (`grammar/verum.ebnf`) визначає повний поверхневий синтаксис
Verum; кожен парсер, інтеграція з IDE та інструмент доведення у проєкті
відповідають їй.

:::info{title="Авторитетна специфікація"}
Версія 3.0 — Формальна специфікація граматики.
Усі парсери, інструментарій IDE та інструменти доведення відповідають `grammar/verum.ebnf`.
:::

## Швидкий старт {#quick-start}

Подивіться, як базові продукції EBNF у Verum (тип-сума `type ... is`, вираз `match`,
літерал форматування `f"..."` та `fn main()`) працюють разом в одному файлі:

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

## Умовні позначення {#reading-conventions}

У граматиці використовується **ISO-стиль EBNF** із такими метасимволами:

| Позначення | Значення |
|---|---|
| `=` | визначення правила |
| `,` | конкатенація |
| `\|` | альтернатива (вибір) |
| `[...]` | необов'язковий елемент (нуль або один) |
| `{...}` | повторення (нуль або більше) |
| `(...)` | групування |
| `'literal'` або `"literal"` | термінальний символ |
| `..` | діапазон символів (наприклад, `'a'..'z'`) |
| `(* ... *)` | коментар у вихідному коді |
| `epsilon` | порожня продукція |

Імена правил записуються в **`snake_case`**. Термінали беруться в лапки.

## Принципи проєктування, закладені в граматику {#design-principles-encoded-in-the-grammar}

Кожна продукція відображає усвідомлене мовне рішення. Шість із них пронизують усю граматику:

1. **Мінімальний базовий зарезервований словник** — `let`, `fn` та `is` є трьома
   базовими зарезервованими ключовими словами, і ще 51 токен заборонено в позиції
   зв'язування змінних (загалом 54 незв'язувані ідентифікатори); усі інші ключові
   слова є контекстними. Див. [Ключові слова](/uk/docs/reference/keywords).
2. **Уніфіковані визначення типів** — `type T is …` охоплює записи, варіанти,
   протоколи, сигма-типи, індуктивні/коіндуктивні типи, псевдоніми та
   екзистенційні типи.
3. **Явна система контекстів** — `using [...]` оголошує контексти часу виконання,
   від яких залежить функція.
4. **Трирівневі посилання** — `&T`, `&checked T`, `&unsafe T`.
5. **Жодних макросів із суфіксом `!`** — кожна конструкція часу компіляції використовує `@`.
6. **Оператор `is` замінює макроси перевірки шаблонів** — шаблони є повноправними
   елементами у виразах (`value is Some(x)`).

---

## Шар 1 — Лексична граматика {#layer-1-lexical-grammar}

### 1.1 Пробільні символи та коментарі {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Блокові коментарі **вкладаються** на довільну глибину (`/* outer /* inner */ still outer */`),
що ітеративно відстежується зі стеком `O(1)` нативним сканером на чистому Rust
(`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`).
Документаційні коментарі є поверхневим синтаксичним цукром (`///` → `@doc("…")`).

### 1.2 Ідентифікатори {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` і `digit` допускають Unicode (`unicode_letter`, `unicode_digit`) на додачу
до ASCII — вихідний код Verum повністю підтримує Unicode. Імена параметрів типу
за домовленістю записуються у стилі UpperCamelCase.

### 1.3 Ключові слова {#1-3-keywords}

#### Базові зарезервовані слова (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Ці три базові токени зарезервовані скрізь і ніколи не можуть використовуватися як
ідентифікатори.

#### Групи ключових слів граматики та `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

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

(* Токени лексера, зарезервовані в позиції зв'язування, що не належать до груп вище *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

У позиції зв'язування змінних (`let <name> = ...`, параметри функцій та
зв'язування в шаблонах) **54 ідентифікатори є незв'язуваними**:

- **3 базові зарезервовані ключові слова**: `let`, `fn`, `is`.
- **45 додаткових ключових слів, які відхиляються з помилкою `error<E071>`** у
  `crates/verum_fast_parser/src/pattern.rs` (загалом 48 ключових слів `E071`,
  включно зі словами керування потоком, `view`, `checked`, `async`, `move`, `in`,
  `as`, `type`, `where`, `with`, `const`, `static`, `unsafe`, `public`,
  `pub`, `private`, `mount`, `try`, `throw`, `throws`, `defer`, `errdefer`,
  `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`, `inductive`,
  `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`, `typeof`,
  `unknown`).
- **6 спеціальних токенів шаблонів, літералів або одержувача (`receiver`)**: `mut`, `ref`, `true`,
  `false`, `self`, `Self`.

Див. [Ключові слова](/uk/docs/reference/keywords) для повної трирівневої класифікації
усіх зарезервованих, незв'язуваних та контекстних ключових слів.

`default` не є ключовим словом лексера — воно розбирається як звичайний ідентифікатор і
перевіряється контекстно всередині `impl_item`, щоб `fn default()` і `T.default()`
розбиралися коректно. `cog` є канонічним ключовим словом кореневого модуля; `crate_alias = 'crate'`
лекситься в той самий токен для сумісності.

### 1.4 Літерали {#1-4-literals}

#### 1.4.1 Числові літерали {#1-4-1-numeric}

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

Підкреслення дозволені будь-де всередині цифр (`1_000_000`); перед десятковим,
вісімковим або двійковим суфіксом підкреслення не обов'язкове (`42i32`).
Шістнадцяткові літерали використовують підкреслення перед суфіксом (`0xFF_u8`), щоб уникнути
неоднозначності із шістнадцятковими цифрами. Лексер також підтримує науковий запис
дійсних чисел без десяткової крапки (`1e10`) та шістнадцяткові числа з рухомою комою IEEE 754 (`0x1.8p10`).

#### 1.4.2 Текст, байти та символи {#1-4-2-text-bytes-and-characters}

Verum має **дві форми текстових літералів** (навмисно мінімалістичні):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Потрійні лапки (`"""..."""`) **завжди є сирими (raw) та підтримують багаторядковість**. Щоб вставити
`"""` буквально, подвойте лапки (`"""" ... """"`). Сирі рядки у стилі Rust (`r#"…"#`)
не входять до канонічного синтаксису. Однобайтові літерали (`b'x'`,
`b'\n'`, `b'\x41'`) утворюють `Byte` (`UInt8`) і є валідними як у виразах,
так і в шаблонах.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 Рядки форматування (інтерполяція) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

Можна інтерполювати довільні вирази: `f"x = {x}, y = {y + 1:.3}"`.
Рядок у потрійних лапках `f"""..."""` поєднує сирий багаторядковий текст з інтерполяцією
`{...}`.

#### 1.4.4 Теговані літерали {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

Тег формату призначає виділений номінальний семантичний тип за категорією:

| Категорія | Теги |
|---|---|
| Обмін даними | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Мови запитів | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Зіставлення зі зразком | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Ідентифікатори | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Часові | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Мережеві | `ip`, `cidr`, `mac`, `host` |
| Версіонування / кодування | `ver`, `semver`, `b64`, `hex`, `pct` |
| Структуровані | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Код / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| Наукові | `chem`, `music`, `geo` |
| Користувацькі | будь-який `identifier` |

Під час перевірки типів теги на кшталт `json#"…"`, `sql#"""…"""`, `rx#"…"`
та `url#"…"` отримують відповідні семантичні типи (`JsonValue`,
`SqlQuery`, `Regex`, `Url`, …) замість `Text`. Валідація вмісту під час
компіляції через `LiteralRegistry` виконується у `MacroExpansionPhase`
(`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`),
тоді як стандартний конвеєр CLI
`verum check` / `verum run` наразі призначає номінальний тип без
перевірки вмісту літерала; див.
[Теговані літерали](/uk/docs/language/tagged-literals).

#### 1.4.5 Складені та контекстно-адаптивні літерали {#1-4-5-composite-context-adaptive-literals}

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

#### 1.4.6 Логічні літерали {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 Оператори {#1-5-operators}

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

`implies` та `<->` є специфікаційними зв'язками, що приймаються у `requires`,
`ensures` та твердженнях доведень. У звичайному виразі часу виконання пишіть
`!a || b` для імплікації.

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Повний пріоритет операторів див. у розділі [Оператори](/uk/docs/reference/operators).

### 1.6 Пунктуація {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Шар 2 — Синтаксична граматика {#layer-2-syntactic-grammar}

### 2.1 Програми та елементи {#2-1-programs-and-items}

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

**Шар (layer)** — це іменована група зв'язувань `provide`, а шари
компонуються за допомогою `+`:

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

Форма композиції бере шари зліва направо; порядок ініціалізації
виводиться із залежностей між наданими контекстами, тож
порядок запису не є порядком виконання.

### 2.2 Видимість та атрибути {#2-2-visibility-and-attributes}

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

`@verify` обирає **семантичну стратегію**, а не конкретний
розв'язувач — компілятор сам вибирає адаптер або портфоліо згідно з маршрутизатором.
Див. [Маршрутизація SMT](/uk/docs/verification/smt-routing).

Тринадцять канонічних стратегій у `verify_strategy` впорядковані за
строго монотонною шкалою ν-ординалів (повну шкалу див. у розділі
[Поступова верифікація](/uk/docs/verification/gradual-verification)).
Спискова форма задає ланцюжок відкату:
`@verify([proof, static, runtime])` спершу запускає `proof`; у разі невдачі
переходить до `static`, а потім до `runtime`. Ланцюжки записуються від
найбільш довіреної стратегії до найменш довіреної; ядро відхиляє ланцюжки, що порушують
монотонність, як-от `@verify([runtime, proof])`.

#### Класифікація атрибутів {#attribute-classification}

Атрибути Verum поділяються на два архітектурні класи:

**1. Внутрішні типізовані атрибути компілятора** — розпізнаються за іменем у
парсері; їхня семантична форма міститься у
`verum_ast::attr::typed::*`, оскільки проходи компілятора (TCB, конвеєр,
обхідник аудиту та драйвер CLI) виконують диспетчеризацію за ними під час компіляції:

| Атрибут | Роль | Точка диспетчеризації |
|---|---|---|
| `@verify(strategy)` | Вибір рівня на шкалі верифікації | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | Аксіома фреймворку на довіреній межі | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | Міжфреймворковий міст перекладу | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | Видобування програм, свідчень і контрактів | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | Анотація актичного втілення | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Маркер доступності Diakrisis | обхідник аудиту |
| `@quantity(0 \| 1 \| omega)` | Кратність кількісного типу | засіб перевірки типів |
| `@derive(Protocol, ...)` | Виведення протоколів | макроси виведення (`derive`) |
| `@cfg(...)` | Умовна компіляція (охоплює один елемент або `@cfg(...) { ... }`) | прохід умовної компіляції |
| `@inline` / `@cold` / `@repr(C)` / тощо | Підказки кодогенерації та розміщення в пам'яті | кодогенерація |
| `@arch_module(...)` | Архітектурна форма модуля [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` і фаза компілятора ATS-V |

**2. Дорадчі атрибути метасистеми** — розбираються через узагальнену форму
`identifier(args)`; семантична валідація міститься у
`core/meta/diakrisis_attrs.vr` (та інших метамодулях). Розширення парсера
не потрібне, і користувачі можуть визначати аналогічні класифікатори
у власних метамодулях:

| Атрибут | Роль | Метафункція |
|---|---|---|
| `@effect(kind)` | Маркер актичної обчислювальної категорії | `parse_effect_attr` |
| `@infinity_category(level)` | Маркер вищокатегорного рівня | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Анотація автопоетичної системи | `parse_autopoietic` |
| `@ludic_design` | Класифікація дизайну людіки | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Межа нормалізації усунення перетину | `parse_cut_elimination` |

**Архітектурний принцип:** *типізовані атрибути зарезервовані для
внутрішньої диспетчеризації компілятора там, де важливі продуктивність або обмеження TCB*.
Дорадчі маркери, що не беруть участі у внутрішній диспетчеризації компілятора, належать
до метасистеми — без роздування граматики, з можливістю розширення користувачем та єдиним джерелом
істини у вихідному коді `.vr`.

#### ATS-V `@arch_module(...)` — Архітектурна система типів {#ats-v-archmodule-architectural-type-system}

Типізований атрибут `@arch_module(...)` приймає **іменовані аргументи**, що розбираються через
узагальнену форму `attribute_args = named_arg_list` (без нової продукції граматики).
Кожне поле повторно використовує канонічний синтаксис Verum: конструктори варіантів для полів типу переліку,
літерали списків для колекцій та шляхи ідентифікаторів для посилань.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — Конструктивна
    cve_closure_V_strategy = certified,          // V — шкала @verify
    cve_closure_E = AuthenticationServer,        // E — Виконувана точка входу
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

Фаза ATS-V розбирає іменовані аргументи `@arch_module(...)` у канонічний
запис `Shape`, виконує перевірки на архітектурні антипатерни за каталогом і
видає структуровані діагностичні повідомлення, розраховані як на машинних, так і на людських споживачів.

Див. [Архітектура як типи](../architecture-types/index.md) для повного опису поверхні
архітектурної системи типів та
[каталог антипатернів](../architecture-types/anti-patterns/overview.md) для
довідника патернів.

### 2.3 Модулі та імпорти {#2-3-modules-and-imports}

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

`cog` — канонічне написання кореневого модуля (`cog.math.Vector`, `public(cog)`);
`crate` лекситься в той самий токен для сумісності. `mount` із видимістю `public`
реекспортує підключені елементи як частину публічного інтерфейсу охоплюючого модуля.

### 2.4 Визначення типів — уніфікований синтаксис `is` {#2-4-type-definitions-unified-is-syntax}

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

**Індуктивний** тип задається своїми конструкторами і є обґрунтованим — кожне
значення скінченне, тому структурна рекурсія по ньому завершується:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

**Коіндуктивний** тип задається своїми деструкторами — спостереженнями, які можна
зробити над ним — і його значення можуть бути нескінченними. Саме такі типи породжують
функції `cofix`, що оцінюються за продуктивністю, а не за завершуваністю:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` — прийнятий варіант запису тієї самої ідеї у формі запису, де кожне
поле є спостереженням. Для лексера це звичайний ідентифікатор, а не ключове слово:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Записи, варіанти та вищі індуктивні типи {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Типи-записи в позиції типу приймають необов'язкове розширення рядка наприкінці
   для поліморфізму рядків (row polymorphism). Закритий запис опускає `| r`;
   розширюваний запис захоплює додаткові поля в змінній рядка. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

Вищі індуктивні типи (HIT) оголошують конструктори шляхів або з кінцевими
точками діапазону (`= a..b`, вкладаючи взяті в дужки діапазони для вищих клітин), або з
анотаціями типу шляху, як у `core/math/hott.vr`:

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

Імена варіантів існують у власному просторі імен (`Type.Variant`), тому контекстні
слова та імена конструкторів не конфліктують із локальними змінними.

#### Сигма-типи (типи залежних пар) {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### Протоколи {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### Уточнення {#refinements}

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

### 2.5 Функції {#2-5-functions}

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

fn_keyword          = 'fn' , [ '*' ] ;             (* fn* = генератор *)
function_modifiers  = [ 'pure' ] , [ meta_modifier ] , [ 'async' ] , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;
meta_modifier       = 'meta' , [ '(' , stage_level , ')' ] ;
stage_level         = integer_lit ;

throws_clause       = 'throws' , '(' , error_type_list , ')' ;
error_type_list     = type_expr , { '|' , type_expr } ;

(* Контракти функцій часу виконання: послідовність речень після сигнатури,
   незалежна від типу повернення. `@ghost` позначає стерті речення лише для доведення. *)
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

**Порядок модифікаторів** фіксований і примусово забезпечується граматикою: `pure → meta(N) → async → cofix → unsafe`.

| Модифікатор | Семантика |
|---|---|
| `pure` | Перевірена компілятором чиста обчислювальна властивість (без вводу/виводу та зовнішніх мутацій) |
| `meta`, `meta(N)` | Виконання під час компіляції; поетапне на рівні `N` |
| `async` | Асинхронний контекст функції, що дозволяє `.await` у її тілі (виклики виконуються негайно й повертають оголошений тип результату; для відкладеного виконання використовуйте `spawn` або явні значення `Future<Output = T>`) |
| `cofix` | Коіндуктивна нерухома точка; тіло має бути `copattern_body` |
| `unsafe` | Дозволяє небезпечні операції, що потребують ручного доведення безпеки |

#### Параметри {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

Безпечна синхронна функція може застосувати `@noescape` до іменованого керованого
посилання або керованого одержувача (`receiver`). Запозичення завершується на межі виклику.
Перевизначення протоколу успадковує цю вимогу для відповідного одержувача
або аргументу.

### 2.6 Узагальнення (Generics) {#2-6-generics}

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

context_param       = 'using' , identifier ;                  (* поліморфізм контекстів *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### Можливості рівня типів {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Типи {#2-7-types}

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

#### Посилання (три рівні), сирі вказівники та часи життя {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — кероване посилання CBGR Рівня 0 (`ThinRef` 16 байтів або `FatRef` 32 байти).
- `&checked T` / `&checked mut T` — верифіковане аналізом втечі (escape analysis) посилання Рівня 1 (0 нс перевірки під час виконання).
- `&unsafe T` / `&unsafe mut T` — неперевірене посилання Рівня 2 (0 нс, ручне доведення безпеки).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — сирі та MMIO-вказівники для FFI й низькорівневого системного коду.
- `lifetime` (`'a`, `'static`) — лекситься й розбирається для сумісності та діагностики, після чого **відкидається CBGR**; анотації часу життя не накладають жодних обмежень перевірки типів, оскільки безпека пам'яті забезпечується через покоління CBGR.

#### Функціональні типи {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Ранг-2: функціональний тип квантифікує власні параметри типу *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

Іменований параметр у `callable_input` перебуває в області видимості для наступних типів параметрів і
типу повернення, підтримуючи сигнатури залежних функцій.

#### Статичні та динамічні типи протоколів {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` — канонічний статичний тип протоколу (мономорфізується під час компіляції,
відповідаючи `implement P for T` на рівні елементів); `impl P` приймається як
контекстний ідентифікатор у тій самій позиції. `dyn P` обирає динамічну диспетчеризацію.

#### Типи залежних функцій (Π) {#dependent-function-types-π}

Окремої продукції `Pi` немає, оскільки немає поверхневого синтаксису `Pi`.
`Π` — це назва в ядрі для типу залежної функції; програма
записує саму залежну функцію, і система типів розробляє її (elaboration):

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

Обидві форми перетворюються на той самий вузол `Ty::Pi`. `type X is Pi (n: Int) . T;`
є синтаксичною помилкою — парсер зупиняється на `.`. Див.
[залежні типи](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Ієрархія універсумів {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` — предикативна ієрархія.
- `Prop : Type(1)` класифікує твердження; сама лише перевірка універсумів не встановлює стирання доведень.
- `max(u, v)` зберігає обидва операнди рівня. `imax` не підтримується.
- Поліморфізм рівнів використовує `universe u` або `u: Level` в узагальненнях.

Див. [language/universes.md](../language/universes.md).

#### Тензорні літерали та тензори стандартної бібліотеки {#tensor-literals-and-standard-library-tensors}

Фіксовані за формою CPU-літерали тензорів використовують продукцію виразу
`tensor<shape> Element { ... }` (`tensor_literal_expr`, §2.11), де конкретні
розмірності виводяться й перевіряються на узгодженість форм у зв'язуваннях
`let` та поелементних операціях. Динамічно типізовані за формою тензори у
стандартній бібліотеці використовують `core.math.tensor.Tensor<T>` (псевдонім
`DynTensor<T>`):

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

Див. [language/tensor-types.md](../language/tensor-types.md).

#### Лінійність у визначеннях типів {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Додається до `type_def` (див. §2.4). `linear T` має бути спожитий
рівно один раз; `affine T` — щонайбільше один раз. Некваліфіковані типи є
необмеженими. Правило зараження поширює лінійність угору через
поля та варіанти; див. [language/linearity.md](../language/linearity.md).

#### Кубічні / залежні конструкції {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* узагальнює Path<A>(a, b) на довільні залежні конструктори типів,
                        індексовані значеннями часу виконання:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Типи, обмежені повноваженнями {#capability-restricted-types}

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

Правило підтипізації: `T with [A, B, C] <: T with [A, B]`, коли повноваження
є надмножиною.

### 2.8 Протоколи та реалізації {#2-8-protocols-and-implementations}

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

(* Блок реалізації — підтримує спеціалізацію, елементи за замовчуванням і доведення аксіом *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (власна реалізація) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Закриває іменовану аксіому, оголошену в реалізованому протоколі *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Зв'язування асоційованого типу всередині блоків `implement` / `protocol`.
   Визначення типів верхнього рівня завжди використовують `is`; лише зв'язування
   асоційованих типів використовують `=`. *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 Контексти {#2-9-contexts}

#### Визначення контекстів {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### Двоїсті контекстні протоколи {#dual-kind-context-protocols}

```ebnf
(* Основна форма *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Альтернативна форма (повна симетрія з визначеннями типів) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Контекстний протокол можна використовувати **і** як обмеження типу (`T: Logger`,
0 нс), **і** як ін'єктований контекст (`using [Logger]`, 5–30 нс).

#### Контекстні речення (система `using [...]` — 5 форм) {#context-clauses-the-using-system-5-forms}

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
        Database.transactional(),               // трансформований
        Logger as primary,                      // із псевдонімом
        Analytics if cfg.analytics_enabled,     // умовний
        !Random,                                // негативний — заборонити Random
    ]
{ ... }
```

#### Групи контекстів і `provide` {#context-groups-provide}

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

provide AppLayer;                                   // розгортання шару
provide Database = db;                              // зв'язування в межах інструкції
provide Database = db in { fetch_user(id) };        // явна область видимості блоку
provide Db = prod_db, Logger = stderr_log { run() } // блок із кількома provide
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

(* Зовнішнє оголошення може закінчуватися на `...`, відображаючи варіадичні прототипи C,
   як-от `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* Контракти на межі *)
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

Кожна межа FFI несе **типізований контракт** — передумови,
післяумови, анотації ефектів пам'яті, потокобезпечність, протокол
помилок і передачу володіння. Див. [FFI](/uk/docs/language/ffi).

### 2.11 Вирази {#2-11-expressions}

Шкала пріоритетів, згори донизу (від найслабшого → до найсильнішого зв'язування):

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
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* правоасоціативний *)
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
                    | '.' , integer_lit          (* індекс кортежу *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* поширення помилки *)

(* `as` НЕ є постфіксним: префіксний оператор зв'язує сильніше за нього, тож
   `-a as Int` розбирається як `(-a) as Int`. *)
```

`x |> .method(args)` (`pipe_method_call`) розгортається в `x.method(args)`.

:::warning{title="Жодних ланцюжків порівнянь"}
`a < b < c` розбирається як `(a < b) < c` (лівоасоціативно) — помилка типів.
Використовуйте `a < b && b < c`. Граматика навмисно відхиляє ланцюжки в стилі Python
заради передбачуваності.
:::

#### Деструктуруюче присвоювання {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Первинні вирази {#primary-expressions}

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

`using [Log]` робить `Log.note(...)` доступним для виклику за іменем; `inject Log`
іменує наданий екземпляр контексту як значення — для подальшої передачі або збереження.

#### Керування потоком виконання {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* ланцюжки if-let *)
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

#### Замикання {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Асинхронність / структурована конкурентність {#async-structured-concurrency}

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

#### Літерали потоків і генератори списків {#stream-literals-comprehensions}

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

#### Цитування (quote) / етапне метапрограмування {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* один $ на кожен рівень етапу, з якого виконується вихід *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` підставляється у безпосередньо охоплюючий `quote` (етап `N - 1`);
`$$var` — у батьківський (`N - 2`); `$$$var` — у `N - 3`; і так далі.

#### Квантори (специфікації та доведення) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Підтримуються три форми: на основі типу (`x: Int`), на основі колекції (`x in items`)
та комбінована (`x: Int in 0..100 where x > 0`).

#### `typeof` і перевірка шаблону {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* інформація про тип часу виконання *)

(* `is` є альтернативою в comparison_expr (§2.11): він зв'язується з пріоритетом
   порівняння та приймає шаблон праворуч. *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Шаблони {#2-12-patterns}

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

#### Активні шаблони (у стилі F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* тотальний, без параметрів *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* частковий, без параметрів *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* із параметрами *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Тотальні шаблони повертають `Bool`; часткові шаблони повертають `Maybe<T>` для
видобування значення.

### 2.13 Інструкції {#2-13-statements}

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

### 2.14 Константи та статичні змінні {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 Метапрограмування {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Виклик макросу — лише з префіксом @ *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Вбудовані функції часу компіляції *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Пріоритет розбору префікса `@` (визначається парсером):
1. `@name item …` → `attribute_item`
2. `@builtin` (де `builtin ∈ meta_function_name`) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. голий `@name` → `at_literal`

Повний реєстр функцій часу компіляції `@name(...)` див. у розділі
[Метафункції](/uk/docs/reference/meta-functions).

### 2.16 Властивості типів (інтроспекція під час компіляції) {#2-16-type-properties-compile-time-introspection}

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

Властивості типів є канонічним інтерфейсом для оголошеного розміщення в пам'яті та ідентичності типу.

### 2.17 Вбудовані функції (без суфікса `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Це **функції**, а не макроси. Пишіть `print(f"x = {x}")` зі звичайним
синтаксисом виклику функцій, без жодних макросів із суфіксом `!`.
Див. [Вбудовані функції](/uk/docs/reference/builtins).

### 2.18 Формальні доведення та верифікація {#2-18-formal-proofs-and-verification}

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

(* Завершення доведення можуть бути у фігурних дужках, голим `proof ...` або без тіла `;`.
   Обидві фігурні дужки обов'язкові для тіла в дужках (відсутність `}` — помилка E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Аксіоми можуть з'являтися в області видимості модуля або всередині тіл протоколів,
   де вони стають зобов'язаннями доведення, що закриваються через `proof_clause`
   у кожному місці `implement` (§2.8). *)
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

(* У структурованому кроці незгрупована крапка з комою завершує обґрунтування;
   використовуйте коми або послідовність тактик у круглих/фігурних дужках для проміжних кроків. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Вирази та комбінатори тактик — див. Верифікація → DSL тактик *)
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

(* Обчислювальні ланцюжки доведення *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

Приклад теореми з обчислювальним ланцюжком доведення:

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

## Шар 3 — Відновлення після помилок {#layer-3-error-recovery}

Стратегії відновлення парсера закодовані в граматиці, щоб інструментарій
поводився узгоджено в усіх реалізаціях.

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

Точки відновлення: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. Парсер пропускає токени, доки не досягне однієї з них, і відновлює роботу,
видаючи одне діагностичне повідомлення на кожне відновлення без каскадування помилок.

---

## Перехресні посилання {#cross-references}

| Про що хочете прочитати… | Див. |
|---|---|
| Зрозумілий огляд цих продукцій | [Мова → Синтаксис](/uk/docs/language/syntax) |
| Поверхня системи типів | [Мова → Типи](/uk/docs/language/types), [Типи-уточнення](/uk/docs/language/refinement-types), [Залежні типи](/uk/docs/language/dependent-types) |
| Детальний огляд шаблонів | [Мова → Шаблони](/uk/docs/language/patterns) |
| Функції, контракти | [Мова → Функції](/uk/docs/language/functions) |
| Посилання, CBGR | [Мова → Посилання](/uk/docs/language/references), [CBGR](/uk/docs/language/cbgr) |
| Семантика системи контекстів | [Мова → Система контекстів](/uk/docs/language/context-system) |
| Асинхронність / nursery / select | [Мова → Асинхронність](/uk/docs/language/async-concurrency) |
| Система макросів / цитування | [Мова → Метапрограмування](/uk/docs/language/meta/overview) |
| Контракти межі FFI | [Мова → FFI](/uk/docs/language/ffi) |
| Семантика DSL доведень | [Верифікація → Доведення](/uk/docs/verification/proofs) |
| Таблиця пріоритетів операторів | [Довідник → Оператори](/uk/docs/reference/operators) |
| Повний індекс ключових слів | [Довідник → Ключові слова](/uk/docs/reference/keywords) |
| Семантика атрибутів | [Довідник → Реєстр атрибутів](/uk/docs/reference/attribute-registry) |

## Інструментарій {#tooling}

Перевіряйте будь-який вихідний файл `.vr` за допомогою активного парсера та засобу перевірки типів командою
`verum check`:

```bash
verum check path/to/file.vr
```

Синтаксичні помилки повідомляють точний діапазон токена та очікувану конструкцію граматики.
Щоб безпосередньо переглянути повний машиночитаний вихідний код граматики, відкрийте
`grammar/verum.ebnf` у репозиторії компілятора.
