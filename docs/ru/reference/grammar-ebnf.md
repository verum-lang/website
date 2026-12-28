---
sidebar_position: 1
title: Грамматика (EBNF)
description: Полная лексическая и синтаксическая грамматика Verum — авторитетная спецификация.
locale: "ru"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "77cd440f464c49cc"
slug: "/ru/docs/reference/grammar-ebnf"
---

# Грамматика — EBNF {#grammar-ebnf}

Формальная грамматика (`grammar/verum.ebnf`) определяет полный поверхностный синтаксис
Verum; ей соответствует каждый парсер, интеграция с IDE и инструмент доказательства
в проекте.

:::info{title="Авторитетная спецификация"}
Версия 3.0 — Формальная спецификация грамматики.
Все парсеры, инструменты IDE и средства доказательства соответствуют `grammar/verum.ebnf`.
:::

## Быстрый старт {#quick-start}

Посмотрите, как базовые продукции EBNF Verum (тип-сумма `type ... is`, выражение
`match`, литерал форматирования `f"..."` и `fn main()`) работают вместе в
одном файле:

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

## Соглашения о чтении {#reading-conventions}

В грамматике используется **нотация EBNF в стиле ISO** со следующими метасимволами:

| Обозначение | Значение |
|---|---|
| `=` | определение правила |
| `,` | конкатенация |
| `\|` | альтернатива |
| `[...]` | опционально (ноль или один раз) |
| `{...}` | повторение (ноль или более раз) |
| `(...)` | группировка |
| `'literal'` или `"literal"` | терминальный символ |
| `..` | диапазон символов (например, `'a'..'z'`) |
| `(* ... *)` | комментарий в исходнике |
| `epsilon` | пустая продукция |

Имена правил записываются в стиле **`snake_case`**. Терминалы заключаются в кавычки.

## Принципы проектирования, заложенные в грамматике {#design-principles-encoded-in-the-grammar}

Каждая продукция отражает осознанное языковое решение. Шесть принципов пронизывают всю грамматику:

1. **Минимальный базовый зарезервированный словарь** — `let`, `fn` и `is` являются 3 базовыми
   зарезервированными ключевыми словами, ещё 51 токен запрещён в позиции связывания
   переменных (всего 54 несвязываемых идентификатора); все остальные ключевые слова
   являются контекстными. См. [Ключевые слова](/ru/docs/reference/keywords).
2. **Единые определения типов** — `type T is …` охватывает записи, варианты,
   протоколы, сигма-типы, индуктивные и коиндуктивные типы, псевдонимы и
   экзистенциальные типы.
3. **Явная система контекстов** — `using [...]` объявляет контексты времени выполнения,
   от которых зависит функция.
4. **Трёхуровневые ссылки** — `&T`, `&checked T`, `&unsafe T`.
5. **Никаких макросов с суффиксом `!`** — каждая конструкция времени компиляции использует `@`.
6. **Оператор `is` заменяет макросы проверки образцов** — образцы являются первоклассными
   сущностями в выражениях (`value is Some(x)`).

---

## Уровень 1 — Лексическая грамматика {#layer-1-lexical-grammar}

### 1.1 Пробельные символы и комментарии {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Блочные комментарии **вкладываются** на произвольную глубину (`/* внешний /* внутренний */ снова внешний */`),
что итеративно отслеживается с затратами стека `O(1)` нативным сканером на чистом Rust
(`crates/verum_lexer/src/scanner.rs`, `Scanner::skip_trivia`).
Документирующие комментарии являются поверхностным синтаксическим сахаром (`///` → `@doc("…")`).

### 1.2 Идентификаторы {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` и `digit` допускают Unicode (`unicode_letter`, `unicode_digit`)
в дополнение к ASCII — исходный код Verum полностью поддерживает Unicode. Имена
параметров типа по соглашению записываются в стиле UpperCamelCase.

### 1.3 Ключевые слова {#1-3-keywords}

#### Базовые зарезервированные (3) {#core-reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Эти три базовых токена зарезервированы повсеместно и никогда не могут использоваться
в качестве идентификаторов.

#### Группы ключевых слов грамматики и `lexer_only_reserved` {#grammar-keyword-groups-and-lexeronlyreserved}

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

(* Токены лексера, зарезервированные в позиции связывания и не входящие в группы выше *)
lexer_only_reserved = 'as' | 'checked' | 'cofix' | 'coinductive' | 'extern'
                    | 'false' | 'in' | 'inductive' | 'inject' | 'lift'
                    | 'move' | 'private' | 'quote' | 'ref' | 'throw'
                    | 'true' | 'typeof' | 'unknown' | 'view' | 'with' ;

keyword             = reserved_keyword | primary_keyword | control_flow
                    | async_keywords | modifiers | ffi_keywords
                    | module_keywords | additional_keywords | proof_keywords
                    | lexer_only_reserved ;
