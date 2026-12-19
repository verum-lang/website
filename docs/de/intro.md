---
sidebar_position: 1
title: Einführung
description: "Entdecken Sie die Verum-Sprachplattform – Sprache, Ausführung, Bibliotheken, Werkzeuge und Verifikation – und wählen Sie einen Einstiegspunkt."
slug: "/de/docs/intro"
locale: "de"
canonicalId: "intro"
canonicalSha256: "5381eb992a1f48c5"
---

# Die Verum-Sprachplattform {#the-verum-language-platform}

**Verum vereint eine Systemprogrammiersprache, eine Ausführungsengine, eine
Standardbibliothek, Entwicklerwerkzeuge und eine Verifikationsinfrastruktur
in einer einzigen Plattform.** Ihre zentrale Entwurfsfrage lautet, wie Typen,
Speicher, Abhängigkeiten, Verträge und Architektur über die gesamte
Lebensdauer eines Programms hinweg zusammenwirken.

Sie können mit gewöhnlichen Funktionen, Records und Pattern Matching
beginnen. Verfeinerungen drücken Einschränkungen für Werte aus; Kontexte
benennen Abhängigkeiten; Verträge und Beweise ermöglichen es Ihnen, stärkere
Eigenschaften zu formulieren und zu prüfen. Der Anspruch der Plattform besteht
darin, diese Schichten so eng miteinander zu verbinden, dass sich jede Aussage
über ein System sowohl bis zu seiner Implementierung als auch bis zu seiner
Validierung zurückverfolgen lässt.

## Einstiegspunkt wählen {#choose-a-starting-point}

| Ihr Ziel | Hier starten | Weiter mit |
|----------|--------------|------------|
| Ein Programm ausführen | [Installation](/de/docs/getting-started/installation) | [Ihre erste Stunde](/de/docs/getting-started/first-hour) |
| Die Syntax erlernen | [Sprachtour](/de/docs/getting-started/tour) | [Sprachreferenz](/de/docs/language/overview) |
| Eine Anwendung entwickeln | [Projektstruktur](/de/docs/getting-started/project-structure) | [Standardbibliothek](/de/docs/stdlib/overview) |
| Korrektheitsprüfungen hinzufügen | [Verfeinerungstypen](/de/docs/language/refinement-types) | [Verträge](/de/docs/verification/contracts) |
| Die Ausführung verstehen | [Laufzeitstufen](/de/docs/architecture/runtime-tiers) | [Kompilierungspipeline](/de/docs/architecture/compilation-pipeline) |
| Eine Diagnose untersuchen | [Diagnosen](/de/docs/reference/diagnostics) | [CLI-Referenz](/de/docs/reference/cli-commands) |

## Wie die Schichten zusammenspielen {#how-the-layers-fit-together}

### Sprache und Daten {#language-and-data}

Records, Summentypen und erschöpfendes Matching modellieren Ihre Fachdomäne.
Protokolle und Generics drücken wiederverwendbares Verhalten aus. `List`,
`Map`, `Set` und `Text` stellen ein gemeinsames Vokabular für Sammlungen
bereit, während `Result` und `Maybe` fehlbare Operationen und optionale Werte
abbilden.

Beginnen Sie mit [Typen](/de/docs/language/types) und erkunden Sie
anschließend [Protokolle](/de/docs/language/protocols) und
[Generics](/de/docs/language/generics). Qualifizierte Typnamen identifizieren
das Modul, dem eine Deklaration gehört; zwei Records mit identischen Feldern
können dennoch unterschiedliche Typen sein.

### Ausführung und Speicher {#execution-and-memory}

Der Compiler senkt Quellcode in VBC (Verum Bytecode) ab. Der Interpreter
führt diesen Bytecode direkt aus, während LLVM AOT ihn zu einem nativen
Programm kompiliert. Verwenden Sie explizite Modi, wenn Sie das Verhalten
vergleichen:

```bash
verum run --tier interpret events.vr
verum run --tier aot events.vr
```

Die Modi teilen sich dieselbe Sprache und Zwischendarstellung, ihre
Implementierungsabdeckung muss jedoch für den jeweils verwendeten Workload
bewertet werden. Der [Laufzeit-Leitfaden](/de/docs/architecture/runtime-tiers)
erläutert die Auswahl und die Einschränkungen der Modi.

Referenzqualifizierer beschreiben Zugriffs- und Prüfungsrichtlinien. Sie sind
vom Ausführungsmodus sowie von Eigentümerschaft und Ressourcenbereinigung
getrennt. Lesen Sie den [Referenz-Leitfaden](/de/docs/language/references),
bevor Sie sich auf einen Referenzqualifizierer verlassen, um eine
Lebensdauergarantie auszudrücken.

