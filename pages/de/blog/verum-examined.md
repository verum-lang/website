---
id: "page:/de/blog/verum-examined"
slug: "/de/blog/verum-examined"
title: "Verum im Detail: Programmintention prüfbar machen"
description: "KI-Agenten erleichtern die gemeinsame Erstellung von Code, Tests und Erklärungen. Sie erleichtern es aber auch, dass dasselbe Missverständnis in allen dreien auftritt. Eine überzeugende Erklärung und eine grüne Testsuite"
tags: ["design", "philosophy", "verification", "llm", "types", "memory"]
locale: "de"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9026aa5a4b5bc8a"
---

# Verum im Detail: Programmintention prüfbar machen {#verum-examined-making-program-intent-checkable}

*Veröffentlicht 2026-04-17 · Verum Team*

KI-Agenten erleichtern die gemeinsame Erstellung von Code, Tests und Erklärungen. Sie erleichtern es aber auch, dass dasselbe Missverständnis in allen dreien auftritt. Eine überzeugende Erklärung und eine grüne Testsuite können mit einer Implementierung übereinstimmen und zugleich der Anforderung widersprechen.

Verum ist eine Sprachplattform, die rund um eine praktische Antwort darauf entwickelt wird: mehr von der Intention eines Programms in Formen zu bringen, die Werkzeuge prüfen können, und die Aussagekraft jedes Ergebnisses explizit zu machen. Systemprogrammierung, Verträge, Theoremdeklarationen, Architekturanalyse und Beweis-Replay gehören in einen zusammenhängenden Workflow.

Das ist die Richtung der Plattform. Es ist keine Behauptung, dass jedes Verum-Programm, jede Standardbibliotheks-Operation, jedes Backend oder jeder mathematische Korpus bereits verifiziert sei. Verum zu verstehen bedeutet, sowohl seine Mechanismen als auch die Grenzen zwischen ihnen zu verstehen.

## Eine Sprachoberfläche, die Intention offenlegt {#a-language-surface-that-exposes-intent}

Verum verwendet Records, Varianten, Protokolle, Funktionen, Module und explizite Abhängigkeiten. Ein Record wird mit `type … is` eingeführt, eine Protokollimplementierung mit `implement` und eine Modulabhängigkeit mit `mount`. Compile-Time-Attribute nutzen `@`; es gibt kein Makroaufruf-Suffix im Rust-Stil.