```

В позиции связывания переменных (`let <name> = ...`, параметры функций и
связывания в образцах) **54 идентификатора являются несвязываемыми**:

- **3 базовых зарезервированных ключевых слова**: `let`, `fn`, `is`.
- **45 дополнительных ключевых слов, отклоняемых с `error<E071>`** в
  `crates/verum_fast_parser/src/pattern.rs` (всего 48 ключевых слов `E071`,
  включая слова управления потоком, `view`, `checked`, `async`, `move`, `in`,
  `as`, `type`, `where`, `with`, `const`, `static`, `unsafe`, `public`,
  `pub`, `private`, `mount`, `try`, `throw`, `throws`, `defer`, `errdefer`,
  `finally`, `ffi`, `extern`, `affine`, `linear`, `tensor`, `inductive`,
  `coinductive`, `cofix`, `decreases`, `inject`, `quote`, `lift`, `typeof`,
  `unknown`).
- **6 специальных токенов образцов, литералов или получателя**: `mut`, `ref`, `true`,
  `false`, `self`, `Self`.

См. [Ключевые слова](/ru/docs/reference/keywords) для полной 3-уровневой классификации
всех зарезервированных, несвязываемых и контекстных ключевых слов.

`default` не является ключевым словом лексера — оно разбирается как обычный идентификатор и
проверяется контекстно внутри `impl_item`, чтобы `fn default()` и `T.default()`
разбирались чисто. `cog` является каноническим ключевым словом корневого модуля; `crate_alias = 'crate'`
лексически преобразуется в тот же токен для совместимости.

### 1.4 Литералы {#1-4-literals}

#### 1.4.1 Числовые {#1-4-1-numeric}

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

Подчёркивания допускаются в любом месте внутри цифр (`1_000_000`); перед
десятичным, восьмеричным или двоичным суффиксом подчёркивание не требуется (`42i32`).
Шестнадцатеричные литералы используют подчёркивание перед суффиксом (`0xFF_u8`), чтобы
исключить неоднозначность с шестнадцатеричными цифрами. Лексер также поддерживает научную
запись чисел с плавающей точкой без десятичной точки (`1e10`) и шестнадцатеричные числа
с плавающей точкой стандарта IEEE 754 (`0x1.8p10`).

#### 1.4.2 Текст, байты и символы {#1-4-2-text-bytes-and-characters}

В Verum есть **две формы текстовых литералов** (намеренно минималистичных):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;

byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
byte_lit        = 'b' , "'" , ( byte_string_char | byte_escape_seq ) , "'" ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Тройные кавычки (`"""..."""`) **всегда сырые (raw) и поддерживают многострочность**. Чтобы
вставить `"""` буквально, удвойте кавычки (`"""" ... """"`). Сырые строки в стиле Rust
`r#"…"#` не входят в канонический синтаксис. Однобайтовые литералы (`b'x'`,
`b'\n'`, `b'\x41'`) создают значение типа `Byte` (`UInt8`) и допустимы как в
выражениях, так и в образцах.

```ebnf
escape_seq      = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                        | '\' | '"' | "'"
                        | 'x' , hex_digit , hex_digit
                        | 'u' , '{' , hex_sequence , '}' ) ;
byte_escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | '\' | "'" | '"'
                        | ( 'x' , hex_digit , hex_digit ) ) ;
```

#### 1.4.3 Форматные строки (интерполяция) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolated_prefix = 'f' | 'fmt' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
format_spec         = { format_spec_char } ;
format_spec_char    = letter | digit | '.' | '<' | '>' | '^' | '+' | '-' | ' ' | '#' | '0' ;
```

Допускается интерполяция произвольных выражений: `f"x = {x}, y = {y + 1:.3}"`.
Форма с тройными кавычками `f"""..."""` объединяет сырой многострочный текст с
интерполяцией `{...}`.

#### 1.4.4 Тегированные литералы {#1-4-4-tagged-literals}

```ebnf
tagged_literal       = format_tag , '#' , tagged_content ;
tagged_content       = plain_string | raw_multiline ;

tagged_interpolated  = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

Тег формата присваивает выделенный номинальный семантический тип по категории:

| Категория | Теги |
|---|---|
| Обмен данными | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Языки запросов | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Сопоставление с образцом | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Идентификаторы | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Время и даты | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Сеть | `ip`, `cidr`, `mac`, `host` |
| Версионирование / кодирование | `ver`, `semver`, `b64`, `hex`, `pct` |
| Структурированные | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Код / DSL | `sh`, `cli`, `css`, `lua`, `asm`, `contract` |
| Научные | `chem`, `music`, `geo` |
| Пользовательские | любой `identifier` |

На этапе проверки типов теги вроде `json#"…"`, `sql#"""…"""`, `rx#"…"` и
`url#"…"` получают соответствующие им семантические типы (`JsonValue`,
`SqlQuery`, `Regex`, `Url`, …) вместо `Text`. Проверка содержимого на этапе
компиляции через `LiteralRegistry` выполняется в `MacroExpansionPhase`
(`verum_compiler::api::compile` / `verum_compiler::api::run_common_pipeline`),
тогда как стандартный CLI-конвейер
`verum check` / `verum run` сейчас присваивает номинальный тип без валидации
содержимого литерала; см.
[Тегированные литералы](/ru/docs/language/tagged-literals).

#### 1.4.5 Составные и контекстно-адаптивные литералы {#1-4-5-composite-context-adaptive-literals}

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

#### 1.4.6 Логические {#1-4-6-boolean}

```ebnf
bool_lit = 'true' | 'false' ;
```

### 1.5 Операторы {#1-5-operators}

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

`implies` и `<->` — связки спецификаций, принимаемые в `requires`,
`ensures` и утверждениях доказательств. В обычном выражении времени выполнения для
импликации записывайте `!a || b`.

```verum
fn preserve_positive(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Полную таблицу приоритетов см. в разделе [Операторы](/ru/docs/reference/operators).

### 1.6 Пунктуация {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Уровень 2 — Синтаксическая грамматика {#layer-2-syntactic-grammar}

### 2.1 Программы и элементы верхнего уровня {#2-1-programs-and-items}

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

**Слой** (`layer`) — это именованная группа связываний `provide`; слои
компонуются оператором `+`:

```verum
layer DbLayer  { provide Pool = Pool.new(1); }
layer AppLayer = DbLayer + LogLayer;
```

Форма композиции принимает слои слева направо; порядок инициализации
выводится из зависимостей между предоставляемыми контекстами, поэтому
порядок записи не совпадает с порядком выполнения.

### 2.2 Видимость и атрибуты {#2-2-visibility-and-attributes}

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

`@verify` выбирает **семантическую стратегию**, а не конкретный
солвер — компилятор выбирает адаптер или портфолио через маршрутизатор.
См. [Маршрутизация SMT](/ru/docs/verification/smt-routing).

Тринадцать канонических стратегий в `verify_strategy` упорядочены на
строго монотонной шкале ν-ординалов (полную шкалу см. в разделе
[Градуированная верификация](/ru/docs/verification/gradual-verification)).
Списочная форма задаёт цепочку отката:
`@verify([proof, static, runtime])` сначала запускает `proof`; при неудаче
выполняет откат к `static`, затем к `runtime`. Цепочки записываются
от наиболее доверенной к наименее доверенной стратегии; ядро отклоняет цепочки,
нарушающие монотонность, такие как `@verify([runtime, proof])`.

#### Классификация атрибутов {#attribute-classification}

Атрибуты Verum делятся на два архитектурных класса:

**1. Внутренние типизированные атрибуты компилятора** — распознаются по имени в
парсере; их семантическая структура описана в
`verum_ast::attr::typed::*`, поскольку проходы компилятора (TCB, конвейер,
обходчик аудита и CLI-драйвер) диспетчеризуются по ним на этапе компиляции:

| Атрибут | Роль | Точка диспетчеризации |
|---|---|---|
| `@verify(strategy)` | Выбор уровня шкалы верификации | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | Аксиома фреймворка на границе доверия | `verum_kernel::axiom::load_framework_axioms` |
| `@framework_translate(s, t, "cite")` | Мост межфреймворкового перевода | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | Извлечение программ, свидетельств и контрактов | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | Аннотация актического воплощения | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Маркер достижимости Diakrisis | обходчик аудита |
| `@quantity(0 \| 1 \| omega)` | Кратность количественного типа | проверщик типов |
| `@derive(Protocol, ...)` | Выведение протоколов | макросы выведения |
| `@cfg(...)` | Условная компиляция (охватывает один элемент или `@cfg(...) { ... }`) | проход условной компиляции |
| `@inline` / `@cold` / `@repr(C)` и т. д. | Подсказки кодогенерации и раскладки памяти | кодогенерация |
| `@arch_module(...)` | Форма архитектурного модуля [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` и фаза компилятора ATS-V |

**2. Рекомендательные атрибуты метасистемы** — разбираются через общую форму
`identifier(args)`; семантическая валидация находится в
`core/meta/diakrisis_attrs.vr` (и других метамодулях). Расширение парсера
не требуется, и пользователи могут определять аналогичные классификаторы
в собственных метамодулях:

| Атрибут | Роль | Метафункция |
|---|---|---|
| `@effect(kind)` | Маркер актической вычислительной категории | `parse_effect_attr` |
| `@infinity_category(level)` | Маркер высшекатегорного уровня | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Аннотация самоподдерживающейся системы | `parse_autopoietic` |
| `@ludic_design` | Классификация людологического дизайна | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Граница нормализации устранения сечений | `parse_cut_elimination` |

**Архитектурный принцип:** *типизированные атрибуты зарезервированы для
внутренней диспетчеризации компилятора там, где важны производительность или ограничения TCB*.
Рекомендательные маркеры, не участвующие во внутренней диспетчеризации компилятора,
принадлежат метасистеме — нулевое раздувание грамматики, расширяемость пользователем и единый
источник истины в исходном коде `.vr`.

#### ATS-V `@arch_module(...)` — Архитектурная система типов {#ats-v-archmodule-architectural-type-system}

Типизированный атрибут `@arch_module(...)` принимает **именованные аргументы**,
разбираемые через общую форму `attribute_args = named_arg_list` (без новой продукции грамматики).
Каждое поле повторно использует канонический синтаксис Verum: конструкторы вариантов для полей
перечислимых типов, списочные литералы для коллекций и пути идентификаторов для ссылок.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — Конструктивный
    cve_closure_V_strategy = certified,          // V — Лестница @verify
    cve_closure_E = AuthenticationServer,        // E — Исполняемая точка входа
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

Фаза ATS-V разбирает именованные аргументы `@arch_module(...)` в каноническую
запись `Shape`, запускает проверки архитектурных антипаттернов по каталогу и
выдаёт структурированную диагностику, рассчитанную как на машинных, так и на человеческих потребителей.

См. [Архитектура как типы](../architecture-types/index.md) для полного описания
поверхности архитектурной системы типов и
[каталог антипаттернов](../architecture-types/anti-patterns/overview.md) для
справочника паттернов.

### 2.3 Модули и импорты {#2-3-modules-and-imports}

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

`cog` является каноническим написанием корневого модуля (`cog.math.Vector`, `public(cog)`);
`crate` лексически преобразуется в тот же токен для совместимости. Инструкция `mount`
с видимостью `public` реэкспортирует подключённые элементы как часть публичного интерфейса
охватывающего модуля.

### 2.4 Определения типов — единый синтаксис `is` {#2-4-type-definitions-unified-is-syntax}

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

**Индуктивный** тип задаётся своими конструкторами и является вполне обоснованным — каждое
значение конечно, поэтому структурная рекурсия по нему завершается:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

**Коиндуктивный** тип задаётся своими деструкторами — наблюдениями, которые можно
над ним произвести — и его значения могут быть бесконечными. Именно их производят
функции `cofix`, оцениваемые по продуктивности, а не по завершаемости:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` — допустимое написание той же идеи в форме записи, где каждое
поле является наблюдением. Для лексера это обычный идентификатор, а не
ключевое слово:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Записи, варианты и высшие индуктивные типы {#records-variants-and-higher-inductive-types}

```ebnf
field_list    = [ field , { ',' , field } , [ ',' ] ] ;
field         = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Типы-записи в позиции типа допускают опциональное завершающее расширение строки
   для строкового полиморфизма (row polymorphism). Закрытая запись опускает `| r`; расширяемая запись
   захватывает дополнительные поля в строковой переменной. *)
record_type    = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;

variant_list   = [ '|' ] , variant , { '|' , variant } ;
variant        = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data   = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload  = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot     = [ identifier , ':' ] , type_expr ;
path_endpoints = '=' , expression , '..' , expression ;
```

Высшие индуктивные типы (HIT) объявляют конструкторы путей либо с границами диапазона
(`= a..b`, с вложением заключённых в скобки диапазонов для высших клеток), либо с
аннотациями типов путей, как в `core/math/hott.vr`:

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

Имена вариантов живут в собственном пространстве имён (`Type.Variant`), поэтому контекстные
слова и имена конструкторов не конфликтуют с локальными переменными.

#### Сигма-типы (зависимые пары) {#sigma-dependent-pair-types}

```ebnf
sigma_bindings = sigma_binding , { ',' , sigma_binding } ;
sigma_binding  = identifier , ':' , type_expr , [ 'where' , expression ] ;
```

```verum
type SizedVec is n: Int, data: [Int; n];
type Matrix   is rows: Int, cols: Int, data: [[Float; cols]; rows];
```

#### Протоколы {#protocols}

```ebnf
protocol_def       = 'protocol' , protocol_body ;
protocol_body      = [ protocol_extension ] , [ generic_where_clause ] , '{' , protocol_items , '}' ;
protocol_extension = 'extends' , trait_path , { '+' , trait_path } ;
```

#### Уточнения {#refinements}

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

### 2.5 Функции {#2-5-functions}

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

(* Контракты функций времени выполнения: последовательность предложений после сигнатуры,
   независимая от возвращаемого типа. `@ghost` помечает стираемые предложения только для доказательств. *)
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

**Порядок модификаторов** фиксирован и обеспечивается грамматикой: `pure → meta(N) → async → cofix → unsafe`.

| Модификатор | Семантика |
|---|---|
| `pure` | Проверяемое компилятором чистое вычислительное свойство (без ввода-вывода и внешней мутации) |
| `meta`, `meta(N)` | Выполнение на этапе компиляции; стадировано на уровне `N` |
| `async` | Асинхронный контекст функции, допускающий `.await` в её теле (вызовы выполняются энергично и возвращают объявленный тип результата; для отложенного выполнения используйте `spawn` или явные значения `Future<Output = T>`) |
| `cofix` | Коиндуктивная неподвижная точка; телом должно быть `copattern_body` |
| `unsafe` | Разрешает небезопасные операции, требующие ручных доказательств безопасности |

#### Параметры {#parameters}

```ebnf
param_list    = [ param , { ',' , param } , [ ',' ] ] ;
param         = param_pattern | self_param ;
param_pattern = { attribute } , pattern , ':' , type_expr ;
self_param    = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier  = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind      = 'checked' | 'unsafe' | epsilon ;
```

Безопасная синхронная функция может применять `@noescape` к именованной управляемой
ссылке или управляемому получателю. Заимствование завершается на границе вызова.
Переопределение протокола наследует это требование для соответствующего получателя
или аргумента.

### 2.6 Обобщённые параметры (Generics) {#2-6-generics}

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

context_param       = 'using' , identifier ;                  (* полиморфизм контекстов *)
universe_param      = 'universe' , identifier ;
level_param         = identifier , ':' , 'Level' ;
meta_param          = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds              = bound , { '+' , bound } ;
bound               = protocol_bound | function_type | rank2_function_type
                    | associated_type_bound | negative_bound ;
negative_bound      = '!' , protocol_path ;
```

#### Возможности уровня типов {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Типы {#2-7-types}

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

#### Ссылки (три уровня), сырые указатели и времена жизни {#references-three-tiers-raw-pointers-and-lifetimes}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
checked_reference_type = '&' , 'checked' , [ 'mut' ] , type_expr ;
unsafe_reference_type  = '&' , 'unsafe' , [ 'mut' ] , type_expr ;
pointer_type           = '*' , ( 'const' | 'mut' | 'volatile' , [ 'mut' ] ) , type_expr ;
lifetime               = "'" , ( letter | '_' ) , { letter | dec_digit | '_' } ;
```

- `&T` / `&mut T` — управляемая ссылка CBGR Уровня 0 (`ThinRef` 16 байт или `FatRef` 32 байта).
- `&checked T` / `&checked mut T` — верифицированная анализом ускользания (escape analysis) ссылка Уровня 1 (проверка во время выполнения 0 нс).
- `&unsafe T` / `&unsafe mut T` — непроверяемая ссылка Уровня 2 (0 нс, ручное доказательство безопасности).
- `*const T`, `*mut T`, `*volatile T`, `*volatile mut T` — сырые и MMIO-указатели для FFI и системного кода «на голом железе».
- `lifetime` (`'a`, `'static`) — лексически выделяется и разбирается для совместимости и диагностики, после чего **отбрасывается CBGR**; аннотации времени жизни не накладывают ограничений при проверке типов, поскольку безопасность памяти обеспечивается через поколения CBGR.

#### Функциональные типы {#function-types}

```ebnf
function_type       = [ 'async' | 'pure' ] , 'fn' , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Ранг 2: функциональный тип квантифицирует собственные параметры типа *)
rank2_function_type = [ 'async' | 'pure' ] , 'fn' , generics , '(' , callable_input_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;

callable_input_list = [ callable_input , { ',' , callable_input } ] ;
callable_input      = identifier , ':' , type_expr , [ 'where' , expression ]
                    | type_expr ;
```

Именованный параметр в `callable_input` находится в области видимости для последующих
типов параметров и типа возвращаемого значения, поддерживая зависимые сигнатуры функций.

#### Статические и динамические типы протоколов {#static-and-dynamic-protocol-types}

```ebnf
dynamic_type             = 'dyn' , protocol_bounds , [ associated_type_bindings ] ;
static_protocol_type     = ( 'implement' | 'impl' ) , protocol_bounds ,
                           [ associated_type_bindings ] ;
protocol_bounds          = protocol_bound , { '+' , protocol_bound } ;
associated_type_bindings = '<' , type_binding , { ',' , type_binding } , [ ',' ] , '>' ;
type_binding             = identifier , '=' , type_expr ;
```

`implement P` является каноническим статическим типом протокола (мономорфизируемым на этапе
компиляции, аналогично `implement P for T` на уровне элементов); `impl P` принимается как
контекстный идентификатор в той же позиции. `dyn P` выбирает динамическую диспетчеризацию.

#### Зависимые функциональные типы (Π) {#dependent-function-types-π}

Продукция `Pi` отсутствует, так как отсутствует поверхностный синтаксис `Pi`.
`Π` — это имя зависимого функционального типа в ядре; программа
записывает саму зависимую функцию и позволяет ей выработаться:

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

Обе формы вырабатываются в один и тот же узел `Ty::Pi`. `type X is Pi (n: Int) . T;`
является ошибкой разбора — парсер останавливается на `.`. См.
[зависимые типы](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Иерархия универсумов {#universe-hierarchy}

```ebnf
universe_type       = 'Type' , [ '(' , universe_level_expr , ')' ] ;
universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;
```

- `Type(0) : Type(1) : Type(2) : ...` — предикативная иерархия.
- `Prop : Type(1)` классифицирует утверждения; одна только проверка универсумов не устанавливает стирание доказательств.
- `max(u, v)` сохраняет оба операнда уровня. `imax` не поддерживается.
- Полиморфизм по уровням использует `universe u` или `u: Level` в обобщённых параметрах.

См. [language/universes.md](../language/universes.md).

#### Литералы тензоров и тензоры стандартной библиотеки {#tensor-literals-and-standard-library-tensors}

Тензорные литералы CPU фиксированной формы используют синтаксическую продукцию
выражения `tensor<shape> Element { ... }` (`tensor_literal_expr`, §2.11),
где конкретные размерности выводятся и проверяются на уровне форм в привязках
`let` и поэлементных операциях. Тензоры динамической формы в стандартной
библиотеке используют `core.math.tensor.Tensor<T>` (псевдоним для `DynTensor<T>`):

```verum
let vec3 = tensor<3> Float { 1.0, 2.0, 3.0 };
let matrix = tensor<2, 3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
```

См. [language/tensor-types.md](../language/tensor-types.md).

#### Линейность в определениях типов {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Прикрепляется к `type_def` (см. §2.4). `linear T` должен быть потреблён
ровно один раз; `affine T` — не более одного раза. Неквалифицированные типы не имеют
ограничений. Правило распространения переносит линейность вверх через
поля и варианты; см. [language/linearity.md](../language/linearity.md).

#### Кубические и зависимые типы {#cubical-dependent}

```ebnf
path_type_expr     = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* обобщает Path<A>(a, b) на произвольные зависимые
                        конструкторы типов, индексируемые значениями времени выполнения:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Типы с ограничением полномочий {#capability-restricted-types}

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

Правило подтипирования: `T with [A, B, C] <: T with [A, B]`, если набор полномочий
является надмножеством.

### 2.8 Протоколы и реализации {#2-8-protocols-and-implementations}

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

(* Блок реализации — поддерживает специализацию, элементы по умолчанию и доказательства аксиом *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (собственная реализация) *)

impl_item         = visibility , [ 'default' ] , ( function_def
                                                 | type_alias
                                                 | const_def
                                                 | proof_clause ) ;

(* Закрывает именованную аксиому, объявленную в реализуемом протоколе *)
proof_clause      = 'proof' , identifier , 'by' , tactic_expr , ';' ;

(* Связывание ассоциированного типа внутри блоков `implement` / `protocol`.
   Определения типов верхнего уровня всегда используют `is`; знак `=` используется только
   для связывания ассоциированных типов. *)
type_alias        = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , '=' , type_expr , ';' ;
```

### 2.9 Контексты {#2-9-contexts}

#### Определения контекстов {#context-definitions}

```ebnf
context_def      = visibility , ( 'context' , [ 'async' ] | 'async' , 'context' )
                 , identifier , [ generics ] , '{' , { context_item } , '}' ;

context_item     = context_function | context_type | context_const ;
context_function = visibility , [ 'async' ] , [ 'unsafe' ] , 'fn' , identifier , [ generics ]
                 , '(' , param_list , ')' , [ '->' , type_expr ]
                 , [ context_clause ] , ';' ;
```

#### Двухродовые контекстные протоколы {#dual-kind-context-protocols}

```ebnf
(* Основная форма *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Альтернативная форма (полная симметрия с определениями типов) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Контекстный протокол может использоваться **и** как ограничение типа (`T: Logger`,
0 нс), **и** как внедряемый контекст (`using [Logger]`, 5–30 нс).

#### Контекстные предложения (система `using [...]` — 5 форм) {#context-clauses-the-using-system-5-forms}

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
        Database.transactional(),               // преобразованный
        Logger as primary,                      // с псевдонимом
        Analytics if cfg.analytics_enabled,     // условный
        !Random,                                // отрицательный — запретить Random
    ]
{ ... }
```

#### Группы контекстов и `provide` {#context-groups-provide}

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

provide AppLayer;                                   // раскрытие слоя
provide Database = db;                              // связывание в области видимости инструкции
provide Database = db in { fetch_user(id) };        // явная блочная область видимости
provide Db = prod_db, Logger = stderr_log { run() } // блок множественного provide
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

(* Внешнее объявление может завершаться `...`, отражая вариативные прототипы C,
   такие как `int open(const char *path, int oflag, ...)`. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;
extern_fn_decl    = [ visibility ] , 'fn' , identifier , [ generics ] ,
                    '(' , ffi_param_list , ')' , [ '->' , type_expr ] , ';' ;

(* Граничные контракты *)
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

Каждая граница FFI несёт **типизированный контракт** — предусловия,
постусловия, аннотации эффектов памяти, потокобезопасность, протокол
обработки ошибок и передачу владения. См. [FFI](/ru/docs/language/ffi).

### 2.11 Выражения {#2-11-expressions}

Лестница приоритетов сверху вниз (от самого слабого к самому сильному связыванию):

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
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* правоассоциативный *)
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
                    | '.' , integer_lit          (* индекс кортежа *)
                    | '.' , 'await'
                    | '[' , expression , ']'
                    | [ type_args ] , call_args
                    | '?' ;                      (* проброс ошибки *)

(* `as` НЕ является постфиксным: префиксный оператор связывает теснее, поэтому
   `-a as Int` разбирается как `(-a) as Int`. *)
```

`x |> .method(args)` (`pipe_method_call`) рассахаривается в `x.method(args)`.

:::warning{title="Цепочки сравнений запрещены"}
`a < b < c` разбирается как `(a < b) < c` (левоассоциативно) — это ошибка типов.
Используйте `a < b && b < c`. Грамматика намеренно отклоняет цепочки в стиле
Python ради предсказуемости.
:::

#### Деструктурирующее присваивание {#destructuring-assignment}

```ebnf
destructuring_assign = destructuring_target , assign_op , assignment_expr ;
destructuring_target = '(' , expression_list , ')'                   (* (a, b) = (b, a) *)
                     | '[' , expression_list , ']'                   (* [h, ..t] = list *)
                     | path , '{' , field_expr_list , '}'            (* Point { x, y } = pt *)
                     | '(' , destructuring_target , ')' ;
```

#### Первичные выражения {#primary-expressions}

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

`using [Log]` делает `Log.note(...)` вызываемым по имени; `inject Log`
именует предоставленный экземпляр контекста как значение для передачи дальше или сохранения.

#### Поток управления {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* цепочки if-let *)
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

#### Замыкания {#closures}

```ebnf
closure_expr   = [ 'async' ] , [ 'move' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Асинхронность и структурированная конкурентность {#async-structured-concurrency}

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

#### Потоковые литералы и генераторы списков/коллекций {#stream-literals-comprehensions}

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

#### Цитирование и многостадийное метапрограммирование {#quote-staged-metaprogramming}

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* по одному $ на каждый выходящий уровень стадии *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` подставляется в непосредственно охватывающую цитату (стадия `N - 1`);
`$$var` — в родительскую (`N - 2`); `$$$var` — в `N - 3` и так далее.

#### Кванторы (спецификации и доказательства) {#quantifiers-specifications-proofs}

```ebnf
forall_expr         = 'forall' , quantifier_bindings , '.' , expression ;
exists_expr         = 'exists' , quantifier_bindings , '.' , expression ;
quantifier_bindings = quantifier_binding , { ',' , quantifier_binding }
                    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding  =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Поддерживаются три формы: типизированная (`x: Int`), по коллекции (`x in items`)
и комбинированная (`x: Int in 0..100 where x > 0`).

#### `typeof` и проверка образцов {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* информация о типе времени выполнения *)

(* `is` является альтернативой comparison_expr (§2.11): связывается с приоритетом
   сравнения и принимает образец справа. *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Образцы (Patterns) {#2-12-patterns}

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

#### Активные образцы (в стиле F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                      (* тотальный, без параметров *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* частичный, без параметров *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* с параметрами *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Тотальные образцы возвращают `Bool`; частичные образцы возвращают `Maybe<T>` для
извлечения значений.

### 2.13 Инструкции (Statements) {#2-13-statements}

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

### 2.14 Константы и статические переменные {#2-14-constants-and-statics}

```ebnf
const_def       = visibility , ( 'const' | 'let' ) , identifier , [ generics ]
                , [ ':' , type_expr ] , '=' , const_expr , ';' ;
static_def      = visibility , 'static' , [ 'mut' ] , identifier
                , ':' , type_expr , [ '=' , const_expr ] , ';' ;
```

### 2.15 Метапрограммирование {#2-15-metaprogramming}

```ebnf
meta_def        = visibility , 'meta' , identifier , meta_args , '{' , meta_rules , '}' ;
meta_args       = '(' , [ meta_params_meta ] , ')' ;
meta_param_def  = identifier , [ ':' , meta_fragment ] ;
meta_fragment   = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                | 'path' | 'tt' | 'item' | 'block' ;

meta_rules      = meta_rule , { '|' , meta_rule } ;
meta_rule       = pattern , '=>' , expression ;

(* Вызов макроса — только префикс @ *)
meta_call       = '@' , path , meta_call_args ;
meta_call_args  = '(' , [ argument_list ] , ')'
                | '[' , token_tree , ']'
                | '{' , token_tree , '}' ;

(* Встроенные функции времени компиляции *)
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

Приоритет разбора префикса `@` (разрешается парсером):
1. `@name item …` → `attribute_item`
2. `@builtin` (где `builtin ∈ meta_function_name`) → `meta_function`
3. `@name(args)` / `@name[…]` / `@name{…}` → `meta_call`
4. голое `@name` → `at_literal`

Полный реестр функций времени компиляции `@name(...)` см. в разделе
[Метафункции](/ru/docs/reference/meta-functions).

### 2.16 Свойства типов (интроспекция времени компиляции) {#2-16-type-properties-compile-time-introspection}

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

Свойства типов — канонический интерфейс для объявленной раскладки в памяти и идентификации типа.

### 2.17 Встроенные функции (без суффикса `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Это **функции**, а не макросы. Записывайте `print(f"x = {x}")`, используя обычный
синтаксис вызова функций без макросов с суффиксом `!`.
См. [Встроенные функции](/ru/docs/reference/builtins).

### 2.18 Формальные доказательства и верификация {#2-18-formal-proofs-and-verification}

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

(* Хвосты доказательств могут быть ограничены фигурными скобками, голым `proof ...` или без тела `;`.
   Обе скобки обязательны для тела доказательства в фигурных скобках (отсутствующая `}` — E029). *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

(* Аксиомы могут появляться на уровне модуля или внутри тел протоколов, где они
   становятся обязательствами доказательства, закрываемыми через `proof_clause` в каждом месте `implement` (§2.8). *)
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

(* В структурированном шаге несгруппированная точка с запятой завершает обоснование;
   используйте запятые или последовательность тактик в скобках для промежуточных шагов. *)
proof_justification = 'by' , tactic_expr , { ',' , tactic_expr } ;

(* Выражения тактик и комбинаторы — см. Верификация → DSL тактик *)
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

(* Цепочки вычислительных доказательств *)
calc_chain    = 'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step     = calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

Пример теоремы с цепочкой вычислительного доказательства:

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

## Уровень 3 — Восстановление после ошибок {#layer-3-error-recovery}

Стратегии восстановления парсера закодированы в грамматике, чтобы инструментарий
вёл себя единообразно во всех реализациях.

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

Точки синхронизации: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. Парсер пропускает токены до достижения одной из них и продолжает работу,
выдавая одну диагностику на каждое восстановление без каскадирования ошибок.

---

## Перекрёстные ссылки {#cross-references}

| Если вы хотите прочитать о… | См. |
|---|---|
| Дружелюбном обзоре этих продукций | [Язык → Синтаксис](/ru/docs/language/syntax) |
| Поверхности системы типов | [Язык → Типы](/ru/docs/language/types), [Типы-уточнения](/ru/docs/language/refinement-types), [Зависимые типы](/ru/docs/language/dependent-types) |
| Образцах в деталях | [Язык → Образцы](/ru/docs/language/patterns) |
| Функциях и контрактах | [Язык → Функции](/ru/docs/language/functions) |
| Ссылках и CBGR | [Язык → Ссылки](/ru/docs/language/references), [CBGR](/ru/docs/language/cbgr) |
| Семантике системы контекстов | [Язык → Система контекстов](/ru/docs/language/context-system) |
| Асинхронности / nursery / select | [Язык → Асинхронность](/ru/docs/language/async-concurrency) |
| Системе макросов и цитирования | [Язык → Метапрограммирование](/ru/docs/language/meta/overview) |
| Граничных контрактах FFI | [Язык → FFI](/ru/docs/language/ffi) |
| Семантике DSL доказательств | [Верификация → Доказательства](/ru/docs/verification/proofs) |
| Таблице приоритетов операторов | [Справочник → Операторы](/ru/docs/reference/operators) |
| Полном индексе ключевых слов | [Справочник → Ключевые слова](/ru/docs/reference/keywords) |
| Семантике атрибутов | [Справочник → Реестр атрибутов](/ru/docs/reference/attribute-registry) |

## Инструментарий {#tooling}

Проверьте любой исходный файл `.vr` живым парсером и проверщиком типов с помощью
`verum check`:

```bash
verum check path/to/file.vr
```

Синтаксические ошибки сообщают точный диапазон токена и ожидаемую конструкцию грамматики.
Чтобы изучить полный машиночитаемый исходник грамматики напрямую, откройте
`grammar/verum.ebnf` в репозитории компилятора.
