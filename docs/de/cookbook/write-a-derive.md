---
title: Ein Derive schreiben
description: Eine kleine meta fn, die eine Protokollimplementierung generiert.
locale: "de"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/de/docs/cookbook/write-a-derive"
---

# Ein Derive schreiben {#writing-a-derive}

Wir entwickeln `@derive(DisplayAll)` — eine `Display`-Implementierung, die jedes
Feld eines Records ausgibt.

### Das Makro {#the-macro}

:::note{title="Aktueller Expansionsstatus für benutzerdefinierte Derives"}
Die Registrierung eines benutzerdefinierten Derive-Handlers verwendet `@derive_macro("Name")` auf einer `meta fn`.
Auf dem gewöhnlichen Kompilierungspfad delegiert `@derive(...)` heute an integrierte Derives (`Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, `MysqlTypedRow`, `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`, `ShellRender`, `Command`), während benutzerdefinierte `@derive_macro`-Handler in `MetaRegistry` registriert werden und `W0507` erzeugen, wenn sie nicht angewendet werden. Siehe
[Sprache → Meta → Derives](/de/docs/language/meta/derives).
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

    // Formatierungsanweisungen pro Feld im Meta-Code berechnen: `$[for ...]`
    // iteriert über einen reinen Bezeichner, der an eine Liste/ein Tupel gebunden ist,
    // und Bedingungen laufen vor dem Splicen in `quote { ... }` im Meta-Code.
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

**`@derive_macro("DisplayAll")` + `public meta fn`** registriert den
Kompilierzeit-Derive-Handler namentlich in `MetaRegistry` (das Splicen von
`Text`-Namen in Typ- oder Feldpositionen nutzt `Token.ident(...)`, sodass
Bezeichner-Tokens statt String-Literalen ausgegeben werden).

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
- `$[for x in list { … }]` — Wiederholung über einen reinen Bezeichner, der an eine Liste, ein Array oder ein Tupel gebunden ist (berechnen Sie Bedingungen und Transformationen vor dem Splicen im Meta-Code).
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

Damit veranschaulicht `@derive(Getters) type Point is { x: Float, y: Float };`
das generierte Zugriffsmuster für `.x()` und `.y()`.

### Ein Derive testen {#testing-a-derive}

`verum test` erkennt Top-Level-`@test`-Funktionen in `.vr`-Dateien unter
`tests/` (nicht Inline-`@cfg(test) module tests` innerhalb von `src/`). Legen
Sie Derive-Tests in `tests/derives_test.vr` ab:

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
