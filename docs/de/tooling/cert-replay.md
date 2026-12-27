---
sidebar_position: 20
title: "SMT-Zertifikatsinspektion"
description: "Verum-Dokumentation: SMT-Zertifikatsinspektion — Formate, strukturelle Replay-Pipeline, Backends, JSON-Schema und Autoritätsgrenzen."
locale: "de"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/de/docs/tooling/cert-replay"
---

# `verum cert-replay` — SMT-Zertifikatsinspektion {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` inspiziert SMT-Zertifikatsumschläge (`SmtCertificate`),
führt Verums eingebauten strukturellen Prüfer (`kernel_only`) aus und sammelt
pro Backend die Replay-Urteile über erkannte Verifizierer-Slots hinweg.

Der `kernel_only`-Adapter prüft die Inhaltsintegrität (BLAKE3-`body_hash`),
die Zugehörigkeit zu einer SMT-LIB-Theorie, die formatspezifische
Schrittzerlegung sowie die Zugehörigkeit der Regelnamen in der kanonischen
Regel-Registry. Er verifiziert **nicht** die logische Gültigkeit jedes
Inferenzschritts von seinen Prämissen zu seiner Konklusion. Sein erfolgreiches
Ergebnis lautet daher `StructuralOnly`, niemals `Accepted`.

Ein Zertifikat kann eine falsche Konklusion gepaart mit einem frisch
berechneten, passenden BLAKE3-Hash enthalten. Ebenso beweist das Erkennen eines
Regelnamens wie `refl` nicht, dass die beiden Terme in der Konklusion dieses
Schritts gleich sind. Integrität und Regelnamen-Abdeckung sind nützliche
Diagnosemittel zum Aufspüren beschädigter oder fehlerhafter Solver-Ausgaben,
doch keines von beiden entfernt einen SMT-Solver aus der Trusted Computing Base.

Für native Beweisterme, die von Verums vertrauenswürdigen nativen Prüfern gegen
exakte Aussagen geprüft werden, verwenden Sie das
[native Beweis-Replay](./native-proof-replay.md).

## Schnellstart {#quick-start}

Modellieren Sie das von `verum cert-replay` zurückgegebene Umschlagsurteil (`StructuralOnly` gegenüber `Rejected`), bevor Sie externe Replay-Backends aufrufen:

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

## Unterbefehl-Referenz {#subcommand-reference}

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

### Eingabemodi (`--cert` vs. Inline-Flags) {#input-modes-cert-vs-inline-flags}

Sowohl `replay` als auch `cross-check` akzeptieren ein Zertifikat auf zwei
einander ausschließende Arten:

- **Dateieingabe (`--cert <FILE>`)**: liest ein JSON-serialisiertes
  `SmtCertificate` von der Festplatte und prüft dessen gespeicherten
  `body_hash` gegen den BLAKE3-Digest von `body`. Bevorzugt für persistierte
  Zertifikate und zur Manipulationserkennung.
- **Inline-Eingabe (`--format`, `--theory`, `--conclusion`, `--body`)**:
  konstruiert ein `SmtCertificate` im Speicher und berechnet `body_hash`
  automatisch aus `--body`. Jedes der Flags `--format`, `--theory`,
  `--conclusion` und `--body` muss angegeben und nicht-leer sein.

Wird `--cert` übergeben, werden die Inline-Flags ignoriert.

### Allgemeine Optionen {#common-options}

| Flag | Standard | Bedeutung |
| --- | --- | --- |
| `--backend <BACKEND>` | *(erforderlich bei `replay`; optional & wiederholbar bei `cross-check`)* | Aufzurufender Backend-Slot. Bei `cross-check` führt das Weglassen von `--backend` alle externen Backend-Slots zusammen mit der stets aktiven `kernel_only`-Baseline aus. |
| `--cert <FILE>` | — | Pfad zu einer JSON-`SmtCertificate`-Datei (z. B. `proof.cert.json`). |
| `--format <FMT>` | `""` | Inline-Zertifikatsformat-Tag (erforderlich, wenn `--cert` weggelassen wird). |
| `--theory <TH>` | `""` | Inline-SMT-LIB-Theoriename (erforderlich, wenn `--cert` weggelassen wird). |
| `--conclusion <C>` | `""` | Inline-Konklusionszeichenkette in Theoremform (erforderlich, wenn `--cert` weggelassen wird). |
| `--body <BODY>` | `""` | Rohtext des Inline-Zertifikatsrumpfs (erforderlich, wenn `--cert` weggelassen wird). |
| `--require-consensus` | `false` | Prüft bei `cross-check` zusätzlich, dass jedes Backend ohne `ToolMissing` `Accepted` zurückgegeben hat. |
| `--output <FMT>` | `plain` | Berichtsformat: `plain`, `json` oder `markdown`. |

## Zertifikat-JSON-Schema (`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

Dateien, die an `--cert` übergeben werden, deserialisieren direkt in
`verum_verification::cert_replay::SmtCertificate`:

