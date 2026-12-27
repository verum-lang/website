---
sidebar_position: 21
title: Natives Beweis-Replay
description: "Verum-Dokumentation: Natives Beweis-Replay."
locale: "de"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/de/docs/tooling/native-proof-replay"
---

# Natives Beweis-Replay {#native-proof-replay}

`verum_proof` ist die portable Implementierung von Verums nativem Term-Checker. Der Compiler-Kernel reexportiert diese Implementierung, sodass eingebettete Integrationen und Compiler-Konsumenten dieselben Regeln verwenden. Das Paket benötigt weder den Compiler noch LLVM oder einen SMT-Solver.

## Schnellstart {#quick-start}

Führen Sie das ausführbare Verum-Gegenstück zum polymorphen Identitätsurteil aus, das von `verum_proof` unter `verum-native/1` geprüft wird:

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## Exaktes Urteil {#exact-judgment}

Das Profil `verum-native/1` lässt ein geschlossenes Urteil `term : statement` zu. Seine Terme unterstützen abhängige Funktionen, abhängige Paare, Universen und Identitätstypen mit Elimination. Variablen verwenden De-Bruijn-Indizes. Benannte Universumsvariablen sind formale Parameter; es werden keine beliebigen Term-Axiome aus Metadaten importiert.

Ein Urteil enthält ein unabhängig bereitgestelltes `statement` sowie ein `certificate` mit `term`, `claimed_type` und inerten `metadata`. Das `statement` muss exakt mit dem dekodierten `claimed_type` übereinstimmen. Sowohl der Substitutions-Checker als auch der Normalization-by-Evaluation-Checker müssen akzeptieren. Die Prüfung umfasst die Wohlgeformtheit des beanspruchten Typs und nicht nur den Vergleich mit dem inferierten Typ.

Dieses vollständige Beispiel beweist, dass jeder Typ im ersten Universum eine Identitätsfunktion besitzt:

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

Speichern Sie es als `identity.json` und führen Sie es anschließend aus dem Verum-Quellbaum heraus aus:

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

Der Prozess gibt einen JSON-Bericht aus. Ein erfolgreicher Bericht enthält `outcome: "accepted"`, `accepted: true`, `diagnostic: null`, das logische Profil sowie eine Identität, die direkt aus den exakten Prüfquellen abgeleitet ist. Berichte protokollieren außerdem die gewählten Zulassungsgrenzen und beim isolierten Replay die angeforderte Prozessrichtlinie sowie die gesetzten Betriebssystem-Obergrenzen. Im Fehlerfall beendet sich der Prozess mit einem Exit-Code ungleich null. Die Checker-Identität unterstützt die Reproduzierbarkeit; sie ist weder eine digitale Signatur noch ein Beweis für die Korrektheit des Checkers.

## Definitionale Gleichheit {#definitional-equality}

Bei einer abhängigen Funktion vergleicht die Konversion beide Seiten am selben frischen gebundenen Argument. Wenn beispielsweise `g c` eine Funktion ist, dann sind `λx. g ((λy. c) x) x` und `g c` definitional gleich. Die innere Applikation reduziert zu `c`. Eine Ersetzung durch `x` erhält eine echte Abhängigkeit, sodass Reflexivität allein diese Gleichheit für beliebiges `g` nicht herstellen kann. Das intensionale Profil lässt die erste Gleichheit durch Reflexivität zu.

Universumsparameter laufen unabhängig über die natürlichen Zahlen. Zwei Ebenenausdrücke sind genau dann gleich, wenn jede Belegung ihnen denselben Wert zuweist. Beispielsweise ist `max(u, u + 1)` gleich `u + 1`. Die Ausdrücke `max(u, v)` und `u` unterscheiden sich, wenn `v > u`. Kompakte Offsets behalten ihren mathematischen Wert über die Ganzzahlgrenze des Übertragungsformats hinweg.

## Funktionsextensionalität {#function-extensionality}

Das separate Profil `verum-native-funext/1` ergänzt abhängige
Funktionsextensionalität. Ein `FunExt`-Term liefert `function_type`, `lhs`,
`rhs` und `pointwise`. Für einen Funktionstyp Π(x : A). B(x) verlangt der
Checker, dass beide Funktionen diesen Typ besitzen und für jedes x ein Beweis
von Id(B(x), lhs(x), rhs(x)) vorliegt. Daraus erzeugt er
Id(Π(x : A). B(x), lhs, rhs). Beliebige Definitionsbereiche und abhängige
Zielbereichsfamilien werden unterstützt; das Testen endlich vieler Eingaben kann
diese Prämisse nicht ersetzen.

Der Verifizierer muss die Grundlage explizit auswählen, und das Urteil muss
genau dieses Profil benennen:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

Eingebettete Aufrufer wählen `Foundation::FunctionExtensionality` über
`process::replay_with_foundation`. Die Standard-APIs für Replay und Zertifikate
bleiben intensional. Metadaten und ein übermittelter Profilname können das
zusätzliche Prinzip nicht eigenmächtig aktivieren. Ein erfolgreicher Bericht hält
das ausgewählte Profil fest.

Extensionalitätsbeweise bleiben opak: Sie reduzieren selbst bei identischen
Endpunkten nicht zu Reflexivität. Die Regel fügt weder Gleichheitsreflexion noch
Beweisirrelevanz hinzu. Sowohl die beiden nativen Algorithmen als auch der
unabhängige Lean-Checker validieren die abhängige Prämisse. Die direkte
Lean-Formulierung verwendet `funext`, dessen Grundlagen-Audit `Quot.sound`
meldet. Dies ist eine explizite Grundlagenannahme, kein projektspezifisches
Axiom und kein Beweis für die Korrektheit des gesamten Checkers. Die
Quellelaborierung unter `verum-source-pi-id/1` bleibt intensional; diese native
Fähigkeit fügt keine `funext`-Taktik auf Quellebene hinzu.

## Endliche Quellfunktionsverträge {#finite-source-function-contracts}

Das explizite Profil `verum-source-finite/1` verbindet gewöhnliche
Funktionsrümpfe mit ihren `requires`- und `ensures`-Klauseln. Es lässt boolesche
Werte sowie geschlossene, feldlose Variantentypen, unveränderliche lokale
Variablen, vollständige unbewachte `match`-Ausdrücke, bedingte Verzweigungen und
azyklische Aufrufe lokaler Hilfsfunktionen – einschließlich vertraglich
abgesicherter Hilfsfunktionen – zu. Konstruktoren müssen durch ihren
deklarierenden Typ qualifiziert sein. Gleichheitsoperatoren in diesem Profil
vergleichen boolesche Werte; Variantenrelationen können Pattern Matching
verwenden.

Im folgenden Beispiel begründet der Zweig in `publish` die Vorbedingung von `finish`:

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

Der Erzeuger übersetzt jeden tatsächlichen Funktionsrumpf und bindet dessen
berechneten Wert in seinen Nachbedingungen an `result`. Für jede vertraglich
spezifizierte Funktion konstruiert er einen Beweis dafür, dass für jede
Kombination von Eingabekonstruktoren die Konjunktion der Vorbedingungen die
Konjunktion der Nachbedingungen impliziert. Jeder Aufruf einer Hilfsfunktion mit
Vorbedingung liefert einen separaten Beweis dafür, dass die Anforderung immer
dann gilt, wenn dieser Aufruf ausgeführt wird. Diese Verpflichtungen umfassen
sowohl Aufrufe in Verträgen als auch Aufrufe in Funktionsrümpfen.

Verpflichtungen folgen der Auswertung: `if`, `match`, `&&` und `||` schützen die
von ihnen gewählten Zweige; Funktionsargumente und lokale Initialisierer bleiben
strikt (eager), selbst wenn ihre Werte ungenutzt bleiben. Vertragsklauseln bilden
eine geordnete Kurzschluss-Konjunktion. Ein Aufruf, der zur Auswertung einer
Vorbedingung dient, kann weder diese Vorbedingung noch eine spätere Klausel
voraussetzen. Eine Hilfsfunktion ohne `requires` muss ihre eigenen Aufrufe für
jede Eingabe rechtfertigen, selbst wenn ihr Aufrufer ein konstantes Argument
übergibt.

Vollständige abhängige Induktion deckt alle Eingabefälle ab; beide nativen
Checker validieren die Blätter durch Reduktion. Hilfsfunktionsverträge,
Aufrufanforderungen und der Vertrag der ausgewählten Funktion bilden ein
balanciertes Beweisbündel aus abhängigen Paaren. Jede Komponente muss bestehen:
`ensures true` kann weder einen ungültigen Aufruf noch ein falsches Versprechen
einer Hilfsfunktion verbergen. Weder ein boolesches Ergebnis des Hosts noch ein
Statusfeld einer Verpflichtung ersetzt einen Nachweis. Ein unabhängiges
Lean-Replay prüft dasselbe Zertifikat, und eine direkte Lean-Übersetzung prüft
die ausgegebenen Beweisterme.

Übermitteln Sie das vollständige Beispiel als `source` in einer Anfrage mit
`"profile": "verum-source-finite/1"` und `"declaration": "publish"`:

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

Ob es zulässige Eingaben gibt, prüfen Sie mit `verum-source-replay --check-requires < request.json` in einer Version, die diese Option unterstützt. Wählen Sie im obigen Beispiel `finish`. Für jedes zulässige Tupel muss `ready = true` gelten. Das Feld `implementation.requires_evidence.status` liefert ein eigenes Ergebnis. Bei `inhabited` liegt ein geprüftes Argumenttupel vor, bei `empty` ist bewiesen, dass kein Tupel die Bedingungen erfüllt, und bei `inconclusive` bleibt die Frage offen. Für `publish` lautet das Ergebnis `unconditional`, da die Funktion keine Vorbedingungen hat.

Ein erfolgreicher Bericht enthält das geschlossene Urteil, die übersetzte
Funktion und ihren Typ, exakte Quell- und Deklarations-Hashes sowie Hashes der
vom Beweis verwendeten Hilfsfunktions- und Typdeklarationen. Seine Einträge in
`implementation.obligations` lokalisieren jede Bündelkomponente nach Eigentümer,
Art und – bei Aufrufverpflichtungen – exaktem Aufrufbereich und Aufrufziel. Eine
fehlgeschlagene Komponente identifiziert den Aufruf- oder Funktionsvertrag im
diagnostischen Quellbereich. Die ausgewählte Funktion muss eine explizite
Nachbedingung besitzen. Nicht unterstützte Konstrukte werden selbst in
ungenutzten Argumenten oder unerreichbaren Zweigen abgelehnt. Das Ausschöpfen
eines Eingabe-, Beweis-, Prozess- oder Ausgabebudgets ist ergebnislos; es
liefert niemals einen Beweis oder ein Gegenbeispiel.

