---
title: "Beweisaufrichtigkeits-Audit"
sidebar_position: 18
description: "Klassifizieren Sie Top-Level-Axiome, -Theoreme, -Lemmata und -Korollare nach der Form ihres Beweiskörpers mit verum audit --proof-honesty."
locale: "de"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/de/docs/verification/proof-honesty"
---

# Beweisaufrichtigkeits-Audit {#proof-honesty-audit}

`verum audit --proof-honesty` klassifiziert Top-Level-Axiome, -Theoreme, -Lemmata und
-Korollare nach der Form ihres Beweiskörpers. Es hilft dabei, fehlende Körper, flache
Wrapper und konzentrierte Abhängigkeiten aufzuspüren. Es prüft weder die Typkorrektheit
der gemeldeten Beweisterme noch belegt es, dass eine formale Aussage ein Quelltheorem
originalgetreu ausdrückt.

Ein langer Körper kann die falsche Proposition beweisen. Ein einzeiliger Term kann die
richtige beweisen. Nutzen Sie Schrittzahlen zur Strukturierung der Durchsicht. Das
Zertifikats-Replay ist eine separate Prüfung.

## Begleitende Audits {#companion-audits-v2--v3-trusted-boundary-surfaces}

| Flag | Beobachtete Evidenz |
|---|---|
| `--proof-honesty` | Deklarationsart und syntaktische Form des Beweiskörpers. |
| `--kernel-discharged-axioms` | Intrinsische Annotationen, diagnostische Berechnungen und Zitate. |
| `--apply-graph` | Benannte Abhängigkeiten und deren Auflösung. |
| `--reflection-tower` | Deklarierte Universen-Footprints und endliche Reflexionsstichproben. |
| `--bridge-admits` | Registrierte Brückenannahmen und deren Herkunft. |
| `--framework-soundness` | Metadaten zu Framework-Zitaten und deren Klassifizierung. |
| `--coord-consistency` | Koordinaten, die Deklarationen und ihren Abhängigkeiten zugewiesen sind. |

### Evidenz, keine Beweisautorität {#evidence-not-just-a-count}

`--kernel-discharged-axioms` verwendet Schemaversion 3. Es meldet
`proof_status: "structural_only"`, `discharge_count: 0` und einen separaten
`citation_count`. Sein `evidence_breakdown` bewahrt den Ursprung der Evidenz:

- `computed`: Eine diagnostische Berechnung wurde ausgeführt; dies allein liefert keinen
  Beweisterm für das annotierte Theorem.
- `cited`: Ein Verweis wurde erfasst; dessen Inhalt und formale Übersetzung wurden
  durch das Zitieren nicht geprüft.
- `needs_structural_args`: Dem Dispatcher fehlen strukturelle Eingaben, die für seine
  Diagnose erforderlich sind.

Der Befehl beendet sich mit einem Exit-Code ungleich null, wenn er auf solche
unverifizierten intrinsischen Verpflichtungen oder fehlerhafte Annotationen stößt. Der
historische Befehlsname ändert nichts an diesem Vertrag.

`--apply-graph` meldet `dependencies_resolved` ebenfalls getrennt von `proof_status`,
zählt `unverified_theorems` und lässt das Beweis-Gate fehlschlagen, wenn solche
Verpflichtungen vorliegen. Ein aufgelöster Name prüft weder eine Anwendung noch ihre
Argumente oder Prämissen.

Das gemeinsame Kernel-Urteil `StructuralOnly` wahrt diese Grenze bei der Aggregation.
Siehe [Reflexionsturm](./reflection-tower.md) für die analoge Trennung zwischen
positiven Stichproben und der Entlastung eines Beweises.

## Beweisabdeckung der Standardbibliothek {#standard-library-proof-coverage}

Es lässt sich keine verlässliche Abdeckungsschätzung gewinnen, indem man
`theorem`-Deklarationen zählt oder `axiom`-Deklarationen abzieht. Prüfen Sie jedes
beanspruchte Ergebnis anhand seiner mathematischen Aussage, der quantifizierten Objekte,
der Annahmen und des tatsächlichen Beweises. Ein Carrier-Accessor, eine numerische
Schranke, ein Zitierjahr oder eine Deklarationsmarkierung kann nützliche Metadaten
ausdrücken, ohne das benannte Theorem zu beweisen.

