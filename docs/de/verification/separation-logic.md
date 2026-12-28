---
sidebar_position: 10
title: "Separationslogik"
description: "Exakter Heap-Besitz, unterstützte Separationszusicherungen und die Grenze zwischen SMT-Folgerung und Programmverifikation."
slug: "/de/docs/verification/separation-logic"
locale: "de"
canonicalId: "verification/separation-logic"
canonicalSha256: "e8338af9d44f4fb7"
---

# Separationslogik {#separation-logic}

Separationslogik beschreibt, was ein Programm im Speicher besitzt. Eine
Points-to-Zusicherung besitzt eine Zelle; trennende Konjunktion kombiniert
Zusicherungen über disjunkte Zellen. Dadurch wird lokales Schließen möglich: Eine
Operation kann einen unbeteiligten Bereich erhalten, ohne jede Zelle in diesem Bereich
zu beschreiben.

Verums SMT-Separationskodierer prüft Implikationen zwischen Heap-Zusicherungen. Er
verifiziert für sich allein weder die Ausführung eines Funktionskörpers noch erzeugt er
einen kernelgeprüften Beweis. Diese Unterscheidung ist wichtig bei der Wahl der
Evidenz, die für eine Speichersicherheitsbehauptung benötigt wird.

## Schnellstart {#quick-start}

Mutieren Sie disjunkte Felder exklusiv über eine einzelne `&mut`-Referenz
(`swap_slots`) ohne Aliasing-Konflikte:

```verum
type SlotPair is { left: Int, right: Int };

fn swap_slots(p: &mut SlotPair) {
    let tmp = p.left;
    p.left = p.right;
    p.right = tmp;
}

fn main() {
    let mut pair = SlotPair { left: 10, right: 20 };
    swap_slots(&mut pair);
    assert_eq(pair.left, 20);
    assert_eq(pair.right, 10);
    print(f"separation ok: ({pair.left}, {pair.right})");
}
```

## Beziehung zu Verums Standardbibliothek und Verifikationsschichten {#relationship-to-stdlib}

| Schicht | Speicherort | Was sie bereitstellt |
|---|---|---|
| Algebraisches Separationslogik-Modell | [`core.logic.separation`](/de/docs/stdlib/logic) | Reine Verum-Datentypen (`HeapPredicate`, trennende Konjunktion, Frame-Rule-Modell) für Benutzerwerkzeuge und Tests |
| SMT-Entailment-Kodierer (diese Seite) | `verum_smt::separation_logic::SepLogicEncoder` | Automatisierte Solver-Prüfungen (`Valid` / `Invalid` / `Unknown`) über `PartialHeap`-Zusicherungen |
| Heap-Tripel auf Programmebene | `verum_verification::separation_logic::verify_triple` | Einzelne explizite Heap-Befehlsprüfung über derselben räumlichen Algebra |
| Vertrauenswürdige Beweisakzeptanz | `verum_kernel` | Unabhängige Kernel-Neuprüfung, erforderlich für zertifizierte Beweisbehauptungen |

## Heap-Zusicherungen {#heap-assertions}

Das Entailment-Backend ist `verum_smt::separation_logic::SepLogicEncoder`. Seine
räumlichen Operationen nutzen die gemeinsame Algebra
`verum_smt::partial_heap::PartialHeap`. Sie stellt einen partiellen Heap über ein
Werte-Array und eine boolesche Allokationskarte dar, beide indiziert durch
64-Bit-Adressen. Werte sind 64-Bit-Wörter. Nur allokierte Zellen gehören zum Heap.

Die folgende Notation beschreibt Logik, keine ausführbare Verum-Syntax.