Mit `verum-source-replay --supervised < request.json` überwachen Sie die Laufzeit und den residenten Speicher des Kindprozesses. Mit `--supervised --check-requires` prüfen Sie zusätzlich die Vorbedingungen. Der Nachweis `verum-source-supervised/1` enthält die angeforderten Grenzwerte in `worker.requested` und die vom Betriebssystem bestätigten Grenzwerte in `worker.installed`. Ohne Bestätigung hat `worker.installed` den Wert `null`.

Lesen Sie zuerst das Gesamtergebnis `outcome`. Die Überwachung unterscheidet zwischen erschöpften Ressourcen (`resource_exhausted`), Ablehnung (`rejected`) und fehlender Unterstützung (`unsupported`). Eine unvollständige Prüfung der Vorbedingungen schließt `accepted` auch bei bewiesenem Vertrag aus. Das direkte Ergebnis steht, falls verfügbar, in `report`. Die native Prüfung läuft im Prozess der Quellcodeprüfung, daher hat `report.native.worker` den Wert `null`. Für einen separaten nativen Nachweis übergeben Sie `report.judgment` an `verum-proof`.

Die [Transitions-Fixture](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)
drückt Invariantenerhaltung und punktweise Verfeinerung als gewöhnliche
Verum-Funktionen aus. Die [Fixture für vertragliche Aufrufe](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)
ergänzt verschachtelte Hilfsfunktionen und geschützte Aufrufe. Beide enthalten
ausführbare Prüfungen über alle Eingaben, die die Vorbedingungen ihres
Einstiegspunkts erfüllen.

Der Beweis belegt die übersetzten Quellverträge unter expliziten Vorbedingungen.
Er belegt nicht, dass diese Vorbedingungen erfüllbar sind oder dass die Verträge
jede beabsichtigte Anforderung erfassen. Hilfsfunktionsdefinitionen verbleiben in
der übersetzten Berechnung; dies ist keine opake Modul-Beweiswiederverwendung.
Der Quellelaborator gehört zur Vertrauensgrenze; Compiler-Lowering, ausführbares
Verhalten, Heap-Eigentümerschaft, Scheduling und Lebendigkeit erfordern separate
Korrespondenzargumente. Das Profil lehnt Arithmetik, Mutation, Rekursion,
externe Aufrufe sowie mit Attributen versehene oder kontextabhängige
Deklarationen ab. Zirkuläre Spezifikationen werden zusammen mit rekursiven
Rümpfen abgelehnt. Öffnen Sie in Verum Studio **Ausführungsoptionen**, wählen
Sie **Endlicher Funktionsvertrag** unter **Beweisbereich** und geben Sie den
Funktionsnamen unter **Beweisdeklaration** ein. **Deklaration prüfen** verwendet
genau dieses Profil; **Logisches Theorem** wählt das separate intensionale
Theoremprofil. Die geprüften Agenten-Werkzeuge akzeptieren dieselbe explizite
Auswahl von `proof_profile`.

## Reversible Beobachtungen und Auslesungen {#reversible-observations-and-readouts}

Die Replay-Batterie `verification/certificates/check_adaptive_observation.py`
prüft universelle Gesetze für das Hinzufügen einer XOR-Beobachtung unter
Beibehaltung ihrer Quelle, das Wiederherstellen des ursprünglichen Zustands
durch zweimaliges Anwenden des Lifts sowie den Transport einer Auslesung durch
eine bewiesene Verfeinerung. Partielle Auslesungen bewahren den vollständigen
`Option`-Wert einschließlich Abwesenheit. Ein Satz über getrennte Fasern beweist,
warum eine Beobachtung, die verschiedene Ziele zusammenführt, nicht beide
rekonstruieren kann.

Diese Beweise quantifizieren über beliebige Typen und Funktionen mit unabhängigen
Universumsebenen. Die funktionswertigen Lift-Gesetze verwenden die explizite
extensionale Grundlage; die übrigen Gesetze bleiben intensional. Kontrollen
lehnen das Löschen der Quelle, das Rekonstruieren beliebiger Bits durch eine
konstante Auslesung sowie das Weglassen erforderlicher Nachweise ab. Die
zugehörige Lean-Quelle ist `VerumExternalReplay/AdaptiveObservation.lean`. Keines
der beiden Replays belegt eine Übersetzung von Laufzeitcode, ein endliches
physisches Register, Ausführungskosten oder statistische Risikogarantien.

## Aktionsbedingte Beobachtungsfaktoren {#action-conditioned-observational-factors}

Das Lean-Replay-Modul [ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean)
prüft eine Projektion von konkreten Zuständen auf abstrakte Zustände. Sein
`Factor`-Vertrag bewahrt das Ergebnis jeder Aktion und jeder Abfrage,
einschließlich semantischer Undefiniertheit. Diese Einschritt-Gesetze bewahren
das Verhalten unter jeder endlichen Aktionsfolge. Konkrete Zustände können
unendlich sein: Eine universell bewiesene Zählerprojektion kann dennoch einen
endlichen abstrakten Zustandsraum besitzen.

`check_sound` erfordert vollständige Abdeckung konkreter Zustände, Aktionen und
Abfragen. Eine erfolgreiche Prüfung über stichprobenartige Zeilen liefert diese
Abdeckung nicht. Für einen unendlichen Bereich benötigt der Vertrag einen
universellen Beweis oder eine gerechtfertigte Einschränkung auf eine abgeschlossene
Invariante. Erschöpfung des Checkers und Ressourcenunterbrechung bleiben
ergebnislos; sie können nicht für semantische Undefiniertheit stehen.

Ein endlicher Zustandsraum impliziert keine autonome endliche Uhr. Ein
Ein-Zustands-Transducer kann ein unbeschränktes externes Alter widerspiegeln.
`Separating` verlangt zusätzlich, dass verschiedene abstrakte Zustände ein
unterscheidbares zukünftiges Verhalten aufweisen; es identifiziert
Verhaltensklassen im Bild der Projektion, ohne die Erreichbarkeit aller
abstrakten Zustände zu beweisen. Die Teilbarkeit einer Uhr erfordert eine
kommutierende Phasenaktion und eine bewiesene abgeschlossene Weltuhr. Die
Verknüpfung ihrer Periode mit der Ordnung einer Einheitengruppe erfordert ein
separates Gruppen- und Implementierungskorrespondenz-Argument.

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean)
schließt die Quellumgebung in den konkreten Zustand ein. Ein Zeuge erfordert die
Abdeckung der deklarierten Welt, die Übereinstimmung abgeschlossener Aktionen
mit deren Transitionen sowie die Erhaltung jedes Lesevorgangs. Er transportiert
daher alle Welt-Aktionsrelationen, einschließlich Identitätsaktionen, zum
Beobachter. Die Abhängigkeit von externen Eingaben kann zulässig sein, sofern
diese Eingaben diesen Vertrag einhalten. Ein Lesevorgang des absoluten Alters
kann nicht auf eine sich wiederholende Phase absteigen, wenn zwei Alter mit dieser
Phase unterschiedliche Lesewerte haben. Die Teilbarkeit der Uhr erfordert
zusätzlich ein bewiesenes Phaseninkrement und tatsächliche Weltabgeschlossenheit;
ein interner Programmzyklus allein liefert keines von beiden.

Dies sind Lean-Modellbeweise. Sie zertifizieren weder ein beliebiges
ausführbares Programm noch eine gelernte Repräsentation, eine Erfassung innerhalb
eines Budgets oder eine Korrespondenz mit einer externen Welt. Sie sind weder
zusätzliche Quellbeweis-Taktiken noch ein automatischer Verifikationsdurchlauf
von Rust nach Verum.

## Wiederverwendung von Ausführungsnachweisen {#reusing-execution-evidence}

Das Lean-Modul [ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean)
beweist die vollständige Berichtsübereinstimmung für das bestehende endliche
Ausführungsmodell aus Primitiven und Aufrufen. Bei identischem Code, identischer
Primitivsemantik, identischen Limits und identischem Anfangsverbrauch müssen
Eingaben nur auf dem konservativen Eingabe-Footprint des Modells übereinstimmen.
Dieser Footprint umfasst die Eingabeoperanden jeder Instruktion, einschließlich
strikter (eager) Aufrufe und Instruktionen, deren Ergebnisse ungenutzt sind.
Fehlende Eingaben bleiben von vorhandenen Werten unterscheidbar. Der Satz bewahrt
Abbrüche, alle beibehaltenen Register, Verbrauch und Diagnosen – nicht nur die
ausgewählte Ausgabe.

Das Modell verwendet seinen spezifizierten begrenzten Zähler (Meter) und deckt
keine nativen Verzweigungs- oder Faltungsinstruktionen ab. Ein Laufzeit-Trace,
der die gesamte Eingabeumgebung aufzeichnet, erfordert stärkere Übereinstimmung,
als dieser Footprint liefert. Native Wiederverwendung erfordert außerdem
unveränderliche semantische Eigentümerschaft, empfängerspezifische
Schnittstellen- und Lebenszyklusprüfungen sowie erfolgreiche Wurzelauswahl. Die
Wiederverwendung historischer Ausführungsnachweise zählt nicht als erneute
Programmausführung: Ein Adapter muss die tatsächliche gemeinsame Ausführung und
die Zulassungsarbeit des Empfängers getrennt abrechnen. Diese Beweise
installieren keinen Laufzeit-Cache und zertifizieren keinen beliebigen fremden
Adapter.

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean)
verbindet diesen Footprint mit der bestehenden Eingabebindungssemantik. Sein
berechnetes Zertifikat kann Zustand oder ausgewählte externe Ports nur dann
ausschließen, wenn kein strikt ausgeführter Eingabeoperand auf sie verweist. Eine
ungenutzte Instruktion, die fehlschlagen kann, trägt dennoch zum Footprint bei.
Ein Lesevorgang an einem festen Schnitt und einer festen Abfrage kann seinen
Wert behalten, während sich ein ausgeschlossener Port eines aufgedeckten Präfixes
ändert; präfixabhängige Lesevorgänge erfüllen dieses Zertifikat nicht.
Konstruktorgültige Bindungsslots und die geprüfte Eingabebreite implizieren eine
erfolgreiche Bindung im reinen Wertmodell; der Bindungserfolg muss nicht separat
vorausgesetzt werden. Alle relevanten Ports müssen übereinstimmen,
einschließlich der Frage, ob ein Wert vorhanden ist. Bei gleichen
Eingabebreiten, derselben Schnittstelle und demselben Startbudget bewahrt das
Modell auch das vollständige Zulassungsergebnis, den Ausführungsbericht und das
resultierende Budget, einschließlich Ablehnungen. Erfolgreicher Abschluss und
ausgewählte Ausgabe beweisen dann denselben Wert im bestehenden reinen
typisierten Lowering.