Eine Abdeckungsübersicht auf Quellebene muss zwischen einer ungeprüften Aussage, einer
angenommenen Aussage, einem unter expliziten Annahmen geprüften Urteil und einem
geprüften Urteil mit validierter Entsprechung zu seiner Quelle unterscheiden. Halten
Sie die Annahmen und Prüferidentitäten für jedes akzeptierte Ergebnis verfügbar.

## Schnellstart {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

Nutzen Sie das Ergebnis zur Auswahl von Deklarationen für die Inspektion. Führen Sie
die eigentliche Beweiszertifizierung separat aus; dieser Befehl übernimmt sie nicht
implizit.

### Ausführbarer substanzieller Vertrag {#runnable-substantive-contract}

Formulieren Sie nicht-triviale Nachbedingungen, die die Ausgabe an die Eingabe knüpfen, damit die Beweisaufrichtigkeitsprüfung das Theorem ohne Tautologie-Diagnosen akzeptiert:

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## Klassifizierungssemantik {#classification-semantics}

| Art | Befund des Audits |
|---|---|
| `axiom-placeholder` | Eine Axiom-Deklaration, einschließlich einer privaten. |
| `theorem-admitted` | Ein `admit` oder `sorry` im Körper, auch in einer verschachtelten Taktik. |
| `theorem-vacuous` | Die Vertragsprüfung hat die Aussage markiert, etwa weil die Folgerung eine Prämisse wiederholt. |
| `theorem-no-proof-body` | Die Deklaration hat keinen Beweiskörper. |
| `theorem-trivial-true` | Der Körper enthält keine gezählten Schritte. Das Label sagt nichts über die Wahrheit der Proposition aus. |
| `theorem-axiom-only` | Der einzige Beweiskopf stimmt mit einer Axiom-Deklaration in derselben Datei überein. Ein Theoremparameter gleichen Namens hat Vorrang. |
| `theorem-single-application` | Eine einzelne Anwendung mit einem anderen Ziel, einschließlich eines unaufgelösten Namens. |
| `theorem-single-step` | Ein einzelner anderer Schritt, etwa eine Solver-Taktik oder eine bloße Hypothese. |
| `theorem-multi-step` | Mehr als ein gezählter Schritt. |

Der Walker zählt verschachtelte Aufrufe und Closures in Beweistermen und
`exact`-Ausdrücken. Er zählt `apply` als eine Taktik einschließlich ihrer Argumente. Er
besucht Zweige selbst dann, wenn eine bestimmte Ausführung sie überspringen könnte.
Eine Zulassung (`admit`/`sorry`) hat Vorrang vor allen anderen Körperklassifizierungen.

Der Kopf ist ein syntaktischer Anhaltspunkt. Das Audit kann nicht feststellen, zu
welcher importierten Deklaration ein Aufruf aufgelöst wird oder welche Axiome ein
Zertifikat transitiv verwendet. Ein Parameter kann Evidenz liefern, und eine
`requires`-Klausel kann das Ergebnis bedingt machen. Keines von beiden belegt, dass
ein Zeuge existiert.

## JSON-Schema (v3) {#json-schema-v3}

