---
sidebar_position: 12
title: "Réglage des performances"
description: "Documentation Verum : Réglage des performances."
locale: "fr"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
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

:::note{title="Options CLI sur cette page"}
Chaque option mentionnée sur cette page — `--profile`,
`--profile-obligation`, `--show-cost`, `--dump-smt`,
`--solver-protocol`, `--check-smt-formula`, `verum smt-stats` — fait
partie de la surface CLI livrée.
:::

---

## Démarrage rapide {#quick-start}

Factorisez les contrôles critiques pour la vérification dans de petites fonctions auxiliaires linéaires afin que le solveur prouve rapidement les invariants sans explosion non linéaire :

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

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
5. **Validation croisée et contrôles du noyau** — sous `Certified`,
   l'exécution de techniques de vérification orthogonales ajoute du
   temps d'exécution côté solveur ; la vérification de termes de preuve
   natifs clos (`.vproof` / `verum-native/1`) dans `verum_kernel` est
   linéaire en la taille du terme (notez que `replay_smt_cert` valide
   les champs d'enveloppe et renvoie
   `Err(KernelError.UnsupportedSmtCertificate)` plutôt que de rejouer
   des traces opaques de solveur).

Utilisez `verum verify FILE --profile-obligation` pour faire ressortir
jusqu'aux dix obligations les plus lentes, ainsi que `verum smt-stats` /
`verum smt-stats --json` pour les statistiques agrégées de routage et
par théorie.

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. Profil de coût par taxonomie de théories {#2-theory-taxonomy-cost-profile}

Sous `--solver auto`, le routeur choisit le backend le moins coûteux
pour chaque classe de théories. Budgets typiques par obligation à
travers les classes de théories :

| Théorie                    | Temps typique par obligation | Backend              | Coût d'escalade                     |
|----------------------------|------------------------------|----------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms                      | adaptateur principal | Rare ; si cela arrive, utilisez la réflexion. |
| LRA (réels linéaires)      | 5–30 ms                      | adaptateur principal | Saut non linéaire.                   |
| Bitvector (< 64 bits)      | 5–20 ms                      | adaptateur principal | Explosion de largeur à 256+.         |
| Tableaux + LIA             | 10–50 ms                     | adaptateur principal | Extensionalité ~ 200 ms.             |
| Chaînes (basiques)         | 20–200 ms                    | adaptateur chaînes   | Les chaînes quantifiées peuvent atteindre plusieurs secondes. |
| Arithmétique non linéaire  | 50–5 000 ms                  | adaptateur NLA       | Dépend fortement du degré.           |
| Quantificateurs FMF        | 100–10 000 ms                | adaptateur FMF       | Bornez les domaines ou utilisez des auxiliaires purs ; réduit souvent par 10×. |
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
terme correspondant à un motif de déclenchement, il instancie le
quantificateur sur ce terme.

Le traducteur de Verum (`PatternExtractor` interne dans `verum_smt::translate`,
exposant des enregistrements publics `TriggerDiagnostic`)
extrait automatiquement les déclencheurs à partir des corps de
quantificateurs — il n'existe pas d'attribut de déclencheur manuel dans
la syntaxe de surface. Lorsqu'un corps de quantificateur ne contient que
des opérateurs interprétés ou des lieurs non bornés imbriqués,
l'extraction automatique de déclencheurs peut soit échouer à trouver un
bon motif, soit sur-instancier jusqu'à provoquer une explosion de la
recherche de preuve.

**Diagnostic** : exécutez `verum smt-stats` (ou inspectez `per_theory`
dans `verum smt-stats --json`) pour vérifier le nombre de buts et les
temps moyens de résolution par théorie.

**Schémas de correction** :

```verum
// Préférez des domaines bornés aux quantificateurs non bornés autant que possible :
ensures forall i in 0..xs.len(). xs[i] >= 0

// Enveloppez les expressions arithmétiques interprétées dans un auxiliaire pur réfléchi afin que
// l'extraction automatique de motifs dispose d'une tête de fonction non interprétée sur laquelle
// instancier :
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// Évitez les quantificateurs non bornés imbriqués (`forall x: Int. forall y: Int. ...`) ;
// décomposez plutôt en lemmes ou par induction explicite.
```

### 4.1 Diagnostics de déclencheurs (W502 / W503 / W504) {#4-1-trigger-diagnostics-w502-w503-w504}

Verum applique une validation structurelle à chaque déclencheur de
quantificateur extrait (`verum_smt::translate::TriggerDiagnostic`). Les
déclencheurs sont vérifiés par rapport à trois défauts de forme — le même
catalogue que la littérature SMT-LIB / Simplify signale comme « le
déclencheur ne se déclenchera silencieusement jamais » :

| Code  | Défaut                                        | Correction                                               |
|-------|-----------------------------------------------|----------------------------------------------------------|
| W502  | Aucune référence à une variable liée          | Le déclencheur ne mentionne aucune variable du quantificateur — il ne se déclenche jamais. Restructurez le corps du quantificateur afin que ses sous-termes référencent les variables liées. |
| W503  | Variables liées manquantes                    | Couverture partielle — certaines variables liées ne sont pas couvertes par le motif extrait. Introduisez un prédicat auxiliaire couvrant toutes les variables liées ou scindez le quantificateur. |
| W504  | Tête interprétée                              | La tête la plus externe du déclencheur est `+` / `<=` / `=` / des combinatoires booléennes. Les solveurs SMT n'instancie jamais sur des têtes interprétées — enveloppez l'opérande dans une fonction auxiliaire pure réfléchie ou bornez le domaine. |

La validation s'exécute sans condition sur chaque déclencheur extrait —
un projet qui émet des milliers de déclencheurs détecte immédiatement
tout défaut structurel. Les diagnostics codés en W portent `tag()` +
`summary()` pour être consommés par le moteur de rendu CLI / LSP.

Exemple de l'anti-motif `W504` :

```verum
// Tête interprétée `+` : l'extraction automatique de motifs sur `x + y`
// déclenche W504 car `+` est un opérateur interprété.
ensures forall x: Int, y: Int. x + y == y + x
```

Réécriture :

```verum
// Utilisez une fonction pure réfléchie auxiliaire pour que le motif extrait
// possède une tête de fonction non interprétée (`sum(x, y)`).
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. Recettes concrètes de remédiation {#5-concrete-remediation-recipes}

### 5.1 « Le solveur a renvoyé `unknown` » {#5-1-solver-returned-unknown}

Commencez ici :

```bash
verum verify --solver portfolio --timeout 300 <target>
```

Si le résultat reste `unknown`, appliquez l'une de ces pistes :

1. Bornez les domaines des quantificateurs (`forall i in 0..n`) ou
   enveloppez les têtes interprétées dans des fonctions auxiliaires
   pures réfléchies afin que l'extraction automatique de déclencheurs
   produise des motifs propres.
2. Donnez une formulation non récursive à un prédicat récursif, ou
   laissez-le non réfléchi et énoncez sa garantie via des clauses
   `requires` / `ensures` explicites.
3. Découpez l'obligation en sous-buts à l'aide d'étapes `have` dans un
   bloc de preuve structuré.
4. Passez à `--mode thorough` (ou `@verify(thorough)`) pour une course
   de portfolio avec un délai plus long si la preuve est valide mais
   qu'un solveur unique échoue de façon heuristique.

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

Verum met en cache les résultats de vérification à plusieurs niveaux :

1. **Intra-session** : chaque exécution de `verum verify` mémorise les
   solutions aux obligations dont le hachage SMT-LIB correspond à une
   requête précédente.
2. **Inter-sessions** : passez `--cache` à `verum verify` (ou
   `--closure-cache` / `--closure-cache-root PATH` pour la mise en cache
   par hachage de fermeture par théorème en mode projet) et configurez
   le stockage et l'éviction du cache dans `verum.toml` via `[verify]`
   (`cache_dir`, `cache_max_size`, `cache_ttl`, `distributed_cache`) et
   `[verify.solver.cache]` (`max_size`, `max_size_bytes`, `ttl`,
   `statistics_driven`). Consultez [Réglage des solveurs](./solver-tuning.md)
   pour tous les paramètres du cache.

Si la réutilisation du cache est inférieure aux attentes :

- Vérifiez que les `obligation_hash` sont stables — ils dépendent de la
  canonicalisation SMT-LIB. Des identifiants instables (par ex. des
  constantes `Skolem_<n>` fraîches dans le code utilisateur) mettent le
  cache en échec.
- Confirmez que `--cache` ou `--closure-cache` est activé pour
  l'invocation et que `[verify.solver.static] enable_caching` n'est pas
  défini sur `false`.

### 6.1 Invalidation du cache {#6-1-cache-invalidation}

Les entrées du cache sont invalidées lorsque :

- la version du backend SMT change ;
- le hachage d'obligation de la formule ne correspond plus ;
- la version du noyau est incrémentée (changement de schéma) ;
- manuellement en supprimant `.verum/verify-cache` ou en exécutant
  `verum clean --all` (notez que `verum smt-stats --reset` efface
  uniquement la télémétrie de routage `smt-stats.json`, pas les
  verdicts SMT en cache).

---

## 7. Profilage d'une obligation unique {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

Si les vérifications individuelles sont rapides mais que la commande prend du temps, comparez `timings.analysis_secs` (chargement et vérification des types), `timings.preparation_secs` (préparation des preuves) et `timings.verification_secs` (vérification). Leur somme correspond à `total_time_secs`.

La durée de vérification inclut déjà les appels directs au solveur pour les contrats (`contract_solver_secs`) et les corps de fonction (`body_solver_secs`). Les deux champs figurent sous `timings`. Les ajouter au total reviendrait à compter ces durées deux fois.

Le terminal affiche jusqu’à dix lignes. `timings.obligations` contient toutes les tentatives chronométrées, y compris les échecs. `name` identifie la vérification, par exemple `sort.ensures[0]` ou `sort.body obligations`, et `secs` indique sa durée en secondes. En l’absence de mesures individuelles, le terminal affiche les totaux par fonction.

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
verum verify --dump-smt /tmp/queries src/main.vr
# … requêtes vidées sous /tmp/queries/<prefix>-<NNNNN>.smt2
#   (préfixes : z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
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
Configurez des profils nommés sous `[verify.profiles.<name>]` dans
`verum.toml` (sélectionnés via `verum verify --verify-profile <name>` ;
notez que les tables par module `[verify.modules."..."]` sont analysées
comme des entrées de manifeste prospectives et ne sont pas encore
raccordées à la répartition de vérification) :

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. Exemple pas à pas : optimiser une preuve lente {#9-worked-example-optimising-a-slow-proof}

Supposons que `verum verify src/sort.vr --profile-obligation` signale :

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**Étape 1** — videz l'obligation :

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**Étape 2** — inspectez le fichier `.smt2` vidé sous `target/dump/`.
Recherchez :

- Une profondeur de quantificateurs non bornée.
- Des définitions réfléchies — un `(declare-fun …)` plus son
  `(assert (forall …))` pour chaque prédicat atteint par le but.
- Une décomposition structurelle manquante ou des têtes de quantificateurs
  interprétées (`W504`).

**Étape 3** — remplacez le quantificateur externe non borné par une
induction paramétrée explicite sur `xs` :

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**Étape 4** — re-vérifiez cette seule fonction :

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

Inspectez la ligne de minutage mise à jour pour confirmer que
l'obligation se décharge désormais dans le budget imparti.

---

## 10. Voir aussi {#10-see-also}

- [Routage SMT](./smt-routing.md) — quel backend est choisi et pourquoi.
- [Réflexion de raffinement](./refinement-reflection.md) — quelles
  fonctions sont réfléchies, vers quoi et où s'arrête le fragment.
- [Flux CLI](./cli-workflow.md) §6–7 — commandes `smt-stats` /
  `smt-info`.
- [Contre-exemples](./counterexamples.md) — lorsqu'une preuve *échoue*
  plutôt que de ralentir.