Dieses Bindungsmodell projiziert Werte; es führt keinen fremden Klon-Code aus.
Eine native Implementierung kann jeden Bindungsslot klonen, einschließlich
ungenutzter Ports. Eine beliebige Rust-`Clone`-Implementierung kann in Panik
geraten oder beobachtbaren Zustand verändern, und eine `Copy`-Schranke allein
verhindert keine benutzerdefinierte `Clone`-Implementierung.
Instruktionsunabhängigkeit begründet daher keine vollständige native
Aufrufunabhängigkeit. Klonen, Schnittstellenvergleich, Allokation und erfasste
Traces erfordern jeweils ihre eigene Implementierungskorrespondenz.

Dies erlaubt Überlegungen zur gemeinsamen Nutzung eines erfolgreichen Lesewerts
über verschiedene Beobachterkandidaten hinweg. Jeder Kandidat behält seine eigene
Aktualisierungsdomäne, seinen Schnitt, seinen Namen, seinen Preis und seine
Nachweise. Gleiche Lesewerte übertragen keine `Reading`-Fähigkeit zwischen
Schnitten, und ein späterer Aktualisierungsfehler gehört zu seinem eigenen
Kandidaten. Ressourcenverweigerung kann nicht als semantische Undefiniertheit
zwischengespeichert werden. Der Satz liefert weder einen Laufzeit-Cache noch die
Erlaubnis, die Empfängerzulassung zu umgehen; die Implementierung von
Wiederverwendung erfordert weiterhin native Eigentümerschafts- und
Abrechnungskorrespondenz.

## Domänen-Support und beibehaltene Scans {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean)
trennt allgemeine Support-Gesetze von einem endlichen exportierten
Memo-Transitionsmodell. Die allgemeinen Gesetze bewahren den Support unter
punktweise gleichen Ausgaben, kombinieren separate Fallprädikate durch
Konjunktion und setzen einen teilweise akkumulierten Scan mit seinem
verbleibenden Suffix zusammen. Wiederverwendung erfordert einen exakten
Domänenschlüssel und einen beibehaltenen Eintrag, dessen Wert der Support
derselben unveränderlichen Kindausgaben ist.

Das Schneiden von **Fall-Supports** unterscheidet sich vom Schneiden von
Domänen-Bitsets. Ein Ausgabe-Bitset von `3` schneidet sowohl Domäne `1` als auch
Domäne `2`, während diese beiden Domänen einen leeren Schnitt haben. Das
Ersetzen der beiden Support-Prüfungen durch eine einzige Prüfung gegen die
geschnittene Domäne würde einen gültigen Fall verwerfen.

Das eingefrorene `synarc-domain-support-native-v1`-Replay prüft erfasste unäre
Memo-Schritte, lokale Zellanzahländerungen, berechnete Ablehnungen und
Fortsetzungszustände. Es behält den Geltungsbereich dieses Exportformats bei; es
zertifiziert keine alternativen Erzeugerdesigns. Summen für nicht protokollierte
Erzeugerbahnen werden auf arithmetische Konsistenz geprüft, nicht aus der
Ausführung rekonstruiert. Seine Fremdeigentümer-Kontrolle betrifft die
bestehende Flatten-Grenze. Diese endlichen Beobachtungen und allgemeinen
algebraischen Gesetze begründen weder Scheduling noch Allokationsverhalten noch
eine universelle Verfeinerung von Rust-Code.

Der Adapter `synarc-domain-incidence-native-v2` prüft eine andere
Repräsentation: unveränderliche Gruppen ursprünglicher Konstruktorpositionen,
geschlüsselt nach exakter Argumentdomäne. [DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean)
beweist, dass die Gruppierung jede geschlüsselte Position und ihre Multiplizität
bewahrt. Der erfasste Plan muss gleich der kanonischen Gruppierung der
verbrauchten ursprünglichen Positionen einschließlich ihrer Reihenfolge sein. Das
Expansions-Replay prüft partielle und vollständige Fallmasken, das Überspringen
leerer Gruppen, eigene Kindfortsetzungen, berechnete Ablehnungen und lokale
Änderungen beibehaltener Zellen.

Dieser Export beschreibt unäre Konstruktoren. Er protokolliert Expansionscursor
und Zellanzahlen, jedoch nicht den Inhalt des von Rust angehängten Slabs. Diese
Beobachtungen beweisen daher weder den Publikationsschreibvorgang noch das
Verhalten bei höherer Stelligkeit noch alternative Erzeugerimplementierungen. Die
allgemeinen Gruppierungsgesetze und die endlichen nativen Beobachtungen behalten
diese getrennten Geltungsbereiche.

## Append-Commitments und Übergabebeobachtungen {#append-commitment-and-handoff-observations}

Der [Append-Handoff-Adapter](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py)
prüft die expliziten Beobachtungsformate `synarc-causal-constructor-native-v4`
und `synarc-causal-constructor-native-v5`. Er verifiziert, dass der Katalogindex
festgeschrieben (committed) ist, bevor ein Ausdruck herausgegeben wird, dass eine
ausstehende Transaktion ihre Identität und gewöhnlichen Scheduling-Cursor behält
und dass abgelehnte Schritte jedes protokollierte Snapshot-Feld bewahren. Der
ausgegebene Eigentümer und die Ausgaben müssen mit derselben Ankunft
übereinstimmen, die zuvor vom Indexer beobachtet wurde. Snapshot-Gleichheit
verwendet exakte Daten, nicht Digest-Gleichheit oder ein vom Erzeuger
geliefertes Erfolgsflag.

Die [allgemeinen Übergabegesetze](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)
formulieren die Bedingungen der projizierten Übergabefunktion. Das ältere
Format protokolliert ein `append_ready`-Flag ohne den Cursor, der zu seiner
Herleitung erforderlich wäre. Das neuere Format exportiert sowohl den rohen
Wake-Cursor als auch den ausstehenden Katalogeigentümer. Sein [Wake-Modell](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)
leitet die Bereitschaft aus dem ausstehenden Index, der festgeschriebenen
Kataloglänge und der abgeschlossenen Konstruktor-Traversierung ab. Das Replay
prüft das Zurücksetzen des Cursors beim Commitment, jeden bezahlten Besuch und
jede Konstruktoraktualisierung sowie die vollständige geordnete Besuchssequenz
vor der Übergabe. Induktion beweist, dass eine abgeschlossene Sequenz genau die
Konstruktorindizes der Reihe nach besucht, ohne übersprungene oder wiederholte
Besuche.

Der ausstehende Eigentümer muss mit derselben indizierten Ankunft und dem
ausgegebenen Eigentümer übereinstimmen. Während der Indizierung kann sich das
angezeigte Posting eines Konstruktors ändern, weil es ein Nachschlagen in der
wachsenden Posting-Bank ist. Das Replay prüft dieses Nachschlagen gegen die
protokollierte Bank getrennt von den beibehaltenen Konstruktorfeldern.

Beide Formate beschreiben endliche eingefrorene Beobachtungen. Das Replay bewahrt
Quell-, Binär-, Export- und Belegidentitäten und prüft unabhängige
Mutationskontrollen. Es erzeugt weder ein natives Verum-Zertifikat noch beweist
es beliebige Ausführungen von Rust. Verborgener Laufzeitzustand,
Allokationsverhalten, Ausdruckssemantik und universelle
Implementierungskorrespondenz erfordern zusätzliche Nachweise. Erfolg für diesen
begrenzten Export impliziert nicht, dass andere Tests desselben Erzeugers
bestehen. Geänderte Erzeugerimplementierungen bleiben separate Verifikationsziele.

Der [quellabgeleitete Merge-Beweis](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)
geht für die tatsächliche `merge`-Methode des Konstruktors über diese
Beobachtungen hinaus. Er kompiliert unveränderte Methoden- und Typdeklarationen
aus den beibehaltenen nativen Quellen. Rustdoc-Metadaten werden gegen
erschöpfende Feld- und Variantenzeugen geprüft, die mit der nativen
MIR-Konfiguration kompiliert werden: Rustdocs implizites `cfg(doc)` darf das
zugelassene Layout nicht verändern. Die MIR der ausgewählten Methode muss
identisch bleiben, wenn diese Zeugen vorhanden sind. Lean prüft vollständige
Record-Gleichheit für beliebige Eingaben und beibehaltene Felder. Dasselbe
Wake-Modell akzeptiert einen beliebigen beibehaltenen Frame, sodass der Beweis
das Zurücksetzen der Implementierung mit dem Modell verbindet, wenn dessen
Aktivierungsbedingung gilt. Keine Prämisse setzt voraus, dass die unberührten
Felder erhalten blieben.

Das Birth-Ticket-Profil extrahiert auch den tatsächlichen gemeinsamen
`idle`-Getter. Sein Ergebnis ist das explizite Schlaf-Flag; ein Phasenname allein
begründet keine Berechtigung. Der Beweis setzt diesen Getter mit dem
Zurücksetzen zusammen und bewahrt den vollständigen Frame aus Building-Ticket,
Admitted-Ticket, Active-Ticket, Heap und Tupel. Dies ist ein Primitivergebnis
pro Besuch. Der Abschluss der umgebenden Rust-Wake-Schleife ist weiterhin eine
separate Korrespondenzverpflichtung.

Eigentumsbehaftete Felder bleiben beliebige Werte statt leerer
Container-Stellvertreter. Das Frontend lehnt Operationen auf uninterpretierten
Feldern ab und behält Schreibvorgänge vor einer Panik durch geprüfte Arithmetik
bei. Kompilierte semantische Mutationen müssen Gegenbeispiele erzeugen. Dieser
Primitivbeweis setzt eine gültige exklusive Referenz voraus und vertraut der
geprüften Quellauswahl, dem Rust-Compiler und dem MIR-Übersetzer einschließlich
seiner nativen Metadatenprüfungen. Dieser experimentelle Extraktionsadapter ist
externes Verifikations-Tooling, nicht Verums Beweiskernel oder ein natives
Verum-Zertifikat. Er beweist noch nicht die umgebende Heap-Indizierung,
Referenzzählung, Wake-Schleife, den Scheduler oder Maschinencode. Native
Allokationsprüfungen sind separate endliche Kontrollen; sie begründen diese
universellen Aussagen nicht.