| Feld | Typ | Erforderlich | Beschreibung |
| --- | --- | --- | --- |
| `format` | string | ja | Kanonischer Formatbezeichner in `snake_case` (siehe `verum cert-replay formats`). |
| `theory` | string | ja | Deklariertes SMT-LIB-Theorie-Tag (validiert gegen die 20-Einträge-Positivliste `KNOWN_THEORIES`). |
| `conclusion` | string | ja | Vom Zertifikat behauptete Konklusion in Theoremform (muss nicht-leer sein). |
| `body` | string | ja | Formatspezifische rohe Beweis-Trace-Nutzlast (muss nicht-leer sein). |
| `body_hash` | string | ja | 64-stelliger kleingeschriebener Hex-BLAKE3-Digest von `body`. Wird von `kernel_only` geprüft, um nachträgliche Änderungen zu erkennen. |
| `source_solver` | string \| `null` | nein | Optionale frei formulierte Herkunftszeichenkette zur Identifikation des erzeugenden Verifizierer-Builds. |

Beispiel einer `proof.cert.json` im backend-unabhängigen Format
`verum_canonical`:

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

## Unterstützte Zertifikatsformate (`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` zählt die **6** Zertifikatsformate auf, die der
strukturelle Zerleger erkennt: vier backend-neutrale oder solver-übergreifende
Trace-Formate sowie zwei native Beweisformate für das primäre und sekundäre
SMT-Backend.

