---
title: Написание derive-макроса
description: "Небольшая `meta fn`, генерирующая реализацию протокола."
locale: "ru"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/ru/docs/cookbook/write-a-derive"
---

# Написание derive-макроса {#writing-a-derive}

Мы создадим `@derive(DisplayAll)` — реализацию `Display`, которая выводит каждое
поле записи.

### Макрос {#the-macro}

`src/derives.vr`:

```verum
mount core.meta.*;

public meta fn derive_display_all<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_warning(
            f"DisplayAll has nothing to display for unit type {name}",
            MetaSpan.call_site(),
        );
    }

    quote {
        implement Display for ${name} {
            fn fmt(&self, f: &mut Formatter) -> FmtResult {
                f.write_str(&f"${lift(name)} {{")?;
                $[for (i, field) in fields.iter().enumerate() {
                    $[if i > 0 {
                        f.write_str(&", ")?;
                    }]
                    f.write_str(&${lift(field.name.clone())})?;
                    f.write_str(&": ")?;
                    self.${field.name}.fmt(f)?;
                }]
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

**`public meta fn`** напрямую помечает функцию времени компиляции —
дополнительный атрибут объявления макроса не требуется.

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
- `$[for x in iter { … }]` — повторение.
- `$[if cond { … }]` — условие.
- `lift(v)` — преобразование значения времени компиляции (`Text`, `Int` и т. д.) в
  подставляемый токен.

### Отладка раскрытия {#debugging-the-expansion}

Команды `verum expand-macros` или отдельного дампа раскрытия макросов не существует.
Используйте диагностику компилятора (`CompileDiag`) и проверяйте поведение итогового объявления с помощью
`verum check` и `verum run`.

### Более полезный пример — `@derive(Getters)` {#a-more-useful-example-derive-getters}

```verum
mount core.meta.*;

public meta fn derive_getters<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    let getters: List<TokenStream> = fields.iter().map(|f| {
        quote {
            public fn ${f.name}(&self) -> ${f.type_name} {
                self.${f.name}.clone()
            }
        }
    }).collect();

    quote {
        implement ${name} {
            $[for g in getters { ${g} }]
        }
    }
}
```

Теперь `@derive(Getters) type Point is { x: Float, y: Float };` автоматически получает
методы `.x()` и `.y()`.

### Тестирование derive-макроса {#testing-a-derive}

```verum
@cfg(test)
module tests {
    @derive(DisplayAll)
    type Pair is { a: Int, b: Int };

    @test
    fn renders_pair() {
        let p = Pair { a: 1, b: 2 };
        assert_eq(f"{p}", "Pair {a: 1, b: 2}");
    }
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
