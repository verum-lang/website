---
sidebar_position: 7
title: Generics
description: "Typparameter, Schranken, HKT, Existenztypen, Kind-Annotationen, Kontextpolymorphie, Universumspolymorphie."
locale: "de"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/de/docs/language/generics"
---

# Generics {#generics}

Generics in Verum parametrisieren Elemente über **Typen**,
**Kompilierzeitwerte**, **Kinds**, **Kontexte** und (selten)
**Universumsstufen**. Diese Seite führt durch jede Form.

## Schnellstart {#quick-start}

Parametrisieren Sie einen Record (`BoxPair<A, B>`) und eine eingeschränkte
Funktion (`max_of<T: Ord>`), die durch Monomorphisierung ohne Laufzeitkosten
aufgelöst werden:

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## Parameterarten auf einen Blick {#parameter-kinds-at-a-glance}

| Parameterart | Syntax | Aufgelöst | Laufzeitkosten |
|---|---|---|---|
| **Typ** | `<T: Ord>` | Zur Kompilierzeit monomorphisiert | 0 ns |
| **Meta- / Konstanter Wert** | `<N: meta USize>` | Kompilierzeit-Konstante | 0 ns |
| **Higher-Kinded (HKT)** | `<F<_>: Functor>` | Typkonstruktor zur Kompilierzeit | 0 ns |
| **Kontextpolymorphie** | `<using C>` | Vererbtes / propagiertes DI-Set | 0–30 ns |
| **Rang-2-polymorphe Funktion** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | Innerhalb des Funktionstyps quantifiziert | Dispatch an der Aufrufstelle |
| **Universumsstufe** | `<universe u>` | Kompilierzeit-Stratifizierung (Beweise) | 0 ns (gelöscht) |

## Typparameter {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

Übliche Konventionen:

- `T`, `U`, `V` – allgemeine Elementtypen.
- `K`, `V` – Schlüssel / Wert einer Map.
- `A`, `B`, `C` – gecurryte Komposition (Funktoren, Transducer).
- `E` – Fehlertyp.
- `F<_>`, `G<_>` – Typkonstruktoren (HKT).
- `I` – Iterator; `S` – Stream.

Der Compiler erzwingt diese Konventionen nicht; die Standardbibliothek
folgt ihnen.

## Explizite Typargumente {#explicit-type-arguments}

Setzen Sie explizite Typargumente direkt hinter den Funktionsnamen. Ein
Aufruf kann sie auch aus dem Empfänger, den Wertargumenten oder dem
erwarteten Ergebnistyp inferieren.

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

Im ersten Aufruf legt `<Int>` den Typ des Operanden fest. Im zweiten
bestimmt das Suffix `_i16` über die Negation `Int16`. Die beiden Werte
belegen acht bzw. zwei Bytes, sodass `widths()` `10` zurückgibt. Geben
Sie ein explizites Typargument an, wenn die verfügbaren Bedingungen
einen Parameter unbestimmt lassen.

## Schranken {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

Semantik:

- `T: Bound1 + Bound2` – Schnittmenge (beide müssen gelten).
- `T: !Bound` – **negative** Schranke. Der Typ darf `Bound` **nicht**
  implementieren.
- `T: Protocol<A, B>` – parametrisierte Schranke.
- `T: Protocol<Item = U>` – Schranke mit einer Bindung für einen
  assoziierten Typ.
- `F: fn(Float) -> Float` erfordert ein Aufrufbares, das ein `Float`
  entgegennimmt und ein `Float` zurückgibt. Eine numerische
  Differentiationsroutine kann diese Schranke nutzen, um ihr Argument an
  zwei benachbarten Punkten aufzurufen. Der Compiler prüft Argumentanzahl,
  Parametertypen und Ergebnistyp an der Aufrufstelle. Eine benannte
  Funktion und ein Closure, das einen lokalen Wert einfängt, können
  beide dieselbe Signatur erfüllen. Der Aufrufer ruft beide als `f(x)`
  auf.