| Zusicherung | Bedeutung |
|-----------|---------|
| `emp` | Der besessene Bereich ist leer. |
| `x ↦ v` | Der besessene Bereich enthält genau `x`, dessen Wert `v` ist. |
| `P ∗ Q` | Der gesamte besessene Bereich zerfällt in zwei disjunkte Teile, die `P` und `Q` erfüllen. |
| `P ∧ Q`, `P ∨ Q` | Gewöhnliche Konjunktion oder Disjunktion auf demselben Heap. |
| `pure(b)` | Eine vom Heap-Besitz unabhängige boolesche Proposition. Sie erfordert keinen leeren Heap. |
| `∃x. P`, `∀x. P` | Quantifizierung über Wortwerte, mit lexikalischer Bindung und Verschattung (Shadowing). |
| `P −∗ Q` | Jede disjunkte Erweiterung, die `P` erfüllt, lässt den kombinierten Heap `Q` erfüllen. |
| Benanntes Prädikat | Eine opake Relation ihres Namens, aller Argumente und des besessenen Heaps. Sie kann nicht auf unbesessene Werte zugreifen. |

Beispielsweise erfordert `x ↦ a ∗ y ↦ b` unterschiedliche Adressen und besitzt genau
zwei Zellen. Es impliziert nicht `x ↦ a`: Diese Folgerung würde die zweite besessene
Zelle verwerfen. Im Gegensatz dazu haben `P ∗ emp` und `emp ∗ P` dieselbe Bedeutung wie
`P`. Die Zerlegungszeugen sind lokal für jede Zusicherung, einschließlich der
Zusicherungen in der Folgerung.

Wiederholte freie Variablen behalten ihre Identität über eine Verpflichtung hinweg.
Gebundene Variablen verdecken eine äußere Variable nur innerhalb des Körpers ihres
Quantors. Benannte Prädikate haben keine implizite Definition: Das Annehmen eines
Prädikats belegt keinen anderen Namen, keine anderen Argumente und keine bestimmte Form.

## Skalare Ausdrücke und nicht unterstützte Layouts {#scalar-expressions-and-unsupported-layouts}

Der Kodierer akzeptiert boolesche Logik, Wortgleichheit und vorzeichenbehaftete
Vergleiche sowie Wortaddition, -subtraktion, -multiplikation und -negation. Arithmetik
erfolgt modulo der 64-Bit-Wortbreite. Ganzzahlliterale müssen in den vorzeichenbehafteten
64-Bit-Bereich passen und unsuffigiert oder explizit `i64` sein. Andere Breiten,
vorzeichenlose Suffixe, Einheitensuffixe, beliebige Aufrufe und nicht unterstützte
Ausdrucksformen erzeugen einen Kodierungsfehler. Eine Variable kann in derselben
Verpflichtung nicht zugleich ein Boolescher Wert und ein Wort sein. Dies ist die
Semantik des Kodierers, keine Übersetzungsgarantie für beliebige Quelltypen oder
geprüfte Arithmetik.

Der Basisfall des leeren Listensegments erfordert gleiche Endpunkte und einen leeren
Heap. Nichtleere Listensegmente, Bäume, Blöcke und Array-Segmente haben in diesem
Kodierer keine exakte Layout-/Domänendefinition und werden zurückgewiesen. Das Erhöhen
eines Entfaltungsbudgets liefert diese fehlende Definition nicht nach. Das Erreichen
eines Arbeitslimits ersetzt eine unfertige Zusicherung niemals durch `true`.

## Ergebnisse und Evidenz {#results-and-evidence}

`verify_entailment` fragt, ob das Antezedens und die negierte Folgerung gleichzeitig
gelten können:

| Ergebnis | Interpretation |
|--------|----------------|
| `Valid` | Der Solver befand die kodierte Gegenbeispiel-Bedingung für unerfüllbar. |
| `Invalid` | Der Solver fand ein Gegenbeispiel zur kodierten Implikation. |
| `Unknown` | Der Solver konnte nicht entscheiden, einschließlich Timeout oder unvollständiger Theorieunterstützung. |
| Kodierungsfehler | Die Zusicherung verwendet eine Semantik, die der Kodierer nicht darstellen kann. |

Die explizite AST-Interpretations-API in `verum_smt::separation_recognizer` bildet
Kodierungsfehler auf `Unknown` ab. Sie löst keine Quelldeklarationen auf. Ein
Solver-Ergebnis ist Evidenz über die kodierten Zusicherungen. Kernel-Zertifizierung
erfordert zusätzlich einen Beweis derselben Proposition, den der Kernel prüft.

## Explizite Heap-Befehle {#explicit-heap-commands}

