---
sidebar_position: 11
title: "Attestation de génération de code — compilation vérifiée de style CompCert"
description: "Attestation de décharge par le noyau passe par passe pour les 6 passes de génération de code. Feuille de route à parité CompCert avec statut explicite Discharged / AdmittedWithIou / NotYetAttested."
slug: "/fr/docs/verification/codegen-attestation"
locale: "fr"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "1535ea9687f9b639"
---

# Attestation de génération de code — compilation vérifiée de style CompCert {#codegen-attestation-compcert-style-verified-compilation}

Une preuve de `theorem T` n'est correcte que dans la mesure où le
*compilateur* qui a produit le binaire exécutable est correct. Le pipeline
de vérification de Verum fait passer les preuves par `verum_kernel` ; le
pipeline de génération de code (VBC → LLVM → code machine) les fait
passer par six passes canoniques. L'**attestation de génération de code**
est la surface d'audit qui suit, *passe par passe*, si l'invariant de
préservation sémantique de la passe est déchargé par le noyau, admis
avec une reconnaissance de dette (IOU) publiée, ou pas encore attesté.

La discipline reflète **CompCert** (Leroy 2009) — l'effort fondateur de
compilation vérifiée qui fournit, passe par passe, des *théorèmes de
simulation* prouvant que chaque phase du compilateur préserve le
comportement observable. La base V0 de Verum est « digne de confiance
par revue de code uniquement » ; le travail de décharge s'étale sur
plusieurs années, les entrées basculant individuellement à mesure que les
preuves côté noyau atterrissent.

Cette page documente les six identifiants de passe, les statuts
d'attestation, le format du manifeste et la porte d'audit.

## 1. Les six passes canoniques de génération de code {#1-the-six-canonical-codegen-passes}

Le pipeline de génération de code AOT de Verum s'exécute dans cet
ordre :

```text
   bytecode VBC
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  IR VBC → IR LLVM
   └─[2]──────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  RegisterAllocation      │  invariant générique de regalloc
   └─[5]──────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  LinearScanRegalloc      │  allocateur par défaut
   └──────────────────────────┘
        ↓
   ┌─[7]──────────────────────┐
   │  LlvmEmission            │  forme finale de l'IR LLVM
   └──────────────────────────┘
        ↓
   ┌─[8]──────────────────────┐
   │  MachineCodeEmission     │  frontière boîte noire LLVM
   └──────────────────────────┘
        ↓
   binaire natif
```

Six entrées dans `CodegenPassId` (les septième et huitième étiquettes
ci-dessus sont des artefacts de double numérotation — le catalogue
canonique en compte six). L'*invariant de simulation* de chaque passe est
« cette passe préserve le comportement observable » ; chaque invariant
possède une intrinsèque de décharge par le noyau nommée
`kernel_<pass_tag>_preserves_semantics`.

| Passe | Étiquette | Implémentation | Intrinsèque noyau |
|-------|-----------|----------------|-------------------|
| Abaissement VBC | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| Construction SSA | `ssa_construction` | LLVM `mem2reg` (délégué) | `kernel_ssa_construction_preserves_semantics` |
| Allocation de registres | `register_allocation` | invariant générique | `kernel_register_allocation_preserves_semantics` |
| Allocation linéaire | `linear_scan_regalloc` | l'allocateur par défaut | `kernel_linear_scan_regalloc_preserves_semantics` |
| Émission d'IR LLVM | `llvm_emission` | queue du pipeline AOT | `kernel_llvm_emission_preserves_semantics` |
| Émission de code machine | `machine_code_emission` | moteur LLVM (boîte noire) | `kernel_machine_code_emission_preserves_semantics` |

La frontière `MachineCodeEmission` est la *transition de confiance* —
au-delà de ce point, le travail s'effectue à l'intérieur de LLVM, qui se
trouve hors de la base de confiance (TCB) de Verum. L'attestation à
cette passe est donc un *marqueur de frontière* (dont la charge utile
indique « nous faisons confiance à LLVM à ce stade ») plutôt qu'une
preuve de décharge interne.

## 2. Les quatre statuts d'attestation {#2-the-four-attestation-statuses}

`AttestationStatus` est un alias de type pour l'énumération canonique
[`DischargeStatus`](./trusted-kernel.md) partagée avec le manifeste
`kernel_v0`. Source unique de vérité à travers tous les manifestes Verum
qui suivent la décharge de correction.

`DischargeStatus` comporte quatre constructeurs :

