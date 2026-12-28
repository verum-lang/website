---
sidebar_position: 0
title: Vérification
slug: "/fr/docs/category/verification"
description: "Documentation Verum : Vérification."
locale: "fr"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# Vérification dans Verum {#verification-in-verum}

Verum relie les programmes exécutables, les contrats et les preuves explicites. L’interface de
vérification doit rendre chaque résultat inspectable : l’énoncé vérifié,
ses hypothèses, le mécanisme de décision et tout travail inachevé.
Différentes voies fournissent différents types de preuves justificatives. Commencez par
[les frontières du noyau](../architecture/trusted-kernel.md) lorsqu’un résultat
doit autoriser les décisions d’un autre système.

Cette page constitue le **point d’entrée architectural approfondi**. Elle explique *quel
problème la vérification résout dans Verum*, *comment le compilateur encode ce
problème*, et *où vit chaque fonctionnalité dans le pipeline*. Les
sous-sections qui suivent sont chacune un gros plan sur une couche ; lisez
d’abord cette page, puis naviguez vers la couche dont vous avez besoin.

:::note{title="À qui s’adresse cette page"}
Toute personne qui conçoit des preuves, étend le solveur, écrit un axiome de
cadre ou audite la base de confiance. Si vous souhaitez uniquement
ajouter une clause `requires`/`ensures` et poursuivre, commencez plutôt par
[Contrats](./contracts.md).
:::

---

## Démarrage rapide {#quick-start}

