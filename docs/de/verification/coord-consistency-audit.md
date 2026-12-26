---
title: "Audits für Koordinatenkonsistenz + Framework-Korrektheit"
sidebar_position: 19
description: "Verum-Dokumentation: Audits für Koordinatenkonsistenz + Framework-Korrektheit."
locale: "de"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "ca8fd70c6dd1c336"
slug: "/de/docs/verification/coord-consistency-audit"
---

# Audits für Koordinatenkonsistenz + Framework-Korrektheit {#coord-consistency-framework-soundness-audits}

Diese Unterbefehle prüfen die Deklarationssyntax und Framework-Metadaten. Sie
beweisen keine Aussagen, stellen keine Konsistenz her und ersetzen keine
Beweisprüfung.

| Audit | Eingaben | Was es sichtbar macht |
|---|---|---|
| `verum audit --framework-soundness` | Syntax von Axiom-Aussagen und Vertragsehrlichkeit | Literale `true`-Platzhalter, Echos mit `requires == ensures` oder widersprüchlicher Vorbedingung sowie Parse-Fehler |
| `verum audit --coord-consistency` | Framework-Zitate und Verifikationsannotationen | Verifikationsannotationen ohne aufgezeichnete Framework-Abstammung sowie Koordinatenklassifikationen |

Beide Befehle unterstützen Text- und JSON-Ausgabe auf der Standardausgabe.
Leiten Sie JSON um, wenn eine Berichtsdatei benötigt wird. Das
Koordinaten-Audit schlägt bei Zeilen mit fehlendem Framework fehl; das
Framework-Audit schlägt bei Parse-Fehlern fehl (nicht parsbare `.vr`-Dateien
werden niemals stillschweigend übersprungen) und meldet Axiom-Klassifikationen,
ohne bei Platzhaltern fehlzuschlagen.

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Durchläuft jede `axiom`-Deklaration im Projekt und klassifiziert ihre Aussage
und Vertragsklauseln über `check_axiom_honesty` und `expr_is_trivially_true`:

| Klassifikation | JSON-Schlüssel in `totals` | Definition | Bedeutung |
|---|---|---|---|
| `sound` | `sound` | Nicht-triviale Aussage ohne Annahme-Echo oder widersprüchliche Vorbedingungen | Eine syntaktische Klassifikation; Wahrheit und Konsistenz werden nicht nachgewiesen |
| `trivial-placeholder` | `trivial_placeholder` | Aussage ist `true` (oder eine `&&`-Kette aus `true`-Literalen) oder als trivialer Vertrag markiert | Die Aussage erhebt keinen Anspruch über `true` hinaus; überprüfen Sie die beabsichtigte Bedeutung |
| `tautological-echo` | `tautological_echo` | `requires == ensures` (Annahme-Echo) oder widersprüchliche `requires`-Klauseln | Das Axiom ist durch die Vertragsform vakuum-wahr; verschärfen Sie es oder formulieren Sie es um |

Die Implementierung befindet sich in `crates/verum_cli/src/commands/audit.rs`
(`audit_framework_soundness_with_format` und `expr_is_trivially_true`) und
ruft `verum_verification::contract_honesty::check_axiom_honesty` auf. Sie ruft
nicht die `AxiomRegistry::register`-Prüfungen des Kernels auf. Selbst literales
`false` erhält die Klassifikation `sound`, weil es weder ein trivialer
`true`-Ausdruck noch ein Annahme-Echo ist; diese Bezeichnung ist kein
Beweisverdikt.

### Beispielhafte Ausgabe {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### JSON-Schema (v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### Platzhalterzeilen interpretieren {#interpreting-placeholder-rows}

Ein Platzhalter kann eine Definition, ein Quellzitat oder eine beabsichtigte
Vertrauensgrenze markieren. Sein Name oder Zitat beweist nicht das zugehörige
mathematische Gesetz. Ein Marker, dessen Aussage `true` ist, beweist nur
`true`. Bevor Sie das Gesetz beanspruchen, geben Sie seine tatsächliche Aussage
an und liefern Sie geprüfte Evidenz oder eine explizite, begutachtete Annahme.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

