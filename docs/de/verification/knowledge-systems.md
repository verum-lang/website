---
sidebar_position: 5
title: "Verifikationsprofil für Wissenssysteme"
description: "Ein reproduzierbares Beweisterm-Profil und ein expliziter Integrationsvertrag für Noesis und andere Systeme, die Theorien, Annahmen und Verifikationsnachweise verwalten."
locale: "de"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/de/docs/verification/knowledge-systems"
---

# Verifikationsprofil für Wissenssysteme {#knowledge-system-verification-profile}

Ein Wissenssystem braucht mehr als ein boolesches Feld „verifiziert“. Es muss
festhalten, was geprüft wurde, unter welchen Annahmen, durch welchen Mechanismus
und ob diese Prüfung abgeschlossen wurde. Diese Seite definiert ein eng gefasstes, reproduzierbares
Verum-Profil sowie die Schnittstellenanforderungen für den Einsatz in Noesis.
Der portable native Prüfer und der bereichsgebundene (scoped) Quell-Elaborator stehen bereit.
Noesis bindet sie über begrenzte Worker ein; gespeicherte Erfolgsflags ersetzen
niemals das Replay des exakten Artefakts.

## Schnellstart {#quick-start}

Modellieren Sie den strukturierten Bericht `Accepted` / `Rejected`, der bei der Validierung einer geschlossenen Beweisterm-Aussage zurückgegeben wird:

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## Das minimale Beweisterm-Profil {#the-minimal-proof-term-profile}

Die Eingabe ist ein geschlossenes `.vproof`-JSON-Zertifikat, das `term` und
`claimed_type` enthält. Die Autorität ist
`verum_proof::proof_checker::Certificate::verify` (re-exportiert von
`verum_kernel`), bereitgestellt über
`verum check-proof`. Sein Kalkül umfasst abhängige Funktionen, abhängige
Paare und Identitätstypen mit vollständiger basierter Identitätsinduktion. Es besitzt keinen beliebigen
Axiom- oder Solver-Zeugen-Konstruktor.

Auf Beweisterm-Ebene können unterstützte Annahmen explizite Π-Binder
in einem bedingten Theorem sein. Eine nicht unterstützte Grundlage oder Konstruktion erfordert
ein anderes deklariertes Prüferprofil; ein Grundlagen-Tag kann die
Inferenzregeln dieses Profils nicht erweitern.

### Exaktes Verum-Quellprofil {#exact-verum-source-profile}

`verum_source_proof` verwendet den produktiven FastParser und eine explizite logische
Interpretation, `verum-source-pi-id/1`. Es behält einen geordneten, getypten Binder-Kontext
mit stabilen Identitäten bei, bevor es in native de-Bruijn-Terme herabsenkt (lowering).
Typen, Werte, explizite Prämissen und Universumsnamen bleiben getrennt. Die
geschlossene Aussage enthält **alle** Parameter: Die Akzeptanz von `Π(h : P). P`
belegt `P` nicht ohne `h`.

Der Transport ist ein strikter JSON-Umschlag mit `profile`, `source` (tatsächlicher
Verum-UTF-8-Text) und `declaration` (die ausgewählte Top-Level-Deklaration).
Dies ist ein Quellträger, keine zweite Theoremsprache. Ein kleines Beispiel:

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

In diesem **logischen Profil** bezeichnen Funktionstypen totale abhängige Funktionen.
Dies zertifiziert weder die Terminierung noch die Verträge beliebiger ausführbarer Funktionen.
Das unterstützte Fragment umfasst explizite Typen/Universen, abhängige Funktionsfamilien,
rein Meta-parametrisierte abhängige Rang-2-Gesetzeshypothesen
(`fn<i: meta X>() -> E(...)`, die ohne Dummy-Laufzeitargument direkt durch
explizite Termanwendung `law(j)` instanziiert werden und zu demselben abhängigen
Produkt wie `forall i: X. ...` elaborieren), Applikation, Gleichheits-/Identitätstypen
und unterstützte Beweiskonstruktoren. Zum Beispiel:

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

