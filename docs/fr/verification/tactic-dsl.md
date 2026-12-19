---
sidebar_position: 6
title: "DSL de tactiques"
description: "Documentation Verum : DSL de tactiques."
locale: "fr"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/fr/docs/verification/tactic-dsl"
---

# DSL de tactiques {#tactic-dsl}

> Une tactique est un petit programme qui reçoit un but de preuve et
> produit un terme du noyau — ou zéro ou plusieurs buts plus petits. Le
> DSL de tactiques de Verum est de première classe et réflexif : les
> tactiques s’écrivent en Verum même (sous forme de `@tactic meta fn`),
> elles voient les buts comme des données introspectables et elles émettent
> des valeurs `CoreTerm` que le noyau valide.

Les tactiques intégrées décrites dans [Preuves](./proofs.md) ne forment que
le cœur du DSL ; tout ce qu’un utilisateur peut écrire, la bibliothèque
standard peut l’écrire. Cette page s’adresse aux auteurs de tactiques
personnalisées — développeurs de bibliothèques, intégrateurs de frameworks
et toute personne ayant besoin d’un schéma de preuve absent de l’ensemble
standard.

:::note
Le DSL de tactiques est composable à plusieurs granularités : des
expressions tactiques de surface (`auto; simp`), des déclarations
`@tactic` pour les tactiques nommées réutilisables, et `@tactic meta fn`
pour les tactiques métaprogrammées qui inspectent et manipulent la forme du
but. L’aller-retour citation/décitation (`quote`/`unquote`) est imposé
structurellement pour les termes propositionnels et du premier ordre ; une
citation plus riche pour les termes dépendants (Π/Σ/Path) en est
l’extension naturelle.
:::

---

## 1. Le modèle d’exécution {#1-the-execution-model}

Une tactique s’exécute à l’**étape 1** — l’étape de métaprogrammation. Elle
tourne pendant la phase de recherche de preuves de `verum verify`, après
que le vérificateur de types a élaboré l’énoncé du théorème et avant que
le noyau ne valide le terme de preuve.

```mermaid
flowchart LR
    A["Énoncé du théorème<br/>AST élaboré"] --> B["Orchestrateur de recherche de preuves"]
    B --> C["Environnement d’exécution du DSL de tactiques"]
    C --> D{"Sortie de la tactique"}
    D -->|"un sous-but"| B
    D -->|"plusieurs sous-buts"| B
    D -->|"fermé"| E["Valeur CoreTerm"]
    E --> F["Validation par le noyau"]
    F --> G["Théorème admis"]
```

L’environnement d’exécution des tactiques fournit à chaque tactique :

- **But.** L’obligation de preuve courante : une `Proposition` ainsi
  qu’une liste d’hypothèses `Hypothesis`.
- **Contexte.** Les informations de portée — paramètres de type dans la
  portée, prédicats reflétés disponibles, axiomes de framework
  énumérables.
- **Cache.** Une table de mémoïsation des sous-buts déjà prouvés (limitée
  à cette recherche de preuves).

La tactique renvoie l’un des quatre résultats suivants :

| Résultat      | Sémantique                                                     |
|---------------|----------------------------------------------------------------|
| `Closed(ct)`  | La tactique a trouvé une preuve. `ct` est un `CoreTerm` que le noyau valide. |
| `Subgoals(g)` | La tactique a décomposé le but en zéro ou plusieurs sous-buts. |
| `Unknown`     | La tactique ne s’applique pas à ce but. Essayer la suivante.   |
| `Failed(r)`   | La tactique s’applique mais ne peut pas avancer. `r` est un diagnostic. |

---

