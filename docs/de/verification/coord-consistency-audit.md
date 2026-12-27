---
title: "Audits für Koordinatenkonsistenz + Framework-Korrektheit"
sidebar_position: 19
description: "Verum-Dokumentation: Audits für Koordinatenkonsistenz + Framework-Korrektheit."
locale: "de"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f4527f260fa2a501"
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

## Schnellstart {#quick-start}

Verifizieren Sie eine transitive Rangordnungs-Invariante, die stellvertretend für die von `verum audit --coord-consistency` geprüften Konsistenzeigenschaften steht:

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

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

In der Ausgabe von `verum audit --coord --format json` (Schema 3) gibt `frameworks[].origin` die Herkunft jeder Kennzeichnung an. Haben alle Verweise den Wert `catalogue`, enthält `per_theorem[].dependency_max` das größte zitierte ν als Zeichenkette. `inferred_nu` berücksichtigt für das Maximum auch `@verify`. `inferred_tau` ist die Konjunktion aller zitierten τ-Werte.

Ein einziger Verweis mit `unregistered` oder `meta_classifier` setzt alle drei Felder auf `null`, auch mit `@verify`. In `--coord-consistency` erhöht jede Zeile genau einen Zähler.

| Klassifikation | Definition | Bedeutung |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | Die Strategie lässt das Maximum unverändert |
| `verify_lift` | `inferred_nu > dependency_max` | Die Strategie erhöht das Maximum |
| `unclassified` | `unregistered` / `meta_classifier` | Nur ein Hinweis. Prüfen Sie die zitierten Kennzeichnungen |
| `missing_framework` | Theorem hat `@verify(...)`, aber **keine** `@framework(...)`-Zitation | **Verstoß** — die Behauptung des Theorems hat keine aufgezeichnete Framework-Abstammung |

Das Metadaten-Audit bleibt von der Beweisprüfung getrennt.
`infer_with_full_context` in `crates/verum_kernel/src/infer.rs` führt die
Theorem-Koordinate durch rekursive Typisierungsverpflichtungen mit und prüft
jede Axiom-Referenz, wenn beide Koordinaten verfügbar sind. Transparente
Definitionen behalten die stärkste Zitationsanforderung ihres Typs und Rumpfs
bei, sodass ein Alias sie nicht tilgen kann. Unannotierte Axiome und Aufrufer
ohne Theorem-Koordinate erhalten diese Koordinatenrichtlinien-Prüfung nicht;
eine Audit-Klassifikation allein begründet keine Beweisgültigkeit.

### Beispielhafte Ausgabe {#coord-consistency-output}

Auszüge aus beiden Berichten

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

Der Walker beendet sich mit Exit-Code 1, wenn mindestens eine
`missing_framework`-Zeile gefunden wird.

### Klassifikationen lesen {#reading-the-classifications}

Jede Zeile in `per_theorem` enthält `minimum_depth: null` und `minimum_status: "unproven"`. Der Nachweis eines Minimums erfordert einen gemeinsamen Zeugen auf dieser Tiefe und den Beweis, dass es auf keiner geringeren Tiefe einen solchen Zeugen gibt.

Sei `k` eine beliebige natürliche Zahl, `n` die Tiefe und `w` ein boolescher Wert. Setze `P(n,w) = (w = false ∨ k ≤ n)` und `Q(n,w) = (w = true)`. Auf Tiefe null erfüllt `false` die Bedingung P und `true` die Bedingung Q. Als gemeinsamer Zeuge kommt nur `true` infrage. Die kleinste gemeinsame Tiefe ist daher `k`, auch für `k = 0`.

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
