---
sidebar_position: 3
title: Четыре вида макросов
description: 'Макросы derive, атрибутивные, функциоподобные и декларативные макросы в Verum — синтаксис, входные данные, фрагменты грамматики и поддержка компилятором.'
locale: "ru"
canonicalId: "language/meta/macro-kinds"
canonicalSha256: "483e5c295592302f"
slug: "/ru/docs/language/meta/macro-kinds"
---

# Четыре вида макросов {#the-four-macro-kinds}

Verum использует единую поверхность синтаксиса с префиксом `@` для четырёх
форм макросов времени компиляции. В языке нигде нет суффикса `!` для макросов;
каждый обработчик времени компиляции объявляется с помощью `meta`.

| Вид | Синтаксис | Регистрация / объявление | Типичный результат |
|-----|-----------|--------------------------|--------------------|
| **Derive** | `@derive(Protocol)` на типе | Встроенный или `@derive_macro("Name")` на `meta fn` | Один или несколько блоков `implement` |
| **Атрибутивный** | `@name(args)` на элементе | Атрибут объявления или обработчик `meta fn` | Аннотированный / преобразованный элемент (или элементы) |
| **Функциоподобный** | `@name(...)`, `@name[...]`, `@name{...}` | Метафункция компилятора или `meta fn` | Выражение, инструкция или элемент |
| **Декларативный** | `@name(...)` | `meta name(params) { pattern => expr }` | Выражение, переписанное по шаблону |

## Быстрый старт {#quick-start}

Объедините декларативный атрибутивный макрос `@derive(...)` и встроенную
метафункцию выражения (`@file()`) в запускаемом модуле:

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

## Сквозная поддержка и диагностика сегодня {#macro-support-matrix}

