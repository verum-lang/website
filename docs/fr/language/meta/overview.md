---
sidebar_position: 1
title: "Métaprogrammation"
description: "Le système de métaprogrammation de Verum — un langage unique utilisé à la compilation et à l’exécution, unifiant attributs, dérivations, macros, quotes, gestionnaires de littéraux et réflexion à la compilation."
locale: "fr"
canonicalId: "language/meta/overview"
canonicalSha256: "55efc339007ea158"
slug: "/fr/docs/language/meta/overview"
---

# Métaprogrammation {#metaprogramming}

La métaprogrammation en Verum n’est pas un dialecte distinct. **Le langage
que vous utilisez à la compilation est le même langage que vous utilisez
à l’exécution**, avec le même système de types, la même résolution de
modules, les mêmes contextes et le même outillage — simplement exécuté à
une étape antérieure. Il n’y a ni seconde grammaire, ni séparation entre
`macro_rules!` et macros procédurales, ni quasi-quote dont l’analyse
syntaxique diffère des expressions ordinaires.

Cette page dresse la carte du sous-système. Chaque forme de surface en
Verum qui s’exécute à la compilation — `@attribute`, `@derive`,
`@sql_query(...)`, `sql#"..."`, `120_px`, `f"..."`, `@cfg(...)`, `@const`,
`meta fn` personnalisées, tactiques de preuve — passe par la machinerie
décrite ici. Les pages plus approfondies détaillent chaque composant.

L’évaluation à la compilation prend en charge un sous-ensemble des formes
d’expressions ; accepter la syntaxe ne garantit pas la prise en charge
par l’évaluateur. Les parenthèses préservent le calcul. Une évaluation
non prise en charge produit un diagnostic, et non une quotation implicite :
utilisez `quote { ... }` lorsque le résultat doit être de la syntaxe
plutôt qu’une valeur évaluée. Les méta-déclarations ayant des paramètres
génériques non instanciés ne sont pas exécutées du simple fait qu’elles
n’ont pas de paramètres de valeur.

## Ce que vous offre Verum à la compilation {#what-compile-time-verum-gives-you}

Quatre capacités, par ordre croissant d’expressivité :

1. **Évaluation à la compilation** — `@const`, repliement de constantes,
   arithmétique à la compilation. Des valeurs calculées pendant la
   compilation et intégrées au résultat.
2. **Génération de code** — macros d’attribut, dérivations, macros de type
   fonction, macros déclaratives. Transformer une déclaration ou un arbre
   de tokens d’entrée en code source généré.
3. **Réflexion à la compilation** — inspecter les types, champs, variantes,
   implémentations de protocoles, attributs, le manifeste du projet, le
   graphe de dépendances. Piloter la génération de code à partir de ce
   qui existe déjà.
4. **Extension de littéraux** — littéraux étiquetés (`sql#"..."`,
   `rx#"..."`), suffixés (`120_px`, `100_ms`), d’interpolation
   (`sql"... {id}"`) et adaptatifs au contexte, tous fondés sur la même
   primitive.

Toutes quatre s’exécutent dans un environnement de compilation
déterministe et isolé en bac à sable, avec des exigences de capacités
explicites déclarées via la même clause `using [...]` que vous utilisez
pour l’injection de dépendances à l’exécution.

## Modèle mental en une image {#mental-model-in-one-picture}

```
source (.vr)
    │
    │  passe 1 : analyser chaque fichier, enregistrer chaque élément
    ▼
méta-registre  ────────┐
    │                  │
    │  passe 2 :       │  macros invoquées avec :
    │  expanser macros │  • infos de types complètes
    │                  │  • AST de ce qu’elles annotent
    │  ◄───────────────┘  • contexte d’hygiène
    ▼
AST expansé
    │
    │  passe 3 : vérification de types, CBGR, contextes, vérification
    ▼
VBC (Verum Bytecode) → interprète / AOT
```

