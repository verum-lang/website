---
sidebar_position: 12
title: Différentiel à trois noyaux
description: "Porte de concordance à N voies sur la batterie canonique de 24 certificats : Emplacement A (proof_checker bidirectionnel + WHNF), Emplacement B (proof_checker_nbe normalisation par évaluation), Emplacement C (vérificateur piloté par manifeste kernel_v0). Deux algorithmes de vérification de termes et une enveloppe de politique sur le vérificateur direct sont comparés certificat par certificat ; tout désaccord fait échouer l’audit."
locale: "fr"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "60e4adbfc1c0e050"
slug: "/fr/docs/architecture/three-kernel-differential"
---

# Différentiel à trois noyaux {#three-kernel-differential}

> Statut : porte CI critique. La batterie canonique de 24 certificats est
> exécutée à travers les trois emplacements de vérification enregistrés en
> processus à chaque version ; tout désaccord de verdict par paire fait
> échouer l’audit.

## 1. Pourquoi cette porte existe {#1-why-this-gate-exists}

L’audit du schéma du noyau inventorie 38 règles. Le rejeu externe vérifie le
sous-ensemble encodé par chaque prouveur sélectionné. [Vérification par prouveur externe](./external-prover-verification.md)

La porte différentielle du vérificateur Lean contrôle **les verdicts du noyau
à l’exécution par rapport à une réimplémentation Lean indépendante
inter-langages**
([vérificateur différentiel Lean](./differential-lean-checker.md)).

Aucune de ces deux portes ne vérifie la question suivante :

> *Les multiples implémentations en processus du noyau sont-elles cohérentes
> entre elles ?*

La base de confiance ([`proof_checker.rs`](./trusted-kernel.md)) effectue une
vérification de typage bidirectionnelle avec substitution explicite + WHNF.
Le registre contient également deux emplacements de vérification :

* **`proof_checker_nbe.rs`** — Normalisation par évaluation (NbE).
  Évaluation sémantique à base de fermetures + réification indexée par niveau.
  Algorithme différent ; même relation entrée/sortie.
* **Vérificateur de manifeste `kernel_v0`** — s’ancre sur le verdict structurel
  de la base de confiance, puis exécute des contrôles **orthogonaux** de
  méta-correction : chaque règle `kernel_v0` doit être exempte d’anomalies
  d’audit, l’empreinte de méta-correction doit tenir dans
  `ZFC + 2 strongly-inaccessibles`, et chaque intrinsèque strict par règle doit
  être distribué positivement via le registre canonique.

L’Emplacement B peut révéler des défauts de vérification de termes dans
l’Emplacement A parce que son algorithme d’évaluation diffère. L’Emplacement C
appelle l’Emplacement A puis ajoute des contrôles de politique ; il partage donc
tout verdict de terme issu de cet appel. La concordance entre les trois
emplacements ne constitue donc pas trois dérivations indépendantes. Les
algorithmes de termes partagent également la syntaxe et les utilitaires de
niveaux d’univers.

