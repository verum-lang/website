---
sidebar_position: 3
title: Чотири види макросів
description: Макроси виведення, атрибутів, функціональні та декларативні макроси у Verum — синтаксис, вхідні дані, фрагменти граматики та підтримка компілятором.
locale: "uk"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/uk/docs/language/meta/macro-kinds"
---

# Чотири види макросів {#the-four-macro-kinds}

Verum використовує уніфіковану поверхню з префіксом `@` для чотирьох форм макросів часу компіляції.
Ніде в мові немає суфікса `!` для макросів; кожен обробник часу компіляції
оголошується за допомогою `meta`.

| Вид | Синтаксис | Реєстрація / оголошення | Типовий результат |
|-----|-----------|-------------------------|-------------------|
| **Виведення (Derive)** | `@derive(Protocol)` на типі | Вбудований або `@derive_macro("Name")` на `meta fn` | Один або кілька блоків `implement` |
| **Атрибут** | `@name(args)` на елементі | Атрибут оголошення або обробник `meta fn` | Анотований / перетворений елемент(и) |
| **Функціональний** | `@name(...)`, `@name[...]`, `@name{...}` | Метафункція компілятора або `meta fn` | Вираз, інструкція або елемент |
| **Декларативний** | `@name(...)` | `meta name(params) { pattern => expr }` | Вираз, переписаний за шаблоном |

## Швидкий старт {#quick-start}

Поєднайте декларативний атрибут-макрос `@derive(...)` із вбудованою
метафункцією виразу (`@file()`) у виконуваному модулі:

```verum
@derive(Clone, PartialEq, Eq)
type BuildTag is {
    major: Int,
    minor: Int,
};

fn main() {
    let tag = BuildTag { major: 1, minor: 4 };
    let copy = tag.clone();
    assert(tag == copy);
    assert(@file().len() > 0);
    print(f"meta-macros ok: v{copy.major}.{copy.minor}");
}
```

## Що підтримується наскрізно, а що діагностується сьогодні {#macro-support-matrix}

| Форма | Поточний стан у компіляторі | Примітки |
|---|---|---|
| Вбудований `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` | Наскрізно у звичайному вихідному коді та проєктних збірках | `Ord` і `Default` додатково розкриваються в проєктних збірках |
| Користувацький `@derive_macro("Name")`, викликаний через `@derive(...)` | Реєструється на `MetaRegistryPhase`; звичайний шлях вихідного коду видає попередження `W0507` | Використовуйте явні блоки `implement`, коли потрібна переносима компіляція вихідного коду |
| Вбудовані атрибути оголошень (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | Наскрізно через парсер, валідацію, перевірку типів і кодогенерацію | Перевіряються за реєстром атрибутів компілятора |
| Вбудовані метафункції виразів (`@cfg(...)`, `@file()`, `@line()`, …) | Наскрізно для реалізованих записів реєстру | Нереалізовані записи в реєстрі метафункцій коректно відхиляються на місці виклику |
| Користувацькі атрибутні / функціональні / декларативні `meta`-макроси | Розбираються й поетапно виконуються в мета-обчислювачі | Актуальну матрицю контекстів часу компіляції див. в [Огляді метапрограмування](./overview) |

## Макроси виведення {#derive-macros}

Вбудовані макроси виведення аналізують оголошення типу й генерують звичайні типізовані
блоки `implement`:

- **Звичайний шлях вихідного коду:** `Clone` (включно з `@clone(copy)` для полів
  `Copy`), `PartialEq`, `Eq`, `Hash`, `TypedRow` та `MysqlTypedRow`.
- **Проєктні збірки:** додатково `Ord` (із `PartialOrd`, що надається бланкетною
  реалізацією стандартної бібліотеки) та `Default` для непорожніх записів.

Повні правила див. у [Виведені реалізації протоколів](./derives).

На Проході 1 (`MetaRegistryPhase`) користувацькі обробники виведення реєструються за допомогою
`@derive_macro("Name")` на `meta fn`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, Hygiene};

