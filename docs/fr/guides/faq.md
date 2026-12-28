---
sidebar_position: 1
title: FAQ
description: Réponses aux questions que vous vous posiez avant l'installation.
locale: "fr"
canonicalId: "guides/faq"
canonicalSha256: "6693dc85d640b143"
slug: "/fr/docs/guides/faq"
---

# Foire aux questions {#frequently-asked-questions}

## Démarrage rapide {#quick-start}

Combinez un type de raffinement (`MetricValue`), des collections sémantiques
(`List<T>`) et des références empruntées de niveau 0 par défaut
(`&List<MetricValue>`) dans un exemple minimal exécutable :

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## Langage {#language}

### Quelle est la stabilité actuelle ? {#what-is-the-current-stability}

L'ensemble des fonctionnalités de base documentées est implémenté et exercé par
la suite de conformité : types de raffinement, types dépendants, HoTT cubique,
vérification SMT, interpréteur VBC et compilation AOT LLVM sont tous livrés
dans un unique binaire `verum`. Des aspérités subsistent autour des
fonctionnalités les plus récentes (normalisation cubique, GPU MLIR).
Attendez-vous à quelques frottements propres aux premiers utilisateurs.

### Quelle est sa rapidité ? {#how-fast-is-it}

Les compilations LLVM-AOT maintiennent un **seuil de parité avec le C natif (1×)** : toute charge
de travail en deçà de la parité est traitée comme un défaut à corriger, et non comme une plage
acceptable. Le
[modèle de références CBGR](/fr/docs/language/cbgr) vise un objectif de
conception **< 15 ns** pour les déréférencements de niveau 0 non promus —
imperceptible dans la plupart du code et entièrement éliminé (`0 ns`) lorsque
l'analyse d'échappement promeut les références en `&checked T`.

### Puis-je l'utiliser pour l'embarqué / le bare-metal ? {#can-i-use-it-for-embedded-bare-metal-work}

