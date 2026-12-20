---
sidebar_position: 12
title: "Réglage des performances"
description: "Documentation Verum : Réglage des performances."
locale: "fr"
canonicalId: "verification/performance"
canonicalSha256: "70191d1de16c6b49"
slug: "/fr/docs/verification/performance"
---

# Performances de vérification {#verification-performance}

> Le temps de vérification est une ressource fondamentalement
> différente du temps de compilation ou du temps d'exécution. Cette page
> est le guide de dépannage pour « ma preuve est lente » — couvrant les
> coûts par taxonomie de théories, les coûts de dépliage de réflexion,
> les déclencheurs d'instanciation de quantificateurs, la politique de
> cache et les schémas de remédiation concrets.

Si votre exécution de `verum verify` se termine en quelques secondes,
cette page n'est pas encore pour vous. Si elle prend des minutes, des
heures ou n'aboutit pas — commencez ici.

:::note
Chaque option mentionnée sur cette page — `--profile`,
`--profile-obligation`, `--show-costs`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum
smt-stats` — fait partie de la surface CLI livrée.
:::

---

## 1. Où passe le temps de vérification {#1-where-verification-time-goes}

Chaque obligation traverse cinq étapes :

1. **Émission** — construction de l'obligation au niveau IR dans
   `verum_types`. Peu coûteuse. O(taille du corps de fonction).
2. **Traduction** — IR → SMT-LIB via `verum_smt::translate`.
   Linéaire en la taille de la proposition, plus un axiome définitoire
   par fonction réfléchie atteinte par la proposition.
3. **Routage** — classification par capacité. Peu coûteuse, O(1) sur le
   mélange de théories de la formule traduite.
4. **Résolution** — le coût dominant pour la plupart des obligations.
   Non linéaire en la taille de la formule ; exponentiel dans le pire
   cas.
5. **Rejeu par le noyau** — uniquement pour la stratégie `Certified`.
   Peu coûteux ; dominé par la désérialisation du certificat et la
   consultation des étiquettes de confiance.

La commande `smt-stats --top 10` fait apparaître les obligations où la
résolution a dominé. Commencez par là.

```bash
verum smt-stats --json
```

---

## 2. Profil de coût par taxonomie de théories {#2-theory-taxonomy-cost-profile}

Sous `--solver auto`, le routeur choisit le backend le moins coûteux
pour chaque classe de théories. Coûts typiques mesurés sur une machine
de bureau exécutant la paire d'adaptateurs de solveurs standard :

| Théorie                    | Temps typique par obligation | Backend              | Coût d'escalade                     |
|----------------------------|------------------------------|----------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms                      | adaptateur principal | Rare ; si cela arrive, utilisez la réflexion. |
| LRA (réels linéaires)      | 5–30 ms                      | adaptateur principal | Saut non linéaire.                   |
| Bitvector (< 64 bits)      | 5–20 ms                      | adaptateur principal | Explosion de largeur à 256+.         |
| Tableaux + LIA             | 10–50 ms                     | adaptateur principal | Extensionalité ~ 200 ms.             |
| Chaînes (basiques)         | 20–200 ms                    | adaptateur chaînes   | Les chaînes quantifiées peuvent atteindre plusieurs secondes. |
| Arithmétique non linéaire  | 50–5 000 ms                  | adaptateur NLA       | Dépend fortement du degré.           |
| Quantificateurs FMF        | 100–10 000 ms                | adaptateur FMF       | Ajoutez des déclencheurs ; réduit souvent par 10×. |
| Mixte + quantificateurs    | 500+ ms                      | Portfolio            | Gains majeurs grâce aux indices de réflexion. |

Si votre obligation figure dans les deux premières lignes, elle est
déjà rapide. Si elle se trouve dans les deux dernières, les schémas de
remédiation de la §5 s'appliquent.

---

## 3. Ce que coûte la réflexion {#3-what-reflection-costs}

La réflexion est automatique : une fonction pure, paramétrée, à une
seule expression dont le corps appartient au fragment traduit devient
un `declare-fun` plus un axiome définitoire quantifié universellement.
Il n'y a aucun bouton de dépliage à régler, car il n'existe pas
d'encodage récursif — une fonction qui s'appelle elle-même n'est tout
simplement pas réfléchie.

Coût par fonction réfléchie :

- **Une définition.** Une égalité quantifiée que le solveur instancie
  à la demande. Négligeable isolément.
- **Ses déclarations.** Les sortes de paramètres opaques et toute
  projection de champ ou de méthode utilisée par le corps ajoutent des
  lignes `declare-sort` / `declare-fun`, dédupliquées à l'échelle du
  module.
- **Ses appelants.** Un prédicat composite est un appel, pas une
  copie : le coût de `a() && b()` est celui des deux définitions plus
  une supplémentaire, et non de leurs corps inlinés.

Ce qui devient réellement coûteux se situe du côté du but — les
quantificateurs dans le corps d'un prédicat, et l'arithmétique non
linéaire sous-jacente.

**Schémas de correction** :

1. Gardez les feuilles petites et non quantifiées. Une projection de
   champ ou une comparaison est gratuite ; un `forall` dans un corps ne
   l'est pas.
2. Lorsqu'un prédicat doit être récursif, laissez-le non réfléchi et
   énoncez ce qu'il garantit sous forme de clauses `requires` /
   `ensures` explicites. L'obligation devient visible au lieu de rester
   silencieusement non contrainte.
3. Si un but ne se clôt pas, exécutez avec `VERUM_TRACE_PROOFS=1`
   avant de régler quoi que ce soit — un but non prouvé causé par un
   prédicat qui n'a jamais été réfléchi ressemble exactement à un but
   causé par une obligation difficile, et les remèdes sont opposés.

Voir [Réflexion de raffinement](./refinement-reflection.md) pour le
fragment, les sortes et le SMT-LIB émis.

---

## 4. Coûts des déclencheurs de quantificateurs {#4-quantifier-trigger-costs}

Les quantificateurs universels (`forall x. P(x)`) constituent la
principale source d'emballement des solveurs. Les solveurs SMT les
traitent par *instanciation* : chaque fois que le solveur rencontre un
terme correspondant au motif de déclenchement, il instancie le
quantificateur sur ce terme.

Sans déclencheurs manuels, le solveur choisit des déclencheurs de façon
heuristique — et choisit souvent mal, sur-instanciant jusqu'à provoquer
une explosion de la recherche de preuve.

**Diagnostic** : `verum smt-stats --by-theory | grep quantifier`
expose le temps par quantificateur.

**Schémas de correction** :

```verum
// Mauvais : aucun indice de déclenchement ; le solveur choisit n'importe quel terme contenant `f`.
ensures forall x: Int. f(x) >= 0

