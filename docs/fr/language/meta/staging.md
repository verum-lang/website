---
sidebar_position: 5
title: "Quotation multi-étapes"
description: "Exécuter des méta-fonctions qui produisent des méta-fonctions — références inter-étapes, `lift` et l’échappement `$$`."
locale: "fr"
canonicalId: "language/meta/staging"
canonicalSha256: "5b83b5d2ca73bf6e"
slug: "/fr/docs/language/meta/staging"
---

# Quotation multi-étapes {#multi-stage-quoting}

En métaprogrammation ordinaire, une `meta fn` à l’**étape 1** produit du
code qui s’exécute à l’**étape 0** (le programme proprement dit). Cela
suffit pour les dérivations, les DSL simples et la majeure partie de la
génération de code à la compilation. Parfois, cela ne suffit pas.

Verum prend en charge la **quotation en N étapes** — une méta-fonction
peut elle-même produire une méta-fonction, qui en produit une autre, et
ainsi de suite. Chaque étape supplémentaire ouvre de nouvelles manières de
factoriser le travail à la compilation, mais ajoute aussi de la
complexité conceptuelle. Cette page explique quand plus d’une étape est
nécessaire, comment gérer la comptabilité supplémentaire et comment le
compilateur suit les références qui traversent les frontières d’étapes.

## Les étapes en un coup d’œil {#stages-at-a-glance}

| Étape | Ce qui s’exécute où                                                      |
|:-----:|--------------------------------------------------------------------------|
| 0     | Exécution — le programme exécuté par l’utilisateur                       |
| 1     | Compilation — méta-fonctions, expansions de derives, macros d’attribut   |
| 2     | Méta-méta — une méta-fonction qui génère une méta-fonction               |
| 3     | Méta-méta-méta — rarement nécessaire ; réservé à l’écriture d’extensions |

Une `meta fn` ordinaire est à l’étape 1. Son corps peut contenir des
blocs `quote { ... }` qui ciblent l’étape 0. Lorsque la méta-fonction se
termine, le `TokenStream` renvoyé est épissé dans le code d’étape 0.

Une `meta(2) fn` est à l’étape 2. Son corps peut contenir des blocs
`quote(2) { ... }` qui ciblent l’étape 1. À l’intérieur d’un quote
d’étape 2, vous pouvez imbriquer un quote d’étape 1 — c’est ainsi que
vous construisez une méta-fonction qui construit une méta-fonction.

## Quand le multi-étapes en vaut la peine {#when-multi-stage-is-worth-it}

La plupart des tâches de métaprogrammation nécessitent exactement une
étape. Ne recourez à `meta(2)` que lorsque vous avez un véritable besoin
de génération de code à deux niveaux :

- **Bibliothèques génératrices de macros** — une bibliothèque qui exporte
  une méta-fonction `@declare_codec<Proto>()`, où l’utilisateur souhaite
  définir sa propre macro de style `@derive(Codec)` spécialisée pour ce
  protocole.
- **Évaluation par étapes pour la performance** — produire à la
  compilation une méta-fonction spécialisée qui s’élabore elle-même
  davantage à une phase ultérieure de construction (courant dans les
  cadriciels de ML : spécialiser les noyaux par forme maintenant,
  fusionner les passes plus tard).
- **Scripts de preuve produisant des tactiques** — une `meta(2) fn`
  génère un combinateur de tactiques que le moteur de preuve exécutera à
  l’étape 1 sur un but spécifique.

Si vous ne pouvez pas désigner l’un de ces besoins, vous voulez
probablement une `meta fn` à une seule étape. La quotation multi-étapes a
un réel coût cognitif.

## Déclarer une fonction multi-étapes {#declaring-a-multi-stage-function}

```verum
meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();

    quote(2) {
        // Ceci est à l’étape 2 et produit l’étape 1.
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Ceci est à l’étape 1 et produit l’étape 0.
            quote {
                fn make_${lift(name)}() -> ${lift(name)} {
                    ${lift(name)} { ... }
                }
            }
        }
    }
}
```

En lisant de l’extérieur vers l’intérieur :

1. `meta(2) fn generator_for<T>` s’exécute à la compilation.
2. Elle renvoie un `quote(2)` — des tokens qui, une fois épissés,
   deviennent une `meta fn` (étape 1).
3. Cette `meta fn`, lorsqu’elle est appelée à la compilation, renvoie un
   quote qui, une fois épissé, devient une fonction d’étape 0.

## Références inter-étapes {#cross-stage-references}

La comptabilité intéressante concerne la manière dont une valeur liée à
l’étape N devient disponible à l’intérieur d’un quote d’étape (N − 1). La
règle :

