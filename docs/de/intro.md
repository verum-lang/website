---
sidebar_position: 1
title: Einführung
description: Entdecken Sie die Verum-Sprachplattform – Sprache, Ausführung, Bibliotheken, Werkzeuge und Verifikation – und wählen Sie einen Einstiegspunkt.
slug: "/de/docs/intro"
locale: "de"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# Die Verum-Sprachplattform {#the-verum-language-platform}

**Verum vereint Systemprogrammiersprache, Ausführungsumgebung, Standardbibliothek,
Entwicklungswerkzeuge und Verifikationsinfrastruktur auf einer Plattform.** Ihre
zentrale Gestaltungsfrage lautet, wie Typen, Speicher, Abhängigkeiten,
Verträge und Architektur über die gesamte Lebensdauer eines Programms hinweg
zusammenwirken können.

Sie können mit gewöhnlichen Funktionen, Records und Pattern-Matching beginnen.
Verfeinerungen drücken Bedingungen an Werte aus; Kontexte benennen
Abhängigkeiten; Verträge und Beweise ermöglichen es, stärkere Eigenschaften zu
formulieren und zu prüfen. Der Anspruch der Plattform besteht darin, diese
Schichten so eng miteinander zu verbinden, dass sich eine Aussage über ein
System sowohl bis zu seiner Implementierung als auch bis zu seiner Validierung
zurückverfolgen lässt.

## Verum in 30 Sekunden {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

Speichern Sie dies als `order.vr` und führen Sie `verum run --interp order.vr`
aus (`--interp` ist die Kurzform für `--tier interpret` und gibt
`Order 1 paid: 42` aus) oder `verum verify order.vr`, um die
Verfeinerungstypen `Positive` statisch einzulösen. Eine einheitliche Form
`type ... is` deckt Verfeinerungstypen, Records und Summentypen ab;
`implement` bindet Methoden an; `match` prüft auf Vollständigkeit;
`print(f"...")` formatiert und schreibt Ausgaben ohne Makrosyntax.

## Einstiegspunkt wählen {#choose-a-starting-point}

| Ihr Ziel | Hier starten | Weiter mit |
|----------|--------------|------------|
| Umstieg von Rust, TypeScript, Go oder C++ | [Mentales Modell & Rosetta-Stein](/de/docs/getting-started/mental-model) | [Migrationsleitfäden](/de/docs/migrating/from-rust) |
| Ein Programm ausführen | [Installation](/de/docs/getting-started/installation) | [Ihre erste Stunde](/de/docs/getting-started/first-hour) |
| Die Syntax erlernen | [Sprachtour](/de/docs/getting-started/tour) | [Sprachreferenz](/de/docs/language/overview) |
| Eine Anwendung entwickeln | [Projektstruktur](/de/docs/getting-started/project-structure) | [Standardbibliothek](/de/docs/stdlib/overview) |
| Korrektheitsprüfungen hinzufügen | [Verfeinerungstypen](/de/docs/language/refinement-types) | [Verträge](/de/docs/verification/contracts) |
| Die Ausführung verstehen | [Laufzeitstufen](/de/docs/architecture/runtime-tiers) | [Kompilierungspipeline](/de/docs/architecture/compilation-pipeline) |
| Eine Diagnose untersuchen | [Diagnosen](/de/docs/reference/diagnostics) | [CLI-Referenz](/de/docs/reference/cli-commands) |

## Wie die Schichten zusammenspielen {#how-the-layers-fit-together}

### Sprache und Daten {#language-and-data}

Records, Summentypen und vollständiges Pattern-Matching modellieren Ihre
Fachdomäne. Protokolle und Generics drücken wiederverwendbares Verhalten aus.
`List`, `Map`, `Set` und `Text` bieten ein einheitliches Vokabular für
Sammlungen, während `Result` und `Maybe` fehlbare Operationen und optionale
Werte darstellen.

Beginnen Sie mit [Typen](/de/docs/language/types) und erkunden Sie
anschließend [Protokolle](/de/docs/language/protocols) sowie
[Generics](/de/docs/language/generics). Qualifizierte Typnamen identifizieren
das Modul, dem eine Deklaration gehört; zwei Records mit identischen Feldern
können dennoch unterschiedliche Typen sein.

### Ausführung und Speicher {#execution-and-memory}

Der Compiler übersetzt Quelltext in Verum-Bytecode. Der Interpreter führt
diesen Bytecode direkt aus, während LLVM-AOT ihn in ein natives Programm
kompiliert. Verwenden Sie explizite Modi, wenn Sie das Verhalten vergleichen:

```bash
verum run --tier interpret events.vr   # Kurzform: verum run --interp events.vr
verum run --tier aot events.vr         # Kurzform: verum run --aot events.vr
```

`--interp` und `--aot` sind Kurzformen für `--tier interpret` und `--tier aot`.
Beide Modi teilen sich eine Sprache und eine Zwischendarstellung, ihre
Implementierungsabdeckung muss jedoch für Ihre jeweilige Arbeitslast bewertet
werden. Der [Laufzeitleitfaden](/de/docs/architecture/runtime-tiers) erläutert
die Auswahl des Modus und bestehende Einschränkungen.

