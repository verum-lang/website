---
sidebar_position: 3
title: "Routage SMT"
description: "Documentation Verum : Routage SMT."
locale: "fr"
canonicalId: "verification/smt-routing"
canonicalSha256: "287184286f30d7a5"
slug: "/fr/docs/verification/smt-routing"
---

# Routage SMT {#smt-routing}

La couche de vérification de Verum répartit chaque obligation via un
**routeur de capacités** qui classe l’obligation par théorie et choisit un
dorsal approprié. Cette page documente la politique de routage.

:::note{title="Détail d’implémentation vs contrat du langage"}
Le langage lui-même ne prend **aucun engagement envers un dorsal de
vérification spécifique**. La version actuelle regroupe plusieurs dorsaux SMT
derrière le routeur parce que cette combinaison couvre les théories dont la
couche de vérification de Verum a besoin. Partout où un profil de dorsal
spécifique est nommé ci-dessous, traitez-le comme une note sur
l’implémentation actuelle — c’est le contrat du routeur qui est porteur. Une
révision future pourra remplacer entièrement les solveurs sous-jacents par un
vérificateur natif Verum ; le contrat au-dessus de cette page ne change pas.
:::

## Pourquoi plus d’un dorsal {#why-more-than-one-backend}

Aucune procédure de décision unique n’est optimale sur chaque théorie.
Empiriquement, les théories se regroupent en profils de capacités, et le
routeur classe les obligations dans l’un de ces profils avant la répartition :

| Théorie                                   | Profil de capacité |
|-------------------------------------------|--------------------|
| Arithmétique linéaire entière (LIA)       | `arith-core` |
| Vecteurs de bits                          | `bv` |
| Tableaux                                  | `array` |
| Quantificateurs (généraux, style MBQI)    | `quantifier-mbqi` |
| Chaînes                                   | `strings` |
| Arithmétique réelle non linéaire          | `nlra` |
| Recherche de modèles finis                | `fmf` |
| Synthèse (SyGuS)                          | `synthesis` |
| Raisonnement abductif                     | `abduction` |
| Optimisation (MaxSMT)                     | `optimisation` |
| Interpolation                             | `interpolation` |

Le **routeur de capacités** de Verum classe chaque obligation selon les
théories qu’elle utilise et la répartit vers un dorsal dont le profil les
couvre.

## Comment demander le routage {#how-you-request-routing}

Vous ne sélectionnez pas les dorsaux directement. Le routeur de capacités
choisit le dorsal en fonction du mélange de théories de l’obligation ; vous
choisissez la *stratégie* (l’effort à consacrer). Les stratégies qui touchent
à la couche SMT :

### `@verify(formal)` — un seul dorsal via le routeur (par défaut) {#verify-formal-single-backend-via-the-router-default}

Le routeur inspecte chaque obligation. Les obligations qui mêlent les théories
classiques (LIA + vecteurs de bits + tableaux) empruntent le chemin
`arith-core` ; les obligations impliquant des chaînes, de l’arithmétique non
linéaire ou de la recherche de modèles finis empruntent les chemins
`strings`/`nlra`/`fmf`. Les obligations mixtes vont vers le profil qui couvre
toutes les théories impliquées.

### `@verify(fast)` — un seul dorsal, délai serré {#verify-fast-single-backend-tight-timeout}

Même décision du routeur, mais le dorsal reçoit 30 % du délai de base et les
techniques coûteuses (portefeuille, extraction de preuves) sont ignorées. Les
obligations qui ne sont pas résolues rapidement reviennent avec `unknown` et
basculent vers une vérification à l’exécution.

### `@verify(thorough)` / `@verify(reliable)` — portefeuille {#verify-thorough-verify-reliable-portfolio}

Chaque obligation est répartie vers **plusieurs dorsaux** plus une recherche de
preuve par tactiques, le tout en parallèle. Le premier `unsat` l’emporte :

- Les deux `unsat` : acceptée.
- Les deux `sat` avec contre-exemples concordants : rejetée avec le contre-exemple.
- `unsat` de l’un, `sat` de l’autre : **désaccord entre dorsaux** — le but est
  signalé et exige une revue manuelle (très rare).
- Dépassements de délai : gérés selon la politique `[verify]`.

Multiplicateur de délai : 2× la base. Recommandé pour le code critique pour la
sûreté.