L’architecture multi-passes résout le problème de l’œuf et de la poule :
les macros ont besoin des types pour les inspecter ; les types ont besoin
que les macros s’expansent d’abord. Verum contourne la difficulté en
**enregistrant tout avant de rien expanser**, afin que les deux passes
voient une image cohérente du programme. Voir [Modèle de
compilation](./compilation-model) pour les détails.

## Les formes de surface en un coup d’œil {#the-surface-forms-at-a-glance}

### Attributs — invocations à la compilation {#attributes-compile-time-invocations}

Chaque construction préfixée par `@` en Verum est une invocation
d’attribut, aiguillée vers une méta-fonction enregistrée :

```verum
@derive(Clone, Debug, Serialize)
@verify(formal)
@repr(C)
pub type User is {
    id: Int,
    name: Text,
    email: Text,
};
```

- `@derive(P)` — synthétiser un `implement P for T`. Voir
  [Dérivations](./derives) pour les derives fournis et comment écrire les
  vôtres.
- `@verify(strategy)` — définir la stratégie de vérification pour
  l’élément annoté.
- `@repr(C)` / `@repr(transparent)` / `@repr(align(N))` — contrôler la
  disposition mémoire.
- `@cfg(feature = "x")` — compilation conditionnelle.
- `@differentiable` — instrumentation pour la différentiation automatique.
- `@specialize(shape = [...])` — générer des variantes spécialisées par
  forme.
- Plus de quarante attributs standard sont fournis ; chacun d’eux est une
  `meta fn` que vous auriez pu écrire vous-même.

### `meta fn` — l’outil de base {#meta-fn-the-workhorse}

Une `meta fn` est une fonction exécutée à la compilation. Ses entrées
peuvent être des arbres de tokens ou des nœuds d’AST typés ; sa sortie
est un flux de tokens à épisser dans le programme.

```verum
meta fn square<T: Numeric>() -> TokenStream
    using [TypeInfo]
{
    let name = TypeInfo.simple_name_of<T>();
    quote {
        pub fn ${Ident.from(&f"square_{name.to_lower()}")}(x: ${lift_type(&TypeInfo.name_of<T>())})
            -> ${lift_type(&TypeInfo.name_of<T>())}
        {
            x * x
        }
    }
}
```

