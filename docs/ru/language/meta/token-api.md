---
sidebar_position: 6
title: "API потока токенов"
description: "Типы `TokenStream`, `Token`, `Literal` и `Span`, с которыми работают тела макросов, а также какие части этой страницы ещё не реализованы."
locale: "ru"
canonicalId: "language/meta/token-api"
canonicalSha256: "e15ba694f39a9fd6"
slug: "/ru/docs/language/meta/token-api"
---

# API потока токенов {#the-token-stream-api}

`quote { ... }` — подходящий инструмент для **построения** кода. Когда
макросу нужно **инспектировать** переданный ему код или сформировать вывод
в программной форме, которую `quote` не может выразить напрямую, он
обращается к API потока токенов.

На этой странице задокументированы типы и операции, с которыми сталкивается
каждая нетривиальная метафункция.

:::caution{title="Половина этой страницы — проект дизайна, а не реализованный API"}
Доступные объявления находятся в `core/meta/token.vr`, если не указано иное: `TokenStream`,
`TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`,
`Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError`; `Span` и
`MetaSpan` (`span.vr`); `QuoteBuilder`, `GroupBuilder`, `QuotePart`
(`quote.vr`); `TypeKind`, `FieldInfo`, `VariantInfo`, `GenericParam`,
`ProtocolInfo`, `FunctionInfo` (`reflection.vr`).

ЧЕГО НЕТ: `Ident`, `Punct`, `Group`, `HygieneMark`, `Quotable`,
`Param`, а также всех типов `*Ast` — `FnAst`, `TypeAst`, `ImplAst`,
`ExprAst`, `StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`,
`AttributeAst`, `BlockAst`.

`TypeInfo`, `AstAccess`, `CompileDiag` и `Hygiene` объявлены как
контексты в `core/meta/contexts.vr`. Поиск, ограниченный объявлениями `type`,
их не включает.

```bash
# проверка состава объявлений с учётом всех ключевых слов, которые может использовать объявление
grep -rnE '^ *(public |pub )?(type|context|protocol) +(Ident|Punct|Group|HygieneMark|Hygiene|AstAccess|[A-Za-z]+Ast|TypeInfo|CompileDiag|Quotable|Param)\b' core/meta/ --include='*.vr'
# TypeInfo, AstAccess, CompileDiag и Hygiene — остальное не выводит ничего
```

Этот шаблон записан в одну длинную строку намеренно. Перенос с помощью
обратного слэша ВНУТРИ одинарных кавычек вставляет буквальный перевод строки
в альтернативу и незаметно отключает следующую за ним ветвь — проверено:
сломанная форма не находит `AstAccess`, тогда как все остальные имена по-прежнему
совпадают, поэтому результат остаётся равен 0 и выглядит как корректное измерение.

Область поиска ограничена `core/meta/` намеренно. Два из этих имён ДЕЙСТВИТЕЛЬНО
встречаются в других местах библиотеки и означают совершенно другое: в
`core/database/sqlite/native/l5_sql/lexer.vr` есть `Punct` для пунктуации SQL,
в `core/math/algebra.vr` — протокол `Group` для алгебры. Ни одно из них не
является типом метапрограммирования, и поиск по всему дереву находит их и вводит
в заблуждение. Разделы, опирающиеся на отсутствующие имена, помечены ниже
собственными предупреждениями.

Реализованная половина уточнена по исходному коду: дерево токенов имеет
варианты `| Leaf(Token) | Grouped(TokenGroup)`, а не четыре варианта;
тип группы — `TokenGroup`, а не `Group`; а варианты `Delimiter` —
`Parenthesis` / `Brace` / `Bracket` / `Invisible`, а не `Paren` /
… / `None` (`core/meta/token.vr:409`).
:::

## Модель данных {#the-data-model}

Метапрограммирование работает на двух уровнях детализации:

1. **Деревья токенов** — досемантическое представление исходного кода от
   парсера. Ближе всего к сырому синтаксису. Порождается `quote { ... }`,
   принимается функциональными макросами, возвращается обратно в конвейер
   компиляции.

2. **Узлы AST** — семантически структурированные типы (`FnAst`, `TypeAst`,
   `ExprAst`, …) с именованными полями. Порождаются разбором или рефлексией,
   принимаются атрибутивными и derive-макросами, которые хотят работать со
   входом как с «функцией» или «типом», а не как с набором токенов.

Оба представления задуманы для сосуществования с преобразованием в обе
стороны. РЕАЛИЗОВАНО ТОЛЬКО ПЕРВОЕ: деревья токенов реальны, а слой
`*Ast` — нет, поэтому сейчас ко второму уровню обращаются через
`FunctionInfo`, `FieldInfo` и родственные им типы из `core/meta/reflection.vr`,
а не через разобранный `FnAst`. В предупреждении выше перечислено то, что
существует; в разделах ниже это оговорено там, где имеет значение.

## `TokenStream` {#tokenstream}

Основной тип. `TokenStream` представляет собой упорядоченную последовательность
значений `TokenTree`.

```verum
// core/meta/token.vr:436 — два варианта, не четыре. Одиночный токен
// сам хранит свой вид; отдельный тип нужен только для последовательности в разделителях.
type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

type TokenStream is {
    tokens: List<TokenTree>,
};
```

### Основные операции {#core-operations}

| Метод                                  | Возвращает          | Назначение                                      |
|----------------------------------------|---------------------|-------------------------------------------------|
| `TokenStream.empty()` | `TokenStream` | пустой поток |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | один лист или одно дерево |
| `TokenStream.from_trees(trees)` | `TokenStream` | принимает владение упорядоченным списком деревьев |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | потребляет поток и возвращает объединённые деревья |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | заимствует дерево верхнего уровня из потока |
| `stream.trees()` | `&List<TokenTree>` | заимствует все деревья верхнего уровня в порядке исходного кода |
| `stream.into_trees()` | `List<TokenTree>` | потребляет поток и возвращает его деревья верхнего уровня в порядке исходного кода |
| `stream.clone()` | `TokenStream` | копирует поток и его вложенные группы вместе со спанами |
| `stream.to_trees()` | `List<TokenTree>` | копирует каждую группу, разделитель, лист и спан |
| `stream.flatten()` | `List<Token>` | копирует листья в порядке исходного кода, спускаясь внутрь групп |
| `stream.split_at(index)` | `(TokenStream, TokenStream)` | перемещает упорядоченные части по границе от нуля до `stream.len()` |
| `stream.map(f)` / `.filter(predicate)` / `.filter_map(f)` | `TokenStream` | преобразует деревья верхнего уровня в порядке исходного кода с помощью синхронного обратного вызова |

### Сокращённая конкатенация {#concatenation-shorthand}

`TokenStream` реализует `Quotable`, поэтому один поток можно подставить в
другой блок `quote` через `${ts}`:

```verum
let preamble = quote { let _start = Clock.now(); };
let body = quote { compute(x) };
let full = quote { ${preamble} ${body} };
```

### Разбор текстового литерала в токены {#parsing-a-text-literal-into-tokens}

Иногда макрос получает строку (из ресурса сборки, файла конфигурации или
тегированного литерала) и должен разобрать её как токены Verum:

```verum
let raw: Text = BuildAssets.load_text("codegen/fragment.vr")?;
let ts: TokenStream = TokenStream.from_str(raw)?;
```

`from_str` — это только лексерный фронтенд: `TokenStream.from_str(source: Text)
-> Result<TokenStream, LexError>`. Он останавливается на первом символе, который
не удаётся лексировать; синтаксический разбор он не выполняет, поэтому поток,
вернувшийся без ошибки, всё равно может не пройти `AstAccess.parse_item`.