Sammelt Deklarationskoordinaten aus Framework-Zitaten und
Verifikationsannotationen mittels `invert_to_per_theorem`. Es vergleicht jede
gemeldete Koordinate mit der reinen Koordinate des zitierten Frameworks und
klassifiziert fehlende Zitate:

| Klassifikation | Definition | Bedeutung |
|---|---|---|
| `consistent` | `inferred_nu` stimmt mit dem reinen ν des maximal zitierten Frameworks überein | Das ν des Theorems stammt ausschließlich aus Framework-Zitaten |
| `verify-lift` | `inferred_nu` unterscheidet sich von der reinen Koordinate des inferierten Frameworks | Meldet die aus der Annotation abgeleitete Koordinatendifferenz; prüft keinen Beweis |
| `missing-framework` | Theorem hat `@verify(...)`, aber **keine** `@framework(...)`-Zitation | **Verstoß** — die Behauptung des Theorems hat keine aufgezeichnete Framework-Abstammung |

Das Metadaten-Audit bleibt von der Beweisprüfung getrennt.
`infer_with_full_context` in `crates/verum_kernel/src/infer.rs` führt die
Theorem-Koordinate durch rekursive Typisierungsverpflichtungen mit und prüft
jede Axiom-Referenz, wenn beide Koordinaten verfügbar sind. Transparente
Definitionen behalten die stärkste Zitationsanforderung ihres Typs und Rumpfs
bei, sodass ein Alias sie nicht tilgen kann. Unannotierte Axiome und Aufrufer
ohne Theorem-Koordinate erhalten diese Koordinatenrichtlinien-Prüfung nicht;
eine Audit-Klassifikation allein begründet keine Beweisgültigkeit.

### Beispielhafte Ausgabe {#coord-consistency-output}

```text
$ verum audit --coord-consistency
--> Coord-consistency audit (corpus-side supremum-of-cited-coords gate)
scanned 33 files, 219 per-theorem-coord rows + 0 no-citation @verify items
  consistent           84
  verify_lift          135
  missing_framework    0
```

Der Walker beendet sich mit Exit-Code 1, wenn mindestens eine
`missing_framework`-Zeile gefunden wird.

### Klassifikationen lesen {#reading-the-classifications}

- `consistent` bedeutet, dass die gemeldete Koordinate mit der reinen Koordinate
  des zitierten Frameworks übereinstimmt. Dies ist kein
  Theorem-Gültigkeitsergebnis.
- `verify-lift` hält eine Koordinatendifferenz fest, die mit der
  Verifikationsstrategie zusammenhängt. Eine Annotation allein entlädt keine
  Beweisverpflichtungen.
- `missing-framework` bedeutet, dass eine Deklaration eine
  Verifikationsannotation ohne Framework-Zitat trägt. Dies ist ein Verstoß gegen
  die Abstammungsrichtlinie, kein Nachweis dafür, dass die Aussage falsch ist.

## CI-Gate-Muster {#ci-gate-pattern}

Beide Audits lassen sich in das korpusseitige `Makefile` integrieren:

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` liefert bei jedem Verstoß einen Exit-Code ungleich
null — `make audit-coord-consistency` lässt den Build fehlschlagen.
`audit-framework-soundness` gibt den Bericht aus, schlägt aber nicht fehl (die
Menge der `trivial-placeholder` ist bei einem Korpus mit solchen Markern
erwartungsgemäß nicht leer).

## Verwandte Schnittstellen {#related-surfaces}

* **[Beweisehrlichkeit-Audit](./proof-honesty.md)** — `verum audit
  --proof-honesty`-Walker zur Klassifikation der Beweisrumpfform.
* **[`verum audit --coord`](./msfs-coord.md)** — MSFS-Koordinate
  `(Framework, ν, τ)` pro Theorem (das Substrat, das dieses Audit validiert).
* **[`verum audit --coherent`](./coherence.md)** — operative Kohärenz
  (α-cert ⟺ ε-cert-Korrespondenz).
* **[Vertrauenswürdiger Kernel](./trusted-kernel.md)** — der LCF-Kern +
  `K-FwAx`-Zulassungs-Gate im `axiom`-Modul.