Voir [§4](#4-bug-class-this-gate-is-designed-to-catch) pour la classe de
bogues représentative que cette conception met en évidence.

## 2. Les trois noyaux {#2-the-three-kernels}

| Emplacement | Algorithme |
|-------------|------------|
| **A** | Vérification de typage bidirectionnelle avec substitution explicite + WHNF (`proof_checker.rs`). La base de confiance. |
| **B** | Normalisation par évaluation avec fermetures + réification indexée par niveau (`proof_checker_nbe.rs`). Structurellement distinct de l’Emplacement A. |
| **C** | Vérificateur de méta-correction piloté par manifeste (`kernel_v0`). S’ancre sur le verdict structurel de l’Emplacement A, puis parcourt le registre des règles d’amorçage en vérifiant la propreté d’audit + l’empreinte de méta-correction + la distribution d’intrinsèques stricts. |

Le `KernelRegistry` par défaut enregistre les trois. Un nouvel emplacement
doit spécifier son calcul, ses dépendances de confiance et son comportement de
complétion avant de pouvoir rejoindre la comparaison de manière significative.

## 3. La batterie canonique {#3-the-canonical-battery}

Une unique bibliothèque de 24 certificats — le registre de la batterie
canonique — sert de source de vérité pour **chaque** audit différentiel du
noyau. Tant cette porte que `--differential-lean-checker` la consomment ; la
première l’exécute via les emplacements A / B / C, la seconde via le noyau
Rust + l’exécutable Lean ReferenceChecker. Une seule batterie, deux portes,
une couverture complémentaire.

La batterie couvre :

| Section | Identifiants de certificat | Règles du noyau exercées |
|---------|---------------------------|--------------------------|
| Formation d’univers | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + limite supérieure de la tour d’univers |
| Recherche de variable | `var0-empty-ctx-fails` | T-Var (négatif) |
| Identité | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| Identité polymorphe | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (profondeur 2) |
| Formation Pi | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| Application | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| Limite de débordement d’univers | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | Rejet de `Universe(u32::MAX)` + issue de secours au sommet de la tour |
| Validation du type revendiqué | `defect-4-claimed-is-value` | `claimed_type` doit lui-même être un type |
| Fonction constante | `const-fn` | T-Lam-Intro profondeur 2 |
| Lieur profond | `deep-var` | T-Var profondeur 3 |
| η-rédex | `eta-via-id-application` | T-Conv via η |
| Incompatibilité de types | `id-claimed-as-universe` | T-Conv (négatif) |

Total : 24 certificats. L’ajout d’une nouvelle entrée épingle une régression
pour chaque noyau — le certificat passe automatiquement par les emplacements
A / B / C et par le Lean ReferenceChecker.

## 4. Classe de bogues que cette porte vise à détecter {#4-bug-class-this-gate-is-designed-to-catch}

Le schéma différentiel détecte les bogues algorithmiques visibles uniquement
lorsque deux noyaux structurellement différents sont en désaccord sur une même
entrée. Deux cas représentatifs détectés par la porte :

1. **Débordement d’univers au sommet de la tour.** Le noyau NbE
   (Emplacement B) acceptait `Universe(u32::MAX) : Universe(0)` parce que sa
   branche `Term::Universe(n)` utilisait une arithmétique naïve `n + 1`, qui
   bouclait à 0 dans les builds release — tandis que le noyau bidirectionnel
   (Emplacement A) rejetait correctement. Les deux noyaux passent désormais par
   `Level::checked_succ`, renvoyant `None` (→ `UniverseOverflow`) lorsque le
   porteur concret atteint `u32::MAX`. Les porteurs symboliques
   (`Var`/`Succ`/`Max`) sont non bornés, si bien que le débordement est
   impossible par construction.

2. **Application sur une tête non-fonction.** Le noyau NbE acceptait
   `App(Universe(MAX-1), x) ≡ Universe(MAX-1)` parce que le repli de
   `apply_value` abandonnait silencieusement l’application. L’Emplacement A
   rejetait via `NotAFunction` ; l’effondrement silencieux de l’Emplacement B
   donnait une fausse acceptation. Corrigé en introduisant
   `Neutral::NStuck(Box<Value>)` : les têtes non-fonctions s’enveloppent en
   `NApp(NStuck(f), x)` de sorte que `def_eq` voie structurellement
   l’application et n’égale jamais `App(stuck, x)` au `stuck` nu. La même
   garde enveloppe désormais `Fst`/`Snd` et `J(_, _, scrutinee)` sur des
   scrutateurs non canoniques.

Dans les deux cas, le bogue aurait été livré silencieusement dans le build
release de NbE. La porte différentielle les a détectés dès la première
exécution sur la batterie canonique ; les deux cas limites sont désormais
épinglés par des tests de régression et des invariants de fuzzing de
propriétés.

## 5. Exécution locale {#5-running-locally}

```bash
# Par défaut — exécute les trois noyaux et affiche la matrice de verdicts par certificat.
verum audit --differential-kernel

# Sortie JSON pour exploitation automatisée. Le rapport est écrit dans
# target/audit-reports/differential-kernel.json.
verum audit --differential-kernel --format json
```

Aucune dépendance externe — les trois noyaux sont en Rust en processus.
S’exécute en ~5 ms sur la batterie canonique.

## 6. Intégration dans la CI {#6-wiring-in-ci}

Fait partie de `verum audit --bundle` (l’audit chapeau).

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

Mode d’échec en CI : le rapport énumère chaque certificat en désaccord en
indiquant quels noyaux l’ont accepté ou rejeté. Investigation de débogage :

1. Lire le `term` et le `claimed_type` du certificat depuis la batterie côté
   noyau (le registre de la batterie canonique).
2. Exécuter pas à pas les noyaux en désaccord de façon indépendante. Chaque
   noyau possède son propre point d’entrée `verify` ; repérer l’étape de
   réduction défaillante.
3. Le noyau qui produit le *mauvais* verdict selon les règles de typage
   (`docs/research/proof-tree-formalization.md`) contient le bogue.

## 7. Maintenance {#7-maintenance}

Lors de l’**ajout d’un certificat** à la batterie canonique :

1. Ajouter un `CanonicalCert::accept(id, term, claimed_type)` (ou
   `::reject(...)`) au registre de la batterie canonique. Chaque certificat
   porte son résultat attendu via le champ `expected_outcome: bool`, il n’y a
   donc pas de table de verdicts parallèle à maintenir synchronisée.
2. Exécuter `verum audit --differential-kernel` et
   `verum audit --differential-lean-checker`. Les deux portes doivent atteindre
   un accord unanime, ET les tests de sanité par noyau doivent concorder avec
   `cert.expected_outcome`, avant toute fusion.

Lors de la **découverte d’un désaccord entre noyaux** :

1. Examiner le rapport pour identifier *quel* emplacement est en désaccord.
2. Recouper le verdict de l’Emplacement A avec les règles de typage —
   l’Emplacement A est la base de confiance, il devrait donc avoir raison à
   moins que les règles de typage elles-mêmes n’aient changé.
3. Corriger l’emplacement fautif. Documenter le défaut dans le registre
   d’audit (`docs/architecture/verum-kernel-audit.md` — non encore rédigé).
4. Confirmer que le désaccord redevient unanime.

## 8. Références croisées {#8-cross-references}

- [Noyau de confiance](./trusted-kernel.md) — Emplacement A.
- [Vérificateur différentiel Lean](./differential-lean-checker.md) — le
  complément inter-langages (noyau de la base de confiance ↔ Lean
  ReferenceChecker sur la même batterie canonique).
- Pour la couverture par backend des schémas de règles exportés, voir
  [Vérification par prouveur externe](./external-prover-verification.md).
- [Surface CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — table complète des options d’audit.