## `Ident` {#ident}

:::caution{title="Тип `Ident` ещё не реализован"}
В `core/` нет типа `Ident`, а также нет `Hygiene` или `HygieneMark`.
Одиночный токен имеет вид `Token { kind: TokenKind, … }`
(`core/meta/token.vr:505`), и идентификатор является вариантом `TokenKind`,
а не отдельным типом. Всё в этом разделе — фабрики, вспомогательные
методы переименования, `Hygiene.gensym` — описывает API, к которому
стремится этот дизайн, а не то, что программа на `.vr` может вызвать сейчас.
:::

Идентификатор хранит имя, спан и контекст гигиены.

```verum
type Ident is {
    name: Text,
    span: Span,
    hygiene_mark: HygieneMark,
};
```

### Конструирование идентификаторов {#constructing-identifiers}

| Фабрика                              | Семантика                                           |
|--------------------------------------|-----------------------------------------------------|
| `Ident.from(text)`                   | разбор как идентификатора; гигиена места вызова по умолчанию |
| `Ident.with_span(text, span)`        | то же, но с явным спаном                            |
| `Hygiene.gensym(prefix)`             | свежий идентификатор, свежая метка                  |
| `Hygiene.from_caller(name)`          | переиспользование контекста гигиены вызывающего кода |

### Общие операции {#common-operations}

| Метод                            | Возвращает    | Назначение                         |
|----------------------------------|---------------|------------------------------------|
| `id.name()`                      | `&Text`       | исходная форма                     |
| `id.span()`                      | `Span`        | позиция в исходном коде            |
| `id.is_keyword()`                | `Bool`        | true для `let`, `fn`, `is`         |
| `id.to_pascal_case()`            | `Ident`       | соглашение о переименовании        |
| `id.to_snake_case()`             | `Ident`       | соглашение о переименовании        |
| `id.prefix_with(&Text)`          | `Ident`       | получение нового идентификатора    |
| `id.suffix_with(&Text)`          | `Ident`       | получение нового идентификатора    |

Создание сеттера из идентификатора поля:

```verum
let setter = Ident.from(&f"set_{field.name}");
```

## `Literal` {#literal}

Токен-литерал содержит `Literal`. Заимствовать его можно через `token.as_literal()`.
Конструкторы `Literal.int`, `Literal.float`, `Literal.string`,
`Literal.char` и `Literal.bool` создают обычные значения литералов.
`Literal.raw_string` и `Literal.format_string` сохраняют соответствующий
вид строки.

| Аксессор | Результат при успехе |
|---|---|
| `literal.as_int()` | Целое число как `Maybe<Int>` |
| `literal.as_float()` | Число с плавающей точкой как `Maybe<Float64>` |
| `literal.as_string()` | Содержимое строки как `Maybe<&Text>`, заимствованное из литерала |

Каждый аксессор возвращает `Maybe.None` для другого вида литерала. Чтобы
прочитать соответствующие значения, сопоставляйте `Literal.Char(character)` и
`Literal.Bool(value)`. Окружающий токен хранит спан исходного кода.

## `Punct` {#punct}

:::caution{title="Тип `Punct` ещё не реализован"}
`Spacing` реален (`core/meta/token.vr:700`, варианты `Joint` и
`Alone`), и различие, которое проводит этот раздел, верно. А вот тип
`Punct`, который его переносит, отсутствует: знаки пунктуации попадают в
тело макроса как `Token`, на что указывает его `kind`.
:::

Токен пунктуации — `+`, `->`, `::`, `{` и т. д. Редко конструируется вручную;
обычно возникает из `quote { ... }` или `tokenize(...)` и обрабатывается
через сопоставление с образцом.

```verum
type Punct is { char: Char, spacing: Spacing, span: Span };
type Spacing is | Joint | Alone;
```

