---
sidebar_position: 3
title: Vérification graduelle
description: "L’échelle à treize stratégies, des assertions à l’exécution aux certificats de preuve contre-validés et aux contrôles de cohérence."
locale: "fr"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/fr/docs/foundations/gradual-verification"
---

# Vérification graduelle {#gradual-verification}

La vérification dans Verum est un **spectre**, et non un mode binaire. Un même programme couvre typiquement plusieurs des treize stratégies — `runtime` sur les prototypes, `formal` sur la logique métier, `certified` sur la page de code critique qui doit être exacte sous peine de crash catastrophique.

Cette page présente l’échelle, sa sémantique, ses coûts et le moment opportun pour gravir un échelon.

## Démarrage rapide {#quick-start}

Combinez un type raffiné, une postcondition de fonction vérifiée et un théorème déchargé par SMT dans un seul module exécutable :

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## Principe : l’intention, pas le moteur d’arrière-plan {#principle-intent-not-backend}

`@verify(...)` prend une **stratégie**, et non un nom de solveur. Le compilateur aiguille l’obligation vers un adaptateur unique, le portfolio, la synthèse ou la recherche pure de tactiques via son routeur de capacités en fonction de la forme du but. Lorsqu’une version future ajoute un meilleur moteur d’arrière-plan, vos annotations restent inchangées.

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

L’attribut `@verify(formal)` signifie « utilisez ce qui fonctionne ». Le routeur examine la théorie de l’obligation — arithmétique linéaire des entiers, tableaux sans quantificateurs, vecteurs de bits — et sélectionne un adaptateur en conséquence.

Voir [verification/smt-routing](/fr/docs/verification/smt-routing) pour les règles d’aiguillage.

## Les treize stratégies {#the-thirteen-strategies}

L’énumération issue de la grammaire (`grammar/verum.ebnf`) :

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**Intention** : « vérifier à l’exécution ».

- `assert`, `requires`, `ensures` et les prédicats de raffinement deviennent des **paniques à l’exécution**.
- Aucun solveur SMT. Aucune preuve statique.
- Coût : de quelques nanosecondes à quelques microsecondes par appel ; le contrôle est élidé lorsque `debug_assert` est utilisé en mode release.
- Usage : prototypes, code exploratoire, chemins critiques où l’invariant n’est pas encore entièrement cerné.

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires + ensures vérifiés à l’exécution
}
```

### `static` {#static}

**Intention** : « vérifier ce que le système de types permet ».

- Flux de données : état mutable inutilisé, lectures non initialisées, correspondances de motifs manquantes.
- CBGR (références générationnelles à capacités) : niveaux de références (voir [language/cbgr](/fr/docs/language/cbgr)).
- Typage par raffinement lorsque le prédicat est natif SMT et décidable.
- Aucun solveur n’est exécuté pour les obligations non triviales — celles-ci deviennent des contrôles à l’exécution.
- Coût : uniquement au moment de la compilation ; activez-la via
  `@verify(static)`, `[verify].default_strategy = "static"` ou
  `verification = "static"` dans un profil de compilation.
- Usage : partout où les contrôles statiques du compilateur suffisent.

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // aucun contrôle de division par zéro nécessaire
}
```

### `formal` {#formal}

**Intention** : « prouver chaque obligation avec le moteur SMT ».

- Tous les buts déchargeables par SMT sont envoyés au solveur.
- Le solveur s’exécute avec le délai maximal configuré (`[verify].solver_timeout_ms`
  vaut 10 000 ms par défaut dans `verum.toml` ; `verum verify --timeout`
  vaut 120 s par défaut en ligne de commande).
- Les buts insatisfiables deviennent des erreurs de compilation accompagnées d’un contre-exemple.
- Coût : 10 ms – 10 s par obligation.
- Usage : logique métier, invariants de domaine, fonctions critiques dans les services ordinaires.
- C’est **l’échelon de départ recommandé**. Il capture l’immense majorité des gains de vérification sans alourdir les temps de compilation.

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**Intention** : « voici ma preuve par tactiques — revérifiez-la ».

Historiquement un alias de `formal`, aujourd’hui une stratégie **distincte** :

- L’utilisateur fournit un bloc de tactiques `proof { … }` ; le noyau de confiance le revérifie.
- Temps utilisateur non borné, résultat vérifié mécaniquement ; admet l’induction et tout ce que le SMT seul ne peut atteindre (ν = ω + 1 — le premier échelon qui domine le SMT pur).
- Usage : théorèmes (par opposition aux contrats de code), tout ce qui nécessite une induction ou une décomposition en lemmes.