@derive_macro("Summary")
public meta fn derive_summary<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag, Hygiene]
{
    let name = Token.ident(TypeInfo.name_of<T>());
    let field_count = TypeInfo.fields_of<T>().len();
    quote {
        implement Summary for $name {
            fn field_count(&self) -> Int {
                ${lift(field_count)}
            }
        }
    }
}
```

На звичайному шляху компіляції вихідного коду запит непідтримуваного або
користувацького виведення в `@derive(...)` видає попередження `W0507`.

## Макроси атрибутів {#attribute-macros}

Атрибути прикріплюються до оголошень (`type`, `fn`, `implement`, `module`,
`field`, `variant`) і застосовуються зверху вниз. Вбудовані атрибути (`@verify`,
`@repr`, `@cfg`, `@inline`, `@extern`, `@extract` тощо) перевіряються через
`attr_validation.rs` і диспетчеризуються проходами компілятора.

Функція `meta fn`, що оперує потоком токенів елемента, отримує токени через
`AstAccess` і генерує перетворений синтаксис за допомогою `quote { ... }`:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{AstAccess, Hygiene, CompileDiag};

public meta fn wrap_with_span(fn_name: Text, body: TokenStream) -> TokenStream
    using [AstAccess, Hygiene, CompileDiag]
{
    let guard = Token.ident(Hygiene.gensym("span_guard"));
    let result = Token.ident(Hygiene.gensym("result"));
    quote {
        {
            let $guard = Tracer.start_span(${lift(fn_name)});
            let $result = $body;
            Tracer.end_span($guard);
            $result
        }
    }
}
```

### Складання та композиція {#stacking-and-composition}

Кілька атрибутів оголошення накладаються в порядку їх запису:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

Сумісність із ціллю (`W0401`, а також жорстка помилка для `@repr` на функціях),
конфліктні пари (`W0402`) та неповторювані дублікати (`W0403`)
перевіряються для всього стека атрибутів.

## Функціональні макроси {#function-like-macros}

Функціональні виклики використовують префікс `@` із круглими, квадратними або
фігурними дужками (`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

У позиції виразу компілятор перевіряє кожен виклик `@name(...)` за
`verum_ast::meta_fn::REGISTRY`:

- Вбудовані метафункції позиції виразу (`@const`, `@cfg`, `@stringify`,
  `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc` тощо) перелічені в
  [Довіднику → Метафункції](/uk/docs/reference/meta-functions).
- Невідомий `@name(...)` завершує компіляцію помилкою **`E0410`** (жорстка помилка, ніколи
  мовчки не типізується як `Unit`).
- Виклик оголошеного користувачем макроса `meta` у позиції виразу завершується
  помилкою **`E0441`** (із зазначенням імені макроса); розгортання макросів на рівні виразів не реалізовано.

```verum
mount core.meta.token.{TokenStream};
mount core.meta.contexts.{AstAccess, CompileDiag, Hygiene};

public meta fn sql_query(tokens: TokenStream) -> TokenStream
    using [AstAccess, CompileDiag, Hygiene]
{
    let query_text = match text_literal_of(&tokens) {
        Maybe.Some(t) => t,
        Maybe.None => {
            CompileDiag.emit_error(
                "@sql_query expects a text literal argument",
                Hygiene.call_site(),
            );
            return TokenStream.empty();
        }
    };
    quote {
        Database.execute(${lift(query_text)})
    }
}
```

```verum
// Синтаксис виклику (завжди префікс @, ніколи !):
let rows = @sql_query("SELECT id, name FROM users");
```

Примітка щодо роздільників: у парсері `@name{ ... }` у фігурних дужках у
позиції виразу розбирає свій вміст як вирази Verum, а не як довільний сторонній
синтаксис (на відміну від `quote { ... }`, який приймає збалансовані дерева токенів).
Для вбудованих предметних мов, таких як SQL, JSON або команди оболонки,
використовуйте [теговані літерали](./literal-handlers) (`sql#"..."`, `json#"..."`,
`sh#"..."`).

## Декларативні макроси (правила `meta`) {#declarative-macros-meta-rules}

Декларативна форма макросів Verum використовує ключове слово `meta` (окремого
ключового слова `macro` немає). Авторитетна граматика
(`grammar/verum.ebnf` `meta_def`, реалізована в
`crates/verum_fast_parser/src/decl.rs::parse_meta`) має вигляд:

```ebnf
meta_def         = visibility , 'meta' , identifier , meta_args
                 , '{' , meta_rules , '}' ;
meta_args        = '(' , [ meta_params_meta ] , ')' ;
meta_params_meta = meta_param_def , { ',' , meta_param_def } ;
meta_param_def   = identifier , [ ':' , meta_fragment ] ;
meta_fragment    = 'expr' | 'stmt' | 'type' | 'pattern' | 'ident'
                 | 'path' | 'tt' | 'item' | 'block' ;
meta_rules       = meta_rule , { '|' , meta_rule } ;
meta_rule        = pattern , '=>' , expression ;
```

### Форма та використання {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// Викликається з префіксом @:
let origin = @vec3(0.0, 0.0, 0.0);
```

І правило логування з використанням вбудованої функції Verum `print(...)`:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Викликається так:
@log_value("count", count);
```

