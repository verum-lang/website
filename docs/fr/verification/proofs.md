---
sidebar_position: 5
title: "Preuves"
description: "Documentation Verum : Preuves."
locale: "fr"
canonicalId: "verification/proofs"
canonicalSha256: "128bea48336a40f6"
slug: "/fr/docs/verification/proofs"
---

# Preuves {#proofs}

Lorsque SMT ne peut pas décharger une obligation — parce que la théorie est
indécidable, la structure des quantificateurs est difficile ou l’invariant
exige une induction — vous écrivez un **terme de preuve**.

Le DSL de preuve de Verum s’inspire des tactiques de Coq et des preuves en mode
terme de Lean, mais il est intégré directement dans le langage.

## Démarrage rapide {#quick-start}

Déclarez et déchargez un `theorem` avec `proof by auto` dans le même
fichier qu’une fonction `fn main()` exécutable :

```verum
theorem zero_left(n: Int): 0 + n == n {
    proof by auto
}

fn main() {
    let n = 42;
    assert_eq(0 + n, n);
    print(f"proofs ok: {0 + n}");
}
```

## Théorème, lemme, axiome {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — une preuve nommée utilisée dans la vérification ultérieure.
- **`lemma`** — un auxiliaire local (identique à `theorem`, avec une visibilité moindre).
- **`axiom`** — une assertion non vérifiée. À utiliser avec parcimonie.
- **`corollary`** — sucre syntaxique signifiant « découle de X ».

## Choisir une tactique {#choosing-a-tactic}

| Forme du but | Tactique recommandée | Exemple d’usage |
|---|---|---|
| Arithmétique linéaire entière / inégalités | `omega` | `a <= b => 2 * a <= 2 * b`, bornes de tableaux |
| Égalités d’anneaux / polynômes | `ring` | `a * (b + c) == a * b + a * c` |
| Simplification algébrique et définitionnelle | `simp` / `unfold` | Déplier des définitions d’assistants purs |
| Récursion structurelle sur listes, arbres, naturels | `induction x { ... }` | `reverse_reverse`, préservation de la longueur |
| Raisonnement équationnel étape par étape | `calc { a == { by ... } b }` | Dérivations algébriques lisibles en plusieurs étapes |
| Théories générales du premier ordre / mixtes | `auto` / `smt` | Combinaison d’inégalités, de tableaux et de lemmes |
| Réfuter une branche impossible | `contradiction` | Éliminer des branches `match` inatteignables |

## Tactiques {#tactics}

La production `tactic_name` de la grammaire énumère ces noms :

### Procédures de décision {#decision-procedures}

| Tactique | Rôle |
|---|---|
| `auto`    | tenter SMT + procédures de décision usuelles |
| `smt`     | répartir directement vers le routeur de capacités |
| `simp`    | réécriture par simplification |
| `ring`    | réécriture par les axiomes d’anneau (pour l’arithmétique) |
| `field`   | réécriture par les axiomes de corps |
| `omega`   | arithmétique linéaire entière / rationnelle |
| `blast`   | clôture de congruence agressive + réécriture |
| `trivial` | décharger par réflexivité / immédiat |

### Structure de preuve {#proof-structure}

| Tactique | Rôle |
|---|---|
| `assumption`    | clore le but à partir d’une hypothèse dans la portée |
| `contradiction` | dériver le faux à partir de l’ensemble d’hypothèses |
| `induction x`   | induction structurelle sur `x` |
| `cases x`       | analyse par cas sur `x` |
| `rewrite lemma` / `rewrite < lemma` | réécrire à l’aide d’un lemme (`<` optionnel inverse le sens ; `at h` optionnel cible une hypothèse ; `rw` est un raccourci) |
| `unfold name`   | déplier une définition |
| `apply lemma`   | appliquer un lemme nommé |
| `exact term`    | clore avec le terme donné |
| `intro` / `intros` | introduire des hypothèses |

### Spécifiques à Cubical / HoTT {#cubical-hott-specific}

| Tactique | Rôle |
|---|---|
| `cubical`         | router vers le normalisateur cubique |
| `category_simp`   | réécritures de théorie des catégories |
| `category_law`    | appliquer automatiquement les lois catégorielles sur le but (`category_law<C>()`, sans argument de nom de loi) |
| `descent_check`   | vérifier une propriété de type descente |

### Combinateurs {#combinators}

```
try { T } [else { T' }]      // tenter T, se rabattre sur T' en cas d'échec
repeat { T }                 // appliquer T jusqu'au point fixe (repeat(n) borné est réservé en EBNF)
first { T1; T2; ... }        // essayer les alternatives dans l'ordre, s'arrêter au premier succès
all_goals { T }              // appliquer T à chaque but restant
focus { T }                  // appliquer T au but focalisé (focus(n) est réservé en EBNF)
```

### Mots-clés de preuve structurée {#structured-proof-keywords}

```
have   h : T by ...          // introduire une hypothèse locale avec sa preuve
show   goal                  // affirmer ce que l'on prouve
suffices T by ...            // ramener à montrer T
obtain (a, b) from ex        // déstructurer une existentielle
qed                          // clore le but courant (terminal)
```

Les tactiques utilisateur étendent cet ensemble via le mot-clé de déclaration
`tactic` (voir **Extensibilité des tactiques** ci-dessous).

## `calc` — raisonnement équationnel {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## Vérification par la machine {#machine-checking}

