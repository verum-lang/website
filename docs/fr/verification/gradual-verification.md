---
sidebar_position: 1
title: Vérification graduelle
description: "Documentation Verum : Vérification graduelle."
locale: "fr"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/fr/docs/verification/gradual-verification"
---

# Vérification graduelle {#gradual-verification}

> Un même programme couvre tout le spectre de la vérification — contrôles à l’exécution
> pour les prototypes, analyse statique pour le code courant, preuves formelles
> pour les invariants critiques, preuves certifiées et validées de manière croisée pour le
> noyau.

La vérification dans Verum est **sémantique, et non liée à un moteur particulier**. Vous choisissez
ce que vous voulez démontrer (l’*intention*) ; le compilateur choisit la
technique (l’*implémentation*). Cela permet au solveur interne de
progresser sans modifier le code utilisateur, et cela permet à un même projet de combiner
des stratégies fichier par fichier.

## Démarrage rapide {#quick-start}

Combinez `@verify(static)` pour les fonctions auxiliaires ordinaires et
`@verify(formal)` lorsqu’une fonction doit prouver une postcondition
(`ensures result >= 0`) via SMT :

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## Choisir une stratégie de départ {#choosing-a-starting-strategy}

La plupart des projets gravissent quatre échelons à mesure que le code mûrit :

| Étape | Attribut | Ce que vous obtenez | Usage typique |
|---|---|---|---|
| 1. Prototype | `@verify(runtime)` | Vérifications dynamiques d’assertions, aucun surcoût SMT à la compilation | Scripts exploratoires et branches d’essai |
| 2. Code courant | `@verify(static)` | Vérification de types, analyse CBGR et contrôles structurels rapides | Valeur par défaut pour la logique applicative |
| 3. Invariants centraux | `@verify(formal)` | Preuve SMT acheminée par capacités de `requires`/`ensures` et des raffinements | Invariants métier, analyseurs, machines à états |
| 4. Assurance critique | `@verify(thorough)` / `reliable` / `certified` | Course de portefeuille de solveurs, accord inter-solveurs et certificats revérifiés par le noyau | Primitives cryptographiques, allocateurs, noyaux de sûreté |

## Architecture à deux couches {#two-layer-architecture}

L’intention de vérification dans Verum traverse **deux couches distinctes**.
Comprendre les deux fait la différence entre écrire des annotations qui
compilent par hasard et écrire des annotations qui acheminent l’obligation
là où vous le souhaitez.

### Couche 1 — gradient à la compilation (`VerificationLevel`) {#layer-1-compile-time-gradient-verificationlevel}

C’est l’aiguillage grossier à trois voies `Runtime | Static | Proof` qui
pilote les décisions du *pipeline* : si la couche SMT est invoquée,
si des vérifications d’assertions à l’exécution sont émises, si un certificat de preuve
est produit. Défini dans `verum_verification::level`.

### Couche 2 — stratégie opérationnelle (`VerifyStrategy`) {#layer-2-operational-strategy-verifystrategy}

C’est l’énumération par obligation à treize stratégies
`Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize`
qui pilote les décisions du *solveur et de vérification* : quel moteur, quel
niveau d’agressivité du délai d’expiration, s’il faut lancer un portefeuille en
course, s’il faut exiger une validation croisée, s’il faut imposer la
cohérence opérationnelle ou s’il faut traiter le but comme une synthèse. Défini dans
`verum_smt::verify_strategy` ; les assistants de commutation sensibles à la
stratégie résident dans
`verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy`.

Chaque attribut `@verify(strategy)` que vous écrivez est projeté sur
*les deux* couches — le gradient grossier contrôle le pipeline, la stratégie fine
contrôle le solveur.

## Les treize stratégies {#the-thirteen-strategies}

