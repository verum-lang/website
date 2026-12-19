---
sidebar_position: 1
title: Konstruktionsprinzipien
description: Die Konstruktionsprinzipien, die jede Entscheidung in Verum prägen — Pay-for-what-you-use, semantische Ehrlichkeit, dreiachsiger Abschluss, keine versteckte Laufzeit und die Prinzipien, mit denen eine einzige Quelle von Mikrocontroller-Firmware bis zu verifizierten Theoremkorpora reicht.
locale: "de"
canonicalId: "foundations/principles"
canonicalSha256: "ef29d40bbe8675e8"
slug: "/de/docs/foundations/principles"
---

# Konstruktionsprinzipien {#engineering-principles}

Verum ist eine maximal ausdrucksstarke Allzweck-Systemsprache.
Seine Prinzipien sind als **Einschränkungen** formuliert —
technische Gesetze, die eine Grenze ziehen und eine konkrete
Konsequenz in der Grammatik, dem Typsystem, dem Speichermodell,
der Laufzeit und der Toolchain haben. Keines davon ist eine bloße
Stilpräferenz. Jedes einzelne ist dafür verantwortlich, dass die
Sprache über Embedded-Firmware, Anwendungscode,
Korrektheits-Engineering und reine Mathematik skaliert — alles aus
derselben Quelle.

Die Prinzipien greifen ineinander. Entfernt man eines davon,
verändert sich die Sprache; schwächt man eines ab, verschiebt sich
das Zielpublikum. Sie werden hier in der Reihenfolge dargestellt,
in der Lesende ihnen beim Schreiben von Code begegnen.

## 1. Zahle nur für das, was du nutzt {#1-pay-only-for-what-you-use}

Die bestimmende Kostendisziplin einer Systemsprache lautet: *Was
kostet dieses Konstrukt, wenn ich es nicht verwende?* Verums
Antwort lautet: **null, per Konstruktion, auf jeder Schicht**.

- Eine Funktion ohne Annotationen führt denselben Maschinencode
  aus, den die entsprechende C- / Rust- / Zig-Funktion ausführen
  würde. Es gibt keine versteckte Laufzeitprüfung, keine
  Schattenallokation, keine implizite Ausnahmemaschinerie, keine
  Garbage-Collector-Pause.
- Ein Verfeinerungstyp kompiliert zu einer Verpflichtung zur
  Kompilierungszeit und verschwindet zur Laufzeit. Die Laufzeit
  sieht den nackten zugrunde liegenden Typ.
- Eine Capability-Deklaration kompiliert zu Typsystem-Disziplin und
  verschwindet zur Laufzeit. Die Binärdatei trägt keine
  Architektur-Metadaten, sofern Sie dies nicht ausdrücklich
  anfordern.
- Eine `using [Logger]`-Klausel wird durch DI-Typprüfung zur
  Kompilierungszeit aufgelöst; die Laufzeitkosten betragen genau
  ein Provider-Lookup im Bereich von Nanosekunden.
- Ein Beweiszertifikat ist ein Kompilierungszeit-Artefakt; die
  Laufzeit bekommt es nie zu Gesicht. Der Aufstieg von
  `@verify(formal)` zu `@verify(certified)` verändert die Kosten
  des Builds, nicht die der Binärdatei.

Diese Disziplin ist **tragend für den Embedded-Einsatz**. Eine mit
Verum gebaute Mikrocontroller-Binärdatei trägt keine Laufzeit mit
sich, die die Entwicklerin oder der Entwickler nicht selbst
geschrieben hat. Das `@no_std`-Profil entfernt sogar die
Standardbibliothek; übrig bleibt nur, was explizit importiert
wurde. Dieselbe Disziplin skaliert nach oben: Eine langlebige
Anwendung, die unter `@verify(formal)` gebaut wurde, erzeugt eine
Binärdatei, die in Größe und Gestalt nicht von derselben Anwendung
unter `@verify(runtime)` zu unterscheiden ist — die
Verifikationsarbeit fand zur Build-Zeit statt und wurde danach
entfernt.

