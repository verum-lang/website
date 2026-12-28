---
sidebar_position: 11
title: "Attestation de génération de code — compilation vérifiée de style CompCert"
description: "Attestation de décharge par le noyau passe par passe pour les six passes de génération de code, suivant les statuts Discharged, DischargedByFramework, AdmittedWithIou et NotYetAttested."
slug: "/fr/docs/verification/codegen-attestation"
locale: "fr"
canonicalId: "verification/codegen-attestation"
canonicalSha256: "9aa1cb8f725cb000"
---

# Attestation de génération de code — compilation vérifiée de style CompCert {#codegen-attestation-compcert-style-verified-compilation}

Une preuve de `theorem T` n'est correcte que dans la mesure où le
*compilateur* qui a produit le binaire exécutable est correct. Le pipeline
de vérification de Verum fait passer les preuves par `verum_kernel` ; le
pipeline de génération de code (VBC → LLVM → code machine) les fait
passer par six passes canoniques. L'**attestation de génération de code**
est la surface d'audit qui suit, *passe par passe*, si l'invariant de
préservation sémantique de la passe est déchargé par le noyau, admis
avec une reconnaissance de dette (IOU) publiée, ou non attesté
(`NotYetAttested`).

La discipline reflète **CompCert** (Leroy 2009), qui attache passe par
passe des *théorèmes de simulation* prouvant que chaque phase du
compilateur préserve le comportement observable. Le manifeste
d'attestation de Verum dans `verum_kernel::codegen_attestation` consigne
pour chaque passe l'invariant, l'obligation de preuve et le statut de
décharge, afin que les passes puissent progresser individuellement
d'une IOU admise vers des preuves de cadre citées ou des preuves
déchargées par le noyau.

Cette page documente les six identifiants de passe, les quatre statuts
d'attestation, l'enregistrement `PassAttestation` et son schéma JSON,
ainsi que la porte d'audit.

## Démarrage rapide {#quick-start}

