---
sidebar_position: 6
title: API потоку токенів
description: "Типи TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag та core.meta.reflection у стандартній бібліотеці Verum."
locale: "uk"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/uk/docs/language/meta/token-api"
---

# API потоку токенів {#the-token-stream-api}

`quote { ... }` — це декларативний спосіб побудови синтаксису. Коли метафункції потрібно проаналізувати вхідні токени, змінити діапазони (`MetaSpan`), отримати метадані типів або видати структуровану діагностику, вона використовує модулі стандартної бібліотеки з простору `core.meta`:

| Модуль | Основні оголошення |
|--------|------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | Чотирнадцять метаконтекстів (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), непрозорі дескриптори AST (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) і `ToTokens` |

## Швидкий старт {#quick-start}

```verum
mount core.meta.token.{TokenStream, Delimiter};

fn build_and_inspect_tokens() {
    let head = TokenStream.ident("point");
    let parsed = TokenStream.from_str("x + y").unwrap();
    let grouped = parsed.wrap(Delimiter.Parenthesis);
    let combined = head + grouped;
    assert(!combined.is_empty());
    assert_eq(combined.len(), 2);
    assert(combined.flatten().len() >= 4);
}
```

## Модель даних {#the-data-model}

Метапрограмування аналізує синтаксис на двох рівнях:

1. **Дерева токенів (`core.meta.token`)** — збалансовані послідовності елементів
   `TokenTree` (`Leaf(Token)` або `Grouped(TokenGroup)`). Створюються за допомогою
   `quote { ... }`, `QuoteBuilder` та `TokenStream.from_str(...)`.
2. **Рефлексія та непрозорі дескриптори AST (`core.meta.reflection` і `AstAccess`)**
   — структуровані записи рефлексії (`FieldInfo`, `VariantInfo`, `FunctionInfo`,
   `ProtocolInfo`, `TypeKind`), які повертає `TypeInfo`, а також непрозорі
   дескриптори AST компілятора (`MetaExpr`, `core.meta.contexts.Type`, `Item`,
   `Pattern`, `Statement`, `MetaBlock`), що розбираються й обходяться через `AstAccess`.

:::info{title="Без окремого сімейства структур Ident, Punct чи *Ast"}

Ідентифікатори та розділові знаки — це варіанти `TokenKind` у `Token`
(`TokenKind.Ident(Text)` і `TokenKind.Punct(Char, Spacing)`), а не окремі
структурні типи. Так само в `core.meta` немає публічних структур `FnAst`, `TypeAst`,
`BlockAst` чи `Quotable`: використовуйте `Token` / `TokenStream` для токенів,
`ToTokens` для перетворення в токени, дескриптори `AstAccess` (`MetaExpr`, `Item`,
`MetaBlock`, …) для розібраних вузлів AST і `core.meta.reflection` (`FunctionInfo`,
`FieldInfo`, `VariantInfo`) для структурованих метаданих.

:::

## `TokenStream` {#tokenstream}

