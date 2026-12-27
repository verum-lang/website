---
sidebar_position: 9
title: Universen und Stufenprüfung
description: "Die Type(n)-Hierarchie, Propositions-Universen, Stufenbedingungen und die Grenzen des Universen-Polymorphismus."
locale: "de"
canonicalId: "language/universes"
canonicalSha256: "e3ce05a8f5b5b090"
slug: "/de/docs/language/universes"
---

# Universen {#universes}

Ein Universum klassifiziert Typen. Gewöhnliche Werttypen wie `Int` und `Bool`
gehören zu `Type(0)`, auch als `Type` geschrieben. Das Universum `Type(0)` selbst
gehört zu `Type(1)`; `Type(1)` gehört zu `Type(2)`, und so weiter.

Die meisten Programme benötigen keine Universen-Annotationen:

```verum
fn identity<A>(value: A) -> A { value }
```

Universenstufen werden relevant, wenn eine API Typen entgegennimmt oder wenn ein
Beweis über Typen quantifiziert. Sie unterscheiden einen Typ von dem Universum,
das ihn enthält; ein Universum ist nicht sein eigenes Element.

## Schnellstart {#quick-start}

Parametrisieren Sie einen Record auf `Type`-Ebene (`Identity<T>`) und einen
generischen Konstruktor (`wrap<T>`) über gewöhnliche `Type 0`-Werte in einem
ausführbaren Programm:

```verum
type Identity<T> is { value: T };

fn wrap<T>(x: T) -> Identity<T> {
    Identity { value: x }
}

fn main() {
    let a = wrap(42);
    let b = wrap("Type0");
    assert_eq(a.value, 42);
    assert_eq(b.value, "Type0");
    print(f"universes ok: {a.value}, {b.value}");
}
```

## Die Hierarchie {#the-hierarchy}

| Ausdruck | Universum, das ihn enthält |
|---|---|
| `Int`, `Bool` | `Type(0)` |
| `Type(0)` | `Type(1)` |
| `Type(1)` | `Type(2)` |
| `Prop` | `Type(1)` |

In mathematischer Notation gilt `Type(n) : Type(n + 1)`. Dies ist eine
Bildungsregel und unterscheidet sich von **Kumulativität**: Ein Typ, der zu
einem niedrigeren Universum gehört, kann in einem höheren betrachtet werden,
wenn die erforderliche Stufenungleichung nachgewiesen ist. Keine der beiden
Regeln erlaubt es, eine Stufe mit ihrem Nachfolger gleichzusetzen.

Konkrete Annotationen verwenden nichtnegative ganzzahlige Stufen:

```verum
fn retain_type(value: Type(1)) -> Type(1) { value }
```

Dieses Beispiel prüft eine Signatur auf Typebene. Es führt weder eine
Laufzeitrepräsentation für beliebige Typen noch eine Operation zum Inspizieren
von Beweisen ein.

## Stufenausdrücke und Bedingungen {#level-expressions-and-constraints}

Die interne Stufenrepräsentation enthält Konstanten, Variablen, Nachfolger
und Maximum. Nachfolger und Maximum behalten ihre vollständigen Operanden bei,
einschließlich verschachtelter Ausdrücke. Eine Variable hat eine opake
Identität: Ihr Bezeichner wird niemals als ihre numerische Stufe verwendet.

Die folgenden Gleichungen beschreiben die Stufenalgebra; sie sind mathematische
Notation, keine zusätzliche Quellsyntax:

```text
succ(u)       = u + 1
max(u, v)     = max(v, u)
max(u, u)     = u
succ(max(u,v)) = max(succ(u), succ(v))
```

Ein Stufenvergleich und eine Bedingungslösung beantworten unterschiedliche Fragen:

- **Universeller Vergleich:** Gilt die Relation für jede Zuweisung natürlicher
  Zahlen? Beispielsweise ist `u ≤ max(u, v)` gültig, während `u ≤ v` für
  unabhängige Parameter nicht gerechtfertigt ist.