// Bon : un déclencheur explicite indique au solveur de n'instancier que
// lorsqu'il voit un terme de la forme `f(?)`.
@trigger(f(x))
ensures forall x: Int. f(x) >= 0

// Également bon : un déclencheur multi-motif signifie que x doit correspondre aux DEUX
// positions avant l'instanciation.
@trigger(f(x), g(x))
ensures forall x: Int. f(x) >= g(x)

// Pire cas : quantificateur sur un quantificateur sans déclencheur.
// Le solveur abandonnera souvent avec `unknown`.
ensures forall x: Int. forall y: Int. P(x, y)
```

L'attribut `@trigger` est le levier de performance le plus déterminant
dans la vérification Verum. Maîtrisez-le.

### 4.1 Diagnostics de déclencheurs (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum applique une validation structurelle aux déclencheurs de
quantificateurs. Tant les déclencheurs extraits automatiquement que les
expressions `@trigger(…)` fournies par l'utilisateur sont vérifiés par
rapport à trois défauts de forme — le même catalogue que la littérature
SMT-LIB / Simplify signale comme « le déclencheur ne se déclenchera
silencieusement jamais » :

| Code  | Défaut                                        | Correction                                               |
|-------|-----------------------------------------------|----------------------------------------------------------|
| W502  | Aucune référence à une variable liée          | Le déclencheur ne mentionne aucune variable du quantificateur — il ne se déclenche jamais. Cela signifie généralement que la syntaxe est incorrecte ; le terme de portée externe que vous vouliez cibler n'est pas la cible du déclencheur. |
| W503  | Variables liées manquantes                    | Couverture partielle — les variables listées ne sont pas mentionnées. Le solveur ne peut pas les instancier uniquement via ce déclencheur. Ajoutez-les au motif ou fournissez un second déclencheur. |
| W504  | Tête interprétée                              | La tête la plus externe du déclencheur est `+` / `<=` / `=` / des combinatoires booléennes. Les solveurs SMT n'instancie jamais sur des têtes interprétées — le déclencheur est du code mort. Enveloppez l'opérande dans une fonction non interprétée ou supprimez entièrement le déclencheur. |

La validation s'exécute sans condition sur chaque déclencheur extrait —
un projet qui émet des milliers de déclencheurs détecte immédiatement
tout défaut structurel. Les diagnostics codés en W portent `tag()` +
`summary()` pour être consommés par le moteur de rendu CLI / LSP.

Exemple de l'anti-motif W504 :

```verum
@trigger(x + y)   // FAUX — `+` est interprété ; le déclencheur
                  // ne se déclenche jamais.
