---
title: Scrivere un derive
description: "Una piccola meta fn che genera un'implementazione di protocollo."
locale: "it"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/it/docs/cookbook/write-a-derive"
---

# Scrivere un derive {#writing-a-derive}

Costruiremo `@derive(DisplayAll)` — un'implementazione di `Display` che stampa
ogni campo di un record.

### La macro {#the-macro}

:::note{title="Stato attuale dell'espansione per i derive definiti dall'utente"}
La registrazione di un gestore di derive personalizzato usa `@derive_macro("Name")`
su una `meta fn`. Sul percorso ordinario di compilazione attuale, `@derive(...)`
effettua il dispatch verso i derive integrati (`Clone`, `PartialEq`, `Eq`,
`Hash`, `TypedRow`, `MysqlTypedRow`, `Debug`, `Default`, `Serialize`,
`Deserialize`, `Display`, `Error`, `Builder`, `ShellRender`, `Command`), mentre
i gestori `@derive_macro` definiti dall'utente vengono registrati in
`MetaRegistry` e producono `W0507` quando non applicati. Vedi
[Linguaggio → Meta → Derive](/it/docs/language/meta/derives).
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

    // Calcola le istruzioni di formattazione per ogni campo nel codice meta: `$[for ...]`
    // itera su un identificatore semplice legato a una lista/tupla, e i costrutti condizionali
    // vengono eseguiti nel codice meta prima dello splicing in `quote { ... }`.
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

### Come usarla {#using-it}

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

### Come funziona {#how-it-works}

**`@derive_macro("DisplayAll")` + `public meta fn`** registra per nome il
gestore di derive a tempo di compilazione in `MetaRegistry` (lo splicing di
nomi `Text` in posizioni di tipo o campo usa `Token.ident(...)` affinché emettano
token identificatore anziché letterali stringa).

**`using [TypeInfo, AstAccess, CompileDiag]`** dichiara i tre contesti di
capability forniti dal compilatore di cui abbiamo bisogno:

- `TypeInfo`: legge il nome e i campi del tipo.
- `AstAccess`: costruisce i token generati con `quote`.
- `CompileDiag`: emette diagnostiche a tempo di compilazione
  (`emit_warning(message, span)`, `emit_error(message, span)`,
  `emit_note(message, span)`, `emit_help(message, span)`), passando un
  `MetaSpan` come `MetaSpan.call_site()` o `field.span`.

**`TypeInfo.fields_of<T>()`** restituisce `List<FieldInfo>` — ciascuna voce
possiede `.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`,
`.is_mutable`, `.attributes`, `.doc` e `.span`.

**`quote { … }`** è igienico. Forme di interpolazione:

- `${expr}` — inserisce il risultato di `expr` (un `TokenStream`).
- `$var` — abbreviazione di `${var}`.
- `$[for x in list { … }]` — ripetizione su un identificatore semplice legato a una lista, un array o una tupla (calcola i costrutti condizionali e le trasformazioni nel codice meta prima dello splicing).
- `lift(v)` — converte un valore a tempo di compilazione (`Text`, `Int`, ecc.)
  in un token inseribile tramite splicing.

### Debug dell'espansione {#debugging-the-expansion}

Non esiste un comando `verum expand-macros` né un dump autonomo
dell'espansione delle macro. Usa la diagnostica del compilatore (`CompileDiag`)
e verifica il comportamento delle dichiarazioni risultanti con `verum check` e
`verum run`.

### Un esempio più utile — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Ora `@derive(Getters) type Point is { x: Float, y: Float };` illustra il
pattern degli accessor `.x()` e `.y()` generati.

### Testare un derive {#testing-a-derive}

`verum test` individua le funzioni `@test` di primo livello nei file `.vr`
sotto `tests/` (non nei blocchi inline `@cfg(test) module tests` dentro
`src/`). Inserisci i test dei derive in `tests/derives_test.vr`:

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

### Buone pratiche per i derive {#best-practices-for-derives}

- **Usa il set minimo di capability**. La maggior parte dei derive necessita
  solo di `[TypeInfo, AstAccess]`; aggiungi `CompileDiag` se ti servono avvisi
  o errori; `MacroState` per la memorizzazione nella cache tra invocazioni.
- **Emetti diagnostiche chiare in caso di uso improprio**. Un derive che
  produce silenziosamente codice errato si traduce in un'ora di debug futura.
- **Usa `quote` — non concatenare stringhe di sorgente Verum**. Il sistema
  quote gestisce l'igiene; le stringhe no.
- **Preferisci `lift(value)` rispetto all'interpolazione di stringhe (`f"..."`)
  dentro `quote`**. È più pulito e preserva la provenienza di `MetaSpan`.

### Vedi anche {#see-also}

- **[Linguaggio → Metaprogrammazione](/it/docs/language/meta/overview)**
- **[meta](/it/docs/stdlib/meta)** — contesti, riflessione, `MetaSpan`, `TokenStream`.