- **Existenzielle Bedingungslösung:** Gibt es eine Zuweisung für
  Inferenz-Metavariablen, die jede gesammelte Bedingung erfüllt? Die Zuweisung
  muss gegen die ursprünglichen Bedingungen geprüft werden, bevor sie akzeptiert
  wird.

Eine einzige Zuweisung zu finden, ist kein Beweis dafür, dass eine Relation für
jede Instanziierung gilt. Die Subtyp- und Gleichheitsprüfungen behandeln eine
unaufgelöste Variable nicht als Evidenz für eine Relation.

Die Implementierung begrenzt Ausdrucksgröße, Suchaufwand und darstellbare
Solver-Ergebnisse. Erschöpfung, fehlende Zuweisungen, Zyklen und arithmetischer
Überlauf können keine erfolgreiche Stufenprüfung erzeugen. Eine fehlgeschlagene
begrenzte Suche bedeutet nicht zwangsläufig, dass das entsprechende unbegrenzte
mathematische Problem keine Lösung hat.

## Expliziter Universen-Polymorphismus {#explicit-universe-polymorphism}

Konkrete Annotationen `Type` und `Type(n)` sind verfügbar, ohne den
Universen-Polymorphismus zu aktivieren. Symbolische Annotationen wie `Type(u)`
erfordern `universe_polymorphism` in der Typsystem-Konfiguration des Projekts:

```toml
[types]
universe_polymorphism = true
```

Das Aktivieren von `universe_polymorphism` erfordert `[types].dependent = true`
(standardmäßig aktiviert). Die Typprüfer-API und die semantische Analysephase
berücksichtigen diese Einstellung; eigenständige CLI-Aufrufe von `verum check`
und `verum build` lassen `universe_polymorphism` derzeit auch dann deaktiviert,
wenn die Option in `Verum.toml` gesetzt oder per `--universe-poly` übergeben wird.

Eine Deklaration führt einen Stufennamen ein; Annotationen lösen ihn in diesem
lexikalischen Gültigkeitsbereich auf:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