### `@verify(certified)` — portefeuille plus validation croisée orthogonale {#verify-certified-portfolio-plus-orthogonal-cross-validation}

Exécute `thorough` et revérifie en plus la preuve résultante avec une
technique orthogonale. Un désaccord constitue une erreur bloquante de
compilation. Le terme de preuve résultant est embarqué dans l’archive VBC en
tant que certificat exportable (Coq / Lean / Dedukti / Metamath).
Multiplicateur de délai : 3×.

### `@verify(synthesize)` — synthèse {#verify-synthesize-synthesis}

Traite l’obligation comme un *problème de synthèse* — étant donné une
spécification, le vérificateur doit générer un terme qui la satisfait plutôt
que d’en vérifier un fourni. Le routeur répartit vers un dorsal dont le profil
de capacité couvre la surface de synthèse. L’obligation doit porter au moins
une déclaration `synth-fun` (via `@synth_fun` ou une construction explicite de
`SyGuSProblem`) ; les requêtes de synthèse sans signature de fonction cible
sont rejetées avec une erreur claire plutôt que d’être silencieusement routées
via la satisfiabilité. Utilisé pour la génération d’invariants, le remplissage
de trous et l’écriture de tactiques.
Multiplicateur de délai : 5×.

## Classification {#classification}

Le routeur de capacités classe chaque obligation en parcourant son AST :

1. Parcourir l’AST de l’obligation.
2. Étiqueter chaque nœud avec sa théorie :
   - arithmétique (LIA / NIA)
   - vecteur de bits
   - tableau
   - chaîne
   - séquence
   - type algébrique de données (*datatype*)
   - quantificateur
3. Calculer l’union des théories.
4. Consulter `(ensemble-de-théories, préférence) → profil de dorsal` dans la
   table des capacités.

Les statistiques des décisions finales de routage sont émises avec
`--report smt` :

```
profile                obligations   avg-ms   p95-ms   cache-hit
arith-core                   3,281      12       48     88.2%
strings + nlra                  502     34      120     76.1%
portfolio                        47     56      210     50.0%
```

## Repli {#fallback}

Verum traite les dorsaux secondaires non comme un « second choix », mais comme
un **portefeuille complémentaire de procédures de décision**. Différents
dorsaux ont des forces disjointes : lorsque l’un retourne `unknown` sur une
obligation, un autre a une chance substantielle de la décider (mesurée sur la
suite de vérification de la bibliothèque standard), et inversement. Le repli
est automatique et transparent — les utilisateurs ne sélectionnent jamais les
dorsaux manuellement.

### Deux niveaux de routage {#two-levels-of-routing}

**Niveau 1 — routeur de capacités de premier niveau.** Inspecte le mélange de
théories de l’obligation et choisit à l’avance le profil de dorsal *préféré*.
C’est ce qu’utilise `@verify(formal)` : un dorsal par obligation, décidé par
classification des théories (voir table ci-dessus).

**Niveau 2 — repli de décharge sur le chemin de preuve.** Se déclenche à
l’intérieur du pipeline de preuve de théorèmes (`proof by auto`,
`proof by smt`, répartition SMT au niveau des tactiques). Le pipeline soumet
d’abord le but au dorsal primaire. Sur `Unknown`, le repli soumet à nouveau la
*même obligation* à un dorsal complémentaire doté d’une procédure de décision
différente. Résultats :

- `Unsat` de n’importe quel dorsal → le but est valide ; le terme de preuve
  enregistre quel dorsal l’a décidé.
- `Sat` → contre-exemple, rejet.
- Tous `Unknown` → `SmtTimeout`, passe à la tactique suivante ou rapporte
  comme non prouvé.

Les consommateurs de certificats (`verum audit --framework-axioms`, rejeu LCF,
export Coq/Lean) voient l’étiquette du dorsal sur chaque terme `SmtProof` afin
de savoir sur la sûreté de quelle procédure de décision ils s’appuient.

### Déclencheurs de repli {#fallback-triggers}

```
primaire Unknown        →  dorsal complémentaire (même obligation, nouveau contexte)
complémentaire Tmo      →  primaire (symétrique — plus rare en pratique)
```

Configurable via `verum.toml` :

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## Mise en cache {#caching}

