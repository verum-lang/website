---
sidebar_position: 5
title: Quoting multi-niveaux
description: "Métaprogrammation par niveaux à N étapes en Verum — meta(N), quote(M), lift inter-niveaux, $(stage N){ ... } et échappements $$."
locale: "fr"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/fr/docs/language/meta/staging"
---

# Quoting multi-niveaux {#multi-stage-quoting}

En métaprogrammation à un seul niveau, une `meta fn` s’exécute au **niveau 1**
et produit du code pour le **niveau 0** (exécution). Verum généralise cela au
**quoting à N niveaux** : une fonction de niveau 2 génère des méta-fonctions de
niveau 1, une fonction de niveau 3 génère des fonctions de niveau 2, et ainsi de
suite.

## Démarrage rapide {#quick-start}

Séparez l’étagement à la compilation (`@const fn` évaluée dans des constantes
`const`) de l’exécution de niveau 0 dans `fn main()` :

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## Niveaux et arithmétique des niveaux {#stages-and-stage-arithmetic}

| Niveau | Syntaxe | Génère |
|:------:|---------|--------|
| 0 | `fn` (exécution) | S’exécute à l’exécution |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` ou `quote(0) { ... }` → code de niveau 0 |
| 2 | `meta(2) fn` | `quote { ... }` ou `quote(1) { ... }` → code de `meta fn` de niveau 1 |
| 3 | `meta(3) fn` | `quote { ... }` ou `quote(2) { ... }` → code de `meta(2) fn` de niveau 2 |

L’invariant fondamental de cohérence des niveaux (`grammar/verum.ebnf`
`meta_modifier` et `quote_expr`, appliqué par le code d’erreur **`M405`**) :

> À l’intérieur d’une fonction au niveau `N`, un `quote { ... }` nu cible le
> niveau `N - 1`. Un `quote(M) { ... }` explicite **doit satisfaire `M < N`**.

Écrire `quote(2) { ... }` directement à l’intérieur d’une `meta(2) fn` est une
erreur de niveau (`M405: Quote stage 2 >= current stage 2`) ; une fonction de
niveau 2 cite du code de **niveau 1** avec `quote(1) { ... }` (ou un `quote { ... }`
nu) et, à l’intérieur de cette `meta fn` de niveau 1 générée, `quote(0) { ... }`
(ou un `quote { ... }` nu) cite du code de **niveau 0**.

## Quand le multi-niveaux en vaut la peine {#when-multi-stage-is-worth-it}

La plupart du code à la compilation n’a besoin que du niveau 1. Recourez à
`meta(2)` lorsque vous avez un véritable problème de génération à deux étages :

- **Bibliothèques génératrices de macros** — une bibliothèque génère des derives
  ou codecs spécialisés de niveau 1 adaptés à un schéma ou protocole fourni par
  l’utilisateur.
- **Spécialisation par niveaux** — le niveau 2 émet un générateur de niveau 1
  spécialisé pour des dimensions ou agencements fixes, que le niveau 1 déploie
  ensuite en noyaux d’exécution.
- **Générateurs de tactiques** — le niveau 2 produit des tactiques de preuve de
  niveau 1 réutilisables.

## Déclarer une fonction de niveau 2 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // Le niveau 2 génère du code de niveau 1 avec quote(1) (ou quote nu) :
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // Le niveau 1 génère du code d’exécution de niveau 0 avec quote(0) (ou quote nu) :
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

En lisant de l’extérieur vers l’intérieur :

1. `meta(2) fn generator_for<T>` s’exécute au niveau 2.
2. `quote(1) { ... }` abaisse le niveau de 2 à 1, produisant les jetons d’une
   `meta fn inner()` de niveau 1.
3. À l’intérieur de `inner()`, `quote(0) { ... }` abaisse le niveau de 1 à 0,
   produisant une fonction à l’exécution.

## Références inter-niveaux {#cross-stage-references}

Une liaison créée au niveau `N` n’est **pas implicitement visible** à
l’intérieur d’un bloc cité ciblant le niveau `N - 1` ou un niveau inférieur ;
vous devez franchir explicitement la frontière de niveau. Trois mécanismes
gèrent cela :

### `lift(expr)` — élever une valeur en jetons {#lift-expr-lift-a-value-into-tokens}

`lift(expr)` évalue `expr` au niveau courant et intègre sa valeur comme littéral
de jeton dans la sortie citée (sucre syntaxique pour `$(stage current){ expr }`) :

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // liaison de niveau 1
    quote(0) {
        let y: Int = lift(x);    // figé comme littéral 42 dans le code de niveau 0
    }
}
```

### `$(stage N){ expr }` — échappement explicite de niveau {#stage-n-expr-explicit-stage-escape}

Évalue `expr` au niveau `N` et épisse le résultat dans le quote englobant :

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### Profondeur d’épissure multi-niveaux (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

