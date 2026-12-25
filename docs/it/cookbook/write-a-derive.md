---
title: Scrivere un derive
description: "Una piccola `meta fn` che genera un'implementazione di protocollo."
locale: "it"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "4ef4f7d40ac1dc0e"
slug: "/it/docs/cookbook/write-a-derive"
---

# Scrivere un derive {#writing-a-derive}

Costruiremo `@derive(DisplayAll)` — un'implementazione di Display che stampa
ogni campo di un record.

### La macro {#the-macro}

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

### Come usarla {#using-it}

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

### Come funziona {#how-it-works}

**`using [TypeInfo, AstAccess, CompileDiag]`** dichiara i tre contesti di
capability di cui abbiamo bisogno:

- `TypeInfo`: legge il nome e i campi del tipo.
- `AstAccess`: costruisce i token generati con `quote`.
- `CompileDiag`: emette avvisi se il derive viene applicato in modo improprio.

**`TypeInfo.fields_of<T>()`** restituisce `List<FieldInfo>` — ciascuna voce
possiede `.name`, `.type_name`, `.type_kind`, `.visibility`, ecc.

**`quote { … }`** è igienico. Forme di interpolazione:

- `${expr}` — inserisce il risultato di `expr` (un `TokenStream`).
- `$var` — abbreviazione di `${var}`.
- `$[for x in iter { … }]` — ripetizione.
- `$[if cond { … }]` — condizione.
- `lift(v)` — converte un valore a runtime (`Text`, `Int`, ecc.) in un token
  inseribile tramite splicing.

### Debug dell'espansione {#debugging-the-expansion}

Non esiste un comando `verum expand-macros` né un dump autonomo
dell'espansione delle macro. Usa la diagnostica del compilatore e verifica il
comportamento delle dichiarazioni risultanti con `verum check` e `verum run`.

### Un esempio più utile — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Ora `@derive(Getters) type Point is { x: Float, y: Float };` ottiene
gratuitamente i metodi `.x()` e `.y()`.

### Testare un derive {#testing-a-derive}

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

### Buone pratiche per i derive {#best-practices-for-derives}

- **Usa il set minimo di capability**. La maggior parte dei derive necessita
  solo di `[TypeInfo, AstAccess]`; aggiungi `CompileDiag` se ti servono avvisi;
  `MacroState` per la memorizzazione nella cache tra invocazioni.
- **Emetti diagnostiche chiare in caso di uso improprio**. Un derive che
  produce silenziosamente codice errato si traduce in un'ora di debug futura.
- **Usa `quote` — non concatenare stringhe di sorgente Verum**. Il sistema
  quote gestisce l'igiene; le stringhe no.
- **Preferisci `lift(value)` rispetto a `format!` dentro `quote`**. È più
  pulito e preserva correttamente gli span.

### Vedi anche {#see-also}

- **[Linguaggio → Metaprogrammazione](/it/docs/language/meta/overview)**
- **[meta](/it/docs/stdlib/meta)** — contesti, riflessione, TokenStream.