## 2. Écrire une tactique {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // introspecter ; émettre Subgoals ou Closed
}
```

`meta fn` marque la fonction comme un métaprogramme d’étape 1. `@tactic`
l’enregistre auprès de l’orchestrateur de recherche de preuves afin
qu’elle devienne adressable par son nom dans `proof by my_tactic`.

### 2.1 Introspection du but {#2-1-goal-introspection}

Un `Goal` possède trois accesseurs :

```verum
// Source : `core/math/tactics.vr`.
public type Goal is {
    /// La proposition à prouver.
    proposition: TacticProp,
    /// Hypothèses locales dans la portée, indexées par nom.
    hypotheses:  List<Hypothesis>,
    /// Une indication d’affichage optionnelle utilisée par le mode interactif.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="Ce bloc ne correspondait pas à la bibliothèque, sur chaque champ"}
Il indiquait `prop: Proposition`, `hyps: List<Hypothesis>` et
`scope: ScopeInfo`. Les noms déclarés sont `proposition`, `hypotheses` et
`label` ; le type déclaré est `TacticProp` (un newtype sur `Int`, et non
la riche somme `Proposition` décrite ci-dessous) ; et **`ScopeInfo` n’est
déclaré nulle part** — ni dans `core/` ni sur cette page — si bien qu’un
lecteur recopiant le bloc obtenait un champ faisant référence à un type
inexistant. De même, `Hypothesis` possède deux champs (`name`, `hyp`), et
non trois, et il n’existe pas de `HypSource`.

La somme `Proposition` montrée dans le bloc suivant est une ESQUISSE DE
CONCEPTION d’une vue plus riche des propositions, et non le type que
`Goal` transporte actuellement. Lisez-la comme la forme vers laquelle tend
le DSL ; `TacticProp` est ce qu’une tactique reçoit aujourd’hui.
:::

`Proposition` est une vue discriminée sur `CoreTerm` :

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // égalité propositionnelle
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // échappatoire
```

`@quote` élève une expression Verum en un `CoreTerm` :

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` construit un `CoreTerm` représentant `expr` avec les
interpolations `?{…}` substituées. `prop_eq` est un utilitaire de la
bibliothèque standard pour l’égalité structurelle sur les `Proposition`.

### 2.2 Émission de sous-buts {#2-2-subgoal-emission}

Les tactiques structurelles décomposent le but :

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

La liste des sous-buts est consommée par l’orchestrateur ; chaque sous-but
est ensuite prouvé par le reste du script de tactique.

### 2.3 Composition {#2-3-composition}

Les tactiques se composent via des combinateurs :

```verum
// Essayer chaque tactique tour à tour ; le premier succès l’emporte.
proof by first(refl_if_identical, split_conjunction, smt)

// Appliquer la première, puis appliquer la seconde à chaque sous-but résultant.
proof by split_conjunction; auto

// Appliquer jusqu’à ce qu’il n’y ait plus de progrès.
proof by repeat(split_conjunction)

// Appliquer au plus N fois.
proof by repeat(n: 5, simp)
```

Les combinateurs sont eux-mêmes des tactiques. L’ensemble intégré (voir
[Preuves](./proofs.md) § « Combinators ») peut être étendu.

### 2.4 Réécriture {#2-4-rewriting}

Une tactique de réécriture applique un lemme comme réécriture de gauche à
droite :

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Rechercher l’énoncé du lemme.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Attendre une égalité l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Trouver les occurrences de lhs dans le but ; remplacer par rhs.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // rien à réécrire
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

La tactique intégrée `rewrite` de Verum est une spécialisation de ce
schéma ; les variantes définies par l’utilisateur (unidirectionnelle,
profondeur bornée, conditionnelle) suivent la même recette.

---

## 3. Combinateurs de tactiques : l’algèbre {#3-tactic-combinators-the-algebra}

L’orchestrateur traite les tactiques comme des valeurs de type `Tactic`
munies d’une petite algèbre :

```text
Tactic ::= atomic        -- toute @tactic meta fn
        |  Tactic ; Tactic     -- séquence
        |  Tactic | Tactic     -- choix (le premier succès l’emporte)
        |  repeat(Tactic)
        |  try(Tactic)         -- n’échoue jamais ; Unknown sur Failed
        |  all(Tactic)         -- appliquer à chaque sous-but
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → essayer la seconde
        |  fail(msg: Text)     -- ne réussit jamais
```

Douze lois sémantiques sont vérifiées. Elles sont recensées en un seul
endroit, dans
[le catalogue des tactiques](/fr/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
qui est généré à partir de `crates/verum_smt/src/tactic_laws.rs` — la
source de vérité unique que lisent le simplificateur, la CLI
`verum tactic laws` et `verum_verification::tactic_combinator`.

Deux points essentiels pour lire une tactique ici :

- L’élément neutre est **`skip`**, et non `ok`. `skip` est la répétition
  à 0 itération de la simplification identité.
- La composition séquentielle et `orelse` forment chacune un monoïde : `;`
  d’élément neutre `skip`, et `||` d’élément neutre `fail`. C’est ce qui
  permet à l’orchestrateur de factoriser les préfixes communs et
  d’aplatir les chaînes d’alternances.

`tactic_laws::normalize()` est une réécriture au point fixe qui applique
chaque loi de `SIMPLIFIER_APPLIES`, et chaque tactique utilisateur est
normalisée par cette fonction à la compilation — ainsi, ce qui s’exécute
est la forme canonique, et non exactement ce que vous avez écrit.

---

## 4. Tactiques de la bibliothèque standard {#4-stdlib-tactics}

La bibliothèque standard fournit plusieurs familles de tactiques. Toutes
se trouvent dans `core.proof.tactics` :

| Famille               | Fichier                      | Rôle                                         |
|-----------------------|------------------------------|----------------------------------------------|
| `basic`               | `basic.vr`                   | refl, assumption, intro, split, left, right. |
| `decision`            | `decision.vr`                | auto, smt, omega, ring, field, simp, blast.  |
| `structural`          | `structural.vr`              | exists, witness, case, induction.            |
| `cubical`             | `cubical.vr`                 | transport, path, glue, hcomp.                |
| `combinators`         | `combinators.vr`             | first, repeat, try, all, fail, orelse.       |
| `scaffolding`         | `scaffolding.vr`             | have, show, suffices, let, obtain, calc.     |
| `unfolding`           | `unfolding.vr`               | rewrite, unfold, reduce.                     |

Chaque fichier est révisable indépendamment. Les tactiques écrites par
les utilisateurs prennent place dans les cogs utilisateurs ; les tactiques
qui méritent de devenir « standard » suivent le processus RFC de la
bibliothèque standard.

---

## 5. Tactiques sensibles aux axiomes de framework {#5-framework-axiom-aware-tactics}

Une tactique peut citer un axiome `@framework` comme étape de clôture :

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Émet le théorème de Baez-Dolan comme axiome asserté.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

L’attribut `@framework` sur une tactique est **hérité** par chaque théorème
que la tactique clôt — c’est-à-dire que tout théorème se terminant par
`proof by g2_symmetry` porte la dépendance de framework `baez_dolan` dans
son certificat. `verum audit --framework-axioms --cone <mod>` le relève
automatiquement.

Voir [Axiomes de framework](./framework-axioms.md) pour le modèle de
confiance.

---

## 6. Diagnostics {#6-diagnostics}

### 6.1 Diagnostic d’échec de tactique {#6-1-tactic-failure-diagnostic}

Lorsque `Failed(reason)` remonte jusqu’au sommet, l’erreur de compilation
inclut la tactique en échec et son but résiduel :

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ cette tactique a échoué sur le sous-but 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (cas de base + pas manuellement)
    - proof by smt                           (force brute ; peut expirer)
    - proof by rewrite(insert_sorted_length); auto
```

Les « tactiques suivantes suggérées » sont des heuristiques issues de
`tactic_heuristics.rs` ; rien ne garantit qu’elles clôturent le but — ce
sont des points de départ pour l’opérateur humain.

### 6.2 Télémétrie {#6-2-telemetry}

`verum smt-stats --tactics` détaille l’utilisation par tactique :

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

Utile pour décider quelles tactiques méritent un effort d’optimisation ou
pour repérer quand l’usage d’une nouvelle tactique témoigne d’une adoption
généralisée.

---

## 7. Étendre l’orchestrateur {#7-extending-the-orchestrator}

Pour les cas rares où une seule `@tactic meta fn` ne suffit pas (par ex.
une recherche coordonnée en plusieurs étapes nécessitant du retour sur
trace), vous pouvez enregistrer un **fournisseur de tactiques** — une
méta-fonction d’étape 1 qui enregistre plusieurs tactiques au moment de la
compilation :

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

Le fournisseur s’exécute pendant la phase d’initialisation de la
recherche de preuves et ses enregistrements sont visibles par les scripts
de tactiques ultérieurs. Voir
[Métaprogrammation → exécution par étapes](../language/meta/staging.md)
pour la sémantique des étapes.

---

## 8. Tester les tactiques {#8-testing-tactics}

Les tactiques sont testables comme n’importe quel autre code Verum :

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

Les tests de tactiques s’exécutent à l’étape 1 (méta-exécution) via
`verum test --meta` ; ils ne produisent pas de binaires d’exécution.

---

## 9. Anti-patrons {#9-anti-patterns}

Cinq motifs à éviter lors de l’écriture de tactiques.

:::caution{title="Aucun linter ne les signale aujourd’hui"}
Rien dans `verum_smt` ni dans `verum_verification` n’inspecte un arbre de
tactiques pour détecter ces formes, et `W501` ne figure dans aucun
registre de codes d’erreur. Chaque occurrence de cette chaîne dans le
compilateur est un commentaire de documentation dans un seul fichier, et
elle désigne l’avertissement de repli en échec doux — un tout autre
diagnostic :

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — all three are ///
```
Lisez cette liste comme des conseils de rédaction, et non comme quelque
chose que le compilateur interceptera à votre place.
:::

1. **`repeat` non borné sans vérification de progrès** — `repeat(smt)` peut
   boucler indéfiniment sur des buts inconnus. Bornez toujours avec
   `repeat(n: 10, smt)` ou utilisez `try(repeat(smt))`.
2. **Tactique dépendant de noms d’hypothèses absolus** — les utilisateurs
   renomment les hypothèses ; la tactique casse silencieusement. Utilisez
   plutôt `hyps.find(|h| h.ty == expected_ty)`.
3. **Effets de bord dans `@tactic meta fn`** — les méta-fonctions doivent
   être pures par définition ; toute E/S ou mutation constitue une violation
   d’étape. Le vérificateur d’étapes rejette les corps de tactiques impurs.
4. **Tactique sans diagnostic sur `Failed`** — incluez toujours une chaîne
   de motif ; « failed » seul n’aide pas.
5. **Attribut `@framework` sans citation** — une citation vide signifie que
   la frontière de confiance n’est pas énumérable ; `verum audit` signale
   cela comme une régression.

---

## 10. Primitives de métaprogrammation {#10-meta-programming-primitives}

Trois variantes d’expressions de tactiques de métaprogrammation forment le
socle à la compilation de la génération de scripts de preuve à la Ltac2 :

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

Il n’existe pas de raccourci par accent grave : `` `(auto; simp) `` n’est
pas un jeton connu de l’analyseur lexical, et `quote { … }` est la forme
que définit la grammaire et qu’utilise `core/` dans 105 fichiers.

`Quote(t)` renvoie une valeur de première classe représentant `t` *sans*
l’exécuter. Le handle peut être passé en argument à une tactique définie
par l’utilisateur, composé avec d’autres handles ou invoqué plus tard via
`Unquote`. À la compilation, le nœud `Quote` est compilé en un combinateur
`skip_strategy()` — les effets de bord de la tactique interne ne se
déclenchent pas tant qu’un `Unquote` correspondant ne s’exécute pas.

Contrat sémantique : `Quote(t)` est inerte vis-à-vis de `t`. Le solveur
n’observe pas les effets de `t` avant `Unquote`.

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` insère la tactique interne dans le contexte de preuve
courant et l’exécute. L’invariant aller-retour `Unquote(Quote(t)) ≡ t` est
imposé structurellement — `compile_tactic` effectue un filtrage par motif
sur `Unquote(Quote(_))` et supprime l’enveloppe intermédiaire, produisant
au niveau combinateur une sortie identique à la compilation directe de `t`.

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` capture un instantané de l’expression du but courant et
renvoie un handle que les méta-tactiques peuvent déstructurer, inspecter
ou transmettre à une autre méta-tactique. Les tactiques ultérieures qui
modifient le but ne mettent pas à jour rétroactivement l’instantané —
c’est une valeur, pas une vue.

---

## 11. Lois algébriques et normalisation {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` fournit les lois algébriques auxquelles obéit
chaque combinateur ainsi qu’un simplificateur au point fixe `normalize()`
qui passe par `compile_tactic` sur le chemin critique. Chaque tactique
compilée est sous forme canonique au moment où elle atteint l’exécuteur.

### 11.1 Les lois {#11-1-the-laws}

| Loi | Énoncé |
|-----|--------|
| L1 Identité à gauche de AndThen  | `skip ; t ≡ t` |
| L2 Identité à droite de AndThen | `t ; skip ≡ t` |
| L3 Associativité de AndThen     | `(a;b);c ≡ a;(b;c)` (forme canonique : associative à droite) |
| L4 Identité à gauche de OrElse  | `fail \| t ≡ t` |
| L5 Identité à droite de OrElse  | `t \| fail ≡ t` |
| L7 Dépliage zéro de Repeat      | `Repeat(t, 0) ≡ skip` |
| L8 Dépliage un de Repeat        | `Repeat(t, 1) ≡ t` |
| L9 Idempotence de OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Non** appliquée : `t ; t ≡ t`. Les effets de bord de la trace du solveur
peuvent différer à chaque invocation, donc l’idempotence de `AndThen` n’est
pas sûre. L9 ne s’applique qu’aux feuilles `Single` où la seconde
invocation ne peut jamais s’exécuter en pratique (`OrElse` court-circuite
en cas de succès).

### 11.2 Pourquoi la normalisation est importante {#11-2-why-normalization-matters}

Une tactique écrite par l’utilisateur `Seq(GoalIntro, body)` se compilait
avant correctif en `AndThen(skip, body)` et l’exécuteur distribuait une
étape `skip` sans effet avant `body`. Avec `normalize` branché, chaque
sortie de compilation est associative à droite avec les identités
`skip`/`fail` supprimées — la forme que voit l’exécuteur est la forme que
l’utilisateur a écrite.

### 11.3 Éléments neutres {#11-3-identity-elements}

  * `skip()` — `Repeat` à zéro itération de `Simplify` (réussit, aucun effet)
  * `fail()` — `Single(Custom("fail"))` (échoue toujours)

`skip` et `fail` ont délibérément des formes différentes parce qu’ils sont
les éléments neutres/absorbants de monoïdes *différents* (`AndThen` contre
`OrElse` respectivement).

---

## 12. Organisation de la bibliothèque de tactiques stdlib {#12-stdlib-tactic-library-layout}

La bibliothèque standard de tactiques est organisée en sept fichiers
thématiques sous `core.proof.tactics` :

| Fichier | Tactiques | Nombre |
|---------|-----------|--------|
| `basic.vr`       | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr`  | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr`     | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr`  | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr`     | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr`        | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Total : 51 tactiques déclarées. `mount core.proof.tactics.*` importe toute
la bibliothèque ; `mount core.proof.tactics.arithmetic.*` ciblé par thème
est idiomatique lorsque vous n’en voulez qu’un sous-ensemble.

---

## 13. Registre des paquets de tactiques {#13-tactic-package-registry}

Le registre de paquets de tactiques au niveau des cogs lie les noms de
tactiques à la couche de dépendances plutôt qu’à la couche des intrinsèques.
Quatre classes de consommateurs :

  1. **stdlib** (portée `Stdlib`) — `core.proof.tactics.*`
  2. **projet utilisateur** (portée `Project`) — déclarations `@tactic` locales
  3. **cogs importés** (portée `ImportedCog`) — paquets de tactiques tiers
  4. **CLI verify** — résolution de noms pour chaque référence du DSL

### 13.1 Masquage {#13-1-shadowing}

Ordre de recherche :

```
Project > ImportedCog (ordre d’enregistrement) > Stdlib
```

La première correspondance l’emporte. Une tactique locale au projet masque
toujours la bibliothèque standard ou un cog importé portant le même nom. Le
masquage est explicite, pas accidentel — deux cogs importés qui
définissent tous deux `auto` n’entrent pas en conflit ; le cog enregistré
en premier l’emporte de manière déterministe.

### 13.2 Enregistrement en double {#13-2-duplicate-registration}

Enregistrer deux fois le même couple `(package, name)` échoue avec
`E701 duplicate_tactic_registration`. Enregistrer un paquet sous deux
portées différentes (par ex. une fois comme `Project`, une fois comme
`Stdlib`) échoue avec `E702 package_scope_conflict` — généralement un bogue
de fusion de manifeste.

---

## 14. Points d’extension {#14-extension-points}

- **Paquets de tactiques via les manifestes de cog** :
  `cog add @math/ring-proofs` câble automatiquement un paquet de tactiques
  importé dans la portée `ImportedCog`.
- **Synthèse de tactiques pilotée par SyGuS** : la stratégie `synthesize`
  s’étend de la synthèse de corps de fonction à la proposition de
  compositions entières de tactiques.
- **Quote/unquote pour les types dépendants** : la citation actuelle
  prend en charge les propositions et les termes du premier ordre ; une
  citation plus riche pour les termes Π / Σ / Path en est l’extension
  naturelle.
- **Profilage des tactiques** : graphe de flamme par tactique issu d’une
  exécution de preuve, identifiant quelles tactiques dominent le temps de
  recherche de preuve.

---

## 11. Voir aussi {#11-see-also}

- [Preuves](./proofs.md) — la référence des tactiques intégrées.
- [Noyau de confiance](./trusted-kernel.md) — ce que chaque tactique
  produit en dernier ressort.
- [Axiomes de framework](./framework-axioms.md) — le système
  d’étiquettes de confiance dont héritent les tactiques.
- [Métaprogrammation](../language/meta/overview.md) — le modèle
  d’exécution d’étape 1 qui fait tourner les tactiques.
- [Référence → tactiques](../reference/tactics.md) — référence
  syntaxique des blocs `proof by …`.