Une `meta fn` suit toutes les règles d’une fonction Verum ordinaire :
contextes déclarés, paramètres typés, bornes génériques, raffinements.
Les seules différences sont qu’elle s’exécute à l’étape 1 (compilation)
et que son corps est soumis au [méta-bac à
sable](./compilation-model#the-meta-sandbox).

### `quote { ... }` — construction structurée d’AST {#quote-structured-ast-construction}

Le quasi-quote de Verum. Les tokens à l’intérieur des accolades forment
l’AST de sortie ; les opérateurs d’épissure accèdent aux valeurs du
temps méta :

```verum
quote {
    pub fn ${name}(${params}) -> ${ret_type} {
        ${body}
    }
}
```

- `${expr}` épisse une valeur dans la syntaxe citée. Pour le code qui
  construit des tokens à partir de noms, de littéraux et de flux
  existants, voir les [constructeurs de flux de
  tokens](./quote-and-hygiene#building-token-streams).
- `$var` est le raccourci de `${var}` lorsque `var` est un identifiant.
- `$[for x in xs { ... }]` itère.
- `$(stage N){ expr }` évalue à une étape spécifique.
- `$$var` traverse une frontière d’étape (avancé ; voir
  [Quotation multi-étapes](./staging)).
- `lift(value)` est un sucre syntaxique pour épisser une valeur citable.

Référence complète : [Quote et hygiène](./quote-and-hygiene).

### Flux de tokens et nœuds d’AST {#token-streams-and-ast-nodes}

La face impérative du même mécanisme. Lorsqu’une macro doit inspecter son
entrée structurellement (on lui a donné une fonction, et la macro doit
connaître son type de retour), elle reçoit un nœud d’AST typé (`FnAst`,
`TypeAst`, `ExprAst`, …) plutôt qu’un `TokenStream` brut. L’API complète
est documentée sur la page [API de flux de tokens](./token-api).

### Gestionnaires de littéraux {#literal-handlers}

Les littéraux étiquetés (`sql#"..."`, `rx#"..."`), suffixés (`120_px`,
`2_MiB`) et interpolés (`sql#"SELECT * FROM t WHERE id = {x}"`) ne sont
que des méta-fonctions enregistrées pour une forme littérale. Vous pouvez
en ajouter de nouveaux ; les formes standard sont fournies sous forme de
modules ordinaires `core.tagged.*`. Voir [Gestionnaires de
littéraux](./literal-handlers) pour la taxonomie complète.

### Les quatre types de macros {#the-four-macro-kinds}

Verum propose quatre formes de surface pour les macros — derive,
attribut, de type fonction et déclarative. Elles diffèrent par leur
position syntaxique, les entrées qu’elles reçoivent et la forme de
sortie attendue. La page dédiée [Types de macros](./macro-kinds) couvre
chacune en profondeur ; voici la version en un paragraphe :

- **Derive** — `@derive(P)` sur un type ; reçoit l’AST du type ; émet
  des blocs `implement`.
- **Attribut** — `@name(args)` sur n’importe quel élément ; reçoit l’AST
  de l’élément ; émet des éléments transformés ou enveloppés.
- **De type fonction** — `@name(tokens)` en position d’expression ;
  reçoit des tokens arbitraires ; émet une expression ou un bloc. Verum
  utilise le même préfixe `@` que les attributs — il n’y a aucun suffixe
  `!` à la Rust nulle part en surface (voir EBNF §2.20.6).
- **Déclarative** — forme à règles de motifs `macro vec3 { ... }` ;
  reçoit des tokens filtrés par motif ; émet des tokens substitués par
  motif. Plus rapide à expanser, plus restreinte en puissance.

## Les quatorze contextes de compilation {#the-fourteen-compile-time-contexts}

Les capacités de chaque méta-fonction sont déclarées avec `using [...]`
à l’aide de la même syntaxe que les contextes d’exécution. Quatorze
méta-contextes de compilation sont fournis avec le langage :

| Contexte      | Rôle principal                                                        |
|---------------|-----------------------------------------------------------------------|
| `TypeInfo`    | Réflexion sur les types — nom, champs, variantes, taille, alignement  |
| `AstAccess`   | Inspection et émission d’AST ; manipulation de tokens                 |
| `CompileDiag` | Erreurs, avertissements, notes, aide, diagnostics structurés          |
| `Hygiene`     | `gensym`, portées call-site / def-site, gestion des marques           |
| `BuildAssets` | Lectures de fichiers limitées au projet (`load_text`, `load_bytes`)   |
| `MetaRuntime` | Configuration de compilation (OS/arch cible, drapeaux, limites)       |
| `MacroState`  | Mise en cache inter-invocations, état par compilation                 |
| `SourceMap`   | Manipulation de portées, suivi de provenance                          |
| `StageInfo`   | Méta-étape courante, étape cible, infos de traversée d’étape          |
| `ProjectInfo` | Champs du manifeste, membres du workspace, fonctionnalités activées   |
| `CodeSearch`  | Recherche de définitions / appelants / utilisations par motif         |
| `Schema`      | Validation structurelle du code généré                                |
| `DepGraph`    | Graphe de dépendances entre éléments                                  |
| `MetaBench`   | Micro-benchmarking des expansions de macros                           |

Chacun est un protocole typé doté de méthodes documentées. Utilisez
l’ensemble minimal dont vous avez besoin ; l’analyseur statique avertit
(`ML605 unused meta context`) des contextes déclarés mais jamais utilisés.
Surfaces complètes d’API sur **[stdlib → meta](/fr/docs/stdlib/meta)**.

## L’hygiène, en une phrase {#hygiene-in-one-sentence}

Les identifiants introduits à l’intérieur d’un `quote { ... }` ne
peuvent pas se résoudre accidentellement vers des liaisons de la portée de
l’appelant, et les identifiants *épissés* dans un quote conservent leur
site de liaison d’origine. La règle complète — marques, contextes
syntaxiques, échappatoires de capture explicite — figure sur la page
[Quote et hygiène](./quote-and-hygiene).

## La mise en étapes (staging), en un paragraphe {#staging-in-one-paragraph}

Une `meta fn` ordinaire est à l’étape 1 ; son corps peut contenir des
blocs `quote { ... }` qui ciblent l’étape 0 (le programme proprement dit).
Lorsque vous avez besoin d’une méta-fonction qui produit une autre
méta-fonction — pour des bibliothèques génératrices de bibliothèques, une
spécialisation par étapes ou la génération de tactiques — recourez à
`meta(2)` avec des `quote(2) { ... }` imbriqués. Les références
inter-étapes nécessitent `lift(value)` ou `$(stage N){ expr }`. Détails :
[Quotation multi-étapes](./staging).

## Le bac à sable méta, en un paragraphe {#the-meta-sandbox-in-one-paragraph}

Chaque `meta fn` s’exécute dans un bac à sable qui rejette les
entrées/sorties, l’horloge, l’aléatoire, le lancement de processus et les
variables globales mutables. La seule opération « externe » autorisée est
la lecture de fichiers à l’intérieur du projet via le contexte
`BuildAssets`. Le bac à sable garantit que la compilation est une fonction
pure de ses entrées, ce qui rend possibles les cogs porteurs de preuves,
le cache de compilation incrémentale et les compilations reproductibles.
Détails : [Modèle de compilation → bac à
sable](./compilation-model#the-meta-sandbox).

## Quel outil utiliser pour quel besoin {#when-to-reach-for-what}

| Problème                                                            | Outil                                               |
|---------------------------------------------------------------------|-----------------------------------------------------|
| Ajouter `Clone` / `Debug` à un type                                 | `@derive(...)`                                      |
| Générer des accesseurs (getters / setters)                          | derive personnalisé (`@proc_macro_derive(Accessors)`) |
| Tracer chaque appel à une fonction                                  | macro d’attribut (`@traced`)                        |
| Intégrer un calcul de compilation dans une constante                | `@const(expr)` ou une courte `meta fn`              |
| Introduire un littéral SQL / regex / URI typé                       | gestionnaire de littéraux étiquetés                 |
| Introduire un littéral numérique muni d’une unité                   | gestionnaire de littéraux suffixés                  |
| Échapper automatiquement des valeurs interpolées (SQL, HTML)        | gestionnaire d’interpolation                        |
| Filtrer une syntaxe par motif vers une syntaxe plus simple          | macro déclarative (`macro name { rule => ... }`)    |
| Construire un DSL nécessitant la réflexion sur les types            | macro de type fonction avec `TypeInfo`              |
| Générer du code depuis un fichier de schéma externe                 | macro d’attribut avec `BuildAssets` + `Schema`      |
| Publier une bibliothèque exportant des protocoles dérivables        | `@meta_macro(derive = "...")` + publication         |
| Produire une méta-fonction depuis une autre méta-fonction           | `meta(2) fn ... -> quote(2) { ... }`                |

## Un petit exemple complet {#a-complete-small-example}

Un `@derive(UrlLike)` qui synthétise `to_url_query()` et
`from_url_query()` pour un type enregistrement, en appliquant le
protocole `UrlEncode` à chaque champ :

```verum
@proc_macro_derive(UrlLike)
pub meta fn derive_url_like<T>() -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_error(
            &f"@derive(UrlLike) requires at least one field on {name}",
            Span.current()
        );
        return TokenStream.empty();
    }

    let tmp = Hygiene.gensym("parts");

    quote {
        implement UrlLike for ${name} {
            fn to_url_query(&self) -> Text {
                let mut $tmp = List<Text>.new();
                $[for f in fields.iter() {
                    $tmp.push(&f"{${lift(f.name.to_text())}}={percent_encode(&self.${f.name}.to_text())}");
                }]
                $tmp.join(&"&")
            }

            fn from_url_query(q: &Text) -> Result<Self, UrlError> {
                let map = parse_url_query(q)?;
                Result.Ok(Self {
                    $[for f in fields.iter() {
                        ${f.name}: map.get(${lift(f.name.to_text())})
                            .ok_or(UrlError.missing(${lift(f.name.to_text())}))
                            .and_then(|v| percent_decode(v))?,
                    }]
                })
            }
        }
    }
}
```

`percent_encode` / `percent_decode` sont des fonctions LIBRES dans
`core.net.url`, et non des méthodes de `Text` — il n’existe ni
`url_encode` ni `url_decode`. `percent_decode` renvoie un
`Result<Text, UrlError>`, ce qui explique pourquoi la branche de décodage
passe par `and_then` plutôt que par un second `?` sur la recherche dans
la table.

Utilisation :

```verum
@derive(UrlLike)
type SearchRequest is { q: Text, page: Int, per_page: Int };

let r = SearchRequest { q: "verum", page: 1, per_page: 20 };
let qs = r.to_url_query();           // "q=verum&page=1&per_page=20"
let back = SearchRequest.from_url_query(&qs)?;
```

Tout ce qui figure sur cette page — hygiène, `TypeInfo`, `CompileDiag`,
épissure de quote, itération sur les champs, diagnostics sensibles à
l’échappement — fonctionne dans cette unique méta-fonction de 30 lignes.

## Observabilité {#observability}

- `verum expand-macros [--filter "@name"] [--show-hygiene] [--stages]`
  — **non implémenté** ; voir la note ci-dessous.

:::warning{title="`verum expand-macros` n’existe pas"}
`verum expand-macros --help` répond
`error: unrecognized subcommand`, et le nom n’apparaît nulle part dans
`verum --help`. Il n’existe aucune commande d’affichage de l’expansion des
macros aujourd’hui — ni sous ce nom ni sous `expand`.
:::
- Les diagnostics `CompileDiag` participent au pipeline d’erreurs standard
  (`verum build`, LSP, CI).
- Le temps et la consommation mémoire de chaque méta-invocation sont
  visibles avec `verum build --timings` et transmis à `MetaBench` sur
  demande.

## Pour aller plus loin {#further-reading}

La suite de la section métaprogrammation :

- **[Modèle de compilation](./compilation-model)** — architecture
  multi-passes, bac à sable, garanties de déterminisme, budgets.
- **[Types de macros](./macro-kinds)** — les quatre formes de surface,
  quand choisir chacune, règles de composition.
- **[Quote et hygiène](./quote-and-hygiene)** — `quote { ... }`,
  opérateurs d’épissure, hygiène par marques, attributs de capture.
- **[Quotation multi-étapes](./staging)** — quotation multi-étapes,
  `lift`, références inter-étapes, échappement `$$`.
- **[API de flux de tokens](./token-api)** — `TokenStream`, `Ident`,
  `Literal`, `FnAst`, `TypeAst`, `CompileDiag`, `Span`.
- **[Catalogue des derives](./derives)** — les neuf derives fournis avec
  la sémantique exacte du code généré.
- **[Gestionnaires de littéraux](./literal-handlers)** — littéraux
  étiquetés, suffixés, d’interpolation et adaptatifs au contexte.
- **[Codes d’erreur](./error-codes)** — chaque `M4xx`, `M5xx`, `ML6xx` et
  `E4xxx` émis par le méta-sous-système.

Et dans les sections associées :

- **[Attributs](/fr/docs/language/attributes)** — la référence
  utilisateur des attributs.
- **[Référence → méta-fonctions](/fr/docs/reference/meta-functions)**
  — les primitives à préfixe `@` (`@const`, `@cfg`, `@stringify`, …).
- **[Référence → registre des attributs](/fr/docs/reference/attribute-registry)**
  — chaque `@` standard avec sa cible et sa sémantique.
- **[stdlib → meta](/fr/docs/stdlib/meta)** — la surface d’API de chaque
  méta-contexte.
- **[Guide pratique → écrire un derive](/fr/docs/cookbook/write-a-derive)**
  — parcours orienté tâche.
- **[DSL de preuve](/fr/docs/language/proof-dsl)** — comment le système
  de tactiques se compose avec le méta-système.