### `fast` {#fast}

**Intention** : « prouver autant que possible rapidement ; dégrader le reste vers l’exécution ».

- SMT avec un délai court (`0,3×` la valeur de base `[verify].solver_timeout_ms`).
- Obligations qui expirent : elles sont silencieusement rétrogradées en contrôles à l’exécution.
- Le compilateur enregistre les temps de vérification et les décompositions de coût (voir `verum verify --profile --show-cost`).
- Coût : compilation 3× plus rapide que `formal` ; coût nul à l’exécution pour les obligations prouvées, coût faible pour celles qui sont rétrogradées.
- Usage : boucles de développement itératives, CI sur les branches, code peu critique où le temps de compilation prime.

Compromis : vous pouvez fusionner du code que la stratégie plus exigeante aurait rejeté. Exécutez `@verify(formal)` sur `main` avant toute livraison.

### `complexity_typed` {#complexitytyped}

**Intention** : « décharger les obligations en temps polynomial dans une théorie d’arithmétique bornée ».

- Vérification en arithmétique bornée : l’obligation est routée vers la strate `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0` choisie au niveau du pragma.
- Se situe strictement entre `fast` et `formal` sur l’échelle (ν = 3).
- Budget CI ≤ 30 s ; `UNKNOWN` se dégrade en une acceptation conservatrice, comme `fast`.
- Usage : code sensible à la complexité où la *borne de ressource elle-même* fait partie du contrat (garanties en temps polynomial, preuves de faisabilité).

### `thorough` {#thorough}

**Intention** : « tout lancer en parallèle ».

- Met en concurrence les adaptateurs de solveurs disponibles et une stratégie de recherche de tactiques en parallèle.
- La première clôture réussie l’emporte.
- Les stratégies qui échouent sont relancées avec d’autres tactiques, ensembles de lemmes et heuristiques.
- Exige la discipline complète de spécification : clauses `decreases`, `invariant`, `frame` obligatoires (ν = ω · 2).
- Coût : compilation 2× plus lente que `formal` ; coût nul à l’exécution.
- Usage : buts difficiles que `formal` n’a pas pu fermer ; modules fortement vérifiés ; passe de durcissement avant livraison.

### `reliable` {#reliable}

**Intention** : « deux solveurs indépendants doivent s’accorder ».

Historiquement un alias de `thorough`, aujourd’hui une stratégie **distincte** :

- Exécute `thorough`, puis exige que des **moteurs de vérification indépendants** renvoient `UNSAT` en accord ; tout désaccord dégrade vers `UNKNOWN` (ν = ω · 2 + 1).
- Coût : ≈ 2× `thorough`.
- Usage : résultats dont la fiabilité sera citée — jalons de revue, méfiance vis-à-vis de bogues dans un solveur, recoupement avant `certified`.

### `certified` {#certified}

**Intention** : exiger des preuves vérifiables indépendamment pour un énoncé exact.

Un nom de stratégie seul ne fournit pas ces preuves. Inspectez le type réel d’élément probant dans le rapport et le verdict du vérificateur. Un accord entre solveurs, une enveloppe structurelle de certificat ou un enregistrement de provenance source ne constituent pas un terme de preuve natif. Aucune archive générale de certificats externes n’est émise par `verum check --export-proofs`.

Les [profils de rejeu natif](/fr/docs/tooling/native-proof-replay) offrent un chemin de vérification concret pour leurs jugements admis. Leurs profils source exacts distinguent les théorèmes logiques dépendants des contrats finis de corps de fonctions. Un rejeu réussi exige que l’énoncé réel et le certificat satisfassent aux deux algorithmes natifs sous le fondement et les limites choisis. Les énoncés non pris en charge et l’épuisement des ressources constituent des échecs explicites.

[L’exportation de preuves vers des projets externes](/fr/docs/verification/proof-export) reste indisponible tant que l’énoncé source typé complet et la preuve ne peuvent être transportés à travers la traduction. Une étiquette de vérification n’établit ni une certification réglementaire, ni une correspondance entre la source prouvée et le comportement exécutable.

### `coherent_static`, `coherent_runtime`, `coherent` {#coherentstatic-coherentruntime-coherent}

**Intention** : « vérifier non seulement l’assertion (α), mais aussi sa cohérence avec le comportement à l’exécution (ε) ».