Eine aufrufbare Schranke ist gerichtet: Eine synchrone Funktion kann
eine asynchrone Aufrufzulässigkeit erfüllen, während eine asynchrone
Funktion keine rein synchrone Anforderung erfüllen kann. Verschachtelte
aufrufbare Parameter werden kontravariant und aufrufbare Ergebnisse
kovariant geprüft; andere Bestandteile behalten exakte Typidentität und
Kontextanforderungen bei. Im Gegensatz dazu ist `where F = fn(A) -> B`
eine exakte Typgleichung und keine Aufrufzulässigkeit. Sowohl der
Quellprüfer als auch beibehaltene Archivdeklarationen bewahren diese
Unterscheidung.

Ein Protokoll kann einen seiner eigenen Typparameter mit einer
aufrufbaren Schranke versehen. Beispielsweise akzeptiert
`Family<A, R: fn(A, A) -> Bool>` für `R` den Typ `fn(Int, Int) -> Bool`,
wenn `A` gleich `Int` ist. Implementierungen und dynamische
Protokolltypen prüfen dieselbe aufrufbare Schranke. Ein zweiter Parameter
vom Typ `Bool`, ein `Int`-Ergebnis oder ein asynchrones Aufrufbares
schlägt bei diesem Beispiel fehl. Eine generische Implementierung kann
ihre eigene passende aufrufbare Schranke angeben.

### Assoziierte Typschranken {#associated-type-bounds}

Schränken Sie den assoziierten Typ eines Protokolls ein:

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### Bedingte Implementierungen {#conditional-implementations}

Implementierungen können selbst generisch über Schranken sein:

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>` implementiert `Display` **nur dann**, wenn `T` es tut.

### Dispatch pro Instanziierung {#per-instantiation-dispatch}

Wenn ein inhärenter `implement`-Block einen oder mehrere Typparameter an
einen konkreten Typ bindet, sind die dort definierten Methoden **nur** auf
passenden Instanziierungen erreichbar. So modelliert `core.sys.mmio`
zugriffsmarkierte Typen wie `MmioRegister<T, MODE>` (und `VerifiedRegister<T, MODE>`):

```verum
// `read` existiert nur, wenn MODE = ReadOnly / ReadWrite / WriteOneToClear.
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` existiert nur, wenn MODE = WriteOnly / ReadWrite / …
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly hat `read`
    status.write(0x0001);        // ✗ E400 bei der Typprüfung — ReadOnly hat kein `write`
}
```

Der Abgleich verwendet den vollständigen Empfängertyp der ausgewählten
Implementierung:

- Implementierungsparameter werden aus dem Empfänger inferiert und
  müssen ihre deklarierten Schranken erfüllen. Wiederholte Vorkommen
  desselben Parameters müssen übereinstimmen.
- Konkrete und verschachtelte Argumente behalten ihre
  Deklarationsidentität, Referenzberechtigungen und aufrufbaren Schranken.
  Aliase werden auf ihre deklarierten Ziele aufgelöst.
- Wertargumente behalten ihre skalare Sorte und ihre deklarierte Domäne.
  Verfeinerungsprädikate müssen in beiden Richtungen dieselben
  zulässigen Werte beschreiben.
- Gewöhnliche Inferenzvariablen an der Aufrufstelle können inferiert
  werden. Ein universell quantifizierter Parameter des Aufrufers behält
  seine Identität und kann von einer Kandidaten-Implementierung nicht
  spezialisiert werden.

Methodenparameter werden aus dem jeweiligen Methodenaufruf unabhängig von
den Empfängerparametern der Implementierung inferiert.

## Where-Klauseln {#where-clauses}

Wenn Schranken komplex werden, verlagern Sie sie in `where`:

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // Schranke für assoziierten Typ
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

Vier Klauselformen lassen sich an einer Funktion stapeln – zwei unter
`where` (Schranken / Meta) und zwei Vertragsklauseln (nackte
Schlüsselwörter sowie `where ensures` für Nachbedingungen):

- `where T: Bound` – generische Einschränkungen (nach dem Schlüsselwort
  `where`).
- `where meta <expr>` – Kompilierzeitprädikate auf Generics.
- `requires <expr>` – Vorbedingungsklausel. Nackt, auf einer eigenen
  Signaturzeile; mehrere Prädikate können durch Komma getrennt
  (`requires a, b`) oder durch Wiederholung des Schlüsselworts `requires`
  geschrieben werden.
- `ensures <expr>` – Nachbedingungsklausel. Nackt (`ensures p, q` oder
  wiederholte `ensures`-Klauseln) oder mit `where ensures <expr>`
  geschrieben (kommagetrennte `ensures`-Elemente).

