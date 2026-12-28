---
sidebar_position: 1
title: Konstruktionsprinzipien
description: Die Konstruktionsprinzipien, die jede Entscheidung in Verum prägen — Pay-for-what-you-use, semantische Ehrlichkeit, dreiachsiger Abschluss, keine versteckte Laufzeit und die Prinzipien, mit denen eine einzige Quelle von Mikrocontroller-Firmware bis zu verifizierten Theoremkorpora reicht.
locale: "de"
canonicalId: "foundations/principles"
canonicalSha256: "5224eada0cdd48b2"
slug: "/de/docs/foundations/principles"
---

# Konstruktionsprinzipien {#engineering-principles}

Verum ist eine maximal ausdrucksstarke, vielseitige Systemsprache. Ihre
Prinzipien sind als **Constraints** formuliert — Konstruktionsgesetze,
die eine klare Grenze ziehen und konkrete Folgen in Grammatik,
Typsystem, Speichermodell, Laufzeit und Toolchain haben. Keines davon
ist bloße Stilfrage. Jedes einzelne sorgt dafür, dass die Sprache über
Embedded-Firmware, Anwendungscode, Korrektheitstechnik und reine
Mathematik hinweg skaliert — alles aus derselben Quelle.

Die Prinzipien setzen sich zusammen. Entfernt man eines, verändert man
die Sprache; schwächt man eines ab, verschiebt sich die Zielgruppe. Sie
stehen hier in der Reihenfolge, in der Leserinnen und Leser ihnen beim
Schreiben von Code begegnen.

## Schnellstart {#quick-start}

Führen Sie ein kleines Modul aus, das Verums Kernprinzipien — semantische Typen, Verfeinerungsinvarianten und Borrowing ohne Magie — nebeneinander zeigt:

```verum
/// Semantic types (`List`, `Text`), refinement invariants, and explicit borrowing together.
type Port is Int{>= 1 && <= 65535};

type ServiceSpec is {
    name: Text,
    port: Port,
    tags: List<Text>,
};

fn format_spec(spec: &ServiceSpec) -> Text {
    f"{spec.name}:{spec.port} ({spec.tags.len()} tags)"
}

fn main() {
    let spec = ServiceSpec {
        name: "ledger",
        port: 9090,
        tags: ["core", "verified"],
    };
    let summary = format_spec(&spec);
    assert_eq(summary, "ledger:9090 (2 tags)");
    print(summary);
}
```

## 1. Zahle nur für das, was du nutzt {#1-pay-only-for-what-you-use}

Die prägende Kostendisziplin einer Systemsprache lautet: *Was kostet
dieses Konstrukt, wenn ich es nicht benutze?* Verums Antwort lautet:
**null, durch Konstruktion, auf jeder Schicht**.

- Eine Funktion ohne Annotationen führt denselben Maschinencode aus wie
  die entsprechende Funktion in C, Rust oder Zig. Es gibt keine
  versteckte Laufzeitprüfung, keine Schattenallokation, keine implizite
  Exception-Maschinerie und keine Garbage-Collector-Pause.
- Ein Verfeinerungstyp wird zu einer Verpflichtung zur Kompilierzeit und
  zur Laufzeit ausgelöscht. Die Laufzeit sieht den reinen zugrunde
  liegenden Typ.
- Eine Capability-Deklaration wird zur Typprüfungsdisziplin und zur
  Laufzeit ausgelöscht. Die Binärdatei trägt keine Architektur-Metadaten,
  sofern Sie diese nicht ausdrücklich anfordern.
- Eine `using [Logger]`-Klausel wird durch DI-Typprüfung zur
  Kompilierzeit aufgelöst; die Laufzeitkosten betragen genau ein
  Provider-Lookup im Nanosekundenbereich.
- Ein Beweiszertifikat ist ein Kompilierzeit-Artefakt; die Laufzeit
  sieht es nie. Der Aufstieg von `@verify(formal)` zu
  `@verify(certified)` verändert die Build-Kosten, nicht die der
  Binärdatei.

