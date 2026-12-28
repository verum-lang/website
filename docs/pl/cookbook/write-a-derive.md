---
title: Pisanie makra derive
description: "Niewielka funkcja meta fn generująca implementację protokołu."
locale: "pl"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/pl/docs/cookbook/write-a-derive"
---

# Pisanie makra derive {#writing-a-derive}

Zbudujemy `@derive(DisplayAll)` — implementację `Display`, która
wypisuje każde pole rekordu.

### Makro {#the-macro}

:::note{title="Obecny status rozwijania derywacji definiowanych przez użytkownika"}
Rejestrowanie własnej procedury obsługi derive używa `@derive_macro("Name")` na `meta fn`.
Na zwykłej ścieżce kompilacji obecnie `@derive(...)` przekazuje obsługę do wbudowanych
derywacji (`Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, `MysqlTypedRow`,
`Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`,
`ShellRender`, `Command`), natomiast własne procedury obsługi `@derive_macro`
definiowane przez użytkownika są rejestrowane w `MetaRegistry` i zgłaszają `W0507`,
gdy pozostają niezastosowane. Zobacz [Język → Meta → Derywacje](/pl/docs/language/meta/derives).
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

    // Oblicz instrukcje formatowania pól w metakodzie: `$[for ...]`
    // iteruje po prostym identyfikatorze powiązanym z listą/krotką, a warunki
    // wykonują się w metakodzie przed wklejeniem do `quote { ... }`.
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

### Użycie {#using-it}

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

### Jak to działa {#how-it-works}

**`@derive_macro("DisplayAll")` + `public meta fn`** rejestruje funkcję
obsługi derive czasu kompilacji pod nazwą w `MetaRegistry` (wklejanie nazw
typu `Text` w pozycje typów lub pól używa `Token.ident(...)`, aby emitować
tokeny identyfikatorów zamiast literałów napisowych).

**`using [TypeInfo, AstAccess, CompileDiag]`** deklaruje trzy konteksty
możliwości dostarczane przez kompilator, których potrzebujemy:

- `TypeInfo`: odczyt nazwy typu oraz jego pól.
- `AstAccess`: budowanie wygenerowanych tokenów za pomocą `quote`.
- `CompileDiag`: emitowanie diagnostyki czasu kompilacji (`emit_warning(message, span)`,
  `emit_error(message, span)`, `emit_note(message, span)`, `emit_help(message, span)`),
  przekazując `MetaSpan`, taki jak `MetaSpan.call_site()` lub `field.span`.

**`TypeInfo.fields_of<T>()`** zwraca `List<FieldInfo>` — każdy element
posiada `.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`,
`.is_mutable`, `.attributes`, `.doc` oraz `.span`.

**`quote { … }`** jest higieniczne. Formy interpolacji:

- `${expr}` — wklejenie wyniku wyrażenia `expr` (typu `TokenStream`).
- `$var` — skrót dla `${var}`.
- `$[for x in list { … }]` — powtórzenie po prostym identyfikatorze powiązanym z listą, tablicą lub krotką (warunki i przekształcenia obliczaj w metakodzie przed wklejeniem).
- `lift(v)` — konwersja wartości czasu kompilacji (`Text`, `Int` itd.) na
  token możliwy do wklejenia.

### Debugowanie rozwijania makr {#debugging-the-expansion}

Nie ma polecenia `verum expand-macros` ani samodzielnego zrzutu rozwinięć
makr. Korzystaj z diagnostyki kompilatora (`CompileDiag`) oraz sprawdzaj
zachowanie wynikowej deklaracji za pomocą `verum check` i `verum run`.

### Bardziej użyteczny przykład — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Teraz `@derive(Getters) type Point is { x: Float, y: Float };` ilustruje
wygenerowany wzorzec akcesorów `.x()` oraz `.y()`.

### Testowanie makra derive {#testing-a-derive}

`verum test` wyszukuje funkcje najwyższego poziomu `@test` w plikach `.vr`
w katalogu `tests/` (a nie wbudowane `@cfg(test) module tests` wewnątrz `src/`).
Umieść testy derive w `tests/derives_test.vr`:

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

### Dobre praktyki dla makr derive {#best-practices-for-derives}

- **Używaj minimalnego zestawu możliwości**. Większość makr derive
  potrzebuje jedynie `[TypeInfo, AstAccess]`; dodaj `CompileDiag`, jeśli
  potrzebujesz ostrzeżeń lub błędów; `MacroState` do cachowania między wywołaniami.
- **Emituj czytelne komunikaty diagnostyczne przy błędnym użyciu**. Makro
  derive, które po cichu generuje zły kod, to przyszła godzina debugowania.
- **Używaj `quote` — nie sklejaj kodu źródłowego Verum z napisów**. System
  `quote` dba o higienę; napisy jej nie zapewniają.
- **Preferuj `lift(value)` zamiast interpolacji napisów (`f"..."`) do wnętrza
  `quote`**. Jest to czytelniejsze i zachowuje pochodzenie `MetaSpan`.

### Zobacz także {#see-also}

- **[Język → metaprogramowanie](/pl/docs/language/meta/overview)**
- **[meta](/pl/docs/stdlib/meta)** — konteksty, refleksja, `MetaSpan`, `TokenStream`.
