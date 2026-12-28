---
sidebar_position: 4
title: Квазицитирование, сплайсинг и гигиена
description: 'Язык шаблонов quote { ... }, формы сплайсинга, QuoteBuilder и гигиена на основе множеств областей видимости (sets-of-scopes).'
locale: "ru"
canonicalId: "language/meta/quote-and-hygiene"
canonicalSha256: "a0e6f3358e8394db"
slug: "/ru/docs/language/meta/quote-and-hygiene"
---

# `quote { ... }`, сплайсинг и гигиена {#quote-splicing-and-hygiene}

Verum предоставляет два способа конструирования кода во время компиляции:
декларативный шаблон `quote { ... }` (основная форма внутри тел `meta fn`) и
императивный API `QuoteBuilder` / `TokenStream` (рассматриваемый в разделах
[Построение потоков токенов](#building-token-streams) и
[API потоков токенов](./token-api)).

На этой странице описаны квазицитирование, каждый оператор сплайсинга из
`grammar/verum.ebnf` и **модель гигиены на основе множеств областей видимости
(sets-of-scopes)**, предотвращающая случайный захват имён.

## Быстрый старт {#quick-start}

Захватите написание идентификатора на уровне токенов во время компиляции с
помощью `@stringify(...)` наряду с вычислением `@const` времени компиляции:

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

## `quote { ... }` — выражение потока токенов {#quote-a-token-stream-expression}

`quote { tokens }` вычисляется в `TokenStream`, содержащий сбалансированное
дерево токенов внутри фигурных скобок. Цитируемые токены проверяются
синтаксически как сбалансированное дерево токенов в момент цитирования и
проходят проверку типов в месте подстановки после раскрытия:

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

### Многотокеновые цитаты {#multi-token-quotes}

Цитата может порождать любую грамматическую единицу, допустимую в месте
подстановки:

- **Цитата выражения**: `quote { x + 1 }`
- **Цитата инструкции**: `quote { let y = f(); }`
- **Цитата элемента**: `quote { public fn g(x: Int) -> Int { x * 2 } }`
- **Цитата блока**: `quote { { let a = 1; a + 1 } }`

Некорректный синтаксис цитирования или несогласованные формы сплайсинга вызывают
ошибки `M400` (`InvalidQuoteSyntax`), `M401` (`UnquoteOutsideQuote`), `M407`
(`InvalidTokenTree`) или `M409` (`RepetitionMismatch`).

## Формы сплайсинга {#splice-forms}

Грамматика (`grammar/verum.ebnf` `quote_expr`) определяет пять конструкций
сплайсинга внутри `quote { ... }`:

```ebnf
quote_expr          = 'quote' , [ quote_stage ] , '{' , token_tree , '}' ;
quote_stage         = '(' , stage_level , ')' ;
quote_interpolation = splice_operator , ( identifier | '{' , expression , '}' ) ;
splice_operator     = '$' , { '$' } ;
quote_repetition    = splice_operator , '[' , 'for' , pattern , 'in' , expression , '{' , token_tree , '}' , ']' ;
quote_stage_escape  = '$' , '(' , 'stage' , stage_level , ')' , '{' , expression , '}' ;
quote_lift          = 'lift' , '(' , expression , ')' ;
```

### `${expr}` — сплайсинг выражения {#expr-expression-splice}

Вычисляет `expr` во время компиляции и подставляет результирующие токены в
охватывающую цитату. Принимает `TokenStream`, `Token`, литералы или значения,
реализующие `ToTokens`:

```verum
meta fn answer() -> TokenStream {
    let n: Int = 42;
    quote { let result = ${n}; }  // подставляет литерал 42
}
```

Четыре предоставляемых компилятором дескриптора AST (`MetaExpr`,
`core.meta.contexts.Type`, `Item` и `Pattern`, наряду с `TokenStream`)
реализуют `ToTokens` (`Statement` и `MetaBlock` не реализуют `ToTokens`). Вызов
`to_tokens()` сохраняет порядок токенов и диапазоны исходного кода (примечание:
записывайте дескриптор синтаксиса типа как `core.meta.contexts.Type`, поскольку
голое `Type` именует универсум):

```verum
mount core.meta.contexts.{AstAccess, MetaExpr, ToTokens};
mount core.meta.token.TokenStream;

public meta fn expression(node: &MetaExpr) -> TokenStream using AstAccess {
    node.to_tokens()
}
```

### `$var` — сокращение для идентификатора {#var-identifier-shorthand}

Сокращённая форма для `${var}` при сплайсинге отдельного связывания переменной:

```verum
fn both_spellings(name: TokenStream) {
    let a = quote { let $name = 0; };
    let b = quote { let ${name} = 0; };
}
```

Используйте `${expr}` всякий раз, когда подставляете составные выражения,
обращения к полям или вызовы методов.

### `$[for pattern in iter { ... }]` — повторение {#for-pattern-in-iter-repetition}

Повторяет цитируемый шаблон по списку времени компиляции, связанному с голым
идентификатором (`iter` должен быть идентификатором, а не вызовом метода вроде
`fields.iter()`, а тело `{ ... }` раскрывается как сырые цитированные деревья
токенов, а не инструкции этапа 1):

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

Когда между повторяемыми потоками требуются явные разделители (например,
запятые в списке аргументов), сформируйте `List<TokenStream>` и объедините их с
помощью `core.meta.quote.join_with(streams, sep)`.

### Условная генерация {#conditional-emission}

`quote` не вводит отдельного синтаксиса `$[if ...]`. Вычисляйте условные
фрагменты обычными выражениями `if` языка Verum и выполняйте сплайсинг
полученного `TokenStream`:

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

### `$$var`, `$(stage N){ expr }` и `lift(expr)` — многоэтапный сплайсинг {#var-stage-n-expr-and-lift-expr-multi-stage-splices}

`quote(M) { ... }` нацелен на явный более низкий этап `M` (всегда строго меньше
охватывающего этапа — например, `quote(1) { ... }` внутри `meta(2) fn` и
`quote(2) { ... }` внутри `meta(3) fn`). Внутри вложенных цитат:

- `$var` выполняет сплайсинг из непосредственно охватывающей цитаты
  (этап `N - 1`).
- `$$var` пересекает одну внешнюю границу цитирования (этап `N - 2`); `$$$var`
  пересекает две и так далее.
- `$(stage N){ expr }` явно вычисляет `expr` на этапе `N`.
- `lift(expr)` поднимает значение времени компиляции на текущем этапе в токены.

Полные примеры и арифметику этапов см. в
[Поэтапное цитирование](./staging).

## Построение потоков токенов {#building-token-streams}

`core.meta.quote.QuoteBuilder` конструирует потоки токенов программно.
Используйте `ident` для имён и `keyword` для исходного написания ключевого
слова, представленного типом `core.meta.token.Keyword`. Написания чувствительны к
регистру: `"fn"`, `"Some"` и `"mount"` порождают разные токены ключевых слов.
`Keyword.from_name(&name)` возвращает `Maybe.None` для нераспознанного
написания; передача нераспознанного написания напрямую в
`QuoteBuilder.keyword` вызывает панику.

`new_spanned(span)` и `with_span(span)` задают `MetaSpan` для вновь порождаемых
листьев и разделителей групп. `splice(stream)` сохраняет переданные деревья и
их исходные диапазоны. `operator("->")` порождает два токена пунктуации: с
`Spacing.Joint` у первого и `Spacing.Alone` у второго.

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

`core.meta.quote.join_with(streams, separator)` вставляет копию разделителя
между соседними потоками, сохраняя границы групп. Для пустого списка возвращает
`TokenStream.empty()`, для списка из одного элемента — сохраняет исходные токены.

Во время компиляции `QuoteBuilder.interpolate` преобразует значение
`T: ToTokens` через `to_tokens()` и подставляет результирующий поток.
`QuoteBuilder.join` принимает `List<T>` с тем же ограничением и порождает
пунктуацию разделителя между элементами. Оба метода требуют контекст `AstAccess`.

## Модель гигиены {#the-hygiene-model}

Verum реализует **гигиену на основе множеств областей видимости
(sets-of-scopes)** (`crates/verum_compiler/src/hygiene/`): каждый идентификатор
несёт множество непрозрачных меток областей видимости (`ScopeSet` /
`SyntaxContext`). Разрешение имён выбирает связывание, множество областей
видимости которого является подмножеством множества областей видимости ссылки,
отдавая предпочтение наиболее специфичному совпадению.

### Метки предотвращают случайный захват {#marks-prevent-accidental-capture}

Каждое раскрытие цитаты выпускает свежую метку. Связывания, введённые внутри
цитаты, несут эту метку и не могут столкнуться со связываниями в коде
вызывающей стороны:

```verum
meta fn opaque_bind() -> TokenStream {
    quote {
        let y = 200;
        y
    }
}

fn caller() {
    let y = 100;
    // Переменная `y` макроса и переменная `y` вызывающего кода несут разные множества областей видимости;
    // `y` вызывающего кода остаётся равной 100.
}
```

### Подставленные идентификаторы сохраняют метки вызывающей стороны {#spliced-identifiers-keep-caller-marks}

Когда вызывающая сторона передаёт идентификатор в макрос, а макрос подставляет
его через `$name` или `${name}`, идентификатор сохраняет множество областей
видимости своего источника, поэтому продолжает разрешаться в связывание
вызывающей стороны:

```verum
meta fn assign_to(name: TokenStream, val: Int) -> TokenStream {
    quote {
        $name = ${lift(val)};
    }
}
```

### Нарушения гигиены {#hygiene-violations}

После подстановки сплайсов компилятор повторно проверяет раскрытые токены на
нарушения гигиены (`M402` `HygieneViolation`, `M404` `ScopeResolutionFailed`,
`M408` `CaptureNotDeclared`). Если макросу необходимо обратиться к связыванию
вызывающей стороны, передайте его явно как параметр и подставьте через сплайсинг,
а не называйте неявно внутри `quote`.

### `Hygiene.gensym` {#hygiene-gensym}

Когда цитата вводит временные переменные или метки, которые должны оставаться
различными между вызовами, запрашивайте свежие имена из контекста `Hygiene`:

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

`Hygiene.gensym(base)` возвращает уникальное имя `Text`, гарантированно не
конфликтующее с пользовательским кодом или другими раскрытиями. Для
многоэтапного кода `Hygiene.stage_unique_ident(base)` включает информацию об
этапе, чтобы имена оставались различными между границами этапов.

### `Hygiene.call_site()`, `def_site()` и `mixed_site()` {#hygiene-callsite-defsite-and-mixedsite}

Все три метода возвращают `MetaSpan`:

- **`Hygiene.call_site()`** — местоположение в исходном коде и контекст гигиены
  в точке вызова макроса. Используйте для диагностики со стороны вызывающего
  кода.
- **`Hygiene.def_site()`** — местоположение и контекст гигиены в точке
  определения макроса. Используйте для внутренних вспомогательных элементов
  макроса и внутренних ошибок.
- **`Hygiene.mixed_site()`** — местоположение точки вызова с семантикой
  разрешения имён из точки определения.

## Отладка цитирования и трассировки раскрытия {#quote-debugging-and-expansion-traces}

Внутри `meta fn` выводите отладочные ориентиры через
`CompileDiag.emit_note(...)`, чтобы инспектировать сгенерированные токены и
диапазоны во время компиляции. (Флаг CLI `--show-expansions` в настоящее время
не реализован в `verum build` или `verum check`.)

### Программная трассировка раскрытия {#programmatic-expansion-trace}

Инструменты компилятора и тесты, напрямую управляющие `QuoteExpander`, могут
включить `ExpansionConfig.debug_bindings = true` (по умолчанию `false`, ноль
аллокаций при отключении), чтобы записывать упорядоченную трассировку шести
контрольных точек гигиены:

| Вид события | Когда записывается |
|-------------|--------------------|
| `EnterQuote` | `enter_quote` увеличивает глубину вложенности цитат |
| `ExitQuote` | `exit_quote` уменьшает глубину вложенности цитат |
| `Binding(BindingKind)` | `process_binding` регистрирует `Variable`, `Parameter`, `Function`, `Type`, `Macro`, `Pattern` или `Label` |
| `Reference` | `process_reference` обрабатывает использование идентификатора |
| `Splice` | Сплайс `$name` разрешается к поиску связывания |
| `Lift` | Обрабатывается выражение `lift(expr)` |

Каждое событие `DebugBindingEvent` содержит `kind`, `name`, `span` и `depth`,
предоставляемые через `debug_bindings_log()` (заимствование) и
`take_debug_bindings_log()` (извлечение).

## Практический пример — гигиенический генератор геттеров и сеттеров {#worked-example-hygienic-getter-setter-generator}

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

## См. также {#see-also}

- **[Модель компиляции](./compilation-model)** — когда выполняется раскрытие
  цитирования.
- **[Виды макросов](./macro-kinds)** — как цитирование вписывается в каждый вид
  макросов.
- **[Поэтапное цитирование](./staging)** — многоэтапное цитирование, `lift` и
  экранирование `$$`.
- **[API потоков токенов](./token-api)** — `TokenStream`, `Token`, `MetaSpan` и
  `CompileDiag`.
- **[Диагностика](./error-codes)** — коды цитирования и гигиены `M400`–`M409`.