Diese Disziplin ist **tragend für den Embedded-Einsatz**. Eine mit Verum
gebaute Mikrocontroller-Binärdatei enthält keine Laufzeit, die die
Entwicklung nicht selbst eingebunden hat. Freestanding- / `no_std`-Builds
(gewählt über Zielprofil-Konfiguration und `@cfg(feature = "no_std")`
oder `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` innerhalb von
`core/`) entfernen die Host-Laufzeit; übrig bleibt nur, was ausdrücklich
importiert wurde.
Dieselbe Disziplin skaliert nach oben: Eine langlaufende Anwendung mit
`@verify(formal)` erzeugt eine Binärdatei, die sich in Größe und Form
nicht von derselben Anwendung unter `@verify(runtime)` unterscheidet —
die Verifikationsarbeit erfolgte zur Build-Zeit und wurde ausgelöscht.

**Anti-Pattern:** Sprachen, die Laufzeitkosten in ein „standardmäßig
sicheres“ Feature einschmuggeln. Ein „kostenloses“ Feature, dessen
Kosten bei der Ausführung auftauchen, ist nicht kostenlos. Verum lehnt
Features ab, für die nicht gezeigt werden kann, dass sie unbenutzt null
kosten.

**Konsequenz:** Verums drei Referenzstufen, die Verifikationsleiter,
die Architecture-as-Types-Annotationsoberfläche und das Kontextsystem
sind ausdrücklich so entworfen, dass ungenutzte Stufen nichts kosten.
Der Compiler nimmt kein Feature an, dessen Laufzeitkosten nicht pro
Aufrufstelle steuerbar sind.

## 2. Semantische Ehrlichkeit {#2-semantic-honesty}

Typnamen beschreiben **Bedeutung**, nicht **Implementierung**. Eine
Liste ist `List`. Text ist `Text`. Eine Zuordnung ist `Map`. Ein auf dem
Heap allokierter Wert ist `Heap`. Ein referenzgezählter geteilter Wert
ist `Shared`. Keiner dieser Namen verrät die Implementierungsstrategie.

Die Disziplin reicht tief:

- `List<T>` ist eine Liste — Aufrufer verlassen sich auf geordnete
  Indizierung und Iteration statt auf ein starres Speicherlayout.
- `Map<K, V>` ist eine Zuordnung — Hash- oder Baum-Implementierungen
  bleiben hinter derselben öffentlichen Oberfläche verborgen.
- `Heap<T>` bedeutet „dieser Wert lebt auf dem Heap“. Kann der
  Optimierer beweisen, dass die Heap-Allokation unnötig ist, entfernt
  er sie.
- `Shared<T>` bedeutet „dieser Wert hat geteilten Besitz“. Die Mechanik
  der Referenzzählung gehört nicht zum Vokabular des Benutzercodes.

**Anti-Pattern:** `Vec` (Vektor — eine bestimmte
Implementierungsentscheidung). `String` (ein bestimmter
UTF-8-Bytepuffer). `HashMap` (eine bestimmte Hash-Strategie). `Box`
(ein Name für Heap-Allokation, der sich nicht auf eingebettete
Einzelallokationen oder Arena-Kontexte verallgemeinert).

**Konsequenz:** Verums Standardbibliothek ist pro Implementierung
*austauschbar*. Ein Ziel ohne Heap-Allokation kann eine Arena-gestützte
`List` bereitstellen, ohne dass sich Benutzercode ändert. Ein Ziel, auf
dem Hash-Maps zu teuer sind, kann eine B-Baum-gestützte `Map` ohne
Quellcodeänderung liefern. Wer `core.collections.{List, Map}` und
`core.text.Text` importiert (oder die Re-Exporte in `core.prelude`
nutzt), schreibt Code, der auf jedem von der Standardbibliothek
unterstützten Ziel läuft.

## 3. Dreiachsiger Abschluss — C / V / E {#3-three-axis-closure-c-v-e}

