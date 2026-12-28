---
sidebar_position: 1
title: Метапрограмування
description: Система метапрограмування Verum — єдина мова для часу компіляції та часу виконання, що об’єднує атрибути, виведення, макроси, цитування, обробники літералів і рефлексію часу компіляції.
locale: "uk"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/uk/docs/language/meta/overview"
---

# Метапрограмування {#metaprogramming}

Метапрограмування у Verum — це не окремий діалект. **Мова, яку ви використовуєте під час
компіляції, — це та сама мова, яку ви використовуєте під час виконання**, з тією самою
системою типів, розв’язанням модулів, контекстами та інструментами — лише виконувана на
більш ранньому етапі. Тут немає поділу на `macro_rules!` та процедурні макроси, як і немає
суфікса `!` ніде в синтаксисі.

Ця сторінка є картою підсистеми. Кожна поверхнева форма часу компіляції у
Verum — `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`, `sql#"..."`,
`f"..."`, `meta fn` та `quote { ... }` — розв’язується через описаний тут
механізм.

Обчислення часу компіляції підтримують підмножину форм виразів; прийняття
синтаксису не означає підтримки обчислювачем. Круглі дужки зберігають обчислення.
Непідтримуване обчислення видає діагностику замість неявного цитування:
використовуйте `quote { ... }`, коли результатом має бути синтаксис, а не обчислене
значення. Метаоголошення з неінстанційованими узагальненими параметрами не
виконуються лише тому, що не мають параметрів-значень.

## Швидкий старт {#quick-start}

Обчисліть функцію `@const` під час компіляції для заповнення елемента `const`
та отримайте метадані початкового коду часу компіляції через `@file()`:

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## Що дає Verum часу компіляції {#what-compile-time-verum-gives-you}

Чотири можливості, у порядку зростання виразності:

1. **Обчислення часу компіляції** — `@const`, згортання констант та чисті
   обчислення під час компіляції. Значення обчислюються під час компіляції та згортаються у
   вихідний код.
2. **Генерація коду** — виведення (`@derive`), користувацькі макроси виведення
   (`@derive_macro`), перетворення атрибутів, функціональні `meta fn` та
   декларативні правила `meta`.
3. **Рефлексія часу компіляції** — інспектування типів, полів, варіантів, протоколів,
   атрибутів, метаданих проєкту та залежностей модулів через типізовані
   метаконтексти.
4. **Розширення літералів** — теговані літерали (`sql#"..."`, `rx#"..."`,
   `json#"..."`, `sh#"..."`) та безпечні обробники інтерполяції
   (`@interpolation_handler`).

Усі чотири виконуються в детермінованому, ізольованому середовищі (пісочниці) часу компіляції з
явними вимогами до можливостей, оголошеними через ту саму конструкцію `using [...]`,
що використовується для контекстів часу виконання.

## Ментальна модель на одній схемі {#mental-model-in-one-picture}

```text
вихідний код (.vr)
    │
    │  прохід 1: розбір кожного файлу, реєстрація елементів і метаобробників
    ▼
метареєстр  ──────────────┐
    │                     │
    │  прохід 2:          │  обробники виконуються з:
    │  розгортання        │  • повними метаданими типів
    │  макросів           │  • вхідним потоком токенів / AST
    │  ◄──────────────────┘  • контекстом гігієни
    ▼
розгорнутий AST
    │
    │  прохід 3: перевірка типів, CBGR, контексти, верифікація
    ▼
байткод VBC → інтерпретатор / AOT
```

Багатопрохідна архітектура розв’язує проблему курки та яйця: макросам потрібні
оголошення для інспектування, тоді як перевірка типів потребує попередньо розгорнутих макросів.
Реєструючи оголошення в усіх модулях до розгортання, обидва проходи бачать
цілісну програму. Див. [Модель компіляції](./compilation-model).

## Короткий огляд поверхневих форм {#the-surface-forms-at-a-glance}

### Атрибути — анотації часу компіляції {#attributes-compile-time-annotations}

Кожна конструкція з префіксом `@` у позиції оголошення є атрибутом, що перевіряється
за реєстром атрибутів компілятора:

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — синтезує `implement P for T`. Див. [Виведення](./derives) щодо
  виведень, які розгортаються на звичайному шляху вихідного коду.