Die Rust-Kompatibilitäts-API `verum_verification::separation_logic::verify_triple` und
ihre solvergestützte Diagnosevariante prüfen einen einzelnen expliziten Heap-Befehl
mit derselben räumlichen Algebra. Dieses Frontend verwendet mathematische
Ganzzahladressen und -werte. Es wandelt sie weder stillschweigend in umlaufende
Maschinenwörter um noch stellt es eine Entsprechung zu einem beliebigen
Verum-Funktionskörper her.

Ein Schreibzugriff aktualisiert den adressierten Wert und erhält die übrigen Zellen.
Ein Lesezugriff weist dem Ziel nach Auswertung der Adresse den ausgewählten Wert zu;
ein `free` entfernt diese Zelle aus dem besessenen Bereich. Jede Operation muss
Besitz nachweisen, selbst wenn die Nachbedingung `true` lautet. Allokation erfordert
eine verfügbare Adresse, erhält belegte Zellen und prüft die Nachbedingung für jede
frische Wahl. Erschöpfung kann die Verpflichtung nicht vakuös bestehen lassen.

Unterstützte skalare Terme sind Ganzzahlliterale und -variablen, Addition,
Subtraktion, Multiplikation, Negation, Absolutwert und Fallunterscheidungen über
unterstützte Ganzzahlvergleiche. Räumliche Quantoren binden Ganzzahlen lexikalisch.
Felder benötigen ein deklariertes Layout; strukturierte und boolesche Heap-Werte
benötigen eine explizite Darstellung. Die API lehnt diese fehlenden Interpretationen
und nicht unterstützten reinen Formeln ab. Solver-Unsicherheit bleibt ein Fehler.
Ältere Helfer zur symbolischen Formelgenerierung werden von diesem
Befehlsverifikationspfad nicht abgedeckt.

## Quellintegration und lokales Schließen {#source-integration-and-local-reasoning}

Quelltheoreme und die allgemeine SMT-Übersetzung belassen Funktionsaufrufe in ihrer
deklarierten Form. Namen wie `emp` und `points_to` verleihen keine besondere logische
Autorität. Der Theoremverifizierer prüft die tatsächliche Proposition und ihren
Beweiskörper; übereinstimmende Vor- und Nachbedingungen können diese Proposition nicht
ersetzen und keine scheiternde Taktik umgehen.

Der Compiler liefert eine `ProofSummary` mit dem elaborierten Ziel, den anfänglichen
Hypothesen und der Evidenzart: Annahme, Entlastung durch Taktik oder explizite
Zulassung. Diese Metadaten sind kein Kernel-Zertifikat. Eine deklarationsgebundene
Elaboration räumlicher Prädikate und eine separationsspezifische Beweiskette von der
Quelle zum Kernel sind noch nicht implementiert. Verwenden Sie die explizite
SMT-Zusicherungs-API nur mit ihrer dokumentierten Interpretation.

Die Träger `HeapPredicate` und `HoareTriple` in `core/logic/separation.vr` und
`verum_kernel::separation_logic` beschreiben Zusicherungen und Tripel. Ihre Existenz
belegt weder eine verlustfreie Elaboration von Text-Payloads noch eine
Körperverifikation oder ein Beweis-Replay. Opaker Text ist kein ausführbares
Heap-Modell.

Die Frame-Regel erhält einen unbeteiligten Heap-Bereich, wenn eine Operation ihn nicht
verändern kann. Die Anwendung dieser Regel auf reale Programme erfordert vollständige
Besitz-Footprints und die tatsächlichen Speicherzugriffe der Operation. Die
vorhandenen Footprint-Helfer belegen dies für beliebige Layouts oder benannte
Prädikate noch nicht. Allgemeines automatisches Framing und Array-Bereichsbeweise
sollten aus der hier beschriebenen Basisunterstützung für Entailment nicht
vorausgesetzt werden.

Für gewöhnliche Programmverträge beginnen Sie mit [Verträge](./contracts.md).
Für Beweisevidenz und deren Vertrauensgrenze siehe [Vertrauenswürdiger Kernel](./trusted-kernel.md).