Oui. La bibliothèque standard sépare les cibles autonomes et minimales avec
`@cfg(runtime = "embedded")` (pile uniquement, sans tas) et
`@cfg(runtime = "none")` (sans runtime, `core/sys/no_runtime.vr`) ; dans
`verum.toml`, `[runtime]` configure le comportement à l'exécution (`cbgr_mode`,
`async_scheduler`, `heap_policy`, etc.) plutôt que de prendre une clé chaîne
`runtime = "..."` — consultez
[Niveaux et profils d'exécution](/fr/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
pour la matrice exacte des profils et les limitations actuelles des sélecteurs
CLI. Les programmes AOT générés requièrent des appels système directs sous
Linux/FreeBSD, libSystem sous macOS, kernel32/ntdll sous Windows, et des
primitives bare-metal pour les cibles embarquées. Des lacunes d'implémentation
native subsistent ; consultez le [statut AOT sans libc](/fr/docs/architecture/no-libc-architecture)
avant de compter sur un artefact pour un déploiement autonome. La CLI hôte
et l'interpréteur ont une exigence distincte de compatibilité sur OS propre et
peuvent utiliser la libc.

### Y a-t-il un ramasse-miettes (garbage collector) ? {#does-it-have-garbage-collection}

Non. CBGR (références générationnelles à capacités) constitue le modèle mémoire : possession unique (`Heap<T>`),
partage à comptage de références atomique (`Shared<T>`) et références empruntées
(`&T`) portant un compteur de génération vérifié au déréférencement
(objectif de conception `< 15 ns`, ou `0 ns` en cas de promotion par l'analyse
d'échappement). Aucune pause de GC.

### Qu'en est-il de l'asynchrone ? {#what-about-async}

Pris en charge nativement : `async fn`, `.await`, exécuteur à vol de travail, canaux
asynchrones, diffusion (`broadcast`) et sémaphores, concurrence structurée via
`nursery`, et `select` comme expression mot-clé (aux côtés des primitives
synchrones `Mutex` et `RwLock` dans `core.sync`). Voir
[async](/fr/docs/stdlib/async).

### Cela fonctionne-t-il sous Windows / macOS / Linux ? {#does-it-work-on-windows-macos-linux}

Les trois, ainsi que WASM, l'embarqué et sans runtime. Les cibles iOS et Android
ne sont pas encore prises en charge.

---

## Vérification {#verification}

### Est-ce un assistant de preuve ? {#is-this-a-theorem-prover}

Il est *capable* de preuves du niveau d'un assistant de preuve (voir
[preuves](/fr/docs/verification/proofs)), mais vous n'êtes pas obligé d'y recourir.
La majeure partie du code utilise des [types de raffinement](/fr/docs/language/refinement-types) +
`@verify(formal)`, ce qui s'apparente à un « typage très fort » plutôt qu'à de la
« démonstration de théorèmes ».

### Dois-je tout prouver ? {#do-i-have-to-prove-everything}

Non. La vérification est un [spectre](/fr/docs/foundations/gradual-verification).
Les profils `application` et `systems` utilisent `runtime` par défaut (tandis que
le profil `research` utilise `formal` par défaut en `dev`/`test` et `certified`
en `release`, et `[verify].default_strategy` vaut `"formal"` par défaut). Vous
n'activez `@verify(static)`, `@verify(formal)` ou plus fort que là où cela
compte.

### Quel solveur SMT utilise-t-il ? {#which-smt-solver-does-it-use}

La couche langage est indépendante du backend. La chaîne d'outils embarque
des adaptateurs de solveurs derrière le routeur de capacités : différentes théories
(LIA / vecteurs de bits / tableaux vs chaînes, arithmétique non linéaire, SyGuS,
recherche de modèles finis) sont routées vers différents adaptateurs ; `@verify(thorough)`
effectue une validation croisée entre eux.
Voir [routage SMT](/fr/docs/verification/smt-routing).

### Que se passe-t-il lorsque le solveur expire ? {#what-happens-when-the-solver-times-out}

10 s par défaut par obligation (`solver_timeout_ms = 10000`). En cas
d'expiration, le mécanisme de repli réessaie avec un autre solveur.
Configurable dans `verum.toml [verify]` via `solver_timeout_ms` et des profils
nommés `[verify.profiles.<name>]` (sélectionnés avec `--verify-profile <name>` ;
notez que `[verify.modules.*]` est analysé par anticipation et n'est pas encore
raccordé à la répartition).

### Puis-je vérifier les preuves d'une bibliothèque externe sans revérifier ? {#can-i-check-proofs-of-an-external-library-without-re-verifying}

Oui — grâce au code porteur de preuves (proof-carrying code). Une archive VBC intègre des `ProofCertificate`
pour ses obligations ; un consommateur vérifie le paquet hors ligne sans
exécuter l'ensemble du compilateur. Voir
[proof → PCC](/fr/docs/stdlib/proof#proof-carrying-code-pcc-vr).

---

## Types {#types}

### Les types de raffinement ont-ils vraiment un coût nul à l'exécution ? {#do-refinement-types-really-have-zero-runtime-cost}

Oui. Chaque raffinement est effacé après la vérification de types. La valeur est simplement
un `Int` (ou le type de base concerné) à l'exécution.

### Puis-je les utiliser pour la modélisation métier ? {#can-i-use-them-for-domain-modelling}

C'est leur usage principal :

```verum
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

Pour les formats d'expressions régulières complets tels que les adresses
e-mail, validez à la frontière avec `core.text.regex.Regex.new` et enveloppez
le résultat dans un newtype. Voir [modèles de raffinement](/fr/docs/cookbook/refinements).

### Quelle est la différence entre `List<T>` et `Vec<T>` ? {#what-s-the-difference-between-list-and-vec}

Il n'y a pas de `Vec`. [Honnêteté sémantique](/fr/docs/foundations/semantic-honesty) :
les types décrivent le sens, pas la disposition mémoire. `List<T>` désigne le sens
d'une collection ordonnée. L'implémentation par défaut est un tampon contigu
extensible ; celle de demain pourrait être différente — sans modification
du code source.

### Puis-je toujours faire des opérations bas niveau non sûres ? {#can-i-still-do-unsafe-low-level-stuff}

Oui : `&unsafe T`, `*const T`, `*mut T`, `*volatile T`, `unsafe fn`,
blocs `extern "C"`. Utilisés pour la FFI, les E/S mappées en mémoire, les implémentations
d'allocateurs et les primitives dans `core.mem`.

---

## Outillage {#tooling}

### Prise en charge IDE ? {#ide-support}

LSP 3.17 complet. Extension VS Code ([Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)), configuration Neovim,
configuration Emacs `lsp-mode` dans [Installation](/fr/docs/getting-started/installation).
Fonctionnalités : diagnostics en temps réel avec contre-exemples, complétion,
indications de types en incrustation (inlay hints), indications de niveau de référence CBGR, indications de raffinement,
corrections rapides.

### Débogueur ? {#debugger}

`verum dap` implémente le Debug Adapter Protocol. Fonctionne avec tout
frontal compatible DAP (VS Code, nvim-dap, IntelliJ).

### Registre de paquets ? {#package-registry}

`verum package publish`, `search` et `install` utilisent l'URL
`[registry].index` du projet. Le service de registre et le flux complet de la publication à la compilation
sont en cours de développement. La publication des sources accepte les dépendances de registre versionnées ;
les dépendances locales et Git doivent être remplacées explicitement avant
la publication. Le manifeste CLI rejette les champs de dépendance IPFS. Voir
[Paquets Cog](/fr/docs/tooling/cog-packages) pour les commandes prises en charge et les limitations.

### Puis-je écrire un binaire unique qui appelle du code C ? {#can-i-write-one-binary-that-calls-out-to-c}

Oui. Bloc `extern "C"` accompagné d'un contrat de frontière (préconditions,
effets mémoire, sûreté des fils d'exécution, transfert de propriété, protocole d'erreur).
Voir [FFI](/fr/docs/language/ffi).

### Où est `cargo add` ? {#where-s-cargo-add}

`verum deps add <dep>`. Commandes complètes de la chaîne d'outils : voir
[référence CLI](/fr/docs/reference/cli-commands).

---

## Apprentissage {#learning}

### Par où commencer ? {#where-do-i-start}

1. [Installation](/fr/docs/getting-started/installation) (`curl ... | sh`).
2. [Hello, World](/fr/docs/getting-started/hello-world) (5 minutes).
3. [Tour du langage](/fr/docs/getting-started/tour) (10 minutes).
4. Choisissez une [recette du cookbook](/fr/docs/cookbook) qui ressemble à votre tâche.
5. Lisez la [philosophie](/fr/docs/foundations/principles) lorsque vous souhaitez
   comprendre *pourquoi*.

### Je connais Rust / TypeScript / Go. Où se trouve le tableau de référence rapide ? {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [Depuis Rust](/fr/docs/migrating/from-rust)
- [Depuis TypeScript](/fr/docs/migrating/from-typescript)
- [Depuis Go](/fr/docs/migrating/from-go)

### Quel est l'ordre d'étude recommandé pour les fonctionnalités avancées ? {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **Types de raffinement** — utilisés partout ; commencez par là.
2. **Système de contextes** — `using [...]` remplace les variables globales.
3. **Concurrence structurée** — `nursery`, `select`.
4. **Références à trois niveaux** — le CBGR est invisible au début ; lorsque
   les performances comptent, passez à `&checked T`.
5. **`@verify(formal)`** — annotez une fonction critique ; observez ce que
   le solveur vous indique.
6. **Types dépendants / cubiques** — utilisez-les lorsque vous avez une
   raison concrète.

---

## Conception {#design}

### Pourquoi pas de `null` ? {#why-no-null}

Parce que la nullabilité par défaut mène à des erreurs à un milliard de dollars.
`Maybe<T>` fait de l'absence un cas explicite que le compilateur vous oblige
à traiter.

### Pourquoi trois niveaux de référence ? {#why-three-reference-tiers}

Parce qu'avec un seul niveau, soit on paie toujours la vérification (objectif de
conception `< 15 ns` — faible, mais pas gratuit dans une boucle chaude), soit on
ne paie jamais rien (trop peu sûr par défaut).
L'analyse d'échappement
promeut automatiquement `&T` en `&checked T` lorsque c'est prouvablement sûr ; vous
gardez l'ergonomie, le compilateur fait le travail.

### Pourquoi `@` et non `!` pour les macros ? {#why-not-for-macros}

Parce que `!` est réservé au NON logique et au type jamais (`never`), Verum
utilise le préfixe `@` de façon uniforme pour les constructions à la compilation
(`@derive`, `@cfg`, `@verify` et les macros définies par l'utilisateur telles que
`@sql_query`), tandis que les opérations intégrées comme `print(...)` et
`assert(...)` sont des fonctions ordinaires et que `f"..."` est un littéral de
format.

### Pourquoi nommer le gestionnaire de paquets `cog` ? {#why-name-the-package-manager-cog}

Parce que « package » est surchargé, « crate » est pris, et qu'un **cog** (engrenage) est
une pièce qui s'engrène avec d'autres pour entraîner une machinerie plus vaste. La
métaphore a mérité sa place.

### Pourquoi le latin ? {#why-latin}

*Verum* signifie « vérité ». Le langage est bâti pour rendre les vérités d'un programme
vérifiables mécaniquement. Et c'est le nom distinctif le plus court
que nous ayons pu trouver.

---

## Voir aussi {#see-also}

- **[Dépannage](/fr/docs/guides/troubleshooting)** — quand les choses
  tournent mal.
- **[Bonnes pratiques](/fr/docs/guides/best-practices)** — comment les utilisateurs
  expérimentés structurent leur code.
- **[Philosophie](/fr/docs/foundations/principles)** — les fondements de conception.