| Statut                  | Charge utile | Signification |
|-------------------------|--------------|---------------|
| `Discharged`            | —            | Prouvé en interne par le noyau. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — p. ex. `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Résolu par un cadre amont enregistré. |
| `AdmittedWithIou`       | `{ iou }` — l'identifiant de l'obligation nommée mais non résolue. | Lacune honnêtement admise ; pas encore propre pour l'audit. |
| `NotYetAttested`        | —            | Aucune attestation enregistrée ; digne de confiance par revue de code uniquement. |

| Statut | Propre pour l'audit | Signification |
|--------|:-------------------:|---------------|
| `Discharged` | ✓ | La passe porte une preuve de simulation *déchargée par le noyau*. L'obligation de preuve associée a été mécanisée et re-vérifiée à travers la base de confiance. |
| `DischargedByFramework` | ✓ | L'IOU de la passe est **résolue** par une preuve amont validée dans un cadre enregistré (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). Le triplet de citation `(lemma_path, framework, citation)` épingle un artefact amont précis qu'un auditeur peut vérifier indépendamment. **Acceptable au niveau L4.** |
| `AdmittedWithIou { iou }` | ✗ | La passe est admise avec une IOU de propriété structurelle *nommée mais non résolue*. La charge utile `iou` nomme le lemme manquant — honnête quant à la lacune, mais *pas encore* acceptable au niveau L4 faute de citation amont épinglée. |
| `NotYetAttested` | ✗ | La passe n'a *aucune* attestation — digne de confiance par revue de code uniquement. Base antérieure à l'attestation. |

### 2.1 Le cycle de vie de décharge {#2-1-the-discharge-lifecycle}

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (aucune preuve)    (IOU nommée mais    (résolue par une preuve    (prouvé,
                       non résolue)        amont citée)               vérifié par le noyau)
   confiance par      lacune honnête      délégation de confiance    porteur de charge
   revue de code      avec lemme manquant acceptable L4              parité CompCert
```

Chaque transition réduit d'un niveau la surface d'extension de
confiance. Le prédicat `is_audit_clean()` renvoie vrai pour les deux
états les plus à droite ; tous deux sont acceptables au niveau L4 pour le
verdict *propre* de la porte d'audit.

Surface actuelle des passes de génération de code : chaque passe est à
`AdmittedWithIou` avec des IOU concrètes (CompCert §5.2 / Beringer-Stark
2002 §3 / George-Appel 1996 §6 / Poletto-Sarkar 1999 §3 /
Mössenböck-Pfeiffer 2002 §4 / Vellvm POPL 2012 §5 / Wang-Wilke-Leroy
POPL 2020 §6). La promotion vers `DischargedByFramework` exige
d'épingler chaque citation amont sous forme de triplet structuré — c'est
la prochaine phase du chantier de parité CompCert.

(Pour un exemple concret de promotion : le manifeste `kernel_v0` a déjà
promu l'ensemble de ses 6 règles `AdmittedWithIou` — K-Pi-Form,
K-Lam-Intro, K-App-Elim, K-Beta, K-Eta, K-Sub — vers
`DischargedByFramework` avec des citations `mathlib4` / `lean4_stdlib`.
Voir [kernel_v0](./kernel-v0.md) §7.)

## 3. L'enregistrement PassAttestation {#3-the-passattestation-record}

L'enregistrement complet par passe :

Un `PassAttestation` porte quatre champs :

| Champ               | Rôle |
|---------------------|------|
| `pass_id`           | Identifiant de la passe de génération de code attestée. |
| `status`            | Le statut d'attestation (l'alias pour `DischargeStatus` défini ci-dessus). |
| `proof_obligation`  | L'invariant sémantique que la passe s'engage à préserver. |
| `kernel_intrinsic`  | Nom de l'intrinsèque noyau qui décharge l'obligation. |

`proof_obligation` est l'*invariant sémantique* auquel la passe
s'engage. Exemples :

- Abaissement VBC : « la trace d'observation externe de l'IR abaissée
  concorde avec la trace d'observation externe de l'IR VBC, modulo des
  différences triviales d'ABI (ajustement de convention d'appel,
  disposition du cadre de pile). »
- Construction SSA : « pour toute variable `v`, les lectures de style
  définition-atteignante de la forme SSA concordent avec les chargements
  pré-SSA. »
- Allocation de registres : « pour tout point de programme et toute
  observation, la valeur observée sous l'allocation est la valeur
  qu'observerait l'IR non allouée. »

