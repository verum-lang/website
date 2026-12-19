---
sidebar_position: 1
title: Грамматика (EBNF)
description: Полная лексическая и синтаксическая грамматика Verum — авторитетная спецификация.
locale: "ru"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "8125e9bd4f23415d"
slug: "/ru/docs/reference/grammar-ebnf"
---

# Грамматика — EBNF {#grammar-ebnf}

Эта страница является авторитетной спецификацией конкретного синтаксиса
Verum. Полная грамматика EBNF насчитывает чуть менее двух тысяч пятисот
строк (версия **3.0**); ей обязан соответствовать каждый парсер, каждая
IDE-интеграция и каждый инструмент доказательства в проекте.

:::info{title="Статус"}
Версия 3.0 — готова к промышленной эксплуатации · формальная спецификация.
Все парсеры, инструменты IDE и инструменты доказательств **обязаны**
соответствовать этой грамматике.
:::

## Соглашения о чтении {#reading-conventions}

Грамматика использует **EBNF в стиле ISO** со следующими метасимволами:

| Обозначение | Значение |
|---|---|
| `=` | определение правила |
| `,` | конкатенация |
| `\|` | альтернатива |
| `[...]` | необязательный элемент (ноль или один раз) |
| `{...}` | повторение (ноль или более раз) |
| `(...)` | группировка |
| `'literal'` или `"literal"` | терминальный символ |
| `..` | диапазон символов (например, `'a'..'z'`) |
| `(* ... *)` | комментарий в исходном тексте |
| `epsilon` | пустая продукция |

Имена правил записываются в **`snake_case`**. Терминалы заключены в кавычки.

## Принципы проектирования, заложенные в грамматику {#design-principles-encoded-in-the-grammar}

Каждая продукция отражает осознанное решение при проектировании языка. Шесть
принципов пронизывают всю грамматику:

1. **Зарезервированных ключевых слов ровно три** — `let`, `fn`, `is`. Всё
   остальное является контекстным.
2. **Унифицированные определения типов** — `type T is …` охватывает записи,
   варианты, протоколы, сигма-типы, псевдонимы и экзистенциальные типы.
3. **Явная система контекстов** — `using [...]` обязателен для контекстов,
   от которых зависит функция.
4. **Трёхуровневые ссылки** — `&T`, `&checked T`, `&unsafe T`.
5. **Никаких макросов с суффиксом `!`** — любая конструкция времени
   компиляции использует префикс `@`.
6. **Оператор `is` заменяет `matches!()`** — образцы являются первоклассными
   элементами в выражениях.

---

## Уровень 1 — Лексическая грамматика {#layer-1-lexical-grammar}

### 1.1 Пробельные символы и комментарии {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Блочные комментарии **не** вкладываются друг в друга (намеренно — чтобы лексер
оставался тривиальным). Документирующие комментарии являются поверхностным
синтаксическим сахаром (`///` → `@doc("…")`).

### 1.2 Идентификаторы {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` и `digit` допускают Unicode (`unicode_letter`, `unicode_digit`)
в дополнение к ASCII — исходный код Verum полностью поддерживает Unicode.
Имена параметров типа по соглашению записываются в UpperCamelCase.

### 1.3 Ключевые слова {#1-3-keywords}

#### Зарезервированные (3) {#reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Они *никогда* и ни при каких обстоятельствах не могут быть идентификаторами.

#### Контекстные (~60) {#contextual-60}

Сгруппированы так же, как в исходной EBNF:

| Группа | Ключевые слова |
|---|---|
| **Основные** | `type`, `where`, `using` |
| **Поток управления** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Асинхронность / конкурентность** | `async`, `await`, `spawn`, `defer`, `errdefer`, `try`, `yield`, `throws`, `select`, `nursery` |
| **Модификаторы** | `pub`, `mut`, `const`, `unsafe`, `pure` |
| **FFI** | `ffi` |
| **Модульная система** | `module`, `mount`, `implement`, `context`, `protocol`, `extends` |
| **Прочие** | `self`, `super`, `crate`, `static`, `meta`, `provide`, `finally`, `recover`, `invariant`, `decreases`, `stream`, `tensor`, `affine`, `linear`, `public`, `internal`, `protected`, `ensures`, `requires`, `result`, `some` |
| **DSL доказательств** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists` |
| **Согласование с AST** | `ref`, `move`, `as`, `in`, `Self`, `private`, `checked`, `view`, `extern`, `cofix`, `dyn`, `biased` |

Слово `default` отсутствует в списке ключевых слов грамматики — оно
обрабатывается как контекстный идентификатор в `impl_item`, благодаря чему
`fn default()` и `T.default()` продолжают корректно разбираться.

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

Подчёркивания разрешены в любом месте среди цифр (`1_000_000`); перед
суффиксом подчёркивание не требуется (`42i32`).

#### 1.4.2 Текстовые {#1-4-2-text}

В Verum есть **две формы текстовых литералов** (намеренно минималистично):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;
byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Тройные кавычки = **всегда сырые (raw), поддерживают многострочность**. Чтобы
вставить `"""` буквально, используйте четыре кавычки (`"""" ... """"`).
Синтаксис в стиле Rust `r#"…"#` **намеренно удалён**.

```ebnf
escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                  | '\' | '"' | "'"
                  | 'x' , hex_digit , hex_digit
                  | 'u' , '{' , hex_sequence , '}' ) ;
```

#### 1.4.3 Форматные строки (интерполяция) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
```

Встраивание произвольных выражений: `f"x = {x}, y = {y + 1:.3}"`.

#### 1.4.4 Тегированные литералы {#1-4-4-tagged-literals}

```ebnf
tagged_literal      = format_tag , '#' , tagged_content ;
tagged_content      = plain_string | raw_multiline ;

tagged_interpolated = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

Тег формата обеспечивает **проверку содержимого во время компиляции** по категориям:

| Категория | Теги |
|---|---|
| Обмен данными | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Языки запросов | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Сопоставление с образцом | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Идентификаторы | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Временны́е | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Сетевые | `ip`, `cidr`, `mac`, `host` |
| Версионирование / кодирование | `ver`, `semver`, `b64`, `hex`, `pct` |
| Структурированные | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Код / DSL | `sh`, `css`, `lua`, `asm`, `contract` |
| Научные | `chem`, `music`, `geo` |
| Пользовательские | любой `identifier` |

`json#"…"`, `sql#"""…"""`, `rx#"…"`, `url#"…"` — парсер передаёт содержимое
валидатору соответствующего тега и конструирует нужный семантический тип
(`JsonValue`, `SqlQuery`, `Regex`, `Url`, …) во время компиляции. Некорректное
содержимое вызывает **ошибку компиляции**, а не исключение во время выполнения.

#### 1.4.5 Составные и контекстно-адаптивные литералы {#1-4-5-composite-context-adaptive-literals}

```ebnf
composite_literal = identifier , '#' , composite_body ;
composite_body    = composite_string | composite_paren | composite_bracket | composite_brace ;
                    (* identifier#"…" | #( … ) | #[ … ] | #{ … } *)

context_adaptive_lit = bare_token ;
bare_token       = identifier | hex_color_literal | at_literal | dollar_literal ;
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
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` и `<->` являются связками СПЕЦИФИКАЦИИ. Они допускаются в `requires`
и `ensures`; в обычном выражении `a implies b` отвергается — проверяющий
сообщает, что оператор требует реализации протокола, а ни один тип в `core/`
её не предоставляет. Для импликации во время выполнения пишите `!a || b`.

```verum
fn f(x: Int) -> Int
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

**Слой (layer)** — это именованная группа связываний `provide`, а слои
компонуются с помощью `+`:

```verum
layer DbLayer  { provide Pool = P { n: 1 }; }
layer AppLayer = DbLayer + LogLayer;
```

Форма композиции принимает слои слева направо; порядок инициализации
выводится из зависимостей между предоставляемыми контекстами, поэтому
порядок записи не совпадает с порядком выполнения.

### 2.2 Видимость и атрибуты {#2-2-visibility-and-attributes}

```ebnf
visibility      = ( 'public' | 'pub' ) , [ visibility_restriction ]
                | 'internal' | 'protected' | 'private' | epsilon ;

attribute_item = '@' , attribute , item ;
attribute      = std_attribute
               | specialize_attribute
               | derive_attribute
               | verify_attribute
               | identifier , [ '(' , attribute_args , ')' ] ;
attribute_args = expression_list | named_arg_list ;
named_arg_list = named_arg , { ',' , named_arg } , [ ',' ] ;
named_arg      = identifier , ( '=' | ':' ) , expression ;

std_attribute   = 'std' , [ '(' , context_group_identifier , ')' ] ;
specialize_attribute = 'specialize' ;
derive_attribute     = 'derive' , '(' , identifier , { ',' , identifier } , ')' ;

verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy_list = verify_strategy , { ',' , verify_strategy }
                     | '[' , verify_strategy , { ',' , verify_strategy } , ']' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

`@verify` выбирает **семантическую стратегию**, а не конкретный решатель —
компилятор сам подбирает адаптер или портфолио согласно маршрутизатору.
См. [Маршрутизация SMT](/ru/docs/verification/smt-routing).

Четырнадцать поддерживаемых стратегий выстроены на строго монотонной
ν-ординальной лестнице (полную лестницу см. в разделе
[Постепенная верификация](/ru/docs/verification/gradual-verification)).
Списочная форма задаёт цепочку резервных вариантов:
`@verify([proof, static, runtime])` сначала запускает `proof`; при неудаче
откатывается к `static`, затем к `runtime`. Цепочки записываются слева
направо от более доверенных к менее доверенным; ядро отвергает цепочки,
нарушающие монотонность, такие как `@verify([runtime, proof])`. `assume` —
это аварийный выход за пределы лестницы: его использование в цепочке
отключает верификацию для оставшейся части цепочки и отслеживается при
аудите через `verum audit --assumptions`.

#### Классификация атрибутов (переработка архитектуры) {#attribute-classification-the-architecture-rework}

Атрибуты в Verum делятся на два архитектурных класса:

**1. Внутренние типизированные атрибуты компилятора** — распознаются парсером
по имени; их семантическая структура описана в `verum_ast::attr::typed::*`,
поскольку проходы Rust (доверенная база TCB / конвейер / обходчик аудита /
драйвер CLI) выполняют диспетчеризацию по ним во время компиляции:

| Атрибут | Спец. | Точка диспетчеризации |
|---|---|---|
| `@verify(strategy)` | §12 | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | §6 | `verum_kernel::axiom::load_framework_axioms` (TCB) |
| `@framework_translate(s, t, "cite")` | Task C7b | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | §8.6 | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | §11 | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis Axi-4 | обходчик аудита |
| `@quantity(0 \| 1 \| omega)` | §7.6 | проверщик типов |
| `@derive(Trait, ...)` | §8.7 | макросы вывода (`derive`) |
| `@cfg(...)` | §3.2 | условная компиляция |
| `@inline` / `@cold` / `@repr(C)` / и т. д. | разное | подсказки генерации кода |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` + фаза 6.5 ATS-V |

**2. Консультативные атрибуты метасистемы** — разбираются через обобщённую
форму `identifier(args)`; семантическая валидация выполняется в
`core/meta/diakrisis_attrs.vr` (и других метамодулях). Расширение парсера не
требуется; пользователи могут определять аналогичные классификаторы в
собственных метамодулях:

| Атрибут | Спец. | Метафункция |
|---|---|---|
| `@effect(kind)` | Part B §9 | `parse_effect_attr` |
| `@infinity_category(level)` | Part B §4 | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Part B §5 | `parse_autopoietic` |
| `@ludic_design` | Part B §10 | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Part B §10 | `parse_cut_elimination` |

**Архитектурный принцип (V8.1 META1)**: *типизированные атрибуты зарезервированы
для внутренней диспетчеризации компилятора там, где критична производительность
или ограничения TCB*. Любой консультативный маркер, который НЕ участвует в
диспетчеризации времени компиляции, ЛУЧШЕ выражать через метасистему —
нулевое раздувание грамматики, расширяемость пользователем и единый источник
истины (определение + валидация + строка документации + ссылка на
спецификацию в одном файле `.vr`).

#### ATS-V `@arch_module(...)` — архитектурная система типов ATS-V {#ats-v-archmodule-ats-v-architectural-type-system}

Типизированный атрибут `@arch_module(...)` (по спецификации ATS-V §8)
принимает **именованные аргументы**, разбираемые через обобщённую форму
`attribute_args = named_arg_list` (без новых продукций грамматики). Каждое
поле повторно использует канонический синтаксис Verum: конструкторы вариантов
для полей перечислимых типов, списочные литералы для коллекций, пути
идентификаторов для ссылок.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — конструктивная часть
    cve_closure_V_strategy = certified,          // V — лестница @verify
    cve_closure_E = AuthenticationServer,        // E — исполняемая точка входа
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

Фаза ATS-V (фаза архитектурной проверки типов в конвейере компилятора)
разбирает именованные аргументы `@arch_module(...)` в каноническую запись
`Shape` (зеркало типа `Shape` на стороне ядра), запускает проверки
антипаттернов по каталогу из 40 паттернов (`AP-001..AP-040`) и выдаёт
структурированную диагностику со стабильными кодами ошибок RFC в двухаудиторном
формате (машиночитаемом + человекочитаемом на одной поверхности).

Полное описание поверхности архитектурной системы типов см. в разделе
[Архитектура как типы](../architecture-types/index.md), а справочник по
40 паттернам — в [каталоге антипаттернов](../architecture-types/anti-patterns/overview.md).

### 2.3 Модули и импорты {#2-3-modules-and-imports}

```ebnf
mount_stmt       = visibility , ( 'mount' | 'link' ) , mount_tree
                 , [ 'as' , identifier ] , ';' ;
mount_tree   = mount_item , [ 'as' , identifier ]
             | path , '.' , '{' , mount_list , '}'
             | path , '.' , '*' ;
mount_list   = mount_tree , { ',' , mount_tree } ;

module_def   = visibility , 'module' , module_path , module_body ;
module_path  = identifier , { '.' , identifier } ;
module_body  = '{' , { program_item } , '}' | ';' ;

path         = [ '.' ] , path_segment , { '.' , path_segment } ;
path_segment    = identifier | 'self' | 'super' | 'cog' | crate_alias ;
```

### 2.4 Определения типов — унифицированный синтаксис `is` {#2-4-type-definitions-unified-is-syntax}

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

**Индуктивный** тип задаётся своими конструкторами и является вполне
обоснованным — каждое его значение конечно, поэтому рекурсия по нему
завершается:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

**Коиндуктивный** тип задаётся своими ДЕСТРУКТОРАМИ — наблюдениями, которые
можно над ним производить, — и его значения могут быть бесконечными. Именно
такие значения порождают функции `cofix`, которые проверяются на продуктивность,
а не на завершение:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` — допустимая форма записи той же идеи в виде записи, где каждое
поле представляет собой наблюдение. Для лексера это обычный идентификатор,
а не ключевое слово:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Записи {#records}

```ebnf
field_list = [ field , { ',' , field } , [ ',' ] ] ;
field      = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Типы-записи (как выражения типов) принимают необязательное завершающее
   расширение строки для полиморфизма строк (T1-E). Замкнутая запись опускает
   расширение; расширяемая запись захватывает дополнительные поля в
   переменную строки. См. language/row-polymorphism.md для семантики,
   предиката `lacks` и синтаксиса splat. *)
record_type     = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
variant         = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data    = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload   = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot      = [ identifier , ':' ] , type_expr ;
path_endpoints  = '=' , expression , '..' , expression ;          (* форма диапазона *)
type Interval is Zero | One   | Seg()  = Zero..One;

// Форма с аннотацией типа — отражает поверхностный синтаксис `Path<C>(a, b)`,
// используемый повсюду в `core/math/hott.vr`.
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

Имена вариантов живут в собственном пространстве имён (`Type.Variant`),
поэтому зарезервированные и контекстные слова вроде `loop`, `merid`,
`trunc_path` или `push` являются допустимыми идентификаторами конструкторов.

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

#### Типы-уточнения {#refinements}

```ebnf
type_refinement = inline_refinement | value_where_clause ;
inline_refinement = '{' , refinement_predicates , '}' ;
refinement_predicates = refinement_predicate , { ',' , refinement_predicate } ;
value_where_clause = 'where' , [ 'value' ] , refinement_expr ;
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

(* Контракты функций времени выполнения: ПОСЛЕДОВАТЕЛЬНОСТЬ предложений после
   сигнатуры, независимо от типа возврата — stdlib повсеместно использует
   простые `requires`/`ensures` на обычных `public fn`. Прежняя форма
   `ensures_clause = 'where' , …`, описанная здесь ранее, — это САХАРНЫЙ
   вариант, переименованный в `where_ensures_clause` в канонической грамматике;
   `@ghost` может предварять любое предложение (только для доказательств, стирается). *)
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

**Порядок модификаторов** фиксирован и принудительно задаётся грамматикой:
`pure → meta(N) → async → cofix → unsafe`.

| Модификатор | Эффект |
|---|---|
| `pure` | отсутствие побочных эффектов, проверенное компилятором |
| `meta`, `meta(N)` | выполнение во время компиляции; этап уровня N |
| `async` | возвращает `Future<T>` |
| `cofix` | коиндуктивная неподвижная точка; тело должно быть `copattern_body` |
| `unsafe` | обход гарантий безопасности |

#### Параметры {#parameters}

```ebnf
param_list      = [ param , { ',' , param } , [ ',' ] ] ;
param           = param_pattern | self_param ;
param_pattern   = { attribute } , pattern , ':' , type_expr ;
self_param      = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier    = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind        = 'checked' | 'unsafe' | epsilon ;
```

Безопасная синхронная функция может применить `@noescape` к именованной
управляемой ссылке или к управляемому получателю (`self`). Заимствование
завершается на границе вызова. Переопределение метода протокола наследует
это требование для соответствующего получателя или аргумента.

### 2.6 Обобщения {#2-6-generics}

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
kind_expr            = 'Type' , [ '->' , kind_expr ]
                     | '(' , kind_expr , ')' ;

context_param        = 'using' , identifier ;                  (* полиморфизм контекстов *)
universe_param       = 'universe' , identifier ;
level_param          = identifier , ':' , 'Level' ;
meta_param           = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds         = bound , { '+' , bound } ;
bound          = protocol_bound | associated_type_bound | negative_bound ;
negative_bound = '!' , protocol_path ;
```

#### Средства уровня типов {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

(* 2.4.7: литералы уровня типов и мета-арифметика в позиции типа *)
type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Типы {#2-7-types}

```ebnf
type_expr  = simple_type , [ type_refinement ] ;

simple_type     = primitive_type
                | never_type
                | unknown_type
                | path_type_expr
                | path_type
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
never_type     = '!' ;
unknown_type   = 'unknown' ;
```

#### Ссылки (три уровня) {#references-three-tiers}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
```

#### Функциональные типы {#function-types}

```ebnf
function_type       = [ 'async' ] , 'fn' , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Ранг 2: функциональный тип квантифицирует собственные параметры типа *)
rank2_function_type = [ 'async' ] , 'fn' , generics , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;
```

#### Зависимые функциональные типы (Π) {#dependent-function-types-π}

Продукции `Pi` не существует, потому что не существует поверхностного
синтаксиса `Pi`. `Π` — это имя зависимого функционального типа в ядре;
в программе записывается сама зависимая функция, после чего она проходит
элаборацию:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

Обе формы элаборируются в один и тот же узел `Ty::Pi`. Запись `type X is Pi (n: Int) . T;`
является синтаксической ошибкой — парсер останавливается на `.`. См.
[зависимые типы](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Иерархия универсумов {#universe-hierarchy}

```ebnf
universe_type   = 'Type' , [ '(' , universe_level_expr , ')' ] ;

universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;

```

- `Type(0) : Type(1) : Type(2) : ...` — предикативная иерархия.
- `Prop : Type(1)` классифицирует утверждения; одна лишь проверка универсумов не устанавливает стирание доказательств.
- `max(u, v)` сохраняет оба операнда уровня. `imax` не поддерживается.
- Полиморфизм уровней использует `universe u` или `u: Level` в обобщениях.

См. [language/universes.md](../language/universes.md).

#### Тензорные типы (массивы с типизированной формой) {#tensor-types-shape-typed-arrays}

```ebnf
(* shape_params: размерности времени компиляции, разделённые запятыми; каждая
   является целочисленным литералом, связанным идентификатором рода Nat или
   мета-арифметическим выражением. Эквивалентная обобщённая форма:
   Tensor<T, [d1, d2, ...]>. *)
```

Две эквивалентные формы:

```verum
let a: Tensor<Float32, [3, 224, 224]> = ...;
let b: tensor<3, 224, 224> Float32     = ...;
```

Базовое представление — единый `Type::Tensor { element, shape, strides }`.
Проверка форм для `reshape` / `matmul` / `broadcast` выполняется модулем
`tensor_shape_checker`. См. [language/tensor-types.md](../language/tensor-types.md).

#### Линейность в определениях типов {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Присоединяется к `type_def` (см. §2.4). `linear T` должен быть потреблён
ровно один раз; `affine T` — не более одного раза. Типы без квалификатора
являются неограниченными. Правило распространения переносит линейность вверх
через поля и варианты; см. [language/linearity.md](../language/linearity.md).

#### Кубические / зависимые {#cubical-dependent}

```ebnf
path_type_expr  = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* обобщает Path<A>(a,b) на произвольные зависимые
                        конструкторы типов, индексированные значениями
                        времени выполнения:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Типы с ограничением возможностей {#capability-restricted-types}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_name = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                | identifier ;
```

```verum
type DatabaseReadOnly is Database with [Read];
fn analyse(db: Database with [Read]) -> Stats { ... }
```

Правило подтипирования: `T with [A, B, C] <: T with [A, B]`, когда набор
возможностей является надмножеством.

### 2.8 Протоколы и реализации {#2-8-protocols-and-implementations}

```ebnf
protocol_item   = protocol_function
                | protocol_type
                | protocol_const
                | axiom_decl ;

protocol_function = visibility , function_modifiers , 'fn' , identifier , [ generics ]
                  , '(' , param_list , ')' , [ '->' , return_type_with_refinement ]
                  , [ context_clause ] , [ where_clause ] , [ default_impl ] ;

protocol_type     = 'type' , identifier , [ type_params ] , [ ':' , type_bounds ]
                  , [ where_clause ] , [ default_type ] , ';' ;

protocol_const    = 'const' , identifier , ':' , type_expr , ';' ;

(* Блок реализации — поддерживает специализацию и элементы по умолчанию *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (собственная реализация) *)

impl_item       = visibility , [ 'default' ] , ( function_def
                                               | type_alias
                                               | const_def
                                               | proof_clause ) ;

(* Связывание ассоциированного типа внутри блоков `implement` / `protocol`.  *)
(* Отличается от верхнеуровневого `type_def` (§2.4) — только связывание       *)
(* ассоциированного типа использует `=`. Верхнеуровневые определения типов    *)
(* ВСЕГДА используют `is`.                                                    *)
(*                                                                            *)
(* Пример:                                                                    *)
(*   implement Iterator for Range {                                           *)
(*       type Item = Int;            (* эта продукция *)                      *)
(*       fn next(&mut self) -> ... { ... }                                    *)
(*   }                                                                        *)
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

#### Двухролевые контекстные протоколы {#dual-kind-context-protocols}

```ebnf
(* Основная форма *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Альтернатива (полная симметрия с определениями типов) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Контекстный протокол можно использовать **одновременно** и как ограничение
типа (`T: Logger`, 0 нс), и как внедряемый контекст (`using [Logger]`, 5–30 нс).

#### Предложения контекстов (система `using [...]` — 5 форм) {#context-clauses-the-using-system-5-forms}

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

provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

```verum
using Pure = [!IO, !State<_>, !Random];
provide Database = db in { fetch_user(id) };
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

(* ВНЕШНЕЕ объявление может заканчиваться на `...`, отражая описываемый им
   прототип на C — `int open(const char *path, int oflag, ...)`. Только
   внешнее: тело функции Verum не имеет способа прочитать хвост, и вызов,
   передающий переменное число аргументов в Verum-функцию, отвергается. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;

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
постусловия, аннотации эффектов памяти, потокобезопасность, протокол ошибок
и передачу владения. См. [FFI](/ru/docs/language/ffi).

### 2.11 Выражения {#2-11-expressions}

Лестница приоритетов сверху вниз (от самого слабого к самому сильному связыванию):

```ebnf
expression          = pipeline_expr ;

pipeline_expr       = assignment_expr , { '|>' , ( pipe_method_call | assignment_expr ) } ;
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
power_expr          = cast_expr , [ '**' , power_expr ] ;        (* правоассоц. *)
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
                    | '?' ;                      (* распространение *)

(* `as` НЕ является постфиксным: префиксный оператор связывает сильнее, *)
(* поэтому `-a as Int` означает `(-a) as Int`. См. cast_expr в §2.10.   *)
```

:::warning{title="Цепочки сравнений не поддерживаются"}
`a < b < c` разбирается как `(a < b) < c` (левоассоциативно) — ошибка типов.
Используйте `a < b && b < c`. Грамматика намеренно отвергает цепочки в стиле
Python ради предсказуемости.
:::

#### Присваивание с деструктуризацией {#destructuring-assignment}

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

inject_expr     = 'inject' , path ;
```

`using [Log]` делает `Log.note(..)` вызываемым по имени; `inject Log`
именует сам ЭКЗЕМПЛЯР, чтобы передать его дальше или сохранить.

#### Поток управления {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* цепочки if-let (семантика RFC 2497) *)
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
closure_expr   = [ 'async' ] , closure_params , [ '->' , type_expr ] , expression ;
closure_params = '|' , [ param_list_lambda ] , '|' ;
```

#### Асинхронность / структурированная конкурентность {#async-structured-concurrency}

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

#### Потоковые литералы и включения (comprehensions) {#stream-literals-comprehensions}

```ebnf
stream_expr     = stream_comprehension_expr | stream_literal_expr ;

comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen'  , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;

stream_literal_expr  = 'stream' , '[' , stream_literal_body , ']' ;
stream_literal_body  = stream_range_body | stream_elements_body ;
```

#### Quote / многоэтапное метапрограммирование {#quote-staged-metaprogramming}

```ebnf
quote_expr      = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* по одному $ на каждый экранированный уровень этапа *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` выполняет подстановку в непосредственно объемлющий `quote` (этап N−1);
`$$var` — в родительский (N−2); `$$$var` — в N−3; и так далее.

#### Кванторы (спецификации и доказательства) {#quantifiers-specifications-proofs}

```ebnf
forall_expr = 'forall' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;
exists_expr = 'exists' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Поддерживаются три формы: по типу, по коллекции и комбинированная.

#### `typeof` и проверка по образцу {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* информация о типе во время выполнения *)

(* `is` является альтернативой comparison_expr (§2.10): он связывает так же, *)
(* как `==` и `<`, и принимает ОБРАЗЕЦ справа.                                *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Образцы {#2-12-patterns}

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
range_pattern   = range_bound , range_op , [ range_bound ]
                | range_op , range_bound ;
```

#### Активные образцы (в стиле F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                   (* тотальный, без параметров *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* частичный, без параметров *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* с параметрами *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Тотальные образцы возвращают `Bool`; частичные образцы возвращают `Maybe<T>`
для извлечения значения.

### 2.13 Инструкции {#2-13-statements}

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

(* Вызов макроса — только с префиксом @ *)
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

Приоритет разбора префикса `@` (определяется парсером):
1. `@name item …` → **attribute_item**
2. `@name(args)` / `@name[…]` / `@name{…}` → **meta_call**
3. `@builtin` (где `builtin ∈ {const, cfg, file, …}`) → **meta_function**
4. одиночное `@name` → **at_literal**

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

Свойства типов — каноническая поверхность для объявленного размещения
в памяти (layout) и идентичности типа.

### 2.17 Встроенные функции (без суффикса `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Это **функции**, а не макросы. `print(f"x = {x}")` — никогда `print!()`.

### 2.18 Формальные доказательства и верификация (раздел 2.19 в EBNF) {#2-18-formal-proofs-and-verification-section-2-19-in-the-ebnf}

```ebnf
(* theorem / lemma разделяют единую поверхность: прежняя продукция с
   фиксированным порядком покрывала лишь малую часть того, что используют
   парсер и stdlib. Обратите внимание на [ generics ] — форму в угловых
   скобках; прежняя ссылка на [ generic_params ] без скобок была дефектом
   спецификации. *)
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

(* Доказательство теоремы бывает в двух формах, и обе используются — по
   подсчёту в дереве: 381 тело в фигурных скобках против 38 без них. Обе
   фигурные скобки обязательны; отсутствие закрывающей скобки — ошибка E029. *)
theorem_proof_tail =
      braced_proof_body , [ ';' ]
    | proof_body , [ ';' ]
    | ';' ;

braced_proof_body =
    '{' , ( proof_body | { proof_step } | tactic_expr ) , '}' ;

axiom_decl     = 'axiom'     , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ]
               , [ requires_clause ]
               , [ ensures_clause ]
               , [ where_clause ]
               , ';' ;

(* Аксиомы могут также появляться внутри тел протоколов (T1-R) — они
   становятся обязательствами доказательства в каждом блоке `implement`,
   реализуя теоретико-модельную семантику протоколов: реализация ЯВЛЯЕТСЯ
   моделью теории тогда и только тогда, когда каждая аксиома выполняется
   для её конкретных операций. *)
corollary_decl = 'corollary' , identifier , [ generics ] , '(' , [ param_list ] , ')'
               , [ '->' , type_expr ] , [ requires_clause ] , 'from' , identifier , proof_body ;
tactic_decl    = 'tactic'    , identifier , [ generics ]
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
proof_justification = 'by' , ( tactic_expr | identifier ) ;

(* Комбинаторы тактик — см. Верификация → DSL тактик *)
tactic_expr = tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
            | tactic_expr , ';' , tactic_expr
            | '(' , tactic_expr , ')'
            | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
            | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
            (* `first` поддерживает И блочную форму, И списочную форму в стиле Lean *)
            | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
            | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
            | 'all_goals' , '{' , tactic_expr , '}'
            | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Вычислительные цепочки *)
calc_chain =
    'calc' , '{' , expression , calc_step , { calc_step } , '}' ;
calc_step =
    calc_relation , '{' , proof_justification , '}' , expression ;
calc_relation = '==' | '<' | '<=' | '>' | '>=' | '!=' ;
```

| | |
|---|---|
| `theorem sum_first_n(n: Int { self >= 0 })` |  |
| `-> sum(0..=n) == n * (n+1) / 2` |  |
| `{` |  |
| `proof by induction n {` |  |
| `case 0 => qed` |  |
| `case k + 1 => calc {` |  |
| `sum(0..=k+1)` |  |
| `== { by unfold sum }` |  |
| `sum(0..=k) + (k+1)` |  |
| `== { by ih }` |  |
| `k*(k+1)/2 + (k+1)` |  |
| `== { by ring }` |  |
| `(k+1)*(k+2)/2` |  |
| `}` |  |
| `}` |  |
| `}` |  |

---

## Уровень 3 — Восстановление после ошибок {#layer-3-error-recovery}

Стратегии восстановления парсера закодированы в грамматике, чтобы
инструментарий вёл себя единообразно во всех реализациях.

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

Точки восстановления: `;`, `}`, `{`, `fn`, `type`, `implement`, `module`,
`mount`. Парсер пропускает токены до достижения одной из этих точек и
возобновляет разбор, выдавая одно диагностическое сообщение на одно
восстановление (без каскада ошибок).

---

## Перекрёстные ссылки {#cross-references}

| Если вы хотите прочитать о… | Смотрите |
|---|---|
| Понятное пошаговое знакомство с этими продукциями | [Язык → Синтаксис](/ru/docs/language/syntax) |
| Поверхность системы типов | [Язык → Типы](/ru/docs/language/types), [Типы-уточнения](/ru/docs/language/refinement-types), [Зависимые типы](/ru/docs/language/dependent-types) |
| Подробнее об образцах | [Язык → Образцы](/ru/docs/language/patterns) |
| Функции и контракты | [Язык → Функции](/ru/docs/language/functions) |
| Ссылки и CBGR | [Язык → Ссылки](/ru/docs/language/references), [CBGR](/ru/docs/language/cbgr) |
| Семантика системы контекстов | [Язык → Система контекстов](/ru/docs/language/context-system) |
| Асинхронность / `nursery` / `select` | [Язык → Асинхронность](/ru/docs/language/async-concurrency) |
| Система макросов и `quote` | [Язык → Метапрограммирование](/ru/docs/language/meta/overview) |
| Граничные контракты FFI | [Язык → FFI](/ru/docs/language/ffi) |
| Семантика DSL доказательств | [Верификация → Доказательства](/ru/docs/verification/proofs) |
| Таблица приоритетов операторов | [Справочник → Операторы](/ru/docs/reference/operators) |
| Полный указатель ключевых слов | [Справочник → Ключевые слова](/ru/docs/reference/keywords) |
| Семантика атрибутов | [Справочник → Реестр атрибутов](/ru/docs/reference/attribute-registry) |

## Инструментарий {#tooling}

```bash
verum grammar dump            # не существует — см. примечание ниже
verum grammar search <rule>   # не существует — см. примечание ниже
verum grammar validate FILE   # не существует — см. примечание ниже
verum disasm --show-tokens    # не существует — см. примечание ниже
```

:::warning{title="Ни одна из этих четырёх команд не существует"}
Проверить доступные команды можно так:

```
$ verum grammar          # не существует
error: unrecognized subcommand 'grammar'
$ verum disasm           # не существует
error: unrecognized subcommand 'disasm'
verum --help    ->  ни одно из этих имён не встречается
```

Чтобы проверить файл на соответствие грамматике сегодня, используйте
`verum check FILE` — эта команда выполняет разбор и проверку типов, а при
синтаксической ошибке сообщает, какую продукцию ожидал парсер. Чтобы
изучить саму грамматику, откройте `grammar/verum.ebnf` — это объявленный
в проекте источник истины, который поддерживается согласованным с
парсером с помощью измерений.
:::

## Версия {#version}

Эта страница отражает версию грамматики **3.0** — 2 423 строки EBNF.
О будущих редакциях будет объявлено в блоге с перекрёстными ссылками здесь.
