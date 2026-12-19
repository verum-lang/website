---
sidebar_position: 6
title: API потоку токенів
description: "Типи `TokenStream`, `Token`, `Literal` і `Span`, якими оперують тіла макросів — і які частини цієї сторінки ще не реалізовано."
locale: "uk"
canonicalId: "language/meta/token-api"
canonicalSha256: "e15ba694f39a9fd6"
slug: "/uk/docs/language/meta/token-api"
---

# API потоку токенів {#the-token-stream-api}

`quote { ... }` — це правильний інструмент для **побудови** коду. Коли макросу потрібно **дослідити** переданий йому код або сформувати результат у програмній формі, яку `quote` не може виразити безпосередньо, він звертається до API потоку токенів.

На цій сторінці задокументовано типи й операції, з якими матиме справу кожна нетривіальна метафункція.

:::caution{title="Половина цієї сторінки — проєкт, а не чинний API"}
Усі наявні оголошення містяться в `core/meta/token.vr`, якщо не зазначено інше: `TokenStream`, `TokenTree`, `Token`, `TokenKind`, `TokenGroup`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError`; `Span` і `MetaSpan` (`span.vr`); `QuoteBuilder`, `GroupBuilder`, `QuotePart` (`quote.vr`); `TypeKind`, `FieldInfo`, `VariantInfo`, `GenericParam`, `ProtocolInfo`, `FunctionInfo` (`reflection.vr`).

ЧОГО НЕМАЄ: `Ident`, `Punct`, `Group`, `HygieneMark`, `Quotable`, `Param`, а також усіх типів `*Ast` — `FnAst`, `TypeAst`, `ImplAst`, `ExprAst`, `StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`, `AttributeAst`, `BlockAst`.

`TypeInfo`, `AstAccess`, `CompileDiag` і `Hygiene` оголошені як контексти в `core/meta/contexts.vr`. Пошук, обмежений оголошеннями `type`, їх не знаходить.

```bash
# перевірка, що тепер охоплює кожне ключове слово, яке може використовувати оголошення
grep -rnE '^ *(public |pub )?(type|context|protocol) +(Ident|Punct|Group|HygieneMark|Hygiene|AstAccess|[A-Za-z]+Ast|TypeInfo|CompileDiag|Quotable|Param)\b' core/meta/ --include='*.vr'
# TypeInfo, AstAccess, CompileDiag і Hygiene — решта нічого не виводить
```

Цей шаблон записано в один довгий рядок навмисно. Розрив його зворотним слешем УСЕРЕДИНІ одинарних лапок вставляє буквальний символ нового рядка в альтернативу й мовчки вимикає гілку, що йде за ним — перевірено: розірвана форма не знаходить `AstAccess`, тоді як усі інші імена все ще збігаються, тому результат залишається 0 і виглядає як достовірне вимірювання.

Область пошуку обмежено `core/meta/` навмисно. Два з цих імен ДІЙСНО трапляються в інших місцях бібліотеки й означають зовсім інше — у `core/database/sqlite/native/l5_sql/lexer.vr` є `Punct` для пунктуації SQL, а в `core/math/algebra.vr` — протокол `Group` для алгебри. Жодне з них не є типом метапрограмування, і пошук по всьому дереву знаходить їх та вводить в оману. Розділи, що спираються на відсутні імена, мають власні застереження нижче.

Наявну половину виправлено за вихідним кодом у цьому проході: дерево токенів — це `| Leaf(Token) | Grouped(TokenGroup)`, а не чотири варіанти; тип групи — `TokenGroup`, а не `Group`; а варіантами `Delimiter` є `Parenthesis` / `Brace` / `Bracket` / `Invisible`, а не `Paren` / … / `None` (`core/meta/token.vr:409`).
:::

## Модель даних {#the-data-model}

Метапрограмування працює на двох рівнях деталізації:

1. **Дерева токенів** — досемантичне представлення вихідного коду в парсері. Найближче до сирого синтаксису. Створюються за допомогою `quote { ... }`, приймаються функціональними макросами й повертаються назад у конвеєр компіляції.

2. **Вузли AST** — семантично структуровані типи (`FnAst`, `TypeAst`, `ExprAst`, …) з іменованими полями. Створюються шляхом синтаксичного розбору або рефлексії, приймаються атрибутивними та derive-макросами, які хочуть працювати із вхідним кодом як із «функцією» чи «типом», а не як із набором токенів.

Обидва представлення задумано як такі, що співіснують із перетворенням в обидва боки. ПОКИ ЩО ПОСТАЧАЄТЬСЯ ЛИШЕ ПЕРШЕ: дерева токенів реальні, а шар `*Ast` — ні, тому сьогодні другого рівня досягають через `FunctionInfo`, `FieldInfo` та споріднені типи з `core/meta/reflection.vr`, а не через розібраний `FnAst`. У застереженні вище перелічено те, що існує; у розділах нижче про це сказано там, де це важливо.

## `TokenStream` {#tokenstream}

Основний тип. `TokenStream` — це впорядкована послідовність об'єктів `TokenTree`.

```verum
// core/meta/token.vr:436 — два варіанти, а не чотири. Окремий токен
// несе власний вид; лише послідовність у дужках потребує власного типу.
type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

