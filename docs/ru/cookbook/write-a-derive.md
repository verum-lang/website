---
title: Написание derive-макроса
description: "Небольшая meta fn, генерирующая реализацию протокола."
locale: "ru"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/ru/docs/cookbook/write-a-derive"
---

# Написание derive-макроса {#writing-a-derive}

Мы создадим `@derive(DisplayAll)` — реализацию `Display`, которая выводит каждое
поле записи.

### Макрос {#the-macro}

:::note{title="Текущий статус раскрытия пользовательских derive-макросов"}
Для регистрации пользовательского обработчика derive на `meta fn` используется
атрибут `@derive_macro("Name")`. На обычном пути компиляции сегодня `@derive(...)`
передаёт управление встроенным derive-макросам (`Clone`, `PartialEq`, `Eq`,
`Hash`, `TypedRow`, `MysqlTypedRow`, `Debug`, `Default`, `Serialize`,
`Deserialize`, `Display`, `Error`, `Builder`, `ShellRender`, `Command`), тогда
как пользовательские
обработчики `@derive_macro` регистрируются в `MetaRegistry` и при неприменении
выдают `W0507`. См.
[Язык → Метапрограммирование → Выведенные реализации протоколов](/ru/docs/language/meta/derives).
:::

`src/derives.vr`:

```verum
mount core.base.fmt.{FormatError, Formatter};
mount core.meta.*;
mount core.meta.contexts.{AstAccess, CompileDiag, TypeInfo};
mount core.meta.token.Token;

@derive_macro("DisplayAll")
public meta fn derive_display_all<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag]
{
    let name_text = TypeInfo.name_of<T>();
    let name_ident = Token.ident(name_text.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_warning(
            f"DisplayAll has nothing to display for unit type {name_text}",
            MetaSpan.call_site(),
        );
    }

    // Вычисляем операторы форматирования для каждого поля в метакоде: `$[for ...]`
    // перебирает простой идентификатор, привязанный к списку или кортежу, а условные
    // выражения выполняются в метакоде перед подстановкой в `quote { ... }`.
    let mut field_stmts: List<TokenStream> = List.new();
    let mut i = 0;
    for field in fields.iter() {
        let fname = Token.ident(field.name.clone());
        let label = if i > 0 { f", {field.name}: " } else { f"{field.name}: " };
        field_stmts.push(quote {
            f.write_str(&${lift(label)})?;
            self.$fname.fmt(f)?;
        });
        i += 1;
    }

    quote {
        implement Display for $name_ident {
            fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
                f.write_str(&${lift(name_text.clone())})?;
                f.write_str(&" {")?;
                $[for stmt in field_stmts { ${stmt} }]
                f.write_str(&"}")?;
                Result.Ok(())
            }
        }
    }
}
```

### Использование {#using-it}

```verum
mount self.derives.derive_display_all;

@derive(DisplayAll)
type User is { id: Int, name: Text, email: Text };

fn main() {
    let u = User { id: 42, name: "Alice", email: "a@b.c" };
    print(f"{u}");
    // => User {id: 42, name: Alice, email: a@b.c}
}
```

### Как это работает {#how-it-works}

**`@derive_macro("DisplayAll")` + `public meta fn`** регистрирует обработчик
derive времени компиляции по имени в `MetaRegistry` (подстановка имён типа
`Text` в позиции типа или поля использует `Token.ident(...)`, чтобы порождать
токены идентификаторов вместо строковых литералов).

**`using [TypeInfo, AstAccess, CompileDiag]`** объявляет три
контекста возможностей, предоставляемых компилятором:

- `TypeInfo`: чтение имени и полей типа.
- `AstAccess`: построение генерируемых токенов с помощью `quote`.
- `CompileDiag`: выдача диагностических сообщений времени компиляции
  (`emit_warning(message, span)`, `emit_error(message, span)`,
  `emit_note(message, span)`, `emit_help(message, span)`) с передачей
  `MetaSpan`, такого как `MetaSpan.call_site()` или `field.span`.

**`TypeInfo.fields_of<T>()`** возвращает `List<FieldInfo>` — каждый
элемент содержит `.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`,
`.is_mutable`, `.attributes`, `.doc` и `.span`.

**`quote { … }`** является гигиеническим. Формы интерполяции:

- `${expr}` — подстановка результата `expr` (`TokenStream`).
- `$var` — сокращение для `${var}`.
- `$[for x in list { … }]` — повторение по простому идентификатору, привязанному к списку, массиву или кортежу (вычисляйте условия и преобразования в метакоде до подстановки).
- `lift(v)` — преобразование значения времени компиляции (`Text`, `Int` и т. д.) в
  подставляемый токен.

### Отладка раскрытия {#debugging-the-expansion}

Команды `verum expand-macros` или отдельного дампа раскрытия макросов не существует.
Используйте диагностику компилятора (`CompileDiag`) и проверяйте поведение итогового объявления с помощью
`verum check` и `verum run`.

### Более полезный пример — `@derive(Getters)` {#a-more-useful-example-derive-getters}

```verum
mount core.meta.*;
mount core.meta.contexts.{AstAccess, TypeInfo};
mount core.meta.token.Token;

@derive_macro("Getters")
public meta fn derive_getters<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name_ident = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();

    let getters: List<TokenStream> = fields.iter().map(|f| {
        let fname = Token.ident(f.name.clone());
        let ftype = Token.ident(f.type_name.clone());
        quote {
            public fn $fname(&self) -> $ftype {
                self.$fname.clone()
            }
        }
    }).collect();

    quote {
        implement $name_ident {
            $[for g in getters { ${g} }]
        }
    }
}
```

Теперь `@derive(Getters) type Point is { x: Float, y: Float };` иллюстрирует
шаблон генерации методов доступа `.x()` и `.y()`.

### Тестирование derive-макроса {#testing-a-derive}

`verum test` обнаруживает функции верхнего уровня с атрибутом `@test` в
файлах `.vr` в каталоге `tests/` (а не во встроенных модулях `@cfg(test) module tests`
внутри `src/`). Поместите тесты derive-макросов в `tests/derives_test.vr`:

```verum
// tests/derives_test.vr
@derive(Debug, Clone, PartialEq)
type Pair is { a: Int, b: Int };

@test
fn derives_clone_and_eq() {
    let p = Pair { a: 1, b: 2 };
    assert_eq(p.clone(), Pair { a: 1, b: 2 });
}
```

### Рекомендации по написанию derive-макросов {#best-practices-for-derives}

- **Используйте минимальный набор возможностей**. Большинству derive-макросов достаточно
  `[TypeInfo, AstAccess]`; добавляйте `CompileDiag`, если нужны предупреждения или
  ошибки; `MacroState` — для кэширования между вызовами.
- **Выдавайте понятную диагностику при неправильном использовании**. Derive-макрос, который
  молча порождает неверный код, обернётся часами отладки в будущем.
- **Используйте `quote` — не склеивайте исходный код Verum как строки**. Система `quote`
  обеспечивает гигиену, а строки — нет.
- **Предпочитайте `lift(value)` вместо строковой интерполяции (`f"..."`) внутри quote**.
  Так чище, и сохраняется происхождение `MetaSpan`.

### См. также {#see-also}

- **[Язык → метапрограммирование](/ru/docs/language/meta/overview)**
- **[meta](/ru/docs/stdlib/meta)** — контексты, рефлексия, `MetaSpan`, `TokenStream`.
