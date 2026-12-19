---
sidebar_position: 1
title: "Граматика (EBNF)"
description: "Повна лексична та синтаксична граматика Verum — авторитетна специфікація."
locale: "uk"
canonicalId: "reference/grammar-ebnf"
canonicalSha256: "8125e9bd4f23415d"
slug: "/uk/docs/reference/grammar-ebnf"
---

# Граматика — EBNF {#grammar-ebnf}

Ця сторінка є авторитетною специфікацією конкретного синтаксису Verum.
Повна граматика EBNF налічує трохи менше двох з половиною тисяч рядків
(версія **3.0**); кожен парсер, інтеграція з IDE та інструмент
доведень у проєкті повинні відповідати їй.

:::info{title="Статус"}
Версія 3.0 — готова до промислового використання · Формальна специфікація.
Усі парсери, інструменти IDE та засоби доведень **повинні** відповідати
цій граматиці.
:::

## Умовні позначення {#reading-conventions}

Граматика використовує **EBNF у стилі ISO** з такими метасимволами:

| Позначення | Значення |
|---|---|
| `=` | визначення правила |
| `,` | конкатенація |
| `\|` | альтернатива |
| `[...]` | необов'язковий елемент (нуль або один) |
| `{...}` | повторення (нуль або більше) |
| `(...)` | групування |
| `'literal'` або `"literal"` | термінальний символ |
| `..` | діапазон символів (напр., `'a'..'z'`) |
| `(* ... *)` | коментар у тексті граматики |
| `epsilon` | порожня продукція |

Імена правил записуються у **`snake_case`**. Термінали беруться в лапки.

## Принципи проєктування, закладені у граматику {#design-principles-encoded-in-the-grammar}

Кожна продукція відображає усвідомлене мовне рішення. Шість із них є наскрізними:

1. **Зарезервованих ключових слів рівно три** — `let`, `fn`, `is`. Усе
   інше є контекстним.
2. **Уніфіковані визначення типів** — `type T is …` охоплює записи,
   варіанти, протоколи, сигма-типи, псевдоніми та екзистенційні типи.
3. **Явна система контекстів** — `using [...]` є обов'язковим для
   контекстів, від яких залежить функція.
4. **Трирівневі посилання** — `&T`, `&checked T`, `&unsafe T`.
5. **Жодних макросів із суфіксом `!`** — кожна конструкція часу компіляції використовує `@`.
6. **Оператор `is` замінює `matches!()`** — зразки (патерни) є повноправними
   конструкціями у виразах.

---

## Рівень 1 — Лексична граматика {#layer-1-lexical-grammar}

### 1.1 Пробільні символи та коментарі {#1-1-whitespace-and-comments}

```ebnf
whitespace      = ' ' | '\t' | '\r' | '\n' ;
line_comment    = '//' , { char_except_newline } , '\n' ;
block_comment   = '/*' , { char_except_star_slash } , '*/' ;
comment         = line_comment | block_comment ;
```

Блокові коментарі **не** вкладаються один в одного (навмисно — це робить лексер тривіальним).
Коментарі документації є синтаксичним цукром (`///` → `@doc("…")`).

### 1.2 Ідентифікатори {#1-2-identifiers}

```ebnf
ident_start     = letter | '_' ;
ident_continue  = letter | digit | '_' ;
identifier      = ident_start , { ident_continue } ;
type_param_name = uppercase_letter , { ident_continue } ;
```

`letter` і `digit` допускають Unicode (`unicode_letter`, `unicode_digit`)
на додачу до ASCII — вихідний код Verum повністю підтримує Unicode. Імена
параметрів типів за домовленістю записуються у стилі UpperCamelCase.

### 1.3 Ключові слова {#1-3-keywords}

#### Зарезервовані (3) {#reserved-3}

```ebnf
reserved_keyword = 'let' | 'fn' | 'is' ;
```

Вони *ніколи* не можуть бути ідентифікаторами за жодних обставин.

#### Контекстні (~60) {#contextual-60}

Згруповані так само, як у вихідному файлі EBNF:

| Група | Ключові слова |
|---|---|
| **Основні** | `type`, `where`, `using` |
| **Керування потоком виконання** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Асинхронність / конкурентність** | `async`, `await`, `spawn`, `defer`, `errdefer`, `try`, `yield`, `throws`, `select`, `nursery` |
| **Модифікатори** | `pub`, `mut`, `const`, `unsafe`, `pure` |
| **FFI** | `ffi` |
| **Модульна система** | `module`, `mount`, `implement`, `context`, `protocol`, `extends` |
| **Різне** | `self`, `super`, `crate`, `static`, `meta`, `provide`, `finally`, `recover`, `invariant`, `decreases`, `stream`, `tensor`, `affine`, `linear`, `public`, `internal`, `protected`, `ensures`, `requires`, `result`, `some` |
| **DSL доведень** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists` |
| **Узгодження з AST** | `ref`, `move`, `as`, `in`, `Self`, `private`, `checked`, `view`, `extern`, `cofix`, `dyn`, `biased` |

`default` відсутнє у списку ключових слів граматики — воно обробляється як
контекстний ідентифікатор у `impl_item`, щоб `fn default()` і
`T.default()` продовжували розбиратися парсером.

### 1.4 Літерали {#1-4-literals}

#### 1.4.1 Числові {#1-4-1-numeric}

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

Символи підкреслення дозволені будь-де всередині цифр (`1_000_000`); перед
суфіксом підкреслення не потрібне (`42i32`).

#### 1.4.2 Текстові {#1-4-2-text}

Verum має **дві форми текстових літералів** (навмисно мінімалістично):

```ebnf
plain_string    = '"' , { string_char | escape_seq } , '"' ;
raw_multiline   = '"""' , raw_multiline_content , '"""' ;
string_lit      = plain_string | raw_multiline ;
byte_string_lit = 'b' , '"' , { byte_string_char | byte_escape_seq } , '"' ;
char_lit        = "'" , ( char | escape_seq ) , "'" ;
```

Потрійні лапки = **завжди сирий (raw), багаторядковий літерал**. Щоб вставити `"""`
буквально, використовуйте чотири лапки (`"""" ... """"`). Синтаксис у стилі Rust `r#"…"#`
**навмисно прибрано**.

```ebnf
escape_seq = '\' , ( 'n' | 'r' | 't' | '0' | 'a' | 'b' | 'f' | 'v'
                  | '\' | '"' | "'"
                  | 'x' , hex_digit , hex_digit
                  | 'u' , '{' , hex_sequence , '}' ) ;
```

#### 1.4.3 Рядки форматування (інтерполяція) {#1-4-3-format-strings-interpolation}

```ebnf
interpolated_string = interpolated_prefix , '"' , { string_char | interpolation } , '"' ;
interpolation       = '{' , expression , [ ':' , format_spec ] , '}' ;
```

Вбудовування довільних виразів: `f"x = {x}, y = {y + 1:.3}"`.

#### 1.4.4 Теговані літерали {#1-4-4-tagged-literals}

```ebnf
tagged_literal      = format_tag , '#' , tagged_content ;
tagged_content      = plain_string | raw_multiline ;

tagged_interpolated = format_tag , '#' , tagged_interpolated_content ;
tagged_interpolation = '${' , expression , '}' ;
```

Тег формату вмикає **перевірку вмісту під час компіляції** за категорією:

| Категорія | Теги |
|---|---|
| Обмін даними | `json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv` |
| Мови запитів | `sql`, `gql`, `graphql`, `cypher`, `sparql` |
| Зіставлення зі зразком | `rx`, `re`, `regex`, `glob`, `xpath`, `jpath` |
| Ідентифікатори | `url`, `uri`, `email`, `path`, `mime`, `uuid`, `urn` |
| Часові дані | `d`, `dur`, `tz`, `date`, `time`, `datetime` |
| Мережа | `ip`, `cidr`, `mac`, `host` |
| Версіонування / кодування | `ver`, `semver`, `b64`, `hex`, `pct` |
| Структуровані дані | `mat`, `vec`, `interval`, `ratio`, `tensor` |
| Код / DSL | `sh`, `css`, `lua`, `asm`, `contract` |
| Наукові | `chem`, `music`, `geo` |
| Користувацькі | будь-який `identifier` |

`json#"…"`, `sql#"""…"""`, `rx#"…"`, `url#"…"` — парсер передає керування
валідатору тегу та конструює відповідний семантичний тип
(`JsonValue`, `SqlQuery`, `Regex`, `Url`, …) під час компіляції. Невалідний
вміст є **помилкою компіляції**, а не винятком часу виконання.

#### 1.4.5 Складені та контекстно-адаптивні літерали {#1-4-5-composite-context-adaptive-literals}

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

#### 1.4.6 Булеві {#1-4-6-boolean}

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
arrow_op       = '->' | '=>' ;
optional_chain = '?.' ;
null_coalesce  = '??' ;
```

`implies` та `<->` є СПЕЦИФІКАЦІЙНИМИ зв'язками. Вони приймаються у
`requires` та `ensures`; у звичайному виразі `a implies b`
відхиляється — перевіряльник повідомляє, що оператор потребує
реалізації протоколу, а жоден тип у `core/` її не надає. Для імплікації
часу виконання пишіть `!a || b`.

```verum
fn f(x: Int) -> Int
    requires x > 0 <-> x >= 1
    ensures  result > 0 implies x > 0
{ x }
```

Повну таблицю пріоритетів див. у розділі [Оператори](/uk/docs/reference/operators).

### 1.6 Пунктуація {#1-6-punctuation}

```ebnf
punctuation = '(' | ')' | '[' | ']' | '{' | '}'
            | '<' | '>' | ',' | ';' | ':' | '.' | '@'
            | '?' | '&' | '|' | '%' | '!' | '#' | '_' ;
```

---

## Рівень 2 — Синтаксична граматика {#layer-2-syntactic-grammar}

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

**Шар (`layer`)** — це іменована група зв'язувань `provide`, і шари
компонуються за допомогою `+`:

```verum
layer DbLayer  { provide Pool = P { n: 1 }; }
layer AppLayer = DbLayer + LogLayer;
```

Форма композиції бере шари зліва направо; порядок ініціалізації
виводиться із залежностей між наданими контекстами, тож порядок
запису не збігається з порядком виконання.

### 2.2 Видимість та атрибути {#2-2-visibility-and-attributes}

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

`@verify` обирає **семантичну стратегію**, а не конкретний
розв'язувач — компілятор добирає адаптер або портфоліо згідно з маршрутизатором.
Див. [Маршрутизація SMT](/uk/docs/verification/smt-routing).

Чотирнадцять допустимих стратегій упорядковані на строго монотонній
$\nu$-ординальній драбині (повну драбину див. у
[Поступовій верифікації](/uk/docs/verification/gradual-verification)).
Спискова форма задає ланцюжок резервного переходу:
`@verify([proof, static, runtime])` спершу запускає `proof`; у разі невдачі
переходить до `static`, а потім до `runtime`. Ланцюжки записуються
від менш довірених праворуч до найбільш довірених ліворуч (ліворуч — найвища довіра);
ядро доведень відхиляє ланцюжки, що порушують монотонність, як-от `@verify([runtime, proof])`.
`assume` є аварійним виходом поза драбиною — його використання в ланцюжку вимикає
верифікацію для решти ланцюжка та відстежується аудитом через
`verum audit --assumptions`.

#### Класифікація атрибутів (перероблення архітектури) {#attribute-classification-the-architecture-rework}

Атрибути Verum поділяються на два архітектурні класи:

**1. Внутрішні типізовані атрибути компілятора** — розпізнаються за ім'ям у
парсері; їхня семантична форма живе у
`verum_ast::attr::typed::*`, оскільки проходи на Rust (TCB / конвеєр /
обхідник аудиту / драйвер CLI) диспетчеризуються за ними під час компіляції:

| Атрибут | Спец. | Місце диспетчеризації |
|---|---|---|
| `@verify(strategy)` | §12 | `verum_smt::verify_strategy::extract_from_attributes` |
| `@framework(name, "cite")` | §6 | `verum_kernel::axiom::load_framework_axioms` (TCB) |
| `@framework_translate(s, t, "cite")` | Task C7b | `verum_cli::commands::audit::collect_framework_markers_from` |
| `@extract[(target)]` / `@extract_witness[(target)]` / `@extract_contract[(target)]` | §8.6 | `verum_cli::commands::extract::collect_extract_requests` |
| `@enact(epsilon = "...")` | §11 | `verum_cli::commands::audit::audit_epsilon` |
| `@accessibility(λ)` | Diakrisis Axi-4 | обхідник аудиту |
| `@quantity(0 \| 1 \| omega)` | §7.6 | перевіряльник типів |
| `@derive(Trait, ...)` | §8.7 | макроси виведення (`derive`) |
| `@cfg(...)` | §3.2 | умовна компіляція |
| `@inline` / `@cold` / `@repr(C)` / тощо | різне | підказки для генерації коду |
| `@arch_module(...)` | [ATS-V](../architecture-types/index.md) | `verum_kernel::arch` + фаза 6.5 ATS-V |

**2. Дорадчі атрибути метасистеми** — розбираються через загальну форму
`identifier(args)`; семантична валідація відбувається в
`core/meta/diakrisis_attrs.vr` (та інших метамодулях). Розширення
парсера не потрібне; користувачі можуть визначати аналогічні класифікатори
у власних метамодулях:

| Атрибут | Спец. | Метафункція |
|---|---|---|
| `@effect(kind)` | Part B §9 | `parse_effect_attr` |
| `@infinity_category(level)` | Part B §4 | `parse_infinity_category` |
| `@autopoietic(epsilon, depth)` | Part B §5 | `parse_autopoietic` |
| `@ludic_design` | Part B §10 | `parse_ludic_design` |
| `@cut_elimination[(bound)]` | Part B §10 | `parse_cut_elimination` |

**Архітектурний принцип (V8.1 META1)**: *типізовані атрибути
зарезервовані для внутрішньої диспетчеризації компілятора там, де важливі
продуктивність або обмеження TCB*. Будь-який дорадчий маркер, що НЕ
бере участі в диспетчеризації часу компіляції, КРАЩЕ виражати через
метасистему — жодного роздування граматики, розширюваність користувачем,
єдине джерело істини (визначення + валідація + рядок документації + посилання
на специфікацію — усе в одному `.vr`-файлі).

#### ATS-V `@arch_module(...)` — архітектурна система типів ATS-V {#ats-v-archmodule-ats-v-architectural-type-system}

Типізований атрибут `@arch_module(...)` (згідно зі специфікацією ATS-V §8) приймає
**іменовані аргументи**, що розбираються через загальну форму `attribute_args =
named_arg_list` (без нової продукції граматики). Кожне поле
повторно використовує канонічний синтаксис Verum: конструктори варіантів для
перелічуваних полів, літерали списків для колекцій, шляхи ідентифікаторів для
посилань.

```verum
@arch_module(
    exposes = [Capability.Authenticate, Capability.IssueToken],
    requires = [Capability.HashPassword, Capability.RandomBytes],
    preserves = [SessionInvariant.NoTokenLeak],
    at_tier = Tier.MultiTier([Tier.Aot, Tier.Interp]),
    foundation = Foundation.ZfcTwoInacc,
    stratum = MsfsStratum.LFnd,
    lifecycle = Lifecycle.Theorem("v0.1"),
    cve_closure_C = synthesize_session_token,    // C — конструктивна
    cve_closure_V_strategy = certified,          // V — драбина @verify
    cve_closure_E = AuthenticationServer,        // E — виконувана точка входу
    composes_with = [Database.transactional, Network.tls_v13],
    strict = true,
)
public module authentication { ... }
```

Фаза ATS-V (фаза перевірки архітектурних типів у конвеєрі
компілятора) розбирає іменовані аргументи `@arch_module(...)` у
канонічний запис `Shape` (дзеркало типу `Shape` на боці ядра),
запускає перевірки антипатернів за каталогом із 40 шаблонів
(AP-001..AP-040) і видає структуровану діагностику зі стабільними
кодами помилок RFC у двоаудиторному дизайні (машиночитний
+ людиночитний на одній поверхні).

Повну поверхню архітектурної системи типів див. у [Архітектура як типи](../architecture-types/index.md),
а довідник із 40 антипатернів — у [каталозі антипатернів](../architecture-types/anti-patterns/overview.md).

### 2.3 Модулі та імпорти {#2-3-modules-and-imports}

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

**Індуктивний** тип задається своїми конструкторами та є
обґрунтованим (well-founded) — кожне значення скінченне, тому рекурсія за ним
завершується:

```verum
type Nat is inductive { | Zero | Succ(Nat) };
```

**Коіндуктивний** тип задається своїми ДЕСТРУКТОРАМИ —
спостереженнями, які можна над ним виконати — і його значення можуть бути
нескінченними. Саме його породжують функції `cofix`, і оцінюється він за
продуктивністю, а не за завершуваністю:

```verum
type Str<A> is coinductive { fn head(&self) -> A; fn tail(&self) -> Str<A>; };
```

`codata` — допустимий запис тієї самої ідеї у формі запису,
де кожне поле є спостереженням. Для лексера це звичайний ідентифікатор,
а не ключове слово:

```verum
type Str<A> is codata { head: A, tail: Str<A> };
```

#### Записи {#records}

```ebnf
field_list = [ field , { ',' , field } , [ ',' ] ] ;
field      = { attribute } , [ visibility ] , identifier , ':' , type_expr , [ field_default ] ;
field_default = '=' , expression ;

(* Типи-записи (як вирази типів) приймають необов'язкове кінцеве
   розширення рядка для поліморфізму рядків (T1-E). Закритий запис опускає
   розширення; розширюваний запис захоплює додаткові поля у
   змінній рядка. Див. language/row-polymorphism.md щодо семантики,
   предиката `lacks` та синтаксису splat. *)
record_type     = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
variant         = { attribute } , identifier , [ variant_data ] , [ path_endpoints ] ;
variant_data    = '{' , field_list , '}' | '(' , tuple_payload , ')' ;
tuple_payload   = [ tuple_slot , { ',' , tuple_slot } ] ;
tuple_slot      = [ identifier , ':' ] , type_expr ;
path_endpoints  = '=' , expression , '..' , expression ;          (* форма діапазону *)
type Interval is Zero | One   | Seg()  = Zero..One;

// Форма з анотацією типу — віддзеркалює поверхневий синтаксис `Path<C>(a, b)`,
// що використовується всюди в `core/math/hott.vr`.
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

Імена варіантів живуть у власному просторі імен (`Type.Variant`), тож
зарезервовані ключові слова, такі як `loop`, `merid`, `trunc_path` або `push`,
є валідними ідентифікаторами конструкторів.

#### Сигма-типи (залежні пари) {#sigma-dependent-pair-types}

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

#### Типи-уточнення {#refinements}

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

(* Контракти функцій часу виконання: ПОСЛІДОВНІСТЬ клаузул після
   сигнатури, незалежно від типу повернення — стандартна бібліотека повсюдно
   використовує голі `requires`/`ensures` у звичайних `public fn`. Стара
   форма `ensures_clause = 'where' , …`, документована тут раніше, є
   ЦУКРОВИМ варіантом, перейменованим на `where_ensures_clause` у канонічній
   граматиці; `@ghost` може передувати будь-якій клаузулі (лише для доведень, стирається). *)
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

**Порядок модифікаторів** фіксований і примусово задається граматикою: `pure → meta(N) → async → cofix → unsafe`.

| Модифікатор | Дія |
|---|---|
| `pure` | верифікована компілятором відсутність побічних ефектів |
| `meta`, `meta(N)` | виконання під час компіляції; стадійоване на рівні N |
| `async` | повертає `Future<T>` |
| `cofix` | коіндуктивна нерухома точка; тіло має бути `copattern_body` |
| `unsafe` | обходить гарантії безпеки |

#### Параметри {#parameters}

```ebnf
param_list      = [ param , { ',' , param } , [ ',' ] ] ;
param           = param_pattern | self_param ;
param_pattern   = { attribute } , pattern , ':' , type_expr ;
self_param      = { attribute } , [ ref_modifier ] , 'self' ;
ref_modifier    = '&' , [ lifetime ] , [ ref_kind ] , [ 'mut' ] ;
ref_kind        = 'checked' | 'unsafe' | epsilon ;
```

Безпечна синхронна функція може застосовувати `@noescape` до іменованого керованого
посилання або до керованого приймача (`self`). Запозичення завершується на межі виклику.
Перевизначення протоколу успадковує цю вимогу для відповідного приймача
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
kind_expr            = 'Type' , [ '->' , kind_expr ]
                     | '(' , kind_expr , ')' ;

context_param        = 'using' , identifier ;                  (* поліморфізм контекстів *)
universe_param       = 'universe' , identifier ;
level_param          = identifier , ':' , 'Level' ;
meta_param           = identifier , ':' , 'meta' , type_expr , [ refinement ] ;

bounds         = bound , { '+' , bound } ;
bound          = protocol_bound | associated_type_bound | negative_bound ;
negative_bound = '!' , protocol_path ;
```

#### Можливості рівня типів {#type-level-features}

```ebnf
type_function_def      = 'type' , identifier , '<' , type_function_params , '>' , '=' , type_expr , ';' ;
constrained_type_alias = 'type' , identifier , '<' , constrained_params , '>'
                       , '=' , type_expr , [ type_alias_where ] , ';' ;

existential_type       = 'some' , identifier , ':' , existential_bounds ;
existential_bounds     = existential_bound , { '+' , existential_bound } ;

(* 2.4.7: літерали рівня типів і метаарифметика в позиції типу *)
type_level_literal     = integer_lit | bool_lit | char_lit ;
extended_type_arg      = type_expr | expression | type_level_literal | meta_type_expr ;
```

### 2.7 Типи {#2-7-types}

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

#### Посилання (три рівні) {#references-three-tiers}

```ebnf
managed_reference_type = '&' , [ lifetime ] , [ 'mut' ] , type_expr ;
```

#### Функціональні типи {#function-types}

```ebnf
function_type       = [ 'async' ] , 'fn' , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] ;

(* Ранг-2: функціональний тип квантифікує власні параметри типу *)
rank2_function_type = [ 'async' ] , 'fn' , generics , '(' , type_list , ')' ,
                      [ '->' , type_expr ] , [ context_clause ] , [ generic_where_clause ] ;
```

#### Залежні функціональні типи (Π) {#dependent-function-types-π}

Продукції `Pi` немає, оскільки немає поверхневого синтаксису `Pi`.
`Π` — це назва залежного функціонального типу в ядрі; програма
записує саму залежну функцію й дозволяє їй елаборуватися:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] { [x; n] }

fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

Обидві форми елаборуються в один і той самий вузол `Ty::Pi`. `type X is Pi (n: Int) . T;`
є помилкою розбору — парсер зупиняється на `.`. Див.
[залежні типи](../language/dependent-types.md#the-two-surface-forms-of-π).

#### Ієрархія універсумів {#universe-hierarchy}

```ebnf
universe_type   = 'Type' , [ '(' , universe_level_expr , ')' ] ;

universe_level_expr = integer_lit | identifier
                    | 'max' , '(' , universe_level_expr , ',' , universe_level_expr , ')' ;

```

- `Type(0) : Type(1) : Type(2) : ...` — предикативна ієрархія.
- `Prop : Type(1)` класифікує висловлювання; сама лише перевірка універсумів не встановлює стирання доведень.
- `max(u, v)` зберігає обидва операнди рівня. `imax` не підтримується.
- Поліморфізм рівнів використовує `universe u` або `u: Level` в узагальненнях.

Див. [language/universes.md](../language/universes.md).

#### Тензорні типи (масиви з типізованою формою) {#tensor-types-shape-typed-arrays}

```ebnf
(* shape_params: розділені комами розмірності часу компіляції; кожна є
   цілим літералом, зв'язаним ідентифікатором сорту Nat або виразом метаарифметики.
   Еквівалентна узагальнена форма: Tensor<T, [d1, d2, ...]>. *)
```

Дві еквівалентні форми:

```verum
let a: Tensor<Float32, [3, 224, 224]> = ...;
let b: tensor<3, 224, 224> Float32     = ...;
```

Внутрішнє представлення — єдиний вузол `Type::Tensor { element, shape,
strides }`. Валідацію форми для reshape / matmul / broadcast
виконує `tensor_shape_checker`. Див. [language/tensor-types.md](../language/tensor-types.md).

#### Лінійність у визначеннях типів {#linearity-on-type-definitions}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;
```

Прикріплюється до `type_def` (див. §2.4). `linear T` має бути спожитий
рівно один раз; `affine T` — щонайбільше один раз. Некваліфіковані типи є
необмеженими. Правило контагіозності поширює лінійність вгору через
поля/варіанти; див. [language/linearity.md](../language/linearity.md).

#### Кубічні / залежні типи {#cubical-dependent}

```ebnf
path_type_expr  = 'Path' , type_args , '(' , expression , ',' , expression , ')' ;
dependent_app_type = path , [ type_args ] , '(' , expression_list , ')' ;
                     (* узагальнює Path<A>(a,b) до довільних залежних
                        конструкторів типів, індексованих значеннями часу виконання:
                        Glue<A>(phi, T, e), IsContrMap<A, B>(f),
                        Fiber<A, B>(f, b), C.cells(0) *)
interval_endpoint  = 'i0' | 'i1' ;
genref_type        = 'GenRef' , '<' , type_expr , '>' ;
higher_kinded_type = path , '<' , '_' , '>' ;
```

#### Типи, обмежені повноваженнями {#capability-restricted-types}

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

Правило підтипізації: `T with [A, B, C] <: T with [A, B]`, коли множина
повноважень є надмножиною.

### 2.8 Протоколи та реалізації {#2-8-protocols-and-implementations}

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

(* Блок реалізації — підтримує спеціалізацію та елементи за замовчуванням *)
impl_block        = [ attribute ] , [ 'unsafe' ] , 'implement' , [ generics ] , impl_type
                  , [ where_clause ] , '{' , { impl_item } , '}' ;

impl_type         = type_expr , 'for' , type_expr     (* implement P for T *)
                  | type_expr ;                       (* implement T (власна реалізація) *)

impl_item       = visibility , [ 'default' ] , ( function_def
                                               | type_alias
                                               | const_def
                                               | proof_clause ) ;

(* Зв'язування асоційованого типу всередині блоків `implement` / `protocol`.  *)
(* Відрізняється від `type_def` верхнього рівня (§2.4) — лише зв'язування    *)
(* асоційованого типу використовує `=`. Визначення типів верхнього рівня      *)
(* ЗАВЖДИ використовують `is`.                                                *)
(*                                                                            *)
(* Приклад:                                                                   *)
(*   implement Iterator for Range {                                           *)
(*       type Item = Int;            (* ця продукція *)                       *)
(*       fn next(&mut self) -> ... { ... }                                    *)
(*   }                                                                        *)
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

#### Двовидові контекстні протоколи {#dual-kind-context-protocols}

```ebnf
(* Основна форма *)
context_protocol_def      = visibility , 'context' , 'protocol' , identifier
                          , [ generics ] , protocol_body ;

(* Альтернативна форма (повна симетрія з визначеннями типів) *)
context_type_protocol_def = visibility , 'context' , 'type' , identifier
                          , [ generics ] , [ meta_where_clause ]
                          , 'is' , 'protocol' , protocol_body , ';' ;
```

Контекстний протокол можна використовувати **як** обмеження типу (`T: Logger`,
0 нс), **так і** як ін'єктований контекст (`using [Logger]`, 5–30 нс).

#### Контекстні клаузули (система `using [...]` — 5 форм) {#context-clauses-the-using-system-5-forms}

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
        Logger as primary,                      // з псевдонімом
        Analytics if cfg.analytics_enabled,     // умовний
        !Random,                                // негативний — заборонити Random
    ]
{ ... }
```

#### Групи контекстів та `provide` {#context-groups-provide}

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

(* ЗОВНІШНЄ оголошення може закінчуватися на `...`, віддзеркалюючи прототип C,
   який воно описує — `int open(const char *path, int oflag, ...)`. Лише
   зовнішнє: тіло функції Verum не має способу зчитати хвіст, а виклик,
   що передає його, відхиляється. *)
ffi_param_list    = [ param , { ',' , param } , [ ',' , '...' ] , [ ',' ] ]
                  | '...' ;

extern_block      = 'extern' , [ string_lit ] , '{' , { extern_fn_decl } , '}' ;

(* Контракти межі *)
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
помилок, передачу володіння. Див. [FFI](/uk/docs/language/ffi).

### 2.11 Вирази {#2-11-expressions}

Драбина пріоритетів, згори донизу (від найслабшого → до найсильнішого зв'язування):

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

(* `as` НЕ є постфіксним: префіксний оператор зв'язує сильніше за нього, тож *)
(* `-a as Int` означає `(-a) as Int`. Див. cast_expr у §2.10.              *)
```

:::warning{title="Без ланцюгових порівнянь"}
`a < b < c` розбирається як `(a < b) < c` (лівоасоціативно) — помилка типів.
Використовуйте `a < b && b < c`. Граматика навмисно відхиляє ланцюжки
у стилі Python заради передбачуваності.
:::

#### Деструктурувальне присвоєння {#destructuring-assignment}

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

inject_expr     = 'inject' , path ;
```

`using [Log]` робить `Log.note(..)` доступним для виклику за ім'ям; `inject Log`
іменує сам ЕКЗЕМПЛЯР для передачі далі або збереження.

#### Керування потоком виконання {#control-flow}

```ebnf
if_expr        = 'if' , if_condition , block_expr
               , [ 'else' , ( if_expr | block_expr ) ] ;

(* ланцюжки if-let (семантика RFC 2497) *)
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
closure_expr   = [ 'async' ] , closure_params , [ '->' , type_expr ] , expression ;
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

#### `try` / `recover` / `finally` {#try-recover-finally}

```ebnf
try_expr        = 'try' , block_expr , [ try_handlers ] ;
try_handlers    = try_recovery , [ try_finally ] | try_finally ;
try_recovery    = 'recover' , recover_body ;
recover_body    = recover_match_arms | recover_closure ;
```

#### Потокові літерали та генератори списків/колекцій {#stream-literals-comprehensions}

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

#### Цитування / стадійоване метапрограмування {#quote-staged-metaprogramming}

```ebnf
quote_expr      = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;       (* один $ на кожен рівень виходу зі стадії *)
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

`$var` підставляється у безпосередньо охоплювальний `quote` (стадія $N - 1$);
`$$var` — у батьківський ($N - 2$); `$$$var` — у $N - 3$; і так далі.

#### Квантори (специфікації та доведення) {#quantifiers-specifications-proofs}

```ebnf
forall_expr = 'forall' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;
exists_expr = 'exists' , quantifier_binding , { ',' , quantifier_binding } , '.' , expression ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ] , [ 'where' , expression ] ;
```

Підтримуються три форми: на основі типу, на основі колекції та комбінована.

#### `typeof` та перевірка зразка {#typeof-and-pattern-test}

```ebnf
typeof_expr     = 'typeof' , '(' , expression , ')' ;        (* інформація про тип часу виконання *)

(* `is` є альтернативою comparison_expr (§2.10): він зв'язує так само, як *)
(* `==` і `<`, і приймає ЗРАЗОК праворуч від себе.                         *)
comparison_expr = bitor_expr ,
                  { ( comparison_op , bitor_expr )
                  | ( 'is' , [ 'not' ] , pattern ) } ;
```

### 2.12 Зразки (патерни) {#2-12-patterns}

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

#### Активні зразки (у стилі F#) {#active-patterns-f-style}

```ebnf
active_pattern        = identifier , active_pattern_tail ;
active_pattern_tail   = '(' , ')'                                   (* тотальний, без параметрів *)
                      | '(' , ')' , '(' , pattern_list_nonempty , ')'  (* частковий, без параметрів *)
                      | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ; (* із параметрами *)

pattern_def           = visibility , 'pattern' , identifier , [ pattern_type_params ]
                      , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;
```

Тотальні зразки повертають `Bool`; часткові зразки повертають `Maybe<T>` для
видобування значень.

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

### 2.14 Константи та статики {#2-14-constants-and-statics}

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

Пріоритет розбору з префіксом `@` (вирішується парсером):
1. `@name item …` → **attribute_item**
2. `@name(args)` / `@name[…]` / `@name{…}` → **meta_call**
3. `@builtin` (де `builtin ∈ {const, cfg, file, …}`) → **meta_function**
4. голий `@name` → **at_literal**

### 2.16 Властивості типів (інтроспекція часу компіляції) {#2-16-type-properties-compile-time-introspection}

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

Властивості типів — це канонічна поверхня для оголошеного розміщення в пам'яті та ідентичності.

### 2.17 Вбудовані функції (без суфікса `!`) {#2-17-built-in-functions-no-suffix}

```ebnf
builtin_call         = builtin_name , '(' , [ argument_list ] , ')' ;
builtin_io           = 'print' | 'eprint' ;
builtin_assertion    = 'assert' | 'assert_eq' | 'assert_ne' | 'debug_assert' ;
builtin_control_flow = 'panic' | 'unreachable' | 'unimplemented' | 'todo' ;
builtin_async        = 'join' | 'try_join' | 'join_all' | 'select_any' | 'ready' | 'pin' ;
builtin_name         = builtin_io | builtin_assertion | builtin_control_flow | builtin_async ;
```

Це **функції**, а не макроси. `print(f"x = {x}")` — ніколи `print!()`.

### 2.18 Формальні доведення та верифікація (розділ 2.19 у EBNF) {#2-18-formal-proofs-and-verification-section-2-19-in-the-ebnf}

```ebnf
(* theorem / lemma мають спільну поверхню: стара продукція
   з фіксованим порядком охоплювала лише частку того, що використовують
   парсер і стандартна бібліотека. Зверніть увагу на [ generics ] — форма
   в кутових дужках; старе посилання на [ generic_params ] без дужок було дефектом специфікації. *)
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

(* Доведення теореми існує у двох формах, і обидві використовуються — підраховано
   в дереві коду: 381 тіло у фігурних дужках проти 38 без них. Обидві дужки
   обов'язкові; відсутня закривна фігурна дужка дає E029. *)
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

(* Аксіоми також можуть з'являтися всередині тіл протоколів (T1-R) — вони
   стають зобов'язаннями доведення в кожному місці `implement`, реалізуючи
   теоретико-модельну семантику протоколів: реалізація Є моделлю
   теорії тоді й лише тоді, коли кожна аксіома виконується для її конкретних операцій. *)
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

(* Комбінатори тактик — див. Верифікація → DSL тактик *)
tactic_expr = tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
            | tactic_expr , ';' , tactic_expr
            | '(' , tactic_expr , ')'
            | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
            | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
            (* `first` підтримує ЯК блокову форму, ТАК І спискову форму у стилі Lean *)
            | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
            | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
            | 'all_goals' , '{' , tactic_expr , '}'
            | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
            | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
            | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
            | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
            | identifier ;

(* Обчислювальні ланцюжки *)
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

## Рівень 3 — Відновлення після помилок {#layer-3-error-recovery}

Стратегії відновлення парсера закодовані у граматиці, щоб інструментарій
поводився узгоджено в різних реалізаціях.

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
видаючи по одній діагностиці на кожне відновлення (без каскадів помилок).

---

## Перехресні посилання {#cross-references}

| Якщо ви хочете почитати про… | Див. |
|---|---|
| Дружній огляд цих продукцій | [Мова → Синтаксис](/uk/docs/language/syntax) |
| Поверхня системи типів | [Мова → Типи](/uk/docs/language/types), [Типи-уточнення](/uk/docs/language/refinement-types), [Залежні типи](/uk/docs/language/dependent-types) |
| Зразки (патерни) детально | [Мова → Зразки](/uk/docs/language/patterns) |
| Функції, контракти | [Мова → Функції](/uk/docs/language/functions) |
| Посилання, CBGR | [Мова → Посилання](/uk/docs/language/references), [CBGR](/uk/docs/language/cbgr) |
| Семантика системи контекстів | [Мова → Система контекстів](/uk/docs/language/context-system) |
| Async / nursery / select | [Мова → Асинхронність](/uk/docs/language/async-concurrency) |
| Система макросів / цитування | [Мова → Метапрограмування](/uk/docs/language/meta/overview) |
| Контракти межі FFI | [Мова → FFI](/uk/docs/language/ffi) |
| Семантика DSL доведень | [Верифікація → Доведення](/uk/docs/verification/proofs) |
| Таблиця пріоритетів операторів | [Довідник → Оператори](/uk/docs/reference/operators) |
| Повний покажчик ключових слів | [Довідник → Ключові слова](/uk/docs/reference/keywords) |
| Семантика атрибутів | [Довідник → Реєстр атрибутів](/uk/docs/reference/attribute-registry) |

## Інструментарій {#tooling}

```bash
verum grammar dump            # не існує — див. примітку нижче
verum grammar search <rule>   # не існує — див. примітку нижче
verum grammar validate FILE   # не існує — див. примітку нижче
verum disasm --show-tokens    # не існує — див. примітку нижче
```

:::warning{title="Жодна з цих чотирьох команд не існує"}
Перевірте команди за допомогою:

```
$ verum grammar          # не існує
error: unrecognized subcommand 'grammar'
$ verum disasm           # не існує
error: unrecognized subcommand 'disasm'
verum --help    ->  жодне з цих імен не з'являється
```

Щоб перевірити файл на відповідність граматиці сьогодні, використовуйте `verum check FILE` — ця команда
розбирає та перевіряє типи, а синтаксична помилка повідомляється із зазначенням
продукції, яка очікувалася. Щоб ознайомитися з граматикою, читайте
`grammar/verum.ebnf`; це оголошене джерело істини проєкту, яке
підтримується в узгодженості з парсером шляхом вимірювань.
:::

## Версія {#version}

Ця сторінка відображає версію граматики **3.0** — 2 423 рядки EBNF.
Про майбутні редакції буде оголошено в блозі та додано перехресні посилання сюди.
