---
sidebar_position: 2
title: Modèle de compilation
description: Comment le compilateur Verum planifie la métaprogrammation — architecture multi-passes, bac à sable méta, garanties de déterminisme.
locale: "fr"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "286138f115111709"
slug: "/fr/docs/language/meta/compilation-model"
---

# Le modèle de compilation de la métaprogrammation {#the-metaprogramming-compilation-model}

La métaprogrammation n’est pas un ajout tardif en Verum ; le compilateur est
conçu autour d’elle. Cette page est l’explication fondamentale de
**comment** le code de compilation s’exécute, **quand** il s’exécute, **ce qu’il** est
autorisé à faire et **pourquoi** ces contraintes existent. Si vous souhaitez
écrire une macro, un derive ou un gestionnaire de littéraux, vous devriez lire cette
page avant toute autre dans la section métaprogrammation.

## Le problème de l’œuf et de la poule {#the-chicken-and-egg-problem}

Un pipeline de compilation naïf ressemble à ceci :

1. Analyser syntaxiquement l’ensemble du fichier source.
2. Résoudre chaque identifiant dans une table des symboles entièrement peuplée.
3. Vérifier le type de chaque expression.
4. Développer les macros… attendez.

Si l’expansion des macros arrive en dernier, comment l’étape 2 peut-elle résoudre un appel à une macro
qui n’a pas encore été développée ? Si l’expansion des macros arrive en premier, comment
la macro peut-elle inspecter les types dont elle a besoin pour générer du code ?

Verum résout ce problème avec un **modèle de compilation multi-passes** qui
inverse l’ordre habituel et exécute l’enregistrement inter-fichiers avant toute
vérification de type par fonction. L’ordre est le suivant :

### Passe 1 — Analyse syntaxique + Enregistrement {#pass-1-parse-register}

Chaque fichier du cog (et ses dépendances transitives) est analysé en
parallèle. Chaque travailleur de la passe 1 :

- Construit l’AST de son fichier.
- Parcourt les déclarations de haut niveau et enregistre chaque `type`,
  `fn`, `meta fn`, `context`, `protocol` et `@meta_macro` dans un
  **registre méta** indexé par chemin pleinement qualifié.
- Enregistre la liste d’attributs de chaque élément, ses paramètres génériques et sa
  signature — mais *pas* son corps.
- Enregistre quelles invocations d’`@`-attributs apparaissent dans le fichier et
  quels sont leurs arguments.

À la fin de la passe 1, le compilateur connaît chaque nom que le programme
définit, chaque macro qu’il devra invoquer et l’endroit où chaque
invocation apparaît — mais pas encore ce que fait le corps de chaque fonction.

### Passe 2 — Expansion des macros {#pass-2-expand-macros}

Le registre méta issu de la passe 1 est maintenant l’oracle pour la résolution pendant
l’expansion. Pour chaque invocation d’`@`-attribut dans le programme :

1. Rechercher la `meta fn` de la macro dans le registre.
2. Analyser les arguments de l’invocation en tant qu’arbres de jetons.
3. Exécuter la méta-fonction dans le **bac à sable méta** (voir ci-dessous) avec
   ces jetons en entrée.
4. Recevoir un `TokenStream` en sortie.
5. Greffer la sortie dans l’AST à la place de l’invocation
   originale.

L’expansion s’effectue de bas en haut lorsqu’elle est imbriquée et itère jusqu’au point fixe
lorsque la sortie d’une macro contient d’autres invocations de macros. Le
compilateur impose une profondeur maximale d’expansion pour éviter une
récursion incontrôlée ; voir **Budget de temps de compilation** ci-dessous.

### Passe 3 — Analyse sémantique {#pass-3-semantic-analysis}

Ce n’est qu’après l’expansion de toutes les macros que le compilateur exécute l’inférence
de types, la vérification des raffinements, l’analyse CBGR, la vérification des contextes et
le reste du pipeline sémantique sur l’**AST entièrement développé**.
Tout ce que le programmeur voit dans les messages d’erreur, tout ce que le LSP
affiche dans les infobulles au survol, opère sur cette forme développée.

