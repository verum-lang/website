---
sidebar_position: 14
title: "Surface à double audience"
description: "Chaque artefact ATS-V est restitué simultanément pour deux audiences : ergonomie concise côté développeur et surface JSON exhaustive lisible par machine côté auditeur."
slug: "/fr/docs/architecture-types/dual-audience"
locale: "fr"
canonicalId: "architecture-types/dual-audience"
canonicalSha256: "ae6f1fd3082d99af"
---

# Surface à double audience {#dual-audience-surface}

ATS-V s’adresse à deux audiences ayant des besoins matériellement différents :

- **Les développeurs** — veulent une syntaxe concise et ergonomique, un retour
  en une ligne, une itération rapide. Ils lisent et écrivent du code
  des centaines de fois par jour.
- **Les auditeurs** — veulent du JSON exhaustif et lisible par machine,
  des affirmations énumérables dotées d’identifiants stables, des rapports de
  qualité archivistique. Ils examinent le même code lors des jalons de validation
  à des semaines ou des mois d’intervalle.

Une surface d’annotation unique qui répondrait aux deux besoins serait
soit trop verbeuse pour l’usage quotidien, soit trop succincte pour la validation.
ATS-V résout cette asymétrie en restituant *chaque artefact pour les deux
audiences à partir de la même source*. Cette page documente cette
discipline.

## 1. Deux vues d’une même Shape {#1-two-views-of-the-same-shape}

Un cog déclare sa `Shape` une seule fois. La chaîne d’outils restitue la
`Shape` ainsi que sa surface de capacités inférées selon deux vues :

### 1.1 Vue développeur — la source {#1-1-developer-view-the-source}

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

L’annotation est ce que le développeur lit pendant l’édition. Chaque
champ est nommé, les valeurs par défaut sont implicites pour les champs
optionnels omis, et le mode strict vérifie la présence de la clôture CVE
ainsi que des déclarations CVE-AH.

### 1.2 Vue auditeur — le JSON {#1-2-auditor-view-the-json}