## Geteilte Werte in fremden Exporten {#shared-values-in-foreign-exports}

Der [Codec für erworbene Beobachter](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)
akzeptiert historische Wertbäume und das explizite Graphformat
`synarc.value-dag.v1`. Ein `ValueDag` hat die Wurzel null und eine nichtleere
Knotentabelle. Paar-Kinder verweisen auf lokale ganzzahlige Knotenindizes;
andere Knoten verwenden die bestehenden strikten Blatt-Codecs. Jeder Knoten muss
erreichbar sein. Zyklen, fremde Indizes, boolesche Indizes, verschachtelte
Graphknoten und unerwartete Felder werden abgelehnt. Vorwärts- und
Rückwärtsreferenzen sind zulässig, sofern der Graph azyklisch ist.

Die Extraktion verwendet eine iterative Traversierung und gibt eine geteilte
Lean-Bindung pro Knoten aus, wodurch eine Expansion in einen exponentiell
größeren Baum vermieden wird. Knotenindizes und Allokationsteilung sind keine
semantischen Identitäten: Das Teilen eines Blatts und das Allozieren zweier
gleicher Blätter können denselben Wert darstellen. Wertgleichheit wird im
Lean-Modell geprüft, nicht aus JSON-Gleichheit abgeleitet. Kompakte Extraktion
begrenzt nicht die Kosten nachfolgender Normalisierungs- oder Gleichheitsbeweise.
Insbesondere kann ein tiefer geteilter Graph die strukturelle Validierung
bestehen, während seine ausgegebene Lean-Definition das Rekursions- oder
Speicherbudget überschreitet. Ein solches Replay ist ergebnislos: Strukturelle
Akzeptanz, byte-identischer Re-Export und kleinere erfolgreiche Gleichheitsbeweise
können die unvollendete semantische Prüfung nicht ersetzen.

Der periodische Incumbent-Grenzprüfer validiert die Wertkodierung jedes Schnitts,
während er dessen Grenz- und Eigentümerschaftsprojektion prüft. Er wiederholt
die Wertübergänge der VM nicht. Eine erfolgreiche strukturelle Prüfung liefert
daher keinen Beweis für diese Transitionen oder für die vollständige native
Implementierung.

## Exakte Zählbank-Fortsetzung {#exact-count-bank-continuation}

Das Lean-Modul [CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean)
beweist, dass das Anhängen akzeptierter Zeilen mit dem Addieren ihrer
gelabelten Zählbänke übereinstimmt. Es verbindet diese Bänke mit dem bestehenden
kategorischen Scorer, sodass das Bewerten zusammengeführter Zählungen mit dem
Bewerten der konkatenierten Zeilen übereinstimmt. Ein vollständiger Zellenzensus
darf die Reihenfolge ändern; Labels, Multiplizitäten und das deklarierte Alphabet
müssen exakt bleiben. Der Distinct-Cell-Support verbindet sich durch
Mengenvereinigung, nicht durch Addition von Kardinalitäten.

Endverhältnisse reichen für die Fortsetzung nicht aus: Zwei Präfixe mit
demselben Score können nach derselben nächsten Beobachtung unterschiedlich
abschneiden. Das Modell enthält Gegenbeispiele für verlorene Zellidentitäten,
doppelte Nachweise und unabhängig zurückgesetzte Prädiktoren. Sein
Korrespondenzsatz für erfolgreiche Schritte akzeptiert jede Speicherrepräsentation,
die das Lookup-Update-Gesetz beweist.

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean)
ergänzt eine geprüfte Vereinigung (Join) für Zusammenfassungen physischer
Beobachtungsintervalle. Beide Zusammenfassungen müssen denselben Eigentümer
haben, der ein unveränderliches Eingabe-Ledger und eine kompatible
Partitions-/Klassifizierer-Revision identifiziert. Jedes Intervall muss disjunkt
sein, einschließlich bereits in einer der beiden Eingaben vorhandener Intervalle.
Zwei Zweige, die dasselbe nichtleere Präfix enthalten, werden abgelehnt; gleiche
Werte an unterschiedlichen physischen Positionen tragen weiterhin getrennt bei.
Geprüfte Teilungen lehnen Schnitte außerhalb des ursprünglichen Intervalls ab,
und das Zusammenführen gültiger Präfix-/Delta-Bänke stellt die ungeteilte Bank
wieder her.

Der Satz zur akzeptierten Vereinigung bewahrt exakte Zählungen und physische
Beobachtungsmultiplizität, wenn die Eingabezusammenfassungen jenem Ledger und
Klassifizierer entsprechen. Die Vereinigung behält die gelieferte
Intervallreihenfolge bei; Zähltabellen-Äquivalenz berechtigt nicht dazu,
physische Ereignisse umzusortieren oder ein Replay als ursprüngliche Ausführung
zu behandeln. Ein fremder Adapter muss die tatsächliche Eigentümeridentität,
Eingabekorrespondenz, Behandlung von Überläufen endlicher Zähler, Allokations-
und Ablehnungsvorrang sowie die Lebensdauer von Nachweisen belegen. Ausstehender
Ausführungszustand bleibt eine separate Verpflichtung. Dies sind
Lean-Replay-Gesetze, keine zusätzlichen Verum-Quellbeweis-Taktiken und kein
Laufzeit-Cache.

Für ein exaktes Maximum über Partitionen, die ein vollständiges
Ergebnishistogramm bewahren, siehe [KT-Maximum mit fester Anzahl](../architecture/verification-pipeline.md#fixed-count-kt-maximum).
Dessen universelle native Zertifikate und unabhängiges Lean-Term-Replay
unterscheiden sich von Prüfungen endlicher eingefrorener Exporte und von
Beweisen fremder Implementierungen.

## Exakte Online-Score-Aktualisierungen {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean)
beweist inkrementelle Aktualisierungen direkt aus dem bestehenden endlichen
kategorischen Scorer. Für ein festes Alphabet der Größe `K`, eine alte
Kontextgesamtzahl `N` und eine alte gewählte Symbolanzahl `n` beträgt der
KT-Multiplikator `(2n + 1) / (2N + K)`. Der empirische
Eltern-Likelihood-Multiplikator ist
`((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))` mit `0^0 = 1`.
Folglich hat eine erste Beobachtung den Eltern-Likelihood-Multiplikator eins
und den KT-Multiplikator `1 / K`.

Derselbe Multiplikator lässt sich als `(n + 1) / (N + 1)` mal
`((n + 1) / n)^n` mal `(N / (N + 1))^N` faktorisieren. Die exakte Gleichheit
und Positivität seiner Stufen sind bewiesen. Ein Exponent von null überspringt
seine Stufe vor Konstruktion der Basis: `n = 0` würde sonst einen Nenner von
null erzeugen, und `N = 0` einen Zähler von null, den ein
Positiv-Verhältnis-Cursor ablehnen muss. Die Faktorisierung spezifiziert einen
Wert, keine Schranke für arithmetischen Aufwand oder Speicher.

Beide Scores behalten die Kind-KT im Zähler. Die Kompression multipliziert mit
dem KT-Faktor des gewählten Kindes geteilt durch den KT-Faktor seines
Elternteils; der prädiktive Score teilt stattdessen durch den
Eltern-Likelihood-Faktor. Die gewählten Zählungen werden vor dem
Inkrementieren gelesen. Der Vollbank-Satz bewahrt jede andere Zelle, und ein
neu alloziertes leeres Kind trägt vor seiner ersten Beobachtung eins bei. Ein
Mehrzeilen-Gesetz transportiert die Korrespondenz durch eine bestehende
zugelassene Aktualisierung unter Erhaltung positiver Nenner. Ablehnungen
bleiben über die gemeinsame Fortsetzungssemantik hinweg bestehen (sticky); das
Verwerfen einer abgelehnten Zeile kann keinen erfolgreichen Score erzeugen.

Diese exakten rationalen Gesetze erlauben es einer nativen Implementierung, das
Kopieren der gesamten Bank allein zur Neuberechnung eines Scores zu vermeiden.
Sie eliminieren nicht die beibehaltenen Zählungen, begründen keine
Speicherschranke und zertifizieren keine native Migration. Ein Adapter muss
das eingefrorene Alphabet, die Kind-zu-Eltern-Zuordnung, alte Zählungen,
Stichprobenmultiplizität und Zulassungsverhalten bewahren.
Maschinen-Ganzzahlüberlauf, Kosten für beliebig große Arithmetik, Unterbrechung
und Allokation bleiben separate Verpflichtungen. Der endliche Komparator bleibt
ein unabhängiges Validierungsorakel.

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean)
beweist, dass vollständige Faktormultiplizitäten in exakte rationale Potenzen
gruppiert werden können. Die Umgruppierung muss jeden ursprünglichen Faktor und
seine Multiplizität bewahren. Gemeinsame Exponenten können in einem Quotienten
gekürzt werden, wenn der gemeinsame Faktor strikt positiv ist; absolute
Wahrscheinlichkeiten bleiben getrennt. Diese Gesetze setzen während der
gesamten Berechnung ein einziges festes Modell voraus. Gleiche
Wahrscheinlichkeitsfaktoren machen Beobachtungspositionen nicht austauschbar:
Zählbank-Aktualisierungen müssen ihre vollständigen Schlüssel behalten. Native
Aufzählung, Ganzzahlgrenzen, Ausführungskosten und Publikation nach
erfolgreichem Abschluss erfordern separate Korrespondenzprüfungen.

## Programmübersetzung und Ressourcenbudgets {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py` prüft exakte
Übersetzungen zwischen partiellen Programmsemantiken. Programm-, Eingabe- und
Ausgabeeinbettungen haben unabhängige Typen. Die Komposition bewahrt
semantische Abwesenheit und erfolgreiche Ergebnisse; das Reflektieren eines
bestimmten erfolgreichen Wertes erfordert eine injektive Ausgabeeinbettung.
Semantische Abwesenheit unterscheidet sich von operationaler Unterbrechung.

