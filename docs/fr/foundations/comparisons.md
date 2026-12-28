---
sidebar_position: 4
title: Comparaisons
description: "Positionnement de Verum face à Rust, OCaml, Swift, Idris, Dafny et F*."
locale: "fr"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/fr/docs/foundations/comparisons"
---

# Comment Verum se compare {#how-verum-compares}

Un positionnement face aux langages dont Verum emprunte les idées et
dont il est le plus susceptible d’attirer les utilisateurs. Les positions
sont honnêtes : lorsqu’un langage concurrent est le bon choix pour une
tâche, cette page le dit clairement.

## Démarrage rapide {#quick-start}

Découvrez la combinaison propre à Verum — types sémantiques, contraintes de raffinement et injection de dépendances explicite `using [...]` — à l’œuvre dans un court programme :

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## Sélecteur rapide : quel langage pour quelle charge de travail {#which-language-for-which-workload}

| Charge de travail | Meilleur choix | Pourquoi |
|---|---|---|
| Services système vérifiés, API, parseurs, moteurs BD/crypto sans annotations de durée de vie | **Verum** | AOT LLVM natif + sûreté CBGR + raffinements de première classe, contextes et vérification SMT graduelle |
| Code temps réel dur / noyau nécessitant dès aujourd’hui un écosystème mature à borrow-checker | **Rust** | Écosystème `crates.io` mature et chaîne d’outils borrow-checker éprouvée |
| Applications pour l’écosystème Apple et frameworks d’interface | **Swift** | Intégration native Cocoa/SwiftUI et outillage du SDK Apple |
| Mathématiques pures vérifiées mécaniquement et preuve interactive de théorèmes avant tout | **Lean 4 / Idris 2 / F\*** | Écosystèmes dédiés aux assistants de preuve et bibliothèques de tactiques |
| Enseignement ou vérification d’algorithmes autonomes sans E/S système natives | **Dafny** | Langage léger axé sur la vérification ciblant des environnements d’exécution managés |

## Tableau récapitulatif {#tl-dr-table}

| Fonctionnalité / Critère             | Verum             | Rust          | Swift             | OCaml           | Haskell      | Idris 2      | Dafny        | F\*         |
|--------------------------------------|-------------------|---------------|-------------------|-----------------|--------------|--------------|--------------|-------------|
| Types de raffinement                 | première classe   | non           | non               | non             | via TH/LH    | non          | oui          | oui         |
| Types dépendants                     | Σ/Π ; chemins†    | const generics| non               | GADT            | promoted kinds / familles de types | oui | limités    | oui         |
| Piloté par SMT                       | oui (routé)       | via kani      | non               | non             | LH (externe) | non          | oui          | oui         |
| Propriété / emprunt                  | trois niveaux + CBGR | borrow-ck  | ARC               | non             | non          | opt. linéaire| GC           | F\*→C       |
| Durées de vie dans les signatures    | non               | oui           | non               | non             | non          | non          | non          | non         |
| Effets de bord / dépendances dans la signature | contextes (`using`) + `throws` + propriétés computationnelles inférées (aucun effet algébrique) | non* | throws | effets (OCaml 5) | IO / types d’effets | effets | spécifications | effets |
| Asynchrone de première classe        | oui               | oui           | oui               | oui (OCaml 5)   | IO           | non          | non          | non         |
| Concurrence structurée (nursery)     | intégré           | crate tokio   | task groups       | lwt / eio       | stm          | non          | non          | non         |
| Atténuation fondée sur les capacités | intégré           | non           | non               | non             | non          | non          | non          | non         |
| Noms stdlib sémantiquement honnêtes  | oui               | `Vec` etc.    | `Array` etc.      | `list` / `array`| `[]`         | `List`       | `seq` etc.   | `list`      |
| Mots-clés réservés                   | 3 fondamentaux (54 non liables en position de liaison)‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| Littéraux étiquetés (`sql#`, `rx#`)  | 40+ intégrés§     | non           | non               | non             | TH           | non          | non          | non         |
| Sûreté à coût nul par défaut         | Niveau 1 automatique | debug_assert | élision ARC     | —               | —            | opt. linéaire| —            | —           |
| Binaire natif via LLVM               | oui               | oui           | oui               | oui (flambda)   | GHC→LLVM     | moteur LLVM  | —            | extract→C   |
| Certificats de preuve                | oui (stratégie cert) | non        | non               | non             | LH (externe) | oui          | non          | oui         |
| HoTT cubique / chemins               | fragment CoreTerm†| non           | non               | non             | non          | non          | non          | non         |