Für jede ernsthafte Behauptung lohnen sich drei Fragen:

- **Konstruktiv (C) — gibt es einen Zeugen?** Kann jemand eine konkrete
  Instanz des Behaupteten vorlegen (einen Wert, einen Beweisterm, einen
  Bewohner des Typs)?
- **Verifizierbar (V) — gibt es eine Prüfung?** Existiert ein effektives
  Verfahren, das für einen Zeugen entscheidet, ob er die Behauptung
  erfüllt?
- **Ausführbar (E) — läuft es?** Reduziert sich der Zeuge zu ausführbarem
  Code auf einer Zielmaschine?

Die drei Achsen sind *unabhängig*. Verschiedene Kombinationen ergeben
qualitativ unterschiedliche Zustände. Verums Lebenszyklus-Taxonomie
ordnen jedes Artefakt den sieben kanonischen epistemischen Symbolen zu —
Theorem (`[T]`), Definition (`[D]`), Conditional (`[C]`), Postulate
(`[P]`), Hypothesis (`[H]`), Interpretation (`[I]`) und Retracted
(`[✗]`) —, die in `core.architecture.types.Lifecycle` zusammen mit den
Planungs- und Veraltungsstufen (`Plan` und `Obsolete`) abgebildet sind.
Der Status gehört zur extern sichtbaren Schnittstelle des Artefakts,
wird über Audit-Gates und das Typsystem sichtbar gemacht und nie in
einen Kommentar verbannt.

Dies ist der **operationale Lebenszyklus** jeder Behauptung:

```text
Hypothesis → Postulate / Conditional → Theorem
   [H]          [P]   /   [C]            [T]
```

Ein `[T]`-Theorem darf sich nicht auf eine `[H]`-Hypothese stützen. Der
Compiler durchläuft den Zitationsgraphen und lehnt Rückschritte ab. Das
Hochstufen eines Status ist eine explizite Ingenieurshandlung.

Die Drei-Achsen-Disziplin ist *nicht* auf Verum beschränkt. Sie ist ein
universelles Muster zur Ordnung von:

- Mathematik (ein konstruktiver Beweis ist C-positiv; ein
  nicht-konstruktiver Existenzbeweis ist C-abwesend).
- Softwaretechnik (ein TODO-Kommentar ist C-abwesend; ein Property-Test
  über Stichproben ist C-teilweise / V-teilweise / E-positiv).
- Dokumentation (ein Verweis auf eine externe Quelle ist C-extern /
  V-extern / E-trivial).
- Architektur (ein handgezeichnetes Diagramm ist C-teilweise /
  V-abwesend / E-abwesend; eine typisierte `@arch_module(...)`-Annotation
  ist C-positiv / V-positiv / E-trivial).

Verums Beitrag ist die *Mechanisierung* dieser Disziplin: Der
C/V/E-Status jedes Artefakts wird vom Compiler berechnet, vom Tooling
sichtbar gemacht und in Audit-Gates durchgesetzt. **Siehe
[Architecture-as-Types → CVE-Übersicht](/de/docs/architecture-types/cve).**

## 4. Verifikation ist ein Spektrum {#4-verification-is-a-spectrum}

Eine Sprache, die überall Beweise verlangt, preist sich aus der
Systementwicklung hinaus. Eine Sprache, die nirgendwo Beweise zulässt,
schließt sich aus sicherheitskritischen Bereichen aus. Verum unterstützt
beide Enden und jede Zwischenstufe, geordnet über eine streng monotone
Ordinalzahl, sodass die Stärke jeder Stufe vergleichbar bleibt.