| Feld | Inhalt |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`, `"syntax-only"`, `false`. |
| `scanned_files`, `parsed_files` | Inspizierte Dateien und Dateien mit nutzbarem Syntaxbaum. |
| `parse_errors`, `parse_error_details` | Dateien, die das Inventar nicht lesen oder parsen konnte, mit Pfad und Grund. |
| `rejected_files`, `source_errors`, `source_error_details` | Geparste Dateien mit blockierenden Diagnosen, die Anzahl der Diagnosen und deren Details. Zeilen aus diesen Dateien bleiben sichtbar. |
| `totals`, `by_lineage` | Zählungen nach Art. Die Pfadkomponenten `msfs` und `diakrisis` definieren die beiden Abstammungsgruppen. |
| `rows` | Datei, Deklarationsname, Art, Schrittzahlen, `parameter_count` und `requires_count`. |

Für einen einzelnen benannten Schritt gibt `head` den Namen an und `head_origin`
beschreibt die passende Deklaration oder den passenden Parameter. Ein nicht
übereinstimmender Name hat die Herkunft `unresolved`. Die beiden Felder sind null, wenn
kein einzelner bloßer Name vorliegt. Das Flag `review_required` hebt flache oder
fehlende Körper, Zulassungen, Vertragsbefunde und Axiom-Deklarationen hervor. Der Wert
`false` belässt den Beweis unverifiziert.

Eine fehlgeschlagene Dateiprüfung erzeugt einen Exit-Status ungleich null, selbst wenn
das JSON-Inventar Zeilen enthält. Prüfen Sie sowohl den Exit-Status als auch die
Diagnose-Arrays, bevor Sie die Zählungen verwenden.

## CI-Gate-Muster {#ci-gate-pattern}

Ein Projekt kann das Inventar verwenden, um fehlende Beweiskörper oder unerwartete
Axiom-Deklarationen abzulehnen. Solche Prüfungen erzwingen Quellhygiene. Fordern Sie
nicht mehr Beweisschritte als Ersatzmaß für Korrektheit: Das belohnt das Aufspalten
eines Terms in irrelevante Zwischenbindungen.

Fordern Sie für die Beweiszulassung eine übereinstimmende formale Aussage, explizite
Annahmen und ein erfolgreiches Zertifikats-Replay. Fügen Sie Negativkontrollen hinzu,
die die Folgerung, eine Prämisse oder eine gebundene Variable verändern, und verlangen
Sie deren Ablehnung. Das syntaktische Inventar und das Zertifikats-Gate dienen
unterschiedlichen Zwecken.

## Heraufstufung von `axiom` zu `theorem` {#promoting-axiom-to-theorem}

1. Formulieren Sie die ursprüngliche mathematische Behauptung mit ihrem vollen
   Geltungsbereich und allen Annahmen.
2. Definieren Sie die Träger und Relationen, die diesen Begriffen formale Bedeutung
   verleihen.
3. Konstruieren Sie einen Beweisterm genau dieser Aussage. Jede verbleibende Prämisse
   ist Teil des entstehenden bedingten Theorems und muss sichtbar bleiben.
4. Prüfen Sie den Term, erhalten Sie seine Quellentsprechung und verifizieren Sie,
   dass wesentlich veränderte Folgerungen abgelehnt werden.

Eine Behauptung durch einen Accessor zu ersetzen, der `true` zurückgibt, die Folgerung
anzunehmen oder `apply`-Schritte hinzuzufügen, schließt diesen Prozess nicht ab. Ein
nützliches abstraktes Theorem kann über eine Schnittstelle quantifizieren, aber seine
Anwendung auf ein konkretes Modell erfordert weiterhin den Nachweis der Bedingungen
dieser Schnittstelle.

## Carrier-Protokolle in `core.math` {#carrier-protocols-shipped-in-core-math}

Module wie `core.math.s_definable.class_s_s`, `core.math.absolute_layer`,
`core.math.strata` und `core.math.diakrisis_primitive` stellen Carrier-Schnittstellen
bereit. Ihre Namen und booleschen Accessoren zertifizieren nicht die entsprechenden
mathematischen Ergebnisse. Beispielsweise belegt ein nichtnegatives
Abschlusstiefen-Feld (`closure-depth`) ohne die zugehörigen Darstellungs- und
Abschlussbeweise noch keine Zugehörigkeit zu einer semantischen Abschlussklasse.

## Aggregator-`theorem`-Deklarationen {#aggregator-theorem-declarations}

Das Kombinieren benannter Ergebnisse erfordert die Prüfung der exakten Typen und
Prämissen ihrer Anwendungen. Jede Abhängigkeit in einem `apply`-Graphen aufzulösen ist
nützlich, beweist aber nicht die aggregierte Folgerung. Dieselbe Regel gilt, wenn
einige Abhängigkeiten bereits über gültige native Zertifikate verfügen: Ihre Urteile
müssen mit den Aussagen übereinstimmen, die der aggregierte Beweis verwendet.

## Verwandte Bereiche {#related-surfaces}

- [Beweisexport](./proof-export.md): zugelassene Formate und quellverknüpfte Zertifizierung.
- [Framework-Axiome](./framework-axioms.md): explizites Vertrauensinventar.
- [Kernel-Modulkarte](./kernel-module-map.md): Prüfer und Diagnosemodule.
- [Audit-Protokoll](../architecture-types/audit-protocol.md): Evidenz und Exit-Verhalten pro Gate.