### Pourquoi cet ordre est important {#why-this-order-matters}

- **La résolution de noms inter-fichiers fonctionne** sans système de build
  séparé : une macro dans le fichier *A* peut référencer un type défini dans le fichier
  *B* car la passe 1 a enregistré les types de *B* avant que la passe 2 ne développe
  les invocations de macros de *A*.
- **L’information de type disponible pour les macros** est précise : `TypeInfo.
  fields_of<T>()` dans un derive voit les champs que le programmeur a
  déclarés, et non un substitut à moitié formé.
- **Les erreurs imputent la faute au bon endroit** : une erreur de type dans un
  corps de fonction généré pointe vers la ligne `quote { ... }` qui l’a
  produit, et non vers le site d’appel. Le mécanisme de mappage des intervalles (*spans*)
  suit la provenance à travers chaque greffe.

### La résolution inter-fichiers en pratique {#cross-file-resolution-in-practice}

```verum
// fichier : domain/user.vr
pub type User is { id: Int, name: Text, email: Text };

// fichier : api/endpoints.vr
mount domain.user;

@derive(Serialize, Deserialize)       // la passe 1 enregistre @derive,
pub type UserDto is User;             // la passe 1 enregistre UserDto,
                                      // la passe 2 développe @derive en utilisant
                                      // à la fois les champs de User (du
                                      // fichier domain/user.vr) et la
                                      // déclaration de UserDto
```

Un compilateur en une seule passe obligerait le programmeur à ordonner manuellement
les fichiers ou à déclarer à l’avance les types manuellement. Verum n’exige ni l’un ni l’autre.

## Le bac à sable méta {#the-meta-sandbox}

Une `meta fn` s’exécute à l’intérieur du compilateur. Si une méta-fonction pouvait effectuer
des E/S réseau, lire l’horloge ou lancer des sous-processus arbitraires, la
sortie du compilateur cesserait d’être une fonction pure de ses entrées — deux
compilations de la même source sur deux machines pourraient produire des
binaires différents. C’est rédhibitoire pour un langage dont le modèle de distribution
de cogs repose sur la compilation déterministe et les artefacts porteurs
de preuves.

Verum impose un **bac à sable** sur chaque méta-fonction. Le bac à sable est
appliqué à **trois couches** : analyseur syntaxique, interpréteur et vérificateur de types.
Échapper à une couche ne suffit pas à le contourner.

### Ce que le bac à sable autorise {#what-the-sandbox-allows}