`TokenStream` — це впорядкована послідовність значень `TokenTree`, що містить
охопний `MetaSpan` (`core.meta.token`):

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Основні операції {#core-operations}

| Метод | Повертає | Призначення |
|-------|----------|-------------|
| `TokenStream.empty()` | `TokenStream` | Створити порожній потік |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Одиночний лист або дерево токенів |
| `TokenStream.from_trees(trees)` | `TokenStream` | Прийняти володіння впорядкованим `List<TokenTree>` |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Зручні конструктори однотокенного потоку |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Виконати лексичний розбір рядка `Text` у токени |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Розмір потоку й охопний діапазон |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Спожити й об'єднати потоки (також підтримує `+` через `Add`) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | Позичити перше або останнє дерево верхнього рівня |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Позичити дерева верхнього рівня в порядку вихідного коду |
| `stream.into_trees()` | `List<TokenTree>` | Спожити потік і отримати його дерева верхнього рівня |
| `stream.clone()` | `TokenStream` | Глибоко скопіювати потік і вкладені групи разом із діапазонами |
| `stream.to_trees()` | `List<TokenTree>` | Скопіювати кожне дерево, роздільник, лист і діапазон |
| `stream.flatten()` | `List<Token>` | Скопіювати всі листові токени в порядку вихідного коду крізь вкладені групи |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | Вирізати або розділити по межах дерев верхнього рівня |
| `stream.wrap(delimiter)` | `TokenStream` | Обгорнути потік у `TokenGroup` |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Перетворити дерева верхнього рівня в порядку вихідного коду |
| `stream.with_span(span)` | `TokenStream` | Застосувати `span` до потоку та його дерев |

### Об'єднання потоків токенів {#combining-token-streams}

`TokenStream` реалізує `Add` (`a + b`) і може бути безпосередньо підставлений у
`quote { ... }`:

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Лексичний розбір тексту на токени {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` запускає
лише лексер. Він зупиняється на першій некоректній лексичній послідовності, не
перевіряючи граматику вищого рівня; передайте отриманий потік у `AstAccess.parse_expr`
або `AstAccess.parse_item`, щоб перевірити граматику:

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.BuildAssets;

meta fn load_tokens() -> TokenStream using [BuildAssets] {
    match BuildAssets.load_text("codegen/fragment.vr") {
        Result.Ok(raw) => match TokenStream.from_str(raw) {
            Result.Ok(ts) => ts,
            Result.Err(_) => TokenStream.empty(),
        },
        Result.Err(_) => TokenStream.empty(),
    }
}
```

## `Token`, `TokenKind` і `Spacing` {#token-tokenkind-and-spacing}

Лист у `TokenTree` — це `Token { kind: TokenKind, span: MetaSpan }`:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // одразу слідує інший розділовий знак (напр., `-` у `->`)
    | Alone;  // відокремлений від наступних токенів
```

### Конструктори й методи доступу для `Token` {#constructors-and-accessors-on-token}

| Метод | Повертає | Призначення |
|-------|----------|-------------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Створити токен-ідентифікатор |
| `Token.keyword(kw)` | `Token` | Створити токен ключового слова |
| `Token.literal(lit)` | `Token` | Створити токен-літерал |
| `Token.punct(ch, spacing)` | `Token` | Створити токен розділового знака |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Перевірити та видобути ім'я ідентифікатора |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Перевірити та видобути ключове слово |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Перевірити та позичити вміст літерала |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Перевірити та видобути розділовий знак |
| `token.with_span(span)` | `Token` | Замінити `MetaSpan` токена |

Щоб створити свіжі гігієнічні імена ідентифікаторів, викличте `Hygiene.gensym("prefix")`
або `Hygiene.stage_unique_ident("prefix")` (обидві повертають `Text`), а потім
обгорніть результат за допомогою `Token.ident(...)` або `TokenStream.ident(...)`.

## `Literal` {#literal}

Позичте корисне навантаження літерала токена через `token.as_literal()`.
Конструктори `Literal.int`, `Literal.float`, `Literal.string`, `Literal.char` і
`Literal.bool` створюють стандартні літерали; `Literal.raw_string` і
`Literal.format_string` зберігають метадані різновиду рядка.

| Метод доступу | Результат |
|---------------|-----------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (позичено з літерала) |

Кожен метод доступу повертає `Maybe.None` для інших різновидів літералів. Для
символьних і булевих літералів зіставляйте зразки безпосередньо з
`Literal.Char(c)` і `Literal.Bool(b)`. Охопний `Token` зберігає вихідний `MetaSpan`.

## `TokenGroup` і `Delimiter` {#tokengroup-and-delimiter}

`TokenGroup` представляє збалансований підпотік у роздільниках:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // групування без видимих роздільників

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` зберігає пріоритет операторів під час розкриття, не
додаючи видимих дужок у діагностику чи відформатований вивід. Використовуйте
`group.delimiter()`, `group.tokens()`, `group.tokens_mut()` та
`group.into_tokens()` для інспектування або розгортання груп.

## `AstAccess` та непрозорі дескриптори AST {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` розбирає значення `TokenStream` у непрозорі
дескриптори компілятора (`MetaExpr`, `core.meta.contexts.Type`, `Item`,
`Pattern`, `Statement`, `MetaBlock`), підтримує розбір із відновленням після
помилок (`parse_*_recovery`), обхід AST (`visit_expr`, `visit_type`, `visit_item`,
`visit_all_exprs`) і форматований друк (`pretty_print`, `pretty_print_expr`,
`pretty_print_type`).

Чотири з цих типів дескрипторів (`MetaExpr`, `core.meta.contexts.Type`, `Item` і `Pattern`, поряд із `TokenStream`) реалізують `ToTokens` (`meta fn to_tokens(&self) -> TokenStream using AstAccess`), зберігаючи вихідний порядок токенів і їхні діапазони (`Statement` і `MetaBlock` не реалізують `ToTokens`).

## Рефлексія — `TypeInfo` і `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

Використовуйте `TypeInfo`, коли потрібно проінспектувати узагальнений параметр типу `T` під час компіляції:

| Метод | Повертає |
|-------|----------|
| `TypeInfo.name_of<T>()` | Канонічне крапкове ім'я типу (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Некваліфіковане ім'я типу (`Text`) |
| `TypeInfo.module_of<T>()` | Шлях до модуля визначення (`Text`) |
| `TypeInfo.kind_of<T>()` | `TypeKind` (`Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`, `Tuple`, `Array`, …) |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>` |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>` |
| `TypeInfo.generics_of<T>()` | `List<GenericParam>` |
| `TypeInfo.protocols_of<T>()` | `List<ProtocolInfo>` |
| `TypeInfo.implements<T, P>()` | `Bool` |
| `TypeInfo.attributes_of<T>()` | `List<Attribute>` |
| `TypeInfo.functions_of<T>()` | `List<FunctionInfo>` |
| `TypeInfo.is_copy<T>()` / `.is_send<T>()` / `.is_sync<T>()` / `.is_sized<T>()` | `Bool` |
| `TypeInfo.memory_layout_of<T>()` / `.field_offset<T>(name)` | `List<FieldOffset>` / `Maybe<FieldOffset>` |
| `T.size` / `T.alignment` / `T.stride` | `Int` (властивості типу) |

`FieldInfo` і `VariantInfo` містять `name`, `index`, `attributes`, `doc` і
`span`, а також `has_attribute(name)` і `get_attribute(name) -> Maybe<&Attribute>`
(який повертає перший відповідний атрибут у порядку вихідного коду). Порожнє ім'я
поля або ім'я у вигляді десяткового числа ASCII позначає поле кортежу.

`ProtocolInfo.all_methods()` позичає обов'язкові методи, а за ними — надані
методи в порядку оголошення. `FunctionInfo.self_param()` позичає приймач (`self`),
якщо він наявний, а `non_self_params()` позичає решту параметрів. `VariantInfo.pattern()`,
`FunctionInfo.signature()` та `LifetimeParam.declaration()` повертають
`Text` із володінням.

### Перевірка обмежень перед генерацією {#checking-constraints-before-emitting}

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()}: not Copy",
        Hygiene.call_site(),
    );
    return TokenStream.empty();
}
```

## `MetaSpan` {#metaspan}

Токени, атрибути та записи рефлексії містять `MetaSpan` із модуля
`core.meta.span` (відмінний від `core.tracing.data.Span`). Викличте `location()`,
щоб перетворити `MetaSpan` на `SourceLocation` (файл, рядок, стовпець, зміщення),
коли доступна інформація про вихідний код.

| Метод | Повертає | Призначення |
|-------|----------|-------------|
| `MetaSpan.call_site()` | `MetaSpan` | Місце виклику макросу |
| `MetaSpan.def_site()` | `MetaSpan` | Місце визначення макросу |
| `MetaSpan.mixed_site()` | `MetaSpan` | Позиція місця виклику з гігієною місця визначення |
| `MetaSpan.synthetic()` | `MetaSpan` | Синтетичний діапазон без позиції у вихідному коді |
| `span.location()` | `Maybe<SourceLocation>` | Файл, рядок, стовпець, зміщення (якщо не синтетичний) |
| `span.start()` / `span.end()` | `Int` | Байтові зміщення |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Байтова ширина |
| `span.join(other)` | `MetaSpan` | Найменший охопний діапазон |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Вужчий напіввідкритий піддіапазон |
| `span.source_text()` | `Maybe<Text>` | Вихідний текст, охоплений діапазоном |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Предикати діапазонів |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Прапорці походження |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Перетегувати гігієну діапазону |

При виклику у звичайному коді часу виконання чотири конструктори позицій повертають
синтетичні діапазони з різними ідентичностями гігієни (`call_site()`, `def_site()`
та `mixed_site()` різні; `synthetic()` поділяє ідентичність гігієни з `call_site()`).
Для безпозиційних діапазонів часу виконання `a.join(b)` повертає діапазон із
гігієною `a`, а `a.subspan(0, 0)` повертає `Maybe.Some(...)`, тоді як будь-який
інший інтервал повертає `Maybe.None`.

Завжди зіставляйте зі зразком результати `location()` і `source_text()`, оскільки
синтетичні діапазони не мають файлу чи байтів вихідного коду:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Ітерація по діагностичних діапазонах (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` повертає знімок із володінням, що спершу видає первинний
діапазон із міткою `Maybe.None`, а далі — позначені мітками діапазони в порядку
додавання. Зміна початкового `MultiSpan` не впливає на наявний ітератор;
використовуйте `into_iter()`, коли передаєте володіння.