Referenzqualifizierer beschreiben Zugriffs- und Prüfungsrichtlinien. Sie sind
sowohl vom Ausführungsmodus als auch von Eigentümerschaft und Ressourcenfreigabe
getrennt. Lesen Sie den [Referenzleitfaden](/de/docs/language/references),
bevor Sie sich auf einen Referenzqualifizierer verlassen, um eine
Lebensdauergarantie auszudrücken.

### Abhängigkeiten, Nebenläufigkeit und Bibliotheken {#dependencies-concurrency-and-libraries}

Die `using [...]`-Klausel einer Funktion benennt die benötigten Kontexte.
Dadurch werden Abhängigkeiten wie Protokollierung oder Uhren Teil ihrer
Schnittstelle. Siehe das [Kontextsystem](/de/docs/language/context-system).

Auch asynchrone APIs besitzen Ausführungsverträge. In der aktuellen
Implementierung startet der Aufruf einer `async`-Funktion ihren Rumpf
unverzüglich (eager); gehen Sie nicht davon aus, dass das Übergeben eines
bereits berechneten Ergebnisses an einen Timeout- oder Abbruch-Wrapper die
ursprüngliche Operation unterbrechbar macht. Der
[Leitfaden zur Nebenläufigkeit](/de/docs/language/async-concurrency) erläutert
Operationsgrenzen.

Die [Standardbibliothek](/de/docs/stdlib/overview) umfasst grundlegende
Sammlungen, E/A, Nebenläufigkeit und Anwendungsmodule. Nutzen Sie die Referenz
und den dokumentierten Status jedes Moduls, um dessen API und unterstützte
Pfade zu beurteilen.

### Verträge, Beweise und Architektur {#contracts-proofs-and-architecture}

Verfeinerungen legen Prädikate auf Typen fest. Verträge formulieren
Vorbedingungen und Nachbedingungen. Verifikationseinstellungen bestimmen, ob
eine Verpflichtung zur Laufzeit geprüft, statisch eingelöst oder durch ein
Zertifikat begleitet wird. Laufzeitprüfungen verursachen Laufzeitkosten;
Beweisgarantien hängen von der Eigenschaft, den unterstützten Konstrukten und
den angegebenen Annahmen ab.

Lesen Sie [Verträge](/de/docs/verification/contracts) für Eigenschaften auf
Anwendungsebene, [Beweise](/de/docs/verification/proofs) für explizite
Beweisarbeit sowie den
[vertrauenswürdigen Kernel](/de/docs/architecture/trusted-kernel) für die
Prüfgrenze. Die Verifikation einer Eigenschaft zertifiziert für sich genommen
weder den Compiler noch die Bibliotheken oder die Bereitstellungsumgebung.

[Architektur als Typen](/de/docs/architecture-types) überträgt denselben Ansatz
auf Fähigkeiten, Abhängigkeiten und Grenzinvarianten. Architekturaussagen und
ihr Lebenszyklusstatus machen die beabsichtigte Struktur inspizierbar.

### Werkzeuge und Entwicklungszyklus {#tools-and-the-development-loop}

Die CLI führt Kompilierung und Ausführung mit Befehlen für Formatierung,
Tests und Analyse zusammen. Für einen integrierten lokalen Workspace mit
Editor, Quellarchitektur-Ansicht und quellgebundenen Ausführungsergebnissen
starten Sie **Verum Studio** mit `verum studio .` (siehe die
[Studio-Übersicht](/de/studio) und das [Studio-Handbuch](/de/docs/tooling/studio)).
Die Editor-Integration nutzt den Language Server. Beginnen Sie mit den
[CLI-Werkzeugen](/de/docs/tooling/cli), der
[Editor-Unterstützung](/de/docs/tooling/lsp) oder der
[Befehlsreferenz](/de/docs/reference/cli-commands).

## Aktuelle Implementierung {#current-implementation}

**Bekannte Einschränkungen:** Die Abdeckung von Interpreter und nativem AOT ist
nicht austauschbar. Bei der nativen Ressourcenfreigabe sowie bei einigen
Kombinationen aus importierten generischen und aufrufbaren Typen bestehen
noch offene Korrektheitslücken. Das Vorhandensein einer API, eine erfolgreiche
Typprüfung oder ein erfolgreicher Interpreterlauf belegen nicht, dass
dasselbe Programm für eine native Bereitstellung bereit ist. Konsultieren Sie
den [Ausführungsleitfaden](/de/docs/architecture/runtime-tiers) und
[Referenzen](/de/docs/language/references) für die betroffenen Verträge.

Für eine konkrete Evaluierung erfassen Sie Toolchain-Version, Zielplattform,
Ausführungsmodus und Einstellungen; testen Sie die Erfolgs- und Fehlerpfade des
Programms in genau dieser Konfiguration. Prüfen Sie neben dem
Prozess-Exit-Status auch die beobachtbare Ausgabe und das Ressourcenverhalten.
Bewahren Sie diese Prüfungen bei der Anwendung auf, damit Änderungen an der
Toolchain anhand derselben Anforderungen bewertet werden können.

Industrielle Zuverlässigkeit ist das technische Ziel der Plattform.
Einsatzreife ist eine Eigenschaft einer unterstützten Konfiguration und einer
validierten Arbeitslast – mit expliziten Grenzen und Nachweisen hinter den
Garantien, auf die Sie sich stützen.
