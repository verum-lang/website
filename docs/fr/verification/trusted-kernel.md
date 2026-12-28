---
sidebar_position: 4
title: "Noyau de confiance"
description: "Documentation Verum : Noyau de confiance."
locale: "fr"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/fr/docs/verification/trusted-kernel"
---

# Le noyau de confiance {#the-trusted-kernel}

Verum dispose d’un petit vérificateur de termes de preuve et d’une
infrastructure de vérification plus large au sein de la même crate. Cette page
décrit le calcul minimal de certificats ainsi que les mécanismes d’audit qui
l’entourent. Un certificat accepté établit le jugement formel vérifié par ce
point d’entrée, sous réserve de son implémentation et de son environnement
d’exécution.

| Surface | Rôle |
|---|---|
| `proof_checker` | Vérification directe de certificats clos à types dépendants et à induction ordinaire |
| `proof_checker_nbe` | Algorithme alternatif de conversion et de vérification pour le même fragment |
| `kernel_v0` et `KernelRuleId` | Descriptions d’amorçage, manifestes de règles et exigences métathéoriques déclarées |

La [frontière architecturale](../architecture/trusted-kernel.md) distingue ces
éléments du calcul `CoreTerm` plus large et des attestations SMT. Le
[profil de système de connaissances](./knowledge-systems.md) décrit l’admission
et l’utilisation reproductibles dans Noesis.

---

## Démarrage rapide {#quick-start}