`Spacing` сообщает парсеру, сливается ли этот знак пунктуации со следующим
(как `-` и последующий `>`, образующие `->`). Пунктуация, создаваемая вручную,
обычно использует `Spacing.Alone`; многосимвольные операторы используют `Joint`.

## `TokenGroup` {#tokengroup}

`TokenGroup` — это подпоток в ограничителях:

```verum
// core/meta/token.vr:409 и :420
type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // без разделителя

type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: Span,
};
```

Вариант `Delimiter.Invisible` стоит знать отдельно: он предназначен для
группировки, которая нужна расширителю макросов и не должна быть видна читателю —
чтобы сохранять приоритет операций без добавления видимых круглых скобок. Именно
этот вариант раньше на этой странице назывался `None`, что совпадает с именем
варианта `Maybe`, поэтому переименование важно не только ради орфографии.

## Типы узлов AST {#ast-node-types}

:::caution{title="Типы `*Ast` ниже не существуют; контексты, через которые они используются, существуют"}
Ни один из типов `*Ast` ниже — `FnAst`, `TypeAst`, `ImplAst`, `ExprAst`,
`StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`, `AttributeAst`,
`BlockAst` — не встречается в `core/`, как и `Quotable` или
`Param`. Воспринимайте эти разделы как описание формы, к которой движется
разработка слоя макросов.

**Контексты, через которые они используются, существуют.** В `core/meta/contexts.vr`
объявлено четырнадцать контекстов, среди них `TypeInfo` с 37 методами, `AstAccess`
с 30, `StageInfo` с 24, `CompileDiag` с 10 и `Hygiene` с 6. Не хватает самого
словаря AST-типов, которые они должны возвращать, а не самих контекстов.

ЧТО ДЕЙСТВИТЕЛЬНО СУЩЕСТВУЕТ для двух задач, описанных в этих разделах. Для
рефлексии: `core/meta/reflection.vr` объявляет `TypeKind`,
`FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`,
`ProtocolInfo`, `AssociatedTypeInfo` и `FunctionInfo` — структурированные и
доступные — так что на вопрос «какие поля есть у этого типа» ответ уже есть;
он просто записывается не как `TypeInfo.of<T>()`. Для построения вывода:
в `core/meta/quote.vr` есть `QuoteBuilder`, `GroupBuilder` и форма `quote { … }`,
с которых начинается страница «Построение кода».
:::

Функции `AstAccess.parse_*` преобразуют `TokenStream` в типизированный узел AST.
Структурированные типы:

| Тип              | Что представляет                               |
|------------------|------------------------------------------------|
| `FnAst`          | Объявление функции                             |
| `TypeAst`        | Объявление `type ... is ...`                   |
| `ImplAst`        | Блок `implement ... for ...`                   |
| `ProtocolAst`    | Объявление `type ... is protocol { ... }`      |
| `ContextAst`     | Объявление `context ... { ... }`               |
| `ExprAst`        | Любое выражение                                |
| `StmtAst`        | Любая инструкция                               |
| `BlockAst`       | Блок `{ ... }`                                 |
| `PatternAst`     | Образец для `match` или деструктуризации       |
| `AttributeAst`   | Одиночный атрибут `@...(...)`                  |


### `FnAst` — самый частый {#fnast-the-most-common}

```verum
type FnAst is {
    name: Ident,
    generics: List<GenericParam>,
    params: List<Param>,
    return_type: Maybe<TypeAst>,
    contexts: Maybe<List<ContextRef>>,
    throws: Maybe<TypeAst>,
    where_clauses: List<WhereClause>,
    attributes: List<AttributeAst>,
    body: BlockAst,
    span: Span,
};
```

Каждое поле поддерживает подстановку через `quote`, поэтому вы можете
построить новый `FnAst`, взяв за основу существующий и заменив одно поле:

```verum
@proc_macro_attribute(memoize)
pub meta fn memoize(f: FnAst) -> TokenStream using [AstAccess, Hygiene] {
    let cache = Hygiene.gensym(&f"_{f.name}_cache");
    let new_body = quote {
        let cache_key = ${f.params.to_cache_key()};
        if let Maybe.Some(hit) = $cache.get(&cache_key) {
            return hit.clone();
        }
        let result = ${f.body};
        $cache.insert(cache_key, result.clone());
        result
    };
    quote {
        static $cache: Map<Text, ${f.return_type}> = Map.new();
        fn ${f.name}(${f.params}) -> ${f.return_type}
            using ${f.contexts} where throws(${f.throws})
        {
            ${new_body}
        }
    }
}
```

### `TypeAst`, `ImplAst`, … {#typeast-implast}

Каждый тип узла AST имеет семейство конструкторов (`FnAst.builder()`,
`TypeAst.builder()`, …), образец для деконструкции и метод `to_tokens()` для
обратной сериализации. См. [`stdlib → meta`](/ru/docs/stdlib/meta), чтобы
изучить набор методов для каждого типа.

## Рефлексия — `TypeInfo` {#reflection-typeinfo}

Контекст `TypeInfo` выполняет рефлексию над типами без обращения к AST.
Используйте `AstAccess`, когда у вас есть токены исходного кода; используйте
`TypeInfo`, когда у вас есть параметр типа.

| Метод                                   | Возвращает               |
|-----------------------------------------|--------------------------|
| `TypeInfo.name_of<T>()`                 | канонический путь через точку |
| `TypeInfo.simple_name_of<T>()`          | последний компонент      |
| `TypeInfo.fields_of<T>()`               | `List<FieldInfo>` (записи) |
| `TypeInfo.variants_of<T>()`             | `List<VariantInfo>` (суммы типов) |
| `TypeInfo.kind_of<T>()`                 | перечисление `TypeKind`  |
| `T.size`                                | байты                    |
| `T.alignment`                           | байты                    |
| `TypeInfo.implements<T, P>()`           | `Bool` — на этапе компиляции |
| `TypeInfo.impls_of<T>()`                | `List<ProtocolRef>`      |
| `TypeInfo.attributes_of<T>()`           | `List<AttributeAst>`     |
| `TypeInfo.generic_params_of<T>()`       | `List<GenericParam>`     |

`FieldInfo` и `VariantInfo` — это записи, предоставляемые контекстом рефлексии.
Оба типа поддерживают `has_attribute(name)` и `get_attribute(name)`. Последний
возвращает `Maybe<&Attribute>` и выбирает первый подходящий атрибут в порядке
исходного кода. Возвращаемая ссылка заимствует запись метаданных. Пустое имя
поля или имя из десятичных цифр ASCII обозначает поле кортежа.

`ProtocolInfo.all_methods()` заимствует требуемые методы, за которыми следуют
предоставляемые по умолчанию методы, с сохранением порядка в каждом списке.
`FunctionInfo.self_param()` заимствует ведущий параметр-получатель, если он
присутствует, а `non_self_params()` заимствует остальные параметры.
`VariantInfo.pattern()`, `FunctionInfo.signature()` и `LifetimeParam.declaration()`
возвращают текст во владении.

### Проверка перед генерацией кода {#checking-before-emitting}

Канонический паттерн внутри derive-макроса:

```verum
if !TypeInfo.implements<T, Copy>() {
    CompileDiag.emit_error(
        &f"cannot derive TriviallyCopyable for {TypeInfo.name_of<T>()} — \
           one or more fields are not Copy",
        Span.call_site()
    );
    return TokenStream.empty();
}
```

## `Span` {#span}

Токены и узлы AST макросов содержат `MetaSpan` из `core.meta.span`.
Этот дескриптор хранит сведения об исходной позиции и гигиене. Вызовите
`location()`, чтобы разрешить его в файл, строку и столбец, когда информация об
исходном коде доступна.