La production grammaticale `verify_strategy` (voir la
[Référence de grammaire — Fonctions](../reference/grammar-ebnf.md#2-5-functions))
admet treize mots-clés canoniques couvrant les neuf stratégies principales, trois
stratégies de *cohérence* et une stratégie *typée par complexité*. Chacun possède
un comportement opérationnel **distinct** (sans repliement par alias de `proof`
dans `formal` ni de `reliable` dans `thorough`) :

| Stratégie           | ν-ordinal      | Gradient | Ce qu’elle fait | Quand l’utiliser |
|---------------------|:--------------:|----------|-----------------|------------------|
| `runtime`           | 0              | Runtime  | vérification d’assertion à l’exécution uniquement ; pas de SMT | prototypage, builds de développement |
| `static`            | 1              | Static   | vérification statique au niveau des types ; aucun appel au solveur sur le chemin rapide | le chemin rapide par défaut |
| `fast`              | 2              | Proof    | routeur de capacités avec délai 0.3× ; les résultats inconnus ne bloquent pas | développement itératif |
| `complexity_typed`  | 3              | Proof    | vérification en arithmétique bornée (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0) ; temps polynomial ; budget CI ≤ 30 s | protocoles cryptographiques, temps réel, embarqué |
| `formal`            | ω              | Proof    | vérification SMT complète, le routeur de capacités choisit le moteur | valeur par défaut recommandée en production |
| `proof`             | ω + 1          | Proof    | bloc de tactiques fourni par l’utilisateur ; le noyau revérifie. Domine le SMT et admet l’induction. | théorèmes, lemmes fondationnels |
| `thorough`          | ω · 2          | Proof    | course de portefeuille avec délai 2× — le premier succès gagne ; `decreases` / `invariant` / `frame` obligatoires | obligations difficiles |
| `reliable`          | ω · 2 + 1      | Proof    | `thorough` + deux adaptateurs de solveur doivent tous deux renvoyer UNSAT ; tout désaccord → UNKNOWN | code critique, audits de sécurité |
| `certified`         | ω · 2 + 2      | Proof    | `reliable` + validation croisée et contrôles de formation du noyau (les certificats natifs utilisent `.vproof` / `verum-native/1`) | code critique pour la sécurité, audits à validation croisée |
| `coherent_static`   | ω · 2 + 3      | Proof    | α-cert + affirmation ε symbolique ; polynomial en `\|P\|·\|φ\|` ; CI ≤ 60 s | cohérence faible ; solution de repli en production |
| `coherent_runtime`  | ω · 2 + 4      | Proof    | α-cert + moniteur ε à l’exécution ; borné sur la trace ; CI ≤ 5 min | cohérence hybride ; surveillance à l’exécution |
| `coherent`          | ω · 2 + 5      | Proof    | vérification bidirectionnelle α/ε via le pont 108.T ; simplement exponentiel ; CI ≤ 30 min | code de sûreté critique exigeant une cohérence opérationnelle complète |
| `synthesize`        | ≤ ω · 3 + 1    | Proof    | traite le but comme un problème de synthèse ; le routeur de capacités achemine vers un adaptateur capable de synthèse (basé sur SyGuS) | synthèse de programmes, remplissage de trous, génération d’invariants |

**Monotonie stricte.** Les ν-ordinaux sont fixés afin de rendre
l’échelle strictement monotone :

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**Triplet de cohérence.** La famille `coherent_*` réalise le théorème
18.T1 (cohérence opérationnelle) : pour un programme `P` muni de la propriété `φ`,
la stratégie stricte `coherent` vérifie À LA FOIS le α-certificat statique
ET le moniteur ε à l’exécution pour le dual `T_108(φ)` et rejette le
verdict si et seulement si l’un des deux côtés échoue ou s’ils sont en désaccord. Les variantes polynomiales /
bornées sur la trace offrent des solutions de repli pratiques. Voir
[Cohérence opérationnelle](./coherence.md) pour les types porteurs de la
bibliothèque standard et la sémantique.

**Stratégie `complexity_typed`.** Achemine le but vers la
strate d’arithmétique bornée (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0
selon `core.math.frameworks.bounded_arithmetic`). La vérification s’effectue en
*temps polynomial* selon la classe de complexité du système, et le
résultat faible-AFN-T (théorème 137.T) garantit qu’aucun L_Abs ne peut être
réalisé à l’intérieur de la strate faible — la vérification en arithmétique bornée est
strictement plus faible que la vérification en arithmétique complète, mais avec un budget
de performance maîtrisé.

L’invariant ν de Diakrisis vit au niveau des ordinaux dénombrables ;
l’énumération `verum_smt::verify_strategy::NuOrdinal` de Verum encode exactement les
treize strates afin qu’une vérification CI puisse imposer des rangs distincts par
stratégie. Voir la
[page des coordonnées MSFS](msfs-coord.md#2-the-ordinal-type) pour l’encodage
complet en forme normale de Cantor utilisé pour les coordonnées au niveau des théorèmes.

**Orthogonalité de `synthesize`.** `synthesize` est *modalement orthogonale*
à l’échelle linéaire : elle renvoie une paire `(GoalShape, WitnessShape)`
plutôt qu’un verdict Bool, de sorte que son ν est une **borne supérieure**,
et non une valeur fixe. Une synthèse réussie s’effondre vers le
ν de la stratégie témoin (selon MSFS Thm 4.4).

`proof` est ce que `verum verify` sélectionne lorsqu’aucun `--mode` n’est passé ;
`@verify` sans argument utilise `formal` par défaut (décharge SMT complète).

### Où réside le routage {#where-the-dispatch-lives}

Lorsque le compilateur rencontre `@verify(thorough)` sur une fonction, la chaîne est :

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   (invoqué par `verum_verification::ladder_dispatch::dispatch_via_smt_solver`
   lorsque des `ast_assertions` structurées sont fournies ; les phases de
   vérification du compilateur en production ne construisent pas encore
   `SmtBackendSwitcher` directement)
   bascule temporairement vers `BackendChoice::Portfolio`, exécute en
   parallèle chaque moteur capable, accepte le premier succès, et restaure
   le moteur de l’appelant.

`certified` associe en outre l’exécution en portefeuille à
`verum_smt::portfolio_executor::solve_cross_validate`, qui exécute deux
techniques de vérification orthogonales et lève une erreur bloquante si
elles sont en désaccord — interceptant les divergences de solveur ou
d’encodage plutôt que de les intégrer dans un théorème accepté.

### Correspondance au niveau du projet {#project-level-mapping}

Pour la configuration correspondante au niveau du projet et les surcharges par module,
voir le schéma `[verify]` / `[verify.modules."..."]` ci-dessous.

## Demander une stratégie {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

Les invocations CLI correspondantes (y compris les modes de pilote CLI `compare`,
`cubical` et `dependent`) :

```bash
verum verify --mode runtime      # assertions à l'exécution uniquement
verum verify --mode proof        # SMT complet (par défaut)
verum verify --mode thorough     # course de portefeuille + terminaison/invariants obligatoires
verum verify --mode certified    # certificats validés de manière croisée et revérifiés par le noyau
verum verify --mode compare      # exécution + preuve côte à côte
verum verify --mode cubical      # preuve axée sur les tactiques cubiques
verum verify --mode dependent    # preuve axée sur les types dépendants
```

Au niveau du projet, définissez des valeurs par défaut dans la section `[verify]` de `verum.toml`
(remarque : les surcharges par module `[verify.modules."..."]` sont analysées par le schéma de manifeste comme des clés prospectives et ne sont pas encore câblées dans le routage de vérification) :

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # write .verum/state/smt-stats.json
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

Des multiplicateurs de délai propres à chaque stratégie s’appliquent : `fast 0.3×`,
`thorough 2×`, `certified 3×`, `synthesize 5×`.

## Ce que fait réellement chaque stratégie {#what-each-strategy-actually-does}

### `runtime` {#runtime}

Les raffinements deviennent des appels `assert`. Les clauses `ensures` deviennent des
vérifications après retour. Un échec provoque la panique de la tâche courante. Utile pour
l’itération rapide.

### `static` {#static}

- **Flux de données** : affine les types selon le flot de contrôle. `if x > 0 { ... }`
  renforce `x` à l’intérieur de la branche.
- **CBGR** : élision des contrôles de génération, analyse d’échappement, promotion
  de niveau de référence (documenté dans
  **[fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals#compile-time-analysis-suite)**).
- **Typage par raffinement** : prédicats vérifiés par règles de sous-typage ; aucun
  appel au solveur sur le chemin rapide.

### `formal` {#formal}

Lorsqu’un raffinement ou un contrat ne peut pas être déchargé syntaxiquement, le
compilateur le traduit en SMT-LIB et le distribue via le
**routeur de capacités** (voir **[Routage SMT](/fr/docs/verification/smt-routing)**).
Le routeur choisit un adaptateur selon le mélange de théories de l’obligation.

Les résultats sont mis en cache avec pour clé l’empreinte SMT-LIB — une preuve reste
valide tant que la fonction ou ses dépendances ne changent pas. Le temps de compilation
évolue linéairement avec le nombre de *nouvelles* obligations.

### `proof` {#proof}

Utilise un bloc de tactiques explicite fourni par l’utilisateur
`proof { … }` / `proof by …` vérifié par le noyau de preuves, prenant en
charge l’induction et les étapes structurées au-delà de la seule décharge
automatisée par SMT.

### `fast` {#fast}

Comme `formal`, mais le délai du solveur est réduit à 30 % de la base,
et les stratégies non triviales (portefeuille, extraction de preuves) sont ignorées.
Les buts nécessitant plus de quelques centaines de millisecondes sont renvoyés comme
« unknown » plutôt que de bloquer la compilation.

### `thorough` {#thorough}

Met en course en parallèle les stratégies disponibles — SMT direct, SMT avec
indices de quantificateurs, recherche de preuve, fermeture de congruence — et accepte le
premier succès, tout en imposant des spécifications obligatoires `decreases`,
`invariant` et `frame`. Le délai est de 2× la base.

### `reliable` {#reliable}

Exécute `thorough` et exige que deux adaptateurs de solveur indépendants
s’accordent sur `unsat`. Tout désaccord entre moteurs devient `unknown` plutôt
que d’accepter silencieusement un côté.

### `certified` {#certified}

Exécute `reliable` avec validation croisée via une technique de vérification
orthogonale (`solve_cross_validate`) et des contrôles de formation par le noyau.
Un désaccord entre les deux pipelines est une erreur bloquante de compilation.
Les termes de preuve natifs clos sont vérifiés via `verum check-proof`
(`.vproof`) et le vérificateur portable `verum-native/1`. Notez que
`verum export` prend en charge `typed-ir` et `owl2-fs` et refuse les formats
d’assistants de preuve externes (Lean, Coq, Agda, Dedukti, Metamath) avec le
code de sortie `106` avant d’écrire toute sortie — voir
[Export de preuves](./proof-export.md).

### `synthesize` {#synthesize}

Traite le but comme un *problème de synthèse* : étant donné une spécification,
générer un terme (corps de fonction, témoin, tactique) qui la satisfait.
Utile pour combler des obligations de preuve ou ébaucher du code conforme à
un contrat.

## Obligations de preuve {#proof-obligations}

Lorsque le compilateur ne peut pas décharger une obligation syntaxiquement, il
produit une obligation qui ressemble à ceci :

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

L’obligation est acheminée via le routeur de capacités et transmise
à un adaptateur unique, à l’exécuteur de portefeuille ou à l’évaluateur de tactiques
selon la stratégie sélectionnée.

## Télémétrie et statistiques {#telemetry-and-stats}

La télémétrie est activée par défaut avec possibilité de désactivation via `[verify] enable_telemetry`. Après une compilation
ayant touché une vérification quelconque :

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # lisible par machine
$ verum smt-stats --reset       # effacer après affichage
```

Les statistiques persistent dans `.verum/state/smt-stats.json` lorsque
`[verify] persist_stats = true` (la valeur par défaut).

## Axiomes de cadre — rendre visibles les frontières de confiance {#framework-axioms-making-trusted-boundaries-visible}

Tous les théorèmes ne peuvent pas — et ne doivent pas — être redémontrés à partir des premiers
principes. Certains résultats proviennent du reste des mathématiques : la *Higher Topos Theory* de
Lurie, la cohésion différentielle de Schreiber, le théorème de reconstruction de
Connes, la classification de Petz des métriques quantiques
monotones, les formes normales de catastrophes d’Arnold–Mather, la cohérence des tricategories de Baez–Dolan,
etc. Verum vous permet de *postuler* ces
résultats en tant qu’axiomes tout en gardant la frontière absolument explicite.

### Déclarer un axiome de cadre {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` est un attribut typé. L’identifiant
est un nom de cadre court et lisible par machine (par convention
correspondant à un fichier sous `core/math/frameworks/<name>.vr`) ; la citation
est une référence libre et lisible par l’humain vers le résultat spécifique
postulé.

### Énumérer la frontière de confiance {#enumerating-the-trusted-boundary}

Avant d’accepter un corpus de preuves, chaque relecteur externe veut voir
l’ensemble exact des résultats de confiance sur lesquels il repose. Verum émet cet ensemble à
la demande :

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

Les attributs `@framework(...)` mal formés (mauvaise forme d’arguments) font
quitter la commande avec un code non nul, afin que la CI contrôle l’absence « d’axiomes cachés ».

### Étiquettes de théorèmes stratifiés {#stratified-theorem-tags}

Pour les corpus qui distinguent les théorèmes rigoureux, conditionnels à un cadre et
stratifiés (la formalisation Unitary Holonomic Monism étant le
cas canonique), la convention est d’indiquer la raison de chaque axiome sur la
ligne `@framework` et d’utiliser la sortie de `verum audit --framework-axioms`
comme piste d’audit canonique — la base de confiance de chaque théorème est à
portée d’un simple `grep` sur le fichier.

## Le noyau de confiance — `verum_kernel` {#the-trusted-kernel-verumkernel}

Toute la machinerie de preuve ci-dessus (élaboration dans `verum_types`, tactiques
dans `verum_verification`, distribution SMT dans `verum_smt`, NbE cubique,
registre d’axiomes de cadre) produit des termes de preuve dans un **calcul typé
explicite**. Une crate distincte — `verum_kernel`, soumise à un
budget d’audit mono-relecteur / mono-session — est l’**unique
vérificateur de confiance**. Si le noyau accepte un terme, le théorème est
considéré comme prouvé ; s’il en rejette un, aucune passe en aval ne peut le
repêcher.

Le noyau expose trois points d’entrée :

| Point d’entrée      | Rôle |
|---------------------|------|
| `infer`             | Étant donné un `CoreTerm` et un registre d’axiomes, renvoie le type inféré du terme ou une `KernelError` typée. |
| `verify_full`       | Étant donné un `CoreTerm` et un type *attendu*, confirme que `infer` concorde avec le type attendu. |
| `replay_smt_cert`   | Valide une enveloppe `SmtCertificate` (version de schéma, moteur connu, trace non vide, étiquette de règle, condensat d’obligation) puis renvoie `Err(KernelError.UnsupportedSmtCertificate)` parce que les traces opaques de solveurs ne sont ni reconstruites indépendamment ni tenues pour fiables dans le noyau. (`replay_smt_cert_with_obligation` vérifie en outre le condensat d’obligation attendu avant d’appeler `replay_smt_cert`.) |

Chacun reçoit le contexte de typage et le registre d’axiomes en
entrées en lecture seule.

Deux propriétés de frontière en découlent directement :

1. **Les certificats SMT ne sont pas tenus pour fiables par le noyau.** Comme
   `replay_smt_cert` rejette inconditionnellement les traces opaques de solveurs
   avec `Err(KernelError.UnsupportedSmtCertificate)` après les contrôles
   d’enveloppe, un résultat SMT ne peut pas être converti silencieusement en un
   terme de preuve vérifié par le noyau. Les obligations déchargées uniquement
   par SMT (`fast`, `formal`, `thorough`, `reliable` et les contrôles
   `certified` adossés au SMT) conservent une confiance dans le solveur SMT et
   le pipeline de traduction ; une admission indépendante par le noyau exige un
   terme de preuve natif clos (`.vproof` / `verum-native/1`) vérifié via
   `infer` et `verify_full`.

2. **Les tactiques sont hors de la TCB.** Chaque tactique qui construit un
   `CoreTerm` soumet ce terme au noyau pour vérification de typage. Une
   tactique défectueuse peut refuser de construire, ou construire un terme mal
   typé, mais elle ne peut jamais convaincre `verum_kernel` d’accepter une
   dérivation mal typée.

Pour la vérification de termes de preuve natifs, la base de confiance
explicite est donc :

- le compilateur hôte et ses dépendances liées (inévitable),
- la boucle `verum_kernel::{check, infer, verify_full}` et ses
  sous-routines (`substitute`, `structural_eq`, règles d’univers), et
- les axiomes enregistrés via `AxiomRegistry::register` (chacun
  porte son attribution `FrameworkId`).

Pour les obligations déchargées par SMT au lieu d’un `CoreTerm` natif, le
moteur de solveur SMT et la passe de traduction `verum_smt::translate` font
partie de la frontière de confiance de ces obligations. Voir
[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel) pour
le décompte complet de la frontière de confiance.

## Monter dans l’échelle {#moving-up-the-ladder}

Il n’y a pas de bascule globale — les fonctions progressent indépendamment :

1. Écrivez avec `@verify(runtime)`.
2. Annotez les invariants ; le compilateur signale ce qu’il a prouvé avec
   `@verify(static)`.
3. Complétez les `ensures` / types de raffinement pour les invariants qui vous
   importent, et ajoutez `@verify(formal)`.
4. Pour les invariants difficiles à prouver, passez à `@verify(thorough)` ou
   `@verify(reliable)`.
5. Pour les 0,01 % critiques, utilisez `@verify(certified)` pour une
   vérification à validation croisée, revérifiez les termes de preuve natifs
   clos avec `verum check-proof` et auditez les hypothèses avec `verum audit`.

## La surface stdlib `core.verify` {#the-core-verify-stdlib-surface}

Le code de bibliothèque qui doit raisonner sur sa propre posture de
vérification utilise le miroir orienté utilisateur des types de politique
internes exposés sous `core.verify` :

| Module                      | Surface                                                                                   |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [Stratégies `VerificationLevel`](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + répartition de politique `evaluate_attempt` |
| `core.verify.certificate`   | `CertificateSummary` (vue en lecture seule des champs d’enveloppe `verum_kernel::SmtCertificate`) + `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | Protocole `CoherenceCert`, `CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`, `RoundTripWitness`, `IdentityCoherenceCert` et `verify_alpha_epsilon_correspondence` (voir [Cohérence opérationnelle](./coherence.md)) |

Les modules de vérification métathéorique sous `core.verify`
(`kernel_soundness`, `kernel_v0`, `kernel_self_soundness`,
`codegen_soundness`, `separation_soundness`) sont montés par chemin qualifié
plutôt que réexportés dans le module chapeau `core.verify.*`.

Les appelants qui souhaitent la même sémantique « prouver ou se replier » que celle
qu’applique le compilateur passent par `evaluate_attempt(level, attempt)
-> outcome`. Le tableau des issues :

| Niveau  | `Proven`     | `Failed(r)`                | `Unattempted`                |
|---------|--------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`  | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)` |
| Toutes les autres stratégies, y compris `Fast` et les modes cohérents | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

L’API source et le compilateur utilisent cette politique pour chaque stratégie.
`allows_runtime_fallback` n’est vrai que pour `Runtime` et `Static` ;
le rang ordinal seul ne détermine pas le repli. `Failed(r)` conserve
sa raison, tandis que `Unattempted` produit un diagnostic de tentative manquante.
Appeler `evaluate_attempt` associe un résultat fourni à une issue ; cela
n’exécute pas le solveur et n’établit pas de preuve.

La construction des véritables certificats reste du côté du
noyau ; `CertificateSummary` est une vue en lecture seule, afin que le
code utilisateur ne puisse pas falsifier d’octets de trace. L’enveloppe porte un
champ `schema_version` et une liste libre de paires clé-valeur `metadata`
pour le contexte diagnostique ; `validate_schema` rejette tout
certificat dont la version dépasse la constante
`CERTIFICATE_SCHEMA_VERSION` courante du noyau.

## Voir aussi {#see-also}

- **[Réflexion de raffinement](/fr/docs/verification/refinement-reflection)**
  — rendre les prédicats réfléchis accessibles au solveur.
- **[Routage SMT](/fr/docs/verification/smt-routing)** — comment le
  routeur de capacités choisit entre les moteurs SMT disponibles.
- **[Contrats](/fr/docs/verification/contracts)** — `requires`,
  `ensures`, `invariant`.
- **[Preuves](/fr/docs/verification/proofs)** — le DSL de tactiques.
- **[Cubical & HoTT](/fr/docs/verification/cubical-hott)** — raisonnement
  équationnel supérieur.
- **[Référence → verum.toml](/fr/docs/reference/verum-toml#verify-formal-verification)**
  — schéma `[verify]` complet.
- **[Architecture → pipeline de vérification](/fr/docs/architecture/verification-pipeline)**
  — les mécanismes internes côté solveur.
- **[Architecture → noyau de confiance](/fr/docs/architecture/verification-pipeline#trusted-kernel)**
  — les chemins de vérification nommés et portables, leurs frontières de confiance,
  et les limites de couverture actuelles.
