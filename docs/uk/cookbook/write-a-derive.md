---
title: Написання derive
description: Невелика `meta fn`, що генерує реалізацію протоколу.
locale: "uk"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "4ef4f7d40ac1dc0e"
slug: "/uk/docs/cookbook/write-a-derive"
---

# Написання derive {#writing-a-derive}

Ми створимо `@derive(DisplayAll)` — реалізацію Display, яка виводить кожне
поле запису.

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

### Використання {#using-it}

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

### Як це працює {#how-it-works}

**`using [TypeInfo, AstAccess, CompileDiag]`** оголошує три
контексти можливостей, які нам потрібні:

- `TypeInfo`: читання імені та полів типу.
- `AstAccess`: побудова згенерованих токенів за допомогою `quote`.
- `CompileDiag`: видача попереджень у разі неправильного застосування derive.

**`TypeInfo.fields_of<T>()`** повертає `List<FieldInfo>` — кожен
елемент містить `.name`, `.type_name`, `.type_kind`, `.visibility` тощо.

**`quote { … }`** є гігієнічним. Форми інтерполяції:

- `${expr}` — підставити результат `expr` (`TokenStream`).
- `$var` — скорочений запис для `${var}`.
- `$[for x in iter { … }]` — повторення.
- `$[if cond { … }]` — умова.
- `lift(v)` — перетворити значення часу виконання (`Text`, `Int` тощо) на
  токен, придатний для підстановки.

### Налагодження розгортання {#debugging-the-expansion}

Команди `verum expand-macros` чи окремого дампу розгортання макросів немає.
Використовуйте діагностику компілятора та перевіряйте поведінку отриманого
оголошення за допомогою `verum check` і `verum run`.

### Корисніший приклад — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Тепер `@derive(Getters) type Point is { x: Float, y: Float };` автоматично
отримує методи `.x()` і `.y()`.

### Тестування derive {#testing-a-derive}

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

### Найкращі практики для derive {#best-practices-for-derives}

- **Використовуйте мінімальний набір можливостей**. Більшості derive достатньо
  `[TypeInfo, AstAccess]`; додайте `CompileDiag`, якщо потрібні попередження;
  `MacroState` — для кешування між викликами.
- **Видавайте зрозумілу діагностику в разі неправильного використання**. Derive,
  який мовчки генерує хибний код, обернеться годиною налагодження в майбутньому.
- **Використовуйте `quote` — не конкатенуйте вихідний код Verum як рядки**.
  Система quote забезпечує гігієнічність, на відміну від рядків.
- **Надавайте перевагу `lift(value)` замість `format!` усередині quote**. Так чистіше,
  і діапазони коду (spans) зберігаються коректно.

### Дивіться також {#see-also}

- **[Мова → метапрограмування](/uk/docs/language/meta/overview)**
- **[meta](/uk/docs/stdlib/meta)** — контексти, рефлексія, TokenStream.
