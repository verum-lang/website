---
title: Pisanie makra derive
description: "Niewielka funkcja `meta fn` generująca implementację protokołu."
locale: "pl"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/pl/docs/cookbook/write-a-derive"
---

# Pisanie makra derive {#writing-a-derive}

Zbudujemy `@derive(DisplayAll)` — implementację `Display`, która
wypisuje każde pole rekordu.

### Makro {#the-macro}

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

**`public meta fn`** oznacza funkcję czasu kompilacji bezpośrednio —
żaden dodatkowy atrybut deklaracji makra nie jest wymagany.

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
- `$[for x in iter { … }]` — powtórzenie.
- `$[if cond { … }]` — warunek.
- `lift(v)` — konwersja wartości czasu kompilacji (`Text`, `Int` itd.) na
  token możliwy do wklejenia.

### Debugowanie rozwijania makr {#debugging-the-expansion}

Nie ma polecenia `verum expand-macros` ani samodzielnego zrzutu rozwinięć
makr. Korzystaj z diagnostyki kompilatora (`CompileDiag`) oraz sprawdzaj
zachowanie wynikowej deklaracji za pomocą `verum check` i `verum run`.

### Bardziej użyteczny przykład — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Teraz `@derive(Getters) type Point is { x: Float, y: Float };` otrzymuje
za darmo metody `.x()` i `.y()`.

### Testowanie makra derive {#testing-a-derive}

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