| Метод                           | Возвращает              | Назначение                                     |
|---------------------------------|-------------------------|------------------------------------------------|
| `MetaSpan.call_site()`          | `MetaSpan`              | спан места вызова — обычный выбор              |
| `MetaSpan.def_site()`           | `MetaSpan`              | собственный спан определения макроса           |
| `MetaSpan.mixed_site()`         | `MetaSpan`              | гигиена места вызова, разрешение по месту определения |
| `MetaSpan.synthetic()`          | `MetaSpan`              | вообще без позиции в исходном коде             |
| `span.location()`               | `Maybe<SourceLocation>` | файл, строка и столбец — `Maybe`, см. ниже     |
| `span.start()` / `span.end()`   | `Int`                   | байтовые смещения                              |
| `span.len()` / `span.is_empty()`| `Int` / `Bool`          | ширина                                         |
| `span.join(other)`              | `MetaSpan`              | наименьший охватывающий диапазон               |
| `span.subspan(start, end)`      | `Maybe<MetaSpan>`       | более узкий спан внутри текущего               |
| `span.source_text()`            | `Maybe<Text>`           | байты исходного текста, если они есть          |
| `span.overlaps` / `.contains`   | `Bool`                  | отношения диапазонов                           |
| `span.is_expansion()` / `.is_synthetic()` | `Bool`        | происхождение этого спана                      |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | переназначение гигиены существующего спана |

При вызове из обычной программы четыре конструктора места возвращают
синтетические спаны. `call_site()`, `def_site()` и `mixed_site()` сохраняют
различные идентификаторы гигиены. `synthetic()` разделяет идентификатор гигиены
места вызова. Эти идентификаторы сохраняются при сохранении и загрузке
программы в формате VBC.

Для таких спанов без привязки к позиции `a.join(b)` возвращает спан во владении
с гигиеной `a`. Допустимый пустой диапазон `a.subspan(0, 0)` даёт `Maybe.Some`
с тем же идентификатором. Любые другие смещения возвращают `Maybe.None`.

НАЛИЧИЕ ДВУХ `Maybe` ПРИНЦИПИАЛЬНО. `location()` и `source_text()` оба
возвращают `Maybe`, потому что синтетический спан — созданный самим макросом —
не имеет ни файла, ни байтов исходного кода, и макрос, предполагающий обратное,
падает на собственном результате. `SourceLocation` (`span.vr:295`) — это именно
та структура, где живут `file`, `line` и `column`:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None      => print("<synthetic>"),
}
```

Спанами в основном управляет сам компилятор: любой полученный вами идентификатор,
литерал или узел AST уже имеет спан, а `to_tokens()` их сохраняет.

### Итерация по спанам диагностики {#iterating-diagnostic-spans}

`MultiSpan.iter()` возвращает снимок во владении. Основной спан, если он
присутствует, идёт первым с меткой `Maybe.None`. Дополнительные спаны следуют
в порядке добавления вместе со своими метками. Изменение исходного `MultiSpan`
или возвращённой метки оставляет остальные значения независимыми. Используйте
`into_iter()`, когда передаёте владение коллекцией итератору.

## Диагностика — `CompileDiag` {#diagnostics-compilediag}

Контекст `CompileDiag` служит для выдачи диагностических сообщений из макросов:

```verum
CompileDiag.emit_error(message: Text, span: Span);
CompileDiag.emit_warning(message: Text, span: Span);
CompileDiag.emit_note(message: Text, span: Span);
CompileDiag.emit_help(message: Text, span: Span);
CompileDiag.emit_error_with_code(code: Text, message: Text, span: Span);
CompileDiag.emit_warning_with_code(code: Text, message: Text, span: Span);
CompileDiag.has_errors() -> Bool;
CompileDiag.error_count() -> Int;
CompileDiag.warning_count() -> Int;
```

Выданные диагностики участвуют в стандартном конвейере обработки ошибок.
Они отображаются в `verum build`, LSP и тестовых раннерах CI.

Функции `abort` нет. Макрос, который не может продолжить работу, выдаёт
диагностику и возвращает `TokenStream.empty()`; компиляция завершается с ошибкой
из-за того, что была выдана ошибка, а не из-за аварийного прерывания
раскрытия. Это сделано намеренно: макрос, прерывающийся на первой проблеме,
сообщает только об одной ошибке за сборку, тогда как разбор примера ниже
завершает проверку каждого параметра привязки перед тем, как остановиться.

### Структурированная диагностика {#structured-diagnostics}

Для чего-то более богатого, чем сообщение и спан, `CompileDiag` выдаёт
строитель (builder). Каждый метод возвращает строитель, а `emit` потребляет его:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record")
    .emit();
```

