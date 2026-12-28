---
sidebar_position: 1
title: Métaprogrammation
description: "Le système de métaprogrammation de Verum — un langage unique utilisé à la compilation et à l’exécution, unifiant attributs, derives, macros, quotes, gestionnaires de littéraux et réflexion à la compilation."
locale: "fr"
canonicalId: "language/meta/overview"
canonicalSha256: "d162d14363ae37eb"
slug: "/fr/docs/language/meta/overview"
---

# Métaprogrammation {#metaprogramming}

La métaprogrammation en Verum n’est pas un dialecte séparé. **Le langage que
vous utilisez à la compilation est le même langage que vous utilisez à
l’exécution**, avec le même système de types, la même résolution de modules, les
mêmes contextes et les mêmes outils — exécutés à une phase antérieure. Il n’y a
pas de séparation entre `macro_rules!` et macros procédurales, ni de suffixe `!`
où que ce soit dans la syntaxe.

Cette page constitue la carte du sous-système. Chaque forme syntaxique à la
compilation en Verum — `@attribute`, `@derive`, `@cfg(...)`, `@const(...)`,
`sql#"..."`, `f"..."`, `meta fn` et `quote { ... }` — passe par la machinerie
décrite ici.

L’évaluation à la compilation prend en charge un sous-ensemble de formes
d’expressions ; le fait d’accepter la syntaxe n’établit pas une prise en charge
par l’évaluateur. Les parenthèses préservent le calcul. Une évaluation non prise
en charge produit un diagnostic plutôt qu’une citation implicite : utilisez
`quote { ... }` lorsque le résultat doit être de la syntaxe plutôt qu’une valeur
évaluée. Les déclarations meta comportant des paramètres génériques non
instanciés ne sont pas exécutées simplement parce qu’elles n’ont aucun paramètre
de valeur.

## Démarrage rapide {#quick-start}

Évaluez une fonction `@const` à la compilation pour alimenter un élément `const`
et inspectez les métadonnées de source à la compilation avec `@file()` :

```verum
@const
fn area_const(w: Int, h: Int) -> Int {
    w * h
}

const TILE_CELLS: Int = area_const(8, 8);

fn main() {
    assert_eq(TILE_CELLS, 64);
    assert_eq(area_const(5, 6), 30);
    assert(@file().len() > 0);
    print(f"meta-overview ok: cells={TILE_CELLS}");
}
```

## Ce qu’apporte Verum à la compilation {#what-compile-time-verum-gives-you}

Quatre capacités, par ordre croissant d’expressivité :

1. **Évaluation à la compilation** — `@const`, repliement de constantes et
   calcul pur à la compilation. Des valeurs calculées pendant la compilation et
   intégrées dans la sortie.
2. **Génération de code** — derives (`@derive`), macros derive personnalisées
   (`@derive_macro`), transformations d’attributs, `meta fn` de type fonction et
   règles `meta` déclaratives.
3. **Réflexion à la compilation** — inspection des types, champs, variantes,
   protocoles, attributs, métadonnées de projet et dépendances de modules via
   des contextes meta typés.
4. **Extension des littéraux** — littéraux étiquetés (`sql#"..."`, `rx#"..."`,
   `json#"..."`, `sh#"..."`) et gestionnaires d’interpolation sûre
   (`@interpolation_handler`).

Toutes quatre s’exécutent dans un environnement de compilation déterministe et
isolé en bac à sable, avec des exigences de capacités explicites déclarées au
moyen de la même clause `using [...]` que celle utilisée pour les contextes à
l’exécution.

## Modèle mental en un schéma {#mental-model-in-one-picture}

```text
source (.vr)
    │
    │  passe 1 : analyse chaque fichier, enregistre les éléments et gestionnaires meta
    ▼
registre meta  ────────┐
    │                  │
    │  passe 2 :       │  les gestionnaires s’exécutent avec :
    │  déploie macros  │  • métadonnées de type complètes
    │                  │  • flux de jetons / entrée AST
    │  ◄──────────────┘  • contexte d’hygiène
    ▼
AST déployé
    │
    │  passe 3 : vérification des types, CBGR, contextes, vérification
    ▼
bytecode VBC → interpréteur / AOT
```