Die Verifikationsleiter reicht von Laufzeitzusicherungen (`runtime`) und
statischen Prüfungen auf Typebene (`static`) über automatisierte formale
Verifikation (`fast`, `formal`, `thorough`, `reliable`,
`complexity_typed`), benutzerdefinierte Taktiken und kernelgeprüfte
Beweise (`proof`), kreuzvalidierte Mehrfach-Backend-Übereinstimmung mit
Zertifikatexport (`certified`), operationale Kohärenz unter
bidirektionalen Brücken (`coherent`, `coherent_static`,
`coherent_runtime`) bis zur Programmsynthese (`synthesize`). Jede Stufe
ist **mindestens so stark** wie jede schwächere Stufe — das Hochstufen
einer Funktion schwächt niemals eine Garantie ab.

Die Disziplin gilt pro Funktion, Modul oder Projekt. Ein Prototyp
beginnt bei `runtime`. Ein gemergtes Feature steigt auf `static` oder
`formal`. Eine sicherheitskritische Funktion steigt auf `certified`. Ein
zentrales Theorem der Korrektheit steigt auf `proof` oder `coherent`.
Jede Hochstufung ist eine einzige Attributänderung; der Funktionsrumpf
bleibt unverändert.

**Anti-Pattern:** Eine binäre Unterscheidung zwischen „verifiziert“ und
„unverifiziert“. Eine Funktion, die „im verifizierten Modus nicht
kompiliert“, weil Verifikation der alleinige Anwendungsfall der Sprache
ist. Verum kennt keinen separaten Verifikationsmodus — Verifikation ist
pro Aufrufstelle wählbar, und normaler Code zahlt keine formale
Verifikationslast, sofern er sie nicht anfordert.

**Konsequenz:** Verum eignet sich gleichermaßen als
Implementierungssprache für einen Mikrocontroller-Bootloader (ohne
formale Verifikation), einen Netzwerk-Handler (Verfeinerungstypen am
Parser), kryptografische Primitive (`@verify(formal)` für
Konstantzeit-Eigenschaften), ein Zahlungsbuch (`@verify(certified)` für
die doppelte Buchführungsinvariante) und ein Forschungstheoremkorpus
(`@verify(proof)` über das gesamte Modul) — *im selben Projekt*.
**Siehe [Verifikation → schrittweise
Verifikation](/de/docs/verification/gradual-verification).**

## 5. Kein versteckter Zustand, keine versteckten Abhängigkeiten {#5-no-hidden-state-no-hidden-dependencies}

Jede Abhängigkeit ist **explizit**. Eine Funktion, die eine `Database`
braucht, deklariert `using [Database]`. Eine Funktion, die einen
`Logger` braucht, deklariert `using [Logger]`. Eine Funktion, die die
aktuelle Zeit braucht, deklariert `using [Clock]`. Aufrufer stellen
passende Provider über `provide`-Anweisungen bereit (etwa
`provide Database = prod;` oder `provide Logger = sink in { ... }`);
nichts wird implizit injiziert.

Dieselbe `using [...]`-Grammatik steuert **Laufzeit-DI** und
**Kompilierzeit-Meta**:

- Laufzeit (`core.context.standard`): `Database`, `Logger`, `Clock`,
  `FileSystem`, `Config`, `Metrics`, `Auth`, `Cache`, `Tracer` —
  Provider werden explizit über `provide` verdrahtet.
- Kompilierzeit (`core.meta.contexts`): `TypeInfo`, `AstAccess`,
  `CodeSearch`, `Schema`, `DepGraph`, `Hygiene`, `BuildAssets`,
  `CompileDiag`, `StageInfo` — vom Compiler bereitgestellte
  Capabilities an der Metaprogrammierungs-Aufrufstelle.

Eine Nachschlagedisziplin, ein Kostenmodell. Die Laufzeitkosten sind ein
Provider-Lookup (Nanosekunden); die Kompilierzeit-Laufzeitkosten sind
null. Es gibt keine versteckten Thread-Locals, keinen umgebenden
Globalzustand, keine globalen Singletons und keine implizit von der
Standardbibliothek gelesenen Umgebungsvariablen.