**Anti-Pattern:** Sprachen, die Laufzeitkosten in ein „standardmäßig
sicheres“ Feature schmuggeln. Ein „kostenloses“ Feature, dessen
Kosten beim Ausführen der Binärdatei auftauchen, ist nicht
kostenlos. Verum lehnt Features ab, bei denen nicht gezeigt werden
kann, dass sie null kosten, sofern sie nicht explizit aufgerufen
werden.

**Konsequenz:** Verums drei Referenzstufen, die Verifikationsleiter,
die Annotationsoberfläche für Architecture-as-Types und das
Kontextsystem sind allesamt explizit so entworfen, dass ungenutzte
Stufen nichts kosten. Der Compiler darf kein Feature akzeptieren,
dessen Laufzeitkosten sich nicht pro Verwendungsstelle kontrollieren
lassen.

## 2. Semantische Ehrlichkeit {#2-semantic-honesty}

Typnamen beschreiben **Bedeutung**, nicht **Implementierung**. Eine
Liste ist eine `List`. Text ist `Text`. Eine Abbildung ist eine
`Map`. Ein auf dem Heap allokierter Wert ist ein `Heap`. Ein
referenzgezählter geteilter Wert ist ein `Shared`. Keiner dieser
Namen verrät die Implementierungsstrategie.

Diese Disziplin reicht tief:

- `List<T>` ist eine Liste — die Implementierung kann ein
  zusammenhängender Puffer, ein gestückelter Rope oder ein B-Baum
  sein, je nach den eingefügten Optimierungsdurchläufen.
  Benutzercode hängt niemals von der Repräsentation ab.
- `Map<K, V>` ist eine Abbildung — Hashtabelle, B-Baum, Robin-Hood,
  alles hinter derselben Oberfläche verborgen.
- `Heap<T>` bedeutet „dieser Wert lebt auf dem Heap“. Kann der
  Optimierer beweisen, dass die Heap-Allokation unnötig ist,
  elidiert er sie.
- `Shared<T>` bedeutet „dieser Wert hat geteilte Ownership“. Die
  Mechanik der Referenzzählung gehört nicht zum Vokabular der
  Nutzenden.

**Anti-Pattern:** `Vec` (Vektor — eine konkrete
Implementierungsentscheidung). `String` (ein konkreter
UTF-8-Bytepuffer). `HashMap` (eine konkrete Hash-Strategie). `Box`
(ein spezifischer Name für Heap-Allokation, der sich nicht auf
Embedded-Einzelallokationsmuster oder arena-basierte Kontexte
verallgemeinern lässt).

**Konsequenz:** Verums Standardbibliothek ist in ihrer
Implementierung *austauschbar*. Ein Zielsystem, auf dem
Heap-Allokation verboten ist, kann eine arena-gestützte `List`
bereitstellen, ohne dass sich der Benutzercode ändert. Ein
Zielsystem, auf dem Hashtabellen zu teuer sind, kann eine
B-Baum-gestützte `Map` ohne Quellcodeänderungen bereitstellen. Wer
`core.collections.{List, Map, Text}` importiert, schreibt Code, der
auf jedem von der Standardbibliothek unterstützten Zielsystem läuft.

## 3. Dreiachsiger Abschluss — C / V / E {#3-three-axis-closure-c-v-e}

Bei jeder Behauptung, die es wert ist, aufgestellt zu werden, lohnt
es sich, drei Fragen zu stellen:

- **Konstruktiv (C) — gibt es einen Zeugen?** Kann Ihnen jemand eine
  Instanz des Behaupteten in die Hand geben (einen Wert, einen
  Beweisterm, einen Bewohner des Typs)?
- **Verifizierbar (V) — gibt es eine Prüfung?** Gibt es ein
  effektives Verfahren, das anhand eines Kandidatenzeugen
  entscheidet, ob er die Behauptung erfüllt?