L’architecture multi-passes résout le problème de la poule et de l’œuf : les
macros ont besoin des déclarations à inspecter, tandis que la vérification des
types exige que les macros soient d’abord déployées. En enregistrant les
déclarations à travers tous les modules avant l’expansion, les deux passes voient
un programme cohérent. Voir [Modèle de compilation](./compilation-model).

## Les formes syntaxiques en un coup d’œil {#the-surface-forms-at-a-glance}

### Attributs — annotations à la compilation {#attributes-compile-time-annotations}

Chaque construction préfixée par `@` en position de déclaration est un attribut
validé par rapport au registre d’attributs du compilateur :

```verum
@derive(Clone, PartialEq, Eq, Hash)
@verify(formal)
@repr(C)
public type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — synthétise `implement P for T`. Voir [Derives](./derives) pour
  les derives déployés sur le chemin source ordinaire.
- `@verify(strategy)` — sélectionne la stratégie de vérification pour l’élément.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` / `@repr(packed)` —
  contrôle l’agencement mémoire du type.
- `@cfg(predicate)` — compilation conditionnelle sur les éléments, méthodes,
  champs, variantes et blocs.
- `@differentiable(wrt = "...")` — différentiation automatique.
- `@specialize` — spécialisation d’implémentation de protocole.

Voir [Attributs](/fr/docs/language/attributes) et
[Registre d’attributs](/fr/docs/reference/attribute-registry) pour la liste
complète.

### `meta fn` — la fonction à la compilation {#meta-fn-the-compile-time-function}

Une `meta fn` est une fonction pure à la compilation. Elle utilise la syntaxe
Verum ordinaire pour les paramètres, bornes génériques, raffinements et
contextes meta `using [...]`, et retourne typiquement un `TokenStream` :

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.TypeInfo;

meta fn make_square<T>() -> TokenStream
    using [TypeInfo]
{
    let simple = TypeInfo.simple_name_of<T>();
    let fn_name = Token.ident(f"square_{simple.to_lower()}");
    let ty_tok = Token.ident(TypeInfo.name_of<T>());
    quote {
        public fn $fn_name(x: $ty_tok) -> $ty_tok {
            x * x
        }
    }
}
```

Une `meta fn` s’exécute au niveau 1 (compilation) à l’intérieur du
[bac à sable meta](./compilation-model#the-meta-sandbox).

### `quote { ... }` — construction structurée de code {#quote-structured-code-construction}

`quote { ... }` construit un `TokenStream` directement à partir de syntaxe
Verum, avec des opérateurs d’épissure qui injectent des valeurs connues à la
compilation :

```verum
quote {
    public fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` épisse une valeur dans la syntaxe citée. Pour la construction
  programmatique à partir de noms, littéraux et flux, voir
  [Construction de flux de jetons](./quote-and-hygiene#building-token-streams).
- `$var` est le raccourci de `${var}` pour un identifiant.
- `$[for x in xs { ... }]` répète un gabarit de jetons sur une séquence.
- `$(stage N){ expr }` évalue `expr` au niveau `N` et épisse le résultat.
- `$$var` franchit une frontière de niveau à l’intérieur de quotes imbriqués
  (voir [Quoting multi-niveaux](./staging)).
- `lift(value)` élève une valeur de compilation en jetons au niveau courant.

Référence complète : [Quote et hygiène](./quote-and-hygiene).

### Flux de jetons et réflexion {#token-streams-and-reflection}

Lorsqu’une méta-fonction doit inspecter directement des jetons ou des
métadonnées de type, elle utilise `TokenStream` / `TokenTree` / `Token` depuis
`core.meta.token`, des poignées AST opaques (`MetaExpr`,
`core.meta.contexts.Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`) via
`AstAccess`, et des enregistrements de réflexion (`FieldInfo`, `VariantInfo`,
`FunctionInfo`, `ProtocolInfo`, `TypeKind`) depuis `core.meta.reflection`. Voir
[API de flux de jetons](./token-api).

### Gestionnaires de littéraux {#literal-handlers}

Les littéraux étiquetés (`d#"..."`, `rx#"..."`, `json#"..."`, `sql#"..."`,
`sh#"..."`) attribuent des types de domaine nominaux dans `verum_types` et
s’appuient sur des analyseurs à la compilation dans `LiteralRegistry` (invoqués
durant `MacroExpansionPhase` dans `verum_compiler::api::compile_with_config`).
Dans le `CompilationPipeline` CLI par défaut (`verum check`, `verum run`,
`verum build`), la validation de contenu `LiteralRegistry` n’est pas exécutée —
`json#` et `sh#` reçoivent des vérifications structurelles basiques à l’analyse
syntaxique et `sh#` s’abaisse directement vers `ShellCommand.new(...)`. Les
gestionnaires définis par l’utilisateur sont déclarés avec
`@tagged_literal("tag")` et `@interpolation_handler("name")`. Voir
[Littéraux étiquetés](/fr/docs/language/tagged-literals) et
[Gestionnaires de littéraux](./literal-handlers).