Eine monotone Budgetabbildung transportiert eine explizite Kostenschranke.
Skalare Budgetabbildungen lassen sich nur dann zusammensetzen, wenn beide
Verträge dieselbe akkumulierte Kostensemantik verwenden, einschließlich der
beanspruchten Übersetzungs-, Such-, Bibliothekserwerbs- und Ausführungsgebühren.
Eine verkleinernde Abbildung kann nicht rechtfertigen, bereits geleistete Arbeit
zu verwerfen.

Das separate Modell für geleistete Arbeit führt ein Paar `(A, B)`: bereits
geleistete Erwerbsarbeit und verbleibendes Ausführungsbudget. Aufeinanderfolgende
Schritte mit Overheads `a`, `b` und Ausführungsabbildungen `f`, `g` erzeugen
`(A + a + b, g(f(B)))`. Geleistete Arbeit nimmt niemals ab, und die Ausführung
innerhalb des Endbudgets ergibt eine Lebensdauerschranke von
`A + a + b + g(f(B))`. Diese additive Abrechnung beschreibt nicht den
Spitzenspeicher; jede Ressourcendimension benötigt ihr eigenes
Kompositionsgesetz.

Sowohl native Checker als auch unabhängiges Lean-Replay prüfen die Terme. Die
zugehörige Quelle ist `VerumExternalReplay/ResourceTransfer.lean`. Punktweiser
Verlusttransport erfordert kompatible Verluste bei exakten Endergebnissen. Eine
feste Aggregation dieser Verluste bleibt unter der expliziten Grundlage der
Funktionsextensionalität erhalten. Diese Verträge belegen weder
Laufzeitkostenmessungen noch optimale Suche, probabilistische Approximation
oder statistische Gültigkeit. Korruptionskontrollen lehnen gelöschten Overhead,
verworfene geleistete Arbeit und die Ersetzung von Abwesenheit durch Erfolg ab.

## Geteilte Allokationseigentümerschaft {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean` ist ein externes Lean-Modell der
geteilten Allokationsabrechnung. Ein Slot bezeichnet eine Allokation; Aliase
ändern seinen Referenzzähler, ohne seine Byte-Gebühr zu duplizieren. Die
endgültige Freigabe entfernt die Gebühr. Ersatzspeicher koexistiert bis zur
Freigabe mit der alten Allokation, sodass ein Rollback den protokollierten
Spitzenwert bewahrt. Poison blockiert neue Zulassungen, behält aber bestehende
Alias- und Freigabebefugnisse bei. Die Wiederaufnahme bewahrt die gelieferte
Berechnungsidentität, wenn ihre Konto- und Kapazitätsbedingungen erfüllt sind.

`VerumExternalReplay/ResourceWake.lean` modelliert den Verbrauch eines
berechtigten Wartevorgangs vor der wiederaufgenommenen Arbeit. Spätere
Kapazitätsänderungen können dieses verbrauchte Gate nicht reaktivieren.
Weiterhin blockierte Allokationswartezeiten und unveränderte reine
Nachweisgrenzen bleiben blockiert. Bereitschaft reserviert keine Kapazität und
garantiert keinen Fortschritt: Ein anderer Eigentümer oder die wiederaufgenommene
Fortsetzung kann sie verbrauchen, was eine erneute Ablehnung erfordert.

`VerumExternalReplay/AdmissionRound.lean` trennt eingereihte Besuche vom
aktiven Slot. Seine exakte mathematische Schuld kann ein Maschinenwort um eins
überschreiten, ohne dass die gespeicherten Zähler überlaufen. Die Beweise
etablieren Besuchsabrechnung und geprüfte Diagnosesummen;
FIFO-Eigentümerabdeckung bleibt eine separate Verpflichtung des Aufrufers.

`VerumExternalReplay/PaidPrefix.lean` verfolgt die nächste exakte Identität in
einem eingefrorenen Präfix von Append-only-Mitgliedern. Abschluss impliziert
einen positiv bezahlten Besuch für jede erfasste Identität. Unbezahlte,
doppelte und nicht in Reihenfolge erfolgende Besuche können unbesuchte
Identitäten nicht abgelten. Der native Aufrufer muss diese Identitäten bewahren
und tatsächliche bezahlte Dispatches liefern; der Beweis impliziert weder
semantischen Fortschritt noch, dass der Scheduler jedes Mitglied irgendwann
abfertigt.

Das Modell hält das darstellbare Byte-Maximum explizit. Der native Export-Adapter
`verification/external/lean/check_resource_ledger_export.py` vergleicht
eingefrorene Konto-Snapshots mit bewiesenen Reserve-, Grant-, Alias- und
Release-Operationen. Er prüft Kontingent, gehaltene Bytes, Spitzenwert,
Klassengebühren und Reservierungsanzahl unter Beibehaltung des exakten
vorzeichenlosen 64-Bit-Maximums. Das Regressions-Gate kompiliert das Modell
isoliert neu, auditiert Theorem-Axiome und verlangt die semantische Ablehnung
veränderter Beobachtungen. Erschöpfung des Checkers zählt nicht als abgelehnte
falsche Behauptung.

Dies sind Modellgesetze und endliche Korrespondenzprüfungen, keine portablen
nativen Verum-Zertifikate und kein Beweis der gesamten fremden
Implementierung. Zähler für Diagnoseablehnungen, Allokator-Metadaten,
verschachtelter Nutzlastspeicher, gesamter Prozessspeicher und
Scheduler-Lebendigkeit liegen außerhalb dieser Abrechnungsprojektion. Das
Unboxing beschreibt die Nutzlast, nachdem ihr Bereitschaftsprädikat
zurückkehrt; es setzt keine Reinheit von Callbacks voraus. Neue
Laufzeitänderungen erfordern neue quellgebundene Exporte, bevor Korrespondenz
beansprucht wird.

## Informationsschranken aus einer endlichen binären Partition {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean` modelliert feste binäre
Krichevsky-Trofimov-Prädiktion mit exakten rationalen Wahrscheinlichkeiten. Für
jede endliche Partition von Beobachtungen beweist es, dass die bedingte
Likelihood geteilt durch die Eltern-Likelihood höchstens der Binomialkoeffizient
`C(n, k)` ist, wobei `n` alle Beobachtungen und `k` positive Ergebnisse zählt.
Das Trennen der Ergebnisse in reine Zellen erreicht die Schranke. Das Modell
beweist außerdem die Prädiktionsrekurrenz und die Positivität der
Elternwahrscheinlichkeit.

Positive Ergebnisse allein begrenzen den Informationsgewinn nicht. Vier
positive und vier negative Beobachtungen, aufgeteilt in reine Zellen, ergeben
ein Likelihood-Verhältnis von 70; das Mischen derselben Zählungen in zwei
ausgeglichene Zellen ergibt 18/35. Benennungskosten bleiben Teil des Vergleichs:
Das Multiplizieren eines Preisfaktors von 20 mit acht Namen hebt ihn über 70.
Exakte Gegenbeispiele und semantische Ablehnungskontrollen prüfen diese
Unterscheidungen ohne Gleitkomma-Logarithmen.

Dies sind endliche mathematische Modellbeweise, die von Lean geprüft wurden.
Sie belegen weder eine Anytime-Statistikgarantie noch Korrespondenz mit einem
nativen Scorer oder eine erfolgreiche Erfassung aus einem Laufzeit-Trace,
dessen tatsächliche Zählungen nicht exportiert wurden. Native Ausführung und
portable Verum-Beweisterme unterliegen getrennten Nachweisanforderungen.

## Konstruktion von Zahlen ohne Literale {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py` prüft partielle
Iteration: Null Iterationen bewahren das Anfangsergebnis, eine weitere
Iteration wendet den partiellen Nachfolger an, und ein undefiniertes Ergebnis
bleibt undefiniert. Induktion beweist, dass Null gefolgt von Nachfolgern jede
mathematische natürliche Zahl ausdrückt. Sowohl native Checker als auch
unabhängiges Lean-Replay prüfen diesen strukturellen Kern.

`VerumExternalReplay/NumeralPrograms.lean` verbindet das Ergebnis mit den
bestehenden intrinsisch typisierten Registerprogrammen und deren
Kompositionssatz. Das geschlossene Programm hat keine Eingaben und sein
Literaltyp ist leer. Eine separate beschränkte Interpretation liefert genau
dann eine Zahl, wenn sie in den deklarierten Bereich passt; der Nachfolger am
Maximum ist undefiniert. Für einen vorzeichenlosen 64-Bit-Bereich bedeutet
dies, dass Überlauf ablehnt, anstatt auf null umzubrechen oder einen
unbeschränkten Wert zu erzeugen. Die Verbindung zu typisierten Programmen und
die beschränkte Arithmetik sind Lean-Theoreme, keine zusätzlichen nativen
Primitiven und kein Beweis dafür, dass ein Laufzeit-Enumerator jedes solche
Programm innerhalb endlicher Zeit oder endlichen Speichers ausgibt.
`VerumExternalReplay/CheckedNumerals.lean` verbindet den geprüften Nachfolger
des Beobachter-VM-Modells mit dieser beschränkten Interpretation,
einschließlich Überlaufklassifizierung, Stelligkeits- und Typfehlern. Der
erweiterte Laufzeit-Exportdecoder lässt diese Instruktion explizit zu; der
Legacy-Decoder behält sein ursprüngliches Vokabular.

`verification/external/lean/check_numeral_export.py` prüft eingefrorene native
Numeralprogramme, verschachtelte Aufrufe und Grenzausführungsberichte gegen
das VM-Modell. Der Vergleich umfasst jedes beibehaltene Register, Dispatch- und
Aufrufzähler, Abschluss oder Ablehnung sowie den genauen Halteort und -grund.
Er prüft außerdem, dass der exportierte ursprüngliche und der dekodierte
Programmbaum übereinstimmen. Eingefrorene Beispiele umfassen geschlossene
Numerale, den größten darstellbaren Nachfolger, Überlauf, falsche Stelligkeit
und falschen Argumenttyp; veränderte Berichte müssen die Kernel-Prüfung nicht
bestehen. Dies sind endliche Korrespondenzprüfungen. Portables Byte-Dekodieren,
Bindungs- und Syntaxzell-Abrechnung, Allokationsverhalten und Vollständigkeit
der Laufzeitaufzählung erfordern separate Nachweise.