- **Ausführbar (E) — läuft es?** Reduziert sich der Zeuge zu
  ausführbarem Code auf einer Zielmaschine?

Die drei Achsen sind *unabhängig*. Verschiedene Kombinationen
erzeugen qualitativ unterschiedliche Status. Verums
Lebenszyklus-Taxonomie nutzt die drei Achsen, um jedem Artefakt in
der Codebasis genau einen von sieben kanonischen Status zuzuweisen
— Theorem, Definition, Conditional, Postulate, Hypothesis,
Interpretation, Retracted. Der Status ist Teil der extern
beobachtbaren Schnittstelle des Artefakts, wird über Audit-Gates
und das Typsystem sichtbar gemacht und niemals zu einem Kommentar
degradiert.

Dies ist der **operationale Lebenszyklus** jeder Behauptung:

```text
Hypothesis → Postulate / Conditional → Theorem
   [H]          [P]   /   [C]            [T]
```

Ein `[T]`-Theorem kann nicht auf einer `[H]`-Hypothese ruhen. Der
Compiler durchläuft den Zitationsgraphen und lehnt Regressionen ab.
Das Hochstufen eines Status ist eine explizite technische Handlung.

Die Drei-Achsen-Disziplin ist *nicht* Verum-spezifisch. Sie ist ein
universelles Muster, das Folgendes ordnet:

- Mathematik (ein konstruktiver Beweis ist C-positiv; ein
  nicht-konstruktiver Existenzbeweis ist C-abwesend).
- Softwareentwicklung (ein TODO-Kommentar ist C-abwesend; ein
  Property-Test, der 1000 Eingaben besteht, ist C-partiell /
  V-partiell / E-positiv).
- Dokumentation (ein Verweis auf eine externe Quelle ist C-extern /
  V-extern / E-trivial).
- Architektur (ein handgezeichnetes Diagramm ist C-partiell /
  V-abwesend / E-abwesend; eine typisierte
  `@arch_module(...)`-Annotation ist C-positiv / V-positiv /
  E-trivial).

Verums Beitrag ist die *Mechanisierung* dieser Disziplin: Der
C/V/E-Status jedes Artefakts wird vom Compiler berechnet, vom
Tooling sichtbar gemacht und ist in den Audit-Gates tragend.
**Siehe [Architecture-as-Types →
CVE-Übersicht](/de/docs/architecture-types/cve).**

## 4. Verifikation ist ein Spektrum {#4-verification-is-a-spectrum}

Eine Sprache, die überall Beweise verlangt, preist sich aus dem
Bereich des System-Engineerings heraus. Eine Sprache, die nirgends
Beweise zulässt, preist sich aus dem sicherheitskritischen Bereich
heraus. Verum lässt beide Enden und jede Stufe dazwischen zu,
indiziert durch eine streng monotone Ordinalzahl, sodass die Stärke
jeder Stufe vergleichbar ist.

Die Verifikationsleiter reicht von Laufzeitzusicherungen über
statische Prüfungen auf Typebene, Single-Solver-SMT, Portfolio-SMT,
nutzerseitig gelieferte Taktiken mit Kernel-Nachprüfung,
verpflichtende Spezifikationen (`decreases` / `invariant` / `frame`),
kreuzvalidierte Multi-Solver-Übereinstimmung, Zertifikatsexport mit
Kernel-Nachprüfung und operationale Kohärenz unter bidirektionalen
Brücken bis hin zur Synthese. Jede Stufe ist **mindestens so
stark** wie jede schwächere Stufe — das Hochstufen einer Funktion
schwächt niemals eine Garantie ab.

Die Disziplin gilt pro Funktion, pro Modul oder pro Projekt. Ein
Prototyp beginnt bei `runtime`. Ein gemergtes Feature steigt auf
`static` oder `formal` auf. Eine sicherheitskritische Funktion
steigt auf `certified` auf. Ein Theorem, das für die
Korrektheitsgeschichte des Projekts zentral ist, steigt auf `proof`
oder `coherent` auf. Jeder Aufstieg ist eine einzige
Attributänderung; der Funktionsrumpf bewegt sich nicht.