| Форма | Текущий статус в компиляторе | Примечания |
|---|---|---|
| Встроенные `@derive(Clone, PartialEq, Eq, Hash, TypedRow, MysqlTypedRow)` | Полная сквозная поддержка в обычных исходниках и сборках проектов | В сборках проектов дополнительно раскрываются `Ord` и `Default` |
| Пользовательский `@derive_macro("Name")`, вызываемый через `@derive(...)` | Регистрируется в `MetaRegistryPhase`; на обычном пути компиляции исходников выдаёт предупреждение `W0507` | Используйте явные блоки `implement`, если нужна переносимая компиляция отдельных исходных файлов |
| Встроенные атрибуты объявлений (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@arch_module`) | Полная сквозная поддержка на этапах разбора, валидации, проверки типов и кодогенерации | Проверяются по реестру атрибутов компилятора |
| Встроенные метафункции выражений (`@cfg(...)`, `@file()`, `@line()`, …) | Полная сквозная поддержка для реализованных записей реестра | Нереализованные записи в реестре метафункций корректно отклоняются в месте вызова |
| Пользовательские атрибутивные / функциоподобные / декларативные `meta`-макросы | Разбираются и подготавливаются в метавычислителе | Текущую матрицу контекстов времени компиляции см. в [Обзоре метапрограммирования](./overview) |

## Derive-макросы {#derive-macros}

Встроенные derive-макросы инспектируют объявление типа и порождают обычные,
проверяемые системой типов блоки `implement`:

- **Обычный путь компиляции исходного кода:** `Clone` (включая `@clone(copy)`
  для полей `Copy`), `PartialEq`, `Eq`, `Hash`, `TypedRow` и `MysqlTypedRow`.
- **Сборки проектов:** дополнительно `Ord` (при этом `PartialOrd`
  предоставляется общей реализацией стандартной библиотеки) и `Default` для
  непустых записей.

Полные правила см. в разделе
[Выведенные реализации протоколов](./derives).

На проходе 1 (`MetaRegistryPhase`) пользовательские обработчики derive
регистрируются с помощью `@derive_macro("Name")` на `meta fn`:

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

На обычном пути компиляции исходного кода запрос неподдерживаемого или
пользовательского derive в `@derive(...)` выдаёт
предупреждение `W0507`.

## Атрибутивные макросы {#attribute-macros}

Атрибуты присоединяются к объявлениям (`type`, `fn`, `implement`, `module`,
`field`, `variant`) и накладываются друг на друга сверху вниз. Встроенные
атрибуты (`@verify`, `@repr`, `@cfg`, `@inline`, `@extern`, `@extract` и т. д.)
проверяются модулем `attr_validation.rs` и диспетчеризуются проходами
компилятора.

`meta fn`, работающая над потоком токенов элемента, получает токены через
`AstAccess` и порождает преобразованный синтаксис с помощью `quote { ... }`:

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

### Наложение и композиция {#stacking-and-composition}

Несколько атрибутов объявления накладываются в порядке объявления:

```verum
@cfg(feature = "telemetry")
@verify(formal)
@inline
public fn compute(x: Int) -> Int {
    x * x + 1
}
```

Совместимость с целевым элементом (`W0401`, а также жёсткая ошибка для `@repr`
на функциях), конфликтующие пары (`W0402`) и неповторяемые дубликаты (`W0403`)
проверяются по всему стеку атрибутов.

## Функциоподобные макросы {#function-like-macros}

Функциоподобные вызовы используют префикс `@` с круглыми, квадратными или
фигурными скобками (`grammar/verum.ebnf` `meta_call`):

```ebnf
meta_call      = '@' , path , meta_call_args ;
meta_call_args = '(' , [ argument_list ] , ')'
               | '[' , token_tree , ']'
               | '{' , token_tree , '}' ;
```

В позиции выражения компилятор проверяет каждый вызов `@name(...)` по реестру
`verum_ast::meta_fn::REGISTRY`:

- Встроенные метафункции позиции выражения (`@const`, `@cfg`, `@stringify`,
  `@concat`, `@abs`, `@max`, `@intrinsic`, `@vbc` и др.) перечислены в
  [Справочник → Метафункции](/ru/docs/reference/meta-functions).
- Неизвестный вызов `@name(...)` завершает компиляцию с **`E0410`** (жёсткая
  ошибка; он никогда не типизируется молча как `Unit`).
- Вызов объявленного пользователем `meta`-макроса в позиции выражения
  завершается ошибкой **`E0441`** (с указанием имени макроса); раскрытие
  макросов на уровне выражений не реализовано.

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
// Синтаксис вызова (всегда префикс @, никогда !):
let rows = @sql_query("SELECT id, name FROM users");
```

Примечание о разделителях: в парсере форма с фигурными скобками
`@name{ ... }` в позиции выражения разбирает своё содержимое как выражения
Verum, а не как произвольный внешний синтаксис (в отличие от `quote { ... }`,
который принимает сбалансированные деревья токенов). Для встраиваемых
предметно-ориентированных языков, таких как SQL, JSON или команды оболочки,
используйте [тегированные литералы](./literal-handlers) (`sql#"..."`,
`json#"..."`, `sh#"..."`).

## Декларативные макросы (правила `meta`) {#declarative-macros-meta-rules}

Декларативная форма макросов Verum использует ключевое слово `meta` (отдельного
ключевого слова `macro` нет). Авторитетная грамматика (`grammar/verum.ebnf`
`meta_def`, реализованная в `crates/verum_fast_parser/src/decl.rs::parse_meta`)
имеет вид:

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

### Форма и использование {#shape-and-usage}

```verum
type Vec3 is { x: Float, y: Float, z: Float };

public meta vec3(x: expr, y: expr, z: expr) {
    (a, b, c) => quote { Vec3 { x: $a, y: $b, z: $c } }
}

// Вызывается с префиксом @:
let origin = @vec3(0.0, 0.0, 0.0);
```

И правило логирования со встроенным `print(...)` из Verum:

```verum
public meta log_value(label: expr, value: expr) {
    (lbl, val) => quote {
        print(f"{$lbl} = {$val}")
    }
}

// Вызывается как:
@log_value("count", count);
```

:::note{title="Статус раскрытия для правил meta"}

Парсер принимает объявления `meta name(params) { pattern => expr }` и подавляет
предупреждения о неизвестном имени (`E0410`) для вызовов, соответствующих
объявлению `meta` в том же модуле. На этапе проверки типов вызов объявленного
пользователем макроса `meta` сообщает **`E0441`** (раскрытие макросов на
уровне выражений не реализовано); там, где требуется вычисление, используйте
обычную `fn`.

:::

### Поддерживаемые спецификаторы `meta_fragment` {#supported-metafragment-specifiers}

`grammar/verum.ebnf` определяет девять спецификаторов фрагментов для
параметров `meta` (примечание: `parse_meta_fragment` в настоящее время
сопоставляет только `TokenKind::Ident`, поэтому `type` и `pattern` — которые
лексер порождает как ключевые слова — сейчас отклоняются парсером, тогда
как остальные семь разбираются корректно):

| Спецификатор | Соответствует | Статус парсера |
|--------------|---------------|----------------|
| `expr` | Выражению | Принимается |
| `stmt` | Инструкции | Принимается |
| `type` | Типовому выражению | Только в грамматике (лексируется как ключевое слово) |
| `pattern` | Образцу (pattern) в `match` или связывании | Только в грамматике (лексируется как ключевое слово) |
| `ident` | Идентификатору | Принимается |
| `path` | Пути модуля или типа через точку (например, `core.io.print`) | Принимается |
| `tt` | Любому сбалансированному дереву токенов | Принимается |
| `item` | Объявлению элемента верхнего уровня | Принимается |
| `block` | Блоку `{ ... }` | Принимается |

Имена фрагментов в стиле Rust (`ty`, `pat`, `literal`, `meta`) **не** являются
допустимыми спецификаторами фрагментов в Verum.

## Выбор подходящей формы {#choosing-the-right-form}

Выбирайте самый узкий механизм, решающий задачу:

1. **Обычная `fn` или обобщённая функция** — всегда, когда достаточно
   абстракции времени выполнения или встраивания (нулевая сложность во время
   компиляции).
2. **`@derive(...)`** — когда реализация протокола механически следует из полей
   типа (`Clone`, `PartialEq`, `Eq`, `Hash`, `Ord`, `Default`).
3. **Тегированный литерал (`sql#"..."`, `rx#"..."`, `json#"..."`, `sh#"..."`)** —
   когда требуется проверка встраиваемого предметного синтаксиса во время
   компиляции.
4. **Декларативное правило `meta`** — чистое синтаксическое переписывание над
   девятью категориями `meta_fragment`.
5. **`meta fn` с `quote { ... }`** — общая генерация кода во время компиляции,
   сочетающая рефлексию (`TypeInfo`), диагностику (`CompileDiag`) и ресурсы
   проекта (`BuildAssets`).

## Обработка ошибок внутри метафункций {#error-handling-inside-meta-functions}

Выдавайте диагностику через `CompileDiag` с диапазонами `MetaSpan` (из
`Hygiene.call_site()`, `Hygiene.def_site()` или `MetaSpan.call_site()`):

```verum
CompileDiag.emit_error("can only derive for record types", Hygiene.call_site());
CompileDiag.emit_warning("deprecated macro form", Hygiene.call_site());
CompileDiag.emit_note("consider using an explicit implement block", Hygiene.call_site());
return TokenStream.empty();
```

У `CompileDiag` нет метода `abort`: выдайте ошибку и верните
`TokenStream.empty()`, чтобы компилятор мог сообщить о нескольких
диагностических сообщениях за одну сборку.

## Интеграция с метасистемой контекстов {#integration-with-the-meta-context-system}

Каждая `meta fn` объявляет необходимые возможности времени компиляции через
`using [...]` из четырнадцати контекстов в `core.meta.contexts`:

| Задача | Рекомендуемые контексты |
|--------|-------------------------|
| Простой derive | `[TypeInfo, AstAccess]` или `MetaCore` |
| Derive с диагностикой и свежими именами | `[TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaCore`) |
| Генерация с учётом проекта | `[AstAccess, ProjectInfo, CompileDiag]` |
| Обработчик литерала | `[AstAccess, CompileDiag]` |
| Генерация кода по схеме | `[BuildAssets, TypeInfo, Schema, CompileDiag]` |
| Многоэтапный генератор | `[StageInfo, TypeInfo, AstAccess, CompileDiag, Hygiene]` (`MetaStaged`) |

Использование встроенной метафункции без объявления требуемого ей контекста
приводит к ошибке **`M201`** (`MissingContext`). Полные API контекстов см. в
**[stdlib → meta](/ru/docs/stdlib/meta)**.

## См. также {#see-also}

- **[Модель компиляции](./compilation-model)** — многопроходная регистрация и
  правила песочницы.
- **[Квазицитирование и гигиена](./quote-and-hygiene)** — `quote { ... }`,
  `QuoteBuilder` и гигиена.
- **[API потоков токенов](./token-api)** — `TokenStream`, `Token`, `MetaSpan` и
  `core.meta.reflection`.
- **[Derive-макросы](./derives)** — каталог поставляемых derive-макросов.
- **[Диагностика](./error-codes)** — коды `M0xx`–`M6xx` и
  `E0410`/`E0441`–`E0446`.
