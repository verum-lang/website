---
sidebar_position: 12
title: "Différentiel à trois noyaux"
description: "Porte d’accord N-voies sur la batterie canonique de 24 certificats : Emplacement A (proof_checker bidirectionnel + WHNF), Emplacement B (proof_checker_nbe Normalisation par Évaluation), Emplacement C (vérificateur piloté par manifeste kernel_v0). Deux algorithmes de vérification de termes et un enrobeur de politique sur vérificateur direct sont comparés certificat par certificat ; tout désaccord fait échouer l’audit."
locale: "fr"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "de39b92c1c53c450"
slug: "/fr/docs/architecture/three-kernel-differential"
---

# Différentiel à trois noyaux {#three-kernel-differential}

> Statut : porte CI porteuse. La batterie canonique de 24 certificats est
> exécutée à travers les trois emplacements de vérification enregistrés en
> processus à chaque version ; tout désaccord de verdict par paires fait
> échouer l’audit.

## Démarrage rapide {#quick-start}

Vérifiez une identité arithmétique distributive simple que les trois noyaux différentiels contrôlent uniformément :

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. Pourquoi cette porte existe {#1-why-this-gate-exists}

L’audit du schéma du noyau inventorie 38 règles. Le rejeu externe vérifie le
sous-ensemble encodé par chaque prouveur sélectionné. [Vérification par prouveur externe](./external-prover-verification.md)

La porte différentielle du vérificateur Lean contrôle **les verdicts du noyau à
l’exécution par rapport à une réimplémentation Lean indépendante inter-langages**
([differential-lean-checker](./differential-lean-checker.md)).

Aucune de ces deux portes ne répond à la question suivante :

> *Les multiples implémentations en processus du noyau sont-elles cohérentes
> les unes avec les autres ?*

La base de confiance (`crates/verum_proof/src/proof_checker.rs`, réexportée
par `verum_kernel`, voir [Frontières de confiance du noyau](./trusted-kernel.md))
effectue une vérification de type bidirectionnelle avec substitution explicite
+ WHNF. Le registre contient également deux emplacements de vérification :

* **`proof_checker_nbe.rs`** (`crates/verum_proof/src/proof_checker_nbe.rs`) —
  Normalisation par Évaluation. Évaluation sémantique à base de fermetures +
  citation indexée par niveau. Algorithme différent ; même relation
  entrée/sortie.
* **Vérificateur de manifeste `kernel_v0`** — s’ancre sur le verdict structurel
  de la base de confiance, puis effectue des contrôles **orthogonaux** de
  méta-correction : chaque règle `kernel_v0` doit être exempte d’anomalies
  d’audit, l’empreinte de méta-correction doit tenir dans
  `ZFC + 2 strongly-inaccessibles`, et chaque intrinsèque stricte par règle
  doit être distribuée positivement via le registre canonique.

L’Emplacement B peut révéler des défauts de vérification de termes dans
l’Emplacement A parce que son algorithme d’évaluation diffère. L’Emplacement C
appelle l’Emplacement A puis ajoute des contrôles de politique ; il partage
tout verdict sur les termes issu de cet appel. L’accord entre les trois
emplacements n’équivaut donc pas à trois dérivations indépendantes. Les
algorithmes de termes partagent également la syntaxe et les utilitaires de
niveaux d’univers.

Voir [§4](#4-bug-class-this-gate-is-designed-to-catch) pour la classe de bogues
représentative que cette conception met au jour.

## 2. Les trois noyaux {#2-the-three-kernels}

| Emplacement | Algorithme |
|-------------|------------|
| **A** | Vérification de type bidirectionnelle avec substitution explicite + WHNF (`proof_checker.rs`). La base de confiance. |
| **B** | Normalisation par Évaluation avec fermetures + citation indexée par niveau (`proof_checker_nbe.rs`). Structurellement distinct de l’Emplacement A. |
| **C** | Vérificateur de méta-correction piloté par manifeste (`kernel_v0`). S’ancre sur le verdict structurel de l’Emplacement A, puis parcourt le registre des règles d’amorçage en affirmant la propreté d’audit + l’empreinte de méta-correction + la distribution d’intrinsèques strictes. |

Le `KernelRegistry` par défaut enregistre les trois. Un nouvel emplacement
doit spécifier son calcul, ses dépendances de confiance et son comportement de
complétion avant de pouvoir rejoindre valablement la comparaison.

## 3. La batterie canonique {#3-the-canonical-battery}

Une unique bibliothèque de 24 certificats — le registre de la batterie
canonique — constitue la source de vérité pour **chaque** audit différentiel
de noyaux. Cette porte et `--differential-lean-checker` la consomment tous
deux ; la première l’exécute à travers les Emplacements A / B / C, la seconde
à travers le noyau Rust + l’exécutable Lean ReferenceChecker. Une seule
batterie, deux portes, une couverture complémentaire.

La batterie couvre :

| Section | Identifiants de certificats | Règles du noyau exercées |
|---------|-----------------------------|--------------------------|
| Formation d’univers | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + borne supérieure de la tour d’univers |
| Recherche de variable | `var0-empty-ctx-fails` | T-Var (négatif) |
| Identité | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| Identité polymorphe | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (profondeur 2) |
| Formation Pi | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| Application | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| Limite de dépassement d’univers | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | Rejet de `Universe(u32::MAX)` + issue de secours au sommet de la tour |
| Validation du type revendiqué | `defect-4-claimed-is-value` | `claimed_type` doit lui-même être un type |
| Fonction constante | `const-fn` | T-Lam-Intro profondeur 2 |
| Lieur profond | `deep-var` | T-Var profondeur 3 |
| η-rédex | `eta-via-id-application` | T-Conv via η |
| Incompatibilité de type | `id-claimed-as-universe` | T-Conv (négatif) |

Total : 24 certificats. L’ajout d’une nouvelle entrée fige une régression pour
chaque noyau — le certificat passe automatiquement par les Emplacements A / B / C
et par le Lean ReferenceChecker.

## 4. Classe de bogues que cette porte est conçue pour détecter {#4-bug-class-this-gate-is-designed-to-catch}

Le motif différentiel détecte les bogues algorithmiques visibles uniquement
lorsque deux noyaux structurellement différents sont en désaccord sur la même
entrée. Deux cas représentatifs détectés par la porte :

1. **Dépassement d’univers au sommet de la tour.** Le noyau NbE (Emplacement B)
   acceptait `Universe(u32::MAX) : Universe(0)` parce que sa branche
   `Term::Universe(n)` utilisait une arithmétique naïve `n + 1`, qui bouclait
   à 0 en compilation release — tandis que le noyau bidirectionnel
   (Emplacement A) rejetait correctement. Les deux noyaux passent désormais par
   `Level::checked_succ`, qui renvoie `None` (→ `UniverseOverflow`) lorsque le
   porteur concret atteint `u32::MAX`. Les porteurs symboliques
   (`Var`/`Succ`/`Max`) sont non bornés, rendant le dépassement impossible par
   construction.

2. **Application (`App`) sur une tête non-fonction.** Le noyau NbE acceptait
   `App(Universe(MAX-1), x) ≡ Universe(MAX-1)` parce que le repli de
   `apply_value` abandonnait silencieusement l’application. L’Emplacement A
   rejetait via `NotAFunction` ; l’effondrement silencieux de l’Emplacement B
   donnait une fausse acceptation. Corrigé en introduisant
   `Neutral::NStuck(Box<Value>)` : les têtes non-fonctions sont enveloppées en
   `NApp(NStuck(f), x)` afin que `def_eq` voie l’application structurellement
   et n’égalise jamais `App(stuck, x)` avec `stuck` nu. Le même garde-fou
   enveloppe désormais `Fst`/`Snd` et `J(_, _, scrutinee)` sur les scrutandes
   non canoniques.

Dans les deux cas, le bogue aurait été livré silencieusement dans la
compilation release de NbE. La porte différentielle les a interceptés dès la
première exécution sur la batterie canonique ; les deux cas limites sont
désormais figés par des tests de régression + des invariants de fuzzing de
propriétés.

## 5. Exécution locale {#5-running-locally}

```bash
# Par défaut — exécute les trois noyaux, affiche la matrice des verdicts par certificat.
verum audit --differential-kernel

# Sortie JSON pour exploitation automatique. Rapport écrit dans
# target/audit-reports/differential-kernel.json.
verum audit --differential-kernel --format json
```

Aucune dépendance externe — les trois noyaux s’exécutent en processus en Rust.

## 6. Intégration dans la CI {#6-wiring-in-ci}

Fait partie de `verum audit --bundle` (l’audit global).

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

Mode d’échec CI : le rapport énumère chaque certificat en désaccord en
indiquant quels noyaux ont accepté ou rejeté. Enquête de débogage :

1. Lisez `term` et `claimed_type` du certificat dans
   `crates/verum_kernel/src/canonical_battery.rs`.
2. Exécutez pas à pas les noyaux en désaccord de manière indépendante. Chaque
   noyau possède son propre point d’entrée `verify` ; repérez l’étape de
   réduction défaillante.
3. Le noyau qui produit le *mauvais* verdict selon les règles de typage dans
   `crates/verum_kernel/src/proof_tree.rs` et
   `crates/verum_proof/src/proof_checker.rs` est celui qui contient le bogue.

## 7. Maintenance {#7-maintenance}

Lors de **l’ajout d’un certificat** à la batterie canonique :

1. Ajoutez un `CanonicalCert::accept(id, term, claimed_type)` (ou
   `::reject(...)`) à `canonical_battery()` dans
   `crates/verum_kernel/src/canonical_battery.rs`. Chaque certificat porte son
   résultat attendu via le champ `expected_outcome: ReplayOutcome`
   (`ReplayOutcome::Accepted`, `ReplayOutcome::Rejected`, etc.), il n’y a donc
   pas de table de verdicts parallèle à maintenir synchronisée.
2. Exécutez `verum audit --differential-kernel` et
   `verum audit --differential-lean-checker`. Les deux portes doivent parvenir
   à un accord unanime, et les tests de cohérence par noyau doivent s’accorder
   avec `cert.expected_outcome`, avant toute fusion.

Lorsque **vous constatez un désaccord entre noyaux** :

1. Inspectez le rapport pour voir *quel* emplacement est en désaccord.
2. Recoupez le verdict de l’Emplacement A avec les règles de typage —
   l’Emplacement A est la base de confiance, il devrait donc avoir raison à
   moins que les règles de typage elles-mêmes n’aient changé.
3. Corrigez l’emplacement défaillant et documentez la classe de défaut dans les
   commentaires de la batterie canonique et dans les tests unitaires du noyau.
4. Confirmez que le désaccord redevient unanime.

## 8. Références croisées {#8-cross-references}

- [Noyau de confiance](./trusted-kernel.md) — Emplacement A.
- [Vérificateur différentiel Lean](./differential-lean-checker.md) — le
  complément inter-langages (noyau de base de confiance ↔ Lean
  ReferenceChecker sur la même batterie canonique).
- Pour la couverture par backend des schémas de règles exportés, voir
  [Vérification par prouveur externe](./external-prover-verification.md).
- [Surface CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tableau complet des options d’audit.