Unbekannte Namen werden zurückgewiesen; Importe und unzusammenhängende Top-Level-Axiome werden nicht
stillschweigend in den Kontext des ausgewählten Theorems aufgenommen. Bibliotheksimporte, Effekte,
rekursive Definitionen und nicht unterstützte Syntax benötigen ihre eigenen geprüften Erweiterungen.

### Gleichheitstransport und bereichsgebundene Taktiken {#equality-transport-and-scoped-tactics}

Das Profil unterstützt `intro`, `rewrite`, Identitäts-`cases` und `-induction`,
`exact`, `assumption`, `reflexivity` sowie die sequenzielle Komposition mit `;`. Jeder erfolgreiche Beweis erzeugt ein gewöhnliches
natives Zertifikat, das sowohl durch Substitution als auch durch Normalization by Evaluation geprüft wird.
Beispielsweise transportiert die Gleichheit zweier Indizes einen Wert zwischen den entsprechenden
Typen einer abhängigen Familie:

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)` ersetzt Vorkommen des linken Endpunkts von `h` im Ziel durch
seinen rechten Endpunkt; `rewrite < h` kehrt diese Richtung um. Das Matching nutzt die
bereichsgebundene (scoped) Termstruktur einschließlich der Binder-Identitäten und nicht den Bezeichnertext.
`intro(name)` führt einen abhängigen Funktionsbinder ein; `intro(x, y)` führt
zwei ein. Ein unbenanntes `intro` erzeugt einen anonymen Binder, der über `assumption` nutzbar ist.
Verschachtelte Sequenzen bewahren diesen Gültigkeitsbereich. Ein Beweis muss sein verbleibendes Ziel schließen;
unvollständige Sequenzen und Taktiken nach einem abgeschlossenen Beweis werden zurückgewiesen.

Quantor-Annotationen teilen sich den regulären Typparser, einschließlich abhängiger
Familien und Identitätstypen. So kann ein Beweis eine Gleichheitshypothese
direkt aus seiner quantifizierten Aussage einführen:

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

Klammern Sie die Bindung ein, wenn ihr Typ einen qualifizierten Namen enthält: Außerhalb dieser
Klammern beendet der erste Punkt die Annotation und beginnt den quantifizierten Rumpf.
Punkte innerhalb begrenzter Typargumente bleiben Teil ihrer qualifizierten Namen.

Das Umschreiben (Rewriting) konstruiert eine Typfamilie und transportiert Evidenz über den nativen
Identitätseliminator. Umgekehrte Pfade werden mit derselben Regel abgeleitet, ohne ein
Symmetrieaxiom. Die konstruierte Familie muss selbst wohlgetypt sein: Die Änderung eines
Index darf einen lokalen Wert, der vom ursprünglichen Index abhängt, nicht stillschweigend neu typisieren.
Das Umschreiben von Hypothesen mit `at` und implizites Matching durch Konversion liegen außerhalb
dieses Profils. Die abschließenden Kernel-Prüfungen verwenden weiterhin definitorische Gleichheit.

### Beweisabhängige Identitätsinduktion {#proof-dependent-identity-induction}

Ein Gleichheitsbeweis kann in der zu beweisenden Eigenschaft vorkommen. Für einen Pfad
`path: Path<a>(x, y)` prüft die basierte Identitätsinduktion eine Familie, die sowohl vom
Endpunkt `y` als auch vom Pfad selbst abhängt. Evidenz am Basispunkt, zusammen mit
Reflexivität, erstreckt sich auf jeden Endpunkt und Pfad:

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)` konstruiert in diesem logischen Profil den Reflexivitätsbeweis von `Path<a>(x, x)`.
Es führt keine Annahme ein. `induction path` abstrahiert den
Pfad und seinen rechten Endpunkt aus dem Ziel und reduziert die verbleibende Verpflichtung
auf den reflexiven Fall. Hier liefert `exact(base)` diese Evidenz. `cases path`
ist für Identitätsbeweise äquivalent; beide lassen sich mit `intro` und anderen unterstützten
Taktiken kombinieren. Dieselbe Regel unterstützt Familien in unterschiedlichen expliziten Universen.