\* Rust signale l’asynchrone via `async fn` et la pureté via `const fn`,
mais ne dispose d’aucune annotation d’*effet* de première classe couvrant
les entrées-sorties, l’état, etc.

† L’espace plus large `CoreTerm` de Verum représente des opérations
cubiques / de chemins. Le calcul minimal `.vproof` prend en charge Π/Σ
et son fragment de type identité ; il ne vérifie pas les dérivations
cubiques arbitraires. L’élaboration source, l’exportation de preuves et
la couverture d’exécution doivent être évaluées séparément. Voir la
[référence de la frontière du noyau](../architecture/trusted-kernel.md).

‡ Seuls 3 mots-clés (`let`, `fn`, `is`) sont des mots-clés fondamentaux réservés partout, mais
l’analyseur syntaxique rejette 54 jetons mots-clés en position de liaison de variable. Voir la
[Référence des mots-clés](/fr/docs/reference/keywords).

§ La table active des littéraux composites (`LiteralKind::Composite`) associe 70 orthographes d’étiquettes à 43 types cibles distincts, dont
16 ont actuellement des déclarations dans `core/` ; voir l’avertissement sous
[Verum vs Rust](#verum-vs-rust).

---

## Verum vs Rust {#verum-vs-rust}

**ADN partagé** : orientation systèmes, typage fort, aucune pause de
ramasse-miettes, propriété, abstractions à coût nul, génération de code
LLVM.

### Là où Verum diffère {#where-verum-differs}

**Les types de raffinement sont de première classe.**
`Int { self > 0 }` est un type, et non un *newtype* vérifié à
l’exécution. Les équivalents les plus proches en Rust sont
`typed-builder`, `assert!` à l’exécution ou des outils externes tels que
[`kani`](https://model-checking.github.io/kani/) et
[`creusot`](https://github.com/creusot-rs/creusot).

**Types dépendants.** `type SizedVec is n: Int, data: [Int; n];` exprime
« longueur `n`, charge utile d’exactement `n` `Int` » — le compilateur
peut prouver la sûreté des accès indexés. Rust dispose des génériques
constants (*const generics*) avec d’importantes restrictions (pas de
types de retour dépendants, aucune interaction avec le raffinement).

**Vérification adossée à SMT comme phase du compilateur.** Verum intègre
un moteur SMT en tant que phase de compilation de première classe ;
`@verify(formal)` relève de la grammaire, et non d’un greffon d’outil
externe. (L’implémentation répartit les obligations vers des adaptateurs de
solveurs derrière un routeur de capacités.) En Rust, la vérification fondée sur
SMT vit dans des outils externes qui ré-analysent le code source.

**Références à trois niveaux.** Verum propose `&T` (gérée, vérifiée par
CBGR — références générationnelles à capacités, `< 15 ns` de budget de conception),
`&checked T` (prouvée par le compilateur, 0 ns), `&unsafe T` (prouvée
par le programmeur, 0 ns). Rust propose `&T` (vérifiée par le
vérificateur d’emprunts, 0 ns) et `unsafe` (prouvée par le programmeur).
Le niveau unique de Rust est plus restrictif au niveau du source — le
CBGR admet des motifs que le vérificateur d’emprunts de Rust rejette. Le
niveau unique de Rust est aussi plus simple.

**Aucune durée de vie dans les signatures.** Le compteur générationnel du
CBGR absorbe l’essentiel de ce qu’encodent les durées de vie.
`fn head<T>(xs: &List<T>) -> &T` — aucun `'a`. Cela simplifie les
signatures et rend le code générique d’ordre supérieur nettement plus
simple à écrire. Le coût : la vérification CBGR à l’exécution (Niveau 0).

**Noms sémantiquement honnêtes dans la bibliothèque standard.** `List`,
`Text`, `Map` — et non `Vec`, `String`, `HashMap`. Voir
[Honnêteté sémantique](/fr/docs/foundations/semantic-honesty).

**Macros préfixées par `@`, aucun suffixe `!`.** `@derive(Clone)`
remplace `#[derive(Clone)]`. `print("x")` est une fonction ordinaire.
`f"{x}"` est un littéral, pas une macro. Voir
[Métaprogrammation](/fr/docs/language/meta/overview).

**Contextes explicites.** `using [Database, Logger]` remplace l’état
ambiant, les variables locales de fil d’exécution et les variables
globales `once_cell`. Voir
[Système de contextes](/fr/docs/language/context-system).

**Types de capacités.** `Database with [Read]` est un sous-type de
`Database` — une fonction qui n’a besoin que d’un accès en lecture ne
peut effectuer d’écritures, preuve faite au niveau des types. Aucun
équivalent en Rust.

**Littéraux étiquetés intégrés au langage, et non greffés après coup.**
`sql#"..."`, `json#"..."`, `rx#"..."`, `url#"..."`, `d#"2026-04-17"` sont
analysés lexicalement et typés par le compilateur lui-même ; les
équivalents les plus proches en Rust sont des macros externes et une
validation pilotée par `proc-macro`, crate par crate.

:::warning{title="La plupart ne produisent pas encore de valeur utilisable"}

Sur le chemin actif `LiteralKind::Composite`, le compilateur reconnaît 70
orthographes d’étiquettes correspondant à 43 types distincts, et **16 de ces types existent dans `core/` — 27
n’existent pas**. `d#"2026-04-17"` se type en `DateTime` et
`url#"..."` se type en `Uri`, aucun des deux n’étant déclaré dans `core/`, si bien qu’aucune méthode ne peut être
appelée dessus ; `sql#"..."` se type en `SqlQuery`, également absent.
Parmi les étiquettes dotées de types sous-jacents, `sh#"..."` (`sh`/`shell`/`bash`) s’abaisse
directement vers `ShellCommand.new(...)` avec échappement des arguments, tandis que la plupart des
autres étiquettes stockent encore du texte brut à l’exécution — avec des conséquences documentées dans
[cookbook/regex](/fr/docs/cookbook/regex).

Trois des cinq formes citées dans ce paragraphe appartiennent à ce
groupe de types manquants. Vérifiez n’importe laquelle de la même façon — la réponse tient
en entier dans ce test :

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

La première commande n’affiche rien et la seconde affiche une
déclaration. Le décompte ci-dessus est réel et l’analyse lexicale est
réelle ; la valeur typée à l’arrivée ne l’est généralement pas.
:::

### Quand Rust est le bon choix {#when-rust-is-the-right-call}

- Vous avez besoin de l’écosystème crates.io dès aujourd’hui.
- Vous faites de l’embarqué `no_std` là où Rust possède une offre
  éprouvée.
- Votre équipe maîtrise déjà Rust en profondeur et le projet ne tirera
  pas un bénéfice majeur des types de raffinement.
- Vous souhaitez un système de types plus simple qui intercepte tout de
  même les bogues de propriété.

---

## Verum vs Swift {#verum-vs-swift}

**ADN partagé** : comptage de références de type ARC disponible
(`Shared<T>`), clauses `throws` sur les fonctions, filtrage par motif,
protocoles.

### Là où Verum diffère {#where-verum-differs-1}

- **Références à trois niveaux vs ARC uniforme.** Le Niveau 0 de Verum
  est le CBGR (et non l’ARC) ; `Shared<T>` existe mais reste optionnel.
- **Types de raffinement.** Swift n’en possède aucun.
- **Abstraction et dépendance de types.** `some P` en Swift masque un
  type concret tout en préservant son identité ; `any P` est un
  conteneur existentiel dont le type sous-jacent peut varier. Aucun des
  deux ne doit être identifié aux constructions Π/Σ indexées par des
  valeurs de Verum. Ce sont des mécanismes différents, et non une
  hiérarchie de puissance. Voir
  [les types de protocoles opaques et encapsulés de Swift](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/).
- **Vérification SMT.** Swift n’en possède aucune.
- **Bibliothèque standard sémantiquement honnête.** `Array`, `String`,
  `Dictionary` en Swift relèvent plutôt de l’honnêteté opérationnelle.
- **3 mots-clés fondamentaux réservés.** Swift en compte plus de 70 ; Verum
  réserve 3 mots-clés fondamentaux (`let`, `fn`, `is`), tandis que 54 jetons
  mots-clés sont non liables en position de liaison de variable (voir
  [Référence des mots-clés](/fr/docs/reference/keywords)).

### Quand Swift est le bon choix {#when-swift-is-the-right-call}

- Développement iOS / macOS.
- Vous souhaitez la prévisibilité d’ARC et l’écosystème Apple.

---

## Verum vs OCaml {#verum-vs-ocaml}

**ADN partagé** : ossature syntaxique de la famille ML, variantes avec
filtrage par motif, inférence de types, compilation rapide, expressivité
d’abord fonctionnelle.

### Là où Verum diffère {#where-verum-differs-2}

- **Propriété et références.** OCaml dispose d’un ramasse-miettes
  uniforme ; Verum dispose de trois niveaux de références sans
  ramasse-miettes.
- **Types de raffinement.** OCaml n’en possède aucun.
- **Types dépendants.** OCaml possède les GADT mais pas de types
  Σ/Π/chemins.
- **Effets algébriques vs contextes.** OCaml 5 propose des effets algébriques avec gestionnaires
  reprenables et changement de pile par fibres. Verum propose un
  **système de contextes fondés sur des capacités** (`using [...]`)
  ainsi que `throws` explicite — une alternative délibérément plus
  légère. Les contextes passent par une table virtuelle sur stockage
  local à la tâche (~5–30 ns) ; ils ne prennent pas en charge `resume`,
  mais ne paient pas non plus le coût d’une opération d’effet à chaque
  appel. Le compromis est détaillé sous
  [Langage → Système de contextes → Ce que les contextes ne sont *pas*](/fr/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects).
- **Concurrence.** Verum intègre nativement la concurrence structurée
  (`nursery`) et `select` ; OCaml s’appuie sur les bibliothèques
  `eio` / `lwt`.
- **DSL de preuve.** OCaml n’en possède aucun ; Verum intègre théorèmes
  et tactiques.

### Quand OCaml est le bon choix {#when-ocaml-is-the-right-call}

- Vous avez besoin de la boucle de compilation en code natif rapide qui
  fait la réputation d’OCaml.
- Vous voulez les effets algébriques comme primitives de bibliothèque.
- Votre problème se décompose proprement avec un ramasse-miettes ; vous
  n’avez pas besoin d’un contrôle fin de la mémoire.

---

## Verum vs Haskell {#verum-vs-haskell}

**ADN partagé** : système de types fort et expressif ; inclination pour
la pureté par défaut ; classes de types (*protocoles* dans Verum).

### Là où Verum diffère {#where-verum-differs-3}

- **Effets et dépendances.** `IO` en Haskell représente des actions avec
  séquencement explicite ; `using [...]` en Verum expose les capacités
  de contexte requises. L’accès aux dépendances et la composition
  d’effets constituent des contrats différents. Affirmer une puissance
  expressive égale exigerait une traduction définie préservant
  comportement, effets et gestionnaires ; aucune n’est établie ici. Voir
  la [sémantique d’entrées-sorties de Haskell](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html)
  et le [système de contextes de Verum](/fr/docs/language/context-system).
- **Paresse.** Haskell est paresseux par défaut. Verum est strict ; les
  structures de données paresseuses sont optionnelles.
- **Modèle mémoire.** Haskell dispose d’un ramasse-miettes. Verum
  dispose de trois niveaux de références.
- **SMT / vérification.** Haskell s’appuie sur LiquidHaskell (une
  extension) ; Verum intègre SMT comme phase de première classe.
- **DSL de preuve.** Haskell n’a pas de langage de preuve intégré ;
  Verum dispose de théorèmes et de tactiques.
- **Programmation au niveau des types.** `DataKinds` de GHC promeut les
  types de données adaptés en sortes (*kinds*), et les familles de types
  prennent en charge les fonctions au niveau des types. Verum expose
  des constructions de fonctions dépendantes et de paires dépendantes ;
  sa représentation cubique plus large possède les limites de fragment
  décrites plus haut. Ces faits seuls n’établissent aucune inclusion
  entre les langages complets. Voir
  [la promotion de types de données dans GHC](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html).

### Quand Haskell est le bon choix {#when-haskell-is-the-right-call}

- Votre équipe s’épanouit dans un univers fonctionnel paresseux.
- Vous voulez l’écosystème Hackage existant.

---

## Verum vs Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

Ces systèmes partagent les types dépendants et la séparation entre
construction et vérification de preuves. Leurs calculs, modèles
d’exécution et bibliothèques prises en charge diffèrent ; une liste de
fonctionnalités ne constitue pas un classement de force mathématique.

### La base réelle de Lean {#lean-s-actual-baseline}

Lean associe un langage de programmation au raisonnement formel. Son
noyau vérifie des termes explicites, et des implémentations
indépendantes de vérificateurs existent en Rust et en Lean. La
multiplicité des vérificateurs est donc une technique d’ingénierie
partagée, et non un avantage exclusif de Verum.
[Référence du noyau de Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

Lean prend également en charge les définitions exécutables `partial` et
`unsafe` avec des restrictions explicites sur leur usage dans les
preuves. La récursion générale dans le code applicatif n’exige pas que
chaque programme soit prouvé total.
[Référence de la récursion dans Lean](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/).

Pour l’un comme pour l’autre système, accepter une preuve et établir que
son énoncé signifie ce que l’auteur visait sont deux contrôles
distincts. Les axiomes importés et la confiance accordée à l’évaluation
native relèvent également du profil choisi.
[Valider une preuve Lean](https://lean-lang.org/doc/reference/latest/ValidatingProofs/).

### L’orientation concrète de Verum {#verum-s-concrete-direction}

Verum vise à relier programmation systèmes, discipline mémoire et de
références, contrats et artefacts de preuve au sein d’une même
plateforme linguistique. Ses points d’extension utiles sont précis :

| Mécanisme | Surface actuelle | Frontière requise |
|---|---|---|
| Rejeu de termes de preuve | Certificats Π/Σ/type-identité clos | Indiquer le calcul exact, l’énoncé vérifié et le pont source pris en charge |
| Stratégies multiples de vérification | Vérification directe et par NbE, plus politique de manifeste | Conserver les dépendances partagées et les résultats incomplets |
| Inventaires de fondements | Classification des citations et contrôles de conflits connus | La classification ne construit pas d’interprétation ni ne prouve la cohérence |
| Interopérabilité des théories | Exportation et attribution de cadres | Séparer les squelettes d’énoncés des dérivations traduites |
| Vérification applicative | Contrats, routage de solveurs et outillage d’exécution | Identifier la confiance envers le solveur et les obligations de préservation à l’exécution |

La [référence de la frontière du noyau](../architecture/trusted-kernel.md)
précise ce que ces interfaces établissent. Le
[pont source](../verification/knowledge-systems.md#source-to-goal-boundary)
refuse explicitement les formes d’AST dont il ne peut traduire fidèlement
les types et les portées ; cela est distinct de l’acceptation de termes
formels fournis manuellement. Leur combinaison est précieuse pour
l’[intégration de systèmes de connaissances](../verification/knowledge-systems.md) :
hypothèses, éléments probants et comportement exécutable peuvent être
maintenus visibles ensemble. Elle n’établit ni une plus grande validité,
ni des fondements plus forts, ni des performances supérieures, ni une
parité complète de fonctionnalités avec un autre assistant de preuves.

### Choisir un outil {#choosing-a-tool}

Utilisez l’assistant de preuves et les bibliothèques qui formalisent
déjà les mathématiques dont dépend votre projet. Évaluez Verum lorsque
son intégration au langage applicatif et ses interfaces explicites de
vérification résolvent un problème d’ingénierie concret ; testez le
moteur d’arrière-plan et le fragment de preuve concernés sur votre
propre charge de travail. Aucun des deux choix n’impose de traiter
l’autre système comme une limite théorique.

---

## Verum vs F\* {#verum-vs-f}

**ADN partagé** : types de raffinement, vérification pilotée par SMT,
orientation vers la vérification pratique.

### Là où Verum diffère {#where-verum-differs-4}

- **Interfaces d’automatisation.** Verum expose le routage de solveurs
  et les modes de vérification. F\* combine l’automatisation SMT avec
  des tactiques programmables Meta-F\* ; le choix du solveur seul ne
  classe pas leur puissance de preuve. Comparez les buts pris en
  charge, les preuves conservées et les frontières de confiance. Voir
  [les tactiques F\*](https://fstar-lang.org/tutorial/book/part5/part5_meta.html).
- **Intégration systèmes.** Verum développe son modèle de références à
  trois niveaux au sein de la plateforme linguistique. F\* dispose de
  plusieurs voies d’extraction et de facilités de programmation
  impérative vérifiée, dont Pulse pour le code concurrent. Leurs
  garanties mémoire et de concurrence dépendent du fragment source
  choisi et du chemin d’extraction, et non simplement du langage cible.
- **Représentation cubique.** L’espace plus large `CoreTerm` de Verum
  contient des opérations cubiques. Il s’agit d’une surface d’extension
  concrète ; cela ne signifie pas que des preuves HoTT cubiques
  arbitraires soient acceptées par son vérificateur minimal ou
  traduites dans chaque moteur d’arrière-plan.
- **Outillage.** Verum fournit un LSP et des outils interactifs. F\*
  prend en charge Emacs et VS Code, y compris le développement
  interactif incrémental. Évaluez directement l’éditeur et le flux de
  travail concernés. La
  [présentation officielle de F\*](https://github.com/FStarLang/FStar/blob/master/README.md)
  décrit la prise en charge des éditeurs, l’extraction et Pulse.

### Quand F\* est le bon choix {#when-f-is-the-right-call}

- Vous écrivez du code systèmes ciblant Low\* (cryptographie, piles
  réseau) et la bibliothèque standard ainsi que les preuves existantes
  de F\* sont structurantes.
- Vous êtes déjà fortement investi dans l’écosystème F\*.

---

## Verum vs Dafny {#verum-vs-dafny}

**ADN partagé** : types de raffinement, vérification pilotée par SMT,
vérification orientée développeur.

### Là où Verum diffère {#where-verum-differs-5}

- **Intégration à l’exécution.** Dafny utilise son moteur de compilation
  sélectionné ; Verum développe un environnement d’exécution doté de
  références à trois niveaux. Comparez les contrats concrets
  d’allocation et de vérification pour la charge de travail visée.
- **Collections.** Les séquences, ensembles et tables associatives de
  Dafny sont des types valeur mathématiques dotés d’une sémantique
  définie par le langage. Leurs représentations compilées ne les
  réduisent pas à de fines enveloppes autour des collections hôtes. Les
  choix de nommage de Verum relèvent d’une préférence d’API, et non
  d’une garantie mathématique plus forte.
- **Coinduction.** Dafny prend en charge les types de données
  coinductifs et les plus grands lemmes (*greatest lemmas*). Ces
  mécanismes sont distincts des constructeurs cubiques / de chemins dans
  la représentation plus large de Verum ; aucun ne se substitue à
  l’autre.
- **Développement de preuves.** Dafny associe la décharge SMT à des
  lemmes explicites, à l’induction, aux assertions, aux blocs
  `assert ... by` et aux preuves `calc`. Les modes de vérification de
  Verum configurent la politique de contrôle et l’automatisation ;
  compter les noms de modes ne mesure pas l’expressivité de preuve. Une
  comparaison utile suit la structure de preuve, les hypothèses et les
  éléments probants reproductibles pour les mêmes obligations.

Ces mécanismes de Dafny sont spécifiés dans son
[manuel de référence](https://dafny.org/dafny/DafnyRef/DafnyRef).

### Quand Dafny est le bon choix {#when-dafny-is-the-right-call}

- Vous avez besoin d’une intégration étroite avec .NET ou la JVM.
- Vous voulez la boîte à outils pédagogique éprouvée du langage —
  l’espace d’expérimentation en ligne est excellent pour la prise en main
  de la vérification.

---

## Verum vs Zig {#verum-vs-zig}

**ADN partagé** : orientation systèmes, contrôle explicite, `comptime`
(le `meta` de Verum), aucune allocation cachée.

### Là où Verum diffère {#where-verum-differs-6}

- **Types.** Verum possède des types de raffinement et des types
  dépendants ; Zig n’en possède pas.
- **Vérification.** Verum dispose de la vérification SMT comme phase du
  compilateur ; Zig s’appuie sur les tests à l’exécution et
  `unreachable`.
- **Propriété.** Zig n’en a pas ; le programmeur gère explicitement les
  allocateurs. Verum combine CBGR + trois niveaux.
- **Asynchrone.** Zig a retiré l’asynchrone en 0.11 ; l’asynchrone de
  Verum est conçu d’abord autour de la concurrence structurée.
- **Mots-clés réservés.** Verum réserve 3 mots-clés fondamentaux (54 non liables
  en position de liaison ; voir
  [Référence des mots-clés](/fr/docs/reference/keywords)) ; Zig ~40.

### Quand Zig est le bon choix {#when-zig-is-the-right-call}

- Vous voulez un contrôle manuel de l’allocateur à chaque frontière.
- Vous voulez un langage plus petit que Verum.
- Vous avez besoin de l’interopérabilité C de Zig.

---

## Verum vs Go / Java / Kotlin / Swift côté serveur / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum n’est pas en concurrence directe. Ces langages visent d’autres
priorités — itération rapide, environnements d’exécution gérés, larges
écosystèmes, outillage industriel. Verum est plus difficile à apprendre
et plus lent à écrire au début.

La question est de savoir si les invariants avec lesquels vous livrez
valent le coût d’apprentissage. Un service CRUD qui n’est pas vérifié
n’est pas catastrophiquement pire qu’un service CRUD qui l’est. Un
algorithme de consensus qui n’est pas vérifié *l’est parfois*. Choisissez
en conséquence.

---

## Quand Verum est le bon choix {#when-verum-is-the-right-call}

- **Systèmes critiques pour la sûreté** : noyaux, hyperviseurs,
  cryptographie, consensus, processeurs de transactions.
- **Implémentations de protocoles** où une erreur d’indice à un près
  signifie une CVE.
- **Systèmes financiers** où l’exactitude prime sur le délai de mise sur
  le marché.
- **Projets de recherche** qui exigent à la fois de vraies performances
  de compilation *et* de vraies preuves.
- **Pipelines de données et ETL** où les invariants de forme sont
  structurants (voir [cookbook/shape-safe](/fr/docs/cookbook/shape-safe)).
- **Partout où vous écrivez aujourd’hui** `// SAFETY: ...` **en
  souhaitant qu’un solveur le vérifie.**

## Quand Verum est le mauvais choix {#when-verum-is-the-wrong-call}

- Vous avez besoin d’un paquet / crate qui n’existe pas encore dans
  l’écosystème Verum et le coût de portage est prohibitif.
- L’équipe n’est pas prête à raisonner avec des types de raffinement
  (ils peuvent être omis, mais cela retire la moitié de la valeur).
- Le budget d’exactitude du domaine ne justifie pas l’investissement
  d’apprentissage (prototypes rapides, scripts, outils ponctuels).
- Vous avez besoin de fonctionnalités d’environnement d’exécution géré
  propres aux plateformes .NET / JVM / JS.

---

## Voir aussi {#see-also}

- **[Principes d’ingénierie](/fr/docs/foundations/principles)** — les dix
  principes d’ingénierie que Verum applique.
- **[Honnêteté sémantique](/fr/docs/foundations/semantic-honesty)** — la
  philosophie de nommage qui façonne la bibliothèque standard.
- **[Vérification graduelle](/fr/docs/foundations/gradual-verification)**
  — l’échelle à treize stratégies qui distingue Verum à la fois de Rust
  et de Coq.
- **[Migrer depuis Rust / TypeScript / Go](/fr/docs/migrating/from-rust)**
  — guides de traduction concrets.