**Anti-Pattern:** Eine binäre Unterscheidung zwischen „verifiziert“
und „unverifiziert“. Eine Funktion, die „im verifizierten Modus
nicht kompiliert“, weil Verifikation der zentrale Anwendungsfall
der Sprache ist. Verum hat keinen verifizierten Modus —
Verifikation ist pro Aufrufstelle opt-in, und der nicht annotierte
Standard ist das, womit die meisten Nutzenden arbeiten.

**Konsequenz:** Verum fühlt sich als Implementierungssprache für
einen Mikrocontroller-Bootloader (null Verifikation), einen
Netzwerk-Handler (Verfeinerungstypen am Parser), kryptographische
Primitive (`@verify(formal)` für Constant-Time-Eigenschaften), ein
Zahlungs-Ledger (`@verify(certified)` für die Invariante der
doppelten Buchführung) und einen Forschungstheorem-Korpus
(`@verify(proof)` über das gesamte Modul) gleichermaßen wohl — *im
selben Projekt*. **Siehe [Verifikation → graduelle
Verifikation](/de/docs/verification/gradual-verification).**

## 5. Kein versteckter Zustand, keine versteckten Effekte {#5-no-hidden-state-no-hidden-effects}

Jede Abhängigkeit ist **explizit**. Eine Funktion, die eine
`Database` benötigt, deklariert `using [Database]`. Eine Funktion,
die einen `Logger` benötigt, deklariert `using [Logger]`. Eine
Funktion, die die aktuelle Zeit benötigt, deklariert
`using [Clock]`. Aufrufende müssen passende Provider über einen
`provide { ... }`-Block bereitstellen; nichts wird implizit
injiziert.

Dieselbe `using [...]`-Grammatik steuert sowohl **Laufzeit-DI** als
auch **Metaprogrammierung zur Kompilierungszeit**:

- Laufzeit: `Database`, `Logger`, `Clock`, `FileSystem`, `Random` —
  Provider, die am Wurzelpunkt der Anwendung verdrahtet werden.
- Kompilierungszeit: `TypeInfo`, `AstAccess`, `CodeSearch`, `Schema`,
  `DepGraph`, `Hygiene` — Provider, die an der Aufrufstelle der
  Metaprogrammierung verdrahtet werden.

Eine Lookup-Disziplin, ein Kostenmodell. Die Laufzeitkosten bestehen
in einem Provider-Lookup (Nanosekunden); die Kosten zur
Kompilierungszeit sind null. Es gibt keine Thread-Locals, keinen
Umgebungszustand, keine globalen Singletons, keine
Umgebungsvariablen, die implizit von der Standardbibliothek gelesen
werden.

**Anti-Pattern:** Versteckte Globals (eine Prüfung „wenn
`LOG_LEVEL` gesetzt ist…“ innerhalb eines Loggers), Monkey-Patching
der Stdlib (ein Test, der stillschweigend die Systemuhr umschreibt),
implizite Ausnahmen (Werfen verändert die Signatur der Funktion,
ohne ihre Deklaration zu ändern). Verum lehnt all dies ab — jeder
Effekt einer Funktion ist Teil ihres Typs, jede Abhängigkeit ist
Teil ihrer Signatur.

**Konsequenz:** Refactoring ist mechanisch. Eine Funktion in einen
anderen Kontext zu verschieben ist eine Frage dessen, welche
Provider der neue Kontext bereitstellt; die Signatur der Funktion
sagt Ihnen, ob die Verschiebung zulässig ist. Testen ist mechanisch:
Der Test verdrahtet die gewünschten Provider. Es gibt keine
„Test-Modus“-Stdlib — jedes Zielsystem baut mit derselben
Standardbibliothek.

## 6. Architektur ist ein Typ {#6-architecture-is-a-type}