Chaque terme de preuve — qu’il soit écrit à la main, produit par une tactique
ou généré à partir d’un certificat SMT — parvient à **`verum_kernel`**, le
vérificateur de confiance de style LCF. Le noyau revérifie le terme de preuve
par rapport à son type déclaré à l’aide d’une règle de typage par constructeur
de `CoreTerm` — Var / Universe / Pi / Lam / App / Sigma / Pair / Fst / Snd /
PathTy / Refl / PathOver / HComp / Transport / Glue / Refine / Quotient /
QuotIntro / QuotElim / Inductive / Elim / Axiom ainsi que les opérateurs
Diakrisis ε/α + modaux + cohésifs (∫ ⊣ ♭ ⊣ ♯). La taxonomie complète des
règles énumère 38 règles de noyau nommées (`KernelRule` dans
`proof_tree.rs::full_list()`) ; voir
[noyau de confiance](/fr/docs/architecture/trusted-kernel) pour la liste
complète et les limites exactes d’application (`HComp` et `Glue` nommés
renvoient actuellement `UnsupportedCubical`, et `replay_smt_cert` valide
l’enveloppe du certificat ainsi que le hachage d’obligation avant de renvoyer
`Err(KernelError.UnsupportedSmtCertificate)` — les certificats SMT ne sont
pas tenus pour fiables ni rejoués dans le noyau). Le rejeu portable des preuves fermées
(`verum-native/1` et l’option `verum-native-funext/1`) s’exécute via le double
vérificateur par substitution et NbE de `verum_proof`, tandis que les théorèmes
exacts de niveau supérieur (y compris les hypothèses de lois dépendantes de
rang 2 uniquement sur méta-paramètres `fn<i: meta X>() -> E(...)` instanciées
via `law(j)`) s’élaborent via `verum_source_proof`.

C’est la raison pour laquelle les tactiques sont *en dehors* de la base de
confiance de Verum — une tactique boguée soit échoue à construire un terme de
preuve, soit en construit un mal typé que le noyau rejette ; elle ne peut pas
faire passer un faux théorème au travers de la porte.

`@verify(certified)` exécute en plus une validation croisée via une technique
de vérification orthogonale (via `solve_cross_validate` dans
`verum_smt::portfolio_executor`) et des contrôles de formation par le noyau. Les
certificats de preuve natifs clos utilisent le format `.vproof` /
`verum-native/1` revérifié via `verum check-proof`. Notez que `verum export`
prend en charge `typed-ir` et `owl2-fs` et refuse les formats d’assistants de
preuve externes (Lean, Coq, Agda, Dedukti, Metamath) avec le code de sortie
`106` avant d’écrire tout fichier — voir [Export de preuves](./proof-export.md).
Voir **[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel)**
pour l’ensemble complet des règles et
**[Axiomes de cadre](/fr/docs/verification/framework-axioms)** pour la façon
dont les résultats postulés sont audités à travers un corpus.

## Bytecode porteur de preuves {#proof-carrying-bytecode}

Le format VBC de Verum embarque optionnellement des certificats de preuve à
côté du bytecode (via `verum_smt::proof_carrying_code`). Un consommateur du
module peut :

- vérifier les preuves de façon indépendante (sans réexécuter le compilateur) ;
- faire confiance au certificat et ignorer la vérification ;
- rejeter le module si le certificat est invalide.

Cela permet de distribuer des bibliothèques vérifiées dont les consommateurs
peuvent auditer les preuves hors ligne.

## Construire une preuve de bas en haut {#building-a-proof-bottom-up}

1. Commencez par `by auto` et observez jusqu’où SMT parvient.
2. En cas d’échec, examinez le contre-exemple.
3. Introduisez des lemmes (`have h: T by ...`) qui décomposent le problème.
4. Procédez par induction là où c’est nécessaire.
5. Atteignez `qed`.

Flux de travail typique d’un utilisateur expérimenté : 60 % des obligations
relèvent de `by auto`, 30 % de `by induction X; auto`, 10 % demandent un vrai
travail.

## Schémas courants {#common-patterns}

### Induction structurelle sur les listes {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### Analyse par cas sur les types somme {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### Raisonnement par l’absurde {#contradiction}

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... dériver une absurdité à partir de la définition de len()
        qed
    }
}
```

## Extensibilité des tactiques {#tactic-extensibility}

Les utilisateurs peuvent définir des tactiques personnalisées réutilisables
avec le mot-clé de déclaration `tactic` (`grammar/verum.ebnf` `tactic_decl`). Notez que
la répartition directe dans la recherche de preuve des tactiques personnalisées nommées depuis `proof by custom_tactic()`
n’est pas encore câblée dans `verum verify` (voir
[DSL de tactiques](./tactic-dsl.md)) :

```verum
tactic ring_then_smt() {
    first {
        ring;
        simp;
        smt
    }
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_then_smt()
}
```

Voir **[DSL de tactiques](./tactic-dsl.md)** pour les tactiques paramétrées,
l’algèbre des combinateurs, les primitives de métaprogrammation et la
bibliothèque standard de tactiques (`core.proof.tactics`).

## Voir aussi {#see-also}

- **[Vérification graduelle](/fr/docs/verification/gradual-verification)**
  — quand recourir aux preuves ; la répartition de stratégie à deux couches.
- **[Cubical & HoTT](/fr/docs/verification/cubical-hott)** — techniques de
  preuve pour les types de chemins.
- **[Axiomes de cadre](/fr/docs/verification/framework-axioms)** —
  postuler des résultats externes (Lurie HTT, Connes, Petz, …) avec des
  citations explicites, consommés par `apply` à l’intérieur des corps de preuve.
- **[Architecture → intégration SMT](/fr/docs/architecture/smt-integration)**
  — comment les tactiques invoquent le solveur.
- **[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel)**
  — la boucle de vérification LCF qui revérifie chaque terme de preuve émis par
  les tactiques ; chacune des 22 tactiques de la grammaire se situe hors de la
  TCB parce que la vérification du noyau est l’unique porte.