### Les quatre sortes de macros {#the-four-macro-kinds}

Verum organise la génération syntaxique à la compilation en quatre formes de
surface (voir [Sortes de macros](./macro-kinds)) :

- **Derive** — `@derive(P)` sur une déclaration de type ; émet des blocs
  `implement`.
- **Attribut** — `@name(args)` sur un élément ; inspecte ou transforme des
  déclarations.
- **De type fonction** — `@name(args)` / `@name[...]` / `@name{...}` en position
  d’expression ou d’instruction, avec le préfixe `@` (jamais `!`).
- **Déclarative** — réécriture fondée sur des règles
  `meta name(x: expr) { pattern => expr }` (`grammar/verum.ebnf` `meta_def`).

## Les quatorze contextes à la compilation {#the-fourteen-compile-time-contexts}

Chaque méta-fonction déclare ses capacités à la compilation avec `using [...]`.
Quatorze contextes meta sont définis dans `core.meta.contexts` :

| Contexte | Rôle principal |
|----------|----------------|
| `TypeInfo` | Réflexion sur les types — noms, champs, variantes, génériques, protocoles, agencement |
| `AstAccess` | Analyse de flux de jetons en poignées AST, parcours d’AST, formatage, empans |
| `CompileDiag` | Erreurs, avertissements, notes, aides et constructeurs de diagnostics structurés |
| `Hygiene` | `gensym`, `call_site` / `def_site` / `mixed_site`, `invocation_id`, `stage_unique_ident` |
| `BuildAssets` | Lectures de fichiers limitées au projet (`load`, `load_text`, `exists`, `list_dir`, `metadata`) |
| `MetaRuntime` | Configuration de compilation, version du compilateur, limites de ressources du bac à sable actif |
| `MacroState` | Mise en cache inter-invocations (`cache_get`, `cache_set`, `memo`) et suivi des dépendances |
| `SourceMap` | Suivi de provenance et correspondance d’empans pour le code généré |
| `StageInfo` | Niveau courant, niveau cible de quote, chaîne de génération, limites par niveau |
| `ProjectInfo` | Métadonnées du manifeste du cog, dépendances, fonctionnalités activées, triplet cible |
| `CodeSearch` | Requêtes dans la base de code pour fonctions, types, usages et modules |
| `Schema` | Validation structurelle des `TokenStream` générés |
| `DepGraph` | Graphe de dépendances des modules, détection de cycles, ordre topologique |
| `MetaBench` | Mesures de temps, utilisation mémoire et compteurs à la compilation |

