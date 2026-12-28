---
title: Написання derive
description: Невелика meta fn, що генерує реалізацію протоколу.
locale: "uk"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/uk/docs/cookbook/write-a-derive"
---

# Написання derive {#writing-a-derive}

Ми створимо `@derive(DisplayAll)` — реалізацію `Display`, яка виводить кожне
поле запису.

### Макрос {#the-macro}

:::note{title="Поточний стан розгортання для користувацьких виведень"}
Реєстрація власного обробника виведення використовує `@derive_macro("Name")` на `meta fn`.
На звичайному шляху компіляції сьогодні `@derive(...)` перенаправляється на вбудовані
виведення (`Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, `MysqlTypedRow`,
`Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`,
`ShellRender`, `Command`), тоді як користувацькі обробники `@derive_macro`
реєструються в `MetaRegistry` і видають `W0507`, коли залишаються незастосованими. Див.
[Мова → Метапрограмування → Виведення](/uk/docs/language/meta/derives).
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

    // Обчислюємо інструкції форматування для кожного поля в метакоді: `$[for ...]`
    // ітерує по голому ідентифікатору, зв'язаному зі списком/кортежем, а умовні
    // перевірки виконуються в метакоді перед підстановкою в `quote { ... }`.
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

**`@derive_macro("DisplayAll")` + `public meta fn`** реєструє обробник
виведення етапу компіляції за іменем у `MetaRegistry` (підстановка імен `Text`
у позиції типу або поля використовує `Token.ident(...)`, щоб видавати
токени-ідентифікатори замість рядкових літералів).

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
- `$[for x in list { … }]` — повторення по голому ідентифікатору, зв'язаному зі списком, масивом або кортежем (умовні перевірки й перетворення виконуйте в метакоді перед підстановкою).
- `lift(v)` — перетворити значення етапу компіляції (`Text`, `Int` тощо) на
  токен, придатний для підстановки.

### Налагодження розгортання {#debugging-the-expansion}

Команди `verum expand-macros` чи окремого дампу розгортання макросів немає.
Використовуйте діагностику компілятора (`CompileDiag`) та перевіряйте
поведінку отриманого оголошення за допомогою `verum check` і `verum run`.

### Корисніший приклад — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Тепер `@derive(Getters) type Point is { x: Float, y: Float };` ілюструє
патерн згенерованих аксесорів `.x()` і `.y()`.

### Тестування derive {#testing-a-derive}

`verum test` знаходить функції верхнього рівня `@test` у файлах `.vr` у
каталозі `tests/` (а не вбудовані `@cfg(test) module tests` усередині `src/`).
Розміщуйте тести виведення в `tests/derives_test.vr`:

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