Projection JSON normalisée illustrative de la même `Shape` compilée
(le contrat JSON réel de requête de capacités sur fichier unique est émis
par `verum arch query --at FILE --json` et documenté dans le
[contrat de requête ATS-V-2](./ats-v2-direction.md#what-ships-today)) :

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

Le JSON est ce que l’auditeur consomme. Chaque champ est explicite,
chaque valeur par défaut est matérialisée, et chaque variante porte ses
métadonnées associées (rang, glyphe, étiquette stable).

## 2. Deux vues d’un même diagnostic {#2-two-views-of-the-same-diagnostic}

Les rendus illustratifs suivants montrent les informations qu’un diagnostic de
capacité doit préserver. La requête de capacité lisible par machine actuelle
est documentée dans [le contrat de requête](./ats-v2-direction.md#what-ships-today).

### 2.1 Vue développeur — le message {#2-1-developer-view-the-message}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

Compact, pointé sur l’emplacement exact, accompagné d’une piste de
remédiation et d’un lien de documentation stable. Le développeur le
corrige en quelques secondes.

### 2.2 Vue auditeur — le JSON {#2-2-auditor-view-the-json}

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

Chaque champ est énumérable. Les auditeurs peuvent filtrer par code, par cog
ou par phase, calculer des deltas entre révisions et archiver le JSON
comme enregistrement permanent.

## 3. Deux vues d’une même porte d’audit {#3-two-views-of-the-same-audit-gate}

`verum audit --bundle` produit les deux vues simultanément (utilisez
`--format json` pour imprimer directement sur stdout la charge utile JSON
du bundle).

### 3.1 Vue développeur — le résumé {#3-1-developer-view-the-summary}

```text
Required gate executions completed. No bound proof evidence is asserted.
```

Une ligne de résumé unique accompagnée des lignes de réussite/échec par
porte pour la description de la PR.

### 3.2 Vue auditeur — le bundle {#3-2-auditor-view-the-bundle}

`verum audit --bundle` écrit `bundle.json` et invoque les exécuteurs de
portes sous-jacents dans `target/audit-reports/` :

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # le reçu d'exécution agrégé
```

Les drapeaux d’audit autonomes (tels que `--arch-coverage`,
`--framework-axioms`, `--kernel-rules`, `--kernel-recheck` et
`--kernel-soundness`, qui émet les fichiers de schéma Coq et Lean dans
`kernel-soundness/`) écrivent des rapports supplémentaires dans le même
répertoire lorsqu’ils sont invoqués directement.

Le bundle transporte les reçus d’exécution courants, identifiés par exécution
et par porte. Les fichiers par porte sont des diagnostics distincts ; le bundle
ne les interprète pas comme des preuves attestées car ils ne disposent pas
d’une liaison exacte entrée/exécution. Son champ `l4_load_bearing` vaut
`false`. Voir le [protocole d’audit](./audit-protocol.md) pour la frontière
de confiance.

## 4. La discipline — une source, deux rendus {#4-the-discipline-one-source-two-renderings}

Trois principes rendent la surface à double audience opérationnelle :

1. **Une seule source de vérité.** Les deux vues sont calculées à partir de la
   *même* `Shape` compilée et des mêmes résumés d’inférence résolus par
   lignes. Il n’existe pas de « format développeur » et de « format auditeur »
   parallèles susceptibles de dériver.
2. **Des codes stables.** Chaque diagnostic, chaque `Lifecycle`, chaque
   capacité et chaque anti-patron porte un code RFC stable ou une étiquette
   de variante (`ATS-V-AP-001` .. `ATS-V-AP-046`). Les codes survivent aux
   réécritures de prose ; l’outillage s’appuie sur eux comme identifiants
   permanents.
3. **Du JSON versionné par schéma.** Chaque rapport lisible par machine
   comporte un champ `schema_version` (ou un contrat en ajout seul, comme
   dans `verum arch query --at <FILE> --json`). Les évolutions de schéma sont
   explicitement versionnées plutôt que de rompre silencieusement les
   consommateurs en aval.

Résultat : les développeurs lisent un texte concis, les auditeurs lisent du
JSON structuré, et les deux vues décrivent le *même* artefact sous-jacent.

## 5. Les moteurs de rendu {#5-the-renderers}

Le compilateur et la CLI exposent les deux surfaces d’audience au-dessus des
mêmes types du noyau (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation` et
`verum_compiler::arch_query::ArchQueryReport`) :

- **Surface texte / développeur** — diagnostics du compilateur émis par
  `phase_ats_v`, graphies `Display` canoniques des capacités (qui se
  réinjectent directement dans `@arch_module(...)`), et sortie
  `--format plain` de `verum arch check` / `catalog` / `explain`
  et `verum audit` (`verum arch query --at FILE` affiche du texte brut
  par défaut et utilise `--json`, et non `--format`, pour la sortie JSON).
- **Surface JSON / auditeur** — `--format json` sur `verum audit` ainsi que
  `verum arch check` / `catalog` / `explain`, et
  `verum arch query --at FILE --json`.

Les deux sont des projections pures sur la `Shape` compilée, les lignes
inférées et les structures de violation. Il n’y a aucun état mutable partagé
de rendu : un ajustement de mise en forme dans la sortie texte ne peut pas
altérer le schéma JSON, et inversement.

## 6. Modèles d’intégration CI {#6-ci-integration-patterns}

Deux modèles d’intégration CI recommandés exploitant la double surface :

### 6.1 La description de PR reçoit la vue développeur {#6-1-pr-description-gets-the-developer-view}

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

La description de la PR reçoit la ligne de résumé ainsi que les verdicts par
porte. Les relecteurs voient le verdict en un coup d’œil.

### 6.2 La chronique d’audit reçoit la vue auditeur {#6-2-audit-chronicle-gets-the-auditor-view}

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

Le JSON structuré est archivé à chaque commit. La chronique d’audit
forme un registre chronologique des verdicts du projet ; les auditeurs
comparent les révisions pour voir comment les affirmations du projet ont évolué.

## 7. Pourquoi pas un format unique ? {#7-why-not-a-single-format}

Un réflexe de conception naturel : *« pourquoi pas un format unique avec des
drapeaux de verbosité optionnels ? »* Deux raisons :

- **Des consommateurs différents.** Un drapeau `--verbose` sur la sortie
  développeur produirait toujours du texte ; les auditeurs veulent du JSON. Un
  drapeau `--format json` sur la sortie JSON ne satisferait pas les
  développeurs ; le JSON est trop verbeux pour des diagnostics en ligne.
- **Des garanties de stabilité différentes.** Le format texte est
  optimisé pour la lisibilité humaine et peut être reformaté d’une version à
  l’autre (typographie, couleurs, style des pointeurs d’emplacement). Le format
  JSON est *verrouillé par schéma* — les champs sont versionnés ou en ajout
  seul et ne peuvent être ni supprimés ni renommés sans incrémenter la
  version du schéma.

Les deux formats sont intentionnellement distincts *dans leurs garanties de
stabilité*. La vue développeur évolue librement ; la vue auditeur
n’évolue qu’avec un versionnement explicite de schéma.

## 7.5. La frontière de la zone CVE {#7-5-the-cve-zone-boundary}

La surface à double audience mécanise le **contour articulable
transmissible** de chaque artefact. Tout artefact de connaissance
possède une part qui survit au transfert entre exécutants sans perte
d’identité (la **zone CVE**) et une part qui n’advient que dans le travail
d’un maître individuel et n’est pas transmissible par instruction (**hors zone
CVE**) ; voir
[CVE — zone CVE vs hors zone CVE](./cve/overview.md#cve-zone)
pour la distinction canonique.

| | Zone CVE | Hors zone CVE |
|---|----------|---------------|
| **Substrat** | `AnalyticDecompositional` (par défaut) ; plus le contour articulable de `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` | La surface non articulable de ces substrats — goût esthétique, style idiosyncrasique, décisions uniques dans des situations inédites |
| **Ce qu’ATS-V audite** | Discipline des capacités, cycle de vie, clôture CVE, finalité déclarée, substrat déclaré, ancrage déclaré | Rien — ces aspects sont légitimes mais hors du champ d’audit d’ATS-V par construction |
| **Transmissibilité** | Un second exécutant peut reproduire l’artefact à partir de la `Shape` déclarée et de la procédure documentée | La reproduction requiert un travail de maîtrise individuel ; non dérivable du seul artefact |
| **Posture d’une pratique mature** | Sait ce qui est transmissible (zone CVE) et ce qui est lié à la maîtrise (hors zone CVE) et ne confond pas les registres | — |

Un cog artisanal dont le cycle de vie déclaré est `[T]` Théorème doit avoir
sa zone CVE entièrement close (le protocole, les marqueurs mesurables,
la surface de certification). Les aspects situés hors de la zone CVE
(le rythme idiosyncrasique du maître, la calibration esthétique unique) sont
**légitimes**, mais ne sont pas soumis à l’audit ATS-V.
La surface à double audience ne restitue que la zone CVE — la vue auditeur
n’est pas déficiente lorsqu’elle omet la maîtrise non articulable ; elle est
correctement bornée.

Confondre les deux registres — revendiquer `[T]` alors que l’identité de
l’artefact réside en réalité hors de la zone CVE — déclenche
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(si le substrat est omis) ou
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
(si l’artefact est silencieusement `[I]` malgré la revendication `[T]`).

## 8. Références croisées {#8-cross-references}

- [Protocole d’audit](./audit-protocol.md) — l’exécuteur de portes
  produisant les deux vues.
- [Contrat de requête ATS-V-2](./ats-v2-direction.md#what-ships-today) —
  le contrat lisible par machine `verum arch query --at <FILE> --json`.
- [Aperçu des anti-patrons](./anti-patterns/overview.md) — le
  catalogue des 46 motifs dont les diagnostics sont rendus en double surface.
- [Auto-application](./self-application.md) — l’auto-attestation
  d’ATS-V, également rendue en double surface.
- [Aperçu CVE — déclaration du substrat cognitif](./cve/overview.md#substrate-disclosure)
  — la primitive de spécification qui borne la zone CVE.
