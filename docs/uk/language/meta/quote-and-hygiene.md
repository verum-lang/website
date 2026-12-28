---
sidebar_position: 4
title: Quote, підстановка та гігієна
description: Мова шаблонів quote { ... }, форми підстановки, QuoteBuilder та гігієна множин областей видимості.
locale: "uk"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/uk/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, підстановка та гігієна {#quote-splicing-and-hygiene}

Verum надає два способи побудови коду під час компіляції: декларативний
шаблон `quote { ... }` (основна форма всередині тіл `meta fn`) та
імперативний API `QuoteBuilder` / `TokenStream` (описаний у
[Побудова потоків токенів](#building-token-streams) та
[API потоку токенів](./token-api)).

Ця сторінка пояснює цитування, кожен оператор підстановки у `grammar/verum.ebnf` та
**модель гігієни множин областей видимості (sets-of-scopes)**, що запобігає випадковому захопленню імен.

## Швидкий старт {#quick-start}

Зафіксуйте написання токена ідентифікатора під час компіляції за допомогою
`@stringify(...)` разом з обчисленням `@const` часу компіляції:

```verum
@const
fn slot_stride(count: Int, elem_bytes: Int) -> Int {
    count * elem_bytes
}

const FRAME_BYTES: Int = slot_stride(16, 8);

fn main() {
    let tag = @stringify(FRAME_BYTES);
    assert_eq(FRAME_BYTES, 128);
    assert(tag.len() > 0);
    print(f"meta-quote ok: {tag}={FRAME_BYTES}");
}
```

## `quote { ... }` — вираз потоку токенів {#quote-a-token-stream-expression}

`quote { tokens }` обчислюється в `TokenStream`, що містить збалансоване дерево
токенів усередині фігурних дужок. Цитовані токени перевіряються синтаксично як збалансоване
дерево токенів під час цитування, а перевірка типів відбувається в місці підстановки після розгортання:

```verum
mount core.meta.token.TokenStream;

meta fn simple() -> TokenStream {
    quote {
        print("hello");
        let x = 42;
        x + 1
    }
}
```

### Багатотокенні цитування {#multi-token-quotes}

Цитування може породжувати будь-яку граматичну одиницю, допустиму в цільовому місці підстановки:

- **Цитування виразу**: `quote { x + 1 }`
- **Цитування інструкції**: `quote { let y = f(); }`
- **Цитування елемента**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Цитування блоку**: `quote { { let a = 1; a + 1 } }`

Некоректний синтаксис цитування або неузгоджені форми підстановки видають `M400`
(`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407`
(`InvalidTokenTree`) або `M409` (`RepetitionMismatch`).

## Форми підстановки {#splice-forms}

Граматика (`grammar/verum.ebnf` `quote_expr`) визначає п’ять конструкцій підстановки
всередині `quote { ... }`:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — підстановка виразу {#expr-expression-splice}

Обчислює `expr` під час компіляції та підставляє отримані токени в
охоплювальне цитування. Приймає `TokenStream`, `Token`, літерали або значення,
що реалізують `ToTokens`:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // підставляє літерал 42
}
```

Чотири надані компілятором дескриптори AST (`MetaExpr`, `core.meta.contexts.Type`, `Item`
і `Pattern`, поряд із `TokenStream`) реалізують `ToTokens` (`Statement` і
`MetaBlock` не реалізують `ToTokens`). Виклик `to_tokens()` зберігає порядок
токенів та вихідні проміжки (примітка: записуйте дескриптор синтаксису типу як
`core.meta.contexts.Type`, оскільки голе `Type` позначає всесвіт):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — скорочений запис ідентифікатора {#var-identifier-shorthand}

Скорочення для `${var}` під час підстановки одного зв’язування змінної:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Використовуйте `${expr}` щоразу, коли підставляєте складені вирази, звернення до полів або
виклики методів.

### `$[for pattern in iter { ... }]` — повторення {#for-pattern-in-iter-repetition}

Повторює цитований шаблон по списку часу компіляції, зв’язаному з голим ідентифікатором
(`iter` має бути ідентифікатором, а не викликом методу на кшталт `fields.iter()`, а тіло
`{ ... }` розгортається як сирі цитовані дерева токенів, а не інструкції етапу 1):

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn derive_getters<T>() -> TokenStream using [TypeInfo] {
    let fields = TypeInfo.fields_of<T>();
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let mut methods = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        methods.push(quote {
            public fn $getter(&self) -> $ty_tok {
                self.$field_tok.clone()
            }
        });
    }

    quote {
        implement $type_tok {
            $[for m in methods { $m }]
        }
    }
}
```

Коли потрібні явні роздільники між повторюваними потоками (наприклад, коми в
списку аргументів), побудуйте `List<TokenStream>` і об’єднайте їх через
`core.meta.quote.join_with(streams, sep)`.

### Умовна генерація {#conditional-emission}

`quote` не вводить окремого синтаксису `$[if ...]`. Обчислюйте умовні
фрагменти за допомогою звичайних виразів `if` у Verum і підставляйте отриманий
`TokenStream`:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{CompileDiag, Hygiene};

meta fn build_fn(debug_mode: Bool) -> TokenStream
    using [CompileDiag, Hygiene]
{
    let trace = if debug_mode {
        quote { print("entering foo"); }
    } else {
        TokenStream.empty()
    };
    quote {
        fn foo() -> Int {
            let x = 1;
            $trace
            x
        }
    }
}
```

### `$$var`, `$(stage N){ expr }` та `lift(expr)` — багатоетапні підстановки {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` націлюється на явний нижчий етап `M` (завжди строго менший
за охоплювальний етап — наприклад, `quote(1) { ... }` усередині `meta(2) fn`
та `quote(2) { ... }` усередині `meta(3) fn`). Усередині вкладених цитувань:

- `$var` підставляє в безпосередньо охоплювальне цитування (етап `N - 1`).
- `$$var` перетинає одну зовнішню межу цитування (етап `N - 2`); `$$$var` перетинає
  дві межі тощо.
- `$(stage N){ expr }` явно обчислює `expr` на етапі `N`.
- `lift(expr)` піднімає значення часу компіляції на поточному етапі в токени.

Повні приклади та арифметику етапів див. у [Багатоетапне цитування](./staging).

## Побудова потоків токенів {#building-token-streams}

`core.meta.quote.QuoteBuilder` будує потоки токенів програмно.
Використовуйте `ident` для імен і `keyword` для написання в початковому коді, поданого через
`core.meta.token.Keyword`. Написання чутливе до регістру: `"fn"`, `"Some"` та
`"mount"` утворюють різні токени ключових слів. `Keyword.from_name(&name)` повертає
`Maybe.None` для нерозпізнаного написання; передавання нерозпізнаного написання
безпосередньо до `QuoteBuilder.keyword` спричиняє паніку.

`new_spanned(span)` і `with_span(span)` задають `MetaSpan` для новостворених
листків і роздільників груп. `splice(stream)` зберігає передані дерева та
їхні вихідні проміжки. `operator("->")` генерує два токени пунктуації з
`Spacing.Joint` на першому та `Spacing.Alone` на другому.

```verum
mount core.meta.quote.QuoteBuilder;
mount core.meta.token.TokenStream;

fn declaration() -> TokenStream {
    let body = QuoteBuilder.new()
        .let_binding("copy", TokenStream.ident("input"))
        .build();
    QuoteBuilder.new()
        .function("read", TokenStream.ident("input"), TokenStream.ident("Int"), body)
        .build()
}
```

`core.meta.quote.join_with(streams, separator)` вставляє копію
роздільника між сусідніми потоками, зберігаючи межі груп. Для
порожнього списку повертає `TokenStream.empty()`; одноелементний список зберігає свої початкові
токени.

Під час компіляції `QuoteBuilder.interpolate` перетворює `T: ToTokens` через
`to_tokens()` і підставляє отриманий потік. `QuoteBuilder.join` приймає
`List<T>` із тим самим обмеженням і вставляє пунктуацію роздільника між елементами.
Обидва методи потребують контексту `AstAccess`.

## Модель гігієни {#the-hygiene-model}

Verum реалізує **гігієну множин областей видимості (sets-of-scopes)**
(`crates/verum_compiler/src/hygiene/`): кожен ідентифікатор несе множину
непрозорих міток областей видимості (`ScopeSet` / `SyntaxContext`). Розв’язання обирає
зв’язування, чия множина областей видимості є підмножиною множини областей видимості посилання, надаючи перевагу
найбільш специфічному збігу.

### Мітки запобігають випадковому захопленню {#marks-prevent-accidental-capture}

Кожне розгортання цитування карбує свіжу мітку. Зв’язування, введені всередині цитування,
несуть цю мітку і не можуть конфліктувати зі зв’язуваннями в коді місця виклику:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // `y` макроса та `y` місця виклику несуть різні множини областей видимості;
    // `y` місця виклику залишається 100.
}
```

### Підставлені ідентифікатори зберігають мітки місця виклику {#spliced-identifiers-keep-caller-marks}

Коли код місця виклику передає ідентифікатор у макрос і макрос підставляє його через
`$name` або `${name}`, ідентифікатор зберігає множину областей видимості свого походження, тож він
і надалі розв’язується до зв’язування місця виклику:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Порушення гігієни {#hygiene-violations}

Після підстановки сплайсів компілятор повторно перевіряє розгорнуті токени на
порушення гігієни (`M402` `HygieneViolation`, `M404` `ScopeResolutionFailed`,
`M408` `CaptureNotDeclared`). Якщо макросу потрібно послатися на зв’язування місця виклику,
прийміть його явно як параметр і підставте, замість того щоб називати його
неявно всередині `quote`.

### `Hygiene.gensym` {#hygiene-gensym}

Коли цитування вводить тимчасові змінні або мітки, що мають залишатися різними
між викликами, запитуйте свіжі імена з контексту `Hygiene`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta fn with_lock(body: TokenStream) -> TokenStream using [Hygiene] {
    let g = Token.ident(Hygiene.gensym("lock_guard"));
    let res = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $g = self.lock.acquire();
            let $res = $body;
            drop($g);
            $res
        }
    }
}
```

`Hygiene.gensym(base)` повертає унікальне ім’я `Text`, яке гарантовано не конфліктує
з кодом користувача чи іншими розгортаннями. Для багатоетапного коду
`Hygiene.stage_unique_ident(base)` додає інформацію про етап, щоб імена залишалися
різними через межі етапів.

### `Hygiene.call_site()`, `def_site()` та `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

Усі три повертають `MetaSpan`:

- **`Hygiene.call_site()`** — розташування в початковому коді та контекст гігієни, де
  було викликано макрос. Використовуйте для діагностики з боку місця виклику.
- **`Hygiene.def_site()`** — розташування та контекст гігієни, де макрос було
  визначено. Використовуйте для внутрішніх допоміжних засобів макроса та внутрішніх помилок.
- **`Hygiene.mixed_site()`** — розташування місця виклику із семантикою розв’язання
  місця визначення.

## Налагодження цитування та траси розгортання {#quote-debugging-and-expansion-traces}

Усередині `meta fn` виводьте діагностичні орієнтири через `CompileDiag.emit_note(...)`,
щоб інспектувати згенеровані токени та проміжки під час компіляції. (Прапорець CLI
`--show-expansions` наразі не реалізований у `verum build` чи `verum check`.)

### Програмне трасування розгортання {#programmatic-expansion-trace}

Інструменти компілятора та тести, що безпосередньо керують `QuoteExpander`, можуть увімкнути
`ExpansionConfig.debug_bindings = true` (усталено `false`, нульові алокації, коли
вимкнено), щоб записувати впорядковану трасу шести контрольних точок гігієни:

| Вид події | Коли записується |
|-----------|------------------|
| `EnterQuote` | `enter_quote` збільшує глибину вкладеності цитування |
| `ExitQuote` | `exit_quote` зменшує глибину вкладеності цитування |
| `Binding(BindingKind)` | `process_binding` реєструє `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern` або `Label` |
| `Reference` | `process_reference` опрацьовує використання ідентифікатора |
| `Splice` | Підстановка `$name` розв’язується до пошуку зв’язування |
| `Lift` | Опрацьовується вираз `lift(expr)` |

Кожна `DebugBindingEvent` містить `kind`, `name`, `span` та `depth`, доступні
через `debug_bindings_log()` (позичання) і `take_debug_bindings_log()` (вичерпання).

## Практичний приклад — гігієнічний генератор гетерів і сетерів {#worked-example-hygienic-getter-setter-generator}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

@derive_macro("Accessors")
public meta fn derive_accessors<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    let type_tok = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    let mut accessors = List<TokenStream>.new();

    for f in fields {
        let getter = Token.ident(f"get_{f.name}");
        let setter = Token.ident(f"set_{f.name}");
        let field_tok = Token.ident(f.name.clone());
        let ty_tok = Token.ident(f.type_name.clone());
        let param = Token.ident(Hygiene.gensym("value"));
        accessors.push(quote {
            public fn $getter(&self) -> &$ty_tok {
                &self.$field_tok
            }

            public fn $setter(&mut self, $param: $ty_tok) {
                self.$field_tok = $param;
            }
        });
    }

    quote {
        implement $type_tok {
            $[for item in accessors { $item }]
        }
    }
}
```

## Див. також {#see-also}

- **[Модель компіляції](./compilation-model)** — коли виконується розгортання цитування.
- **[Види макросів](./macro-kinds)** — як цитування поєднуються з кожним видом макросів.
- **[Стадіювання](./staging)** — багатоетапні цитування, `lift` та екранування `$$`.
- **[API потоку токенів](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  та `CompileDiag`.
- **[Діагностика](./error-codes)** — коди цитування та гігієни `M400`–`M409`.