Modélisez le statut d'attestation par passe enregistré à travers les passes canoniques de génération de code de Verum :

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. Les six passes canoniques de génération de code {#1-the-six-canonical-codegen-passes}

Le pipeline de génération de code AOT de Verum traverse six passes
canoniques :

```text
   bytecode VBC
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / IR VBC → IR LLVM
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  invariant générique de regalloc
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  allocateur linéaire
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  forme finale de l'IR LLVM
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  frontière boîte noire LLVM
   └──────────────────────────┘
        ↓
   binaire natif
```

Chaque entrée de `CodegenPassId` porte un *invariant de simulation*
affirmant que la passe préserve le comportement observable, associé à une
intrinsèque de décharge noyau nommée `kernel_<pass_tag>_preserves_semantics`
et à un module de citation sous `core/verify/codegen_soundness/<pass_tag>.vr`.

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
| `AdmittedWithIou`       | `{ iou }` — l'identifiant de l'obligation nommée mais non résolue. | Lacune explicitement admise ; non propre pour l'audit. |
| `NotYetAttested`        | —            | Aucune attestation enregistrée ; digne de confiance par revue de code uniquement. |

| Statut | Propre pour l'audit | Signification |
|--------|:-------------------:|---------------|
| `Discharged` | Oui | La passe porte une preuve de simulation *déchargée par le noyau*. L'obligation de preuve associée a été mécanisée et re-vérifiée à travers la base de confiance. |
| `DischargedByFramework` | Oui | L'IOU de la passe est **résolue** par une preuve amont validée dans un cadre enregistré (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). Le triplet de citation `(lemma_path, framework, citation)` épingle un artefact amont précis qu'un auditeur peut vérifier indépendamment. **Acceptable au niveau L4.** |
| `AdmittedWithIou { iou }` | Non | La passe est admise avec une IOU de propriété structurelle *nommée mais non résolue*. La charge utile `iou` nomme le lemme manquant — explicite quant à la lacune, et non acceptable au niveau L4 sans citation amont épinglée ou preuve noyau. |
| `NotYetAttested` | Non | La passe n'a *aucune* attestation — digne de confiance par revue de code uniquement. |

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

Chaque passe de `verum_kernel::codegen_attestation::manifest()` porte
`AdmittedWithIou` avec une IOU bibliographique concrète (CompCert §5.2,
Beringer-Stark 2002 §3, George-Appel 1996 §6, Poletto-Sarkar 1999 §3,
Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012 §4–5 et Wang-Wilke-Leroy
POPL 2020 §6) ainsi qu'une déclaration correspondante dans
`core/verify/codegen_soundness/<tag>.vr`. La promotion vers
`DischargedByFramework` exige d'épingler chaque citation amont sous la
forme d'un triplet structuré `(lemma_path, framework, citation)`.

Pour un exemple concret d'entrées `DischargedByFramework`, le manifeste
`kernel_v0` enregistre ses six règles déchargées par cadre — `K-Pi-Form`,
`K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta` et `K-Sub` — avec des
citations `mathlib4` / `lean4_stdlib`. Voir [kernel_v0](./kernel-v0.md) §7.

## 3. L'enregistrement PassAttestation {#3-the-passattestation-record}

Chaque entrée de `verum_kernel::codegen_attestation::manifest()` est un
`PassAttestation` portant quatre champs (`kernel_intrinsic` étant dérivé
via `pass.kernel_intrinsic_name()` et inclus dans le rapport d'audit JSON) :

| Champ                | Rôle |
|----------------------|------|
| `pass`               | Identifiant `CodegenPassId` de la passe de génération de code attestée (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant` | Énoncé en une ligne du comportement observable préservé par la passe. |
| `proof_obligation`   | Théorème de simulation concret ou obligation de frontière requise pour décharger l'invariant. |
| `status`             | Le statut d'attestation (`AttestationStatus`, alias de `DischargeStatus`). |

`proof_obligation` formule mot pour mot l'objectif de simulation formel
dans le rapport d'audit :

- **Abaissement VBC** : pour tout terme AST bien typé `e` et tout contexte
  d'évaluation `K`, `K[e] ⇓ v` si et seulement si `lower(K)[lower(e)] ⇓ lower(v)`
  dans la sémantique opérationnelle VBC.
- **Construction SSA** : pour chaque site `alloca` `a` élevé en une valeur
  SSA `v`, les chargements dominés par le stockage définissant `a` s'évaluent
  en `store(v)` après `mem2reg`.
- **Allocation de registres** : la couverture des plages/intervalles de vie
  de chaque registre virtuel concorde avec le flot de données d'entrée en
  chaque point du programme.

Les invariants et les obligations figurent mot pour mot dans la sortie
d'audit afin que les auditeurs puissent les inspecter directement sans
traduction.

## 4. La porte d'audit — `verum audit --codegen-attestation` {#4-the-audit-gate-verum-audit-codegen-attestation}

`verum audit --codegen-attestation` lit
`verum_kernel::codegen_attestation::manifest()`, vérifie par recoupement
que chaque entrée non en attente dispose à la fois d'un fichier de citation
`core/verify/codegen_soundness/<tag>.vr` correspondant et d'un répartiteur
intrinsèque enregistré `kernel_<tag>_preserves_semantics`, affiche un
résumé texte ou JSON (`--format plain|json`) et écrit
`target/audit-reports/codegen-attestation.json` (`schema_version: 2`) :

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

Le rapport JSON enregistre `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`,
`dispatchers_missing`, `cross_check_passed`, ainsi que le tableau complet
par passe (`pass`, `display_name`, `kernel_intrinsic`,
`semantic_invariant`, `proof_obligation`, `status`, `iou`). Des citations
`.vr` manquantes ou des répartiteurs noyau manquants font échouer le
recoupement.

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
                ┌───────────────────────────────────────────────┐
                │  Discharged            → preuve noyau         │
                │  DischargedByFramework → preuve citée         │
                │  AdmittedWithIou       → IOU nommée           │
                │  NotYetAttested        → revue seule          │
                └───────────────────────────────────────────────┘
                │
                ▼
   binaire exécutable satisfaisant opérationnellement T
```

Un binaire est entièrement vérifié si et seulement si *chaque* passe
décharge son obligation. Sinon, la chronique d'audit consigne
explicitement la lacune — quelles passes sont déchargées, lesquelles
délèguent à des cadres cités, lesquelles portent des IOU et lesquelles
reposent sur une simple revue — de sorte que la frontière de confiance
reste énumérable.

## 6. Pourquoi cela compte en pratique {#6-why-this-matters-in-practice}

Sans attestation de génération de code, l'écart « le noyau a admis `T`
mais LLVM pourrait mal le compiler » reste invisible dans la chronique
d'audit. Un bogue dans (disons) la construction SSA produirait
silencieusement un binaire qui viole `T` alors même que `verum verify`
rapporte un succès.

CompCert a démontré que cet écart peut être suivi et comblé passe par passe
pour un compilateur C réaliste. Verum applique la même discipline
d'attestation passe par passe au pipeline VBC → LLVM → code machine.

Le rôle de la porte d'audit est une comptabilité explicite de la frontière
de confiance : les auditeurs qui lisent la chronique d'un binaire compilé
par Verum voient quelles passes disposent de preuves déchargées, lesquelles
portent des IOU nommées et lesquelles reposent sur une revue de code.

## 7. Portes d'audit de mécanisation associées {#7-the-mechanisation-roadmap}

Le suivi de la mécanisation par domaine réside dans
`verum_kernel::mechanisation_roadmap` et `verum_kernel::codegen_attestation`,
et est exposé via trois indicateurs d'audit :

- `verum audit --htt-roadmap` — tableau de couverture de mécanisation de
  la théorie des ∞-topos (Higher Topos Theory) de Lurie (`Mechanised`,
  `Partial`, `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — tableau de couverture de mécanisation des
  catégories localement présentables d'Adámek-Rosický.
- `verum audit --codegen-attestation` — suivi d'attestation passe par passe
  de la génération de code (cette porte).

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
  catalogue complet des portes d'audit.
- [Architecture → génération de code](../architecture/codegen.md) — le
  pipeline de génération de code au niveau implémentation.
- [Architecture → bytecode VBC](../architecture/vbc-bytecode.md) —
  l'entrée de `VbcLowering`.
