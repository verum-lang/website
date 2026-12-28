---
sidebar_position: 6
title: "API потока токенов"
description: "Типы TokenStream, Token, Literal, TokenGroup, MetaSpan, CompileDiag и core.meta.reflection в стандартной библиотеке Verum."
locale: "ru"
canonicalId: "language/meta/token-api"
canonicalSha256: "f5336af23ef842ee"
slug: "/ru/docs/language/meta/token-api"
---

# API потока токенов {#the-token-stream-api}

`quote { ... }` — декларативный способ конструирования синтаксиса. Когда метафункции
необходимо инспектировать входящие токены, манипулировать диапазонами (span), запрашивать
метаданные типов или порождать структурированную диагностику, она использует модули
стандартной библиотеки в пространстве `core.meta`:

| Модуль | Ключевые объявления |
|--------|---------------------|
| `core.meta.token` | `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.span` | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.reflection` | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `FieldOffset` |
| `core.meta.attribute` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.contexts` | Четырнадцать метаконтекстов (`TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `BuildAssets`, `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`), непрозрачные дескрипторы AST (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) и `ToTokens` |

## Быстрый старт {#quick-start}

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

## Модель данных {#the-data-model}

Метапрограммирование инспектирует синтаксис на двух уровнях:

1. **Деревья токенов (`core.meta.token`)** — сбалансированные последовательности элементов
   `TokenTree` (`Leaf(Token)` или `Grouped(TokenGroup)`). Порождаются конструкциями
   `quote { ... }`, `QuoteBuilder` и `TokenStream.from_str(...)`.
2. **Рефлексия и непрозрачные дескрипторы AST (`core.meta.reflection` и `AstAccess`)** —
   структурированные записи рефлексии (`FieldInfo`, `VariantInfo`, `FunctionInfo`,
   `ProtocolInfo`, `TypeKind`), возвращаемые контекстом `TypeInfo`, а также непрозрачные
   дескрипторы AST компилятора (`MetaExpr`, `core.meta.contexts.Type`, `Item`,
   `Pattern`, `Statement`, `MetaBlock`), разбираемые и обходимые через `AstAccess`.

:::info{title="Без отдельного семейства структур Ident, Punct или *Ast"}

Идентификаторы и знаки пунктуации являются вариантами `TokenKind` на типе `Token`
(`TokenKind.Ident(Text)` и `TokenKind.Punct(Char, Spacing)`), а не самостоятельными
типами-записями. Аналогично, в `core.meta` нет публичных структур `FnAst`, `TypeAst`,
`BlockAst` или `Quotable`: используйте `Token` / `TokenStream` для токенов,
`ToTokens` для преобразования в токены, дескрипторы `AstAccess` (`MetaExpr`, `Item`,
`MetaBlock`, …) для разобранных узлов AST и `core.meta.reflection` (`FunctionInfo`,
`FieldInfo`, `VariantInfo`) для структурированных метаданных.

:::

## `TokenStream` {#tokenstream}

`TokenStream` — это упорядоченная последовательность значений `TokenTree`, несущая
охватывающий диапазон `MetaSpan` (`core.meta.token`):

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type TokenStream is {
    tokens: List<TokenTree>,
    span: MetaSpan,
};
```

### Основные операции {#core-operations}

| Метод | Возвращает | Назначение |
|-------|------------|------------|
| `TokenStream.empty()` | `TokenStream` | Создать пустой поток |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | Одиночный лист или дерево токенов |
| `TokenStream.from_trees(trees)` | `TokenStream` | Принять во владение упорядоченный `List<TokenTree>` |
| `TokenStream.ident(name)` / `.literal(lit)` / `.punct(ch, sp)` | `TokenStream` | Удобные конструкторы потока из одного токена |
| `TokenStream.from_str(source)` | `Result<TokenStream, LexError>` | Выполнить лексический разбор строки `Text` в токены |
| `stream.is_empty()` / `.len()` / `.span()` | `Bool` / `Int` / `MetaSpan` | Размер потока и охватывающий диапазон |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | Поглотить и объединить потоки (также поддерживает `+` через `Add`) |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | Заимствовать первое или последнее дерево верхнего уровня |
| `stream.trees()` / `.trees_mut()` | `&List<TokenTree>` / `&mut List<TokenTree>` | Заимствовать деревья верхнего уровня в порядке следования в исходном коде |
| `stream.into_trees()` | `List<TokenTree>` | Поглотить поток и получить деревья верхнего уровня |
| `stream.clone()` | `TokenStream` | Глубоко скопировать поток и вложенные группы вместе с диапазонами |
| `stream.to_trees()` | `List<TokenTree>` | Скопировать каждое дерево, разделитель, лист и диапазон |
| `stream.flatten()` | `List<Token>` | Скопировать все листовые токены в исходном порядке через все вложенные группы |
| `stream.take(n)` / `.skip(n)` / `.split_at(index)` | `TokenStream` / `(TokenStream, TokenStream)` | Взять срез или разделить на границах деревьев верхнего уровня |
| `stream.wrap(delimiter)` | `TokenStream` | Обернуть поток в `TokenGroup` |
| `stream.map(f)` / `.filter(p)` / `.filter_map(f)` | `TokenStream` | Преобразовать деревья верхнего уровня в исходном порядке |
| `stream.with_span(span)` | `TokenStream` | Применить `span` к потоку и его деревьям |

### Объединение потоков токенов {#combining-token-streams}

`TokenStream` реализует `Add` (`a + b`) и может подставляться непосредственно внутрь
`quote { ... }`:

```verum
let preamble = quote { let step = 1; };
let body = quote { compute(x + step) };
let full = quote { $preamble $body };
```

### Лексический разбор текста в токены {#lexing-text-into-tokens}

`TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>` запускает только
лексер. Он останавливается на первой недопустимой лексической последовательности без
проверки грамматики более высокого уровня; передайте полученный поток в
`AstAccess.parse_expr` или `AstAccess.parse_item` для валидации грамматики:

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

## `Token`, `TokenKind` и `Spacing` {#token-tokenkind-and-spacing}

Лист в `TokenTree` представляет собой `Token { kind: TokenKind, span: MetaSpan }`:

```verum
public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint   // сразу за ним следует другой знак пунктуации (например, `-` в `->`)
    | Alone;  // отделён от последующих токенов
```

### Конструкторы и методы доступа `Token` {#constructors-and-accessors-on-token}

| Метод | Возвращает | Назначение |
|-------|------------|------------|
| `Token.ident(name)` / `Token.ident_spanned(name, span)` | `Token` | Создать токен идентификатора |
| `Token.keyword(kw)` | `Token` | Создать токен ключевого слова |
| `Token.literal(lit)` | `Token` | Создать токен литерала |
| `Token.punct(ch, spacing)` | `Token` | Создать токен пунктуации |
| `token.is_ident()` / `token.as_ident()` | `Bool` / `Maybe<Text>` | Проверить и извлечь имя идентификатора |
| `token.is_keyword()` / `token.as_keyword()` | `Bool` / `Maybe<Keyword>` | Проверить и извлечь ключевое слово |
| `token.is_literal()` / `token.as_literal()` | `Bool` / `Maybe<&Literal>` | Проверить и заимствовать полезную нагрузку литерала |
| `token.is_punct()` / `token.as_punct()` | `Bool` / `Maybe<(Char, Spacing)>` | Проверить и извлечь пунктуацию |
| `token.with_span(span)` | `Token` | Заменить `MetaSpan` токена |

Для создания свежих гигиеничных имён идентификаторов вызовите `Hygiene.gensym("prefix")`
или `Hygiene.stage_unique_ident("prefix")` (обе функции возвращают `Text`), а затем
оберните результат с помощью `Token.ident(...)` или `TokenStream.ident(...)`.

## `Literal` {#literal}

Заимствовать полезную нагрузку литерала из токена можно с помощью `token.as_literal()`.
Конструкторы `Literal.int`, `Literal.float`, `Literal.string`, `Literal.char` и
`Literal.bool` создают стандартные литералы; `Literal.raw_string` и
`Literal.format_string` сохраняют метаданные вида строки.

| Метод доступа | Результат |
|---------------|-----------|
| `literal.as_int()` | `Maybe<Int>` |
| `literal.as_float()` | `Maybe<Float64>` |
| `literal.as_string()` | `Maybe<&Text>` (заимствовано из литерала) |

Каждый метод доступа возвращает `Maybe.None` для других видов литералов. Для символьных
и логических литералов используйте сопоставление с образцом напрямую по `Literal.Char(c)`
и `Literal.Bool(b)`. Окружающий `Token` хранит исходный `MetaSpan`.

## `TokenGroup` и `Delimiter` {#tokengroup-and-delimiter}

`TokenGroup` представляет сбалансированный подпоток в скобках-разделителях:

```verum
public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // группировка без видимых разделителей

public type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: MetaSpan,
};
```

`Delimiter.Invisible` сохраняет приоритет операторов при раскрытии, не добавляя
видимых круглых скобок в диагностику или отформатированный вывод. Используйте
`group.delimiter()`, `group.tokens()`, `group.tokens_mut()` и
`group.into_tokens()` для инспекции или распаковки групп.

## `AstAccess` и непрозрачные дескрипторы AST {#astaccess-and-opaque-ast-handles}

`core.meta.contexts.AstAccess` разбирает значения `TokenStream` в непрозрачные
дескрипторы компилятора (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`,
`Statement`, `MetaBlock`), поддерживает синтаксический разбор с восстановлением после
ошибок (`parse_*_recovery`), обход AST (`visit_expr`, `visit_type`, `visit_item`,
`visit_all_exprs`) и структурную печать (`pretty_print`, `pretty_print_expr`,
`pretty_print_type`).

Четыре из этих типов дескрипторов (`MetaExpr`, `core.meta.contexts.Type`, `Item`
и `Pattern`, наряду с `TokenStream`) реализуют `ToTokens`
(`meta fn to_tokens(&self) -> TokenStream using AstAccess`), сохраняя исходный порядок
токенов и их диапазоны (`Statement` и `MetaBlock` не реализуют `ToTokens`).

## Рефлексия — `TypeInfo` и `core.meta.reflection` {#reflection-typeinfo-and-core-meta-reflection}

Используйте `TypeInfo` при инспектировании обобщённого параметра типа `T` на этапе
компиляции:

| Метод | Возвращает |
|-------|------------|
| `TypeInfo.name_of<T>()` | Каноническое имя типа через точку (`Text`) |
| `TypeInfo.simple_name_of<T>()` | Неквалифицированное имя типа (`Text`) |
| `TypeInfo.module_of<T>()` | Путь к определяющему модулю (`Text`) |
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
| `T.size` / `T.alignment` / `T.stride` | `Int` (свойства типа) |

`FieldInfo` и `VariantInfo` содержат `name`, `index`, `attributes`, `doc` и
`span`, а также `has_attribute(name)` и `get_attribute(name) -> Maybe<&Attribute>`
(возвращает первый подходящий атрибут в порядке следования в исходном коде). Пустое
имя поля или имя в виде десятичных ASCII-цифр обозначает поле кортежа.

`ProtocolInfo.all_methods()` заимствует обязательные методы, за которыми в том же
порядке следуют методы с реализацией по умолчанию. `FunctionInfo.self_param()`
заимствует получателя (receiver), если он есть, а `non_self_params()` заимствует
остальные параметры. `VariantInfo.pattern()`, `FunctionInfo.signature()` и
`LifetimeParam.declaration()` возвращают владение `Text`.

### Проверка ограничений перед генерацией {#checking-constraints-before-emitting}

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

Токены, атрибуты и записи рефлексии несут значение `MetaSpan` из `core.meta.span`
(отличное от `core.tracing.data.Span`). Вызовите `location()`, чтобы разрешить
`MetaSpan` в `SourceLocation` (файл, строка, столбец, смещение), когда доступна
информация об исходном коде.

| Метод | Возвращает | Назначение |
|-------|------------|------------|
| `MetaSpan.call_site()` | `MetaSpan` | Место вызова макроса |
| `MetaSpan.def_site()` | `MetaSpan` | Место определения макроса |
| `MetaSpan.mixed_site()` | `MetaSpan` | Позиция места вызова с гигиеной места определения |
| `MetaSpan.synthetic()` | `MetaSpan` | Синтетический диапазон без позиции в исходном коде |
| `span.location()` | `Maybe<SourceLocation>` | Файл, строка, столбец, смещение (если диапазон не синтетический) |
| `span.start()` / `span.end()` | `Int` | Байтовые смещения |
| `span.len()` / `span.is_empty()` | `Int` / `Bool` | Длина в байтах |
| `span.join(other)` | `MetaSpan` | Наименьший охватывающий диапазон |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | Более узкий полуоткрытый поддиапазон |
| `span.source_text()` | `Maybe<Text>` | Исходный текст, охватываемый диапазоном |
| `span.overlaps(other)` / `.contains(other)` | `Bool` | Предикаты диапазонов |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | Флаги происхождения |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | Переметить гигиену диапазона |

При вызове в обычном коде времени выполнения четыре конструктора позиции возвращают
синтетические диапазоны с различными идентификаторами гигиены (`call_site()`,
`def_site()` и `mixed_site()` различны; `synthetic()` разделяет идентификатор
гигиены с местом вызова). Для не привязанных к позиции диапазонов времени выполнения
`a.join(b)` возвращает диапазон с гигиеной `a`, а `a.subspan(0, 0)` возвращает
`Maybe.Some(...)`, тогда как любой другой интервал возвращает `Maybe.None`.

Всегда выполняйте сопоставление с образцом по `location()` и `source_text()`, так как
синтетические диапазоны не содержат ни файла, ни байтов исходного кода:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None => print("<synthetic>"),
}
```

### Итерация по диапазонам диагностики (`MultiSpan`) {#iterating-diagnostic-spans-multispan}

`MultiSpan.iter()` возвращает снимок с владением, выдающий сначала основной диапазон
с меткой `Maybe.None`, а затем — помеченные диапазоны в порядке их добавления.
Изменение исходного `MultiSpan` не влияет на уже созданный итератор; при передаче
владения используйте `into_iter()`.

## Диагностика — `CompileDiag` {#diagnostics-compilediag}

`core.meta.contexts.CompileDiag` — диагностический интерфейс для метафункций:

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

Функции `abort` нет: выдайте ошибку и верните `TokenStream.empty()`, чтобы за один
проход компиляции можно было накопить сразу несколько диагностических сообщений.

### Структурированная диагностика (`DiagnosticBuilder`) {#structured-diagnostics-diagnosticbuilder}

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record")
    .emit();
```

Используйте `.warning(...)` для нефатальной диагностики и
`.suggest(message, span, replacement)` для машинно-применимых подсказок по изменению кода.

## Разбор примера — извлечение и валидация литерала из потока токенов {#worked-example-extracting-and-validating-a-token-stream-literal}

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

    // Проверка синтаксиса параметров привязки (все ошибки собираются за один проход).
    // Разрешение областей видимости выполняется позже, на этапе 3 (проверка типов).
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

## Смотрите также {#see-also}

- **[Модель компиляции](./compilation-model)** — когда выполняются метафункции.
- **[Виды макросов](./macro-kinds)** — четыре формы макросов.
- **[Цитирование и гигиена](./quote-and-hygiene)** — `quote { ... }` и `QuoteBuilder`.
- **[`stdlib → meta`](/ru/docs/stdlib/meta)** — полный справочник API всех четырнадцати
  метаконтекстов.
- **[Диагностика](./error-codes)** — коды ошибок метауровня и рекомендации линтера.