**Anti-Pattern:** Versteckte globale Zustände (eine „wenn `LOG_LEVEL`
gesetzt ist...“-Prüfung im Logger), nachträglich gepatchte
Standardbibliotheken (ein Test, der still die Systemuhr überschreibt),
implizite Ausnahmen (ein `throw` verändert das Verhalten ohne
Signaturänderung). Verum lehnt all dies ab — jede rechnerische
Eigenschaft einer Funktion wird zur Kompilierzeit verfolgt und jede
Abhängigkeit ist Teil ihrer Signatur.

**Konsequenz:** Refactoring ist mechanisch. Das Verschieben einer
Funktion in einen anderen Kontext ist eine Frage der dort verfügbaren
Provider; die Signatur zeigt sofort, ob der Umzug zulässig ist. Testen
ist mechanisch: Der Test verdrahtet genau die gewünschten Provider. Es
gibt keine „Testmodus“-Standardbibliothek — jedes Ziel baut mit
derselben Standardbibliothek.

## 6. Architektur ist ein Typ {#6-architecture-is-a-type}

Architekturabsicht — *was darf dieses Modul tun, wovon hängt es ab,
welche Invarianten bewahrt es, in welcher Reifestufe befindet es sich,
auf welcher metatheoretischen Grundlage ruht es* — ist eine typisierte
Annotation, die der Compiler prüft. Acht Primitive (Capability,
Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape)
decken das Vokabular ab; eine `@arch_module(...)`-Annotation trägt den
vollständigen Architekturtyp eines Cogs.

Capability-Eskalation, Grenzverletzung, Lebenszyklus-Regression,
Grundlagendrift, Tier-Mischung, Register-Mischung, Bruch der
Kompositionsassoziativität, transitive Zitationsregression — jeder Fall
erzeugt zur Build-Zeit eine stabile Diagnose mit festem Fehlercode, der
Textüberarbeitungen überdauert. Die Diagnose ist strukturierte Ausgabe,
die nachgelagerte Werkzeuge auswerten können.

Dieses Prinzip ermöglicht es Verum, auf **föderierte Systeme** zu
skalieren, ohne die Disziplin für einzelne eingebettete Chips zu
verlieren. Ein Verbund aus Diensten mit eigenen Grenzinvarianten und
Capability-Flächen ist ein projektweit vom Compiler geprüfter
Architekturtyp. Abweichungen in der Annotation eines Dienstes zeigen
sich als Diagnose statt als Produktionsvorfall.

**Anti-Pattern:** Architektur per Diagramm. Diagramme driften vom Code
weg; Code ist die Wahrheitsquelle, und Diagramme dokumentieren einen
vergangenen Zustand. Verum schließt die Lücke zwischen Diagramm und
Code, indem das Diagramm eine geprüfte Typannotation ist: Es gibt nur
eine Quelle der Wahrheit.

**Konsequenz:** Das Review einer Architekturänderung wird zum Review
eines einzelnen Annotations-Diffs. Der Compiler führt die
Graphprüfung durch. Die Audit-Chronik hält die Änderung fest. **Siehe
[Architecture-as-Types](/de/docs/architecture-types).**

## 7. Die vertrauenswürdige Basis lässt sich an einem Stück lesen {#7-the-trusted-base-is-small-enough-to-read-in-one-sitting}

Verums Korrektheitsaussage lautet *nicht* „der automatische Prüfer hat
zugestimmt, vertrau uns“. Die vertrauenswürdige Basis ist **explizit,
geschichtet und auditierbar**:

- Ein von Hand lesbarer Bootstrap-Kernel in Verum-Quellcode — minimale
  Inferenzregeln, eine Datei pro Regel, samt Kontext-, Urteils- und
  Korrektheitsgerüst. Eine prüfende Person kann ihn ohne externe
  Abhängigkeiten vollständig durchlesen.
- Ein minimaler Beweisprüfer der vertrauenswürdigen Basis mit direktem
  Regelabgleich und expliziter Substitution — ebenfalls vollständig
  lesbar.
- Ein Audit-Register, das den metatheoretischen Fußabdruck jeder
  Kernel-Regel aufschlüsselt — welche mengentheoretischen Axiome sie
  nutzt, welche Grothendieck-Universen sie erfordert und welche externen
  Zitate sie zulässt.

