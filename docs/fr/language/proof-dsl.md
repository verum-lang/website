---
sidebar_position: 27
title: DSL de preuve
description: Théorèmes, lemmes, tactiques et preuves calculatoires en Verum.
locale: "fr"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/fr/docs/language/proof-dsl"
---

# Le DSL de preuve {#the-proof-dsl}

Le DSL de preuve de Verum est la surface au niveau du langage dédiée à la vérification formelle
au-delà des types de raffinement et des clauses `ensures`. Il permet d'énoncer et de
prouver des théorèmes directement dans le code source, d'écrire des tactiques personnalisées et d'extraire
des certificats vérifiables par machine.

Cette page documente la syntaxe et la sémantique de `theorem`, `lemma`,
`axiom`, `corollary`, `tactic`, `calc` et des preuves structurées
(`have`/`show`). Pour le catalogue des tactiques, voir
**[reference/tactics](/fr/docs/reference/tactics)**. Pour savoir comment le moteur
choisit un backend, voir
**[verification/smt-routing](/fr/docs/verification/smt-routing)**.

:::caution{title="Le corps d'une tactic est analysé syntaxiquement mais non vérifié"}

La résolution des noms et la vérification de types n'entrent pas dans le
corps d'une `tactic`. Les deux mêmes lignes sont refusées dans `fn` et acceptées
dans `tactic` :

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepté, rc=0
    let best: Int = "not an int";                 // accepté, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Seules les erreurs syntaxiques sont interceptées — l'analyseur entre bien dans le corps. Ainsi, un
`verum check` sans erreur sur un fichier contenant une tactique ne dit rien sur
ce à quoi le corps de la tactique fait référence ni sur la cohérence de ses types. Lisez les
corps figurant sur cette page comme des illustrations de forme, et n'attendez aucune
aide du compilateur lors de l'écriture des vôtres.

:::

## Démarrage rapide {#quick-start}

Énoncez un `theorem` et un `lemma` déchargés automatiquement avec
`proof by auto`, accompagnés d’un `fn main()` exécutable vérifiant les
identités sur des entiers concrets :

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## Cinq formes de déclaration {#five-declaration-forms}

### `theorem` — la forme canonique {#theorem-the-canonical-form}

Un théorème est une proposition nommée accompagnée d'une preuve.

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- La liste des paramètres donne les variables quantifiées universellement.
- `requires` / `ensures` énoncent les préconditions et postconditions.
- Si une ou plusieurs clauses `ensures` sont suivies de `: P`, la preuve doit établir chaque postcondition et `P` sous les mêmes hypothèses.
- Le corps `proof` est le terme de preuve — une expression de tactique, un terme
  explicite ou un bloc structuré.

### `lemma` — résultats auxiliaires {#lemma-auxiliary-results}

Syntaxiquement identique à `theorem` ; destiné aux lemmes auxiliaires utilisés uniquement
à l'intérieur d'autres preuves. Les lemmes participent à la recherche par tactique
(`auto`, `blast`, `smt`) lorsque leur nom est dans la portée.

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — hypothèses non prouvées {#axiom-unproven-assumptions}

Un `axiom` énonce une proposition sans preuve. Le compilateur l'accepte ;
la stratégie de vérification **certified** refuse de terminer sur une preuve
qui dépend transitivement d'axiomes (de sorte que l'usage des axiomes reste visible et
audité).

Le corps d'un axiome est sa proposition affirmée — quantifiée universellement
sur les paramètres. `ensures` est la manière canonique de l'écrire :

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  ET  0 + a == a  ET  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

Sémantique :

| Clauses présentes               | Proposition affirmée                 |
|---------------------------------|--------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                        |
| `requires R` + `ensures E`      | `R → E`                              |
| `requires R₁, …, Rₖ` (hérité)   | `R₁ ∧ … ∧ Rₖ` (traité comme ensures) |
| Aucune                          | `true`                               |

À utiliser avec parcimonie — chaque axiome constitue une brèche dans le modèle de confiance.

#### Axiomes au niveau du protocole {#protocol-level-axioms}

Les axiomes peuvent figurer dans le corps d'un protocole. Ils font alors partie de la
**théorie** du protocole — chaque bloc `implement` pour ce protocole
porte une obligation de preuve pour chaque axiome, ce qui impose la lecture
en théorie des modèles du protocole :

> Un bloc `implement P for T` **est** un modèle de la théorie `P` si et seulement si
> chaque axiome de `P` est vérifié sur les opérations concrètes de `T`.

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

Lors de la vérification, chaque bloc `implement P for T` instancie chaque
axiome de `P` sur les opérations concrètes de `T` et les vérifie en mode fermé
sur échec (*fail-closed*) :