La famille de cohérence confronte deux artefacts l’un à l’autre — le certificat statique α et le versant ε (l’assertion de comportement à l’exécution attachée à `@enact(epsilon = ...)`) :

- **`coherent_static`** — le versant α est vérifié à la manière de `certified`, le versant ε est déchargé par l’assertion ε *symbolique* ; aucun moniteur à l’exécution. Polynomial ; budget CI ≤ 60 s (ν = ω·2 + 3).
- **`coherent_runtime`** — versant α en `certified`, versant ε vérifié à
  l’exécution via la couche de moniteur ε à l’exécution (notez que
  `verum audit --coherent` signale actuellement un statut en attente pendant
  l’achèvement de la vérification complète des règles de cohérence par le noyau).
  Borné par trace ; budget CI ≤ 5 min (ν = ω·2 + 4).
- **`coherent`** — la forme stricte : **à la fois** l’articulation α et la coordonnée ε sont déchargées à la compilation et le noyau revérifie les deux certificats. Simple exponentielle ; budget CI ≤ 30 min (ν = ω·2 + 5).

Appuyée par la machinerie de cohérence `verum_kernel::eps_mu` (voir [Dual actique](../verification/actic-dual.md) et [vérification graduelle dans la section vérification](../verification/gradual-verification.md)). Usage : corpus de preuves et noyaux où une assertion prouvée statiquement doit manifestement correspondre à la sémantique exécutable, et non simplement coexister avec elle.

### `synthesize` {#synthesize}

**Intention** : « ne vérifiez pas mon implémentation ; générez-en une à partir de la spécification ».

- Traite la spécification comme un problème de synthèse.
- Produit un corps de fonction qui satisfait de manière prouvée aux clauses `requires` / `ensures` et à la signature de type données.
- Utile pour du code algébrique simple, des tables de correspondance, des automates finis trop fastidieux à écrire à la main.
- Coût : borné par la profondeur de recherche — 5× `formal` dans les cas pratiques.
- Usage : génération de code répétitif, problèmes du type « je sais ce que je veux, pas comment l’obtenir ».

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // corps synthétisé par le compilateur
}
```

Le moteur de synthèse est borné ; les buts de synthèse complexes (avec existentiels ou récursion) échouent actuellement. Préférez écrire le code et utiliser `formal`, sauf si la fonction est véritablement mécanique.

## Valeur par défaut sans annotation `@verify` {#default-without-a-verify-annotation}

Les fonctions non annotées suivent le profil de projet actif et les valeurs par
défaut du manifeste : les profils `application` et `systems` utilisent
**`runtime`** par défaut en modes `dev` et `release`, tandis que le profil
`research` utilise **`formal`** (`dev` / `test`) et **`certified`**
(`release`). Parallèlement, `[verify].default_strategy` dans `verum.toml`
vaut **`"formal"`** par défaut (avec `solver_timeout_ms = 10000`).

Pour configurer explicitement les valeurs de vérification par défaut à l’échelle du projet :

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## Un mélange réaliste {#a-realistic-mixture}

```verum
// Chemin critique, prouvé rigoureusement
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// Logique métier ; SMT à pleine puissance
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// Code ordinaire — suit la valeur par défaut du profil actif
public fn format_duration(d: Duration) -> Text { ... }

// Code prototype ; à affiner plus tard
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

Chaque annotation est explicite. Lors d’une revue de code, vous pouvez parcourir les étiquettes de stratégie et demander « pourquoi celle-ci est-elle encore en `runtime` ? » ou « celle-là mérite-t-elle `certified` ? ».

## Gravir l’échelle {#moving-up-the-ladder}

La promotion est **mécanique** :

1. Commencez à `runtime`. Écrivez des assertions. Testez.
2. Inspectez `verum verify --profile --show-cost` (ou
   `verum verify --ladder`) — il indique les temps par fonction, la
   décomposition des coûts et les verdicts par stratégie.
3. Annotez les invariants critiques avec des types de raffinement ou des clauses `ensures`.
4. Passez à `@verify(formal)` ; le compilateur émet les obligations SMT.
5. Pour la tranche critique, montez à `@verify(thorough)` ou `@verify(certified)`.

À chaque étape, **le code ne change pas** — seule la garantie évolue.

## Récapitulatif des coûts {#costs-summary}