Exécutez un lemme de point milieu borné et la fonction exécutable correspondante à travers le pipeline d’obligations de preuve :

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. Pourquoi LCF, et pourquoi si petit {#1-why-lcf-and-why-so-small}

La voie des termes de preuve suit le principe du petit vérificateur de confiance,
également central dans les systèmes de style LCF et les assistants à la preuve
modernes. La construction de preuve peut être complexe ; l’acceptation est
déterminée par des règles de vérification explicites.

1. Un calcul fixe spécifie les termes, les jugements et les règles de conversion.
2. Des tactiques ou d’autres producteurs proposent des termes dans ce calcul.
3. Le vérificateur valide chaque terme par rapport à l’intégralité de son type revendiqué.

L’argument conditionnel est précis : si ces règles de vérification sont saines
et que leur implémentation et leur exécution les préservent, un terme accepté
établit son jugement formel sous les hypothèses énoncées. Cet argument ne
certifie pas une traduction depuis la source et ne remplace pas un témoin de
solveur par une dérivation native. Les voies SMT et de registre plus larges
comportent des dépendances de confiance supplémentaires, décrites dans la
[référence des frontières du noyau](../architecture/trusted-kernel.md).

Le vérificateur minimal prend délibérément en charge un langage plus restreint
que le compilateur dans son ensemble. Cela rend son contrat plus facile à
inspecter, mais n’établit pas d’avantage de taille ni de sûreté par rapport à
d’autres assistants à la preuve. Les termes de raffinement, cubiques, modaux et
d’axiomes SMT ne deviennent pas admissibles du simple fait que leurs
implémentations partagent la crate `verum_kernel`.

---

## 2. Couche A — `kernel_v0` (amorçage côté Verum, 10 règles) {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0` est le miroir **en langage Verum** du vérificateur de la base de
confiance. Il réside dans `core/verify/kernel_v0/` et fournit :

- Un manifeste canonique de 10 règles (un fichier `.vr` par règle sous
  `rules/`).
- Des lemmes de sûreté sous `lemmas/` (un fichier par lemme structurel dérivé :
  `beta.vr`, `eta.vr`, `sub.vr`, `subst.vr`, `cartesian.vr`).
- Des formes de jugement par règle dans `judgment.vr` (au premier niveau aux
  côtés de `context.vr` et `core_term.vr`).

Les dix règles :

| Fichier | Règle | Ce qu’elle fait |
|---|---|---|
| `rules/k_var.vr` | `K-Var` | Recherche de variable `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | Formation d’univers `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Formation de Π-type `Γ ⊢ A : U`, `Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | Introduction de λ-abstraction |
| `rules/k_app_elim.vr` | `K-App-Elim` | Élimination par application |
| `rules/k_sub.vr` | `K-Sub` | Cumulativité des univers |
| `rules/k_beta.vr` | `K-Beta` | β-conversion `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | η-équivalence `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | Positivité stricte (Berardi 1998) |
| `rules/k_fwax.vr` | `K-FwAx` | Admission d’axiome de framework |

Le modèle source expose les termes bruts du langage objet via `core_term`. Le
module `judgment` détient les charges utiles privées de `Derivation`. Les
fonctions de règles vérifient les contextes et les types de leurs prémisses
avant de construire un résultat. Utilisez `extend_context` avec une dérivation
dont le terme est un type. La recherche de variable élève le type du lieur
stocké dans le contexte courant. L’introduction d’univers renvoie `None` lorsque
le niveau d’univers suivant dépasse `Int.MAX`. L’application substitue
l’argument au lieur dans le codomaine et rejette un indice non représentable.
La conversion rejoue des étapes témoins dirigées par rapport au type porté par
la dérivation d’origine.

`term_of` et `type_of` renvoient des valeurs optionnelles. Un témoin de
positivité décrit une déclaration de constructeur et ne possède ni terme ni
type. Un axiome avancé (*forward axiom*) possède un type déclaré et requiert une
autorisation scellée, liée au contexte. La bibliothèque source n’expose aucun
émetteur public pour de telles autorisations. Le vérificateur de preuves natif
et l’audit du manifeste fournissent des preuves distinctes du typage de ces
modules source.

Le contrôle d’audit `verum audit --kernel-v0-roster` parcourt le manifeste et
confirme que chaque règle dispose de son fichier `.vr` correspondant. Toute
dérive entre le manifeste et le système de fichiers provoque un échec de
compilation.

`kernel_v0` est intentionnellement écrit en source Verum, et non dans le langage
d’implémentation hôte. Le manifeste rédigé sous `core/verify/kernel_v0/` est
consommé par `KernelV0Kernel` — l’emplacement enveloppe adossé au manifeste dans
le [contrôle différentiel de noyaux](./two-kernel-architecture.md). Cet
emplacement ancre la vérification structurelle des types, la conformité d’audit
du manifeste, l’empreinte de méta-sûreté et la répartition stricte
d’intrinsèques par règle ; des révisions futures pourront en outre compiler le
manifeste Verum lui-même en un vérificateur auto-hébergé.

---

## 3. Couche B — `proof_checker` (la base de confiance) {#3-layer-b-proofchecker-the-trusted-base}

La base de confiance réside dans le module `proof_checker` et implémente un
Calcul des Constructions étendu : fonctions dépendantes (Π), paires dépendantes
(Σ) et types d’identité intensionnels (Id), types inductifs du premier ordre et
définitions locales transparentes, avec des expressions de niveaux polymorphes en
univers.

Les règles de vérification sont :

| # | Règle | Signature (informelle) |
|---|---|---|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | Les domaines d’indices et les champs des constructeurs sont bien formés ; les champs résident dans l’univers déclaré ; les indices récursifs et de résultat sont vérifiés par rapport au télescope d’indices |
| 15 | T-Construct | Le constructeur appartient à la déclaration complète ; ses arguments sont vérifiés par rapport aux champs dépendants et déterminent les indices de résultat |
| 16 | T-Induct | Le motif couvre tous les indices et la valeur indexée ; chaque branche est vérifiée par rapport au télescope qu’elle génère, y compris les hypothèses indexées récursivement |
| 17 | T-Let | Vérifier la valeur, puis vérifier le corps avec cette définition transparente dans la portée |

L’égalité définitionnelle (T-Conv) vérifie `α + β + η + level-eq + ι`, où `ι`
est la β-règle d’induction sur les chemins `J(_, h, refl) → h` et la
β-projection `fst(a, _) → a` / `snd(_, b) → b`. L’induction ordinaire se réduit
sur un constructeur en n’insérant des appels récursifs qu’aux champs déclarés
récursifs. Une définition locale se déplie par substitution évitant la capture.
La règle η pour les paires dépendantes identifie `(fst(p), snd(p))` avec `p` à
leur type commun vérifié ; elle n’identifie pas des composantes permutées ou
dupliquées.

Le langage `Term` comporte ces variantes :

| Variante | Contenu | Rôle |
|---|---|---|
| `Var(i)` | indice de de Bruijn `i` | recherche de variable liée |
| `Universe(l)` | expression de niveau `l` | un univers ; réside dans `Universe(succ l)` |
| `Pi(A, B)` | domaine + codomaine | type de fonction dépendante `Π x:A. B` |
| `Lam(A, b)` | corps annoté par un type | λ-abstraction typée |
| `App(f, x)` | fonction + argument | application |
| `Sigma(A, B)` | domaine + codomaine | type de paire dépendante `Σ x:A. B` |
| `Pair(a, b)` | les deux composantes | constructeur de paire `(a, b)` |
| `Fst(p)` | la paire | première projection |
| `Snd(p)` | la paire | seconde projection |
| `Id { ty, lhs, rhs }` | porteur + extrémités | type d’identité `Id(A, a, b)` |
| `Refl(value)` | la valeur | preuve de réflexivité `refl a` |
| `J { motive, base, scrutinee }` | prédicat + cas de base + chemin | transport d’égalité dépendant des extrémités |
| `IdElim { motive, base, scrutinee }` | motif dépendant du chemin + cas de base + chemin | induction d’identité basée (`motive(b, scrutinee)`) |
| `Data { name, level, indices, constructors }` | déclaration complète et télescope d’indices | identité de type de données indexé |
| `Construct { data, constructor, args }` | déclaration + indice de constructeur + champs | application de constructeur possédé |
| `Induct { scrutinee, motive, cases }` | valeur + famille résultat + branches | induction dépendante ordinaire |
| `Let { value, body }` | valeur vérifiée + corps liant l’indice zéro | définition locale transparente |

L’identité d’un type de données inclut la déclaration complète, et non son seul
nom. Un champ de constructeur est `Value(type)`, `Dependent(type)`, `Recursive`
ou `RecursiveAt(indices)`. Les types `Value` utilisent le contexte environnant ;
les types `Dependent` voient en outre un lieur pour chaque champ précédent, le
champ le plus récent étant à l’indice zéro. `Recursive` désigne la même
déclaration non indexée ; `RecursiveAt` applique la famille englobante à des
indices dans le contexte des champs précédents. Chaque constructeur fournit
également ses indices de résultat dans le contexte de tous ses champs. Les
domaines d’indices peuvent dépendre d’indices antérieurs. La construction
vérifie chaque argument et dérive le résultat à partir de ces indices ; elle ne
fait pas confiance à un indice de résultat revendiqué. Tous les types de champs
doivent être bien formés dans l’univers de la déclaration. Les branches lient
chaque champ dans l’ordre de déclaration, immédiatement suivi de son hypothèse
d’induction lorsque le champ est récursif. Les champs dépendants ultérieurs se
réfèrent aux valeurs des champs, et non aux hypothèses insérées. Cette
représentation vérifie la positivité par construction et n’admet pas d’alias
par nom anticipé (*forward-name aliases*).

Les définitions locales transparentes conservent leurs types vérifiés. La
réutilisation d’une définition vérifie la conversion par rapport à ce type avant
de considérer son corps ; les familles de paires dépendantes attendues peuvent
encore exiger la vérification de l’introduction d’origine. Le vérificateur par
substitution maintient les définitions acycliques et leurs types partagés dans
leur cadre de lieurs d’origine. La réduction faible de tête (*weak-head
reduction*) ne déplie une définition que lorsque sa valeur est nécessaire ; la
conversion suit chaque lieur de télescope supplémentaire. Cela évite de
développer des bibliothèques entières de preuves à chaque utilisation, tout en
préservant la portée lexicale et le budget de réduction existant. Le vérificateur
par normalisation ne capture que les emplacements d’environnement référencés,
en préservant les lieurs de télescope locaux. L’inférence sur les lambda vérifie
chaque domaine dans l’ordre et normalise une seule fois la signature dépendante
finale, évitant une normalisation répétée à chaque lieur englobant.

L’admission native borne la taille d’entrée, les nœuds logiques et la
profondeur de lieurs séparément de l’imbrication JSON physique. Le travailleur
isolé applique également des budgets CPU et d’horloge murale ainsi qu’un seuil
d’arrêt mémoire. Le dépassement de tout budget de ressources constitue un refus
non concluant, jamais une preuve acceptée ni un contre-exemple.

### 3.0 Polymorphisme d’univers — Expressions de niveaux {#3-0-universe-polymorphism-level-expressions}

Les univers ne forment pas une échelle plate sur 32 bits ; le porteur est une
expression `Level` structurée prenant en charge les schémas polymorphes en
univers. Un niveau possède les formes suivantes :

- **`Concrete(n)`** — un niveau clos `Type@n` pour un certain naturel `n`.
- **`Var(u)`** — une variable de niveau `Type@u`, utilisée par les schémas
  polymorphes.
- **`Succ(l)`** — le successeur `l + 1`.
- **`Max(a, b)`** — la borne supérieure `max(a, b)` de deux niveaux.
- **`Offset(l, n)`** — addition exacte `l + n`, stockée de manière compacte au
  lieu d’allouer un nœud successeur par unité.

L’égalité sur les niveaux utilise une normalisation algébrique des successeurs
et des maxima. Les expressions closes dont les valeurs tiennent dans le porteur
concret peuvent se réduire à un niveau `Concrete`. Un successeur au-delà de ce
porteur doit conserver sa structure symbolique exacte ; le saturer au plus grand
niveau concret identifierait des univers différents. Les vérificateurs direct et
NbE partagent cette algèbre de niveaux, de sorte qu’une comparaison entre eux
seuls ne peut pas détecter tous les défauts qui s’y trouvent. Le vérificateur de
référence indépendant en Lean décode et normalise également les expressions
`Offset` compactes. Ses contrôles de rejeu couvrent les décalages grands et
imbriqués, la factorisation de préfixes communs, le débordement concret et les
bornes de niveaux modifiées. Les deux décodeurs sur le fil rejettent les champs
entiers hors limites et les objets constructeurs ambigus. La représentation
compacte évite un travail proportionnel au décalage numérique ; l’égalité reste
conservative pour des expressions symboliquement différentes.

L’inférence concrète d’univers peut encore rejeter un successeur qui ne peut pas
être représenté par son API bornée. La normalisation symbolique exacte n’établit
pas la complétude pour des niveaux arbitrairement grands et ne supprime pas les
limites de ressources. Le décodeur accepte les niveaux numériques hérités ainsi
que les formes structurées prises en charge. Un consommateur qui n’implémente
pas `Offset` doit rejeter ce constructeur ; il ne doit pas le réinterpréter
comme un niveau concret saturé. Les identités du vérificateur et du format de
certificat appartiennent au profil de vérification.

Un schéma polymorphe `λ(A : Type@u). λ(x : A). x` se type à
`Π(A : Type@u). Π(_ : A). A` pour toute variable de niveau `u` — le noyau n’a
jamais besoin d’instancier `u`.

Un `Concrete(MAX)` maximalement saturé n’a pas de successeur concret
représentable, si bien que `Universe(Concrete(MAX))` est rejeté avec
`UniverseOverflow` plutôt que de boucler vers `Universe(Concrete(0))`, ce qui
préserve la stratification stricte des univers.

Le noyau expose une API bidirectionnelle : `infer` synthétise un type pour un
terme dans un contexte ; `check` vérifie qu’un terme possède un type donné.
Ensemble, elles implémentent l’intégralité de la discipline de typage des
dix-sept règles.

### 3.1 Ce que cette couche NE fait PAS {#3-1-what-this-layer-does-not-do}

Une restriction de portée délibérée. La base de confiance NE fait PAS ce qui
suit :

- Vérifier les types de raffinement (`Int { p }` nécessite SMT — pris en charge
  par l’infrastructure plus large, et non par la base de confiance).
- Décider des propositions ou une égalité arbitraires au-delà des règles de
  conversion implémentées.
- Vérifier les primitives cubiques (`HComp` / `Transp` / `Glue`) — celles-ci
  s’empilent au-dessus de la base de confiance via le jeu de règles du noyau
  plus large.
- Inspecter les axiomes cités par `@framework` (ce sont des feuilles traitées
  par l’audit du graphe d’application).
- Prendre en charge les types de données mutuellement récursifs, ni les champs
  récursifs imbriqués ou à valeur de fonction. Les types de données du premier
  ordre et les familles indexées, y compris les vecteurs indexés par leur
  longueur, sont pris en charge directement.
  Un axiome de `kernel_v0` n’étend pas `proof_checker::Term`.

Le compromis est délibéré. Un noyau plus large admet davantage de programmes
directement ; un noyau plus étroit réduit la *surface qu’un relecteur doit
auditer*. Verum équilibre ce compromis en incluant Π / Σ / Id et l’induction
structurelle du premier ordre. Les opérations cubiques, les raffinements et
les signatures de types de données plus riches restent séparés de ce fragment
de certificat portable. Ni un manifeste de règles ni une étiquette d’audit ne
fournit de preuve manquante.

### 3.1a Constructions dérivées dans la base de confiance {#3-1a-derived-constructions-in-the-trusted-base}

Π / Σ / Id étant tous vérifiables par le noyau, les constructions suivantes sont
dérivables sans aucun ajout de règle supplémentaire :

- **Conjonction** en tant que `Σ x:A. B` (Σ non dépendant)
- **Existentielle** en tant que `Σ x:A. P x` (Σ dépendant)
- **Symétrie** de l’égalité : `J(λx. Id(A, x, a), refl_a, p)` a le type
  `Id(A, b, a)` étant donné `p : Id(A, a, b)`
- **Transitivité** par `J` imbriqués
- **Transport** le long d’un chemin : `J(λx. P x, h, p)` transporte
  `h : P a` vers une valeur de type `P b`
- **Congruence** de `f` : motif `λx. Id(B, f(a), f(x))` déchargé par `J` sur
  `refl_(f(a))`

Ces dérivations sont vérifiées par le noyau dès que l’utilisateur les nomme ; la
base de confiance n’a pas besoin de les reconnaître syntaxiquement.

L’extensionnalité fonctionnelle constitue un fondement distinct, sélectionné
explicitement. Le
[profil `verum-native-funext/1`](/fr/docs/tooling/native-proof-replay#function-extensionality)
vérifie une preuve universelle point par point avant de construire l’égalité de
fonctions dépendantes. Le profil intensionnel par défaut et
`Certificate::verify` rejettent cette règle supplémentaire. Son terme de preuve
reste opaque ; il n’introduit ni réflexion d’égalité ni indifférence aux
preuves.

### 3.2 Le cycle de vie de `Certificate` à cette couche {#3-2-the-certificate-lifecycle-at-this-layer}

Un `Certificate` est le témoin structuré que consomme la base de confiance —
une paire `(term, claimed_type)` où `term` est le terme de preuve et
`claimed_type` est le type que le terme est censé habiter.

`verum check-proof file.vproof` invoque `Certificate::verify` sur un certificat
JSON clos. Ses `metadata` sont purement diagnostiques, et non une source
d’axiomes supplémentaires. `verum audit --proof-term-library` exerce la
collection de certificats enregistrée dans le dépôt, y compris les témoins de
rejet.

L’élaboration depuis la source constitue une interface plus étroite.
`from_theorem_decl` refuse les paramètres génériques ou de valeur et les
clauses `requires` ; `from_fn_decl` et `from_refined_type` refusent leurs
formes source. Cela laisse disponibles la construction explicite d’objectifs
formels et la vérification de termes de preuve sans revendiquer une traduction
fidèle de l’AST. Voir la
[frontière de la source vers l’objectif](./knowledge-systems.md#source-to-goal-boundary).

`verum audit --kernel-recheck` suit une autre voie : il parcourt les modules du
projet et invoque la façade plus large `KernelRecheck` pour des vérifications
sélectionnées de raffinement, d’univers et de cohérence. Cela ne constitue pas
une affirmation selon laquelle chaque théorème de ces modules a été traduit
dans ce calcul minimal. Inspectez les fichiers ignorés ainsi que le vérificateur
réellement nommé dans chaque rapport.

---

## 4. Couche C — Registre d’audit `KernelRuleId` (7 règles) {#4-layer-c-kernelruleid-audit-registry-7-rules}

La troisième couche n’est *pas* un vérificateur — c’est un **registre d’audit**
destiné à l’énumération de l’empreinte de méta-sûreté. Elle réside dans le
module `zfc_self_recognition`. Sept règles canoniques portent une décomposition
explicite ZFC + inaccessibles :

| Étiquette | Objectif |
|---|---|
| `K-Refine` | compréhension stricte en profondeur |
| `K-Univ` | cohérence des univers |
| `K-Pos` | positivité stricte (Berardi 1998) |
| `K-Norm` | normalisation forte |
| `K-FwAx` | admission d’axiome de framework (Prop uniquement) |
| `K-Adj-Unit` | identité d’unité α ⊣ ε (Diakrisis 108.T) |
| `K-Adj-Counit` | identité de co-unité α ⊣ ε |

La méthode `required_meta_theory()` de chaque règle renvoie ses axiomes ZFC
déclarés (parmi les 9 de `ZfcAxiom::full_list()`) ainsi que les inaccessibles
(parmi `InaccessibleLevel = { Kappa1, Kappa2 }`) sur lesquels la règle repose :

| Règle | Axiomes ZFC | Inaccessibles | Citation |
|---|---|---|---|
| K-Refine | Separation, Replacement, Foundation | — | Stratification en profondeur sur la compréhension (Yanofsky 2003) |
| K-Univ | Replacement, Pairing, Union, PowerSet | κ_1 + κ_2 | Modèle d’univers de Grothendieck : κ_1 ⇒ Type_1, κ_2 ⇒ Type_2 (hôte du classifieur ∞-cat) |
| K-Pos | Foundation, Separation | — | Berardi 1998 : récursion non positive ⇒ ⊥ ; la preuve bloquante utilise ∈-induction (Foundation) |
| K-Norm | Foundation, Replacement, Separation | κ_1 | Huber 2019 + condition accessoire K-FwAx ; le modèle SN transfini réside dans U_κ_1 |
| K-FwAx | Pairing, Union, Separation | — | Admission Prop uniquement ; Pairing+Union construisent l’ensemble d’axiomes, Separation contrôle le type du corps |
| K-Adj-Unit | Replacement, Pairing, Union | κ_1 | Unité α ⊣ ε (Diakrisis 108.T) ; adjonction (∞,1)-catégorique modélisée dans U_κ_1 |
| K-Adj-Counit | Replacement, Pairing, Union | κ_1 | Co-unité α ⊣ ε (Diakrisis 108.T) ; même forme d’adjonction que Unit |

En prenant l’union sur l’ensemble des sept règles, le noyau sollicite
**6 des 9 axiomes ZFC** — Pairing, Union, Separation, Replacement, Foundation,
PowerSet — plus **2 cardinaux fortement inaccessibles** (κ_1 et κ_2).
Extensionality, Infinity et Choice ne sont utilisés par aucune règle actuelle du
noyau. L’union des sept règles constitue donc un sous-ensemble strict de la base
canonique « ZFC + 2 inaccessibles », ce qui permet au verdict de méta-sûreté
(voir [§4.1](#4-1-the-kernel-meta-soundness-predicate)) d’être satisfait.

### 4.1 Le prédicat de méta-sûreté du noyau {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition` expose un prédicat `kernel_meta_soundness_holds()` qui
parcourt le `required_meta_theory()` de chaque règle du noyau et confirme que
chaque exigence est **bornée par** ZFC + 2 inaccessibles (inclusion ensembliste,
et non égalité). La base complète à neuf axiomes + deux inaccessibles constitue
la marge à laquelle le noyau s’engage ; l’empreinte réelle à six axiomes + deux
inaccessibles correspond à ce que rapporte l’accumulateur d’audit.

Il s’agit d’un contrôle de politique sur la table d’exigences déclarée. Il ne
dérive pas la normalisation, la cohérence ou la sûreté sémantique à partir de
cette table. L’implémentation l’utilise comme condition d’audit de base pour
l’étage `REF^0` de la [tour de réflexion](./reflection-tower.md). La couche
[Théorème MSFS 9.6 / 8.2 / 5.1](./reflection-tower.md) l’étend aux étages
supérieurs.

---

## 5. La couche différentielle multi-noyaux {#5-the-multi-kernel-differential-layer}

La Couche B dispose d’un algorithme alternatif dans `proof_checker_nbe` et
d’une enveloppe adossée au manifeste dans `KernelV0Kernel`. Cette dernière
appelle d’abord `Certificate::verify`, puis vérifie les déclarations
d’amorçage et la politique. Elle partage donc le verdict sur le terme du
vérificateur direct et ne constitue pas une troisième implémentation indépendante
de la substitution ou de la conversion. Les implémentations directe et NbE
partagent également les représentations `Term`, `Level` et d’erreur ;
l’indépendance est algorithmique et possède une portée déclarée.

La couche différentielle est documentée en détail dans
[Architecture à trois noyaux](./two-kernel-architecture.md). En un coup d’œil :

- `verum audit --differential-kernel` — exécute la batterie de certificats
  canoniques (`verum_kernel::canonical_battery::canonical_battery()`, construite
  à partir d’entrées `CanonicalCert::accept` / `CanonicalCert::reject`) à
  travers les trois noyaux.
- `verum audit --differential-kernel-fuzz` — enchaîne 1 à 3 mutations par
  itération sur une liste de germes de fuzzing (les certificats sur le chemin
  d’acceptation de la batterie canonique + un germe plus profond de combinateur
  K ; voir `verum_kernel::differential_fuzz::seed_certificates`), réduit
  automatiquement tout désaccord à un cas d’échec minimal par suppression
  gloutonne à 1 élément, et expose une instrumentation de couverture par
  mutation / par germe / par longueur de chaîne. Voir
  [fuzzing de propriétés](../architecture/property-fuzz.md).
- `verum audit --differential-lean-checker` — même batterie canonique exécutée
  par le noyau Rust et un exécutable Lean ReferenceChecker ; accord verdict par
  verdict vérifié par assertion.
- Un emplacement *synthétique toujours-acceptant* est enregistré comme témoin de
  vivacité : le test différentiel est non vacueux car le synthétique *doit*
  entrer en désaccord avec les vrais noyaux sur les certificats rejetés.

L’accord constitue une preuve de régression utile sur le fragment testé. Il
n’exclut pas les défauts partagés et n’établit pas la complétude sur toutes les
entrées.

---

## 6. Le motif du registre de noyaux {#6-the-kernel-registry-pattern}

Les trois couches de règles + la couche différentielle + le futur noyau
auto-hébergé Verum coopèrent via un **registre de noyaux** (module
`kernel_registry`). Le registre expose un trait uniforme `KernelChecker`
(`name()` + `description()` + `verify(cert) -> Result<(), CheckError>`) afin que
le pipeline d’audit puisse interroger chaque noyau enregistré sans se soucier
de son identité.

Les verdicts par noyau sont de type `Result<(), CheckError>` (acceptation =
`Ok`, rejet = `Err` avec un `CheckError` typé). Le contrôle différentiel
appelle `KernelRegistry::verify_all(cert)`, qui renvoie
`MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`
où `AgreementVerdict` comporte quatre variantes : `Unanimous` (chaque noyau a
accepté), `UnanimousReject` (chaque noyau a rejeté),
`Disagreement { accepting, rejecting }` (les noyaux ont divergé) ou
`Incomplete` (aucune décision unanime complète). Un désaccord est un signal
d’investigation. Il peut
révéler un bogue d’implémentation, un décalage de politique ou des limites de
complétion différentes ; le rapport doit préserver la raison plutôt que de
fusionner toute non-acceptation en fausseté.

L’ajout d’un nouveau noyau est donc additif — le pipeline d’audit n’a pas à
changer lorsque (par exemple) le noyau auto-hébergé Verum devient exécutable ;
seul l’enregistrement dans le registre évolue.

---

## 7. La couche d’axiomes de framework {#7-the-framework-axiom-layer}

Les déclarations d’axiomes de framework associent des hypothèses à des sources.
La commande `verum audit --framework-axioms` analyse les déclarations du projet
et rapporte leur attribution de framework. Sa couverture se limite aux entrées
analysées ; la couverture complète des dépendances transitives doit être
vérifiée séparément.

Une citation peut identifier un théorème dans un autre corpus, mais ne fournit
pas en soi la preuve formelle de ce théorème ni une interprétation dans le
calcul de Verum. Les consommateurs doivent conserver à la fois la citation et
le type de preuve. Le langage minimal de certificats ne possède pas de
constructeur d’axiome de framework ; les hypothèses doivent être explicites
dans son énoncé formel ou utiliser un autre profil.

---

## 8. La couche d’attestation de génération de code {#8-the-codegen-attestation-layer}

Une preuve portant sur un programme au niveau source et une preuve que son
binaire compilé préserve le même comportement constituent des obligations
différentes. `codegen_attestation` consigne les passes du compilateur et leurs
invariants de simulation déclarés. Son `DischargeStatus` distingue la preuve
structurelle, l’attribution de framework, une obligation en suspens nommée et
l’absence d’attestation.

Une référence à CompCert ou à Vellvm n’instancie pas leurs résultats pour
l’implémentation de Verum. Une affirmation achevée de préservation nécessite les
sémantiques source et cible réelles, la transformation implémentée et un
théorème de simulation vérifié qui les relie. La politique d’audit peut accepter
un statut cité ; les consommateurs de systèmes de connaissances doivent le
maintenir distinct d’une preuve rejouée localement.

---

## 9. Résumé de la délégation de confiance {#9-the-trust-delegation-summary}

Un certificat minimal clos est vérifié par rapport au calcul implémenté, à son
décodeur et à son environnement d’exécution. Son énoncé formel doit également
correspondre à l’affirmation visée. Telles sont les dépendances de cette voie
particulière ; les résultats de classification MSFS et les bibliographies de
framework ne deviennent pas des prémisses de preuve supplémentaires du simple
fait qu’ils apparaissent ailleurs dans la crate.

Les voies de vérification plus larges conservent leurs propres hypothèses
enregistrées ainsi que leurs dépendances aux solveurs et aux traductions.
L’exigence porte sur une provenance explicite, et non sur une étiquette
universelle « vérifié » partagée par toutes les voies. Voir le
[profil d’intégration Noesis](./knowledge-systems.md) pour le contrat de reçu
correspondant.

---

## 10. Références croisées {#10-cross-references}

- [Architecture à trois noyaux](./two-kernel-architecture.md) — la couche
  différentielle qui exécute la Couche B face à `proof_checker_nbe`.
- [Tour de réflexion](./reflection-tower.md) — la couche de méta-sûreté fondée
  sur MSFS au-dessus de la Couche C.
- [Axiomes de framework](./framework-axioms.md) — l’inventaire des citations.
- [Contrôles de sûreté](./soundness-gates.md) — la formalisation au niveau des
  prédicats de chaque contrôle d’audit.
- [Protocole d’audit](../architecture-types/audit-protocol.md) — le catalogue
  complet d’audit à 52 contrôles (plus les modificateurs `--no-coord` et
  `--docker` ; 28 implémentations intégrées du trait `AuditGate` enregistrées
  dans `AuditGateRegistry::with_builtin_gates`).
- [Architecture → noyau de confiance](../architecture/trusted-kernel.md) — les
  frontières distinctes des calculs, solveurs et hypothèses.
- [Architecture → intégration SMT](../architecture/smt-integration.md) — points
  d’intégration pour le remplacement des backends.
