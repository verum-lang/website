---
title: Написание derive-макроса
description: "Небольшая `meta fn`, генерирующая реализацию протокола."
locale: "ru"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "4ef4f7d40ac1dc0e"
slug: "/ru/docs/cookbook/write-a-derive"
---

# Написание derive-макроса {#writing-a-derive}

Мы создадим `@derive(DisplayAll)` — реализацию Display, которая выводит каждое
поле записи.

### Макрос {#the-macro}

`src/derives.vr`:

```verum
mount core.meta.*;

@meta_macro
public meta fn derive_display_all<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_warning(
            Span.call_site(),
            &f"DisplayAll has nothing to display for unit type {name}",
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
mount .self.derives.derive_display_all;

@derive(DisplayAll)
type User is { id: Int, name: Text, email: Text };

fn main() {
    let u = User { id: 42, name: "Alice".to_string(), email: "a@b.c".to_string() };
    println(&f"{u}");
    // => User {id: 42, name: Alice, email: a@b.c}
}
```

### Как это работает {#how-it-works}

**`using [TypeInfo, AstAccess, CompileDiag]`** объявляет три
контекста возможностей, которые нам понадобятся:

- `TypeInfo`: чтение имени и полей типа.
- `AstAccess`: построение генерируемых токенов с помощью `quote`.
- `CompileDiag`: выдача предупреждений при некорректном применении derive.

**`TypeInfo.fields_of<T>()`** возвращает `List<FieldInfo>` — каждый
элемент содержит `.name`, `.type_name`, `.type_kind`, `.visibility` и т. д.

**`quote { … }`** является гигиеническим. Формы интерполяции:

- `${expr}` — подстановка результата `expr` (`TokenStream`).
- `$var` — сокращение для `${var}`.
- `$[for x in iter { … }]` — повторение.
- `$[if cond { … }]` — условие.
- `lift(v)` — преобразование значения времени выполнения (`Text`, `Int` и т. д.) в
  подставляемый токен.

### Отладка раскрытия {#debugging-the-expansion}

Команды `verum expand-macros` или отдельного дампа раскрытия макросов не существует.
Используйте диагностику компилятора и проверяйте поведение итогового объявления с помощью
`verum check` и `verum run`.

### Более полезный пример — `@derive(Getters)` {#a-more-useful-example-derive-getters}

```verum
@meta_macro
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
        assert_eq(f"{p}", "Pair {a: 1, b: 2}".to_string());
    }
}
```

### Рекомендации по написанию derive-макросов {#best-practices-for-derives}

- **Используйте минимальный набор возможностей**. Большинству derive-макросов достаточно
  `[TypeInfo, AstAccess]`; добавляйте `CompileDiag`, если нужны предупреждения;
  `MacroState` — для кэширования между вызовами.
- **Выдавайте понятную диагностику при неправильном использовании**. Derive-макрос, который
  молча порождает неверный код, обернётся часами отладки в будущем.
- **Используйте `quote` — не склеивайте исходный код Verum как строки**. Система `quote`
  обеспечивает гигиену, а строки — нет.
- **Предпочитайте `lift(value)` вместо `format!` внутри quote**. Так чище,
  и сохраняются корректные диапазоны (spans).

### См. также {#see-also}

- **[Язык → метапрограммирование](/ru/docs/language/meta/overview)**
- **[meta](/ru/docs/stdlib/meta)** — контексты, рефлексия, TokenStream.