Das native Zertifikat enthält `IdElim(motive, base, path)`. Sein Motiv hat den Typ
`Π(y : A). Π(p : Id(A, x, y)). Type(v)`, seine Basis hat den Typ
`motive(x, Refl(x))` und sein Ergebnis hat den Typ `motive(y, path)`.
Es wertet nur dann zur Basis aus, wenn sich der Pfad auf Reflexivität reduziert. Allein gleiche
Endpunkte machen einen neutralen Beweis nicht reflexiv, und die Regel behauptet
nicht, dass alle Beweise einer Gleichheit zusammenfallen. Der bestehende Zertifikat-Konstruktor `J`
behält seine endpunktabhängige Transportsemantik.

### Abhängige lokale Hypothesen {#dependent-local-hypotheses}

Die Identitätsinduktion verallgemeinert automatisch lokale Hypothesen, deren Typen vom
Endpunkt oder vom Gleichheitsbeweis abhängen, einschließlich weiterer lokaler Variablen, die von diesen
Hypothesen abhängen. Dies funktioniert für Deklarationsparameter und durch `intro` eingeführte lokale Variablen,
selbst wenn ein abhängiger Wert in der Parameterliste vor dem Pfad steht:

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

Das Induktionsmotiv quantifiziert `value` an jedem Endpunkt. Im reflexiven Zweig
hat `value` den Typ `p(x)`, sodass `exact(value)` diesen Zweig abschließt. Das erzeugte
Zertifikat abstrahiert den Zweigwert mit einem Lambda, führt die Identitätsinduktion aus
und wendet die entstehende Funktion auf das ursprüngliche `value: p(y)` an. Das Theorem
behält alle seine ursprünglichen Parameter und Annahmen; kein bestehender Wert wird auf
einen anderen Typ gecastet.

Die Verallgemeinerung bewahrt Abhängigkeitsreihenfolge, lexikalisches Shadowing und explizite
Universumsparameter. Sie behandelt auch Hypothesen, deren Typen den Gleichheitsbeweis
selbst erwähnen, und lässt sich mit weiteren Identitätsinduktionen verknüpfen. Lokale Namen beziehen sich auf ihre
wiedereingeführten Zweigwerte. Die Endpunkt- und Pfadparameter selbst bleiben
mit ihren ursprünglichen Typen verfügbar; verwenden Sie `x` und `@builtin_refl(x)`, um
den reflexiven Endpunkt und Beweis in einem Zweigterm auszudrücken.

Der Träger des Pfads, sein fester Ursprung und die von ihnen benötigten Parameter bleiben fest.
Die Zielabstraktion nutzt bereichsgebundenes strukturelles Matching und muss für beliebige Endpunkte und Pfade
eine wohlgetypte Familie liefern. Eine schlecht getypte Familie wird zurückgewiesen;
Verallgemeinerung rechtfertigt keine Elimination über feste Schleifen (Fixed-Loop-Elimination) und identifiziert keine beliebigen
Beweise. Das Umschreiben einer benannten Hypothese mit `rewrite ... at ...` bleibt eine separate,
in diesem Profil nicht unterstützte Operation. Sowohl die nativen Prüfer als auch das unabhängige Lean-Zertifikat-Replay
validieren die erzeugten abhängigen Funktionen und Identitätseliminatoren
mit ihren bestehenden Regeln.

Bauen Sie den eigenständigen Host-Worker ohne LLVM:

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

Die konfigurierte Rust-Toolchain des Repositories ist erforderlich. Ein vertrauenswürdiger Host startet
`verum-source-replay --worker` mit einem Quellumschlag auf stdin über den
gemeinsamen Supervisor `verum_proof::process::run_worker`. Die Worker-Ausführung unterliegt
Grenzen für Ein-/Ausgabe, Wanduhrzeit, CPU, Stack und Speicher. Die direkte Nutzung des Workers
ist eine Low-Level-Schnittstelle; der Host-Supervisor liefert die Wanduhrzeit-Begrenzung.