Architektonische Absicht — *was darf dieses Modul tun, wovon hängt
es ab, welche Invarianten bewahrt es, in welchem Reifestadium
befindet es sich, auf welcher metatheoretischen Grundlage ruht es*
— ist eine typisierte Annotation, die der Compiler durchsetzt. Acht
Primitive (Capability, Boundary, Composition, Lifecycle, Foundation,
Tier, Stratum, Shape) decken das Vokabular ab; eine
`@arch_module(...)`-Annotation trägt den vollständigen
Architekturtyp eines Cogs.

Capability-Eskalation, Grenzverletzung, Lebenszyklus-Regression,
Grundlagen-Drift, Stufenvermischung, Registervermischung, Bruch der
Kompositionsassoziativität, transitive Zitationsregression — jedes
davon ist eine stabile Diagnose, die zur Build-Zeit mit einem
stabilen Fehlercode ausgegeben wird, der Prosa-Umformulierungen
überdauert. Die Diagnose ist strukturierte Ausgabe, die
nachgelagerte Werkzeuge konsumieren können.

Dies ist das Prinzip, das Verum auf **föderierte Systeme** skalieren
lässt, ohne die Disziplin zu verlieren, mit der es auf einem
einzelnen Embedded-Chip funktioniert. Eine Föderation von Diensten,
jeder mit eigenen Grenzinvarianten und eigener
Capability-Oberfläche, ist ein Architekturtyp, den der Compiler
projektweit validiert. Ein Drift in der Annotation irgendeines
Dienstes zeigt sich als Diagnose und nicht als Produktionsvorfall.

**Anti-Pattern:** Architektur per Diagramm. Diagramme driften vom
Code weg; der Code ist die Quelle der Wahrheit, und Diagramme
dokumentieren einen historischen Zustand. Verum schließt die Lücke
zwischen Diagramm und Code, indem das Diagramm zu einer typisierten
Annotation wird: Es gibt eine einzige Quelle der Wahrheit, und sie
wird geprüft.

**Konsequenz:** Das Code-Review einer Architekturänderung wird zum
Review eines einzigen Annotations-Diffs. Der Compiler übernimmt den
Graphdurchlauf. Die Audit-Chronik zeichnet die Änderung auf. **Siehe
[Architecture-as-Types](/de/docs/architecture-types).**

## 7. Die vertrauenswürdige Basis ist klein genug, um sie in einem Zug zu lesen {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

Verums Korrektheitsgeschichte lautet *nicht* „der SMT-Solver hat es
gesagt, vertrau uns“. Die vertrauenswürdige Basis ist **explizit,
geschichtet und auditierbar**:

- Ein von Hand lesbarer Bootstrap-Kernel in Verum-Quellcode —
  minimale Inferenzregeln, organisiert als eine Datei pro Regel,
  samt dem unterstützenden Kontext-, Urteils- und Korrektheitsgerüst.
  Eine Prüferin oder ein Prüfer kann ihn ohne externe
  Abhängigkeiten von Anfang bis Ende lesen.
- Ein minimaler Beweischecker der vertrauenswürdigen Basis, der
  direktes Regel-Matching mit expliziter Substitution durchführt.
  Auch ihn können Prüferinnen und Prüfer von Anfang bis Ende lesen.
- Eine Audit-Registry, die den metatheoretischen Fußabdruck jeder
  Kernel-Regel zerlegt — auf welchen mengentheoretischen Axiomen sie
  ruht, welche Grothendieck-Universen sie benötigt, welche externen
  Zitationen sie zulässt.

Ein zweiter algorithmischer Kernel — Normalisierung durch Auswertung
(NbE), strukturell verschieden vom ersten — läuft parallel.
Differentielles Testen lässt das Audit in dem Moment fehlschlagen,
in dem sich die beiden bei irgendeinem Zertifikat uneinig sind.
Mutations-Fuzzing erweitert die differentielle Prüfung auf beliebig
geformte Zertifikate, die der kanonische Bestand nicht abdeckt. Ein
synthetischer Always-Accept-Liveness-Pin hält die differentielle
Prüfung nicht-leer.