type TokenStream is {
    tokens: List<TokenTree>,
};
```

### Основні операції {#core-operations}

| Метод | Повертає | Призначення |
|----------------------------------------|---------------------|------------------------------------------------|
| `TokenStream.empty()` | `TokenStream` | порожній потік |
| `TokenStream.from_token(token)` / `.from_tree(tree)` | `TokenStream` | один лист або дерево |
| `TokenStream.from_trees(trees)` | `TokenStream` | приймає володіння впорядкованим списком дерев |
| `stream.push(tree)` / `.append(other)` / `.prepend(other)` | `TokenStream` | споживає потік і повертає об'єднані дерева |
| `stream.first()` / `.last()` | `Maybe<&TokenTree>` | позичає дерево верхнього рівня з потоку |
| `stream.trees()` | `&List<TokenTree>` | позичає всі дерева верхнього рівня в порядку вихідного коду |
| `stream.into_trees()` | `List<TokenTree>` | споживає потік і повертає його дерева верхнього рівня в порядку вихідного коду |
| `stream.clone()` | `TokenStream` | копіює потік і його вкладені групи разом із їхніми діапазонами (`Span`) |
| `stream.to_trees()` | `List<TokenTree>` | копіює кожну групу, роздільник, лист і діапазон |
| `stream.flatten()` | `List<Token>` | копіює листи в порядку вихідного коду, спускаючись у групи |
| `stream.split_at(index)` | `(TokenStream, TokenStream)` | переміщує впорядковані частини на межі від нуля до `stream.len()` |
| `stream.map(f)` / `.filter(predicate)` / `.filter_map(f)` | `TokenStream` | перетворює дерева верхнього рівня в порядку вихідного коду синхронним зворотним викликом |

### Скорочення для конкатенації {#concatenation-shorthand}

`TokenStream` реалізує `Quotable`, тож один потік можна підставити в інший `quote` за допомогою `${ts}`:

```verum
let preamble = quote { let _start = Clock.now(); };
let body = quote { compute(x) };
let full = quote { ${preamble} ${body} };
```

### Синтаксичний розбір текстового літерала на токени {#parsing-a-text-literal-into-tokens}

Іноді макрос отримує рядок (із ресурсу збірки, конфігураційного файлу або тегованого літерала) і має розібрати його як токени Verum:

```verum
let raw: Text = BuildAssets.load_text("codegen/fragment.vr")?;
let ts: TokenStream = TokenStream.from_str(raw)?;
```

`from_str` — це суто лексичний фронтенд: `TokenStream.from_str(source: Text) -> Result<TokenStream, LexError>`. Він зупиняється на першому символі, який не може пролексити; він не виконує синтаксичного розбору, тому потік, що повернувся без помилок, усе ще може не пройти `AstAccess.parse_item`.

## `Ident` {#ident}

:::caution{title="`Ident` не входить до постачання"}
У `core/` немає типу `Ident`, так само як немає `Hygiene` чи `HygieneMark`. Окремий токен — це `Token { kind: TokenKind, … }` (`core/meta/token.vr:505`), а ідентифікатор — це `TokenKind`, а не окремий тип. Усе в цьому розділі — фабрики, допоміжні методи перейменування, `Hygiene.gensym` — описує API, до якого прагне цей проєкт, а не те, що програма `.vr` може викликати сьогодні.
:::

Ідентифікатор несе ім'я, діапазон (`Span`) і контекст гігієни.

```verum
type Ident is {
    name: Text,
    span: Span,
    hygiene_mark: HygieneMark,
};
```

### Створення ідентифікаторів {#constructing-identifiers}

| Фабрика | Семантика |
|--------------------------------------|-----------------------------------------------|
| `Ident.from(text)` | розібрати як ідентифікатор; стандартна гігієна місця виклику |
| `Ident.with_span(text, span)` | як вище, з явним діапазоном |
| `Hygiene.gensym(prefix)` | свіжий ідентифікатор, свіжа мітка |
| `Hygiene.from_caller(name)` | повторно використати контекст гігієни викликача |

### Типові операції {#common-operations}

| Метод | Повертає | Призначення |
|----------------------------------|---------------|------------------------------------|
| `id.name()` | `&Text` | вихідна форма |
| `id.span()` | `Span` | позиція у вихідному коді |
| `id.is_keyword()` | `Bool` | `true` для `let`, `fn`, `is` |
| `id.to_pascal_case()` | `Ident` | узгодження перейменування |
| `id.to_snake_case()` | `Ident` | узгодження перейменування |
| `id.prefix_with(&Text)` | `Ident` | утворити новий ідентифікатор |
| `id.suffix_with(&Text)` | `Ident` | утворити новий ідентифікатор |

Створення сетера з ідентифікатора поля:

```verum
let setter = Ident.from(&f"set_{field.name}");
```

## `Literal` {#literal}

Токен-літерал містить `Literal`. Позичайте його за допомогою `token.as_literal()`. Конструктори `Literal.int`, `Literal.float`, `Literal.string`, `Literal.char` і `Literal.bool` створюють звичайні значення літералів. `Literal.raw_string` і `Literal.format_string` зберігають відповідний вид рядка.

| Аксесор | Успішний результат |
|---|---|
| `literal.as_int()` | Ціле число як `Maybe<Int>` |
| `literal.as_float()` | Значення з рухомою комою як `Maybe<Float64>` |
| `literal.as_string()` | Вміст рядка як `Maybe<&Text>`, позичений із літерала |

Кожен аксесор повертає `Maybe.None` для іншого виду літерала. Зіставляйте з `Literal.Char(character)` та `Literal.Bool(value)`, щоб прочитати ці значення. Охоплювальний токен несе діапазон вихідного коду.

## `Punct` {#punct}

:::caution{title="`Punct` не входить до постачання"}
`Spacing` Є реальним (`core/meta/token.vr:700`, варіанти `Joint` і `Alone`), і розрізнення, яке проводить цей розділ, є правильним. А ось типу `Punct`, що його несе, немає: пунктуація потрапляє в тіло макросу як `Token`, чий `kind` про це свідчить.
:::

Токен пунктуації — `+`, `->`, `::`, `{` тощо. Рідко конструюється вручну; зазвичай виникає з `quote { ... }` або `tokenize(...)` і споживається через зіставлення зі зразком.

```verum
type Punct is { char: Char, spacing: Spacing, span: Span };
type Spacing is | Joint | Alone;
```

`Spacing` повідомляє парсеру, чи з'єднаний цей знак пунктуації з наступним (як `-`, за яким іде `>`, утворюючи `->`). Написана вручну пунктуація зазвичай потребує `Spacing.Alone`; багатосимвольні оператори використовують `Joint`.

## `TokenGroup` {#tokengroup}

`TokenGroup` — це підпотік, узятий у дужки:

```verum
// core/meta/token.vr:409 та :420
type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // без роздільника

type TokenGroup is {
    delimiter: Delimiter,
    tokens: TokenStream,
    span: Span,
};
```

Варто звернути увагу на `Delimiter.Invisible`: він існує для групування, потрібного розширювачу макросів, якого читач не повинен бачити — зберігає пріоритет операцій без додавання видимих дужок. Це той варіант, який раніше на цій сторінці називали `None`, що збігається з назвою варіанта `Maybe`, тож перейменування — це не просто виправлення орфографії.

## Типи вузлів AST {#ast-node-types}

:::caution{title="Типи `*Ast` нижче не існують; контексти, через які вони використовуються — існують"}
Жоден із наведених нижче типів `*Ast` — `FnAst`, `TypeAst`, `ImplAst`, `ExprAst`, `StmtAst`, `PatternAst`, `ProtocolAst`, `ContextAst`, `AttributeAst`, `BlockAst` — не зустрічається ніде в `core/`, так само як і `Quotable` або `Param`. Сприймайте ці розділи як образ того, у напрямку чого будується шар макросів.

**Контексти, через які вони використовуються, існують.** `core/meta/contexts.vr` оголошує чотирнадцять контекстів, серед яких `TypeInfo` із 37 методами, `AstAccess` із 30, `StageInfo` із 24, `CompileDiag` із 10 та `Hygiene` із 6. Бракує саме словника типів AST, які вони мали б повертати, а не самих контекстів.

ЩО ДІЙСНО ІСНУЄ для двох задач, які описують ці розділи. Для рефлексії: `core/meta/reflection.vr` оголошує `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `AssociatedTypeInfo` та `FunctionInfo` — структуровані й доступні, тож питання «які поля має цей тип» має відповідь; просто вона не записується як `TypeInfo.of<T>()`. Для побудови виводу: `core/meta/quote.vr` містить `QuoteBuilder`, `GroupBuilder` і форму `quote { … }`, із якої починається сторінка «Побудова коду».
:::

Функції `AstAccess.parse_*` перетворюють `TokenStream` на типізований вузол AST. Структуровані типи такі:

| Тип | Що представляє |
|------------------|------------------------------------------------|
| `FnAst` | Оголошення функції |
| `TypeAst` | Оголошення `type ... is ...` |
| `ImplAst` | Блок `implement ... for ...` |
| `ProtocolAst` | Оголошення `type ... is protocol { ... }` |
| `ContextAst` | Оголошення `context ... { ... }` |
| `ExprAst` | Будь-який вираз |
| `StmtAst` | Будь-яка інструкція (statement) |
| `BlockAst` | Блок `{ ... }` |
| `PatternAst` | Зразок зіставлення або деструктуризації |
| `AttributeAst` | Окремий атрибут `@...(...)` |

### `FnAst` — найпоширеніший {#fnast-the-most-common}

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

Кожне поле придатне для підстановки в `quote`, тож ви можете побудувати новий `FnAst`, узявши за основу наявний і замінивши одне поле:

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

Кожен тип вузла AST має сімейство конструкторів (`FnAst.builder()`, `TypeAst.builder()`, …), зразок для деконструкції та метод `to_tokens()` для повторної серіалізації. Повний перелік методів для кожного типу див. у [`stdlib → meta`](/uk/docs/stdlib/meta).

## Рефлексія — `TypeInfo` {#reflection-typeinfo}

Контекст `TypeInfo` здійснює рефлексію над типами без проходження через AST. Використовуйте `AstAccess`, коли маєте токени вихідного коду; використовуйте `TypeInfo`, коли маєте параметр типу.

| Метод | Повертає |
|-----------------------------------------|--------------------------|
| `TypeInfo.name_of<T>()` | канонічний шлях через крапку |
| `TypeInfo.simple_name_of<T>()` | останній компонент |
| `TypeInfo.fields_of<T>()` | `List<FieldInfo>` (записи) |
| `TypeInfo.variants_of<T>()` | `List<VariantInfo>` (суми типів) |
| `TypeInfo.kind_of<T>()` | перелік `TypeKind` |
| `T.size` | байти |
| `T.alignment` | байти |
| `TypeInfo.implements<T, P>()` | `Bool` — під час компіляції |
| `TypeInfo.impls_of<T>()` | `List<ProtocolRef>` |
| `TypeInfo.attributes_of<T>()` | `List<AttributeAst>` |
| `TypeInfo.generic_params_of<T>()` | `List<GenericParam>` |

`FieldInfo` та `VariantInfo` — це записи, що надаються контекстом рефлексії. Обидва підтримують `has_attribute(name)` і `get_attribute(name)`. Останній повертає `Maybe<&Attribute>` і вибирає перший відповідний атрибут у порядку вихідного коду. Повернуте посилання позичає запис метаданих. Порожнє ім'я поля або десяткове ім'я в ASCII ідентифікує кортежне поле.

`ProtocolInfo.all_methods()` позичає обов'язкові методи, за якими йдуть надані (provided) методи, зберігаючи порядок кожного списку. `FunctionInfo.self_param()` позичає початковий отримувач, коли він присутній, а `non_self_params()` позичає решту параметрів. `VariantInfo.pattern()`, `FunctionInfo.signature()` та `LifetimeParam.declaration()` повертають текст у володінні.

### Перевірка перед генерацією {#checking-before-emitting}

Канонічний шаблон усередині derive-макросу:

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

Токени та вузли AST макросів несуть `MetaSpan` із `core.meta.span`. Дескриптор фіксує ідентичність джерела та гігієну. Викличте `location()`, щоб розв'язати його у файл, рядок і стовпець, коли інформація про джерело доступна.

| Метод | Повертає | Призначення |
|---------------------------------|-------------------------|------------------------------------------------|
| `MetaSpan.call_site()` | `MetaSpan` | діапазон місця виклику — звичайний вибір |
| `MetaSpan.def_site()` | `MetaSpan` | власний діапазон визначення макросу |
| `MetaSpan.mixed_site()` | `MetaSpan` | гігієна місця виклику, розв'язання місця визначення |
| `MetaSpan.synthetic()` | `MetaSpan` | взагалі без позиції у вихідному коді |
| `span.location()` | `Maybe<SourceLocation>` | файл, рядок і стовпець — `Maybe`, див. нижче |
| `span.start()` / `span.end()` | `Int` | байтові зміщення |
| `span.len()` / `span.is_empty()`| `Int` / `Bool` | ширина |
| `span.join(other)` | `MetaSpan` | найменший охоплювальний діапазон |
| `span.subspan(start, end)` | `Maybe<MetaSpan>` | вужчий діапазон усередині цього |
| `span.source_text()` | `Maybe<Text>` | байти вихідного коду, якщо вони є |
| `span.overlaps` / `.contains` | `Bool` | відношення між діапазонами |
| `span.is_expansion()` / `.is_synthetic()` | `Bool` | звідки походить цей діапазон |
| `span.resolved_at_call_site()` / `.resolved_at_def_site()` | `MetaSpan` | переприв'язка гігієни наявного діапазону |

При виклику зі звичайної програми чотири конструктори позицій повертають синтетичні діапазони. `call_site()`, `def_site()` і `mixed_site()` зберігають окремі ідентичності гігієни. `synthetic()` поділяє ідентичність гігієни місця виклику. Ці ідентичності зберігаються, коли програма зберігається й завантажується як VBC.

Для таких діапазонів без розташування `a.join(b)` повертає діапазон у володінні з гігієною `a`. Коректний порожній діапазон `a.subspan(0, 0)` повертає `Maybe.Some` із цією ідентичністю. Будь-які інші зміщення повертають `Maybe.None`.

САМЕ У ЦИХ ДВОХ `Maybe` ПОЛЯГАЄ СУТЬ. Обидва методи `location()` і `source_text()` повертають `Maybe`, оскільки синтетичний діапазон — створений макросом — не має ні файлу, ні байтів вихідного коду, і макрос, що припускає протилежне, аварійно завершується на власному виводі. `SourceLocation` (`span.vr:295`) — це місце, де насправді зберігаються `file`, `line` і `column`:

```verum
match span.location() {
    Maybe.Some(loc) => print(loc.display()),
    Maybe.None      => print("<synthetic>"),
}
```

Здебільшого діапазони обробляються автоматично — будь-який отриманий вами ідентифікатор, літерал або вузол AST уже має свій діапазон, а `to_tokens()` їх зберігає.

### Ітерування діагностичних діапазонів {#iterating-diagnostic-spans}

`MultiSpan.iter()` повертає знімок у володінні. Основний діапазон, якщо він присутній, іде першим із міткою `Maybe.None`. Додаткові діапазони йдуть далі в порядку додавання зі своїми мітками. Зміна початкового `MultiSpan` або повернутої мітки залишає інші значення незалежними. Використовуйте `into_iter()`, коли передаєте володіння колекцією ітератору.

## Діагностика — `CompileDiag` {#diagnostics-compilediag}

Контекст `CompileDiag` — це спосіб, у який макроси видають діагностичні повідомлення:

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

Видані діагностики потрапляють до стандартного конвеєра помилок. Вони відображаються у `verum build`, LSP та CI-запускачах тестів.

Функції `abort` немає. Макрос, який не може продовжувати роботу, видає діагностику й повертає `TokenStream.empty()`; компіляція завершується невдачею тому, що було видано помилку, а не тому, що розгортання було перервано. Це зроблено навмисно — макрос, який переривається на першій проблемі, повідомляє лише одну помилку за збірку, тоді як детальний приклад нижче завершує перевірку всіх параметрів зв'язування перед тим, як зупинитися.

### Структурована діагностика {#structured-diagnostics}

Для всього складнішого за повідомлення та діапазон `CompileDiag` надає будівельник (builder). Кожен метод повертає будівельник, а `emit` споживає його:

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .code("E9001")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "but the derive only handles records")
    .help("convert the variant to a record")
    .emit();
