---
sidebar_position: 20
title: "Inspection de certificats SMT"
description: "Documentation Verum : inspection de certificats SMT — formats, pipeline de rejeu structurel, backends, schéma JSON et frontières d'autorité."
locale: "fr"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/fr/docs/tooling/cert-replay"
---

# `verum cert-replay` — Inspection de certificats SMT {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` inspecte les enveloppes de certificats SMT
(`SmtCertificate`), exécute le vérificateur structurel intrinsèque de Verum
(`kernel_only`) et recueille les verdicts de rejeu par backend à travers les
emplacements de vérificateurs reconnus.

L’adaptateur `kernel_only` vérifie l’intégrité du contenu (`body_hash`
BLAKE3), l’appartenance à une théorie SMT-LIB, la décomposition en étapes
propre au format et l’appartenance des noms de règles au registre canonique
des règles. Il ne vérifie **pas** la validité logique de chaque étape
d’inférence depuis ses prémisses jusqu’à sa conclusion. Son issue de succès
est donc `StructuralOnly`, jamais `Accepted`.

Un certificat peut contenir une conclusion fausse associée à un condensat
BLAKE3 fraîchement calculé et parfaitement concordant. De même, reconnaître un
nom de règle tel que `refl` n’établit pas que les deux termes de la
conclusion de cette étape sont égaux. L’intégrité et la couverture des noms de
règles sont des diagnostics utiles pour détecter une sortie de solveur
corrompue ou mal formée, mais aucun des deux ne retire un solveur SMT de la
base de confiance.

Pour les termes de preuve natifs vérifiés par rapport à des énoncés exacts
par les vérificateurs natifs de confiance de Verum, utilisez
[le rejeu de preuves natives](./native-proof-replay.md).

## Démarrage rapide {#quick-start}

Modélisez le verdict d’enveloppe `StructuralOnly` contre `Rejected` renvoyé par `verum cert-replay` avant d’invoquer des backends de rejeu externes :

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## Référence des sous-commandes {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### Modes d’entrée (`--cert` ou drapeaux en ligne) {#input-modes-cert-vs-inline-flags}

`replay` comme `cross-check` acceptent un certificat selon l’un ou l’autre de
deux modes mutuellement exclusifs :

- **Entrée fichier (`--cert <FILE>`)** : lit sur disque un `SmtCertificate`
  sérialisé en JSON et vérifie son `body_hash` stocké par rapport au condensat
  BLAKE3 de `body`. Privilégié pour les certificats persistés et la détection
  d’altération.
- **Entrée en ligne (`--format`, `--theory`, `--conclusion`, `--body`)** :
  construit un `SmtCertificate` en mémoire et calcule automatiquement
  `body_hash` à partir de `--body`. Chacun des drapeaux `--format`, `--theory`,
  `--conclusion` et `--body` doit être fourni et non vide.

Lorsque `--cert` est transmis, les drapeaux en ligne sont ignorés.

### Options communes {#common-options}

| Drapeau | Défaut | Signification |
| --- | --- | --- |
| `--backend <BACKEND>` | *(requis pour `replay` ; optionnel et répétable pour `cross-check`)* | Emplacement de backend à invoquer. Pour `cross-check`, omettre `--backend` exécute tous les emplacements de backends externes aux côtés de la référence toujours active `kernel_only`. |
| `--cert <FILE>` | — | Chemin vers un fichier JSON `SmtCertificate` (par exemple `proof.cert.json`). |
| `--format <FMT>` | `""` | Étiquette de format de certificat en ligne (requise lorsque `--cert` est omis). |
| `--theory <TH>` | `""` | Nom de théorie SMT-LIB en ligne (requis lorsque `--cert` est omis). |
| `--conclusion <C>` | `""` | Chaîne de conclusion en forme de théorème en ligne (requise lorsque `--cert` est omis). |
| `--body <BODY>` | `""` | Texte brut du corps du certificat en ligne (requis lorsque `--cert` est omis). |
| `--require-consensus` | `false` | Pour `cross-check`, vérifie en plus que chaque backend non-`ToolMissing` a renvoyé `Accepted`. |
| `--output <FMT>` | `plain` | Format du rapport : `plain`, `json` ou `markdown`. |

## Schéma JSON du certificat (`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

Les fichiers transmis à `--cert` sont désérialisés directement vers
`verum_verification::cert_replay::SmtCertificate` :