| Catégorie             | Opérations autorisées                                                |
|-----------------------|----------------------------------------------------------------------|
| Arithmétique          | Tous les opérateurs, tous les types numériques                       |
| Collections           | `List`, `Map`, `Set`, `Text` — API complètes                         |
| Quoting               | `quote { ... }`, `unquote`, manipulation d’arbres de jetons          |
| Réflexion             | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`      |
| Diagnostics           | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `abort`       |
| Hygiène               | `Hygiene.gensym`, `call_site`, `def_site`                            |
| Ressources de build   | `BuildAssets.load_text`, `load_bytes` — *restreints au répertoire du projet* |
| Cache                 | `MacroState.cache_get` / `cache_put` — indexé par empreinte d’entrée |
| Calcul parallèle      | `meta async fn` pour le travail parallèle lié au CPU à la compilation |

### Ce que le bac à sable interdit {#what-the-sandbox-forbids}

| Catégorie             | Opérations interdites                                                |
|-----------------------|----------------------------------------------------------------------|
| E/S réseau            | `tcp_connect`, `http.get`, `udp_bind`, tout ce qui traverse un socket |
| E/S fichiers (hors)   | Tout chemin hors du répertoire du projet ou de ses racines d’actifs déclarées |
| Horloge / aléatoire   | `Clock.now`, `Random.next`, `Time.monotonic` — non déterministes     |
| Lancement de processus| `Process.spawn`, `Command.run`, FFI vers `execve`                    |
| Globales mutables     | Il n’y en a aucune au départ ; toute tentative d’en synthétiser est interceptée |
| Lancement de threads  | `spawn` nu est rejeté ; seule `meta async fn` est autorisée, et uniquement pour du travail parallèle lié au CPU |

Le bac à sable n’est **pas une vérification de permission à l’exécution**. Les opérations
interdites sont *rejetées statiquement* — dès qu’un corps de méta-fonction
en référence une, l’analyseur syntaxique ou l’interpréteur lève une
`SandboxError` qui mentionne l’appel interdit et indique l’alternative
autorisée.

### Garanties de déterminisme {#determinism-guarantees}

Grâce au bac à sable, les garanties suivantes s’appliquent :

1. **Sortie déterminée par les entrées.** Une méta-fonction appelée avec les mêmes
   arbres de jetons en entrée et le même contenu `BuildAssets` produit la
   même sortie, bit pour bit, à chaque compilation et sur chaque machine.
2. **Mise en cache possible.** Le cache de compilation incrémentale peut calculer
   l’empreinte des entrées d’une méta-fonction et réutiliser sa sortie précédente mot pour mot.
   `MacroState.cache_put` est un cache *explicite* que la `meta fn`
   contrôle ; le compilateur maintient également un cache *implicite* indexé sur
   l’empreinte complète des entrées.
3. **Compilations reproductibles.** Deux compilations du même cog sur deux
   machines différentes (ou à deux jours d’intervalle sur la même machine) produisent
   une sortie VBC (Verum Bytecode) identique. Certificats de preuve, décalages d’octets et
   métadonnées intégrées correspondent tous.
4. **Sûr à distribuer.** Parce que la charge utile VBC d’un cog est une fonction
   pure de sa source, un consommateur de cog peut valider le certificat de
   preuve par rapport à la source sans faire confiance à la machine de compilation
   de l’auteur.

### `BuildAssets` — l’exception stricte pour les E/S fichiers {#buildassets-the-narrow-file-i-o-exception}

La lecture de fichiers est un cas particulier. Un script de build qui charge `VERSION` ou
intègre un schéma est un motif légitime et courant. Le contexte `BuildAssets`
expose une API d’E/S fichiers à portée restreinte :

```verum
meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(&f"failed to read VERSION: {e}", Span.current());
            TokenStream.empty()
        }
    }
}
```

Sémantique :

- Les chemins sont toujours résolus par rapport à la racine du manifeste du cog ou
  par rapport à un répertoire explicitement listé dans la section `[assets]` de
  `verum.toml`. Les chemins absolus et les chemins contenant des segments `..` sont
  rejetés.
- Les lectures sont enregistrées dans le graphe de dépendances du build. Modifier un
  actif invalide toute macro utilisant `BuildAssets` qui l’a lu.
- Aucune API d’écriture n’existe. Les méta-fonctions ne peuvent pas modifier le système de fichiers.

## Méta-fonctions asynchrones {#meta-async-functions}

Une `meta async fn` est le seul moyen d’exécuter du travail en parallèle à la compilation.
Elle est destinée aux méta-calculs **liés au CPU** qui peuvent être
décomposés — exécuter cinquante derives indépendants pour cinquante types, par
exemple, ou analyser cinquante schémas GraphQL.

```verum
meta async fn generate_all<T: TypeList>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let types = T.enumerate();
    let streams = types.iter()
        .par_map(|t| generate_one(t).await)   // exécute le travail méta en parallèle
        .collect();
    TokenStream.concat(streams)
}
```

Les règles du bac à sable ne s’assouplissent pas à l’intérieur de `meta async`. En particulier,
`meta async fn` **ne peut pas** être utilisée pour effectuer des E/S concurremment — car
elle ne peut pas faire d’E/S du tout. Le compilateur l’impose au niveau des types :
à l’intérieur d’une méta-fonction, `Http`, `FileSystem`, `Database` et les autres
contextes d’exécution ne sont pas dans la portée.

## Le linter méta {#the-meta-linter}

Au-delà du bac à sable strict, une passe d’analyse statique avertit sur les motifs
qui sont *autorisés mais suspects*. Exemples :

- Une macro derive qui lit un champ privé du type pour lequel elle dérive.
  Habituellement un bogue dans le derive.
- Une méta-fonction qui se développe récursivement sans cas de base.
  Le compilateur impose de toute façon une limite de profondeur, mais le lint
  le détecte plus tôt.
- Une macro d’attribut dont la sortie contient une `@-invocation` qui
  ne peut pas être résolue à l’étape courante.
- Une `meta fn` qui est observablement non déterministe malgré le
  bac à sable — p. ex. en s’appuyant sur l’ordre d’itération d’une `Map` avec une
  clé non typée.

Les signalements du linter sont visibles dans la sortie de `verum build` et dans le LSP.
L’ensemble actif est configuré sous `[meta.linter]` dans
`verum.toml` ; les vérifications individuelles peuvent être tues avec des
attributs `@allow(...)` au site de déclaration de la méta-fonction.
Voir la page [Diagnostics](./error-codes) pour la liste faisant autorité
des catégories de diagnostics.

## Observabilité — `--show-expansions` {#observability-show-expansions}

:::note{title="Non implémenté"}

`--show-expansions` n’est pas un drapeau que `verum build` ou `verum check`
accepte aujourd’hui — tous deux répondent `error: unexpected argument
'--show-expansions' found`. La section ci-dessous décrit l’outil
prévu.

:::

Le code exécuté à la compilation est par nature caché des débogueurs d’exécution.
Passer `--show-expansions` à `verum build` (ou `verum check`)
affiche la source post-expansion pour chaque invocation de macro de la
compilation, avec les jetons générés marqués par un commentaire
`/* generated by @derive(Clone) at src/user.vr:3 */` qui
remonte à l’invocation.

La même information est disponible interactivement via le LSP —
survolez une invocation de macro pour voir son expansion en ligne dans
l’éditeur.

## Budget de temps de compilation {#compilation-time-budget}

La métaprogrammation a un coût, et ce coût est visible. Quatre limites
s’appliquent :

- **Limite de temps** — une invocation unique de méta-fonction reçoit un
  budget par défaut de 10 secondes.
- **Limite de mémoire** — le tas d’une méta-fonction unique est plafonné à
  256 Mo par défaut.
- **Limite de profondeur** — la récursion des méta-fonctions est plafonnée par défaut
  à 256 appels de profondeur.
- **Vérification de déterminisme** — si le cache de compilation incrémentale
  signale un jour que deux invocations ayant des empreintes identiques ont
  produit une sortie différente, la compilation avorte plutôt que de mettre en cache
  le résultat. C’est un filet de sécurité ; l’atteindre indique un
  bogue du compilateur.

Chaque limite est ajustable par fonction avec un méta-attribut
appliqué à la méta-fonction elle-même :

```verum
@meta[recursion_limit = 1000]
meta fn deep_walker(node: AstNode) -> TokenStream { ... }