Die [Grammatik](https://github.com/verum-lang/verum/blob/main/grammar/verum.ebnf) ist die Syntaxreferenz. Sie ist präziser als der Slogan, Verum habe nur drei Schlüsselwörter: `let`, `fn` und `is` bilden das Kernvokabular, doch weitere Kontrollfluss- und sonstige Wörter sind an bestimmten Positionen reserviert. Eine vertraute Schreibweise aus einer anderen Sprache ist nicht automatisch gültiges Verum.

Das Gestaltungsprinzip ist semantische Ehrlichkeit. Ein Name soll ein Konzept erklären; eine Annotation soll eine nachvollziehbare Verpflichtung erzeugen; eine Diagnose soll benennen, was fehlgeschlagen ist. Dies ist ein Maßstab, an dem die Implementierung getestet werden muss, keine Garantie, die man schon durch das Aussprechen des Prinzips erhält.

## Typen und Verträge machen Anforderungen inspizierbar {#types-and-contracts-make-requirements-inspectable}

Eine Verfeinerung (Refinement) fügt einem Typ ein Prädikat hinzu. Beispielsweise kann ein Portwert seinen zulässigen Bereich mitführen:

```verum
type Port is Int { 1 <= self && self <= 65535 };

fn preserve_port(port: Port) -> Port {
    port
}
```

Der nützliche Schritt liegt darin, den Bereich aus verstreuten Kommentaren in eine API zu verlagern. Ob eine bestimmte Verpflichtung entlastet wird, hängt vom Verifikationsmodus, dem unterstützten Ausdrucksfragment und dem beteiligten Beweispfad ab. Ein beliebiges Prädikat über einer Collection, einem fremden Aufruf oder einer rekursiven Funktion wird nicht dadurch entscheidbar, dass es in geschweiften Klammern steht.

Verum bietet außerdem `requires`- und `ensures`-Verträge, Theoremdeklarationen und Taktiken wie `omega`, `simp` und `auto`. Sie stellen verschiedene Möglichkeiten bereit, Verpflichtungen auszudrücken und zu entlasten. Die Namen von Taktiken beschreiben eine Benutzerschnittstelle; sie implizieren nicht dieselben Algorithmen oder dieselbe Vollständigkeit wie gleichnamige Taktiken in einem anderen Beweiser. Siehe [Refinement-Reflection](/de/docs/verification/refinement-reflection) für die unterstützte Verbindung zwischen Funktionsrümpfen und logischen Ausdrücken.

Für Systemcode zählt die arithmetische Interpretation. Ein Theorem über mathematische Ganzzahlen etabliert nicht automatisch das Verhalten einer Maschinenoperation fester Breite. Überlauf, Vorzeichenbehaftetheit, Abschneiden (Truncation) und das gewählte Backend müssen in der jeweiligen Semantik erscheinen. Ebenso benötigt eine Zusicherung über einen Heap eine Eigentümerschafts- und Layout-Semantik, nicht bloß eine ganzzahlige Adresse.

## Verifikationsergebnisse haben unterschiedliche Bedeutungen {#verification-results-have-different-meanings}

Verum unterstützt Verifikationsstrategien darunter `runtime`, `static`, `formal`, `thorough` und `certified`. Die [Verifikationspipeline](/de/docs/architecture/verification-pipeline) beschreibt deren Implementierung und unterstützte Routen. Die Strategiewahl ist eine Anforderung an die Art der Prüfung; ein stärker klingender Name ist noch kein Nachweis, dass jede angeforderte Verpflichtung behandelt wurde.

Drei Unterscheidungen sind in der Praxis entscheidend:

| Ergebnis | Was es etabliert | Was weiterhin Evidenz benötigt |
|---|---|---|
| Eine Quelldatei wird geparst und typgeprüft | Das akzeptierte Programm erfüllt die ausgeführten Prüfungen | Das beabsichtigte Verhalten, ausgelassene Verträge und Ausführungspfade |
| Eine Taktik entlastet eine Aussage | Das deklarierte Ziel folgt über diesen Beweissuchpfad und seine Annahmen | Ein abspielbares Zertifikat und die Korrespondenz zur beabsichtigten Anforderung |
| Ein Kernel akzeptiert ein Beweisartefakt | Die kodierte Aussage folgt unter diesem Kernel und dieser Axiomgrenze | Dass die Aussage die Implementierung und das ausgerollte Artefakt modelliert |

Der Compiler selbst trifft diese Unterscheidung: [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs) ist Verifikationsmetadaten-Information, kein abspielbares Kernel-Zertifikat. Ein fehlgeschlagener ausgeschriebener Theorembeweis ist auf dem SMT-gestützten Beweispfad ein Kompilierungsfehler; ein zugestandener (admitted) Beweis trägt eine Warnung über einen unvollständigen Beweis. Diese Ausgänge müssen in der Release-Richtlinie unterscheidbar bleiben.

Externes Beweis-Replay liefert eine weitere nützliche Grenze. Verums Lean-Modelle umfassen exakte endliche Wahrscheinlichkeitsgesetze, Zustandsübergänge, Eigentümerschaftsbeziehungen und injektive Kodierungen. Einige verfügen über Adapter, die eingefrorene native Exporte mit dem Modell abgleichen. Das ist konkrete Verifikationsarbeit, doch weder ein Exportformat noch ein erfolgreiches endliches Replay beweist beliebige Quellcode-zu-Maschinencode-Korrektheit. Siehe [Differenzielle Drei-Kernel-Prüfung](/de/docs/architecture/three-kernel-differential) für eine verwandte Unterscheidung: Unabhängige Implementierungen können Abweichungen aufdecken, während Übereinstimmung allein nicht beweist, dass eine gemeinsame Spezifikation richtig ist.

## Speichersicherheit hat ein explizites Kostenmodell {#memory-safety-has-an-explicit-cost-model}

Verums Referenzvokabular trennt drei Optionen:

| Referenzform | Vorgesehene Disziplin |
|---|---|
| `&T`, `&mut T` | CBGR (Capability-basierte Generationenreferenzen), mit Laufzeitvalidierung wo erforderlich |
| `&checked T` | Eine Referenz, deren erforderliche Sicherheitsbedingungen durch Compiler-Analyse nachgewiesen sind |
| `&unsafe T` | Explizite Verantwortung für Sicherheit außerhalb dieser automatischen Garantien |

Generationenidentitäten helfen, veraltete Referenzen aufzuspüren; Capabilities beschreiben zulässige Operationen. Die Compiler-Analyse kann Prüfungen entfernen, wenn die nötigen Bedingungen nachgewiesen sind. Das ist ein technischer Kompromiss zwischen statischem Schließen, Laufzeitprüfung und expliziten unsicheren Grenzen.

Es ist nicht sinnvoll, einer Referenzform einen universellen Nanosekundenwert zuzuweisen. Das Ergebnis hängt von Target, Optimierung, Zugriffsmuster, Instrumentierung und davon ab, welche Prüfungen tatsächlich verbleiben. Ebenso wenig beweist das Vorhandensein eines CBGR-Typs, dass jedes zeigererzeugende Intrinsic, jeder fremde Aufruf oder jedes AOT-Lowering seine Repräsentation bewahrt. Die [Speichersicherheits-Referenz](/de/docs/language/cbgr) und backend-spezifische Tests sind die passenden Stellen, um eine konkrete Nutzung zu bewerten.

## Abhängigkeiten, Berechnung und Architektur beantworten verschiedene Fragen {#dependencies-computation-and-architecture-answer-different-questions}

Eine `using [...]`-Klausel beschreibt Kontextanbieter, die eine Funktion benötigt. Berechnungseigenschaften von Funktionen beschreiben Aspekte ihrer Ausführung. Architektonische Capabilities beschreiben zulässige Operationen und Grenzen. Diese stehen miteinander in Beziehung, doch keines kann das andere ersetzen.

Einen Datenbank-Anbieter zu injizieren besagt beispielsweise, woher eine Operation eine Abhängigkeit bezieht. Es begründet weder Autorisierung noch Transaktionsatomarität noch sicheren Abbruch. Eine Architekturdeklaration kann diese Verpflichtungen sichtbar machen; ein Vertrag oder Übergangsmodell muss das relevante Verhalten beschreiben; die Implementierung und ihre Fehlerpfade müssen es erfüllen.

Sprache und Standardbibliothek enthalten Maschinerie für Nebenläufigkeit, Abbruch, Supervision und Ausführungsumgebungen. Ihre Existenz ist nützlich, aber eine Deklaration oder Laufzeit-Datenstruktur ist kein Beweis für Fehlertoleranz. Ein Dienst benötigt weiterhin die Validierung von Scheduling, Ressourcenerschöpfung, partieller E/A, Herunterfahren und Wiederherstellung auf seinem gewählten Ausführungspfad. Siehe [Architektur als Typen](/de/blog/architecture-as-types) dazu, wie Deklarationen und Evidenz zusammenwirken sollten.

## Eine Kompilierungsarchitektur, getrennt validierte Ausführungen {#one-compilation-architecture-separately-validated-executions}

Verum folgt dem Prinzip VBC-first: Die Haupt-Kompilierungspipeline erzeugt VBC (Verum Bytecode), der interpretiert oder über das native Backend abgesenkt (lowered) wird. Ein gemeinsames Frontend reduziert duplizierte Sprachmaschinerie. Es macht den Interpreter und die AOT-Implementierung jedoch nicht automatisch per Konstruktion äquivalent.

Jede Operation benötigt weiterhin konsistente Repräsentation, konsistenten Dispatch, konsistentes Fehlerverhalten und konsistente Plattforminteraktion. Differenzielle Tests, Prüfungen des Intrinsic-Vertrags sowie explizite Ablehnungen für nicht unterstützte Operationen helfen, Abweichungen zu erkennen. Ein erfolgreicher Interpreter-Test ist Evidenz über diese Ausführung; eine Aussage über nativen Code benötigt eine eigene Ausführung oder ein begründetes Korrespondenzargument. Die [Kompilierungspipeline](/de/docs/architecture/compilation-pipeline) erläutert diese Aufteilung.

Die Standardbibliothek ist größtenteils in Verum geschrieben und ruft Laufzeit-Intrinsics sowie Plattformschnittstellen auf. Die strikte **Anforderung ohne libc (Zero-libc) gilt für generierte AOT-Artefakte**, vorbehaltlich der dokumentierten macOS-System-ABI-Ausnahme. Die Host-CLI und der Interpreter dürfen Basis-OS-Bibliotheken nutzen und unterliegen einer separaten Portabilitätsanforderung auf sauberen Systemen. Die [Zero-libc-Referenz](/de/docs/architecture/no-libc-architecture) dokumentiert Implementierungslücken und Artefaktprüfungen; eine Richtlinie auf Quellebene ersetzt nicht die Inspektion eines erzeugten Binaries.

## Pakete und Grundlagen brauchen eine auditierbare Vertrauensgrenze {#packages-and-foundations-need-an-auditable-trust-boundary}

Ein `cog` ist Verums Paketeinheit. Code gemeinsam mit Typmetadaten, Provenienz, Signaturen und Beweisartefakten zu verpacken ist Teil der Ausrichtung der Plattform. Diese Bestandteile begründen unterschiedliche Eigenschaften: Eine Signatur kann ein Artefakt authentifizieren, während sich ein Beweis auf eine Aussage bezieht. Keines beweist das andere.

Ebenso hält eine Framework-Annotation eine logische Abhängigkeit fest; sie beweist nicht die zitierte Mathematik. Ein Beweiskorpus muss seine Annahmen, geprüften Theoremaussagen, ungelösten Verpflichtungen und Replay-Ergebnisse offenlegen. Abhängige oder kubische Konstrukte, architektonische Grundlagenprofile oder ein fremdes Exportziel zu unterstützen zertifiziert weder ein gesamtes mathematisches Rahmenwerk noch jede Übersetzung zwischen Grundlagen.

Die maßgebliche Frage für einen Abnehmer ist konkret: Welche Aussage wurde geprüft, unter welchen Axiomen, von welchem Prüfer, gegen welches Artefakt? Verums [Leitfaden zu Beweiskorpora](/de/docs/verification/proof-corpora) und die [Diskussion über den vertrauenswürdigen Kernel](/de/docs/verification/trusted-kernel) sollten mit dieser Frage im Blick gelesen werden.

## Die Plattform, die wir bauen {#the-platform-we-are-building}

Ziel ist es, Entwicklern zu ermöglichen, eine Invariante einmal zu formulieren und über Implementierung, Testen, Beweisen, Optimierung und Distribution hinweg wiederzuverwenden. KI-Agenten können dann Code- und Beweiskandidaten vorschlagen, während mechanisch geprüfte Verpflichtungen eingrenzen, was als Abschluss gilt.

Das produktiv zu machen erfordert mehr als nur das Hinzufügen von Theoremsyntax. Es erfordert brauchbare Vertragsbibliotheken, exakte Modelle der Auswirkungen auf den Programmzustand, verlässliche Diagnosen, erschwingliche inkrementelle Prüfung und Korrespondenz zwischen Beweisen und ausgeführtem Code. Das sind aktive Implementierungsaufgaben.

Verum soll Vertrauen verdienen, indem es seine Evidenz inspizierbar und seine fehlenden Garantien sichtbar macht. Die [Sprachtour](/de/docs/getting-started/tour) führt in die Oberfläche ein; [warum ein grüner Build nicht ausreicht, wenn Agenten die Tests schreiben](/de/blog/ai-agents-tests-and-proofs) erläutert den Verifikations-Workflow, auf den diese Plattform hinarbeitet.