| Format / Alias | Von `decompose_cert` geparste Trace-Syntax | Kommentarsyntax |
| --- | --- | --- |
| `verum_canonical` (Aliase: `canonical`, `verum`) | Zeilenorientiert: `step <id> <rule> [<premise>...] : <conclusion>` | `;` bis Zeilenende |
| `alethe` | Geklammerte Formen: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | `;` bis Zeilenende |
| `lfsc_pattern` (Alias: `lfsc`) | Verschachtelte S-Ausdrücke, deren Listenkopf-Atome in der kanonischen Regel-Registry aufgelöst werden | `;` bis Zeilenende |
| `open_smt` (Aliase: `opensmt`, `opensmt2`) | Zeilenorientiert: `<id> := <rule> [<premise>...] : <conclusion>` | `;` bis Zeilenende |
| `mathsat` (Alias: `mathsat5`) | Zeilenorientiert: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` bis Zeilenende |
| Natives Beweisformat des primären Solvers | Verschachtelter S-Ausdrucksbaum `(rule_name <subproof>* <conclusion>)`, tiefenfirst durchlaufen | `;` bis Zeilenende |

Führen Sie `verum cert-replay formats --output json` aus, um die exakten 6
Formatbezeichner anzuzeigen, die in Ihrem Toolchain-Build registriert sind:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

Das Auflisten eines Formats bedeutet, dass der strukturelle Zerleger dessen
Schrittsyntax parsen und seine Regelnamen prüfen kann — es impliziert **kein**
semantisches Inferenz-Replay.

## Erkannte Replay-Backends (`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` zählt die **6** erkannten Backend-Slots auf:

- **`kernel_only`** (Alias: `kernel`, `is_intrinsic: true`): Verums eingebaute
  Baseline für strukturelle Inspektion. Läuft sowohl bei `replay` als auch bei
  `cross-check` stets zuerst. Liefert `StructuralOnly` oder `Rejected`
  (niemals `Accepted`).
- **Externe Adapter-Slots** (`is_intrinsic: false`): `verit`, `open_smt`
  (Aliase: `opensmt`, `opensmt2`), `mathsat` (Alias: `mathsat5`) sowie die
  primären und sekundären SMT-Solver-Slots, die von `verum cert-replay backends`
  ausgegeben werden.

:::warning{title="Externe Inferenz-Replay-Adapter sind nicht implementiert"}
Die Auswahl eines beliebigen externen Backends erzeugt `ReplayVerdict::Error`
mit der Meldung `certificate inference replay adapter for <backend> is not implemented`.
Die Installation einer Solver-Programmdatei in `PATH` implementiert den Adapter
**nicht**. Test-Doubles (`MockReplayEngine`) existieren ausschließlich in
Crate-Unit-Tests und können über die CLI nicht ausgewählt werden.
:::

Beispielhafte Ausgabeform von `verum cert-replay backends --output json`:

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

## Stufen der strukturellen Inspektion und `Rejected`-Diagnosen {#structural-inspection-stages-and-rejected-diagnostics}

Jeder `replay`- und `cross-check`-Lauf führt `KernelOnlyReplayEngine` zuerst
durch sechs aufeinanderfolgende Prüfungen. Schlägt eine Prüfung fehl, wird
`ReplayVerdict::Rejected` mit einem stufenspezifischen `reason` zurückgegeben:

| Stufe | Durchgeführte Prüfung | Ablehnungsgrund `reason` |
| --- | --- | --- |
| 1. Rumpf vorhanden | `body` ist nicht-leer | `empty body` |
| 2. Konklusion vorhanden | `conclusion` ist nicht-leer | `empty conclusion` |
| 3. Theorie-Positivliste | `theory` steht in `KNOWN_THEORIES` (20 SMT-LIB-Logiken: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. BLAKE3-Integrität | Neu berechneter BLAKE3-Hex-Digest von `body` stimmt mit `body_hash` überein | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Schrittzerlegung | `decompose_cert` parst `body` für `format` in einen oder mehrere `InferenceStep`-Einträge | `cert body malformed (line N): <detail>` oder `cert body decomposed to zero steps` |
| 6. Regelnamen-Registry | Das `rule` jedes Schritts bildet auf einen Eintrag in `KERNEL_RULE_REGISTRY` ab (Aussagenlogik/Resolution, De Morgan/ITE/XOR, Gleichheit, Modus Ponens/Annahmen, Quantoren/Binder, lineare/nichtlineare Arithmetik, Arrays, Rewrites, Definitionen und Abschlussmarker) | `rules not in canonical kernel-rule registry: <sorted list>` |

Wenn alle sechs Prüfungen bestehen, gibt `kernel_only` `StructuralOnly` mit
folgendem `detail` aus:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Durchgearbeitete Beispiele {#worked-examples}

### Strukturelle Inline-Inspektion (Klartext) {#inline-structural-inspection-plain-text}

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

Der Befehl gibt den vollständigen Bericht aus und endet mit einem Exit-Code
ungleich null, da strukturelle Inspektion allein keine Beweisautorität
begründet.

### JSON-Bericht (`--output json`) {#json-report-output-json}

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

### Markdown-Bericht (`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Abgelehntes Zertifikat (unregistrierte Regel) {#rejected-certificate-unregistered-rule}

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

### Cross-Check-Bericht (`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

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

## Ergebnisautorität und Exit-Status {#result-authority-and-exit-status}

| Ergebnis | Bedeutung | Begründet Beweisautorität? |
| --- | --- | --- |
| `StructuralOnly` | Integrität, Theorie, Syntax und Regelnamen inspiziert; logische Inferenzgültigkeit nicht geprüft. | Nein |
| `Accepted` | Der ausgewählte Adapter hat die Beweisschritte erneut geprüft und das Zertifikat akzeptiert (erfordert einen implementierten Inferenz-Replay-Adapter mit expliziter Vertrauensgrenze). | Adapterabhängig |
| `Rejected` | Inspektion oder Replay hat das Artefakt abgelehnt; prüfen Sie `reason` für die fehlgeschlagene Stufe. | Nein |
| `ToolMissing` | Die angeforderte externe Replay-Programmdatei war in `PATH` nicht verfügbar. | Nein |
| `Error` | Der Replay-Adapter ist nicht implementiert oder mit einem internen bzw. Transportfehler fehlgeschlagen. | Nein |

### Exit-Code-Vertrag {#exit-code-contract}

- `verum cert-replay formats` und `verum cert-replay backends` enden mit `0`,
  wenn `--output` gültig ist.
- `verum cert-replay replay` und `verum cert-replay cross-check` geben stets
  zuerst ihren Bericht (`plain`, `json` oder `markdown`) aus, bevor sie einen
  Status zurückgeben. Beide enden mit einem Exit-Code **ungleich null**, sobald
  Beweisautorität fehlt — einschließlich der Fälle, in denen `kernel_only`
  `StructuralOnly` liefert, ein externes Backend `Error` oder `ToolMissing`
  meldet oder `cross-check` ohne `--require-consensus` ausgeführt wird. Das
  Weglassen von `--require-consensus` verwandelt strukturelle Inspektion oder
  fehlende Adapter niemals in einen erfolgreichen Exit-Code.

Native Theorem-Zertifizierung erfordert eine wohlgeformte Aussage, einen
dagegen geprüften Beweisterm, explizite Annahmen sowie eine getreue Elaboration
aus dem Quellcode. Eine formatübergreifende Zertifizierung erfordert zusätzlich
eine aussagenerhaltende Übersetzung und Prüfung durch das Zielsystem. Weder
ein Zertifikatsdateiname noch ein bestandener struktureller Inspektionslauf
erfüllen diese Verpflichtungen.

## Validierungsvertrag {#validation-contract}

| Regel | Fehler |
| --- | --- |
| `--output` nicht `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| Unbekanntes `--format` | Invalid-Argument-Fehler mit Auflistung erkannter Formatnamen und Aliase |
| Unbekanntes `--backend` | Invalid-Argument-Fehler mit Auflistung erkannter Backend-Namen |
| Inline `--theory`, `--conclusion` oder `--body` leer | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| `--cert`-Datei unlesbar oder ungültiges JSON | E/A-Fehler oder `cert file <path> must be valid SmtCertificate JSON: ...` |

## Siehe auch {#see-also}

- **[Natives Beweis-Replay](./native-proof-replay.md)** — kernelgeprüfte
  native Urteile (`verum-native/1`) und Quellbeweisträger.
- **[Verifikation → Beweisexport](../verification/proof-export.md)** —
  Artefakt-Unterscheidungstabelle und aktuelle Exportgrenzen.
- **[Verifikation → Vertrauenswürdiger Kernel](../verification/trusted-kernel.md)** —
  der portierbare native `proof_checker` und die Trusted Computing Base.
- **[CLI-Referenz](./cli.md#smt-certificate-replay)** — übergeordnete
  CLI-Zusammenfassung.