Ein erfolgreicher Bericht enthält den vollständigen Quell-SHA-256, Byte-Spanne
und Digest der Deklaration, die Elaborator-Identität, das geordnete Teleskop, die bereichsgebundene Konklusion,
die Universums-Korrespondenz und das native Urteil. Die Elaborator-Identität deckt
die Parser- und Übersetzungsimplementierung ab; der native Prüfer besitzt eine eigene
Identität. Sowohl Substitutions- als auch Normalization-by-Evaluation-Replay müssen
übereinstimmen (unter `verum-native/1` oder explizit gewähltem `verum-native-funext/1`).
Aufrufer dekodieren die Worker-Ausgabe über `SourceReport::decode_bounded` oder
`SourceReport::decode_for`, die eine iterative JSON-Container-Envelope-Prüfung mit
`O(1)`-Stackbedarf (`REPORT_JSON_NESTING_LIMIT`) zusammen mit strukturellen
`AdmissionLimits`-Schranken ausführen, sodass gültige Beweisberichte mit mehr als
128 JSON-Containern sauber auf gewöhnlichen Thread-Stacks dekodiert werden.
Das Hashing der Quelle identifiziert die Eingabe; es beweist nicht die Korrektheit der Übersetzung.
Unabhängige Aussage-/Term-Orakel und adversariale Scope-Tests prüfen diese
zusätzliche Grenze.

Noesis lässt diesen Träger als `application/vnd.verum.source+json` zu. Nur eine vertrauenswürdige
Startkonfiguration wählt `--verum-source-checker /absolute/path`; Korpusinhalt
und Remote-Anfragen können kein Programm auswählen. Die Engine prüft Quell-
und Spannenidentitäten, rekonstruiert die vollständige Aussage aus dem Teleskop, prüft
deren Gleichheit mit dem beanspruchten Typ des Zertifikats und wiederholt das native Replay mit
ihrem eigenen installierten Prüfer. Eine Abweichung zwischen Elaborator und nativem Prüfer ist nicht schlüssig (inconclusive).

Exact-Source-Abhängigkeiten bewahren Papier-Zitate und Revisionen. Sie **zertifizieren
nicht** die semantische Äquivalenz von Prosa und Formalisierung. Die Archivwiederherstellung
bewahrt diese Bytes und Verknüpfungen, und die Verifikation wird erneut ausgeführt.
Ein Bericht für eine Revision kann keinen geänderten Beweis oder eine zukünftige Revision
über einen historischen Schnappschuss zertifizieren.

### Fehler im Quellcode lokalisieren {#locating-source-errors}

Ein nicht erfolgreicher Quellbericht kann `diagnostic_span` enthalten: einen halboffenen UTF-8-Byte-Bereich
und den SHA-256-Hash genau dieses Fragments. Der vollständige Quell-Hash und
die ausgewählte Deklaration binden seinen Kontext. Der Bereich ist unabhängig von der ausgewählten
Deklarationsspanne; ein Modul-Parse-Fehler kann außerhalb dieser Deklaration auftreten.
Ein leerer Bereich markiert eine Einfügeposition, einschließlich des Eingabeendes.

Ein Konsument prüft Grenzen, UTF-8-Grenzen und beide Hashes, bevor er hervorhebt.
Textbereiche (Textareas) verwenden UTF-16-Koordinaten und normalisieren unter Umständen CRLF zu LF: Die Navigation muss
diese Projektion berücksichtigen, ohne die gespeicherte Quelle zu verändern. Wenn Text,
Deklaration oder Projektion nicht mehr übereinstimmen, fordert der Client eine neue Prüfung an,
anstatt anderswo nach einem ähnlichen Wort zu suchen. Ein Graph-Inspektor liest exakt die
geprüfte Revision und ersetzt sie niemals stillschweigend durch die neueste.

Der Bericht behält die primäre Parser-Diagnose oder den innersten bekannten Elaborationsbereich.
Er ist keine erschöpfende Fehlerliste. Historische Berichte ohne dieses
optionale Feld bleiben lesbar; erfolgreiche Berichte lassen es weg. Koordinaten verleihen
keine Beweisautorität. Klammern gruppieren Ausdrücke, ohne eine logische
Regel hinzuzufügen: Der umschlossene Term muss dieselben nativen Prüfungen bestehen.

### Grenze von Quelle zu Ziel {#source-to-goal-boundary}

Eine Quelldeklaration und ein korrekt typisierter Kernel-Term sind unterschiedliche Eingaben.
Die ältere Compiler-/Taktik-Brücke ist eine andere API als das obige bereichsgebundene
Quellprofil. Ihre Zulassungsgrenzen bleiben bestehen:

| Einstiegspunkt | Akzeptierte Eingabe oder explizite Ablehnung |
|---|---|
| `from_theorem_decl` | Parameterfreie, prämissefreie Theorem-/Lemma-Propositionen im unterstützten Propositionsvokabular; generische Parameter, Wertparameter und `requires`-Klauseln liefern `UnsupportedExpression` |
| `elaborate_theorem` | Verwendet dieselbe Zielkonversion und erfordert einen unterstützten Beweiskörper; eine nicht unterstützte Zielübersetzung erzeugt kein Zertifikat |
| `from_fn_decl` | Die Konversion von Quell-Funktionsverträgen liefert `UnsupportedExpression`; Signatur, Ergebnis, Rumpfrelation und Konnektiv-Semantik werden von dieser Brücke nicht bereitgestellt |
| `from_refined_type` | Die Konversion von Quell-Verfeinerungen liefert `UnsupportedExpression`; ihr tatsächlicher Basistyp und Binder werden nicht durch `Universe(0)` ersetzt |
| `VerificationGoal` / `from_refinement` | Explizite formale Zielkonstruktion bleibt verfügbar; `from_refinement` erfordert einen vom Aufrufer bereitgestellten Kernel-`Term` für den Basistyp sowie ein unterstütztes Prädikat/Kontext |

Die Low-Level-APIs erfordern korrekt bereichsgebundene formale Eingaben. Sie begründen
keine Übersetzung einer beliebigen Quelldeklaration, und die Konstruktion
eines Ziels beweist es nicht. Compiler-seitige Laufzeit- und SMT-Vertragsprüfung
sind separate Wege mit eigenen Nachweisen und Vertrauensgrenzen.

Boolesche Literal-Propositionen liegen außerhalb der vom Quellübersetzer unterstützten
Kodierung. Die CLI meldet nicht unterstützte Elaboration als `Skipped`; ein Lauf, bei
dem jedes Theorem übersprungen wird, schlägt fehl, sofern nicht `--allow-empty` angefordert wird.
Ein Zulassungsprofil darf diese Option nicht verwenden, um Beweisabdeckung zu beanspruchen.

Freie Propositionsatome können als opake formale Parameter verallgemeinert werden;
dies unterscheidet sich von der Übersetzung des Typs eines deklarierten Quellparameters.
Noesis muss das exakte formale `claimed_type` an seine beabsichtigte Aussage binden.
Ein „verifiziert“-Label eines Produzenten belegt diese Entsprechung nicht. Der
[externe Beweis-Exporter](./proof-export.md) weist Beweisziele zurück, bis er
die exakte typisierte Quellaussage bewahren kann.

Die Quellgrenze ist in
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
und [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs) implementiert.

`Certificate.metadata` wird für die logische Akzeptanz nicht inspiziert. Ein dort
hinterlegter Theoremname, Quellpfad, Grundlagen-Label oder beanspruchter Ressourcenwert
darf einem Konsumenten keine Autorität verleihen.

## Akzeptanz und Zurückweisung reproduzieren {#reproduce-acceptance-and-rejection}

Wählen Sie aus einem Verum-Sprach-Checkout heraus das Binary explizit aus:

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

Das Identitätszertifikat sollte akzeptiert werden. Das Zertifikat mit freier Variable
sollte mit einer Diagnose für eine ungebundene Variable zurückgewiesen werden. Ein Installations-,
Parsing- oder Prozessfehler ist nicht das erwartete Negativergebnis. Wenn ein
neu gebautes Prüfer-Binary evaluiert wird, setzen Sie `VERUM_BIN` auf genau dieses
Binary; ein global installiertes Programm enthält unter Umständen keine Quellcode-Änderungen.

Für die eingecheckte Zertifikatsammlung und Vergleichsmechanismen:

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

Dies sind unterschiedliche Prüfungen. Das Bibliotheks-Audit prüft die aufbewahrten
Zertifikate. Der In-Process-Vergleich umfasst den direkten und den NbE-Algorithmus
sowie einen manifestgestützten Wrapper um den direkten Algorithmus. Der Lean-Vergleich
führt Verums in Lean geschriebenen Referenzprüfer aus; er
beweist nicht jedes Verum-Theorem in Leans eigener Objektlogik.
Fehlende fremde Werkzeuge, übersprungene Eingaben und Abweichungen zwischen Prüfern müssen
im Bericht sichtbar bleiben. Noesis sollte verlangen, dass seine ausgewählten Prüfungen abgeschlossen werden,
bevor eine Akzeptanzquittung veröffentlicht wird.