:::note{title="Стан розгортання для правил meta"}

Парсер приймає оголошення `meta name(params) { pattern => expr }` і
приглушує попередження про невідоме ім’я (`E0410`) для викликів, що відповідають оголошенню `meta`
у тому самому модулі. Під час перевірки типів виклик оголошеного користувачем макроса `meta`
видає **`E0441`** (розгортання макросів на рівні виразів не реалізовано);
використовуйте звичайну `fn`, де потрібне обчислення.

:::

### Підтримувані специфікатори `meta_fragment` {#supported-metafragment-specifiers}

`grammar/verum.ebnf` визначає дев’ять специфікаторів фрагментів у параметрах `meta`
(примітка: `parse_meta_fragment` наразі зіставляє лише `TokenKind::Ident`, тому
`type` і `pattern` — які лексер видає як токени ключових слів — сьогодні
відхиляються парсером, тоді як решта сім розбираються без перешкод):

| Специфікатор | Зіставляється з | Стан у парсері |
|--------------|-----------------|----------------|
| `expr` | Виразом | Приймається |
| `stmt` | Інструкцією | Приймається |
| `type` | Виразом типу | Лише в граматиці (розпізнається лексером як ключове слово) |
| `pattern` | Шаблоном зіставлення або зв’язування | Лише в граматиці (розпізнається лексером як ключове слово) |
| `ident` | Ідентифікатором | Приймається |
| `path` | Крапковим шляхом модуля або типу (наприклад, `core.io.print`) | Приймається |
| `tt` | Будь-яким збалансованим деревом токенів | Приймається |
| `item` | Оголошенням елемента верхнього рівня | Приймається |
| `block` | Блоком `{ ... }` | Приймається |

Імена фрагментів Rust (`ty`, `pat`, `literal`, `meta`) **не** є допустимими
специфікаторами фрагментів у Verum.

## Вибір належної форми {#choosing-the-right-form}

Обирайте найвужчий механізм, що відповідає задачі:

1. **Звичайна `fn` або узагальнена функція** — коли достатньо абстракції часу
   виконання або інлайнінгу (нульова складність часу компіляції).
2. **`@derive(...)`** — коли реалізація протоколу механічно випливає
   з полів типу (`Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`, `Default`).
3. **Тегований літерал (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** —
   коли потрібна валідація вбудованого предметного синтаксису під час компіляції.
4. **Декларативне правило `meta`** — суто синтаксичне переписування над дев’ятьма
   категоріями `meta_fragment`.
5. **`meta fn` із `quote { ... }`** — загальна генерація коду під час компіляції,
   що поєднує рефлексію (`TypeInfo`), діагностику (`CompileDiag`) та
   ресурси проєкту (`BuildAssets`).

## Обробка помилок усередині метафункцій {#error-handling-inside-meta-functions}

Видавайте діагностику через `CompileDiag`, використовуючи проміжки `MetaSpan` (із
`Hygiene.call_site()`, `Hygiene.def_site()` або `MetaSpan.call_site()`):

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

`CompileDiag` не має `abort`: видайте помилку й поверніть `TokenStream.empty()`,
щоб компілятор міг повідомити кілька діагностик за одну збірку.

## Інтеграція із системою метаконтекстів {#integration-with-the-meta-context-system}

Кожна `meta fn` оголошує необхідні можливості часу компіляції через
`using [...]` із чотирнадцяти контекстів у `core.meta.contexts`:

| Задача | Рекомендовані контексти |
|--------|-----------------------|
| Просте виведення | `[TypeInfo, AstAccess]` або `MetaCore` |
| Виведення з діагностикою та свіжими іменами | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Генерація з урахуванням проєкту | `[AstAccess, ProjectInfo, CompileDiag]` |
| Обробник літералів | `[AstAccess, CompileDiag]` |
| Генерація коду на основі схеми | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Багатоетапний генератор | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

Використання вбудованої метаможливості без оголошення її необхідного контексту спричиняє **`M201`**
(`MissingContext`). Повні API контекстів див. у **[stdlib → meta](/uk/docs/stdlib/meta)**.

## Див. також {#see-also}

- **[Модель компіляції](./compilation-model)** — багатопрохідна реєстрація та
  правила пісочниці.
- **[Quote і гігієна](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder`
  та гігієна.
- **[API потоку токенів](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  та `core.meta.reflection`.
- **[Виведення](./derives)** — каталог доступних виведень.
- **[Діагностика](./error-codes)** — `M0xx`–`M6xx` та `E0410`/`E0441`–`E0446`.
