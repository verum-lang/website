---
sidebar_position: 5
title: "Preuves"
description: "Documentation Verum : Preuves."
locale: "fr"
canonicalId: "verification/proofs"
canonicalSha256: "f51d4da76e665320"
slug: "/fr/docs/verification/proofs"
---

# Preuves {#proofs}

Lorsque SMT ne peut pas décharger une obligation — parce que la théorie est
indécidable, la structure des quantificateurs est difficile ou l’invariant
exige une induction — vous écrivez un **terme de preuve**.

Le DSL de preuve de Verum s’inspire des tactiques de Coq et des preuves en mode
terme de Lean, mais il est intégré directement dans le langage.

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
| `rewrite [= lemma]` | réécrire à l’aide d’un lemme |
| `unfold name`   | déplier une définition |
| `apply lemma`   | appliquer un lemme nommé |
| `exact term`    | clore avec le terme donné |
| `intro` / `intros` | introduire des hypothèses |

### Spécifiques à Cubical / HoTT {#cubical-hott-specific}

| Tactique | Rôle |
|---|---|
| `cubical`         | router vers le normalisateur cubique |
| `category_simp`   | réécritures de théorie des catégories |
| `category_law`    | appliquer une loi catégorielle par son nom |
| `descent_check`   | vérifier une propriété de type descente |

### Combinateurs {#combinators}

```
try { T } [else { T' }]      // tenter T, se rabattre sur T' en cas d'échec
repeat [(n)] { T }           // appliquer T jusqu'à n fois (ou jusqu'au point fixe)
first { T1; T2; ... }        // essayer les alternatives dans l'ordre, s'arrêter au premier succès
all_goals { T }              // appliquer T à chaque but restant
focus(n) { T }               // appliquer T uniquement au but numéro n
```

### Mots-clés de preuve structurée {#structured-proof-keywords}

```
have   h : T by ...          // introduire une hypothèse locale avec sa preuve
show   goal                  // affirmer ce que l'on prouve
suffices T by ...            // ramener à montrer T
obtain (a, b) by ex          // déstructurer une existentielle
qed                          // clore le but courant (terminal)
```

Les tactiques utilisateur étendent cet ensemble via `@tactic meta fn` (voir
**Extensibilité des tactiques** ci-dessous).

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
`KernelError::UnsupportedSmtCertificate` tant qu’une reconstruction vérifiée
règle par règle n’est pas disponible). Le rejeu portable des preuves fermées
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
`verum_smt::backend_switcher`) et, en cas de succès, émet un `.verum-cert`
transportant le terme de preuve ainsi que sa liste de dépendances aux axiomes de
cadre. Voir
**[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel)**
pour l’ensemble complet des règles et
**[Axiomes de cadre](/fr/docs/verification/framework-axioms)** pour la façon
dont les résultats postulés apparaissent dans l’enveloppe du certificat.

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
        case None    => qed
        case Some(n) => qed
    }
}
```

### Raisonnement par l’absurde {#contradiction}

```verum
lemma no_negative_length(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... dériver une absurdité à partir de la définition de len()
        qed
    }
}
```

## Extensibilité des tactiques {#tactic-extensibility}

Les utilisateurs peuvent définir des tactiques personnalisées via `meta fn`
(voir **[Métaprogrammation](/fr/docs/language/meta/overview)**) :

```verum
@tactic
meta fn my_tactic(goal: quote) -> quote { ... }

theorem foo() -> ... {
    by my_tactic;
}
```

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