| Stratégie          | Temps de compilation vs. référence | Coût à l’exécution       |
|--------------------|------------------------------------|--------------------------|
| `runtime`          | identique                          | contrôle panique par appel |
| `static`           | identique (référence)              | nul                      |
| `fast`             | +5-15 % par fonction               | quelques contrôles panique |
| `complexity_typed` | borné (budget CI ≤ 30 s)           | nul (`UNKNOWN` rétrograde comme `fast`) |
| `formal`           | +20-50 % par fonction              | nul                      |
| `proof`            | temps de tactique rédigée par l’utilisateur ; revérification noyau rapide | nul |
| `thorough`         | +50-150 % par fonction             | nul                      |
| `reliable`         | ≈2× `thorough` (deux solveurs)     | nul                      |
| `certified`        | +200-500 % par fonction            | nul                      |
| `coherent_static`  | polynomial (budget CI ≤ 60 s)      | nul                      |
| `coherent_runtime` | budget CI ≤ 5 min                  | moniteur ε sur les chemins tracés |
| `coherent`         | simple exponentielle dans le pire cas | nul                   |
| `synthesize`       | +500 %+ par fonction               | nul                      |

Par rapport à une référence entièrement non vérifiée. Les chiffres réels dépendent de la complexité des buts ; attendez-vous plutôt à 10× sur des projets bien réglés et à 100× sur les rares cas pathologiques.

## Ce que « graduel » ne signifie *pas* {#what-gradual-does-not-mean}

La vérification graduelle ne signifie pas « payer plus pour obtenir plus ». Le déchargement SMT est **gratuit à l’exécution** — les obligations prouvées sont entièrement effacées.

Ce que vous payez, c’est le temps de compilation et le coût cognitif d’écriture de l’invariant. Le *produit* — le binaire — est souvent **plus petit** lorsque davantage de propriétés sont prouvées, car les contrôles redondants à l’exécution disparaissent.

Graduel ne signifie pas non plus une **continuité** de confiance : une fonction `runtime` n’est pas partiellement fiable pour un appelant `formal`. L’annotation `formal` de l’appelant signifie « prouvez vos obligations » ; si certaines proviennent d’un appelé `runtime`, le solveur les verra comme des axiomes — ce qui est clairement signalé dans la sortie de preuve et dans tout certificat `.vproof` élaboré (revérifié via `verum check-proof`).

## Interaction entre stratégies `@verify` aux frontières d’appel {#interaction-with-verify-strategies-across-call-boundaries}

Lorsqu’une fonction `@verify(formal)` appelle une fonction `@verify(runtime)` :

- La clause `ensures` de l’appelé devient une **hypothèse à la compilation** dans le contexte de l’appelant.
- La clause `requires` de l’appelé doit toujours être déchargée au site d’appel (par la stratégie de l’appelant).

C’est le seul endroit où les stratégies ne sont pas strictement additives — mais c’est le bon comportement par défaut. Il rend viable l’architecture « noyau formel, enveloppe à l’exécution » : les fonctions d’enveloppe utilisent `runtime`, ne prouvent rien, mais leurs signatures alimentent les preuves du noyau.

## Outillage {#tooling}

- **`verum check`** — vérifier les types et exécuter les contrôles statiques sous
  la configuration active.
- **`verum check -Z verify.default_strategy=formal`** (ou
  **`verum build --verify formal`**) — remplacer temporairement la stratégie
  de vérification par défaut depuis la CLI.
- **`verum verify --profile` / `--show-cost` / `--ladder`** — afficher les
  temps de vérification par fonction, les décompositions de coûts et les verdicts
  sur l’échelle à 13 stratégies (passez `--export <PATH>` pour enregistrer en JSON).
- **[Rejeu natif de preuves](/fr/docs/tooling/native-proof-replay)** — vérifier un jugement natif exact ou une déclaration source prise en charge sous un profil explicite.

Voir [tooling/cli](/fr/docs/tooling/cli) pour la surface complète des commandes.

## Voir aussi {#see-also}

- **[Principes d’ingénierie](/fr/docs/foundations/principles)** — principe 4.
- **[verification/gradual-verification](/fr/docs/verification/gradual-verification)** — les mécanismes de composition des stratégies.
- **[verification/smt-routing](/fr/docs/verification/smt-routing)** — comment le routeur choisit les moteurs d’arrière-plan.
- **[verification/proofs](/fr/docs/verification/proofs)** — un exemple détaillé de promotion d’une fonction le long de l’échelle.
- **[language/proof-dsl](/fr/docs/language/proof-dsl)** — preuves au niveau des théorèmes qui soutiennent les stratégies `formal` / `certified`.