`where requires` parst **nicht** – schreiben Sie Vorbedingungen immer mit
dem nackten Schlüsselwort `requires`.

Siehe [language/functions](/de/docs/language/functions#contracts) und
[Verifikation → Verträge](/de/docs/verification/contracts) für die
vollständige Grammatik.

## Meta-Parameter {#meta-parameters}

Ein **Meta-Parameter** ist ein Kompilierzeitwert, der an der
Typidentität teilnimmt. Schreiben Sie `N: meta Int`, um einen
Wertparameter mit Träger `Int` zu deklarieren. Typparameter und
Wertparameter belegen jeweils ihre eigenen deklarierten Positionen; ein
Wert kann kein Typargument ersetzen, und ein Typ kann kein Wertargument
ersetzen.

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

Jeder Aufruf instanziiert den eigenen Parameter der Funktion. In
`inferred_call` bestimmt `Cell<7>` `N`; in `forward` behält das Ergebnis
das `M` des Aufrufers. `Cell<1>` und `Cell<2>` sind unterschiedliche
Typen. Zwei unabhängig deklarierte Parameter werden nicht allein
dadurch gleich, dass beide den Träger `Int` besitzen oder denselben Namen
tragen.

Ein festes Array kann einen Wertparameter als Länge tragen. Bei einem
Parameter `bytes: &mut [Byte; N]` kann ein Aufrufer mit einem
12-Byte-Array `<12>` explizit angeben oder das Argument `N` bestimmen
lassen. Die Angabe von `<16>` für dieses Array erzeugt eine
Längenabweichung.

### Wertdomänen {#value-domains}

Eine Verfeinerung schränkt ein, welche Werte übergeben werden dürfen:

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

Identität und Domäne sind getrennte Verpflichtungen:

- Eine Konstante muss die deklarierte Verfeinerung erfüllen. `Extent<-1>`
  wird abgelehnt.
- Die deklarierte Domäne eines symbolischen Arguments muss die
  erforderliche Domäne implizieren. Hier begründen `M > 0` und `M >= 7`
  jeweils `M >= 0`. Ein uneingeschränktes `M: meta Int` kann nicht als
  Argument von `Extent<M>` verwendet werden.
- Explizite und inferierte Funktionsargumente müssen dieselbe Domäne
  erfüllen. Inferenz hebt eine Verfeinerung nicht auf. Aliase bewahren
  diese Verpflichtungen.

Eine Inline-Meta-Domäne darf ihren Parameter explizit benennen. In
`N: meta USize {N > 0}` beziehen sich `N`, `it` und `self` auf denselben
Wert. Die Bindung bleibt über Importe, Funktionsaufrufe und
Implementierungsbereiche hinweg an ihrer Deklaration haften; der
Aufrufer darf einen anderen Parameternamen verwenden. Eine von einem
Typalias geerbte Verfeinerung behält die eigene Bindung des Alias. Ein
expliziter Verfeinerungsbinder bindet nur seinen deklarierten Namen.

Die symbolische Domänenprüfung unterstützt boolesche Kombinationen von
Vergleichen zwischen primitiven Ganzzahlparametern und exakt
dargestellten Ganzzahlliteralen innerhalb des Wertebereichs ihres
Trägers. Unbekannte Prädikate und nicht unterstützte Ausdrücke werden
abgelehnt; identischer Prädikattext ist für sich allein kein Beweis.

### Const-Generics {#const-generics}

Die ältere Schreibweise `const N: Int` deklariert ebenfalls einen
Wertparameter. Bevorzugen Sie `N: meta Int` in neuem Code; `const` bleibt
für bestehende Deklarationen erhalten.

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### Konstante Ausdrücke in generischen Positionen {#const-expressions-in-generic-positions}

Geschlossene Arithmetik wie `2 + 3` wird vor der Prüfung eines
Wertarguments ausgewertet. Die Übergabe eines bestehenden Parameters
bewahrt dessen Identität. Allgemeine symbolische Indexarithmetik wird
nicht repräsentiert: `Extent<N + 1>` und `Extent<N - 1>` werden
abgelehnt, auch wenn ihr Ergebnis die erforderliche Domäne erfüllen
würde. Sie können nicht stillschweigend als `Extent<N>` behandelt werden.

Assoziierte Typfamilien unterstützen ebenfalls Wertparameter (`meta Int`,
`meta Bool`, verfeinerte Wertdomänen sowie gemischte Typ-/Wert-Teleskope)
mit deklarationseigener Trägeridentität und Domänenprüfung; siehe
**[Protokolle → Generische assoziierte Typen](/de/docs/language/protocols#generic-associated-types-gats)**.

### Laufzeit- und Bibliotheksgrenzen {#runtime-and-library-boundaries}

VBC (Verum Bytecode) bewahrt deklarationseigene Wertparameter über
Funktionssignaturen, Aufrufe und Bytecode-Serialisierung hinweg.
Explizite Argumente, Inferenz aus nominalen Argumenten und die
Weiterleitung aus einer anderen generischen Funktion nutzen dieselben
Witness-Slots. Die lokalen Parameter einer Methode bleiben von den
Parametern ihres Empfängers getrennt, auch wenn sie denselben Namen
tragen.

VBC speichert ein ganzzahliges Wertargument in einem vorzeichenbehafteten
64-Bit-Slot. Die Deklaration liefert den Ganzzahltyp. Eine inferierte
`USize`-Dimension behält daher ihren vorzeichenlosen Bereich, wenn eine
Methode sie weiterleitet. Ein Wert muss sowohl zu seinem deklarierten Typ
als auch in den Slot passen. Beispielsweise kann `UInt8` 255 tragen,
während `UInt64`-Werte oberhalb von 9.223.372.036.854.775.807 den Slot
überschreiten.

Der Quellprüfer lehnt derzeit ein explizites Argument wie `7_u8` in
einem freien Aufruf mit `N: meta UInt8` ab. Die Inferenz aus einem
nominalen Empfänger funktioniert für positive `USize`-Matrixdimensionen.

Bibliotheksmetadaten müssen die Wertparameter und Domänen der
Deklaration beibehalten. Gelöschte Laufzeittypen können diese Garantien
nicht begründen. Kompilieren Sie Bibliotheken neu, deren Metadaten die
Quelldeklarationen fehlen, statt sich auf inferierte Parameternamen oder
einen uneingeschränkten Ersatztyp zu verlassen.

## Höherstufige Typen (HKT) {#higher-kinded-types-hkt}

Typkonstruktoren – Typen, die Typen entgegennehmen – sind erstklassig:

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` ist ein Typkonstruktor vom Kind `Type -> Type`.
`F<A>` wendet ihn an.

### Explizite Kind-Annotationen {#explicit-kind-annotations}

Zwei äquivalente Syntaxformen:

```verum
// Platzhalterform:
type Functor<F<_>> is protocol { ... };

// Kind-Annotationsform:
type Functor<F: Type -> Type> is protocol { ... };
```

Höhere Kinds:

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## Existenztypen {#existential-types}

Verbergen den konkreten Typ hinter Protokollschranken:

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

Der Aufrufer sieht „*irgendeinen* Iterator über `Int`“ – er kann
iterieren, kennt aber den konkreten Typ nicht. Drei verwandte, aber
unterschiedliche Konzepte:

- `some I: P` (Rückgabeposition) – der Existenztyp selbst: Diese
  Funktion verbirgt einen konkreten Typ hinter der Schranke `P`, gewählt
  von der Funktion, opak für den Aufrufer.
- Eine einfache generische Schranke, `<T: P>` (Parameterposition) – der
  Aufrufer wählt den konkreten Typ; die Funktion wird pro Typ
  monomorphisiert, wie bei
  [Statischer vs. dynamischer Dispatch](/de/docs/language/protocols#static-vs-dynamic-dispatch).
  Explizite `<T: P>`-Parameter sind der idiomatische Stil, während die
  Grammatik auch statische Protokolltypen in der Schreibweise
  `implement P` (oder den kontextuellen Alias `impl P`) akzeptiert.
- `dyn T` – Laufzeitpolymorphie über Vtable; weniger effizient, dafür
  funktionieren heterogene Sammlungen.

Existenzielle Typaliase:

```verum
type Plugin is some P: PluginInterface;
```

Siehe [language/types](/de/docs/language/types#existential-opaque-types).

## Funktionen auf Typebene {#type-level-functions}

Berechnen Typen aus Typen zur Kompilierzeit:

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

Die rechte Seite ist ein Typausdruck unter Verwendung der Parameter; es
gibt keinen auszuführenden Funktionsrumpf – der Compiler substituiert
bei der Instanziierung.

## Kontextparameter {#context-parameters}

Eine Funktion kann darüber abstrahieren, *welchen* Kontext sie
verwendet:

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// Aufrufer spezialisieren:
forward<Kafka>(msg);
forward<Redis>(msg);
```

Kontextpolymorphie ermöglicht das Schreiben von Kombinatoren höherer
Ordnung, die Kontexte vom Callback an den Aufrufer **weiterreichen**:

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // Aufrufer muss C ebenfalls bereitstellen
{
    items.iter().map(f).collect()
}
```

## Rang-2-Polymorphie {#rank-2-polymorphism}

Ein Feld vom Typ `fn<R>(...)` hält eine Funktion, die für jedes `R`
funktioniert. Jeder Aufruf liefert seinen eigenen Akkumulatortyp. Das
Feld kann über diese Aufrufe hinweg dieselben eingefangenen Werte
behalten.

Eine synchrone Rang-2-Funktion kann per Wert an einen Parameter
übergeben werden, der ein `async fn<R>` mit denselben Argumenttypen,
demselben Ergebnis und denselben Kontextanforderungen akzeptiert. Ein
mit `fn<R>` deklarierter Parameter erfordert eine synchrone Funktion.

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

Beide Aufrufe konsumieren ganzzahlige Elemente. Der erste Reducer
addiert sie zu einem ganzzahligen Akkumulator. Der zweite aktualisiert
einen booleschen Wert, wenn ein Element gleich sieben ist. Das Zuweisen
einer auf ganzzahlige Akkumulatoren spezialisierten Funktion an `step`
schlägt fehl, weil das Feld auch andere Akkumulatortypen akzeptiert.

Der Name `R` ist innerhalb des Funktionstyps des Feldes im Gültigkeitsbereich.
Beim Konstruieren des Feldes erhält der Closure-Parameter `sink` seinen
Typ aus dieser Deklaration.

In abhängigen Theoremsignaturen unter `verum-source-pi-id/1` kann ein
Rang-2-Funktionstyp auch ausschließlich über Meta-Parameter mit leerer
Werteparameterliste quantifizieren — etwa `fn<i: meta X>() -> E(w(r(i)), w(i))`
— ohne einen Dummy-Laufzeitparameter zu benötigen. Explizite Termanwendung
(`law(j)`) instanziiert den gebundenen Meta-Parameter und elaboriert beim
nativen Beweis-Replay zu demselben abhängigen Produkt wie `forall i: X. ...`;
siehe [Verifikationsprofil für Wissenssysteme](/de/docs/verification/knowledge-systems#exact-verum-source-profile).

## Lebensdauer- / Regionsparameter {#lifetime-region-parameters}

Die Grammatik akzeptiert eine Lebensdauer überall dort, wo ein
Typparameter auftreten darf, daher parst Folgendes:

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**Sie schränkt nichts ein.** Lebensdauerannotationen werden geparst und
verworfen: `&'static Text` und `&Text` werden identisch geprüft, und eine
Signatur, deren Annotationen einander widersprechen, wird genauso
akzeptiert wie eine, deren Annotationen übereinstimmen.
Referenzsicherheit in Verum entsteht durch CBGR (Capability-basierte
Generationenreferenzen) und Escape-Analyse, die den Code lesen – nicht
durch die Annotationen.

Schreiben Sie sie höchstens als Dokumentation, und niemals als
Behauptung, an die der Compiler Sie binden würde. Die *Regionsinferenz*
ist der Ort, an dem die Garantie lebt; siehe
[Referenzen](/de/docs/language/references).

## Universumspolymorphie {#universe-polymorphism}

Universen unterscheiden Typen von den Universen, die sie enthalten.
Explizite Stufenparameter erfordern die Typsystem-Einstellung des
Projekts:

```toml
[types]
universe_polymorphism = true
```

Eine freie Funktion kann das Universum eines Werts auf Typebene
bewahren:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

Die alternative Schreibweise deklariert dieselbe Art von Stufenparameter:

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

Jeder Aufruf instanziiert `u` unabhängig; beim Prüfen des
Funktionsrumpfs bleibt er starr. Ein Stufenparameter ist weder ein
gewöhnlicher Typparameter noch ein Laufzeitwert. Universumsbildungsschranken
wie `A: Type(u)` und universumstragende höherrangige Signaturen werden
nicht akzeptiert. Für gewöhnliche Wertpolymorphie verwenden Sie
`fn identity<A>(value: A) -> A { value }`.

Siehe [Universen](/de/docs/language/universes) für die Hierarchie,
importierte Signaturen, geprüfte Stufeninferenz und ihre Grenzen.

## Standardwerte für generische Parameter {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

Der Standardwert wird verwendet, wenn der Aufrufer das Typargument
weglässt (beachten Sie, dass `core.collections.Map<K, V>` selbst zwei
Typparameter entgegennimmt und `DefaultHasher` verwendet):

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H ist standardmäßig DefaultHasher

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H ist explizit CustomHasher
```

Ein nachgestellter Standardwert kann frühere Typargumente verwenden.
Bei `Packet<A, B = Boxed<A>, C = B>` gibt `Packet<Int>` beispielsweise
sowohl `B` als auch `C` den Typ `Boxed<Int>`. `Packet<Int, Bool>` gibt
`C` den Typ `Bool`.

Ein Standardwert wie `V = S.Item` wählt `Item` über die auf `S`
deklarierte Protokollschranke aus. Dies gilt auch dann, wenn der
konkrete Typ ein weiteres Protokoll mit einem assoziierten Typ namens
`Item` implementiert.

## Kohärenz und Orphan-Regeln {#coherence-and-orphan-rules}

`implement P for T` ist nur dann kohärent, wenn *entweder*:

- `T` im aktuellen Cog definiert ist, *oder*
- `P` im aktuellen Cog definiert ist.

Das ist die **Orphan-Regel**: Sie verhindert, dass zwei Cogs dasselbe
Protokoll für denselben externen Typ auf inkompatible Weise
implementieren.

Verstöße werden derzeit als `[coherence]`-Warnung gemeldet statt
abgelehnt – der Code kompiliert und läuft. Siehe
[Protokolle → Kohärenz](/de/docs/language/protocols#coherence-orphan-rule)
für die Diagnose und was stattdessen zu schreiben ist.

Eine Spezialisierungshierarchie erlaubt es *spezifischeren*
`implement`-Blöcken, *weniger spezifische* zu überschreiben:

```verum
implement<T: Display> MyProto for T { ... }          // generischer implement-Block
@specialize
implement MyProto for Text { ... }                    // gewinnt, wenn T = Text
```

Siehe [language/protocols](/de/docs/language/protocols#specialisation).

## Fallstricke bei generischer Unifikation {#generic-unification-gotchas}

### `T: U` statt `T = U` {#t-u-instead-of-t-u}

`T: U` ist eine Schranke (*T implementiert U*). `T = U` ist eine
Gleichheitsbedingung (*T ist derselbe Typ wie U*). Sie sehen ähnlich aus,
bewirken aber Unterschiedliches:

```verum
where T: Into<U>     // T kann nach U konvertiert werden
where T = U          // T ist buchstäblich U (restriktiv)
```

### Varianz {#variance}

Verum stellt keine Varianzannotationen für Typparameter bereit.
Subtypisierung zwischen `Container<T>` und `Container<U>` erfordert
`T = U`, mit Ausnahme einiger Standardbibliothekstypen (`&T` kovariant
in `T`, `fn(T) -> U` kontravariant in `T` + kovariant in `U`). Das hält
das Typsystem einfach – um den Preis einiger Konvertierungen, die man
sonst geschenkt bekäme.

### Tiefe der Typinferenz {#type-inference-depth}

Tief verschachtelte Generics können die Inferenz ins Stocken bringen.
Annotieren Sie Zwischentypen, wenn der Solver sich beschwert:

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## Siehe auch {#see-also}

- **[Typen](/de/docs/language/types)** – die Typgrammatik.
- **[Protokolle](/de/docs/language/protocols)** – assoziierte Typen, GATs.
- **[Abhängige Typen](/de/docs/language/dependent-types)** – Σ / Π / Pfad.
- **[Capability-Typen](/de/docs/language/capability-types)** – `T with [...]`.
- **[Verfeinerungstypen](/de/docs/language/refinement-types)** –
  Verfeinerungen auf Parametern.