Exécutez un unique module Verum réunissant un type de raffinement, un contrat de fonction, un théorème déchargé par SMT et un point d’entrée exécutable `main` :

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. La thèse centrale {#1-the-core-thesis}

L’objectif de conception est un langage où les contrats d’un programme, son implémentation
et ses obligations de preuve restent liés tout au long de la compilation. Les raffinements
expriment les valeurs admissibles, les déclarations de théorèmes expriment des assertions formelles,
et les stratégies de vérification choisissent comment examiner ces assertions.

Ce lien comporte plusieurs obligations indépendantes : traduire fidèlement
l’énoncé source, obtenir une dérivation valide, vérifier ses
hypothèses et préserver le comportement à l’exécution pendant la compilation. Partager
un AST ou un condensat d’obligation aide à suivre ces obligations ; cela ne
les prouve pas toutes.

Verum expose des mécanismes concrets pour ce travail : un vérificateur minimal de
termes de preuve, une intégration de solveurs, des inventaires de citations de cadres, des
vérificateurs de comparaison et des enregistrements d’attestation du compilateur. Leurs éléments probants doivent se composer
sans être confondus. Le [profil des systèmes de connaissances](./knowledge-systems.md)
rend cette discipline explicite pour Noesis et d’autres systèmes de gestion de théories.

---

## 2. Le modèle de routage à deux couches {#2-the-two-layer-dispatch-model}

Chaque obligation de preuve traverse **deux couches indépendantes**. La
première choisit *quel type de garantie vous voulez* ; la seconde choisit
*quel moteur la fournit*. Confondre ces couches est la source la plus
fréquente de rapports de bogues mal orientés — la plupart des problèmes du type « ma preuve est lente »
ou « ma preuve ne s’exécute pas » résultent d’une inadéquation entre l’intention et
le moteur.

### Couche 1 — `VerificationLevel` {#layer-1-verificationlevel}

Énumération à trois valeurs définie dans `verum_verification::level` :

| Niveau     | Intention                                                  | Effet sur le pipeline                                                          |
|------------|------------------------------------------------------------|--------------------------------------------------------------------------------|
| `Runtime`  | Vérifier à l’exécution ; aucune preuve requise.            | Compile les contrôles de raffinement en gardes bytecode. Aucun appel SMT.      |
| `Static`   | Prouver à la compilation ; échec de compilation si la preuve échoue. | Invoque le SMT ; signale les échecs via le pipeline de diagnostics.  |
| `Proof`    | Prouver à la compilation ET émettre un certificat.         | Invoque le SMT ou des preuves par tactiques ; les termes de preuve natifs clos (`.vproof` / `verum-native/1`) sont vérifiés par le noyau, tandis que les traces opaques de solveur SMT sont refusées par `replay_smt_cert` avec `KernelError::UnsupportedSmtCertificate`. |

La sélection du niveau s’effectue par déclaration, par fichier ou par projet. Le
compilateur utilise par défaut `Static` pour le code comportant des raffinements et
`Runtime` sinon ; les surcharges se font dans `verum.toml` (projet),
`@verify(<strategy>)` (déclaration), ou `--mode` (CLI).

### Couche 2 — `VerifyStrategy` {#layer-2-verifystrategy}

Énumération à treize stratégies définie dans `verum_smt::verify_strategy`,
ordonnée le long d’une échelle monotone (`Synthesize` étant orthogonale) :

| Stratégie         | Signification opérationnelle                                                                                   |
|-------------------|----------------------------------------------------------------------------------------------------------------|
| `Runtime`         | Émet des assertions à l’exécution ; aucune décharge par solveur à la compilation.                              |
| `Static`          | Analyse statique conservatrice (CBGR, flot de données, repli de constantes, simplification de bornes) ; sans SMT. |
| `Fast`            | SMT mono-solveur avec un court délai borné (100 ms par défaut).                                                |
| `ComplexityTyped` | Vérification en arithmétique bornée sur des strates de temps polynomial.                                       |
| `Formal`          | SMT en portefeuille avec un délai par défaut équilibré (5 s par défaut).                                       |
| `Proof`           | Bloc de tactiques explicite `proof { … }` revérifié par le noyau (prend en charge l’induction).                |
| `Thorough`        | `Formal` plus clauses obligatoires `decreases`, `invariant` et `frame`.                                        |
| `Reliable`        | `Thorough` plus validation croisée à double solveur exigeant l’accord sur `unsat`.                             |
| `Certified`       | `Reliable` plus validation croisée et contrôles du noyau (les termes de preuve natifs utilisent `.vproof` / `verum-native/1` ; `verum export` prend en charge `typed-ir` et `owl2-fs` et refuse les formats d’assistants de preuve externes avec le code de sortie `106`). |
| `CoherentStatic`  | Vérification certifiée d’articulation associée à une assertion symbolique de cohérence d’action.               |
| `CoherentRuntime` | Vérification certifiée d’articulation associée à un moniteur de cohérence à l’exécution.                       |
| `Coherent`        | Vérification bidirectionnelle à la compilation de l’articulation et de la cohérence d’action.                  |
| `Synthesize`      | Recherche inverse / synthèse SyGuS à partir de la spécification `ensures` (orthogonale à l’échelle).           |

### Projection vers `VerificationLevel` {#projection-to-verificationlevel}

Au niveau grossier du pipeline (`VerificationLevel::from_annotation`),
`runtime` correspond à `Runtime`, `static` correspond à `Static`, et toutes
les stratégies de preuve et SMT (`fast`, `complexity_typed`, `formal`,
`proof`, `thorough`, `reliable`, `certified`, `coherent_static`,
`coherent_runtime`, `coherent`, `synthesize`) se projettent sur `Proof`,
tandis que le routage fin et les politiques de délai et de validation croisée
sont répartis par `VerifyStrategy`. Les convertisseurs typés en aval
(`VerifyStrategy::from_attribute_value`, `VerificationLevel::from_annotation`,
`VerifyAttr::from_attribute`) et les options CLI `--mode` / `--ladder` /
`--coord` rejettent les noms de stratégies inconnus au lieu de les
ignorer silencieusement (l’analyseur syntaxique de surface et
`Manifest::validate()` brut acceptent des formes d’attributs ou de chaînes arbitraires).

---

## 3. Le pipeline de vérification, de bout en bout {#3-the-verification-pipeline-end-to-end}

La voie SMT orientée compilateur organise les obligations IR selon les étapes ci-dessous.
Elle est distincte du pont source minimal `.vproof`. Un type de données de but
commun n’établit pas que toute forme source dispose d’une traduction fidèle ;
voir la [frontière source-vers-but](./knowledge-systems.md#source-to-goal-boundary).

```mermaid
flowchart LR
    A[AST typé] --> B[Génération d'obligations]
    B --> C[Traduction]
    C --> D[Routage par stratégie]
    D --> E[Résolution / preuve]
    E --> F[Contrôles de preuve<br/>voie sélectionnée]
    F --> G[Certificat]
    B -.-> H[Hypothèses<br/>axiomes<br/>lemmes]
    H -.-> C
    D -.-> I[Cache]
    I -.-> D
```

### 3.1 Génération d’obligations {#3-1-obligation-generation}

La passe d’AST typé dans `verum_types` émet des **obligations de preuve
au niveau IR** à mesure qu’elle vérifie chaque déclaration. Sources :

- **Types de raffinement.** Chaque `Int { p }`, `List<T> { p }`, ou alias de
  raffinement nommé s’abaisse en une obligation à chaque site de liaison :
  `p` doit être vérifié pour chaque entrée, chaque affectation et à chaque
  retour.
- **Contrats de fonctions.** `requires p` devient une hypothèse à
  l’entrée du corps ; `ensures q` devient le but à la sortie du corps. Les clauses
  quantifiées (`forall i in 0..len(xs)`) se développent en une formule
  universellement quantifiée.
- **Spécifications de boucles.** `invariant p` doit être vérifié à chaque entrée et
  sortie du corps de boucle ; `decreases m` doit décroître à chaque
  itération (une vérification de bonne fondation).
- **Déclarations de théorèmes.** La voie IR représente la proposition énoncée
  et ses prémisses sous forme d’obligations. Cela n’implique pas une prise en charge dans le
  pont source minimal : `from_theorem_decl` refuse les paramètres génériques ou de
  valeur ainsi que les clauses `requires` plutôt que de modifier le but formel.
- **Encodage des types de données algébriques.** Les types nullaires et à variantes émettent
  des axiomes structurels (disjonction, exhaustivité) — voir
  [Encodage des ADT](./adt-encoding.md).

Chaque obligation emporte son **intervalle source**, sa **provenance**
(`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`),
et son **contexte d’hypothèses** vers l’étape suivante. Aucune obligation n’est
jamais émise sans un intervalle réel — les diagnostics pointent toujours vers
quelque chose que l’utilisateur a écrit.

### 3.2 Traduction {#3-2-translation}

Le module `verum_smt::translate` transforme une obligation IR en une
formule SMT-LIB. Responsabilités principales :

- **Sélection des théories.** Int / Real / Bool / Bitvector / Array / String
  / Sequence — chaque terme choisit sa sorte SMT native.
- **Symboles non interprétés.** Une fonction définie par l’utilisateur qui ne se
  qualifie pas pour la réflexion devient un symbole de fonction non interprété ;
  les formes de ses arguments sont préservées mais son corps est masqué au
  solveur.
- **Réflexion de raffinement.** Une fonction pure, à expression unique et
  paramétrée dont le corps appartient au fragment traduit reçoit un
  axiome de définition qui contraint son symbole, afin que les solveurs puissent raisonner
  sur son comportement. Voir
  [Réflexion de raffinement](./refinement-reflection.md).
- **Encodage des variantes.** Les ADT utilisent le schéma de disjonction/exhaustivité
  décrit dans [Encodage des ADT](./adt-encoding.md). Le
  traducteur maintient un registre des étiquettes de variantes par type afin que
  les motifs tels que `x is Cons(_, _)` deviennent des axiomes sains.
- **Sélection des déclencheurs de quantificateurs.** Les clauses `forall` / `exists` reçoivent
  des déclencheurs extraits automatiquement à partir des formes de termes par
  `verum_smt::translate::PatternExtractor` et validés structurellement
  par rapport aux diagnostics `W502` / `W503` / `W504` (les déclencheurs sont
  inférés automatiquement ; il n’existe pas d’attribut de déclencheur manuel).
- **Canal d’axiomes en attente.** L’additivité des longueurs pour la concaténation, l’identité
  pour les collections vides, la lecture après écriture sur tableau (`arr.update(i, v).at(i)
  == v`) et autres lois algébriques génériques similaires ne sont émis paresseusement
  que lorsque l’obligation y fait référence.

### 3.3 Routage par stratégie {#3-3-strategy-dispatch}

Le routeur de capacités dans `verum_smt::capability_router` classe
la formule SMT selon **quelles théories et quels motifs de quantificateurs elle
touche**, puis consulte la `VerifyStrategy` pour choisir un moteur :

```text
Classification          → Moteur préféré             → Repli
--------------------      --------------------------   --------------
LIA-only                  adaptateur principal
Nonlinear arith           adaptateur principal (tactique NLA)   adaptateur de repli (farkas)
Strings                   adaptateur principal (théorie seq)
FMF/quantifiers           adaptateur principal (fmf_enum)       adaptateur de repli (mbqi)
Arrays only               adaptateur principal
Bitvector-heavy           adaptateur principal                  (pas de BV symétrique en repli)
Nonlinear + quantifier    adaptateur principal (portefeuille)   adaptateur de repli (passe rlimit)
```

Voir [Routage SMT](./smt-routing.md) pour le tableau complet. Le routeur
est **transparent pour l’utilisateur** — vous demandez une stratégie, pas un
solveur. Le remplacement ou l’extension des moteurs de solveurs ne nécessite
aucune modification du code utilisateur.

### 3.4 Résolution / preuve {#3-4-solve-prove}

Chaque stratégie se traduit en une invocation concrète de solveur :

- `Static` / `Formal` : un seul appel `(check-sat)` avec un délai d’expiration.
- `Thorough` : une **course de portefeuille** — plusieurs travailleurs de solveur lancés en
  parallèle, le premier à renvoyer `unsat` l’emporte ; en cas de désaccord, le résultat
  est journalisé comme `Split` et escaladé.
- `Certified` : vérification en portefeuille à validation croisée plus contrôles
  de formation du noyau sur les obligations de preuve prises en charge.
- `Synthesize` : synthèse de fonction de style SyGuS à partir de la clause
  `ensures` ; renvoie un corps candidat + un certificat de sa
  correction.

Chaque appel écrit de la télémétrie (taxonomie des théories, moteur, issue,
durée) dans le cache de statistiques de session ; voir `verum smt-stats`.

### 3.5 Vérification par le noyau et certificats SMT {#3-5-kernel-checking-and-smt-certificates}

Il existe deux voies distinctes d’artefacts de vérification :

- Un certificat clos `.vproof` (ou jugement portable `verum-native/1`)
  transporte un terme de preuve explicite et un type revendiqué pour le
  vérificateur minimal des types Π/Σ/identité. `verum check-proof` revérifie ce
  jugement directement dans `verum_kernel`.
- `SmtCertificate` transporte une trace de solveur opaque, un nom de moteur,
  une étiquette de règle et un condensat d’obligation. `replay_smt_cert` valide
  la version de schéma, un moteur connu, une trace non vide, l’étiquette de
  règle et le condensat d’obligation, puis renvoie
  `Err(KernelError.UnsupportedSmtCertificate)` — les certificats SMT ne sont
  **pas** considérés comme fiables ni rejoués comme dérivations du noyau. La
  fonction enveloppe `replay_smt_cert_with_obligation` vérifie en outre que le
  condensat d’obligation du certificat correspond au condensat attendu par
  l’appelant avant de déléguer à `replay_smt_cert`.

L’association par condensat empêche d’échanger des artefacts entre obligations nommées,
mais elle ne prouve pas la validité d’une trace de solveur. Les obligations
déchargées par SMT conservent une confiance dans le solveur et la couche de traduction
parce que les étapes d’inférence du solveur ne sont pas reconstruites et vérifiées
indépendamment dans `verum_kernel`. Ni le fait qu’une stratégie s’appelle
`Certified` ni un audit réussi ne transforment un résultat SMT opaque en une
dérivation minimale de terme de preuve.

Voir [frontières de confiance du noyau](../architecture/trusted-kernel.md) pour les
vérifications implémentées et [règles des termes de preuve](./trusted-kernel.md) pour le
calcul minimal distinct.


---

## 4. Où vit chaque fonctionnalité dans la pile {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User[Code utilisateur<br/>contrats + preuves] --> Types[verum_types<br/>émission d'obligations]
    Types --> Translate[verum_smt::translate<br/>IR → SMT-LIB]
    Translate --> Router[capability_router<br/>taxonomie des théories]
    Router --> Adapter1[adaptateur principal]
    Router --> Adapter2[adaptateur de repli]
    Router --> Portfolio[course de portefeuille]
    Adapter1 --> Certificate[SmtCertificate]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>valide l'enveloppe, renvoie Err(UnsupportedSmtCertificate)"]

    TacticDSL[DSL de tactiques<br/>verum_smt::proof_search] --> NativeProof[Terme de preuve natif<br/>verum_kernel::verify_full]
    NativeProof --> Module[jugement vérifié]
    Logic[prédicats purs<br/>réflexion de raffinement] --> Translate
    Framework[axiomes de cadre] --> Registry[Registre CoreTerm étendu]
    Cubical[termes cubiques/HoTT] --> Registry
```

- **Types de raffinement et prédicats réfléchis** → encodés comme axiomes dans
  le traducteur ; invisibles pour le noyau (ils contraignent des
  symboles non interprétés, et non des termes du noyau).
- **Déclarations `theorem`/`lemma`** → élaboration et génération d’obligations.
  Les termes de preuve natifs pris en charge sont vérifiés par rapport à leur type formel revendiqué ;
  les exports non pris en charge et la correspondance source-vers-but restent explicites.
  Les convertisseurs d’AST minimaux refusent les théorèmes paramétrés ou porteurs de prémisses,
  les contrats de fonctions et les types de raffinement ; les buts formels explicites
  et les obligations SMT du compilateur demeurent des interfaces distinctes.
- **`@framework(id, "citation")`** → attribution de cadre dans le registre
  étendu. L’audit des cadres inventorie ces déclarations, et non chaque
  composant de la frontière de confiance d’exécution ou de traduction.
- **Cubique / HoTT** → constructeurs et règles de vérification dans l’infrastructure
  `CoreTerm` étendue. Ils se situent hors du calcul `.vproof` minimal ;
  la préservation lors de la génération de code est une obligation distincte.
- **Certificats SMT** → les enveloppes `SmtCertificate` voient leur schéma,
  moteur, étiquette de règle et intégrité du condensat d’obligation validés par
  `replay_smt_cert`, qui renvoie ensuite `Err(KernelError.UnsupportedSmtCertificate)`
  plutôt que d’admettre une trace de solveur non vérifiée dans le noyau.

---

## 5. Types d’obligations, types de preuves {#5-kinds-of-obligation-kinds-of-proof}

Toutes les garanties ne se ressemblent pas. Verum prend en charge **quatre familles
d’obligations distinctes**, chacune dotée de sa technique de preuve naturelle :

### 5.1 Propositionnel du premier ordre {#5-1-first-order-propositional}

`n > 0 && n < 100`, `xs.len() > 0`, `!(a && !a)`. Booléen pur /
LIA / arithmétique. Chaque solveur le traite ; généralement en moins d’une milliseconde.

### 5.2 Raffinement + réflexion {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`. Le prédicat référence des
fonctions utilisateur (par ex., `len`). Si la fonction est réfléchie, le solveur
raisonne symboliquement ; sinon elle devient une UF opaque.

### 5.3 Inductif / structurel {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`. Nécessite une
induction sur `xs`. Verum propose trois mécanismes :
- `proof by induction(xs)` — la tactique génère les cas et la base.
- Axiomes à quantificateurs issus de prédicats réfléchis — fonctionne pour des lois
  simples lorsque la gestion des quantificateurs du solveur coopère. La
  réflexion de raffinement est non récursive, si bien qu’un prédicat
  auto-appelant ne devient pas un axiome.
- Preuve structurée manuelle (chaîne `have` + tactique `ind`) pour les cas
  que le solveur ne parvient pas à clore directement.

### 5.4 Équationnel / cubique {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`, `Path<A>(a, a) = a = a`. Chemins
HoTT, univalence, types Glue. Non déchargés par SMT ; le noyau
dispose de règles natives (`Refl`, `HComp`, `Transp`, `Glue`). Voir
[Cubical & HoTT](./cubical-hott.md).

### 5.5 Conditionnel à un axiome de cadre {#5-5-framework-axiom-conditional}

`Arnold stability proof depends on Lurie higher-topos foundations`.
L’axiome n’est pas vérifié — il est **explicitement tenu pour fiable** avec une
citation. `verum audit` liste chaque axiome de cadre dans le
cône de dépendances, de sorte que la frontière de confiance est énumérable et
auditable.

---

## 6. Le DSL de tactiques {#6-the-tactic-dsl}

Un bloc `proof { … }` est un petit programme qui produit un terme du noyau
incrémentalement. Formes de tactiques intégrées reconnues par
`grammar/verum.ebnf` et `verum_fast_parser` (référence complète dans
[Preuves](./proofs.md)) :

**Procédures de décision** : `auto`, `smt`, `omega`, `ring`, `field`,
`simp`, `blast`, `trivial`, `contradiction`, `unfold`, `exact`.

**Structurelles** : `assumption`, `intro` / `intros`, `split`, `left`,
`right`, `exists`, `witness`, `cases`, `induction`.

**Cubiques / HoTT** : `cubical`, `category_simp`, `category_law`,
`descent_check` (plus `refl` pour la réflexivité).

**Combinateurs** : `try` / `try ... else`, `first`, `repeat`, `all_goals`,
`focus`, `fail`, `;`, `|`.

**Échafaudage** : `have`, `show`, `suffices`, `let`, `obtain`,
`calc`, `apply`, `rewrite` (les modificateurs `using` sont rejetés sur les tactiques de preuve).

**Échappatoires** : `admit` (supposer le but, marqué dans le certificat),
`sorry` (supposer le but). Utilisez `verum audit --proof-honesty` et
`verum audit --framework-axioms` pour énumérer les obligations admises et les
dépendances envers des cadres de confiance.

Le DSL de tactiques est extensible — les tactiques personnalisées sont déclarées
avec le mot-clé `tactic` (`tactic name(...) { ... }`), composent les tactiques
intégrées et de la bibliothèque via des combinateurs algébriques et demeurent hors
du noyau de confiance car les termes de preuve produits sont revérifiés. Voir
[DSL de tactiques](./tactic-dsl.md) pour écrire des tactiques personnalisées.

---

## 7. Stratification des axiomes de cadre {#7-framework-axiom-stratification}

Les théorèmes du monde réel dépendent de cadres mathématiques externes : une
preuve de théorie quantique des champs repose sur la théorie de la mesure ; une preuve
statistique repose sur les axiomes de Kolmogorov ; un résultat de théorie des catégories peut
citer le HTT de Lurie. Verum rend cette dépendance **explicite et
énumérable** :

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

Exécuter `verum audit --framework-axioms` liste chaque axiome de
cadre accessible depuis l’API publique d’un module, avec ses citations. La
sortie `--format json` est exploitable par machine pour un contrôle en CI
(par ex., « une PR est interdite si elle ajoute une nouvelle dépendance à un cadre »).

La bibliothèque standard fournit des modules d’axiomes de cadre sous
`core/math/frameworks/`, notamment `lurie_htt`, `schreiber_dcct`,
`connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
`baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_acts`,
`diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`, `bounded_arithmetic` et `msfs`. Voir
[Axiomes de cadre](./framework-axioms.md) pour l’inventaire complet
et pour la création de nouveaux cadres.

---

## 8. Stratégie de migration graduelle {#8-gradual-migration-strategy}

Un projet réaliste ne commence pas entièrement vérifié. Le gradient de Verum
vous permet de progresser par paliers :

1. **Prototyper** — aucune annotation. Tout est au niveau `Runtime` ;
   `check` et `run` fonctionnent avec zéro appel SMT.
2. **Ajouter des raffinements** — `Int { > 0 }` sur un paramètre clé.
   La valeur par défaut passe au niveau `Static` avec la stratégie `Formal` ;
   les preuves en échec remontent comme des erreurs de compilation. Marquer des
   déclarations individuelles avec `@verify(runtime)` permet de différer des
   échecs pendant l’itération.
3. **Ajouter des contrats** — `requires` / `ensures` sur les signatures de
   fonctions. Les obligations de preuve s’étendent ; un prédicat auxiliaire se réfléchit
   automatiquement s’il est pur et à expression unique. La réflexion est peu
   coûteuse.
4. **Écrire des théorèmes** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`.
   Vous écrivez désormais des preuves, et plus seulement des annotations.
5. **Certifier** — `@verify(certified)` sur les
   théorèmes et fonctions qui exigent une vérification à validation croisée et
   un contrôle de formation par le noyau.
6. **Rejouer et auditer** — `verum check-proof <file.vproof>` pour revérifier
   les certificats natifs à travers le noyau de confiance, et
   `verum audit --external-prover-replay` pour les contrôles de schémas pris
   en charge dans des prouveurs externes. Notez que `verum export` prend en
   charge `typed-ir` et `owl2-fs`, et refuse les formats d’assistants de
   preuve externes (`lean`, `coq`, `agda`, `dedukti`, `metamath`) avec le code
   de sortie `106` avant d’écrire tout fichier.

Voir [Flux de travail CLI](./cli-workflow.md) pour l’ensemble complet des
commandes ; voir [Corpus de preuves](./proof-corpora.md) pour la façon dont
les corpus à grande échelle sont structurés dans Verum.

---

## 9. Ce que la vérification NE fait PAS {#9-what-verification-does-not-do}

L’honnêteté fait partie de la conception. Le compilateur **ne fait pas** ce qui suit :

- **Éliminer tous les bogues.** La vérification prouve les *propriétés que vous
  écrivez*. La correction de la spécification elle-même est hors
  du système.
- **Éliminer le solveur de la TCB pour les obligations SMT.**
  `Fast`, `Formal`, `Thorough`, `Reliable` et `Certified` s’appuient sur le
  solveur SMT et la couche de traduction pour les obligations déchargées par SMT,
  car `replay_smt_cert` renvoie `Err(KernelError.UnsupportedSmtCertificate)`
  plutôt que d’accepter des traces opaques de solveur comme dérivations du noyau.
  La vérification indépendante par le noyau s’applique aux termes de preuve natifs
  clos (`.vproof` / `verum-native/1`).
- **Gérer le non-déterminisme concurrent non borné.** Le raisonnement asynchrone
  est séquentiel (relation happens-before + ordonnancement bien
  fondé) ; la préemption arbitraire n’est pas une cible de vérification de premier
  ordre. Utilisez `@lock_level(level: N)` et `@lock_order` pour vérifier
  l’ordre d’acquisition des verrous afin d’assurer l’absence d’interblocage.
- **Remplacer les tests.** Les preuves couvrent la machine abstraite ; les tests
  couvrent la machine concrète (précision flottante, particularités OS, cas limites
  ABI). Exécutez les deux.
- **Remplacer la relecture.** Un axiome `@framework` est aussi fiable que
  sa citation. Si la citation est erronée, la preuve est vide de sens.
  Les axiomes de cadre doivent être relus par le mainteneur.

---

## 10. Ordre de lecture {#10-reading-sequence}

Si vous découvrez la vérification Verum et souhaitez une vue d’ensemble,
lisez les sous-sections dans cet ordre :

1. [Contrats](./contracts.md) — le langage d’annotations.
2. [Réflexion de raffinement](./refinement-reflection.md) — comment les
   types de raffinement s’étendent avec une logique définie par l’utilisateur.
3. [Encodage des ADT](./adt-encoding.md) — comment les types somme sont axiomatisés.
4. [Routage SMT](./smt-routing.md) — comment les obligations atteignent un
   solveur.
5. [Réglage du solveur](./solver-tuning.md) — chaque paramètre de configuration
   exposé par le sous-système de solveur, avec des recettes prêtes à copier pour les
   flux courants (sensible à la latence, CI, débogage,
   recherche).
6. [Preuves](./proofs.md) — le DSL de tactiques.
7. [DSL de tactiques](./tactic-dsl.md) — écrire des tactiques personnalisées.
8. [Noyau de confiance](./trusted-kernel.md) — le cœur LCF.
9. [Contre-exemples](./counterexamples.md) — ce que le solveur
   renvoie lorsque la preuve échoue.
10. [Export de preuves](./proof-export.md) — format d’enveloppe,
    import inter-outils.
11. [Cubical & HoTT](./cubical-hott.md) — raisonnement équationnel
    au-delà du SMT.
12. [Axiomes de cadre](./framework-axioms.md) — confiance stratifiée.
13. [Vérification graduelle](./gradual-verification.md) — le
    spectre des stratégies (référence complète).
14. [Flux de travail CLI](./cli-workflow.md) — utilisation des commandes de bout en bout.
15. [Corpus de preuves](./proof-corpora.md) — comment les corpus de
    preuves à grande échelle sont structurés dans Verum.
16. [Audit d’honnêteté des preuves](./proof-honesty.md) — classification des corps de preuve,
    diagnostics source et sortie JSON de `verum audit --proof-honesty`.
17. [Audits de cohérence des coordonnées + solidité des cadres](./coord-consistency-audit.md)
    — `verum audit --coord-consistency` (porte de supremum des coordonnées
    citées) et `verum audit --framework-soundness` (classificateur K-FwAx
    côté corpus), reliant les vérifications de solidité en temps de noyau et en
    temps d’audit.
18. [Cohérence opérationnelle](./coherence.md) —
    `core/verify/coherence.vr` : protocole porteur `CoherenceCert`, somme à
    3 branches `CoherenceVerdict`, instance concrète `IdentityCoherenceCert` et
    échelons `VerifyStrategy` `coherent_static` / `coherent_runtime` /
    `coherent` (ν = ω·2+3 / ω·2+4 / ω·2+5).

Si vous n’avez que dix minutes, lisez
[Vérification graduelle](./gradual-verification.md) et
[Noyau de confiance](./trusted-kernel.md). À eux deux, ils couvrent 80 % de
la conception.

---

## 11. La discipline multi-noyaux {#11-the-multi-kernel-discipline}

Verum compare la vérification directe de termes de preuve avec une implémentation par
Normalisation par Évaluation (NbE). Les deux consomment le même langage de certificats et partagent
les représentations de syntaxe et de niveaux d’univers. Un troisième emplacement de registre,
`KernelV0Kernel`, invoque le vérificateur direct avant de contrôler la politique de
manifeste d’amorçage ; il ne s’agit pas d’un troisième algorithme indépendant de vérification de termes.

L’audit différentiel en processus, l’audit par mutation et l’audit par vérificateur de référence Lean
mettent à l’épreuve des modes de défaillance complémentaires. Les contrôles positifs établissent les
cas pris en charge ; les contrôles de rejet et un test toujours-acceptant vérifient doublement
que les échecs sont observables. La concordance sur ces entrées constitue une preuve de
régression, et non une preuve générale de solidité ni la revendication d’une technologie unique.

Voir [vérification différentielle](./two-kernel-architecture.md) pour les
mécanismes et [le profil Noesis](./knowledge-systems.md) pour la manière de
consigner leurs résultats séparés.

---

## 12. Au-delà du noyau — couches de méta-solidité {#12-beyond-the-kernel-meta-soundness-layers}

Des modules complémentaires décrivent la réflexion, les dépendances théoriques, la logique de
séparation et les obligations de préservation du compilateur. Leur contribution doit être
lue au niveau qu’ils implémentent :

- **Les inventaires de réflexion et de fondations** consignent les exigences
  métathéoriques déclarées. Une élévation d’univers ou une vérification d’inclusion ensembliste sur des étiquettes
  d’exigence n’est pas une preuve de la cohérence propre d’une théorie.
- **Le raisonnement par séparation** comporte des assertions explicites sur le tas et des classifications de
  fidélité de pont. La préservation à travers le pont sélectionné fait partie de
  l’affirmation, et non une conséquence implicite de son nom.
- **L’attestation de génération de code** consigne les invariants de simulation proposés et leur
  statut probant. Un théorème de compilateur cité ne vérifie pas automatiquement les
  passes d’abaissement de Verum.
- **Le corpus `kernel_v0`** décrit des jugements et des manifestes d’amorçage.
  L’enveloppe Rust du registre vérifie ces déclarations ; elle n’exécute pas
  un vérificateur Verum auto-hébergé.

Ces surfaces soutiennent un objectif ambitieux : des dépendances inspectables depuis les
fondations jusqu’aux programmes et au comportement opérationnel. Chaque mécanisme ajouté
nécessite son propre contrat exécutable et ses propres preuves avant que des résultats en aval
puissent s’y fier.

---

## 13. Le catalogue complet des portes d’audit {#13-the-full-audit-gate-catalog}

Chaque affirmation de vérification est mécaniquement inspectable.
`verum audit` expose **51 portes d’audit individuelles** réparties en huit
bandes d’inspection plus l’agrégateur `--bundle` (52 options de porte au total),
ainsi que sept modificateurs de sortie et de sélection spécifiques à la
commande : `--backend`, `--details`, `--direct-only`, `--docker` (modificateur
de moteur de conteneur pour `--cross-format-roundtrip`), `--format`,
`--no-coord` (ignore l’audit par défaut des coordonnées par théorème lors d’un
simple `verum audit`) et `--strict`.

**Bande de solidité du noyau** (12 portes) : `--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`.

**Bande ATS-V** (6 portes) : `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` ·
`--yoneda`.

**Bande cadre + citations** (10 portes) : `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**Bande hygiène + cohérence** (7 portes) : `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`.

**Bande multi-formats + export** (3 portes) : `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**Bande mécanisation + couverture** (6 portes) : `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`.

**Bande outillage** (2 portes) : `--proof-term-library` ·
`--signatures`.

**Bande stdlib précompilée + registre** (5 portes) :
`--stdlib-layers` (classification en couches sur l’archive intégrée) ·
`--proof-archive` (décode la table `theorems` de l’archive et
re-résout chacun) · `--cross-format-roundtrip` (aller-retour par théorème
sur chaque `theorem` / `lemma` / `corollary`) ·
`--trust-extension-report` (instantané prouvé/admis par règle) ·
`--attribute-registry` (exporte chaque attribut connu du compilateur,
avec ses cibles et son arité).

**Agrégateur** : `--bundle` exécute les portes d’audit configurées et publie les reçus
d’exécution courants dans `target/audit-reports/bundle.json`, avec un identifiant d’exécution frais et un
condensat d’exécutable. `checks_passed` consigne le statut d’exécution ; `l4_load_bearing` vaut
false. L’agrégat ne charge pas d’anciens rapports par porte comme preuve et ne
certifie pas chaque théorème ni chaque couche de vérification. Utilisez [rejeu natif de preuves](../tooling/native-proof-replay.md)
pour l’admission exacte de certificats par exécution.

Voir [Portes de solidité](./soundness-gates.md) pour la
formalisation au niveau des prédicats et
[ATS-V → protocole d’audit](../architecture-types/audit-protocol.md)
pour le détail bande par bande et les schémas JSON.

---

## Inventaire des fonctionnalités {#feature-inventory}

Résumé des composants de vérification présentés dans cette section :

**Noyau de vérification**

- **Routage à deux couches** — `VerificationLevel` × `VerifyStrategy`
  avec table de politique vérifiée mécaniquement (`evaluate_attempt`). Treize
  stratégies dans l’échelle graduelle.
- **Types de raffinement + réflexion** — prédicats utilisateur purs hissés
  en axiomes de solveur, y compris les projections sur les champs d’enregistrement et les
  méthodes de protocole.
- **Encodage des ADT** — types de données SMT natifs par variante avec réutilisation
  de sortes en cache.
- **Primitives cubiques / HoTT** — `PathTy`, `HComp`, `Transp`,
  `Glue` comme règles du noyau de premier ordre avec validation des sous-termes.
- **DSL de tactiques** — combinateurs en forme de blocs, méta-programmation Quote/Unquote/GoalIntro,
  registre de paquets de tactiques au niveau cog (masquage Project
  &gt; ImportedCog &gt; Stdlib) et modules de tactiques de la bibliothèque
  standard.
- **Cycle de vie des contre-exemples** — extraction → minimisation
  syntaxique (pure, toujours active) → minimisation sémantique
  (delta-debugging, Thorough/Certified) → suggestions de correctifs.
- **Diagnostics de déclencheurs** — validation structurelle W502 / W503 / W504
  de chaque déclencheur de quantificateur.

**Frontière de confiance**

- **Vérificateur minimal de certificats** — termes clos des types Π/Σ/identité ;
  son autorité est distincte des mécanismes `CoreTerm` étendus.
- **Comparaison NbE** — un algorithme alternatif partageant la syntaxe et les
  utilitaires de niveaux d’univers.
- **Enveloppes de certificats SMT** — `replay_smt_cert` valide le schéma de
  l’enveloppe, le moteur, l’étiquette de règle et le condensat d’obligation avant
  de renvoyer `Err(KernelError.UnsupportedSmtCertificate)` ; les traces du
  solveur ne sont ni rejouées ni tenues pour fiables comme dérivations de preuve
  du noyau.
- **Inventaires de fondations et de réflexion** — exigences déclarées et
  contrôles de politique, distincts des preuves de cohérence.
- **Logique de séparation et attestation du compilateur** — obligations explicites de pont et
  de préservation avec leur statut probant individuel.
- **Corpus d’amorçage `kernel_v0`** — descriptions de règles côté Verum et
  une enveloppe adossée à un manifeste autour du vérificateur direct.

**Sorties**

- **Export (`verum export`)** — prend en charge `typed-ir` (AST typé versionné
  sur un seul fichier) et `owl2-fs` (ontologie OWL 2) ; refuse les formats
  d’assistants de preuve externes (`lean`, `coq`, `agda`, `dedukti`, `metamath`)
  avec le code de sortie `106` avant d’écrire toute sortie ; voir
  [Export de preuves](./proof-export.md).
- **Extraction de programmes** — relèvement Curry-Howard de preuves
  constructives en code exécutable (Verum / OCaml / Lean / Coq) via
  `@extract` / `@extract_witness` / `@extract_contract` ainsi que la
  directive `realize="<fn>"` pour les enveloppes de liaisons natives.

**Observabilité**

- **Profilage au niveau de l’obligation** — répartition `--profile-obligation`
  avec temps par obligation.
- **Canaux auxiliaires de diagnostic solveur** — `--dump-smt` /
  `--solver-protocol` / `--lsp-mode` propagés à travers chaque adaptateur de solveur.
- **Stdlib `core.verify`** — surface orientée utilisateur reflétant les
  types `VerificationLevel` / `ProofAttempt` /
  `VerificationOutcome` / `CoherenceCert` / enveloppe de certificat.
- **Enveloppe SmtCertificate (schéma v1)** — contrôle `schema_version`,
  `verum_version` + `created_at` + `metadata` libres, validation de schéma
  vérifiée mécaniquement avant le refus `UnsupportedSmtCertificate` lors du rejeu.
- **Catalogue de portes d’audit** — 51 portes d’inspection individuelles réparties
  en huit bandes plus l’agrégateur `--bundle` consignant les reçus d’exécution
  par lancement (`l4_load_bearing: false`) et sept modificateurs spécifiques à
  la commande.

## Voir aussi {#see-also}

- [Architecture → noyau de confiance](../architecture/trusted-kernel.md)
  (perspective matériel/ABI sur ce même noyau)
- [Architecture → intégration SMT](../architecture/smt-integration.md)
  (points d’intégration pour le remplacement des moteurs)
- [Langage → types de raffinement](../language/refinement-types.md)
  (syntaxe de surface)
- [Outillage → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)