## Діагностика — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` — це діагностичний інтерфейс для метафункцій:

```verum
CompileDiag.emit_error(message: Text, span: MetaSpan);
CompileDiag.emit_warning(message: Text, span: MetaSpan);
CompileDiag.emit_note(message: Text, span: MetaSpan);
CompileDiag.emit_help(message: Text, span: MetaSpan);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: MetaSpan);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

Функції `abort` немає: видайте помилку та поверніть `TokenStream.empty()`, щоб
за один прохід компіляції могло накопичитися кілька діагностичних повідомлень.

### Структурована діагностика (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Використовуйте `.warning(...)` для нефатальної діагностики та
`.suggest(message, span, replacement)` для машинно-застосовних дій із кодом.

## Практичний приклад — видобування й валідація літерала з потоку токенів {#worked-example-extracting-and-validating-a-token-stream-literal}

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}

type ParsedSql is { canonical: Text, bind_params: List<BindParam> };

implement ParsedSql {
    fn to_canonical_sql(&self) -> Text { self.canonical.clone() }
}

public meta fn check_sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "expected a single string literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };

    let parsed = match SqlParser.parse(&text) {
        Result.Ok(ast) => ast,
        Result.Err(err) => {
            CompileDiag.diagnostic()
                .error(err.message.clone())
                .primary_span(err.span, err.hint.clone())
                .help("check the query against the configured SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // Перевірити синтаксис параметрів прив'язки (усі помилки збираються за один прохід).
    // Розв'язання областей видимості відбувається пізніше на етапі перевірки типів (Pass 3).
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                f"SQL bind parameter :{param.name} is not a valid Verum identifier",
                param.span,
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())})
    }
}
```

## Див. також {#see-also}

- **[Модель компіляції](./compilation-model)** — коли виконуються метафункції.
- **[Види макросів](./macro-kinds)** — чотири форми макросів.
- **[Цитування та гігієна](./quote-and-hygiene)** — `quote { ... }` та
  `QuoteBuilder`.
- **[`stdlib → meta`](/uk/docs/stdlib/meta)** — повний довідник API для всіх
  чотирнадцяти метаконтекстів.
- **[Діагностика](./error-codes)** — коди метапомилок і рекомендації лінтера.