> Une liaison d’étape N est **invisible** à l’intérieur d’un quote
> d’étape (N − 1), à moins que vous ne la transportiez explicitement à
> travers la frontière d’étape.

Deux opérations transportent des valeurs à travers les étapes :

### `lift(value)` — de valeur à tokens {#lift-value-value-into-tokens}

`lift` convertit une valeur de compilation en un token littéral. La
valeur doit implémenter `Quotable`.

```verum
meta fn staged() -> TokenStream {
    let x = compute_at_compile_time();   // liaison d’étape 1
    quote {
        let y = ${lift(x)};              // la valeur de x est figée
                                         //   comme un littéral d’étape 0
    }
}
```

`${lift(x)}` et `${x}` sont équivalents pour la plupart des types ; `lift`
rend la traversée explicite. Préférez `lift` dans le code multi-étapes
afin de rendre la frontière lisible.

### `$(stage N){ expr }` — épissure d’évaluation inter-étapes {#stage-n-expr-cross-stage-evaluation-splice}

La forme générale. `$(stage N){ expr }` évalue `expr` à l’étape N et
épisse le résultat dans le quote englobant. Raccourci : `${expr}` lorsque
l’étape est sans ambiguïté (en général l’étape immédiatement supérieure).

```verum
meta(2) fn outer() -> TokenStream {
    let fields = compute_fields();   // liaison d’étape 2

    quote(2) {
        meta fn generated() -> TokenStream {
            let f_list = $(stage 2){ lift(fields) };
                                     // s’évalue à l’étape 2,
                                     // épisse le littéral f_list
                                     // dans le corps méta d’étape 1
            quote {
                $[for f in f_list { ${f.to_tokens()} }]
            }
        }
    }
}
```

### `$$var` — tokens bruts à travers une frontière d’étape {#var-raw-tokens-across-one-stage-boundary}

Lorsque vous souhaitez épisser un **arbre de tokens** (et non une
valeur) depuis une étape englobante dans un quote interne, `$$var`
effectue un déséchappement d’une étape. Chaque `$` supplémentaire retire
une étape.

```verum
meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(2) {
        meta fn inner() -> TokenStream {
            quote {
                $$body          // ces tokens viennent de l’étape 2,
                                //   mot pour mot, dans l’étape 0
            }
        }
    }
}
```

Une erreur courante consiste à écrire `$body` à l’intérieur d’un quote
doublement imbriqué en attendant des tokens — vous obtiendrez une erreur
car `$body` recherche une liaison d’étape 1, et non d’étape 2.

## Erreurs de discordance d’étapes {#stage-mismatch-errors}

Le compilateur suit l’étape de chaque liaison et de chaque épissure. Les
discordances sont signalées comme une `MacroError` accompagnée d’un
diagnostic qui identifie les liaisons des deux côtés. Les cas courants :

| Erreur                                                            | Correctif                                           |
|-------------------------------------------------------------------|-----------------------------------------------------|
| Référencer une valeur d’étape 2 avec `${x}` depuis l’étape 0      | Utiliser `${lift(x)}` ou `$(stage 2){ x }`          |
| Épisser des tokens d’étape 1 avec `$x` dans l’étape 0             | Utiliser `$$x` ou calculer à l’étape 1 puis `lift`  |
| Appeler `TypeInfo.…` à l’étape 0 depuis l’intérieur d’un quote    | Déplacer l’appel hors du `quote { ... }`            |
| Utiliser `$expr` alors que `expr` n’est pas `Quotable`            | Implémenter `Quotable` pour le type, ou `lift`      |

## Limites de `lift` {#lift-limits}

Toutes les valeurs ne peuvent pas être relevées avec `lift`. Le
compilateur exige une implémentation de `Quotable` — qui existe pour
tous les types littéraux intégrés, `TokenStream`, `Ident` et tout
`List<T: Quotable>` — mais pas pour les éléments qui n’ont aucune forme
canonique en tokens. Vous ne pouvez pas appliquer `lift` à :

- Un pointeur de fonction ou une fermeture (aucune forme source).
- Un `&T` ou `&checked T` (une référence n’a pas de valeur à la compilation).
- Un descripteur opaque (descripteur de fichier, mutex, etc.).

Les échecs de `lift` apparaissent comme une `MacroError` pointant vers
l’appel `lift(...)` fautif et nommant le type dépourvu d’implémentation
de `Quotable`. Le correctif consiste presque toujours à extraire
l’information sérialisable pertinente avant de relever — par exemple,
relever l’identifiant numérique d’un type, et non le type lui-même.

## Étapes et hygiène {#staging-and-hygiene}