Für Quellcode- und Test-Zuständigkeiten siehe
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs),
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
und die [kanonischen Beispiele](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples).

## Grenzen der Rekonstruktion aus Diagnosen {#limits-of-reconstruction-from-diagnostics}

Wenn zwei Historien identische aufbewahrte Diagnosen erzeugen, aber unterschiedliche
Antworten auf eine historische Abfrage erfordern, kann kein totaler Decoder dieser Diagnosen
für beide korrekt antworten. Dies erfordert die Gleichheit der **vollständigen** aufbewahrten
Repräsentation; Gleichheit einer ausgewählten Teilmenge von Feldern genügt nicht.
Das allgemeine Ergebnis ist in `VerumExternalReplay.DiagnosticFactorization` bewiesen
und wird als portable Zertifikate durch
`verification/certificates/check_diagnostic_fibres.py` geprüft. Die Anwendung auf eine Speicher-
oder Merge-Implementierung erfordert separate Evidenz für die Projektionskollision
und die unterschiedlichen Antworten. Sie zertifiziert diese Implementierung nicht.

## Evidenz, die Noesis aufbewahren muss {#evidence-that-noesis-must-retain}

Das Folgende ist ein Konsumentenvertrag, getrennt vom aktuellen `.vproof`-Übertragungsformat.
Er lässt sich ohne Abhängigkeit von SYNARC implementieren.

| Datensatz | Erforderliche Bedeutung |
|---|---|
| Statement | Exakte formale Aussage, ihre Kodierung und eine stabile Verknüpfung zur menschenlesbaren Behauptung |
| Environment | Annahmen, Definitionen, Importe und ihre Inhaltsidentitäten; die gewählte logische Grundlage |
| Artifact | Exakte Zertifikat-Bytes und ein Inhalts-Hash; Herkunft (Provenance) des Produzenten |
| Checker profile | Identität des ausführbaren Programms, Prüfer-/Kalkül-Version, Dekodierungsrichtlinie und Aufruf |
| Resource policy | Deklarierte Grenzen, beobachtete Nutzung sofern verfügbar, Timeout- oder Erschöpfungsergebnis |
| Result | Akzeptiert durch dieses Profil, zurückgewiesenes Zertifikat oder unvollständige/nicht verfügbare Prüfung, mit Diagnosen |
| Translation | Quell-/Zielaussagen und die Evidenz dafür, dass ihre beabsichtigten Bedeutungen übereinstimmen |

Ein zurückgewiesenes Zertifikat beweist nicht die Negation seines beanspruchten Theorems.
Eine unvollständige Prüfung beweist weder das Theorem noch seine Negation. Eine erfolgreiche
Prüfung beweist das formale Urteil unter den Annahmen des Profils; sie
verifiziert keine natürlichsprachliche Umschreibung oder empirische Aussage über die Welt.

Jede Abhängigkeitsänderung erzeugt einen neuen Verifikationskontext. Ergebnisse dürfen nur
dann wiederverwendet werden, wenn die vollständige Aussage, Umgebung und Richtlinienidentitäten noch
übereinstimmen, oder ein geprüfter Transport die erforderliche Erhaltung belegt. Ein
identischer Theoremtitel oder Zitationsstring reicht nicht aus. Bewahren Sie die
alte Quittung für ihren alten Kontext auf, anstatt ihre Bedeutung stillschweigend umzuschreiben.

## Grundlagen und Übersetzungen {#foundations-and-translations}

`foundation_profile::FoundationDistribution` klassifiziert deklarierte Framework-Zitate,
meldet unaufgelöste Namen und prüft eine endliche Sammlung
bekannter Inkompatibilitäten. Insbesondere muss der UIP/Univalenz-Konflikt
im selben Typ-/Universumsbereich interpretiert werden: UIP für eine eingeschränkte Familie
von Mengen unterscheidet sich von der Behauptung von UIP für alle Typen in einem univalenten
Universum. Ein Kategorielabel allein kann diese Unterscheidung nicht klären.