Le nombre de caractères `$` en tête sélectionne de combien de niveaux de quote
vers le haut une épissure lit :

- `$var` — épisse depuis le producteur du quote englobant (niveau `N - 1` à
  l’intérieur d’un générateur de niveau `N`, ou niveau 1 dans un quote de
  niveau 0).
- `$$var` — épisse depuis un niveau de quote plus haut (niveau 2 dans un quote
  de niveau 0 imbriqué dans un quote de niveau 1).
- `$$$var` — épisse depuis deux niveaux plus haut (niveau 3 vers niveau 0).

La même règle s’applique aux épissures d’expressions (`${expr}`, `$${expr}`) et
aux répétitions (`$[for ...]`, `$$[for ...]`).

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // épissé textuellement du niveau 2 vers le niveau 0
            }
        }
    }
}
```

Écrire `$body` dans le `quote(0)` interne rechercherait une liaison de niveau 1
nommée `body` au lieu du paramètre de niveau 2.

## Erreurs de discordance de niveau {#stage-mismatch-errors}

Le compilateur suit le niveau de chaque fonction, quote et liaison, levant des
erreurs structurées de la série `M` et des avertissements lint `W10xx` en cas
de violation :

| Code | Cause | Correction |
|------|-------|------------|
| `M006` | Niveau invalide dans `meta(N)` ou `quote(M)` | Utilisez un niveau entier valide non négatif |
| `M007` | Violation de cohérence des niveaux | Ordonnez les appels inter-niveaux d’un niveau supérieur vers un niveau inférieur |
| `M405` | `QuoteStageError` : `quote(target)` a `target >= current` | Assurez-vous que `target < current` (p. ex. `quote(1)` dans `meta(2) fn`) |
| `M406` | `LiftTypeMismatch` : la valeur ne peut pas être élevée en jetons | Extrayez une représentation relevable (primitive, `Text`, `TokenStream`, `List`) avant d’appeler `lift(...)` |
| `W1000` / `W1001` / `W1002` | Lint de niveau : discordance de niveau de quote, niveau inutilisé ou rétrogradation de niveau | Alignez les annotations de niveau sur l’imbrication réelle des quotes |

## Limites de `lift` {#lift-limits}

Les valeurs dotées d’une représentation canonique sous forme de jeton à la
compilation peuvent être élevées (primitives telles que `Int`, `Float`, `Bool`,
`Char`, `Text`, `TokenStream`, `Token`, et `List` de valeurs relevables). Les
valeurs sans représentation source ne peuvent pas être élevées et échouent avec
**`M406`** :

- Pointeurs de fonction ou fermetures.
- Références (`&T`, `&checked T`, `&unsafe T`).
- Poignées opaques d’exécution (sockets, descripteurs de fichiers, mutex).

Extrayez les métadonnées sérialisables (noms, compteurs, constantes primitives)
avant d’appeler `lift(...)`.

## Staging et hygiène {#staging-and-hygiene}

Chaque niveau maintient son propre ensemble de portées d’hygiène. Utilisez
`Hygiene.stage_unique_ident(base)` (ou `StageInfo.stage_unique_ident(base)`)
lors de la génération d’identifiants qui doivent rester distincts entre niveaux
imbriqués :

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // liaison distincte générée au niveau 2
                let $inner_name = 2;   // liaison distincte générée au niveau 1
                $$outer_name + $inner_name
            }
        }
    }
}
```

## Déboguer du code multi-niveaux {#debugging-multi-stage-code}

1. **Contexte `StageInfo` (`core.meta.contexts.StageInfo`)** — interrogez l’état
   du niveau directement dans une `meta fn` et consignez-le via
   `CompileDiag.emit_note(...)` :
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - Limites par niveau : `stage_iteration_limit()`,
     `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`.

2. **Diagnostics de discordance de niveau** — signalent l’empan fautif ainsi
   que le niveau courant, le niveau cible et l’indication corrective dans le
   message de diagnostic.

## Exemple pratique — spécialisation de noyau par niveaux {#practical-example-staged-kernel-specialisation}

Un générateur de niveau 2 accepte des dimensions de tenseur à la compilation et
émet une méta-fonction de niveau 1 adaptée à cette forme, qui à son tour émet
une fonction d’exécution de niveau 0 avec la taille de tuile calculée figée en
dur :

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## Voir aussi {#see-also}

- **[Modèle de compilation](./compilation-model)** — pipeline multi-passes et
  garanties du bac à sable.
- **[Quote et hygiène](./quote-and-hygiene)** — quoting à un niveau et hygiène
  par ensembles de portées.
- **[API de flux de jetons](./token-api)** — `TokenStream`, `Token`, `MetaSpan`
  et `StageInfo`.
- **[Diagnostics](./error-codes)** — `M006`, `M007`, `M405`, `M406` et
  `W1000`–`W1002`.