Ein zweiter algorithmischer Kernel — Normalisierung durch Auswertung,
strukturell verschieden vom ersten — läuft parallel. Differentielles
Testen lässt das Audit sofort fehlschlagen, sobald sich beide bei einem
Zertifikat uneins sind. Mutations-Fuzzing dehnt den Vergleich auf
beliebig geformte Zertifikate jenseits der kanonischen Sammlung aus. Ein
synthetischer Always-Accept-Liveness-Pin verhindert, dass die
Differentialprüfung leer läuft.

Jedes externe Zitat ist mit einem strukturierten Tripel registriert
(Framework-Name, Lemma-Pfad, Zitationszeichenkette). Ein nicht
registriertes Axiom zu zitieren ist ein Kompilierfehler. Die
Vertrauensgrenze ist *aufzählbar*: `verum audit --framework-axioms`
listet jede externe Annahme auf, von der das Projekt abhängt.

**Anti-Pattern:** Eine vertrauenswürdige Basis, die zu groß ist, um sie
am Stück zu lesen. Eine pauschale „wir vertrauen LLVM“-Grenze, die zwar
erwähnt, aber nicht aufgezählt wird. Ein Beweissystem, dessen zitierte
Axiome im Prelude der Standardbibliothek unsichtbar werden. Verum lehnt
all dies ab — die Vertrauensgrenze ist das, was Prüfer auditieren
können, und Audit verlangt Aufzählbarkeit.

**Konsequenz:** Das Hinzufügen eines neuen Framework-Axioms ist eine
tragende Entscheidung, sichtbar in der Audit-Chronik. Das Entfernen
eines zitierten Axioms ist eine messbare Verkleinerung der
Vertrauensbasis. Das Überführen einer mit IOU aufgenommenen Regel in
einen durch das Framework entladenen Nachweis ist eine konkret
zurechenbare Verbesserung. **Siehe [Architektur → vertrauenswürdiger
Kernel](/de/docs/architecture/trusted-kernel).**

## 8. Eine einzige Quelle, keine Dialektspaltung {#8-single-source-no-fork-between-dialects}

Der Quellcode eines Verum-Projekts kompiliert für Interpreter, AOT-Ziel,
GPU-Ziel, Embedded-Ziel, Verifikationsaudit, Beweisexport und
Programmextraktion — alles aus denselben `.vr`-Dateien. Es gibt keinen
„Forschungsdialekt“ gegenüber einem „Produktionsdialekt“, keinen
„geprüften“ gegenüber einem „ungeprüften“ Modus und keinen
„Strict-Modus“, der die halbe Sprache abschaltet.

Profile schränken ein, was die Toolchain erzeugt (ein Embedded-Profil
entfernt die Heap-Allokator-Abhängigkeit; ein `no_std`-Profil entfernt
die Standardbibliothek), verändern aber nicht die Quellsprache. Eine
Funktion aus dem Desktop-Profil kompiliert im Embedded-Profil identisch,
solange sie kein profilbeschränktes Feature nutzt.

Dieselbe Disziplin gilt für Verifikationsstufen: `@verify(runtime)` und
`@verify(certified)` sind zwei Attributwerte; der Funktionsrumpf bleibt
identisch. Das Hochstufen ist eine reine Attributänderung, kein
Umschreiben.

**Anti-Pattern:** Sprachen, die sich entlang der Verifikations- oder
Zielplattformachse in inkompatible Dialekte aufspalten. Sprachen, die
eine separate „Spezifikationssprache“ neben der Implementierungssprache
verlangen. Sprachen, deren verifizierte Teilmenge strikt kleiner ist als
die Implementierungssprache und beim Verifizieren zum Neuschreiben
zwingt. Verum lehnt all dies ab.