Noesis sollte Theorieumgebungen getrennt halten und Interpretationen
explizit machen. Für eine Übersetzung `T` von Theorie `A` nach Theorie `B` erfordert
Beweiserhaltung eine begründete Abbildung von jeder zugelassenen Quellableitung
`A ⊢ p : P` auf eine Zielableitung `B ⊢ T(p) : T(P)`, mit protokollierten übersetzten
Annahmen. Treue (Faithfulness), Konservativität und Äquivalenz sind
stärkere Eigenschaften und benötigen eigene Argumente. Eine Zieldatei, die
`T(P)` als Axiom einführt, hat eine Annahme festgehalten, nicht ihren
Quellbeweis transportiert.

[Beweisexport](./proof-export.md) und
[Replay externer Beweiser](../architecture/external-prover-verification.md)
müssen daher nach dem Artefakt klassifiziert werden, das sie tatsächlich prüfen:
Aussagengerüste, formale Ableitungen und bedingte Metatheorie-Exporte
haben unterschiedliche Beweiskraft.

## Ressourcendisziplin {#resource-discipline}

Die native Zertifikatszulassung prüft den Binder-Bereich während des strukturellen Durchlaufs.
Eine Variable außerhalb des Gültigkeitsbereichs erzeugt `unbound_variable` in der Phase `admission`,
einschließlich Vorkommen in verworfenen Argumenten, Datentypfeldern und Induktionszweigen.
Eine erfolgreiche Scope-Validierung impliziert keine erfolgreiche Typprüfung.

Ein Beweisdienst akzeptiert nicht vertrauenswürdige Artefakte. Grenzen sollten Dekodierung,
Termgröße und -tiefe, Konversion, Allokationen und den äußeren Prozess abdecken. Ein Fuel-Zähler
in einer Reduktionsroutine begrenzt nicht die gesamte Verifikationstransaktion
oder ihren maximalen RAM-Bedarf. Nutzen Sie Prozessisolation und externe Ressourcengrenzen,
wo der gewählte Prüfer diese Garantien nicht bietet.

Der beabsichtigte Vertrag ist monoton in der Evidenz: Das Ausschöpfen eines Budgets verleiht
keine neue logische Autorität. Ein Dienst darf mit einem größeren Budget erneut versuchen und dabei
Aussage und Umgebung beibehalten. Seine Quittung muss einen
begrenzten Versuch von einer abgeschlossenen Zurückweisung unterscheiden und darf eine abgebrochene
Normalform nicht in eine behauptete Normalform umwandeln.

## Was diese Architektur ermöglicht {#what-this-architecture-makes-possible}

Verums nützliche Richtung ist eine gemeinsame, inspizierbare Schnittstelle zwischen
ausführbarem Code, Beweistermen und Theorieabhängigkeiten. Für Noesis unterstützt das
mehrere konkrete Fähigkeiten:

- **Annahmenbewusste Wiederverwendung von Wissen:** Festhalten, welche Ergebnisse verfügbar
  bleiben, wenn sich eine Grundlage, Definition oder ein importiertes Theorem ändert.
- **Geprüftes theorieübergreifendes Arbeiten:** Übersetzungen von Vokabular von
  beweiserhaltenden Interpretationen trennen und die Verpflichtungen jeder Brücke aufbewahren.
- **Mehrere Beweisproduzenten:** Menschen, Taktiken, Solver und kognitive Agenten
  können Artefakte über dieselbe Zulassungsschnittstelle vorschlagen. Ihre Identität
  ändert nichts an der Beweispflicht.
- **Begrenzte, revidierbare Verifikation:** Unfertige Arbeit handhabbar,
  reproduzierbar und getrennt von etablierten Behauptungen halten.

Dies sind architektonische Anforderungen mit testbaren Schnittstellen. Vollständigkeit
bedeutet, dass ein tatsächlicher Adapter diese Unterscheidungen über Import, Prüfung,
Speicherung und Abruf hinweg bewahrt. Das Profil setzt keinen allgemeinen Konsistenz-Entscheider,
keine universelle Grundlage und keine automatische Beweisübersetzung voraus.