Die alternative Binder-Schreibweise ist `u: Level`. Ein Stufenparameter ist
weder ein Laufzeitwert noch ein gewöhnlicher Typ. Eine nicht deklarierte Stufe
ist ein Fehler, und zwei unabhängige Deklarationen, die den Namen `u` verwenden,
haben unterschiedliche Identitäten. Jeder Aufruf erhält frische Inferenzvariablen
für die Stufenparameter der Deklaration. Wiederholte Vorkommen eines Parameters
teilen sich die Substitution dieses Aufrufs; unabhängige Aufrufe teilen sich keine
inferierte Stufe:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
fn first(value: Type(1)) -> Type(1) { retain_at(value) }
fn second(value: Type(2)) -> Type(2) { retain_at(value) }
```

Der Parameter bleibt rigide, während sein Funktionsrumpf geprüft wird. Ein Rumpf
kann unabhängige deklarierte Stufen nicht bloß deshalb gleichsetzen, weil ein
Aufruf ihnen denselben Wert zuweisen könnte. Ebenso rechtfertigt die Übergabe
eines Werts aus `Type(2)` durch `retain_at` nicht, ihn als `Type(1)`
zurückzugeben.

Eine aufrufbare Schranke (Callable Bound) kann sich auf dieselbe Stufe beziehen
wie ihre umschließende Funktion:

```verum
fn apply<universe u, F: fn() -> Type(u)>(f: F) -> Type(u) { f() }
fn one(f: fn() -> Type(1)) -> Type(1) { apply(f) }
fn two(f: fn() -> Type(2)) -> Type(2) { apply(f) }
```

Hier schränkt `F: fn() -> Type(u)` das Ergebnis des Aufrufs eines Callable ein;
es handelt sich nicht um eine Bildungsschranke `F: Type(u)`. Der Funktionsrumpf
und seine Callable-Schranken teilen sich bei jedem Aufruf eine gemeinsame
Stufensubstitution. Benannte Funktionen und Closures müssen die Schranke
erfüllen, und eine explizite Rückgabe-Annotation an einem Closure kann das
erforderliche Ergebnis nicht ersetzen. Ein unveränderlicher Alias einer
polymorphen Funktion behält die Quantoren und Schranken ihrer Deklaration bei.
Typisierte Funktionswerte und Argumente höherer Ordnung behalten ausstehende
Verpflichtungen bei, bis ihre umgebenden Typen inferiert wurden.

Importe freier Funktionen bewahren Stufenquantoren über Quellmodule und
typisierte Bibliotheksmetadaten hinweg. Eine Metadatensignatur wird in ihrem
besitzenden Modul nach den Regeln der Quellprüfung elaboriert. Veraltete
Archivschemata und fehlerhafte Stufenbinder erfordern ein erneutes Bauen oder
Korrigieren der Bibliothek; sie werden nicht als uneingeschränkte Typen
interpretiert. Das Veröffentlichen von Bibliotheksmetadaten prüft eine
mitgeführte Signatur einer freien Funktion gegen ihre deklarierende Quelle,
einschließlich Stufenannotationen und Verträgen. Ein Kurzname und seine exakt
eigentümerqualifizierte Schreibweise identifizieren dieselbe Deklaration; ein
übereinstimmendes Suffix in einem anderen Modul tut dies nicht. Der Abgleich von
Name und Parameteranzahl allein reicht nicht aus.

Die Aufrufinferenz verarbeitet strukturelle Stufengleichheiten mit geprüfter
Substitutionskomposition und Zykluserkennung. Gleichungen, die eine allgemeinere
Suche über Maximum-Ausdrücke erfordern, können zurückgewiesen werden.
Universen-Kind-Schranken wie `A: Type(u)`, universentragende Signaturen höherer
Ordnung und eigenständige universentragende Methodenmetadaten werden
zurückgewiesen, bis ihre Bildungs- und Binderregeln vollständig durch die Prüfung
geführt werden. Nominale Universenparameter, einschließlich methodenlokaler
Stufenbinder in einer nominalen Deklaration, bleiben in Bibliotheksmetadaten
weiterhin nicht unterstützt. Konstanten und statische Variablen mit
Universen-Annotationen erfordern ebenfalls einen unterstützten Deklarationsträger.

Bibliotheksmetadaten bewahren konkrete Universen-Annotationen in nominalen
Record-Feldern und Protokollsignaturen. Mitgeführte Feld- und Methodenannotationen
werden in ihrem besitzenden Modul elaboriert; gewöhnliche Typargumente bleiben
von Universenstufen getrennt. Konsumenten im Compiler und im Language Service
verwenden denselben Deklarationslader. Zum Beispiel:

```verum
public type Carrier<A> is {
    public value: Type(1),
    public extra: A,
};