`suggest(message, span, replacement)` добавляет машиноприменимое исправление,
которое LSP предлагает как действие кода (code action); `warning` заменяет
`error` для нефатальной диагностики.

## Практический пример — SQL DSL с корректным путём обработки ошибок {#worked-example-an-sql-dsl-with-a-proper-error-path}

```verum
@proc_macro(sql)
pub meta fn sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Метода `TokenStream.as_text_literal()` нет. Элементы потока —
    // это `TokenTree`; одиночный строковый литерал извлекается обходом
    // одного дерева — `first()` -> `as_token()` -> вариант `Literal.String`.
    let text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql expects a string literal argument",
                Span.current()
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
                .help("check the syntax against the project's SQL dialect")
                .emit();
            return TokenStream.empty();
        }
    };

    // Проверить каждый параметр привязки и сообщить обо ВСЕХ некорректных —
    // макрос, завершающийся на первой ошибке, стоит вызывающему коду
    // отдельной сборки на каждую опечатку.
    //
    // ОБРАТИТЕ ВНИМАНИЕ на ограничение: в meta API нет запроса области видимости.
    // Ничто в `AstAccess` или `Hygiene` не может ответить на вопрос «связано ли это
    // имя в месте вызова», поэтому макрос не может проверить, соответствует ли `:user_id`
    // привязке Verum — эта ошибка проявится позже, при проверке типов раскрытия.
    // Что макрос МОЖЕТ проверить — это форму переданных ему данных.
    for param in parsed.bind_params.iter() {
        if TokenStream.from_str(param.name.clone()) is Result.Err(_) {
            CompileDiag.emit_error(
                &f"sql bind parameter :{param.name} does not lex as Verum",
                param.span
            );
        }
    }

    quote {
        Database.execute(${lift(parsed.to_canonical_sql())},
                         ${lift_params(parsed.bind_params)})
    }
}
```

Вспомогательная функция проходит по публичным представлениям от первого дерева к
его строковому содержимому и возвращает копию этого текста во владении.

```verum
fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}
```

Макрос (1) проверяет, что на вход передан строковый литерал, (2) разбирает
SQL и выдаёт подробную диагностику при ошибке разбора, (3) перекрёстно
проверяет параметры привязки относительно внешней области видимости и (4)
генерирует вызов `Database.execute` с корректно маршалированными параметрами.
Путь обработки ошибок так же важен, как и путь успеха; промышленные макросы
редко содержат меньше строк диагностики, чем строк внутри `quote`.

## См. также {#see-also}

- **[Модель компиляции](./compilation-model)** — когда выполняются тела
  макросов.
- **[Виды макросов](./macro-kinds)** — какие входные данные получает каждая
  форма макроса.
- **[Quote и гигиена](./quote-and-hygiene)** — декларативная сторона
  построения кода.
- **[`stdlib → meta`](/ru/docs/stdlib/meta)** — полный программный интерфейс
  каждого метода метаконтекстов.
- **[Диагностика](./error-codes)** — категории диагностических сообщений и
  структура каждого сообщения.