**Konsequenz:** Der Übergang einer Funktion von „ohne Verifikation
ausgeliefert“ zu „formal verifiziert ausgeliefert“ besteht aus einer
Verifikationsstufen-Erhöhung und gegebenenfalls Verfeinerungstypen. Der
Funktionsrumpf bleibt stehen. Dasselbe gilt umgekehrt — das Herabstufen
für ein schnelles Experiment ist ebenfalls eine einzige Attributänderung.

## 9. Von Grund auf auditfreundlich {#9-audit-friendly-by-construction}

Jede Behauptung von Verum ist **mechanisch beobachtbar**. Die
Audit-Gates liefern strukturiertes JSON — schemaversioniert, an eine
Kernel-Version gebunden und archivierbar. Vergleichen Sie zwei Berichte
über Releases hinweg, um genau zu sehen, was sich an der
Vertrauenslage des Projekts geändert hat.

Die Audit-Kategorien sind in Bänder gegliedert — Kernel-Korrektheit,
Architekturtypisierung, Framework-Zitate, Artikulationshygiene,
formatübergreifender Beweisexport, Mechanisierungspläne, Tooling sowie
ein einzelner Bundle-Aggregator, der ein projektweites tragendes Urteil
erstellt. Ein grünes Bundle ist eine strukturierte Zusicherung, dass
*jede* aufgeführte Behauptung zum Zeitpunkt des Audits mechanisch
geprüft wurde.

**Anti-Pattern:** Ein „vertrau mir, es ist verifiziert“ ohne
strukturiertes Artefakt. Ein Status-Badge, dessen Bedeutung davon
abhängt, aus welchem CI-Lauf er stammt. Ein Verifikationsmodus, bei dem
das Ausbleiben von Warnungen als Erfolg gedeutet wird. Verum lehnt all
dies ab — ein grünes Audit ist ein strukturiertes Artefakt mit stabilem
Schema und vergleichbarer Form.

**Konsequenz:** Die Verifikationslage eines Projekts ist ein wartbares
Artefakt. Das Onboarding neuer Beitragender umfasst das Lesen der
Audit-Chronik statt Befragungen über die „eigentliche“ Vertrauensgrenze.
Compliance-Audits werden zu einem automatisierten Chronik-Vergleich.
**Siehe [Architecture-as-Types →
Audit-Protokoll](/de/docs/architecture-types/audit-protocol).**

## 10. Radikale Ausdruckskraft dort, wo sie sich auszahlt {#10-radical-expressiveness-where-it-earns-its-keep}

Die obigen Prinzipien sind Einschränkungen. Die Kehrseite — was Verum
*zulässt* — folgt der Disziplin „Ausdruckskraft dort, wo sie sich
auszahlt“. Die Sprache unterstützt:

- **Verfeinerungstypen** direkt im Typsystem, nicht als separate Schicht.
  `Int { self > 0 }` ist ein regulärer Typ; Funktionen darüber nutzen die
  normale Typinferenz; die Verifikations-Engine entlädt die Prädikate an
  den Aufrufstellen; die Laufzeit sieht die Verfeinerung nie.
- **Abhängige Typen** mit Σ, Π, Identitätstypen und kubischen Pfaden.
  Ein längenindiziertes Array `[T; n]` (oder ein abhängiges Paar
  `type SizedVec is n: Int, data: [Int; n];`), dessen Länge
  eine Ganzzahl auf Typebene ist, fügt sich nahtlos in normale generische
  Aufrufstellen ein. Ein Pfad `Path<A>(a, b)` zwischen zwei Werten ist
  ein erstklassiger Beweis ihrer Gleichheit.
- **Lineare und affine Typen** für Ressourcen, die genau einmal oder
  höchstens einmal verwendet werden dürfen. Die Binder-Attribute
  `@quantity(0)`, `@quantity(1)` und `@quantity(omega)` wählen
  substrukturelle Quantitäten neben `affine`-Typdeklarationen, ohne die
  reguläre Typprüfungsdisziplin zu verlassen.
