---
title: Написання derive
description: Невелика `meta fn`, що генерує реалізацію протоколу.
locale: "uk"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/uk/docs/cookbook/write-a-derive"
---

# Написання derive {#writing-a-derive}

Ми створимо `@derive(DisplayAll)` — реалізацію `Display`, яка виводить кожне
поле запису.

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

### Використання {#using-it}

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

### Як це працює {#how-it-works}

**`public meta fn`** позначає функцію етапу компіляції безпосередньо —
жоден додатковий атрибут оголошення макросу не потрібен.

**`using [TypeInfo, AstAccess, CompileDiag]`** оголошує три
контексти можливостей, які надає компілятор і які нам потрібні:

- `TypeInfo`: читання імені та полів типу.
- `AstAccess`: побудова згенерованих токенів за допомогою `quote`.
- `CompileDiag`: видача діагностики етапу компіляції (`emit_warning(message, span)`,
  `emit_error(message, span)`, `emit_note(message, span)`, `emit_help(message, span)`),
  із передаванням `MetaSpan`, як-от `MetaSpan.call_site()` або `field.span`.

**`TypeInfo.fields_of<T>()`** повертає `List<FieldInfo>` — кожен
елемент містить `.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`,
`.is_mutable`, `.attributes`, `.doc` і `.span`.

**`quote { … }`** є гігієнічним. Форми інтерполяції:

- `${expr}` — підставити результат `expr` (`TokenStream`).
- `$var` — скорочений запис для `${var}`.
- `$[for x in iter { … }]` — повторення.
- `$[if cond { … }]` — умова.
- `lift(v)` — перетворити значення етапу компіляції (`Text`, `Int` тощо) на
  токен, придатний для підстановки.

### Налагодження розгортання {#debugging-the-expansion}

Команди `verum expand-macros` чи окремого дампу розгортання макросів немає.
Використовуйте діагностику компілятора (`CompileDiag`) та перевіряйте
поведінку отриманого оголошення за допомогою `verum check` і `verum run`.

### Корисніший приклад — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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
        assert_eq(f"{p}", "Pair {a: 1, b: 2}");
    }
}
```

### Найкращі практики для derive {#best-practices-for-derives}

- **Використовуйте мінімальний набір можливостей**. Більшості derive достатньо
  `[TypeInfo, AstAccess]`; додайте `CompileDiag`, якщо потрібні попередження
  або помилки; `MacroState` — для кешування між викликами.
- **Видавайте зрозумілу діагностику в разі неправильного використання**. Derive,
  який мовчки генерує хибний код, обернеться годиною налагодження в майбутньому.
- **Використовуйте `quote` — не конкатенуйте вихідний код Verum як рядки**.
  Система quote забезпечує гігієнічність, на відміну від рядків.
- **Надавайте перевагу `lift(value)` замість рядкової інтерполяції (`f"..."`) усередині quote**.
  Так чистіше, і походження `MetaSpan` зберігається коректно.

### Дивіться також {#see-also}

- **[Мова → метапрограмування](/uk/docs/language/meta/overview)**
- **[meta](/uk/docs/stdlib/meta)** — контексти, рефлексія, `MetaSpan`, `TokenStream`.
