---
title: Écrire un derive
description: Une petite `meta fn` qui génère une implémentation de protocole.
locale: "fr"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/fr/docs/cookbook/write-a-derive"
---

# Écrire un derive {#writing-a-derive}

Nous allons construire `@derive(DisplayAll)` — une implémentation de `Display` qui affiche chaque champ d'un enregistrement.

### La macro {#the-macro}

`src/derives.vr` :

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

### Utilisation {#using-it}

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

### Fonctionnement {#how-it-works}

**`public meta fn`** marque directement une fonction exécutée à la compilation — aucun attribut de déclaration de macro supplémentaire n'est requis.

**`using [TypeInfo, AstAccess, CompileDiag]`** déclare les trois contextes de capacité fournis par le compilateur dont nous avons besoin :

- `TypeInfo` : lire le nom et les champs du type.
- `AstAccess` : construire les tokens générés avec `quote`.
- `CompileDiag` : émettre des diagnostics à la compilation (`emit_warning(message, span)`, `emit_error(message, span)`, `emit_note(message, span)`, `emit_help(message, span)`), en passant un `MetaSpan` tel que `MetaSpan.call_site()` ou `field.span`.

**`TypeInfo.fields_of<T>()`** renvoie `List<FieldInfo>` — chaque entrée possède `.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`, `.is_mutable`, `.attributes`, `.doc` et `.span`.

**`quote { … }`** est hygiénique. Formes d'interpolation :

- `${expr}` — insère le résultat de `expr` (un `TokenStream`).
- `$var` — raccourci pour `${var}`.
- `$[for x in iter { … }]` — répétition.
- `$[if cond { … }]` — conditionnelle.
- `lift(v)` — convertit une valeur de compilation (`Text`, `Int`, etc.) en un token intégrable.

### Déboguer l'expansion {#debugging-the-expansion}

Il n'existe pas de commande `verum expand-macros` ni d'export autonome de l'expansion des macros. Utilisez les diagnostics du compilateur (`CompileDiag`) et vérifiez le comportement de la déclaration résultante avec `verum check` et `verum run`.

### Un exemple plus utile — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Désormais, `@derive(Getters) type Point is { x: Float, y: Float };` obtient gratuitement les méthodes `.x()` et `.y()`.

### Tester un derive {#testing-a-derive}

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

### Bonnes pratiques pour les derives {#best-practices-for-derives}

- **Utilisez l'ensemble minimal de capacités**. La plupart des derives n'ont besoin que de `[TypeInfo, AstAccess]` ; ajoutez `CompileDiag` si vous avez besoin d'avertissements ou d'erreurs ; `MacroState` pour la mise en cache entre invocations.
- **Émettez des diagnostics clairs en cas de mauvaise utilisation**. Un derive qui produit silencieusement du code erroné représente une heure de débogage à venir.
- **Utilisez `quote` — ne concaténez pas de chaînes de source Verum**. Le système `quote` gère l'hygiène ; pas les chaînes de caractères.
- **Préférez `lift(value)` à l'interpolation de chaîne (`f"..."`) dans le `quote`**. C'est plus propre, et cela préserve la provenance `MetaSpan`.

### Voir aussi {#see-also}

- **[Langage → métaprogrammation](/fr/docs/language/meta/overview)**
- **[meta](/fr/docs/stdlib/meta)** — contextes, réflexion, `MetaSpan`, `TokenStream`.