- `@verify(strategy)` — обирає стратегію верифікації для елемента.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` —
  керує розміщенням типу в пам’яті.
- `@cfg(predicate)` — умовна компіляція для елементів, методів, полів,
  варіантів і блоків.
- `@differentiable(wrt = "...")` — автоматичне диференціювання.
- `@specialize` — спеціалізація реалізації протоколу.

Повний перелік див. у [Атрибути](/uk/docs/language/attributes) та
[Реєстр атрибутів](/uk/docs/reference/attribute-registry).

### `meta fn` — функція часу компіляції {#meta-fn-the-compile-time-function}

`meta fn` — це чиста функція часу компіляції. Вона використовує звичайний синтаксис Verum для
параметрів, узагальнених обмежень, типів-уточнень і метаконтекстів `using [...]`, та
зазвичай повертає `TokenStream`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

Функція `meta fn` виконується на етапі 1 (час компіляції) всередині
[метапісочниці](./compilation-model#the-meta-sandbox).

### `quote { ... }` — структурована побудова коду {#quote-structured-code-construction}

`quote { ... }` будує `TokenStream` безпосередньо із синтаксису Verum, а оператори
підстановки втягують значення часу компіляції:

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` підставляє значення в цитований синтаксис. Про програмну
  побудову з імен, літералів і потоків див.
  [Побудова потоків токенів](./quote-and-hygiene#building-token-streams).
- `$var` є скороченням для `${var}` на ідентифікаторі.
- `$[for x in xs { ... }]` повторює шаблон токенів по послідовності.
- `$(stage N){ expr }` обчислює `expr` на етапі `N` і підставляє результат.
- `$$var` перетинає межу етапів усередині вкладених цитувань (див.
  [Стадіювання](./staging)).
- `lift(value)` піднімає значення часу компіляції в токени на поточному етапі.

Повний довідник: [Quote і гігієна](./quote-and-hygiene).

### Потоки токенів і рефлексія {#token-streams-and-reflection}

Коли метафункції потрібно безпосередньо інспектувати токени або метадані типів, вона
використовує `TokenStream` / `TokenTree` / `Token` із `core.meta.token`, непрозорі дескриптори
AST (`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`,
`MetaBlock`) через `AstAccess` та записи рефлексії (`FieldInfo`,
`VariantInfo`, `FunctionInfo`, `ProtocolInfo`, `TypeKind`) із
`core.meta.reflection`. Див. [API потоку токенів](./token-api).

### Обробники літералів {#literal-handlers}

Теговані літерали (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`, `sh#"..."`)
призначають номінальні доменні типи у `verum_types` і поєднуються з парсерами
часу компіляції в `LiteralRegistry` (викликається під час `MacroExpansionPhase` у
`verum_compiler::api::compile_with_config`). У стандартному конвеєрі CLI
`CompilationPipeline` (`verum check`, `verum run`, `verum build`) валідація
вмісту через `LiteralRegistry` не виконується — `json#` та `sh#` проходять базові
структурні перевірки під час парсингу, а `sh#` знижується безпосередньо до
`ShellCommand.new(...)`. Користувацькі обробники оголошуються за допомогою
`@tagged_literal("tag")` та `@interpolation_handler("name")`. Див.
[Теговані літерали](/uk/docs/language/tagged-literals) та
[Обробники літералів](./literal-handlers).

### Чотири види макросів {#the-four-macro-kinds}

Verum упорядковує генерацію синтаксису часу компіляції в чотири поверхневі форми (див.
[Види макросів](./macro-kinds)):

- **Виведення (Derive)** — `@derive(P)` на оголошенні типу; генерує блоки `implement`.
- **Атрибут** — `@name(args)` на елементі; інспектує або перетворює оголошення.
- **Функціональний** — `@name(args)` / `@name[...]` / `@name{...}` у
  позиції виразу або інструкції з використанням префікса `@` (ніколи `!`).
- **Декларативний** — переписування на основі правил `meta name(x: expr) { pattern => expr }`
  (`grammar/verum.ebnf` `meta_def`).

## Чотирнадцять контекстів часу компіляції {#the-fourteen-compile-time-contexts}

Кожна метафункція оголошує свої можливості часу компіляції через `using [...]`.
У `core.meta.contexts` визначено чотирнадцять метаконтекстів:

| Контекст | Основна роль |
|----------|--------------|
| `TypeInfo` | Рефлексія типів — імена, поля, варіанти, узагальнення, протоколи, розміщення в пам’яті |
| `AstAccess` | Розбір потоків токенів у дескриптори AST, обхід AST, форматування, проміжки (spans) |
| `CompileDiag` | Помилки, попередження, примітки, підказки та структуровані будівники діагностики |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Читання файлів у межах проєкту (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Конфігурація збірки, версія компілятора, активні обмеження ресурсів пісочниці |
| `MacroState` | Міжвикликове кешування (`cache_get`, `cache_set`, `memo`) та відстеження залежностей |
| `SourceMap` | Відстеження походження та зіставлення проміжків для згенерованого коду |
| `StageInfo` | Поточний етап, цільовий етап цитування, ланцюжок генерації, ліміти на етап |
| `ProjectInfo` | Метадані маніфесту cog, залежності, увімкнені можливості, цільова трійка (target triple) |
| `CodeSearch` | Запити до кодової бази щодо функцій, типів, використань і модулів |
| `Schema` | Структурна валідація згенерованих `TokenStream` |
| `DepGraph` | Граф залежностей модулів, виявлення циклів, топологічний порядок |
| `MetaBench` | Вимірювання часу компіляції, використання пам’яті та лічильники |

Стандартні групи контекстів (також у `core.meta.contexts`) об’єднують поширені підмножини:
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
та `MetaFull`. Повні деталі API наведено в **[stdlib → meta](/uk/docs/stdlib/meta)**.

## Гігієна в одному реченні {#hygiene-in-one-sentence}

Ідентифікатори, введені всередині `quote { ... }`, не можуть випадково захопити
зв’язування місця виклику, а ідентифікатори, підставлені в цитування, зберігають свої початкові
мітки області видимості. Див. [Quote і гігієна](./quote-and-hygiene).

## Стадіювання в одному абзаці {#staging-in-one-paragraph}

Звичайна `meta fn` виконується на етапі 1; `quote { ... }` або `quote(0) { ... }`
усередині неї генерує код часу виконання етапу 0. Коли вам потрібна функція часу компіляції,
яка генерує іншу функцію часу компіляції, пишіть `meta(2) fn` із
`quote(1) { ... }` (цільовий етап завжди строго менший за поточний
етап). Міжетапні значення використовують `lift(value)` або `$(stage N){ expr }`. Див.
[Стадіювання](./staging).

## Метапісочниця в одному абзаці {#the-meta-sandbox-in-one-paragraph}

Кожна `meta fn` виконується в детермінованій пісочниці, що забороняє мережевий ввід/вивід,
годинники, випадковість, запуск процесів, `unsafe`-код і змінювані глобальні змінні.
Єдиний дозволений доступ до файлової системи — читання в межах проєкту лише для читання через
`BuildAssets`. Це робить компіляцію чистою функцією її входів, забезпечуючи
відтворювані збірки та інкрементальне кешування. Див.
[Модель компіляції → пісочниця](./compilation-model#the-meta-sandbox).

## Коли що обирати {#when-to-reach-for-what}

| Задача | Інструмент |
|--------|------------|
| Додати `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord` або `Default` | `@derive(...)` |
| Визначити користувацький обробник виведення | `@derive_macro("Name")` на `meta fn` |
| Вбудувати обчислення часу компіляції в константу | `@const(expr)` або `meta fn` |
| Записати доменно-типізований літерал SQL, regex, JSON, URI або оболонки | Вбудований тегований літерал (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Додати предметно-орієнтований тегований літерал | `@tagged_literal("tag")` на `meta fn` |
| Автоматично екранувати інтерпольовані значення | `@interpolation_handler("name")` на `meta fn` |
| Переписати синтаксис за шаблоном у простіший синтаксис | Декларативний `meta name(params) { pattern => expr }` |
| Згенерувати код із файлу схеми проєкту | `meta fn` із `using [BuildAssets, Schema, CompileDiag]` |
| Породити `meta fn` етапу 1 із генератора етапу 2 | `meta(2) fn`, що повертає `quote(1) { ... }` |

## Повний невеликий приклад {#a-complete-small-example}

Користувацький обробник виведення, що синтезує `to_url_query()` та
`from_url_query()` для типу-запису за допомогою `TypeInfo`, `Hygiene` та
`CompileDiag`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError` та `UrlErrorKind` (`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`) містяться в `core.net.url` (`parse_query_map` — це локальний
допоміжний метод застосунку, що розбиває пари `k=v&...` у `Map<Text, Text>`).
Зауважте, що `$[for item in list { ... }]` приймає голий ідентифікатор списку
(а не `list.iter()`) і розгортає сирі цитовані дерева токенів — обчислюйте
ідентифікатори етапу 1 (`Token.ident`, `lift`) перед `quote` і вставляйте
отримані потоки токенів у повторення.

:::note{title="Поточний стан розгортання для користувацьких виведень"}

`@derive_macro("Name")` реєструє обробники в `MetaRegistry` компілятора
під час Проходу 1. На звичайному шляху компіляції вихідного коду вбудовані виведення
(`Clone`, `PartialEq`, `Eq`, `Hash`, а також `Ord` і `Default` у проєктних
збірках) розгортаються безпосередньо, тоді як незастосовані імена виведення видають `W0507`. Див.
[Виведені реалізації протоколів](./derives).

:::

## Спостережуваність {#observability}

- Діагностика `CompileDiag` проходить крізь стандартний конвеєр компілятора
  (`verum build`, `verum check`, LSP та CI).
- Метрики часу та пам’яті часу компіляції доступні програмно через
  контекст `MetaBench`.
- Окремі прапорці CLI для виведення розгорнутих макросів (`expand-macros`,
  `--show-expansions`) наразі не реалізовані у `verum build` чи
  `verum check`.

## Додаткова література {#further-reading}

Інші розділи посібника з метапрограмування:

- **[Модель компіляції](./compilation-model)** — багатопрохідний конвеєр, пісочниця,
  гарантії детермінізму та обмеження ресурсів.
- **[Види макросів](./macro-kinds)** — форми виведення, атрибутів, функціональні та
  декларативні форми.
- **[Quote і гігієна](./quote-and-hygiene)** — `quote { ... }`, оператори
  підстановки, `QuoteBuilder` та гігієна множин областей видимості.
- **[Стадіювання](./staging)** — багатоетапні `meta(N)` та `quote(M)`, `lift`,
  `$(stage N){ ... }` і екранування `$$`.
- **[API потоку токенів](./token-api)** — `TokenStream`, `Token`, `Literal`,
  `MetaSpan`, `CompileDiag` та `core.meta.reflection`.
- **[Виведення](./derives)** — наявні виведення та точна семантика згенерованого коду.
- **[Обробники літералів](./literal-handlers)** — вбудовані теговані літерали,
  `@tagged_literal` та `@interpolation_handler`.
- **[Діагностика](./error-codes)** — `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446`,
  `W0400`–`W0403`, `W0507`, `W1000`–`W1002` та рекомендації `MetaLinter`.

А також у суміжних розділах:

- **[Атрибути](/uk/docs/language/attributes)** — посібник із використання атрибутів
  оголошень.
- **[Довідник → метафункції](/uk/docs/reference/meta-functions)** — повний
  реєстр функцій `@name(...)` позиції виразу.
- **[Довідник → реєстр атрибутів](/uk/docs/reference/attribute-registry)** —
  кожний зареєстрований атрибут оголошення із цілями та семантикою.
- **[stdlib → meta](/uk/docs/stdlib/meta)** — програмний інтерфейс кожного метаконтексту.
- **[Книга рецептів → написати виведення](/uk/docs/cookbook/write-a-derive)** —
  практичний покроковий розбір задачі.
- **[DSL доведень](/uk/docs/language/proof-dsl)** — інтеграція тактик і доведень.