Les obligations figurent *mot pour mot* dans le rapport d'audit — les
auditeurs les lisent directement sans traduction.

## 4. La porte d'audit — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

```text
$ verum audit --codegen-attestation
        --> Codegen attestation · CompCert-parity tracker

  pass                       status
  ────────────────────────   ─────────────────
  VBC Lowering               not_yet_attested
  SSA Construction           not_yet_attested
  Register Allocation        not_yet_attested
  Linear-Scan Regalloc       not_yet_attested
  LLVM IR Emission           not_yet_attested
  Machine-Code Emission      not_yet_attested

  6 / 6 passes — 0 discharged, 0 admitted_with_iou, 6 not_yet_attested
  V0 baseline; CompCert-parity progression in flight.

  output: target/audit-reports/codegen-attestation.json
```

Le rapport JSON contient le `PassAttestation` complet pour chaque
passe, avec les charges utiles `iou` le cas échéant. Le JSON est doté
d'une version de schéma pour l'archivage.

## 5. Le diagramme de délégation de confiance {#5-the-trust-delegation-diagram}

La couche d'attestation de génération de code se situe *entre* la preuve
côté noyau de `theorem T` et le binaire en cours d'exécution :

```text
   theorem T ─[ re-vérification noyau ]─────► preuve admise
                                                  │
                                                  │ l'utilisateur invoque verum build
                                                  ▼
   bytecode VBC du programme de T
                │
                │  six passes de génération de code, chacune portant
                │  une attestation de préservation sémantique
                ▼
                ┌──────────────────────────────────────┐
                │  Passes Discharged    → prouvées     │
                │  AdmittedWithIou      → IOU nommée   │
                │  NotYetAttested       → revue seule  │
                └──────────────────────────────────────┘
                │
                ▼
   binaire exécutable satisfaisant opérationnellement T
```

Un binaire est entièrement vérifié si et seulement si *chaque* passe
décharge son obligation. D'ici là, la chronique d'audit consigne
explicitement la lacune — quelles passes sont déchargées, lesquelles
portent des IOU, lesquelles reposent sur une simple revue. La frontière de
confiance est énumérable.

## 6. Pourquoi cela compte en pratique {#6-why-this-matters-in-practice}

Sans attestation de génération de code, l'écart « le noyau a admis T
mais LLVM pourrait mal le compiler » reste invisible dans la chronique
d'audit. Un bogue dans (disons) la construction SSA produirait
silencieusement un binaire qui viole T alors même que `verum verify`
rapporte un succès.

CompCert a prouvé que cet écart peut être comblé pour un véritable
compilateur C. Verum mène le même projet pour le pipeline VBC → LLVM →
code machine.

Le rôle de la porte d'audit est *l'honnêteté sur l'état courant* : les
auditeurs qui lisent la chronique d'un binaire compilé par Verum voient
exactement quelles passes disposent de preuves déchargées et lesquelles
reposent sur une confiance par revue de code.

## 7. La feuille de route de mécanisation {#7-the-mechanisation-roadmap}

La feuille de route complète est suivie dans le module
`mechanisation_roadmap` et exposée par :

- `verum audit --htt-roadmap` — feuille de route de mécanisation Lurie
  HTT.
- `verum audit --ar-roadmap` — feuille de route de mécanisation
  Arnold-Stability.
- `verum audit --codegen-attestation` — la feuille de route des passes
  de génération de code (cette porte).

Ensemble, les trois portes de feuille de route couvrent l'intégralité de
la trajectoire de « parité de compilation vérifiée » de Verum.

## 8. Références croisées {#8-cross-references}

- [Noyau de confiance](./trusted-kernel.md) — la couche de décharge
  noyau sur laquelle s'appuie l'attestation de génération de code.
- [Architecture à trois noyaux](./two-kernel-architecture.md) — la
  vérification différentielle sur le noyau.
- [Tour de réflexion](./reflection-tower.md) — la couche de
  méta-correction.
- [Portes de correction](./soundness-gates.md) — la formalisation au
  niveau des prédicats.
- [Protocole d'audit](../architecture-types/audit-protocol.md) — le
  catalogue complet d'environ 45 portes.
- [Architecture → génération de code](../architecture/codegen.md) — le
  pipeline de génération de code au niveau implémentation.
- [Architecture → bytecode VBC](../architecture/vbc-bytecode.md) —
  l'entrée de `VbcLowering`.