| Champ | Type | Requis | Description |
| --- | --- | --- | --- |
| `format` | string | oui | Identifiant canonique de format en `snake_case` (voir `verum cert-replay formats`). |
| `theory` | string | oui | Étiquette de théorie SMT-LIB déclarée (validée par rapport à la liste blanche de 20 entrées `KNOWN_THEORIES`). |
| `conclusion` | string | oui | Conclusion en forme de théorème revendiquée par le certificat (doit être non vide). |
| `body` | string | oui | Charge utile brute de trace de preuve spécifique au format (doit être non vide). |
| `body_hash` | string | oui | Condensat hexadécimal BLAKE3 minuscule sur 64 caractères de `body`. Vérifié par `kernel_only` pour détecter toute modification post-émission. |
| `source_solver` | string \| `null` | non | Chaîne de provenance libre optionnelle identifiant la version du vérificateur d’origine. |

Exemple de `proof.cert.json` utilisant le format indépendant du backend
`verum_canonical` :

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## Formats de certificats pris en charge (`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` énumère les **6** formats de certificats reconnus
par le décomposeur structurel : quatre formats de trace neutres vis-à-vis du
backend ou inter-solveurs, plus deux formats de preuve natifs pour les
backends SMT primaire et secondaire.

| Format / alias | Syntaxe de trace analysée par `decompose_cert` | Syntaxe des commentaires |
| --- | --- | --- |
| `verum_canonical` (alias : `canonical`, `verum`) | Orienté ligne : `step <id> <rule> [<premise>...] : <conclusion>` | `;` jusqu’à la fin de ligne |
| `alethe` | Formes parenthésées : `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | `;` jusqu’à la fin de ligne |
| `lfsc_pattern` (alias : `lfsc`) | S-expressions imbriquées dont les atomes de tête de liste se résolvent dans le registre canonique des règles | `;` jusqu’à la fin de ligne |
| `open_smt` (alias : `opensmt`, `opensmt2`) | Orienté ligne : `<id> := <rule> [<premise>...] : <conclusion>` | `;` jusqu’à la fin de ligne |
| `mathsat` (alias : `mathsat5`) | Orienté ligne : `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` jusqu’à la fin de ligne |
| Format de preuve natif du solveur primaire | Arbre de S-expressions imbriquées `(rule_name <subproof>* <conclusion>)` parcouru en profondeur | `;` jusqu’à la fin de ligne |

Exécutez `verum cert-replay formats --output json` pour inspecter les 6
identifiants exacts de format enregistrés dans votre version de la chaîne
d’outils :

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

Lister un format signifie que le décomposeur structurel sait analyser sa
syntaxe d’étapes et vérifier ses noms de règles — cela n’implique **pas** un
rejeu sémantique des inférences.

## Backends de rejeu reconnus (`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` énumère les **6** emplacements de backend
reconnus :

- **`kernel_only`** (alias : `kernel`, `is_intrinsic: true`) : référence
  d’inspection structurelle intégrée à Verum. S’exécute toujours en premier
  pour `replay` comme pour `cross-check`. Renvoie `StructuralOnly` ou
  `Rejected` (jamais `Accepted`).
- **Emplacements d’adaptateurs externes** (`is_intrinsic: false`) : `verit`,
  `open_smt` (alias : `opensmt`, `opensmt2`), `mathsat` (alias : `mathsat5`),
  ainsi que les emplacements de solveur SMT primaire et secondaire affichés par
  `verum cert-replay backends`.

:::warning{title="Les adaptateurs externes de rejeu d’inférences ne sont pas implémentés"}
Sélectionner n’importe quel backend externe produit `ReplayVerdict::Error`
avec le message `certificate inference replay adapter for <backend> is not implemented`.
Installer un exécutable de solveur dans `PATH` n’implémente **pas**
l’adaptateur. Des doublures de test (`MockReplayEngine`) existent uniquement
dans les tests unitaires des crates et ne peuvent pas être sélectionnées via
la CLI.
:::

Forme type de la sortie de `verum cert-replay backends --output json` :

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## Étapes d’inspection structurelle et diagnostics `Rejected` {#structural-inspection-stages-and-rejected-diagnostics}

Chaque exécution de `replay` et `cross-check` lance d’abord
`KernelOnlyReplayEngine` à travers six vérifications séquentielles. L’échec de
l’une quelconque renvoie `ReplayVerdict::Rejected` avec un `reason` propre à
l’étape :

| Étape | Vérification effectuée | `reason` de rejet |
| --- | --- | --- |
| 1. Présence du corps | `body` est non vide | `empty body` |
| 2. Présence de la conclusion | `conclusion` est non vide | `empty conclusion` |
| 3. Liste blanche de théories | `theory` figure dans `KNOWN_THEORIES` (20 logiques SMT-LIB : `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. Intégrité BLAKE3 | Le condensat hexadécimal BLAKE3 recalculé de `body` égale `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Décomposition en étapes | `decompose_cert` analyse `body` selon `format` en un ou plusieurs enregistrements `InferenceStep` | `cert body malformed (line N): <detail>` ou `cert body decomposed to zero steps` |
| 6. Registre des noms de règles | Chaque `rule` d’étape correspond à une entrée de `KERNEL_RULE_REGISTRY` (propositionnel/résolution, De Morgan/ITE/XOR, égalité, modus ponens/hypothèses, quantificateurs/lieurs, arithmétique linéaire/non linéaire, tableaux, réécritures, définitions et marqueurs de clôture) | `rules not in canonical kernel-rule registry: <sorted list>` |

Lorsque les six vérifications réussissent, `kernel_only` émet
`StructuralOnly` avec pour `detail` :

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Exemples détaillés {#worked-examples}

### Inspection structurelle en ligne (texte brut) {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

La commande affiche le rapport complet et retourne un code de sortie non nul
parce que l’inspection structurelle seule n’établit pas l’autorité de preuve.

### Rapport JSON (`--output json`) {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Rapport Markdown (`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Certificat rejeté (règle non enregistrée) {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### Rapport de validation croisée (`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## Autorité des résultats et code de sortie {#result-authority-and-exit-status}

| Issue | Signification | Établit une autorité de preuve ? |
| --- | --- | --- |
| `StructuralOnly` | Intégrité, théorie, syntaxe et noms de règles inspectés ; validité logique de l’inférence non vérifiée. | Non |
| `Accepted` | L’adaptateur sélectionné a revérifié les étapes de preuve et accepté le certificat (nécessite un adaptateur de rejeu d’inférences implémenté avec une frontière de confiance explicite). | Selon l’adaptateur |
| `Rejected` | L’inspection ou le rejeu a rejeté l’artefact ; consultez `reason` pour connaître l’étape en échec. | Non |
| `ToolMissing` | L’exécutable de rejeu externe demandé n’était pas disponible dans `PATH`. | Non |
| `Error` | L’adaptateur de rejeu n’est pas implémenté ou a échoué avec une erreur interne ou de transport. | Non |

### Contrat de code de sortie {#exit-code-contract}

- `verum cert-replay formats` et `verum cert-replay backends` retournent `0`
  lorsque `--output` est valide.
- `verum cert-replay replay` et `verum cert-replay cross-check` affichent
  toujours leur rapport (`plain`, `json` ou `markdown`) avant de retourner le
  statut. Les deux retournent un code **non nul** chaque fois que l’autorité
  de preuve est absente — y compris lorsque `kernel_only` renvoie
  `StructuralOnly`, lorsqu’un backend externe renvoie `Error` ou `ToolMissing`,
  ou lorsque `cross-check` est exécuté sans `--require-consensus`. Retirer
  `--require-consensus` ne transforme jamais une inspection structurelle ni des
  adaptateurs manquants en un code de sortie de succès.

La certification native de théorèmes exige un énoncé bien formé, un terme de
preuve vérifié par rapport à celui-ci, des hypothèses explicites et une
élaboration fidèle depuis la source. La certification inter-formats exige en
outre une traduction préservant l’énoncé et une vérification effective par le
système de destination. Ni un nom de fichier de certificat ni le passage d’une
inspection structurelle n’établit ces obligations.

## Contrat de validation {#validation-contract}

| Règle | Erreur |
| --- | --- |
| `--output` différent de `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| `--format` inconnu | Erreur d’argument invalide énumérant les noms et alias de formats reconnus |
| `--backend` inconnu | Erreur d’argument invalide énumérant les noms de backends reconnus |
| `--theory`, `--conclusion` ou `--body` vide en ligne | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| Fichier `--cert` illisible ou JSON invalide | Échec d’E/S ou `cert file <path> must be valid SmtCertificate JSON: ...` |

## Voir aussi {#see-also}

- **[Rejeu de preuves natives](./native-proof-replay.md)** — jugements natifs
  vérifiés par le noyau (`verum-native/1`) et porteurs de preuves sources.
- **[Vérification → export de preuves](../verification/proof-export.md)** —
  tableau de distinction des artefacts et limites actuelles d’exportation.
- **[Vérification → noyau de confiance](../verification/trusted-kernel.md)** —
  le `proof_checker` natif portable et la base de confiance.
- **[Référence CLI](./cli.md#smt-certificate-replay)** — synthèse CLI de
  haut niveau.
