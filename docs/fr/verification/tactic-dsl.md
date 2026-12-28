---
sidebar_position: 6
title: "DSL de tactiques"
description: "Documentation Verum : DSL de tactiques."
locale: "fr"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/fr/docs/verification/tactic-dsl"
---

# DSL de tactiques {#tactic-dsl}

> Une tactique est une stratégie de preuve structurée qui transforme ou clôt
> un but de preuve. Le DSL de tactiques de Verum est intégré directement dans
> la grammaire via le mot-clé `tactic`, se compose à travers une couche de
> combinateurs algébriques et fournit une bibliothèque standard de 56 tactiques
> réparties dans huit modules thématiques sous `core.proof.tactics`.

Les tactiques intégrées décrites dans [Preuves](./proofs.md) forment les
primitives du DSL ; les bibliothèques utilisateur et la bibliothèque standard
construisent des stratégies de plus haut niveau sur exactement la même
surface. Cette page couvre les déclarations `tactic` personnalisées, les types
d’état de preuve, l’algèbre des combinateurs, les primitives de
métaprogrammation et l’organisation de la bibliothèque standard.

:::note{title="Formes de surface et frontière de confiance"}
Les tactiques personnalisées sont déclarées avec le mot-clé `tactic`
(`tactic name(...) { ... }`), et non sous forme d’attributs. Toutes les
tactiques — intégrées, de la bibliothèque standard et écrites par
l’utilisateur — vivent hors de la base de confiance de Verum : tout terme de
preuve qu’une tactique construit est revérifié par `verum_kernel`, et les
tactiques adossées au SMT restent soumises à la frontière de confiance du
solveur (`replay_smt_cert` renvoie
`Err(KernelError.UnsupportedSmtCertificate)` plutôt que d’admettre des traces
opaques de solveur comme dérivations du noyau).
:::

---

## Démarrage rapide — tactiques personnalisées et théorèmes vérifiés {#quick-start}

Déclarez des combinateurs de tactiques réutilisables avec le mot-clé `tactic`
aux côtés de théorèmes `@verify(formal)` déchargés par les tactiques intégrées
(`auto`, `omega`, `cases`, `refl`, `apply`) :

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

Exécutez `verum verify` pour vérifier le typage de la déclaration de tactique
et décharger le théorème à travers le solveur et le noyau de preuve :

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Frontière actuelle d’expansion des tactiques"}
Les déclarations `tactic` définies par l’utilisateur sont analysées, vérifiées
au typage et compilées via `compile_tactic` / `tactic_laws::normalize()`.
La répartition directe de recherche de preuves pour des tactiques nommées
personnalisées depuis `proof by custom_tactic()` est encore en cours
d’intégration dans `verum verify` ; utilisez aujourd’hui les tactiques intégrées
(`auto`, `omega`, `cases`, `refl`, `apply`) pour décharger les obligations de
bout en bout.
:::

---

### Exemple exécutable de tactique {#runnable-tactic-example}