## Physische Historien und Scheduling {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py` prüft universelle
Gesetze für eine Zustandsmaschine, deren physische Beobachtungen den Zustand
aktualisieren und deren Service-Ereignisse ihn unverändert lassen. Das Löschen
von Service-Ereignissen bewahrt den vollständigen Endzustand. Zwei Historien mit
denselben geordneten physischen Beobachtungen, die im selben Zustand beginnen,
erzeugen daher dasselbe Ergebnis. Beobachtungs-Nutzlasten können
Quellidentitäten und physische Ereigniskennungen beibehalten; weder Reihenfolge
noch Nutzlastidentität werden verworfen.

Die Terme quantifizieren über beliebige Zustands-, Beobachtungs- und Servicetypen
auf unabhängigen Universumsebenen. Sowohl native Checker als auch unabhängiges
Lean-Replay validieren die induktiven Beweise. Kontrollen lehnen eine
Zustandsänderung während des Service, das Löschen einer Beobachtung und das
Vertauschen von Beobachtungen ab. Die zugehörige Quelle ist
`VerumExternalReplay/PhysicalTransducers.lean`. Service-Stottern (Stuttering)
ist Teil dieses mathematischen Modells: Die Anwendung des Satzes auf eine
Laufzeit erfordert separate Nachweise für deren tatsächliche Transitionen,
einschließlich Kapazitäts-, Überlauf- und Ablehnungsverhalten. Er zertifiziert
weder einen Kalibrierungsalgorithmus noch eine statistische Garantie.

## Zugeordnete physische Zeit und Neustart {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean` modelliert eine Dispatch-Uhr mit den
Phasen Ready, In-Flight und Pending-Terminal. Ein Beleg muss mit dem Ursprung
(Origin), der Episode und dem Alter vor der Aktion der Uhr übereinstimmen. Ein
beobachteter Schritt oder eine Ablehnung erhöht das Alter einmal; ein Terminal
setzt das Alter zurück und behält dabei die alte Episode bis zum
Terminal-Abschluss bei. Unbekannte Zustellung belässt die Eigentümerschaft als
ausstehend. Das Veröffentlichen eines Journal-Eintrags macht seinen noch nicht
festgeschriebenen Zeitbeleg nicht entbehrlich, und ein nicht verfolgter Dispatch
blockiert weiterhin den Neustart, solange er aussteht. Ein abgelehnter Neustart
bewahrt die Uhr und den episodenlokalen Zustand des Aufrufers. Geprüfte
Episodenerschöpfung bricht niemals auf null um.

`verification/external/lean/check_physical_clock_export.py` vergleicht
eingefrorene native Übergaben mit diesen Operationen. Es prüft
Zustandskontinuität, beibehaltene Belege, Verbrauch, frische Neustartursprünge
und den projizierten Neustartzustand. Der beibehaltene Korpus umfasst
gewöhnliche Ausführung sowie explizit gekennzeichnete injizierte
Arithmetikgrenzen am exakten vorzeichenlosen 64-Bit-Limit. Beweisregressionen
auditieren Axiome und verlangen die semantische Ablehnung veränderter
Beobachtungen.

Der Lean-Exporter liefert endliche native Korrespondenznachweise. Ergänzende
quellgebundene Rust-Prüfungen führen die Produktionsmethoden der Uhr über
[Kani](https://model-checking.github.io/kani/usage.html) aus und verwenden
symbolische Ganzzahlen voller Breite sowie tatsächliche `Arc`-Identitäten der
Standardbibliothek. Sie prüfen Primitiveigentümerschaft, Erhaltung bei
abgelehntem Neustart, frische Ursprünge, beibehaltene abgelehnte Belege und
Terminal-Überlauf über die von ihren Harnesses zugelassenen Eingaben hinweg.
Erforderliche Erreichbarkeitsfälle üben Arithmetikgrenzen und Ablehnungszweige
aus; absichtlich fehlerhafte Guards, Ursprungsprüfungen und Überlaufverhalten
müssen Gegenbeispiele erzeugen.

Die ausführbare [native Uhrenregression](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)
prüft außerdem, dass erfolgreicher Verbrauch genau die Kante in `Applied`
beibehält, dass Terminal-Nachweise keinen Tick-Nachfolger erzeugen können und
dass ein zugelassener Neustart Punkte invalidiert, die vom alten Ursprung
beibehalten wurden. Ihre Produktionsquellbytes sind mit demselben nativen
Build-Beleg abgeglichen, den der Trace-Korpus verwendet.

`verification/external/kani/rust_replay.py` bewahrt exakte Quellbytes,
explizite Quellauswahlen, Harnesses, Toolchain-Identitäten und rohe
Verifikationsergebnisse. Es lehnt fehlende Verpflichtungen, unerreichbare
Vertragszusicherungen und unerfüllte erforderliche Covers ab. Dieses externe
symbolische Ergebnis ist von einem Verum- oder Lean-Kernel-Zertifikat getrennt.
Quellauswahl und Harness-Annahmen bleiben überprüfbare Bestandteile des
Vertrags; ein Quell-Hash beweist nicht, dass eine Spezifikation angemessen ist.

Diese Primitivprüfungen verwenden sequenzielle Rust-Semantik und vertrauen dem
Compiler, dem Standardbibliotheks-/Allokatormodell sowie dem Solver. Sie
verifizieren weder nebenläufige Verschränkungen (Interleavings) noch vollständige
Organismus-Aufruferkomposition oder Erfassungsauthentizität. Die affine
Disziplin der privaten Beleg-API wird durch den Rust-Typprüfer durchgesetzt.
Ein deklarierter neuer Lauf zertifiziert nicht, dass sich die externe Welt
zurückgesetzt hat, und diese Gesetze begründen weder eine endliche Periode noch
eine Endlich-Faktor-Repräsentation jener Welt.

## Beobachterzyklen über physische Transitionen hinweg {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean)
verbindet die Modelle für Beobachtereigentümerschaft und physische Uhr. Ein
endlicher Phasenfaktor muss bei jeder zugelassenen Aktualisierung innerhalb
seiner Invariante voranschreiten und Lesevorgänge für jede Abfrage bestimmen.
Das bloße Spiegeln eines externen Abfragealters erfüllt diesen
Autonomievertrag nicht. Der Faktor muss weder eine minimale Periode besitzen
noch jede mögliche Eingabe akzeptieren.

Ein gepaarter Schritt bindet beide Belege an eine beibehaltene
Dispatch-Identität, die tatsächliche Eingabe, den exakten Beobachterschnitt und
die festgeschriebene physische Transition. Ein Tick bewahrt den relativen
Phasen-Offset vom beibehaltenen Zustand und Alter des Ankers. Das physische
Alter muss nicht gleich der Beobachterphase modulo der Periode sein. Ein
Terminal-Schritt schreibt dennoch die Beobachteraktualisierung fest und
invalidiert anschließend den Altersanker. Ein zugelassener neuer Lauf ändert den
Uhrenursprung und invalidiert diesen Anker unter Beibehaltung des
Beobachterzustands; ein abgelehnter Neustart bewahrt beides. Eine
Neuverankerung verwendet die tatsächliche Phase des beibehaltenen Zustands und
kann keine Phase null herstellen.

Dies sind universelle bedingte Modellgesetze mit semantischen
Ablehnungskontrollen für gefälschte Nachfolger, fremde Dispatches, veraltete
Allokationen und erfundene Rücksetzungen. Der native Adapter muss belegen, dass
private Dispatch-Identitäten sowohl beide Belege als auch deren Eingabe
authentifizieren und dass die tatsächliche Beobachterauswertung den Phasenfaktor
implementiert. Eingefrorene Beispiele allein können diese Verpflichtungen nicht
erfüllen. Die Gesetze begründen weder eine physische Weltperiode noch das
automatische Auffinden eines geeigneten Faktors.

`verification/external/lean/check_source_cycle_export.py` verknüpft native
VM-Vorbereitungs- und Commit-Belege mit dem erfassten Dispatch, dem
verbrauchten physischen Beleg und der angewendeten Uhrentransition. Es prüft
vollständige Trägerwerte und Ausführungsberichte, exakte Allokationsidentitäten,
öffentliche Inspektion, ausstehende Hälften und Neustarterhaltung. Eine falsche
Aktion kann nicht allein deshalb zu einem gültigen Paar werden, weil eine
autonome Aktualisierung denselben Nachfolgewert erzeugt.

Für unterstützte Primitiv- und lexikalische Aufrufprogramme prüft der Adapter
unabhängig den gesamten strikten Eingabe-Footprint und beweist
Ausführungsübereinstimmung bei Änderungen an ausgeschlossenen externen Eingaben.
Ein ungenutzter externer Lesevorgang verhindert dieses Zertifikat dennoch. Das
exportierte Autonomie-Flag allein liefert keinen Beweis. Das Argument verwendet
feste Primitivsemantik und unabhängig gültige Bindungen; fremde Effekte,
Erfassungsauthentizität und vollständige Aufruferabdeckung bleiben
Implementierungsverpflichtungen.

Verzögertes Mitgliedschafts-Replay leitet verstrichene Aktualisierungen aus der
protokollierten Commit-Kette ab und prüft deren beschränkte Zusammenfassung
sowie den endgültigen Trägerindex. Es schließt nicht aus der Zusammenfassung auf
die Historie. Native Arbeitsbelege müssen ihre Bewilligung (Grant) erhalten;
Ausführungsberichte verwenden explizite Verifikationsbudgets, ohne zu
beanspruchen, die native Ressourcenbelastung zu rekonstruieren. Ausgelassene
Präfixe und synthetische Kontrollen bleiben explizite Nachweisbereiche.

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean)
beweist, wie ein verzögertes Mitgliedschaftsergebnis einem geschlossenen
deterministischen Transitionsgraphen mit einem Anfangspfad und einem sich
wiederholenden Zyklus folgen kann. Für einen Träger der Größe `N`, dessen
Endzustand zu Index `c` zurückkehrt, repräsentiert es jede Anzahl `k` von
Aktualisierungen durch `min(k, N)` und `k mod (N - c)`. Das Transportgesetz
bewahrt den Anfangspfad vor Anwendung des Zyklus-Modulus, funktioniert von
jedem Trägerindex aus und beweist exakte inkrementelle Komposition. Geschützte
Arithmetik begrenzt die gespeicherten Werte und vermeidet die Addition zweier
Reste voller Breite.