Chaque étape possède son propre contexte d’hygiène. Un identifiant
introduit dans un quote d’étape 1 est invisible depuis l’étape 0, à moins
d’être explicitement transporté en l’épissant au point de passage d’étape.

```verum
meta(2) fn cross_hygiene() -> TokenStream {
    let outer_name = Hygiene.gensym("outer");

    quote(2) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Hygiene.gensym("inner");
            quote {
                let ${lift(outer_name)} = 1;   // étape 2 externe
                let $inner_name = 2;           // étape 1 interne
                // ${outer_name} et $inner_name
                // sont deux liaisons distinctes, garanti.
            }
        }
    }
}
```

## Déboguer le code multi-étapes {#debugging-multi-stage-code}

Les bogues d’étapes sont notoirement opaques ; le compilateur vous donne
trois outils :

1. **`verum build --show-expansions`** affiche le source après expansion
   de chaque quote de la compilation, en préservant l’information d’étape
   afin que vous puissiez voir exactement où une épissure traverse une
   frontière. *(Non implémenté — le drapeau est rejeté comme argument
   inattendu.)*

2. **`StageInfo.current_stage()` / `StageInfo.quote_target_stage()`**
   renvoient l’étape courante et l’étape dans laquelle un quote englobant
   sera épissé. Appelez-les depuis le corps d’une méta-fonction et
   émettez le résultat avec `CompileDiag.emit_note(...)` pour vérifier où
   vous vous trouvez. Les deux existent réellement — `StageInfo` est un
   `context`, déclaré aux côtés de `TypeInfo`, `AstAccess`, `Hygiene` et
   `CompileDiag`, et il porte vingt-quatre méthodes — parmi lesquelles
   `max_stage()`, `quote_depth()`, `is_valid_transition(from, to)`,
   `stage_unique_ident(base)`, `generation_chain()` et les quatre limites
   d’étapes (`stage_iteration_limit`, `stage_recursion_limit`,
   `stage_memory_limit`, `stage_timeout_ms`). Les noms plus courts
   `current()` et `target()` ne sont pas disponibles.

3. **Les diagnostics de discordance d’étapes** nomment l’étape dans
   laquelle vous êtes, l’étape que vous avez essayé de générer, l’étape
   attendue et une piste. L’entrée ici promettait autrefois **quatre
   portées** — l’épissure, la liaison, l’étape de chacune et un correctif
   suggéré. Le diagnostic porte **une** portée optionnelle ; les trois
   numéros d’étapes et la piste figurent dans le texte de son message, et
   non dans des portées séparées.

## Exemple pratique — une spécialisation étagée {#practical-example-a-staged-specialisation}

Une bibliothèque de réseaux de neurones expose un attribut
`@specialise_for(shape)` qui produit à la compilation une version
spécialisée par type d’une fonction de passe avant. La macro elle-même
prend un paramètre de forme, puis produit une méta-fonction qui peut
être spécialisée davantage lors de la compilation de l’application :

```verum
@proc_macro_attribute(specialise_for)
pub meta(2) fn specialise_for(
    shape: List<Int>,
    f: FnAst
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    quote(2) {
        // méta-fonction d’étape 1 spécialisée pour cette forme.
        meta fn generated_for_shape() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            let tile = pick_tile_size($(stage 2){ lift(shape) });
            quote {
                fn specialised_forward(input: ${lift_type(shape)})
                    -> ${lift_type(shape)}
                {
                    // Noyau spécifique à la forme avec tile = $tile.
                    ${lift(expand_kernel(shape, tile))}
                }
            }
        }

        // Invoquer immédiatement la méta-fonction générée.
        @generated_for_shape
    }
}
```

Utilisation :

```verum
@specialise_for([32, 64, 64, 256])
fn forward(input: Tensor) -> Tensor { ... }
```

À la compilation, `specialise_for` produit une méta-fonction d’étape 1
`generated_for_shape` qui est elle-même expansée immédiatement,
donnant une fonction d’étape 0 `specialised_forward` compilée pour la
taille de tuile choisie. La fonction `forward` d’origine est conservée
comme implémentation de référence pour les tests d’exactitude ; la
variante spécialisée est celle qui s’exécute en production.

## Voir aussi {#see-also}

- **[Modèle de compilation](./compilation-model)** — comment les étapes
  s’intègrent dans le pipeline de compilation multi-passes.
- **[Quote et hygiène](./quote-and-hygiene)** — quotation en une seule
  étape (le cas courant).
- **[API de flux de tokens](./token-api)** — les types que vous
  utiliserez pour transporter des valeurs entre étapes.
- **[Diagnostics](./error-codes)** — diagnostics de discordance d’étapes
  et d’échec de `lift`.
