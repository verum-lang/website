---
title: Écrire un derive
description: Une petite meta fn qui génère une implémentation de protocole.
locale: "fr"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/fr/docs/cookbook/write-a-derive"
---

# Écrire un derive {#writing-a-derive}

Nous allons construire `@derive(DisplayAll)` — une implémentation de `Display` qui affiche chaque champ d'un enregistrement.

### La macro {#the-macro}

:::note{title="État actuel de l'expansion pour les derives définis par l'utilisateur"}
L'enregistrement d'un gestionnaire de derive personnalisé utilise `@derive_macro("Name")` sur une `meta fn`.
Sur le chemin de compilation ordinaire aujourd'hui, `@derive(...)` répartit vers les derives
intégrés (`Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, `MysqlTypedRow`,
`Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`,
`ShellRender`, `Command`), tandis que les gestionnaires `@derive_macro` personnalisés définis par l'utilisateur
sont enregistrés dans `MetaRegistry` et produisent `W0507` lorsqu'ils ne sont pas appliqués. Voir
[Langage → Méta → Derives](/fr/docs/language/meta/derives).
:::

`src/derives.vr` :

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

    // Calcule les instructions de formatage par champ dans le méta-code : `$[for ...]`
    // itère sur un identifiant nu lié à une liste/un tuple, et les conditionnelles
    // s'exécutent dans le méta-code avant l'insertion dans `quote { ... }`.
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

**`@derive_macro("DisplayAll")` + `public meta fn`** enregistre le gestionnaire de derive exécuté à la compilation par son nom dans `MetaRegistry` (l'insertion de noms `Text` en position de type ou de champ utilise `Token.ident(...)` afin d'émettre des tokens d'identifiant plutôt que des littéraux de chaîne).

**`using [TypeInfo, AstAccess, CompileDiag]`** déclare les trois contextes de capacité fournis par le compilateur dont nous avons besoin :

- `TypeInfo` : lire le nom et les champs du type.
- `AstAccess` : construire les tokens générés avec `quote`.
- `CompileDiag` : émettre des diagnostics à la compilation (`emit_warning(message, span)`, `emit_error(message, span)`, `emit_note(message, span)`, `emit_help(message, span)`), en passant un `MetaSpan` tel que `MetaSpan.call_site()` ou `field.span`.

**`TypeInfo.fields_of<T>()`** renvoie `List<FieldInfo>` — chaque entrée possède `.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`, `.is_mutable`, `.attributes`, `.doc` et `.span`.

**`quote { … }`** est hygiénique. Formes d'interpolation :

- `${expr}` — insère le résultat de `expr` (un `TokenStream`).
- `$var` — raccourci pour `${var}`.
- `$[for x in list { … }]` — répétition sur un identifiant nu lié à une liste, un tableau ou un tuple (calculez les conditionnelles et les transformations dans le méta-code avant l'insertion).
- `lift(v)` — convertit une valeur de compilation (`Text`, `Int`, etc.) en un token intégrable.

### Déboguer l'expansion {#debugging-the-expansion}

Il n'existe pas de commande `verum expand-macros` ni d'export autonome de l'expansion des macros. Utilisez les diagnostics du compilateur (`CompileDiag`) et vérifiez le comportement de la déclaration résultante avec `verum check` et `verum run`.

### Un exemple plus utile — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Désormais, `@derive(Getters) type Point is { x: Float, y: Float };` illustre le
modèle d'accesseurs `.x()` et `.y()` générés.

### Tester un derive {#testing-a-derive}

`verum test` découvre les fonctions `@test` de premier niveau dans les fichiers `.vr` situés sous `tests/`
(et non un `@cfg(test) module tests` en ligne dans `src/`). Placez les tests de derive dans
`tests/derives_test.vr` :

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

### Bonnes pratiques pour les derives {#best-practices-for-derives}

- **Utilisez l'ensemble minimal de capacités**. La plupart des derives n'ont besoin que de `[TypeInfo, AstAccess]` ; ajoutez `CompileDiag` si vous avez besoin d'avertissements ou d'erreurs ; `MacroState` pour la mise en cache entre invocations.
- **Émettez des diagnostics clairs en cas de mauvaise utilisation**. Un derive qui produit silencieusement du code erroné représente une heure de débogage à venir.
- **Utilisez `quote` — ne concaténez pas de chaînes de source Verum**. Le système `quote` gère l'hygiène ; pas les chaînes de caractères.
- **Préférez `lift(value)` à l'interpolation de chaîne (`f"..."`) dans le `quote`**. C'est plus propre, et cela préserve la provenance `MetaSpan`.

### Voir aussi {#see-also}

- **[Langage → métaprogrammation](/fr/docs/language/meta/overview)**
- **[meta](/fr/docs/stdlib/meta)** — contextes, réflexion, `MetaSpan`, `TokenStream`.