- **Polymorphie höherer Ordnung** (`fn<R>(...)`) für
  Transducer-Abstraktionen und CPS-transformierten Code.
- **Zeilenpolymorphie (Row Polymorphism)** für strukturell typisierte
  Records und offene Nachrichtentypen in verteilten Systemen.
- **Quotienten-Induktivtypen und HITs** für Äquivalenzklassen, freie
  Monaden und höherkategoriale Strukturen.
- **Taktik-DSL mit Metaprogrammierung** für Beweise, die die
  automatische Verifikations-Engine allein nicht schließt. Taktiken
  erzeugen Kernel-Terme; der Kernel prüft sie; nichts verlässt die
  Vertrauensgrenze.
- **Auswertung zur Kompilierzeit** über dasselbe Kontextsystem wie zur
  Laufzeit. Metaprogrammierung erhält Zugriff auf Typinformationen,
  AST-Zugriff, Codesuche und Schema-Reflexion.
- **GPU-Lowering** über MLIR für tensorförmige Berechnungen, die über
  CPU-SIMD hinausgehende Parallelität erfordern.

Jedes Feature unterliegt derselben Disziplin wie der Rest der Sprache:
Zahle nur für das, was du nutzt, kein versteckter Zustand, keine
versteckte Laufzeit; die Maschinerie verschwindet, solange sie nicht
ausdrücklich angefordert wird. Ein Projekt ohne kubische Pfade enthält
keinerlei Pfad-Maschinerie in seiner kompilierten Binärdatei.

## Wie die Prinzipien zusammenwirken {#how-the-principles-compose}

Die Prinzipien verbinden sich zu einer einzigen kohärenten Disziplin:

- **Zahle nur für das, was du nutzt** + **semantische Ehrlichkeit** →
  eine pro Ziel implementierungsaustauschbare Standardbibliothek ohne
  Änderungen an Aufrufstellen.
- **Dreiachsiger Abschluss** + **Architektur ist ein Typ** → eine
  Architektur-Lebenszyklus-Taxonomie, in der der Status jedes Cogs für
  den Compiler sichtbar ist und in Audit-Berichten erscheint.
- **Verifikation ist ein Spektrum** + **eine einzige Quelle ohne
  Dialekte** → reibungsloser Übergang vom Prototyp zu verifiziertem Code
  ohne Umschreiben der Funktionsrümpfe.
- **Kein versteckter Zustand** + **lesbare vertrauenswürdige Basis** →
  eine aufzählbare und durchgängig prüfbare Vertrauensgrenze.
- **Auditfreundlich** + **Architektur ist ein Typ** → vergleichbare
  Audit-Chroniken, in denen jede Architekturänderung eine Spur
  hinterlässt.
- **Zahle nur für das, was du nutzt** + **radikale Ausdruckskraft** →
  eine Sprache mit abhängigen Typen, kubischen Pfaden, linearen
  Ressourcen und Metaprogrammierung ohne Kosten für den einfachen Fall.

Entfernt man eines der zehn Prinzipien, verändert sich die Sprache.
Schwächt man eines ab, verschiebt sich die Zielgruppe. Erst das
Zusammenspiel macht Verum zu einer einzigen Quellsprache für
Embedded-Firmware, Anwendungscode, Korrektheitstechnik und reine
Mathematik.

## Nächste Schritte {#where-to-go-next}

- Die [Sprachtour](/de/docs/getting-started/tour) zeigt diese Disziplin
  im Code.
- [Architecture-as-Types](/de/docs/architecture-types) zeigt, wo
  dreiachsiger Abschluss und „Architektur ist ein Typ“ im Großen
  zusammentreffen.
- [Verifikation](/de/docs/category/verification) erläutert das Spektrum
  durchgängig.
- Die [Grammatikreferenz](/de/docs/reference/grammar-ebnf) legt die
  Oberflächenformen verbindlich fest.
- Das [Audit-Protokoll](/de/docs/architecture-types/audit-protocol)
  zeigt die Operationalisierung der mechanischen Beobachtbarkeit.