Jede externe Zitation ist mit einem strukturierten Tripel
registriert (Framework-Name, Lemma-Pfad, Zitationsstring). Das
Zitieren eines unregistrierten Axioms ist ein Kompilierungsfehler.
Die Vertrauensgrenze ist *aufzählbar*:
`verum audit --framework-axioms` listet jede externe Annahme auf,
von der das Projekt abhängt.

**Anti-Pattern:** Eine vertrauenswürdige Basis, die zu groß ist, um
sie in einem Zug zu lesen. Eine „Wir vertrauen LLVM“-Grenze, die
dokumentiert, aber nicht aufgezählt ist. Ein Beweissystem, dessen
zitierte Axiome unsichtbar werden, weil sie Teil des
Standardbibliotheks-Präludiums sind. Verum lehnt all dies ab — die
Vertrauensgrenze ist das, was Prüfende auditieren können, und ein
Audit erfordert Aufzählbarkeit.

**Konsequenz:** Das Hinzufügen eines neuen Framework-Axioms ist eine
tragende technische Entscheidung, die in der Audit-Chronik sichtbar
wird. Das Entfernen eines zitierten Axioms ist eine messbare
Verkleinerung der Vertrauensbasis. Das Hochstufen einer Regel von
„mit IOU zugelassen“ auf „durch Framework entladen“ ist eine
konkrete, zuordenbare Verbesserung. **Siehe [Verifikation →
vertrauenswürdiger Kernel](/de/docs/verification/trusted-kernel).**

## 8. Eine einzige Quelle, keine Abspaltung zwischen Dialekten {#8-single-source-no-fork-between-dialects}

Der Quellcode eines Verum-Projekts kompiliert für den Interpreter,
das AOT-Ziel, das GPU-Ziel, das Embedded-Ziel, das
Verifikations-Audit, den Beweisexport und die Programmextraktion —
alles aus denselben `.vr`-Dateien. Es gibt keinen
„Forschungsdialekt“ vs. „Produktionsdialekt“, keinen „geprüften
Modus“ vs. „ungeprüften Modus“, keinen „strikten Modus“, der die
halbe Sprache abschaltet.

Profile grenzen ein, was die Toolchain ausgibt (ein Embedded-Profil
entfernt die Heap-Allokator-Abhängigkeit; ein `@no_std`-Profil
entfernt die Standardbibliothek), aber sie verändern nicht die
Quellsprache. Eine Funktion, die im Desktop-Profil funktioniert,
kompiliert identisch im Embedded-Profil, sofern sie nicht von einem
profilbeschränkten Feature abhängt.

Dieselbe Disziplin gilt für Verifikationsstufen: `@verify(runtime)`
und `@verify(certified)` sind zwei Attributwerte; der Funktionsrumpf
ist identisch. Das Hochstufen einer Verifikationsstufe ist eine
reine Attributänderung, kein Neuschreiben.

**Anti-Pattern:** Sprachen, die sich entlang der Verifikations- oder
Plattformziel-Achse in inkompatible Dialekte aufspalten. Sprachen,
die neben der Implementierungssprache eine eigene
„Spezifikationssprache“ verlangen. Sprachen, bei denen die
verifizierte Teilmenge strikt kleiner als die Implementierungssprache
ist und bei der Verifikation einer Funktion zum Neuschreiben zwingt.
Verum lehnt all dies ab.

**Konsequenz:** Das Refactoring einer Funktion von „unverifiziert
ausgeliefert“ zu „formal verifiziert ausgeliefert“ ist ein
Hochstufen der Verifikationsstufe plus gegebenenfalls eine
Deklaration eines Verfeinerungstyps. Der Funktionsrumpf bewegt sich
nicht. Dasselbe gilt umgekehrt — das Herabstufen einer Funktion
(ein Forschungsprototyp, der zurück in ein schnelles Experiment
fällt) ist eine einzige Attributänderung.