fn read(x: &Carrier<Int>) -> Type(1) { x.value }
fn payload(x: &Carrier<Int>) -> Int { x.extra }
```

Das Importieren dieser Deklaration bewahrt sowohl die Stufe von `value` als auch
das Argument von `extra`. Eine Änderung von `read`, sodass sie `Type(0)`
zurückgibt, wird zurückgewiesen. Protokollergebnis-Annotationen erhalten
dieselben Stufenprüfungen, einschließlich Aufrufen über qualifizierte
Protokollschranken. Der Archiv-Reader prüft die mitgeführte Deklaration gegen
das strukturelle Layout des Deskriptors und weist widersprüchliche Deklarationen
für denselben Eigentümer zurück. Benannte Importe, Wildcard-Importe und
Re-Export-Ketten behalten den kanonischen deklarierenden Typ in den
Bibliotheksmetadaten bei. Private Typimporte und umbenannte Bindungen bleiben
lokal im Modul der Deklaration: Ein nicht verwandter Typ mit demselben Namen kann
keinen fehlenden Import ersetzen. Widersprüchliche Deklarationsmetadaten oder
eine geänderte Importumgebung müssen zurückgewiesen werden, bevor ein
zwischengespeicherter Typ wiederverwendet werden kann. Ein fehlgeschlagenes Laden
einer Deklaration kann ihren vorläufigen Typ oder ihre Variantenkonstruktoren
nicht für eine spätere Suche zertifizieren. Diese Prüfungen belegen weder den
vollständigen Transport und die Durchsetzung generischer Protokoll- oder
assoziierter Typgleichheitsschranken über jeden Archivpfad, noch beweisen sie
jedes Laufzeitlayout oder einen gesamten Compiler.

### Records mit einem typwertigen Feld {#records-with-a-type-valued-field}

Ein früheres Feld vom Typ `Type` kann den Typ eines späteren Felds bestimmen.
In diesem Beispiel erfordert die Wahl von `Int` für `carrier` einen Wert vom
Typ `Witness<Int>` für `witness`.

```verum
public type Witness<A> is { public value: A };
public type Pack is { public carrier: Type, public witness: Witness<carrier> };

fn pack(w: Witness<Int>) -> Pack {
    Pack { witness: w, carrier: Int }
}

fn repack(x: &Pack) -> Pack {
    Pack { witness: x.witness, carrier: x.carrier }
}

fn forward<T>(x: &T) -> &T { x }