### Abhängigkeiten, Nebenläufigkeit und Bibliotheken {#dependencies-concurrency-and-libraries}

Die `using [...]`-Klausel einer Funktion benennt die benötigten Kontexte.
Dadurch werden Abhängigkeiten wie Protokollierung und Uhren Teil ihrer
Schnittstelle. Siehe das [Kontextsystem](/de/docs/language/context-system).

Auch Async-APIs besitzen Ausführungsverträge. In der aktuellen Implementierung
startet der Aufruf einer Async-Funktion ihren Rumpf sofort; gehen Sie nicht
davon aus, dass die Übergabe eines bereits berechneten Ergebnisses an einen
Timeout- oder Abbruch-Wrapper die ursprüngliche Operation unterbrechbar macht.
Der [Async-Leitfaden](/de/docs/language/async-concurrency) erläutert die
Operationsgrenzen.

Die [Standardbibliothek](/de/docs/stdlib/overview) umfasst grundlegende
Sammlungen, Ein-/Ausgabe, Nebenläufigkeit und Anwendungsmodule. Nutzen Sie die
Referenz und den dokumentierten Status jedes Moduls, um dessen API und
unterstützte Pfade zu bewerten.

### Verträge, Beweise und Architektur {#contracts-proofs-and-architecture}

Verfeinerungen legen Prädikate auf Typen fest. Verträge formulieren
Anforderungen und Nachbedingungen. Verifikationseinstellungen bestimmen, ob
eine Verpflichtung während der Ausführung geprüft, statisch entladen oder von
einem Zertifikat begleitet wird. Laufzeitprüfungen verursachen Laufzeitkosten;
Beweisgarantien hängen von der Eigenschaft, den unterstützten Konstrukten und
den angegebenen Annahmen ab.

Lesen Sie [Verträge](/de/docs/verification/contracts) für anwendungsbezogene
Eigenschaften, [Beweise](/de/docs/verification/proofs) für explizite
Beweisarbeit und den [vertrauenswürdigen Kernel](/de/docs/architecture/trusted-kernel)
für die Prüfungsgrenze. Die Verifikation einer Eigenschaft zertifiziert für
sich genommen weder den Compiler noch die Bibliotheken oder die
Bereitstellungsumgebung.

[Architektur als Typen](/de/docs/architecture-types) überträgt denselben
Gedanken auf Fähigkeiten, Abhängigkeiten und Grenzinvarianten.
Architekturaussagen und ihr Lebenszyklusstatus machen die beabsichtigte
Struktur überprüfbar.

### Werkzeuge und Entwicklungszyklus {#tools-and-the-development-loop}

Die CLI führt Kompilierung und Ausführung mit Befehlen für Formatierung,
Tests und Analyse zusammen. Die Editor-Integration nutzt den Language Server.
Starten Sie mit den [CLI-Werkzeugen](/de/docs/tooling/cli), der
[Editor-Unterstützung](/de/docs/tooling/lsp) oder der
[Befehlsreferenz](/de/docs/reference/cli-commands).

## Aktuelle Implementierung {#current-implementation}

**Bekannte Einschränkungen:** Die Abdeckung von Interpreter und nativem AOT
ist nicht austauschbar. Bei der nativen Ressourcenfreigabe sowie bei einigen
Kombinationen aus importierten generischen und aufrufbaren Typen bestehen noch
offene Korrektheitslücken. Das Vorhandensein einer API, eine erfolgreiche
Typprüfung oder ein bestandener Interpreterlauf belegen noch nicht, dass
dasselbe Programm für eine native Bereitstellung bereit ist. Konsultieren Sie
den [Ausführungs-Leitfaden](/de/docs/architecture/runtime-tiers) und
[Referenzen](/de/docs/language/references) zu den betroffenen Verträgen.

Für eine konkrete Bewertung erfassen Sie die Toolchain-Version, das Zielsystem,
den Ausführungsmodus und die Einstellungen; prüfen Sie die Erfolgs- und
Fehlerpfade des Programms in dieser Konfiguration. Überprüfen Sie sowohl die
beobachtbare Ausgabe und das Ressourcenverhalten als auch den Exit-Status des
Prozesses. Belassen Sie diese Prüfungen bei der Anwendung, sodass Änderungen
an der Toolchain anhand derselben Anforderungen bewertet werden können.

Industrielle Zuverlässigkeit ist das Entwicklungsziel der Plattform.
Einsatzbereitschaft ist eine Eigenschaft einer unterstützten Konfiguration und
eines validierten Workloads – mit expliziten Grenzen und Nachweisen hinter
den Garantien, auf die Sie sich stützen.