Des groupes de contextes standard (également dans `core.meta.contexts`)
regroupent les sous-ensembles courants :
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`,
`MetaTypes = [TypeInfo]`, `MetaSafe = [TypeInfo, AstAccess, CompileDiag]`,
`MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`,
`MetaStaged = [StageInfo, TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
et `MetaFull`. Tous les détails de l’API se trouvent dans
**[stdlib → meta](/fr/docs/stdlib/meta)**.

## L’hygiène en une phrase {#hygiene-in-one-sentence}

Les identifiants introduits à l’intérieur d’un `quote { ... }` ne peuvent pas
capturer accidentellement les liaisons de l’appelant, et les identifiants
épissés dans un quote conservent leurs marques de portée d’origine. Voir
[Quote et hygiène](./quote-and-hygiene).

## Le staging en un paragraphe {#staging-in-one-paragraph}

Une `meta fn` ordinaire s’exécute au niveau 1 ; `quote { ... }` ou
`quote(0) { ... }` à l’intérieur génère du code d’exécution de niveau 0. Lorsque
vous avez besoin d’une fonction à la compilation qui génère une autre fonction à
la compilation, écrivez `meta(2) fn` avec `quote(1) { ... }` (le niveau cible
est toujours strictement inférieur au niveau courant). Les valeurs inter-niveaux
utilisent `lift(value)` ou `$(stage N){ expr }`. Voir
[Quoting multi-niveaux](./staging).

## Le bac à sable meta en un paragraphe {#the-meta-sandbox-in-one-paragraph}

Chaque `meta fn` s’exécute dans un bac à sable déterministe qui interdit les
E/S réseau, les horloges, l’aléa, le lancement de processus, le code `unsafe` et
les variables globales mutables. Le seul accès autorisé au système de fichiers
est le chargement en lecture seule limité au projet via `BuildAssets`. Cela
maintient la compilation comme une fonction pure de ses entrées, permettant des
compilations reproductibles et une mise en cache incrémentale. Voir
[Modèle de compilation → bac à sable](./compilation-model#the-meta-sandbox).

## Quel outil choisir selon le besoin {#when-to-reach-for-what}

| Problème | Outil |
|----------|-------|
| Ajouter `Clone`, `PartialEq`, `Eq`, `Hash`, `Ord` ou `Default` | `@derive(...)` |
| Définir un gestionnaire derive personnalisé | `@derive_macro("Name")` sur une `meta fn` |
| Incorporer une évaluation à la compilation dans une constante | `@const(expr)` ou une `meta fn` |
| Écrire un littéral SQL, regex, JSON, URI ou shell typé par domaine | Littéral étiqueté intégré (`sql#`, `rx#`, `json#`, `uri#`, `sh#`) |
| Ajouter un littéral étiqueté spécifique à un domaine | `@tagged_literal("tag")` sur une `meta fn` |
| Échapper automatiquement les valeurs interpolées | `@interpolation_handler("name")` sur une `meta fn` |
| Réécrire une syntaxe par filtrage vers une syntaxe plus simple | `meta name(params) { pattern => expr }` déclaratif |
| Générer du code à partir d’un fichier de schéma du projet | `meta fn` avec `using [BuildAssets, Schema, CompileDiag]` |
| Produire une `meta fn` de niveau 1 depuis un générateur de niveau 2 | `meta(2) fn` retournant `quote(1) { ... }` |

## Un petit exemple complet {#a-complete-small-example}

Un gestionnaire derive personnalisé qui synthétise `to_url_query()` et
`from_url_query()` pour un type enregistrement à l’aide de `TypeInfo`,
`Hygiene` et `CompileDiag` :

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, CompileDiag};

@derive_macro("UrlLike")
public meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let type_tok = Token.ident(name.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            f"@derive(UrlLike) requires at least one field on {name}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let tmp = Token.ident(Hygiene.gensym("parts"));
    let mut encode_stmts = List<TokenStream>.new();
    let mut decode_fields = List<TokenStream>.new();

    for f in fields {
        let fname = Token.ident(f.name.clone());
        let key_lit = lift(f.name.clone());
        encode_stmts.push(quote {
            let encoded = percent_encode(&self.$fname.to_text());
            $tmp.push(f"{$key_lit}={encoded}");
        });
        decode_fields.push(quote {
            $fname: match map.get($key_lit) {
                Maybe.Some(v) => percent_decode(v)?,
                Maybe.None => return Result.Err(UrlError {
                    kind: UrlErrorKind.InvalidPercentEscape,
                    position: 0,
                    message: f"missing query key {$key_lit}",
                }),
            },
        });
    }

    quote {
        implement UrlLike for $type_tok {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for stmt in encode_stmts { $stmt }]
                $tmp.join("&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_query_map(q)?;
                Result.Ok(Self {
                    $[for init in decode_fields { $init }]
                })
            }
        }
    }
}
```

`percent_encode`, `percent_decode`, `UrlError` et `UrlErrorKind` (`MissingScheme`,
`InvalidScheme`, `InvalidAuthority`, `InvalidPort`, `InvalidPercentEscape`,
`UrlTooLong`) vivent dans `core.net.url` (`parse_query_map` est une fonction
auxiliaire locale à l’application qui découpe les paires `k=v&...` en une
`Map<Text, Text>`). Notez que `$[for item in list { ... }]` prend un identifiant
de liste nu (et non `list.iter()`) et expanse des arbres de tokens cités bruts
— calculez les identifiants de niveau 1 (`Token.ident`, `lift`) avant `quote`
et épissez les flux de tokens résultants dans la répétition.

:::note{title="État actuel de l’expansion pour les derives définis par l’utilisateur"}

`@derive_macro("Name")` enregistre les gestionnaires dans le `MetaRegistry` du
compilateur lors de la passe 1. Sur le chemin ordinaire de compilation de source,
les derives intégrés (`Clone`, `PartialEq`, `Eq`, `Hash`, plus `Ord` et
`Default` dans les compilations de projet) se déploient directement, tandis que
les noms de derives non appliqués produisent `W0507`. Voir
[Implémentations de protocoles dérivées](./derives).

:::

## Observabilité {#observability}

- Les diagnostics `CompileDiag` transitent par le pipeline standard du
  compilateur (`verum build`, `verum check`, LSP et CI).
- Les métriques de temps et de mémoire à la compilation sont accessibles par
  programme via le contexte `MetaBench`.
- Les indicateurs CLI dédiés d’inspection de l’expansion des macros
  (`expand-macros`, `--show-expansions`) ne sont pas implémentés actuellement sur
  `verum build` ou `verum check`.

## Pour aller plus loin {#further-reading}

La suite du guide de métaprogrammation :

- **[Modèle de compilation](./compilation-model)** — pipeline multi-passes, bac à
  sable, garanties de déterminisme et limites de ressources.
- **[Sortes de macros](./macro-kinds)** — formes derive, d’attribut, de type
  fonction et déclaratives.
- **[Quote et hygiène](./quote-and-hygiene)** — `quote { ... }`, opérateurs
  d’épissure, `QuoteBuilder` et hygiène par ensembles de portées.
- **[Quoting multi-niveaux](./staging)** — `meta(N)` et `quote(M)` multi-niveaux,
  `lift`, `$(stage N){ ... }` et échappements `$$`.
- **[API de flux de jetons](./token-api)** — `TokenStream`, `Token`, `Literal`,
  `MetaSpan`, `CompileDiag` et `core.meta.reflection`.
- **[Derives](./derives)** — derives fournis et sémantique exacte du code
  généré.
- **[Gestionnaires de littéraux](./literal-handlers)** — littéraux étiquetés
  intégrés, `@tagged_literal` et `@interpolation_handler`.
- **[Diagnostics](./error-codes)** — `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446`,
  `W0400`–`W0403`, `W0507`, `W1000`–`W1002` et avis de `MetaLinter`.

Et dans les sections associées :

- **[Attributs](/fr/docs/language/attributes)** — guide d’utilisation des
  attributs de déclaration.
- **[Référence → méta-fonctions](/fr/docs/reference/meta-functions)** — le
  registre complet des fonctions `@name(...)` en position d’expression.
- **[Référence → registre d’attributs](/fr/docs/reference/attribute-registry)** —
  chaque attribut de déclaration enregistré avec ses cibles et sa sémantique.
- **[stdlib → meta](/fr/docs/stdlib/meta)** — surface d’API de chaque contexte
  meta.
- **[Recettes → écrire un derive](/fr/docs/cookbook/write-a-derive)** —
  parcours guidé orienté tâche.
- **[DSL de preuve](/fr/docs/language/proof-dsl)** — intégration des tactiques
  et des preuves.