- Les clauses explicites `proof <name> by <tactic>;` à l'intérieur du bloc
  `implement` doivent correspondre à un axiome déclaré de `P` (les noms
  inconnus sont rejetés) et fermer chaque sous-but sans recours non autorisé
  à `admit`/`sorry`.
- Les axiomes de protocole sans clause `proof` explicite sont déchargés
  automatiquement par le backend de vérification (`auto`), qui réfute les
  implémentations violant les lois à l'aide d'un contre-exemple plutôt que de
  les accepter silencieusement.

### `corollary` — conséquences {#corollary-consequences}

Un corollaire énonce une conséquence sous forme de proposition explicite ou de postcondition.
Sa preuve utilise les mêmes mécanismes vérifiés qu'un théorème ou un lemme ; le nom
à lui seul n'introduit aucune hypothèse ni dépendance envers une autre déclaration.

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — stratégies de preuve personnalisées {#tactic-custom-proof-strategies}

Une tactique définie par l'utilisateur compose des tactiques existantes pour en former de nouvelles :

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

Les tactiques nommées peuvent ensuite apparaître partout en position `by` :

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

Les tactiques sont **génériques**, **typées** et **structurées**. Une seule
déclaration de tactique peut :

- ouvrir des variables de type — `tactic category_law<C>() { … }`,
  invoquée avec `category_law<F.Source>()` ;
- accepter des paramètres typés avec valeurs par défaut — `oracle(goal: Prop, confidence: Float = 0.9)` ;
- utiliser `let`, `match`, `if`/`else` et `fail` à l'intérieur du corps pour
  la composition monadique et la recherche de preuve dirigée par motifs.

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle n’est pas une méta-fonction enregistrée du compilateur"}

Chaque `@name(...)` en position d’expression est vérifié par rapport à l’autorité unique `verum_ast::meta_fn::REGISTRY` avant l’inférence de types. Comme `@llm_oracle` n’est ni une méta-fonction enregistrée du compilateur ni une déclaration `meta` dans la portée, l’appeler dans du code vérifié est immédiatement refusé avec

    error<E0410>: unknown meta-function `@llm_oracle`

plutôt que typé comme `Unit` ou abaissé en `nil` (les appels à une déclaration `meta` locale non expansée sont de même refusés avec `error<E0441>`). À l’intérieur d’un corps de `tactic`, la vérification des types n’entre pas dans le corps (comme indiqué ci-dessus), de sorte que seul l’avertissement `E0410` de l’analyseur s’y applique. Dans `core/math/tactics.vr`, `tactic oracle` porte `@verify(formal)` (et non une porte de fonctionnalité `@cfg`) en tant que tactique modèle. Lisez le bloc ci-dessus comme la forme visée d’une tactique d’oracle plutôt que comme du code exécutable.
:::

Voir **[reference/tactics — Tactiques définies par l'utilisateur](/fr/docs/reference/tactics#user-defined-tactics)**
pour la grammaire complète, le tableau des sortes de paramètres et la référence des combinateurs.

## Trois formes de corps de preuve {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

La forme compacte. L'expression de tactique peut être une tactique unique, une
séquence (`t1; t2`) ou n'importe quel combinateur.

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

Une méthode structurée `proof by induction`, `proof by cases` ou
`proof by contradiction` possède ses propres preuves de branches. Faire suivre une telle
méthode par d'autres tactiques est rejeté : aucune tactique finale ne peut être ignorée.
Placez les éléments de preuve des branches à l'intérieur de la méthode. Les tactiques d'élimination
nommées sans bloc de cas, telles que `induction path; exact(base)`, restent des séquences
de tactiques ordinaires ; leur prise en charge dépend du backend de preuve sélectionné.

La syntaxe des preuves est vérifiée sans rejeter les éléments de preuve fournis. L'induction
forte et l'induction bien fondée conservent leurs identités de méthode distinctes ; l'induction
bien fondée exige sa relation `ordered_by`. Le backend de tactiques hérité refuse
les deux méthodes en l'absence d'éliminateur vérifié et de preuve de bonne fondation ;
il ne leur substitue pas l'induction ordinaire. Les noms de méthodes inconnus sont rejetés.
Les corps de méthodes ou de termes imbriqués utilisés comme étapes individuelles d'une preuve structurée,
les modificateurs `using` et les blocs de configuration de tactiques non pris en charge sont également rejetés.
Utilisez des paramètres de théorème typés ordinaires pour les hypothèses nommées et énoncez explicitement
la conclusion d'un corollaire ; `verum_fast_parser` rejette les anciennes clauses `given`
et `from` (qui ne subsistent que dans d'anciennes productions de `grammar/verum.ebnf`)
et accepte `proof by cases on <expr> { case ... }`.

Les annotations de type sur les liaisons `let` d'une preuve structurée sont conservées dans l'arbre
syntaxique. Cette conservation est distincte de la vérification : le backend de tactiques hérité
refuse les définitions locales, l'extraction de témoins existentiels et les opérations de liaison par motifs
car il ne vérifie pas leur portée, leur typage ni leur définition. Il ne doit pas transformer une
valeur calculée en proposition supposée ni introduire une équation portant sur un nom libre existant.
Les [profils de preuve source](../tooling/proof-repl.md) précisent les formes qui
produisent des certificats vérifiés.

### `proof = term` {#proof-term}

Un terme de preuve — une expression explicite du type de la proposition. Utilisé
lorsque vous disposez déjà d'un témoin constructif.

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

Les termes de preuve interopèrent avec les types dépendants — le corps est une
expression ordinaire au niveau des types.

### Preuves structurées — `proof { ... }` {#structured-proofs-proof}

Des preuves lisibles par un humain, étape par étape, qui nomment des faits intermédiaires.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` vérifie une proposition intermédiaire avant de l'ajouter
  au contexte. Une justification omise n'accorde pas d'hypothèse d'induction.
- `show prop by ...` vérifie une proposition énoncée ; la preuve englobante doit aussi
  fermer sa propre conclusion.
- Une tactique nue est vérifiée par rapport au but actif réel. L'échec est une erreur,
  même lorsqu'une autre tactique pourrait prouver le théorème.
- `obtain` est analysé syntaxiquement, et le backend hérité le refuse car
  l'introduction de témoin à portée limitée n'est pas vérifiée.

### Couverture des cas et obligations d'induction {#case-coverage-and-induction-obligations}

Les cas gardés prouvent d'abord que leurs gardes couvrent le contexte d'origine, puis
vérifient la conclusion d'origine sous chaque garde. Les gardes de motif et `where`
sont combinés par conjonction. Les gardes qui se chevauchent sont autorisés ; une couverture
manquante ne l'est pas.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

Pour le backend de tactiques hérité, l'induction sur les entiers utilise trois obligations :
zéro, un pas successeur non négatif et un pas prédécesseur non positif.
Pour un théorème `H(n) → P(n)`, l'hypothèse d'étape est `H(n) → P(n)` ;
la précondition est vérifiée à la cible réelle de l'étape. Cela couvre l'ensemble
du domaine mathématique des entiers, y compris les valeurs négatives. Cela n'établit pas
de correspondance avec l'arithmétique machine de largeur fixe.

Les obligations d'induction générées acceptent les branches joker dans l'ordre. Les motifs
de constructeurs nommés exigent une preuve de correspondance typée et sont refusés
par ce backend. Voir [la référence des tactiques](/fr/docs/reference/tactics#induction-target)
pour un exemple complet. Le backend hérité signale une décharge par tactique/SMT,
et non un certificat rejoué par le noyau natif. Les profils de preuve source conservent
leurs fragments pris en charge distincts et leurs exigences de rejeu indépendantes.

## Preuves calculatoires — `calc` {#calculational-proofs-calc}

Chaîne de relations, chacune justifiée, utile pour les manipulations algébriques :

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

La relation peut être l'une quelconque parmi `==`, `!=`, `<`, `<=`, `>`, `>=`. La
justification de chaque étape alimente la tactique ou le lemme nommé.

## Combinateurs de tactiques {#tactic-combinators}

La grammaire des tactiques prend en charge cinq combinateurs permettant de bâtir des
stratégies plus vastes :

| Combinateur                          | Signification                                                    |
|--------------------------------------|------------------------------------------------------------------|
| `t1 ; t2`                            | Appliquer `t1`, puis `t2` sur le(s) but(s) restant(s).           |
| `try { t } else { t2 }`              | Exécuter `t` ; en cas d'échec, se rabattre sur `t2`.             |
| `try { t }`                          | Exécuter `t` ; en cas d'échec, ne rien faire.                    |
| `repeat { t }`                       | Appliquer `t` jusqu'à l'échec, ou `repeat(n) { t }` de façon bornée. |
| `first { t1 ; t2 ; t3 }`             | Appliquer le premier `t*` qui réussit.                           |
| `all_goals { t }`                    | Appliquer `t` à chaque but ouvert.                               |
| `focus(i) { t }`                     | Appliquer `t` uniquement au *i*-ième but ouvert.                 |

Exemple :

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## Catalogue des tactiques intégrées {#built-in-tactic-catalogue}

Un résumé concis — voir [reference/tactics](/fr/docs/reference/tactics)
pour les signatures et contre-exemples.

| Groupe          | Tactiques                                                               |
|-----------------|-------------------------------------------------------------------------|
| Trivial         | `trivial`, `assumption`, `contradiction`                                |
| Introduction    | `intro`, `intros`, `exact`, `apply`                                     |
| Simplification  | `simp`, `unfold`, `rewrite`                                             |
| Arithmétique    | `omega` (Presburger), `ring` (anneaux commutatifs), `field`             |
| Structurelle    | `induction`, `cases`, `blast`                                           |
| Automatisation  | `auto`, `smt`                                                           |
| Cubique         | `cubical`                                                               |
| Catégorie       | `category_simp`, `category_law`, `descent_check`                        |

`auto` est le moteur principal — il compose `simp`, `assumption` et une
recherche bornée sur les hypothèses et lemmes dans la portée.

`smt` distribue vers le moteur SMT avec le backend qui remporte le
**routeur de capacités** — voir
[verification/smt-routing](/fr/docs/verification/smt-routing).

## Interaction avec `@verify` {#interaction-with-verify}

Une fonction dotée de `@verify(formal)` et d'une clause `ensures` équivaut
à générer un théorème anonyme à la frontière de la fonction :

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

est, pour le vérificateur, identique à :

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

Lorsque `@verify(formal)` échoue, vous pouvez passer à la forme explicite `theorem`,
écrire une preuve structurée et diagnostiquer pourquoi `auto` n'a pas pu
fermer le but.

### Placement de `@verify` sur les théorèmes {#verify-placement-on-theorems}

En plus du placement en attribut de déclaration avant `theorem`, un
attribut peut également se placer **entre la liste des paramètres et les clauses
de contrat** — c'est l'écriture qu'utilise la bibliothèque standard HoTT / ∞-topos :

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

Cet exemple provient du module de convolution de Day. Son contrat vérifie
que l'échange des préfaisceaux préserve le descripteur de catégorie de base stocké.

L'analyseur syntaxique rattache les attributs `@attr(args)` placés en milieu de
déclaration à la liste d'attributs de la déclaration aux côtés des attributs de
tête, de sorte que l'admission de vérification honore le régime demandé de
manière identique dans les deux placements (`formal | certified | runtime`).

## Quantificateurs {#quantifiers}

Les expressions quantifiées peuvent apparaître partout où une expression est attendue —
dans les spécifications, les raffinements et les arguments de tactiques.

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

Ce sont des énoncés déchargés par solveur. Une prémisse existentielle ne fournit que
ses contraintes déclarées : l'existence d'un témoin non négatif n'implique pas
l'existence d'un témoin inférieur à une borne supérieure arbitraire. Les quantificateurs
typés ou gardés ne peuvent pas non plus être effacés lorsqu'un backend instancie un lemme.

Voir [Quantificateurs](/fr/docs/language/quantifiers) pour la grammaire complète.

## Frontières de confiance et certificats {#trust-boundaries-and-certificates}

Une annotation de vérification demande un mode ; elle ne constitue pas la preuve qu'une
preuve a été vérifiée. La décharge par solveur, la vérification native de preuve, la
traduction externe et la correspondance avec le code exécutable ont des frontières de confiance distinctes.

Les [profils source natifs](/fr/docs/tooling/native-proof-replay) vérifient les
jugements source pris en charge à l'aide des deux algorithmes natifs du vérificateur. Le profil logique
préserve les types dépendants et les preuves d'identité ; le profil de fonctions finies
relie les corps de fonctions pris en charge, les appels auxiliaires et les contrats. Chaque profil
a des limites d'admission explicites. La syntaxe non prise en charge et les ressources épuisées ne
comptent pas comme des énoncés prouvés. Le rejeu indépendant en Lean fournit une vérification
distincte des certificats pris en charge, et non une preuve de l'ensemble du compilateur Rust.

L'exportateur du projet refuse les cibles de preuve externes car il ne préserve
pas des énoncés source typés complets. Il n'existe pas de raccourci de
certificat `verum check --export-proofs` pris en charge. Les composants de rendu
conservés préservent les arguments explicites pris en charge et refusent les
corps de preuve dont ils ne peuvent pas traduire les propositions, les liaisons
ou les instanciations génériques. Une solution de repli ou un squelette inachevé
n'est pas un certificat. Voir
[Export de preuves](/fr/docs/verification/proof-export) pour la signification
des artefacts et les conditions requises pour les cibles de preuve externes.

## Voir aussi {#see-also}

- **[reference/tactics](/fr/docs/reference/tactics)** — catalogue des tactiques.
- **[verification/gradual-verification](/fr/docs/verification/gradual-verification)** — l'échelle complète.
- **[verification/smt-routing](/fr/docs/verification/smt-routing)** — comment les adaptateurs de solveur sont choisis.
- **[verification/proofs](/fr/docs/verification/proofs)** — un tutoriel guidé.
- **[verification/cubical-hott](/fr/docs/verification/cubical-hott)** — tactiques cubiques
  et types de chemins.
- **[language/quantifiers](/fr/docs/language/quantifiers)** — `forall`, `exists`.