fn repack_alias(x: &Pack) -> Pack {
    let alias = forward(x);
    Pack { witness: alias.witness, carrier: x.carrier }
}
```

Die Deklaration begründet die Abhängigkeit. Benannte Argumente dürfen in
beliebiger Reihenfolge erscheinen. In `repack` stammen beide Projektionen aus
derselben unveränderlichen Bindung. Bei einem zweiten Parameter `y: &Pack`
schlägt das Ersetzen von `x.witness` durch `y.witness` fehl, weil für die beiden
Träger keine Gleichheit nachgewiesen wurde.

In `repack_alias` kann der Prüfer den Rumpf von `forward` zu seiner Eingabe
zurückverfolgen. Ein unveränderlicher lokaler Alias bewahrt diese Identität.
Wenn ein Helfer zwischen zwei Referenzen wählt, kann sein Rückgabetyp allein
nicht identifizieren, welcher Träger den Zeugen geliefert hat. Der Prüfer weist
eine abhängige Projektion über dieses Ergebnis zurück.

Um einen Träger zu ändern, konstruieren Sie die vollständige Ersetzung zusammen
mit einem Zeugen für den neuen Träger. Ein Spread, der einen alten Zeugen erbt,
muss dieselbe Prüfung erfüllen. Direkte Schreibzugriffe auf den Träger und
veränderliche Ausleihen dieses Felds werden zurückgewiesen. Verwenden Sie für
abhängige Projektionen einen unveränderlichen lokalen Wert oder eine gemeinsame
Referenz. Eine veränderliche Bindung kann eine vollständige Ersetzung aufnehmen.
Sobald eine Projektion den Empfänger im Typ eines Zeugen identifiziert, wird
auch der Aufruf einer Methode mit `&mut self` auf diesem Empfänger
zurückgewiesen. Eine mit `&self` deklarierte Methode kann ihn weiterhin
inspizieren. Dieselbe Regel gilt, wenn der Empfänger ein Feld ist oder die
Methode aus einer Protokollschranke stammt.

Die Standardbibliothek nutzt diese Beziehung in `core.math.hott.NType`. Dessen
Feld `truncation` hat den Typ `IsTrunc<carrier, N>`, sodass sowohl der Träger
des Empfängers als auch sein ganzzahliger Trunkierungsindex von Bedeutung sind.
Die Felder haben Modulsichtbarkeit.

VBC-Archive behalten den deklarierenden Record und die Feldposition des Trägers
bei und bewahren den `meta`-Index `N` in der Reihenfolge der generischen
Parameter. Dies bewahrt die Deklaration; es bietet keine vollständige
Ausführung abhängiger Typen. Ausführbarer Code mit einer nicht substituierten
Feldtyp-Projektion wird vom Interpreter und von AOT zurückgewiesen. Mehrdeutige
generische Argumente, die eine Trägerabhängigkeit verbergen könnten, werden
ebenfalls zurückgewiesen, bis ihre Typ- oder Werterollen aus der Zieldeklaration
feststehen.

Eine geprüfte Signatur liefert keine Laufzeitrepräsentation für beliebige Typen.
Die Stufenalgebra impliziert außerdem keine Unterstützung für `imax`, unendliche
Stufen oder beliebige Arithmetik innerhalb von `Type(...)`.

## Propositionen und Berechnung {#propositions-and-computation}

`Prop` klassifiziert Propositionen; `Bool` ist ein Datentyp mit unterscheidbaren
Werten `true` und `false`. Das Prüfen eines booleschen Ausdrucks und das
Konstruieren eines Beweises einer Proposition sind verschiedene Operationen.

Universenschichtung allein begründet weder Beweisirrelevanz noch sichere
Beweiseliminierung. Diese hängen von den Gleichheits- und Eliminationsregeln des
Beweisprüfers sowie vom Ausführungs-Backend ab. Es wäre daher falsch, aus einer
erfolgreichen Universenprüfung beliebige Gleichheit zwischen Beweistermen oder
die Erlaubnis abzuleiten, einen Beweis in Laufzeitdaten zu eliminieren.

Siehe die [Proof-DSL](./proof-dsl.md) für die geprüfte Beweiskonstruktion und
[Verfeinerungstypen](./refinement-types.md) für Verpflichtungen auf gewöhnlichen
Werten.

## Verifikationsgrenze {#verification-boundary}

Die Stufenimplementierung verwendet eine endliche Normalform, die aus einer
Konstante und Termen der Form Variable-plus-Offset besteht. Unabhängige
Lean-Beweise etablieren die Normalisierungssemantik und die Korrektheit ihrer
universellen Ordnungsregel. Replay-Prüfungen binden eine erzeugte Normalform an
ihren exakten Quellausdruck, einschließlich Variablenidentitäten und
verschachtelter Operanden, bevor sie eine Stufenungleichung ableiten. Ein nicht
zugehöriger Zeuge kann keinen anderen Ausdruck zertifizieren.

Unabhängiges Replay prüft außerdem die exakte Abbildung von Deklaration auf
Metavariable und aufgelöste Stufenausdrücke, die durch native Instanziierung
erzeugt werden. Das Substitutionstheorem bewahrt die Denotation unter expliziter
Übereinstimmung der Bewertung; unaufgelöste Metavariablen bleiben universell
quantifiziert. Für gelöste Beispiele wird die gelieferte Zuweisung gegen jede
Bindung geprüft, bevor eine Gleichung zertifiziert wird. Dies unterscheidet eine
gültige Substitution von einem bloßen Erfolgsflag eines Solvers.

Dieses Ergebnis betrifft die Stufenalgebra und ihre geprüften Zeugen. Es ist kein
Beweis für den gesamten Compiler, die Laufzeit, den polymorphen Elaborator oder
die Sprachkonsistenz. Ebenso zertifiziert ein bloßer Erfolgsstatus eines
SMT-Solvers allein keine Universenzuweisung: Die Implementierung wertet die
ursprünglichen Bedingungen und die resultierende Substitution erneut aus.

## Siehe auch {#see-also}

- [Abhängige Typen](./dependent-types.md)
- [Verfeinerungstypen](./refinement-types.md)
- [Proof-DSL](./proof-dsl.md)
- [Grammatikreferenz — Typen](../reference/grammar-ebnf.md#2-7-types)
