---
title: Ein Derive schreiben
description: Eine kleine `meta fn`, die eine Protokollimplementierung generiert.
locale: "de"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/de/docs/cookbook/write-a-derive"
---

# Ein Derive schreiben {#writing-a-derive}

Wir entwickeln `@derive(DisplayAll)` — eine `Display`-Implementierung, die jedes
Feld eines Records ausgibt.

### Das Makro {#the-macro}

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

### Verwendung {#using-it}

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

### Funktionsweise {#how-it-works}

**`public meta fn`** kennzeichnet direkt eine Kompilierzeit-Funktion — ein
zusätzliches Makro-Deklarationsattribut ist nicht erforderlich.

**`using [TypeInfo, AstAccess, CompileDiag]`** deklariert die drei
vom Compiler bereitgestellten Capability-Kontexte:

- `TypeInfo`: Name und Felder des Typs auslesen.
- `AstAccess`: die generierten Tokens mit `quote` aufbauen.
- `CompileDiag`: Kompilierzeit-Diagnosen ausgeben (`emit_warning(message, span)`,
  `emit_error(message, span)`, `emit_note(message, span)`,
  `emit_help(message, span)`), unter Übergabe eines `MetaSpan` wie
  `MetaSpan.call_site()` oder `field.span`.

**`TypeInfo.fields_of<T>()`** gibt `List<FieldInfo>` zurück — jeder
Eintrag besitzt `.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`,
`.is_mutable`, `.attributes`, `.doc` und `.span`.

**`quote { … }`** arbeitet hygienisch. Interpolationsformen:

- `${expr}` — fügt das Ergebnis von `expr` (einen `TokenStream`) ein.
- `$var` — Kurzform für `${var}`.
- `$[for x in iter { … }]` — Wiederholung.
- `$[if cond { … }]` — Bedingung.
- `lift(v)` — wandelt einen Kompilierzeit-Wert (`Text`, `Int` usw.) in ein
  einfügbares Token um.

### Debuggen der Expansion {#debugging-the-expansion}

Es gibt keinen Befehl `verum expand-macros` und keinen eigenständigen Dump
der Makro-Expansion. Nutzen Sie stattdessen die Compiler-Diagnosen
(`CompileDiag`) und prüfen Sie das resultierende Deklarationsverhalten mit
`verum check` und `verum run`.

### Ein nützlicheres Beispiel — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Damit erhält `@derive(Getters) type Point is { x: Float, y: Float };` die
Methoden `.x()` und `.y()` automatisch.

### Ein Derive testen {#testing-a-derive}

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

### Best Practices für Derives {#best-practices-for-derives}

- **Minimale Capability-Menge verwenden**. Die meisten Derives benötigen
  `[TypeInfo, AstAccess]`; fügen Sie `CompileDiag` hinzu, wenn Sie Warnungen
  oder Fehler brauchen, und `MacroState` für das Caching über Aufrufe hinweg.
- **Klare Diagnosen bei Fehlgebrauch ausgeben**. Ein Derive, das stillschweigend
  fehlerhaften Code erzeugt, kostet später Stunden beim Debuggen.
- **`quote` verwenden — keinen Verum-Quellcode über Strings zusammenbauen**.
  Das Quote-System kümmert sich um die Makrohygiene, Strings nicht.
- **`lift(value)` gegenüber String-Interpolation (`f"..."`) im Quote bevorzugen**.
  Das ist sauberer und bewahrt die `MetaSpan`-Herkunft.

### Siehe auch {#see-also}

- **[Sprache → Metaprogrammierung](/de/docs/language/meta/overview)**
- **[meta](/de/docs/stdlib/meta)** — Kontexte, Reflexion, `MetaSpan`, `TokenStream`.