Exécutez un fichier autonome dont le théorème est clos par la tactique intégrée `auto` aux côtés d’une fonction `main` exécutable :

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. Le modèle d’exécution {#1-the-execution-model}

Une tactique s’exécute pendant la phase de recherche de preuves de
`verum verify`, après que le vérificateur de types a élaboré l’énoncé du
théorème et avant la validation du terme de preuve.

```mermaid
flowchart LR
    A[Énoncé du théorème<br/>AST élaboré] --> B[Analyseur de tactiques<br/>TacticExpr]
    B --> C[compile_tactic +<br/>tactic_laws::normalize]
    C --> D[Exécuteur<br/>TacticCombinator]
    D -->|sous-buts| D
    D -->|terme de preuve| E[Validation par le noyau]
    E --> F[Théorème vérifié]
```

Les expressions tactiques de surface (`grammar/verum.ebnf` `tactic_expr`)
s’analysent en `verum_ast::decl::TacticExpr` (distinct de la représentation
interne `verum_smt::user_tactic::TacticExpr`), se compilent en arbres
`TacticCombinator` via `compile_tactic`, et se normalisent via
`verum_smt::tactic_laws::normalize()` avant leur exécution.

Au niveau de la bibliothèque standard Verum (`core.math.tactics`), l’exécution
d’une tactique est modélisée par `ProofState` et `TacticResult` :

| Variante | Sémantique |
|---|---|
| `TacticResult.Success { remaining_goals }` | La tactique a réussi ; une liste `remaining_goals` vide clôt la preuve, tandis que des entrées non vides représentent des sous-buts ouverts. |
| `TacticResult.Failure { reason }` | La tactique n’a pas pu clore ou faire avancer le but ; `reason` porte le texte de diagnostic. |

---

## 2. Écrire une tactique {#2-writing-a-tactic}

### 2.1 Grammaire de déclaration {#2-1-declaration-grammar}

Les tactiques personnalisées sont déclarées avec le mot-clé `tactic`
(`tactic_decl` dans `grammar/verum.ebnf`) :

```verum
tactic name<T: Bound>(param: Type = default) {
    // liaisons let, if/else, match, fail(...) et expressions tactiques
}
```

Les paramètres acceptent aussi bien des sortes du DSL de tactiques (`Expr`,
`Type`, `Tactic`, `Hypothesis`, `Int`, `Prop`) que des types Verum concrets
arbitraires (tels que `Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>`),
avec des valeurs par défaut optionnelles.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

Les tactiques polymorphes paramétrées peuvent contraindre des paramètres de
type et composer d’autres tactiques nommées :

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

Dans le bloc de preuve d’un théorème, invoquez les tactiques personnalisées par
leur nom (avec des arguments de type et des parenthèses optionnels) :

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 État de preuve et types de buts (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

La bibliothèque standard expose le modèle de données de l’état de preuve dans
`core/math/tactics.vr` :

```verum
// Source : `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

Des fonctions auxiliaires dans `core.math.tactics` manipulent directement
`ProofState` :

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — construit un état
  de preuve initial à partir de propositions de haut niveau.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — applique une fonction tactique transformant l’état.
- `all_solved(state: ProofState) -> Bool` — renvoie `true` lorsque
  `state.goals` est vide.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — ajoute une hypothèse locale en tête du but focalisé.
- `close_goal(state: ProofState) -> ProofState` — retire le but focalisé
  après décharge.

### 2.3 Flot de contrôle dans les blocs de tactiques {#2-3-control-flow-inside-tactic-blocks}

Les corps de blocs de tactiques (`tactic_stmt` dans `grammar/verum.ebnf`)
prennent en charge les liaisons locales `let`, les chaînes `if`/`else`,
l’aiguillage `match` et les sorties explicites `fail(expr)` :

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle n’est pas une méta-fonction enregistrée"}
`@llm_oracle` n’est pas enregistré dans `verum_ast::meta_fn::REGISTRY`. En
position d’expression ordinaire, l’appel d’un `@name(...)` inconnu est refusé
avec `error<E0410>: unknown meta-function`. À l’intérieur d’un corps `tactic`,
le corps est analysé sans vérification des méta-fonctions en position
d’expression ; considérez le bloc ci-dessus comme la forme visée d’une tactique
d’oracle plutôt que comme un oracle exécutable à l’exécution.
:::

### 2.4 Composition et combinateurs {#2-4-composition-and-combinators}

Les tactiques se composent à l’aide des combinateurs en bloc et en liste
définis par `grammar/verum.ebnf` (`tactic_expr`) :

```verum
// Essayer les alternatives dans l'ordre ; le premier succès l'emporte (la forme en bloc utilise `;`).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// La forme en liste utilise `,` entre crochets.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Composition séquentielle : appliquer la première, puis appliquer la seconde aux sous-buts.
tactic split_and_close() {
    split; auto
}

// Essayer avec repli explicite.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Répéter jusqu'au point fixe (`repeat(n)` est réservé dans grammar/verum.ebnf
// et n'est pas encore accepté par verum_fast_parser).
tactic simplify_loop() {
    repeat { simp }
}

// Appliquer à chaque but ouvert restant, ou cibler le but actif (`focus(n)`
// est réservé dans grammar/verum.ebnf et n'est pas encore accepté par verum_fast_parser).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Combinateurs de tactiques : l’algèbre {#3-tactic-combinators-the-algebra}

En interne, `compile_tactic` abaisse les expressions tactiques de surface en
arbres `TacticCombinator` (`Single`, `AndThen`, `OrElse`, `Repeat`, `TryFor`,
`WithParams`, `IfThenElse`, `ParOr`).

Douze lois sémantiques régissent ces combinateurs. La liste complète se trouve
dans [le catalogue des tactiques](/fr/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
adossée à `crates/verum_smt/src/tactic_laws.rs` — la source unique de vérité
lue par le simplificateur, la CLI `verum tactic laws` et
`verum_verification::tactic_combinator`.

Deux identités algébriques sont particulièrement importantes :

- L’élément neutre de la composition séquentielle (`;`) est **`skip`**
  (une répétition à zéro itération de `Simplify` : réussit sans effet).
- L’élément neutre de l’alternation (`|`) est **`fail`**
  (`Single(Custom("fail"))` : échoue toujours).

La composition séquentielle `(; , skip)` et l’alternation `(| , fail)` forment
chacune un monoïde, ce qui permet une normalisation canonique sans modifier la
sémantique de preuve.

---

## 4. Lois algébriques et normalisation {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` est un simplificateur à point fixe
invoqué sur chaque sortie `Ok` de `compile_tactic`. Au moment où une tactique
compilée atteint l’exécuteur, l’association à droite et l’élimination des
éléments neutres ont déjà été exécutées.

### 4.1 Lois fondamentales de réécriture {#4-1-core-rewrite-laws}

| Loi | Énoncé |
|---|---|
| L1 Neutre à gauche de AndThen | `skip ; t ≡ t` |
| L2 Neutre à droite de AndThen | `t ; skip ≡ t` |
| L3 Associativité de AndThen | `(a ; b) ; c ≡ a ; (b ; c)` (forme canonique associée à droite) |
| L4 Neutre à gauche de OrElse | `fail \| t ≡ t` |
| L5 Neutre à droite de OrElse | `t \| fail ≡ t` |
| L6 Associativité de OrElse | `(a \| b) \| c ≡ a \| (b \| c)` (forme canonique associée à droite) |
| L7 Dépliage zéro de Repeat | `Repeat(t, 0) ≡ skip` |
| L8 Dépliage un de Repeat | `Repeat(t, 1) ≡ t` |
| L9 Idempotence de OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**Non** simplifié : `t ; t ≡ t`. Les effets de bord sur la trace du solveur et
les compteurs de statistiques peuvent différer d’une invocation à l’autre, si
bien que l’idempotence de AndThen est délibérément omise. L9 ne s’applique
qu’aux tactiques feuilles `Single` où l’évaluation court-circuit garantit que
la seconde branche ne s’exécute jamais si la première réussit.

### 4.2 Pourquoi la normalisation importe {#4-2-why-normalization-matters}

Les nœuds de métaprogrammation tels que `Quote` et `GoalIntro` se compilent
en étapes `skip` au niveau des combinateurs. Exécuter `normalize()` dans
`compile_tactic` élimine les enveloppes redondantes `AndThen(skip, body)` et
produit des arbres de combinateurs canoniques déterministes afin que des
tactiques structurellement équivalentes soient comparées égales d’un paquet à
l’autre.

---

## 5. Primitives de métaprogrammation {#5-meta-programming-primitives}

Quatre méta-tactiques de la bibliothèque standard résident dans
`core/proof/tactics/meta.vr` et correspondent aux variantes `Quote`, `Unquote`
et `GoalIntro` de `verum_smt::user_tactic::TacticExpr` :

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` capture une expression tactique comme valeur de première
classe sans l’exécuter. (Il n’existe pas de raccourci par accent grave dans
l’analyseur lexical ; `quote { ... }` est la forme grammaticale.) À la
compilation, `Quote(t)` s’abaisse vers `skip()` — les effets de la tactique
interne ne se déclenchent pas tant qu’un `unquote` correspondant ne l’exécute
pas.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` insère une tactique citée dans le contexte de preuve courant
et l’exécute. L’invariant d’aller-retour `Unquote(Quote(t)) ≡ t` est imposé
structurellement par `compile_tactic`, qui retire directement les enveloppes
citation/décitation redondantes.

### 5.3 `goal_intro` et `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` prend un instantané du but de preuve courant dans une poignée
locale qui peut être inspectée ou passée à des tactiques auxiliaires ;
`hypotheses_intro` prend un instantané de la liste des hypothèses locales. Les
tactiques ultérieures qui transforment l’état de preuve ne modifient pas
rétroactivement un instantané antérieur.

---

## 6. Preuves et tactiques sensibles aux axiomes de cadre {#6-framework-axiom-aware-tactics}

Placez les attributs `@framework(id, "citation")` sur les déclarations
`axiom`, `theorem`, `lemma` ou `corollary` (`verum_fast_parser` ignore
actuellement les attributs externes sur les éléments `tactic`, et
`verum audit --framework-axioms` inspecte les déclarations `Theorem`,
`Lemma`, `Corollary` et `Axiom`) :

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

L’identifiant de cadre dans `@framework(id, "citation")` est un identifiant
non entouré de guillemets (pas un littéral chaîne). Pour inspecter chaque
citation de cadre dans le projet et tracer quels théorèmes dépendent d’un
axiome donné, exécutez :

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

Voir [Axiomes de cadre](./framework-axioms.md) pour le modèle de confiance et
les règles de citation.

---

## 7. Diagnostics et profilage {#7-diagnostics-and-profiling}

### 7.1 Diagnostics d’échec de tactique {#7-1-tactic-failure-diagnostics}

Lorsqu’une tactique échoue à clore un but, le vérificateur signale l’étape
tactique défaillante accompagnée du but résiduel et des hypothèses dans la
portée :

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 Profilage du temps de vérification {#7-2-profiling-verification-time}

Utilisez `--profile-obligation` pour inspecter le temps de vérification par
obligation (incluant les preuves de théorèmes et les contrôles de contrats)
et `verum smt-stats` pour les statistiques agrégées du solveur et par
théorie :

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Empaquetage modulaire des tactiques {#8-modular-tactic-packaging}

Pour partager une famille de tactiques spécifiques à un domaine entre modules
ou cogs, déclarez des éléments `tactic` paramétrés dans un module dédié et
réexportez-les avec `public mount` :

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

Les modules en aval montent toute la famille avec
`mount my_cog.ring_tactics.*;`, tout comme `core.proof.tactics` réexporte ses
huit sous-modules.

---

## 9. Tester les tactiques {#9-testing-tactics}

Testez les fonctions auxiliaires d’état de preuve avec des fonctions `@test`
standard et exercez les déclarations `tactic` personnalisées sur des
déclarations `theorem` représentatives :

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

Exécutez les tests unitaires avec `verum test` (en filtrant avec `--filter`)
et vérifiez les théorèmes déchargés par tactique avec `verum verify` :

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Recommandations d’écriture {#10-authoring-guidelines}

Gardez vos tactiques personnalisées prévisibles et maintenables en suivant
cinq règles pratiques :

1. **Encadrez les boucles `repeat`.** Un `repeat { smt }` non borné peut
   tourner indéfiniment sur des buts indécidables ; préférez des étapes de
   simplification terminantes ou enveloppez les étapes faillibles dans
   `try { ... } else { ... }` (notez que la forme bornée `repeat(n)` est
   réservée dans l’EBNF et n’est pas encore analysée).
2. **Évitez les noms d’hypothèses fragiles.** Les utilisateurs renomment les
   liaisons locales ; préférez des tactiques qui cherchent par forme de
   proposition (`assumption`, `contradiction`, `rewrite`) plutôt que de coder
   en dur des noms de variables locales.
3. **Gardez les tactiques pures.** Les tactiques s’exécutent durant
   l’élaboration et la recherche de preuves ; ne dépendez pas d’E/S externes
   ni d’un état mutable caché.
4. **Fournissez des raisons d’échec claires.** Lors d’un appel à `fail(...)`,
   indiquez le prérequis manquant ou la forme de but non prise en charge afin
   que les appelants puissent agir à partir du diagnostic.
5. **Citez toujours les axiomes de cadre.** Chaque marqueur
   `@framework(id, "citation")` doit porter une chaîne de citation non vide ;
   les marqueurs mal formés font échouer `verum audit --framework-axioms`.

---

## 11. Organisation de la bibliothèque standard de tactiques {#11-stdlib-tactic-library-layout}

La bibliothèque standard de tactiques (`core/proof/tactics/`) est organisée en
**huit** fichiers thématiques déclarant **56** tactiques (toutes réexportées
publiquement par `core/proof/tactics/mod.vr`) :

| Fichier | Tactiques | Nombre |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Total : **56 tactiques déclarées** réparties dans **8 fichiers**.
`mount core.proof.tactics.*;` met toute la bibliothèque dans la portée ; les
importations thématiques telles que `mount core.proof.tactics.arithmetic.*;`
sont idiomatiques lorsqu’une seule famille est nécessaire.

Des tactiques algébriques, catégoriques et HoTT propres à un domaine
(`ring_law`, `field_law`, `group_law`, `lattice_law`, `category_law`,
`category_simp`, `functor_law`, `cubical`, `descent_check`, `topos_simp`,
`homotopy`, `oracle`, `norm_num`, `decide`, `assumption`, `contradiction`)
vivent en outre dans `core.math.tactics`.

---

## 12. Registre des paquets de tactiques {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` lie les noms de tactiques
au niveau de la couche de dépendances des cogs plutôt que sous forme
d’intrinsèques codées en dur dans le compilateur. Il dessert quatre portées
de consommateurs :

1. **Stdlib (portée `Stdlib`)** — `core.proof.tactics.*`.
2. **Projet utilisateur (portée `Project`)** — déclarations `tactic` locales
   dans les fichiers `.vr` du projet courant.
3. **Cogs importés (portée `ImportedCog`)** — paquets de tactiques tiers
   ajoutés au manifeste du projet (par ex. via `verum deps add <package>`).
4. **CLI du vérificateur** — résolution de noms pour les références de
   tactiques dans les scripts de preuve.

### 12.1 Masquage {#12-1-shadowing}

La recherche parcourt les portées selon un ordre de priorité déterministe :

```text
Project > ImportedCog (ordre d'enregistrement) > Stdlib
```

La première correspondance l’emporte. Une tactique locale au projet masque une
tactique de cog importé ou de la bibliothèque standard portant le même nom, et
parmi les cogs importés le paquet enregistré en premier l’emporte de manière
déterministe.

### 12.2 Enregistrement en double et conflits de portée {#12-2-duplicate-registration-and-scope-conflicts}

Enregistrer deux fois le même couple `(package, name)` renvoie
`E701 duplicate_tactic_registration`. Enregistrer un paquet sous deux portées
différentes (par exemple une fois en `Project` et une fois en `Stdlib`)
renvoie `E702 package_scope_conflict`.

---

## 13. Voir aussi {#13-see-also}

- [Preuves](./proofs.md) — tactiques intégrées et syntaxe de preuve
  structurée.
- [Outillage → Catalogue des tactiques](../tooling/tactic-catalogue.md) — les
  12 lois algébriques des combinateurs et les sous-commandes CLI
  `verum tactic`.
- [Noyau de confiance](./trusted-kernel.md) — les règles du noyau qui
  vérifient les termes de preuve natifs.
- [Axiomes de cadre](./framework-axioms.md) — citations de confiance explicites
  auditées à travers un corpus.
- [Référence → tactiques](../reference/tactics.md) — référence syntaxique pour
  les blocs `proof by …`.