Diese Zusammenfassung repräsentiert eine Transitionsfunktion, keine eindeutige
Historie oder Commit-Anzahl: Vollständige Zyklusumdrehungen können dieselbe
Zusammenfassung ergeben. Tatsächliche Eigentümerschafts- und Revisionsprüfungen
müssen weiterhin genau ein Inkrement pro festgeschriebener Aktualisierung
erzwingen. Der Beweis liefert einen arithmetischen Vertrag für den Transport
verzögerter Analyse; er begründet weder nativen Scheduling-Fortschritt noch
Implementierungskorrespondenz oder einen physischen Weltzyklus.

Das [compiler-gestützte arithmetische Replay](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)
verbindet eine eingefrorene native Transportimplementierung mit diesem Modell. Es
kompiliert den tatsächlichen ausgewählten Rust-Quelltext nach MIR, übersetzt
dessen unterstützte vorzeichenlose Operationen und Kontrollfluss und prüft die
resultierende Arithmetik mit Lean. Der Beweis deckt alle 64-Bit-Zustände ab, die
die Lasso-Invariante erfüllen, sowie beliebige logische verstrichene Zählungen.
Überlauf-Guards, Division-durch-Null-Prüfungen und der ursprüngliche
Mitgliedschaftsfehler bleiben explizit. Native Grenzprüfungen und separat
kompilierte semantische Mutationen ergänzen den universellen Beweis.

Dieser Adapter unterstützt eine eingeschränkte azyklische skalare Teilmenge und
lehnt nicht unterstützte Instruktionen ab. Der Rust-Compiler, die geprüfte
Quellauswahl und der MIR-Übersetzer bleiben vertrauenswürdige
Frontend-Komponenten; der Lean-Kernel prüft den übersetzten Beweis. Dieses
ergänzende Ergebnis besitzt noch kein natives Verum-Zertifikat. Es zertifiziert
weder Rust-Maschinencode noch allgemeine fremde Programme oder die Aufrufer, die
die Zusammenfassung vorantreiben und verbrauchen. Timeouts und Werkzeugfehler
bleiben ergebnislos und können keine semantische Ablehnungskontrolle erfüllen.

## Kanonische Konstruktionspartitionen {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean` partitioniert jedes nichtleere endliche
Tupel von Kind-Ankunfts-IDs nach seiner maximalen ID und der ersten Position,
die dieses Maximum erreicht. Positionen vor dem Anker liegen strikt unter dem
Maximum; Positionen danach dürfen gleich dem Maximum sein. Der konstruktive
Selektor beweist vollständige Abdeckung und Disjunktheit für beliebige
Stelligkeit, einschließlich wiederholter Maxima.

Ein exaktes Zulassungsprädikat, etwa eine Baumgrößen-Schranke, bewahrt diese
eindeutige Partition für zugelassene Tupel. Dies ermöglicht das inkrementelle
Scheduling endlicher kartesischer Regionen, ohne dass zuvor eine vollständige
Größenschicht erforderlich ist. Die Gesetze betreffen unveränderliche IDs und
die mathematische Partition; sie begründen weder native Überlaufbehandlung noch
Scheduler-Fairness, Ressourcenschranken oder die Korrektheit der erzeugten
Programme. Leere Tupel erfordern einen separaten Fall für nullstellige
Konstruktoren.

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean)
beweist Ränge für geordnete Alternativenblöcke und kartesische
Instruktionswörter. Eine Alternative belegt `pool^arity × product(child cardinalities)`
Namen. Primitive und bereits erfasste Aufrufalternativen haben Kindgewicht eins;
eine leere Kindfamilie macht ihren gesamten Alternativenblock leer. Die Auswahl
nur einer flachen Teilmenge bewahrt die vollständigen gewichteten Basen
(Radizes) des ursprünglichen Katalogs.

Die Gesetze begründen Abdeckung, Injektivität und Rangschranken, den
arithmetischen Schritt `rank′ = rank × radix + digit` sowie disjunkte kumulative
Längenblöcke einschließlich Ausgabeauswahl. Vorhergehende Adressen müssen nicht
aufgezählt werden. Kindanzahlen müssen exakt sein: gesättigte untere Schranken
bestimmen keine Ordinalzahl. Die Anwendung dieser Gesetze auf eine Laufzeit
erfordert zusätzlich denselben unveränderlichen Katalog, dieselbe
Faktoreigentümerschaft und dieselbe Reihenfolge wie ihre native Aufzählung und
Kodierung.

## FIFO-Abfertigung mit fortsetzbarer Arbeit {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean` erweitert das gemeinsame
FIFO-Abfertigungsmodell um Mikroschritte mit gehaltenem Kopf. Ankünfte werden
angehängt, während der ausgewählte Eigentümer am Kopf verbleibt; ein
abgeschlossenes Quantum entfernt diesen Eigentümer oder reiht ihn nach bereits
zugelassenen Ankünften wieder ein. Arbeits- oder Speicherverweigerung bewahrt die
Warteschlange und zählt nicht als abgeschlossene Abfertigung.

Ein Eigentümer, der sich bereits in einer endlichen Warteschlange befindet,
erhält eine abgeschlossene Abfertigung innerhalb eines Quantums pro anfänglichem
Vorgänger plus seinem eigenen, sofern jedes dazwischenliegende Quantum einen
endlichen Abschlusszeugen hat. Die Anwendung dieser Prämisse erfordert
beibehaltenen Speicher, schließlich nutzbare Arbeits- und Speicherbewilligungen,
endliche eingefrorene Eingaben und terminierende primitive Callbacks. Beliebige
Pausenpräfixe liefern keine Abfertigungsgarantie. Die Schranke zählt
abgeschlossene Quanta; sie liefert weder eine feste Latenz noch garantierte
Kandidatenakzeptanz, unbeschränkte Beibehaltung in festem Speicher oder eine
Rust-Verfeinerung.

`VerumExternalReplay/WorkDrain.lean` beweist die Abrechnung für einen äußeren
Service-Besuch unter Verwendung der bestehenden Arbeitsbewilligung des
Callbacks. Eine positive Bewilligung wird unverändert an den Callback
übergeben; seine verbleibende Arbeit darf nicht zunehmen. Verbraucht er nichts,
verbraucht die Übergabe eine Einheit. Andernfalls fällt keine zusätzliche
Gebühr an. Die exakten Besuchskosten betragen `max(1, native work spent)` mit
einem strikt kleineren, nichtnegativen Rest. Diese äußere Gebühr berechnet
unbezahlte Phasenwechsel innerhalb eines Callbacks nicht erneut.

Für jede zugelassene endliche Sequenz sind die Besuchskosten plus der endgültige
Rest gleich der ursprünglichen Bewilligung. Sowohl ihre Summe als auch die
Anzahl der Besuche sind durch diese Bewilligung beschränkt; das Aneinanderfügen
von Runden bewahrt die Gleichheit. Nullbewilligungen lassen keine Besuche zu.
Der administrative Overhead kann mit der Partitionierung der Bewilligung
variieren. Diese arithmetischen Gesetze begründen weder Callback-Terminierung
noch Eigentümerschaftserhaltung oder native Implementierungskorrespondenz.

## Reservierung von Nachweisen vor der Berechnung {#reserving-evidence-before-computation}

Eine aufgeschobene Berechnung muss die Deklaration bewahren, die ihr
Nachweisbudget bestimmt hat. `verification/certificates/check_predeclared_evidence.py`
prüft Modellgesetze für steigende, injektive Reservierungsindizes, unveränderte
Reservierungen bei Abschluss sowie Ablehnung ohne Rückerstattung eines Index.
Die Deklaration ist ein unveränderlicher Wert: Sie kann Quelle, Ursprung,
Kalibrierungsende, Signatur, Familienadresse und Kriterium enthalten. Das
Abschließen von Berechnungen in einer anderen Reihenfolge weist ihnen keine
neuen Reservierungsindizes zu.

Geordnete Puffer behalten ihre Reservierung und ihre exakte Zeilenfolge bei. Das
Anhängen von Batches setzt durch Konkatenation zusammen; Pausieren lässt das
Präfix unverändert, und Transfer behält dieses Präfix bei. Ein separater
Validierungspuffer startet leer an einer gelieferten Auswahlgrenze. Diese
strukturellen Gesetze besitzen portable Beweisterme, die sowohl von nativen
Checkern als auch durch unabhängiges Lean-Replay geprüft werden.

`VerumExternalReplay/PredeclaredEvidence.lean` beweist außerdem exakte
Zulassungs- und Risikoabrechnungsgesetze. Seine quellgebundene Transition lehnt
fremde Quellen, nicht steigende Zeilenordinalzahlen und erschöpfte Kapazität
ab. Die Kalibrierung protokolliert die zuletzt verbrauchte Zeile, sodass
Versuchszeilen strikt größere Ordinalzahlen haben müssen. Die Auswahl
protokolliert die nächste physische Ordinalzahl: Die Validierung lässt diese
Ordinalzahl und spätere zu, während dieselben Quell-, Ordnungs- und
Kapazitätsprüfungen beibehalten werden. Die rationale Zuweisung
`1 / ((j + 1) * (j + 2))` hat eine gesamte endliche Präfixmasse von höchstens
eins, einschließlich Präfixen mit übersprungenen Reservierungen. Diese
arithmetischen und Zulassungserweiterungen sind Lean-Beweise; sie sind keine
zusätzlichen arithmetischen Primitiven im nativen Term-Checker.

`verification/external/lean/check_predeclared_export.py` prüft eingefrorene
Deklarations- und Auswahl-Snapshots gegen diese Gesetze. Es vergleicht
Deklarationsidentität, nativ bezahlte Ordinalzahlen, beibehaltene Quelle und
Ursprung, geordnete Stichprobenpräfixe, Kapazität, zwischengespeicherte versus
unabhängig abgeleitete Eingaben sowie Validierungszulassung. Für eine abgelehnte
Vorauswahlzeile prüft es, dass gewöhnliche Quell-, Ordnungs- und
Kapazitäts-Guards sie zulassen würden, während die Auswahlgrenze sie ablehnt
und den Puffer bewahrt. Die erste frische Zeile muss dieselben Guards bei
durchgesetzter Grenze passieren. Eine fehlende Signatur bleibt fehlend;
übereinstimmende Nullfelder können keine Signatur begründen. Der Bericht listet
nicht verifizierte Verpflichtungen auf, darunter Ablehnungsdiagnosetext,
epochenübergreifende Ersatzquellen, Kriteriumssemantik und exakte
Grammatikkardinalität.