@meta[timeout = 60_000]        // 60 secondes
@meta[memory   = 1024]         // 1 Go
meta fn heavy_codegen(schema: Text) -> TokenStream { ... }
```

Augmenter ces limites en production est rarement la bonne réponse ;
habituellement cela signifie que la macro devrait mettre en cache les résultats intermédiaires via
`MacroState.cache_*` ou être découpée en plusieurs invocations plus petites.
Lorsqu’une limite est atteinte, le diagnostic identifie la méta-fonction
fautive, son budget configuré et le point auquel le budget
a été épuisé.

## Voir aussi {#see-also}

- **[Sortes de macros](./macro-kinds)** — derive, attribut, de type fonction,
  déclarative — les quatre formes de surface et quand utiliser chacune.
- **[Quote et hygiène](./quote-and-hygiene)** — comment `quote { ... }`
  construit des arbres de jetons et comment le modèle d’hygiène empêche la capture.
- **[Étagement](./staging)** — quotes à N niveaux, `lift`, références
  inter-niveaux.
- **[API de flux de jetons](./token-api)** — les types `TokenStream`, `Ident`,
  `Literal` et `Span` manipulés par les méta-fonctions.
- **[Codes d’erreur](./error-codes)** — chaque code M4xx, M5xx, ML6xx
  émis par le sous-système méta.