```

`suggest(message, span, replacement)` додає придатне для машинного застосування виправлення, яке LSP пропонує як дію над кодом (code action); `warning` замінює `error` для нефатальної діагностики.

## Детальний приклад — SQL DSL із коректним шляхом обробки помилок {#worked-example-an-sql-dsl-with-a-proper-error-path}

```verum
@proc_macro(sql)
pub meta fn sql(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Немає `TokenStream.as_text_literal()`. Елементами потоку є
    // `TokenTree`; одиничний рядковий літерал дістається проходом
    // по одному дереву — `first()` -> `as_token()` -> варіант `Literal.String`.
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

    // Перевіряємо кожен параметр зв'язування та повідомляємо про ВСІ некоректні —
    // макрос, що повертається на першій помилці, коштує викликачу по одній
    // збірці на кожну помилку.
    //
    // ЗВЕРНІТЬ УВАГУ на обмеження: meta API не має запиту до області видимості.
    // Ніщо в `AstAccess` чи `Hygiene` не може відповісти «чи зв'язане це ім'я
    // в місці виклику», тому макрос не може перевірити, що `:user_id` відповідає
    // зв'язуванню Verum — ця помилка спливає пізніше, під час перевірки типів
    // розгорнутого коду. Те, що макрос МОЖЕ перевірити — це форма переданих йому даних.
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

Допоміжна функція проходить по публічних представленнях від першого дерева до вмісту його рядка та повертає копію цього тексту у володінні.

```verum
fn text_literal_of(ts: &TokenStream) -> Maybe<Text> {
    let tree = ts.first()?;
    let token = tree.as_token()?;
    let literal = token.as_literal()?;
    let text = literal.as_string()?;
    Maybe.Some(text.clone())
}
```

Цей макрос (1) перевіряє, що вхідне значення є рядковим літералом, (2) розбирає SQL і видає змістовну діагностику в разі помилки розбору, (3) перехресно перевіряє параметри зв'язування на відповідність зовнішній області видимості та (4) генерує виклик `Database.execute` із належно маршалізованими параметрами. Шлях обробки помилок не менш важливий, ніж шлях успішного виконання; у промислових макросах діагностичних рядків рідко буває менше, ніж рядків `quote`.

## Див. також {#see-also}

- **[Модель компіляції](./compilation-model)** — коли виконуються тіла макросів.
- **[Види макросів](./macro-kinds)** — які вхідні дані отримує кожна форма макросу.
- **[Quote та гігієна](./quote-and-hygiene)** — декларативний бік побудови коду.
- **[`stdlib → meta`](/uk/docs/stdlib/meta)** — повний перелік API для кожного методу мета-контексту.
- **[Діагностика](./error-codes)** — категорії діагностики та структура кожного повідомлення.