ensures forall x, y: Int. x + y == y + x
```

Réécriture :

```verum
// Utilisez une fonction réfléchie auxiliaire pour que le solveur ait
// quelque chose sur quoi instancier.
public pure fn sum(x: Int, y: Int) -> Int { x + y }

@trigger(sum(x, y))
ensures forall x, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Recettes concrètes de remédiation {#5-concrete-remediation-recipes}

### 5.1 « Le solveur a renvoyé `unknown` » {#5-1-solver-returned-unknown}

Commencez ici :

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Si le résultat reste `unknown`, appliquez l'une de ces pistes :

1. Ajoutez des attributs `@trigger` aux quantificateurs.
2. Donnez une formulation non récursive à un prédicat récursif, ou
   laissez-le non réfléchi et énoncez sa garantie via des clauses
   `requires` / `ensures` explicites.
3. Découpez l'obligation en sous-buts à l'aide d'étapes `have` dans un
   bloc de preuve structuré.
4. Passez à `--strategy thorough` (course de portfolio + délai plus
   long) si la preuve est valide mais que le solveur unique échoue de
   façon heuristique.

### 5.2 « Ma preuve est lente en CI » {#5-2-my-proof-is-slow-in-ci}

Exécutez `verum version --verbose` et `verum smt-info` des deux côtés. La
dérive de chaîne d'outils ou des budgets de vérification différents sont les
causes les plus fréquentes du symptôme « rapide en local, lent en CI ».
Épinglez la version exacte de la chaîne d'outils `verum` en CI et déclarez des
budgets explicites `[verify.profiles.ci]` dans `Verum.toml` :

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 « Le prédicat ne semble rien signifier » {#5-3-the-predicate-seems-to-mean-nothing}

Un but portant sur un prédicat qui n'a jamais été réfléchi n'est pas
difficile — il est non contraint, et il échoue exactement de la même
façon qu'une obligation véritablement ouverte. Exécutez
`VERUM_TRACE_PROOFS=1` et vérifiez d'abord les avertissements de
réflexion : une entrée ignorée nomme la feuille qui l'a fait échouer.
Régler le solveur pour un but non contraint revient à perdre du temps
sur la mauvaise couche.

### 5.4 « Désaccord du portfolio » {#5-4-portfolio-disagreement}

La stratégie `Certified` exige l'accord des deux backends. S'ils sont
en désaccord :

```bash
verum verify --mode proof <target> --compare-modes
```

Cela journalise le désaccord sans faire échouer la compilation, afin que
vous puissiez vérifier si un solveur comporte un bogue ou si l'encodage
est ambigu. Causes courantes : arithmétique non linéaire traitée
différemment par chaque adaptateur, ou fonction définie par
l'utilisateur non réfléchie dont chaque solveur laisse le symbole non
interprété à sa manière.

### 5.5 « Dépassement de délai par obligation » {#5-5-timeout-per-obligation}

Augmentez via `--timeout`. Mais vérifiez d'abord que l'obligation est
effectivement prouvable :

```bash
verum verify --solver portfolio --timeout 600
```

Si 600 secondes sur les deux backends ne suffisent pas à la clore,
l'obligation dépasse probablement le cadre SMT décidable — vous avez
besoin de structure (un bloc `proof by induction(…)`) ou d'un axiome de
cadre.

### 5.6 « J'ai modifié une ligne et maintenant 100 obligations échouent » {#5-6-i-changed-one-line-and-now-100-obligations-fail}

Quelque chose dans votre modification a invalidé un lemme ou un
invariant partagé. Utilisez :

```bash
verum verify --diff HEAD~1
```

pour afficher quelles obligations ont régressé par rapport au commit
précédent. La règle de responsabilité unique indique que vous n'avez
modifié qu'un seul invariant ; la sortie vous montre quelles 99
obligations dépendaient de celle que vous avez changée.

### 5.7 « La preuve fonctionne en local mais échoue après une mise à niveau de la stdlib » {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

Les axiomes de raffinement enregistrés automatiquement par la stdlib
changent d'une version à l'autre. Épinglez la version de la stdlib et
consultez le guide de migration pour chaque version.

---

## 6. Mise en cache {#6-caching}

Verum met en cache les résultats SMT à deux niveaux :

1. **Intra-session** : chaque exécution de `verum verify` mémorise les
   solutions aux obligations dont le hachage SMT-LIB correspond à une
   requête précédente. Activé par défaut.
2. **Inter-sessions** : `target/smt_cache/` stocke les mêmes
   correspondances d'une invocation à l'autre. Activé par défaut ;
   désactivez-le avec `[verify] cache = false`.

Le taux de succès du cache est indiqué par `smt-stats`. Un projet sain
dépasse 40 % de succès après montée en charge. Si votre taux de succès
du cache est faible :

- Vérifiez que les `obligation_hash` sont stables — ils dépendent de la
  canonicalisation SMT-LIB. Des identifiants instables (par ex. des
  constantes `Skolem_<n>` fraîches dans le code utilisateur) mettent le
  cache en échec.
- Vérifiez que vous ne passez pas `--no-cache`.

### 6.1 Invalidation du cache {#6-1-cache-invalidation}

Les entrées du cache sont invalidées lorsque :

- la version du backend SMT change ;
- le hachage d'obligation de la formule ne correspond plus ;
- la version du noyau est incrémentée (changement de schéma) ;
- manuellement via `verum smt-stats --reset`.

---

## 7. Profilage d'une obligation unique {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

La surface de ventilation par obligation :

```bash
verum verify --profile-obligation src/
```

La sortie inclut le rapport de profilage standard ainsi qu'un tableau
« Slowest obligations » trié par temps écoulé :

```text
Slowest obligations:
============================================================
  obligation                             time (ms)   share %
  ----------------------------------------------------------------
  sort.postcondition                       184.2     62.1%
  sort.loop_inv.inner                       46.7     15.7%
  sort.pre                                  22.1      7.4%
  map.get_or.pre                            12.5      4.2%
  …
  (… 17 more obligations omitted; pass --export to dump full list)
```

Lorsque le vérificateur dispose de l'instrumentation par obligation
(`VerificationReport::add_obligation_timings` renseigné), les lignes
sont étiquetées `function.obligation` — par ex. `sort.postcondition`,
`sort.loop_inv.inner`. Sinon, le rendu se replie sur des agrégats à la
granularité des fonctions (une ligne par fonction).

### 7.2 Canaux auxiliaires de débogage SMT {#7-2-smt-debugging-side-channels}

Trois variables d'environnement pilotent la sortie diagnostique
(exportées par les options CLI ou par l'utilisateur) :

| Variable d'env.        | Option CLI              | Effet                                                  |
|------------------------|-------------------------|---------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`   | `--dump-smt DIR`        | Chaque requête solveur est écrite sous `DIR/<prefix>-<NNNNN>.smt2`. |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`    | Lignes `[→]` send + `[←]` recv diffusées sur stderr.    |
| `VERUM_LSP_MODE`       | `--lsp-mode`            | Diagnostics de vérification émis en JSON délimité par des sauts de ligne sur stdout. |

Ces trois mécanismes suivent strictement le principe **ne payer que ce
que l'on utilise** : les moteurs de vérification court-circuitent les appels de
diagnostic dès la vérification de la variable d'environnement, de sorte
que la configuration CI par défaut (aucune variable d'environnement
définie) ne paie aucun surcoût observable. Tous les moteurs internes passent
par les mêmes assistants `solver_diagnostics` — un seul adaptateur IDE peut
consommer la sortie diagnostique de façon uniforme sans traitement particulier.

### 7.3 Vidages rejouables à l'identique {#7-3-round-trippable-dumps}

La sortie de `--dump-smt` est directement rejouable :

```bash
verum verify --dump-smt /tmp/queries src/
# … requêtes vidées dans /tmp/queries/query-*.smt2 …

verum verify --check-smt-formula /tmp/queries/query-00042.smt2
# sat
```

Utilisez cette boucle lorsqu'une obligation spécifique est lente et que
vous voulez itérer sur les options du solveur sans relancer tout le
pipeline Verum à chaque fois.

---

## 8. Quand « lent » est la bonne réponse {#8-when-slow-is-the-right-answer}

Certaines obligations sont intrinsèquement coûteuses. Exemples :

- **Preuves inter-strates** (un théorème de niveau physique invoquant
  un axiome de théorie des catégories d'une autre couche) : elles
  peuvent durer de 10 s à 60 s avec la stratégie `Certified`. C'est le
  coût de la validation croisée.
- **Invariants de grands états** dans les structures de données
  concurrentes — la combinaison de théories est non triviale.
- **Chaînes de raffinement** de profondeur 5 ou plus — le prédicat
  déplié transitivement devient volumineux.

La soupape de sécurité est la **rétrogradation de stratégie** : exécutez
cette obligation en stratégie `Formal` en CI (compilation rapide) et en
stratégie `Certified` uniquement sur les branches de publication.
Configurez par fichier dans `verum.toml` :

```toml
[[verify.override]]
path = "src/foundations/*"
strategy = "certified"
timeout = 600
```

---

## 9. Exemple pas à pas : optimiser une preuve lente {#9-worked-example-optimising-a-slow-proof}

Supposons que `verum verify` signale :

```
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Étape 1** — videz l'obligation :

```bash
verum verify --dump-smt target/dump --function sort_preserves_length
```

**Étape 2** — inspectez `target/dump/sort_preserves_length.smt2`.
Recherchez :

- Une profondeur de quantificateurs non bornée.
- Des définitions réfléchies — un `(declare-fun …)` plus son
  `(assert (forall …))` pour chaque prédicat atteint par le but.
- Des indices de déclenchement manquants sur les clauses `forall`.

**Étape 3** — ajoutez des déclencheurs :

```verum
@trigger(length(sort(xs)), length(xs))
theorem sort_preserves_length():
    forall xs: List<Int>. length(sort(xs)) == length(xs)
{
    proof by induction
}
```

**Étape 4** — re-vérifiez :

```bash
verum verify sort_preserves_length
```

Le temps tombe à 142 ms. Documentez les déclencheurs par un commentaire
afin que les lecteurs futurs sachent pourquoi ils sont là.

---

## 10. Voir aussi {#10-see-also}

- [Routage SMT](./smt-routing.md) — quel backend est choisi et pourquoi.
- [Réflexion de raffinement](./refinement-reflection.md) — quelles
  fonctions sont réfléchies, vers quoi et où s'arrête le fragment.
- [Flux CLI](./cli-workflow.md) §6–7 — commandes `smt-stats` /
  `smt-info`.
- [Contre-exemples](./counterexamples.md) — lorsqu'une preuve *échoue*
  plutôt que de ralentir.