## 9. Auditfreundlich per Konstruktion {#9-audit-friendly-by-construction}

Jede Behauptung, die Verum aufstellt, ist **mechanisch
beobachtbar**. Die Audit-Gates geben strukturiertes JSON aus —
schemaversioniert, auf eine Kernel-Version festgelegt, zur
Archivierung geeignet. Vergleichen Sie zwei Berichte über Releases
hinweg per Diff, um genau zu sehen, was sich an der Vertrauenslage
des Projekts geändert hat.

Die Audit-Kategorien sind in Bänder gegliedert — Kernel-Korrektheit,
architektonische Typisierung, Framework-Zitationen,
Artikulationshygiene, formatübergreifender Beweisexport,
Mechanisierungs-Roadmaps, Tooling — sowie ein einzelner
Bundle-Aggregator, der ein projektweites tragendes Gesamturteil
liefert. Ein grünes Bundle ist eine strukturierte Zusicherung, dass
*jede* aufgeführte Behauptung zum Zeitpunkt des Audits mechanisch
verifiziert wurde.

**Anti-Pattern:** Eine „Vertrau mir, es ist verifiziert“-Behauptung,
die durch kein strukturiertes Artefakt belegt ist. Ein Status-Badge,
dessen Bedeutung davon abhängt, aus welchem CI-Lauf er stammt. Ein
Verifikationsmodus, bei dem das Ausbleiben von Warnungen als Erfolg
interpretiert wird. Verum lehnt all dies ab — ein grünes Audit ist
ein strukturiertes Artefakt mit stabilem Schema und diff-fähiger
Form.

**Konsequenz:** Die Verifikationslage eines Projekts ist ein
wartbares Artefakt. Die Einarbeitung neuer Mitwirkender umfasst das
Lesen der Audit-Chronik statt des Ausfragens leitender
Ingenieurinnen und Ingenieure über die „wahre“ Vertrauensgrenze des
Projekts. Compliance-Audits werden zu einem automatisierten
Chronik-Vergleich. **Siehe [Architecture-as-Types →
Audit-Protokoll](/de/docs/architecture-types/audit-protocol).**

## 10. Radikale Ausdruckskraft, wo sie ihren Platz verdient {#10-radical-expressiveness-where-it-earns-its-keep}

Die obigen Prinzipien sind Einschränkungen. Die Kehrseite — das, was
Verum *zulässt* — folgt der Disziplin „Ausdruckskraft, wo sie ihren
Platz verdient“. Die Sprache erlaubt:

- **Verfeinerungstypen** im Typsystem, nicht als getrennte Schicht.
  `Int { self > 0 }` ist ein Typ; Funktionen darüber arbeiten mittels
  normaler Typinferenz; die SMT-Schicht entlädt die Prädikate an den
  Verwendungsstellen; die Laufzeit bekommt die Verfeinerung nie zu
  Gesicht.
- **Abhängige Typen** mit Σ, Π, Identitätstypen und kubischen
  Pfaden. Ein `Vec<T, n: Int>`, dessen Länge eine Ganzzahl auf
  Typebene ist, fügt sich in normale generische Funktionsaufrufe
  ein. Ein Pfad `Path<A>(a, b)` zwischen zwei Werten ist ein
  First-Class-Beweis ihrer Gleichheit.
- **Lineare und affine Typen** für Ressourcen, die genau einmal oder
  höchstens einmal verwendet werden dürfen. Das Attribut
  `@quantity(0|1|omega)` an einer Bindung wählt die substrukturelle
  Quantität, ohne die reguläre Typprüfungsdisziplin zu verlassen.
- **Polymorphismus höherer Ordnung** (`fn<R>(...)`) für
  Transducer-artige Abstraktionen und CPS-transformierten Code.
- **Row-Polymorphismus** für strukturell typisierte Records und die
  offenen Nachrichtentypen, die Frameworks für verteilte Systeme
  verwenden.