Die Anwendung des Modells auf ein Programm erfordert exportierte Zeugen für die
tatsächliche eingefrorene Deklaration, Zeilenherkunft, Ressourcenverweigerungen
und Auswahlgrenze. Das Modell allein belegt weder den einmaligen Verbrauch einer
Laufzeitressource noch statistische Unabhängigkeit oder dass die Validierung
nach der physischen Auswahl begonnen hat.

## Nicht vertrauenswürdige Eingaben und Limits {#untrusted-inputs-and-limits}

Verwenden Sie den Prozess-Adapter für nicht vertrauenswürdige Artefakte. Er
startet vor dem Parsen von Termen einen frischen Kindprozess, löscht geerbte
Umgebungsvariablen und räumt den Kindprozess bei Abschluss, Fehler oder
Zeitüberschreitung ab. Der Elternprozess validiert das logische Profil des
Workers, die Checker-Identität, die Ressourcenrichtlinie und die
Ergebniskonsistenz. Beweismetadaten können das Budget des Verifizierers weder
auswählen noch vergrößern.

Die Standard-Zulassungsrichtlinie erlaubt 1 MiB Eingabe, 65.536 Term- und
Universumsknoten sowie eine logische strukturelle Tiefe von 128. Eine iterative
JSON-Envelope-Prüfung begrenzt die physische Verschachtelung vor dem
Dekodieren; logische Schranken werden getrennt geprüft. `verum_source_proof`
wendet dieselbe iterative JSON-Envelope-Prüfung mit `O(1)`-Stackbedarf
(`REPORT_JSON_NESTING_LIMIT` / `RECEIPT_JSON_NESTING_LIMIT`) zusammen mit den
strukturellen `AdmissionLimits`-Schranken in `SourceReport::decode_bounded` und
`SourceReport::decode_for` an, sodass gültige serialisierte Beweisberichte und
persistierte Studio-Quittungen mit mehr als 128 JSON-Containern sauber auf
gewöhnlichen Stacks dekodiert werden, ohne an ein festes 128-Container-Limit
des Parsers zu stoßen. Die
Standard-Worker-Richtlinie erlaubt fünf Sekunden Echtzeit (Wall Time), drei
Sekunden CPU-Zeit, einen 16 MiB Stack, 64 KiB Ausgabe sowie eine
Speicherabbruchschwelle von 512 MiB. Dies sind Verifizierer-Vorgaben, keine
Grenzen für die Größe mathematischer Theoreme.

Aufrufer wählen eine Richtlinie explizit. Für das obige Identitätsbeispiel:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

Die CLI akzeptiert außerdem `--max-bytes`, `--max-depth`, `--cpu-seconds`,
`--memory-bytes`, `--stack-bytes` und `--output-bytes`. Eingebettete
Integrationen verwenden `process::replay_with_limits` mit einem
`limits::ReplayLimits`-Wert. Direktes vertrauenswürdiges Replay verwendet
`admission::replay_with_limits` mit `limits::AdmissionLimits`. Explizite
Richtlinien werden nicht stillschweigend auf die Standardwerte gekappt. Geerbte
Betriebssystem-Limits können strengere Obergrenzen auferlegen, die der Worker
protokolliert. Nicht unterstützte Prozesslimit-Konfigurationen fallen nicht auf
unbeschränktes Replay zurück.

Berichte unterscheiden `accepted`, `rejected`, `unsupported`, `resource_exhausted`
und `inconclusive`. Eine strukturelle oder bekannte Prozessbudget-Erschöpfung
ist `resource_exhausted`; ein nicht verfügbarer Worker, ein Absturz oder eine
ungültige Worker-Antwort ist `inconclusive`. Exit-Codes sind 0 für Akzeptanz, 1
für Ablehnung, 2 für eine nicht unterstützte Anfrage oder einen Nutzungsfehler,
3 für Ressourcenerschöpfung und 4 für ein ergebnisloses Resultat. Weder
Erschöpfung noch ein ergebnisloses Resultat belegt, dass das Theorem falsch ist.
Das Erhöhen eines Budgets autorisiert mehr Prüfungsarbeit; es liefert keine
fehlenden Beweisnachweise.

Unix-Systeme, die Adressraum-Limits unterstützen, setzen die gewählte Schranke
durch. macOS verwendet eine abgetastete Überwachung des Resident-Memory: Die
Schwelle kann zwischen Abtastungen überschritten werden und ist keine
sofortige Allokationsgarantie. Deployments, die eine harte Gesamtspeichergrenze
erfordern, müssen den Worker-Dienst zusätzlich auf Betriebssystem- oder
Container-Ebene einschränken.

Natives Replay prüft ein Urteil zunächst durch explizite Substitution und
anschließend durch Normalization by Evaluation. Jeder Algorithmus verfolgt die
Typisierungsprämissen, die er noch belegen muss, auf einem expliziten
Arbeits-Stack. Erschöpft eine Herleitung ihr Prämissenbudget, trägt der Bericht
`resource_exhausted` mit dem Diagnosecode `derivation_limit`. Der
Substitutions-Checker meldet separat `normalization_limit`, wenn der
Weak-Head-Reduktion die Schritte ausgehen. Beide Ergebnisse lassen das Urteil
offen.

Unabhängiges Lean-Replay führt seine eigenen Typisierungsregeln aus und meldet
seine eigenen Ressourcenlimits. Sein Rekursionstiefenbudget und die Prämissen-
und Reduktionsbudgets der nativen Checker zählen unterschiedliche Operationen.
Verwenden Sie isoliertes Replay für nicht vertrauenswürdige Eingaben, um auch
CPU-Zeit und Speicher zu begrenzen.

Portable Zertifikatskontrollen erfordern abgeschlossene semantische Verdikte
aus nativer und unabhängiger Prüfung. Leere Batterien, nicht unterstützte
Ergebnisse, erschöpfte Prüfungen und inkonsistente Berichte lassen das Gate
fehlschlagen. Differenzielle Kampagnen erfordern außerdem nichtleere Arbeit und
mindestens zwei verschiedene registrierte Checker. Übereinstimmung zwischen
Algorithmen ist ein Regressionsnachweis, kein Beweis für die Korrektheit des
Kernels.

Portable Replay-Belege binden eine frische Aufruf-UUID an die exakte Batterie,
erwartete Ergebnisse, Grundlagen, Erzeugerquellen und Checker-Programmhashes.
Verwenden Sie `--run-id` mit einer frisch vom Aufrufer erzeugten UUID für
automatisierte Workflows; verwenden Sie sie bei einem Wiederholungsversuch
niemals wieder. Die Veröffentlichung nutzt atomare Ersetzung. Unterbrochene
Arbeit bleibt `running` oder `failed`, und laufbezogene Belege liegen neben dem
Bericht in dessen `.runs`-Verzeichnis. Konsumenten verwenden
`certificate_runner.require_replay_report` mit der erwarteten Run-ID, dem
Anfragemanifest und dem Prozess-Exit-Code. Der Anfragevergleich bewahrt exakte
JSON-Werte in jeder Tiefe: `true`, `1` und `1.0` können einander nicht
ersetzen. Ein Pfad, ein alter Beleg oder ein Exit-Code allein kann nicht
belegen, dass das angeforderte Replay abgeschlossen wurde.

Legacy-CLI-Audit-Artefakte besitzen keine solche Eingabe-/Laufbindung.
`verum audit --bundle` protokolliert den aktuellen Gate-Ausführungsstatus sowie
die ausführbare Identität und lädt diese Dateien nicht als Nachweis. Sein Feld
`checks_passed` beschreibt die konfigurierte Gate-Ausführung; `l4_load_bearing`
ist falsch. Unabhängige Beweiszulassung erfordert weiterhin eine exakte Aussage,
Annahmen und ein geprüftes Zertifikat.

Universumsebenen verwenden beschränkte Ganzzahlen für kompakte Serialisierung
und strukturierte Nachfolger für größere Werte. Die Ganzzahlbreite deckelt die
Universumshierarchie nicht. Sowohl beide nativen Algorithmen als auch
unabhängiges Lean-Replay prüfen die gewöhnliche Formation auf diesen Ebenen,
einschließlich des Kinds des beanspruchten Typs, ohne Überlaufausnahmen. Der
Lean-Nachfolgersatz beweist exaktes Inkrement und striktes Wachstum. Die
tatsächliche Implementierung kompakter Offsets ist strukturell total; Lean
beweist exakte Denotation, Erhaltung beschränkter Übertragungsliterale und
Kürzung eines gemeinsamen Offsets unter den deklarierten
Übertragungsbereichs-Bedingungen. Präfixextraktion und -entfernung sind
ebenfalls strukturell total. Lean beweist, dass das Entfernen eines verfügbaren
Präfixes genau diesen Betrag subtrahiert, gültige Übertragungsliterale
bewahrt und die ursprüngliche Denotation wiederherstellt, wenn das Präfix
wieder addiert wird. Die Verfügbarkeitsbedingung ist wesentlich: Eine übermäßige
Entfernung wird nicht durch abgeschnittene Subtraktion natürlicher Zahlen
gerechtfertigt. Maximum-Flattening und -Wiederzusammensetzung sind totale
Funktionen im Lean-Checker. Ihre Beweise bewahren das vollständige endliche
Maximum, einschließlich leerer Eingabe und Nullentfernung, und behalten gültige
Übertragungssyntax unter Bedingungen gültiger Eingaben bei. Diese Gesetze
begründen nicht die Korrektheit des gesamten Ebenen-Normalisierers oder
Typprüfers.

## Reichweite der Nachweise {#scope-of-the-evidence}

Akzeptanz betrifft exakt das übermittelte formale Urteil. Sie zertifiziert
weder, dass ein Prosasatz korrekt übersetzt wurde, noch dass ein
Laufzeitprogramm ein mathematisches Modell implementiert oder dass externe
Zitate und Graphkanten gültige Prämissen sind. Quellelaborierung und importierte
Theorien erfordern separate Verträge und Nachweise.

Ein Wissenssystem sollte Replay-Ergebnisse an das exakte Quellartefakt, die
Revision und den Checker binden. Geänderte Bytes erfordern ein erneutes Replay.
Importiertes JSON, das eine erfolgreiche Verifikation behauptet, darf niemals
anstelle der Ausführung des Checkers als vertrauenswürdig gelten. Aktualität
von Abhängigkeiten und Beweisgültigkeit sind getrennte Eigenschaften: Ein Beweis
genau einer Aussage rechtfertigt keine bearbeitete Aussage.