Chaque obligation possède une empreinte SMT-LIB. Les résultats de preuve (en
ignorant la provenance) sont mis en cache entre les compilations. Le cache :

- est par projet (`target/smt-cache/`) ;
- survit aux mises à niveau de dorsal si le SMT-LIB de l’obligation est identique ;
- est invalidé lorsque les versions des dorsaux changent d’une manière qui
  pourrait altérer la sémantique (théories corrigées, nouvelles procédures de
  décision).

Inspecter :

```bash
$ verum smt-stats
$ verum smt-stats --reset      # forcer une revérification complète
```

## Télémétrie {#telemetry}

Lorsque `VERUM_SMT_TELEMETRY=1` est défini, le compilateur journalise chaque
décision de routage dans `.verum/telemetry/routing.jsonl` :

```json
{"obligation": "binary_search/invariant#3", "theories": ["lia"], "routed": "arith-core", "ms": 8}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "strings", "ms": 72}
```

Utilisé par l’équipe Verum pour régler le routeur ; anonymisé lorsqu’il est
soumis comme retour.

## Écrire des obligations favorables au solveur {#writing-solver-friendly-obligations}

- **Évitez les quantificateurs non bornés** lorsque c’est possible.
  `forall i: Int. P(i)` est un dernier recours ;
  `forall i in 0..n. P(i)` suffit généralement.
- **Gardez la non-linéarité locale**. `a * b * c` convient ;
  `(a * b * c) / (d * e * f)` invite à la lenteur.
- **Préférez les prédicats nommés** (via la réflexion) aux formules
  enligneées — le vérificateur peut réutiliser des fragments de preuve.

## Limitations {#limitations}

- Les mises à niveau des dorsaux sont testées sur toute la suite de conformité
  VCS, mais le comportement des dorsaux n’est pas reproductible au bit près
  d’une version à l’autre.
- Le routeur est réglé sur un ensemble de bancs d’essai ; des charges de
  travail inhabituelles peuvent subir un routage sous-optimal. Montez la
  stratégie en gamme (`@verify(thorough)`) plutôt que de forcer un dorsal — le
  routeur choisit toujours correctement si on lui laisse assez de temps.

## Le routeur, le noyau et la TCB {#the-router-the-kernel-and-the-tcb}

Le routeur de capacités choisit *vers quel* dorsal répartir ; il ne décide pas
*s’il faut* faire confiance au résultat. Chaque succès SMT produit un
`SmtCertificate` — une trace de preuve neutre vis-à-vis du dorsal, normalisée
par la couche d’extraction de preuves. La fonction `replay_smt_cert` du noyau
reconstruit un témoin `CoreTerm` à partir du certificat, et cette
reconstruction s’exécute à l’intérieur du noyau de confiance.

C’est pourquoi chaque dorsal vers lequel le routeur répartit vit **en dehors**
de la base de confiance de Verum. Un bogue dans un dorsal routé ayant produit
un `unsat` erroné échoue au rejeu du noyau ; il ne peut pas accepter un faux
théorème. Voir
**[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel)**
pour la garantie structurelle complète.

## La surface de décision `SolverChoice` {#the-solverchoice-decision-surface}

Le verdict du routeur est une valeur typée `SolverChoice`. Les variantes
couvrent chaque issue de répartition :

| Variante | Quand le routeur la choisit |
|---|---|
| `Primary { confidence, reason }` | l’obligation correspond à un profil qu’un unique dorsal primaire traite efficacement (par ex. LIA, vecteurs de bits, tableaux, MaxSMT, interpolation) |
| `Complementary { confidence, reason }` | chaînes, FMF, synthèse, raisonnement abductif, non-linéaire avec quantificateurs — des profils où un dorsal complémentaire est préféré |
| `Portfolio { timeout_ms, tie_breaker }` | les deux dorsaux lancés en parallèle, le premier `unsat` l’emporte ; `tie_breaker` départage les retours simultanés |
| `CrossValidate { strictness, ... }` | `@verify(reliable)` et `@verify(certified)` — les deux dorsaux doivent s’accorder indépendamment, `strictness` contrôle le degré d’exigence |

Le champ `confidence` est un scalaire dans `[0.0, 1.0]` exposé dans
`verum smt-stats --explain` afin que les utilisateurs voient pourquoi le
routeur a pris cette décision. `reason` est une explication lisible en texte
libre qui est transmise à la chronique d’audit.