- **Quotienten-induktive Typen und HITs** für das Schließen über
  Äquivalenzklassen, freie Monaden und höher-kategoriale Strukturen.
- **Taktik-DSL mit Metaprogrammierung** für Beweise, die die
  SMT-Schicht nicht schließen kann. Taktiken erzeugen Kernel-Terme;
  der Kernel prüft sie; nichts entkommt der Vertrauensgrenze.
- **Auswertung zur Kompilierungszeit** über dasselbe Kontextsystem,
  das auch die Laufzeit nutzt. Metaprogrammierung hat Zugriff auf
  Typinformationen, AST-Zugriff, Codesuche und Schema-Reflexion.
- **GPU-Lowering** über MLIR für tensorförmige Arbeit, die
  Parallelität jenseits dessen erfordert, was die SIMD-Schicht der
  CPU bietet.

Jedes Feature unterliegt derselben Disziplin wie der Rest der
Sprache: Zahle nur für das, was du nutzt, kein versteckter Zustand,
keine versteckte Laufzeit, Maschinerie verschwindet, sofern man sie
nicht explizit anfordert. Ein Projekt, das keine kubischen Pfade
benötigt, sieht in seiner kompilierten Binärdatei keinerlei
Maschinerie für kubische Pfade.

## Wie die Prinzipien zusammenspielen {#how-the-principles-compose}

Die Prinzipien setzen sich zu einer einzigen kohärenten Disziplin
zusammen:

- **Pay-for-what-you-use** + **semantische Ehrlichkeit** → eine
  Standardbibliothek, deren Implementierung pro Zielsystem
  austauschbar ist, ohne Aufrufstellen zu ändern.
- **Dreiachsiger Abschluss** + **Architektur ist ein Typ** → eine
  architektonische Lebenszyklus-Taxonomie, bei der der Status jedes
  Cogs für den Compiler sichtbar ist und in Audit-Berichten
  erscheint.
- **Verifikation ist ein Spektrum** + **eine einzige Quelle, keine
  Dialekte** → reibungsloser Übergang vom Prototyp zum verifizierten
  Code, ohne Rümpfe neu zu schreiben.
- **Kein versteckter Zustand** + **vertrauenswürdige Basis klein
  genug zum Lesen** → eine Vertrauensgrenze, die aufzählbar und
  durchgängig prüfbar ist.
- **Auditfreundlich** + **Architektur ist ein Typ** → diff-fähige
  Audit-Chroniken, in denen jede Architekturänderung eine Spur
  hinterlässt.
- **Pay-for-what-you-use** + **radikale Ausdruckskraft** → eine
  Sprache, die abhängige Typen, kubische Pfade, lineare Ressourcen
  und Metaprogrammierung zulässt, ohne den einfachen Anwendungsfall
  mit den Kosten zu belasten.

Entfernt man eines der zehn Prinzipien, ändert sich die Sprache.
Schwächt man eines der zehn ab, verschiebt sich das Zielpublikum.
Die Kombination ist es, die Verum zu einer einzigen Quellsprache
über Embedded-Firmware, Anwendungscode, Korrektheits-Engineering und
reine Mathematik macht.

## Wie es weitergeht {#where-to-go-next}

- Die [Sprachtour](/de/docs/getting-started/tour) zeigt die
  Disziplin im Code.
- [Architecture-as-Types](/de/docs/architecture-types) ist der Ort,
  an dem der dreiachsige Abschluss und das Prinzip „Architektur ist
  ein Typ“ im Großen zusammentreffen.
- [Verifikation](/de/docs/category/verification) zeigt, wie das
  Spektrum durchgängig umgesetzt ist.
- Die [Grammatikreferenz](/de/docs/reference/grammar-ebnf) legt die
  Oberflächenformen fest.
- Das [Audit-Protokoll](/de/docs/architecture-types/audit-protocol)
  zeigt, wie die mechanische Beobachtbarkeit operationalisiert wird.