`TieBreaker` et `CrossValidationStrictness` sont énumérés dans la sortie de
`--explain` ; la porte d’audit `verum smt-stats --routing-protocol` énumère
les décomptes de répartition par variante de `SolverChoice`.

## Dorsaux spécialisés au-delà du vivier généraliste {#specialised-backends-beyond-the-general-purpose-pool}

Trois dorsaux supplémentaires sont enregistrés :

| Dorsal | Rôle |
|---|---|
| `dependent_backend` | obligations Π/Σ que la couche SMT générale ne peut pas décharger directement |
| `exhaustiveness_backend` | preuves d’exhaustivité de filtrage par motif |
| `refinement_backend` | vérifications de subsomption des types de raffinement |

Le routeur classe chaque obligation dans le dorsal *le plus étroit* capable de
la décider ; les dorsaux généralistes plus larges servent de repli lorsque les
dorsaux spécialisés rejettent. Cela maintient les chemins spécialisés rapides
rapides et ne rend le chemin général lent que lorsque c’est nécessaire.

## Répartiteurs spécifiques au domaine {#domain-specific-dispatchers}

Au-delà des dorsaux généralistes, Verum livre des *répartiteurs* ciblés — un
par concept du langage Verum disposant d’une procédure de décision au niveau
de la vérification. Chaque répartiteur réutilise l’infrastructure existante du
routeur de capacités (aucune nouvelle surface FFI) et produit un résultat
structuré que le vérificateur projette sur un niveau de diagnostic.

| Répartiteur | Rôle |
|---|---|
| `count_o_dispatch` | OWL 2 `count_o_unbounded` → Recherche de modèles finis lorsque le type de raffinement englobant porte une borne de cardinalité. Voir [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity). |
| `count_o_recognizer` | Pré-passe parcourant l’AST invoquée depuis `RefinementVerifier::verify_refinement`. Détecte la forme conjonctive canonique `count_o_unbounded`, construit un `CountOQuery` et route via le répartiteur ci-dessus — rendant le cadre étendu porteur plutôt qu’autonome. |

L’exemple `count_o_dispatch` illustre ce schéma :

1. La vérification de raffinement côté Verum rencontre
   `count_o_unbounded(None, P)` dans un contexte tel que
   `{x : Int | x ≤ K ∧ x = count_o(_, P)}`.
2. Le répartiteur construit un `CountOQuery` (corps du prédicat en SMT-LIB,
   nom de la sorte d’individus, borne de cardinalité).
3. Un indicateur du routeur de capacités signale « recherche de modèles finis
   requise », routant la requête vers un dorsal dont le profil couvre FMF.
4. Le répartiteur émet un `FmfQuery` sur une sorte non interprétée de
   cardinalité ≤ K, appelle le dorsal FMF et extrait le décompte du modèle
   découvert.
5. Le `CountOResult` à 4 variantes (`Decided` / `BoundExceeded` /
   `Unsupported` / `Timeout`) est projeté sur promotion en erreur / repli
   silencieux / échec souple selon le niveau de diagnostic.

En mode bouchon (le dorsal FMF n’étant pas lié), le répartiteur retourne
`Unsupported` et le repli V1 `Maybe.None` de l’appelant s’exécute — gardant
la voie de compilation ouverte sans dépendance dure envers un solveur externe
spécifique.

## Voir aussi {#see-also}

- **[Vérification graduelle](/fr/docs/verification/gradual-verification)**
  — la surface à 13 stratégies et l’architecture de répartition à deux couches.
- **[Réflexion des raffinements](/fr/docs/verification/refinement-reflection)**
  — comment les prédicats réfléchis étendent le vocabulaire du vérificateur
  sans élargir la TCB.
- **[Axiomes de cadre](/fr/docs/verification/framework-axioms)** —
  postulats explicites (Lurie HTT, Connes, Petz, ...) pour les résultats
  qu’aucun dorsal SMT ne peut décharger.
- **[Architecture → intégration SMT](/fr/docs/architecture/smt-integration)**
  — la gestion interne des obligations par le compilateur.
- **[Architecture → noyau de confiance](/fr/docs/architecture/trusted-kernel)**
  — comment le rejeu de `SmtCertificate` maintient chaque dorsal SMT en dehors
  de la TCB.
