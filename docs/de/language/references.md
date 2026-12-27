---
sidebar_position: 11
title: Referenzen
description: "Verum-Dokumentation: Referenzen."
locale: "de"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/de/docs/language/references"
---

# Referenzen {#references}

Verum verfügt über drei Referenzstufen sowie Rohzeiger. Die Referenzsyntax
wählt eine Sicherheitsverpflichtung; sie wählt nicht das Ausführungs-Backend
und überträgt auch nicht das Eigentum (*Ownership*) am referenzierten Wert.

| Form | Wer weist die Gültigkeit nach? |
|---|---|
| `&T` / `&mut T` | Verwaltete Referenzen nutzen bei Bedarf Laufzeit-CBGR-Validierung (Capability-basierte Generationenreferenzen). |
| `&checked T` / `&checked mut T` | Der Compiler muss den erforderlichen Beweis erbringen. |
| `&unsafe T` / `&unsafe mut T` | Der Programmierer ist für die Gültigkeit verantwortlich. |

Diese sind unabhängig von den Interpreter-/Native-[Ausführungsmodi](/de/docs/architecture/runtime-tiers).
Die nachfolgenden Layouts beschreiben die CBGR-Laufzeitstrukturen, nicht eine
stabile Fremdfunktions-ABI für jede abgesenkte Referenz.

## Eigentum und Borrowing auf einen Blick {#ownership-and-borrowing-at-a-glance}

| Form | Ownership | Sicherheitsprüfung | Typische Verwendung |
|---|---|---|---|
| `T` | Eigentümer-Wert (Kopie bei Wertübergabe / Move bei `affine`) | Kompilierzeit | Standard für Datenübergabe und lokale Werte |
| `&T` / `&mut T` | Ausgeliehene verwaltete Referenz | CBGR-Header-Prüfung (~1.2–1.7 ns; `< 15 ns`-Budget) | Standard-Borrowing überall |
| `&checked T` / `&checked mut T` | Ausgeliehene statische Referenz | Escape-Beweis des Compilers (0 ns) | Nachweislich lokale Hot Loops |
| `&unsafe T` / `&unsafe mut T` | Ausgeliehene ungeprüfte Referenz | Sicherheitsbeweis durch Programmierer (0 ns) | Geprüfte Unsafe-Interna & Kernel |
| `Heap<T>` | Eindeutige Heap-Allokation | CBGR-Header + deterministisches Drop | Rekursive Typen, stabile gepinnte Adressen |
| `Shared<T>` | Atomar referenzgezählter Heap-Eigentümer | Atomarer Referenzzähler + CBGR | Geteilter unveränderlicher / innenveränderlicher Zustand über Tasks hinweg |
| `*const T` / `*mut T` | Roher C-ABI-Zeiger | `unsafe` für Dereferenzierung erforderlich | FFI-Grenzen (`extern "C"`) und MMIO |

## Stufe 0 — `&T` (verwaltet) {#tier-0-t-managed}

Der Standard. Eine 16-Byte-Referenz (`ThinRef<T>`), bestehend aus:

- einem 8-Byte-Zeiger auf das Objekt;
- einem 4-Byte-Generationen-Tag;
- 4 Bytes Epochen-/Capability-Metadaten.

Für Typen ohne statische Größe (Slices, `dyn Protocol`) ist die Referenz eine
32-Byte-`FatRef<T>`, die zusätzlich einen Längen- oder Vtable-Zeiger trägt.

**Jede Dereferenzierung** führt eine CBGR-Prüfung gegen den Header des Objekts
durch, mit einem Entwurfszielbudget von `< 15 ns` (eliminiert auf `0 ns`, sobald
die Escape-Analyse die Referenz zu `&checked T` hochstuft). Falls die
Generation fortgeschritten ist, bricht die Prüfung mit einem `UseAfterFreeError`
ab.

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**Wenn der Compiler beweisen kann, dass die Referenz nicht baumeln (*dangling*) kann**,
kann die Escape-Analyse für ihre Verwendungen die geprüfte Stufe wählen und
Laufzeitvalidierung eliminieren. Die Hochstufung ist eine Entscheidung zur
Kompilierungszeit auf Basis des tatsächlichen Referenzflusses; ein kurzes
Beispiel allein ist kein Beweis für eine Hochstufung.

Ein als Wert übergebener Record kann eine veränderliche Referenz halten. Hat
beispielsweise das Record-Feld `entry.current` den Typ `&mut Cell`, kann eine
Methode, die `self` übernimmt, `self.current.value` zuweisen. Das Ersetzen der
Referenz in `self.current` erfordert veränderlichen Zugriff auf den Record. Das
Ausleihen des Records über `&Entry` gewährt Lesezugriff entlang dieses Pfads.

## Stufe 1 — `&checked T` (ohne Laufzeitkosten) {#tier-1-checked-t-zero-cost}

Ein roher 8-Byte-Zeiger mit einem **Beweis zur Kompilierungszeit**, dass der
Zeiger für die gesamte Dauer seiner Verwendung lebendig ist.

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T` drückt die Anforderung nach einer vom Compiler bewiesenen Referenz
aus. Sie ist an Grenzen nützlich, an denen Lebensdauer- und Aliasing-Fakten der
Analyse zur Verfügung stehen. Sie ist kein Cast, der beliebigen Speicher sicher
macht, und sie hebt die Verpflichtungen des Aufrufers nicht auf, wenn der
Zeiger aus unsicherem Code stammt.

`&checked T` wird typischerweise eingesetzt:
- auf heißen Pfaden, wo selbst eine CBGR-Prüfung pro Dereferenzierung zu messbarem
  Overhead anwachsen (Milliarden von Iterationen pro Frame);
- an Funktionsgrenzen, an denen der Aufrufer von Natur aus eine kurzlebige
  Referenz bereitstellt;
- in generischem Numerik-/Iterator-Code, wo die Escape-Analyse des Compilers
  robust greift.

## Stufe 2 — `&unsafe T` (Eigenbeweis) {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T` besitzt dasselbe 8-Byte-Layout wie `&checked T`, erfordert jedoch
keinen Compilerbeweis. Das Erzeugen, Übergeben und Speichern ist sicher; das
**Dereferenzieren** erfordert einen `unsafe { ... }`-Block.

Sie verwenden `&unsafe T`, wenn:
- Sie mit C-Code interagieren;
- der Compiler eine Eigenschaft tatsächlich nicht verifizieren kann, von der
  Sie wissen, dass sie gilt (z. B. ein Zeiger aus einer per `mmap` eingeblendeten
  Speicherregion);
- Sie Primitive innerhalb von `core.mem` schreiben.

In Anwendungscode sollte `&unsafe T` selten sein — typischerweise auf eine
einzelne Funktion beschränkt, mit einem Kommentar, der die Verpflichtung
erläutert.

## Stufen als Methodenempfänger {#tiers-as-method-receivers}

Der Empfänger einer Methode nimmt eine Stufe auf dieselbe Weise an wie jede
andere Referenz:

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Stufe 0
    fn read_fast(&checked self) -> Int { self.value } // Stufe 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Stufe 2
}
```

Alle drei sind Methoden und werden auf dieselbe Weise aufgerufen — `c.read_fast()`.
Die Stufe ändert die Referenzsicherheitsverpflichtung. Die Methodensuche
verwendet weiterhin den deklarierten Typ des Empfängers.
Auch ein besitzender Empfänger (`%self`) und ein Wertempfänger (`self`) sind
Methoden; nur eine Funktion ganz ohne Empfänger ist eine assoziierte Funktion,
die als `Counter.new()` aufgerufen wird.

## Konversionsregeln {#coercion-rules}

```
&checked T   ≤   &T             (automatische Erweiterung)
&unsafe T    ≤   &checked T     (erfordert `unsafe`)
&T           ↛   &checked T     (erfordert Beweis)
&T           ↛   &unsafe T      (erfordert `unsafe`)
```

## Durch einen Wrapper hindurchgreifen — `Deref` {#reaching-through-a-wrapper-deref}

`Deref` verknüpft einen Wrapper mit einem `Target` und stellt eine Referenz
auf dieses Ziel bereit. Feldzugriff, Indizierung und Methodensuche können
dieser Beziehung folgen. Die explizite Schreibweise `(*wrapper).method()` macht
die zwischengeschaltete Dereferenzierung im Quelltext sichtbar.

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

In dieser Deklaration hat `Boxy<Item>` den Zieltyp `Target = Item`. Er wird
nicht zu `Item`: Der Wrapper behält seinen eigenen Typ und alle auf ihm
deklarierten Methoden. Methoden im Besitz des Empfängers haben Vorrang vor der
Suche über eine `Deref`-Kette. Eine veränderliche Operation benötigt zudem die
passende veränderliche Referenz und den `DerefMut`-Vertrag; `Deref` allein
gewährt keine Veränderung.

Verwenden Sie `&*guard`, um das Ziel einer `Deref`-Implementierung auszuleihen.
Ist die Bindung veränderlich und implementiert ihr Typ `DerefMut`, leiht
`&mut *guard` dasselbe Ziel exklusiv aus. Schreibvorgänge über diese Referenz
bleiben über den Guard nach Ende der Ausleihe sichtbar.

Die generischen Schranken des Aufrufers bestimmen, ob eine bedingte
Implementierung auf dem Wrapper verfügbar ist. Für `value: &Maybe<T>` in einer
Funktion mit `T: Clone` gibt `value.clone()` ein `Maybe<T>` zurück. Ein
vorhandener Wert klont seine Nutzlast einmal. Ein leerer Wert gibt `None` zurück.

Ein `Deref`-Ziel wird selbst dann ausgeliehen, wenn der Wrapper selbst im
Eigentum steht. Der Aufruf einer Methode, die ein affines oder lineares Ziel als
Wert übernimmt, erfordert daher Eigentum, das `Deref` nicht bereitstellt.
Methoden mit `&self` können das Ziel wiederholt inspizieren. Diese
Unterscheidung gilt auch über Referenzaliase und geschachtelte Dereferenzierungen
hinweg.

`Heap<T>` und `Shared<T>` deklarieren diese Beziehung in der Standardbibliothek.
Wenn ein affiner Guard `Drop` implementiert, darf eine über seine `Deref`- oder
`DerefMut`-Implementierung erhaltene Referenz nur verwendet werden, solange der
Guard lebt. Dies gilt auch, wenn der Guard eine Referenz auf Daten speichert,
die ihn überleben. Lesen oder aktualisieren Sie den geschützten Wert, bevor der
Guard den Gültigkeitsbereich verlässt.

**Bekannte Einschränkung:** Qualifizierte Wrapper-Empfänger, verkettete
Methodenergebnisse und geschachtelte Felder durch `Deref` weisen in einigen
Builds noch Compiler-Lücken auf. Insbesondere beweist ein direkter Zugriff,
der im Interpreter funktioniert, nicht, dass eine importierte generische Kette
ihren Typ durch die native Kompilierung hindurch bewahrt. Korrekturen unter
Validierung stellen keine pauschale Kompatibilitätsgarantie dar.

## Qualifizierte Typidentität {#qualified-type-identity}

Ein qualifizierter Name identifiziert sowohl das deklarierende Modul als auch
den Typ. Das Einbinden (`mount`) des Typs führt eine lokale Schreibweise für
diese Identität ein:

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

Hier verweist `Shared<AtomicBool>` auf dasselbe Typargument wie die
qualifizierte Schreibweise, da das explizite `mount` `AtomicBool` auf jene
Deklaration auflöst. `Shared<Int>` ist eine andere Instanziierung. Zwei nicht
verwandte Module, die einen Typ mit demselben Kurznamen deklarieren, machen
diese Typen nicht austauschbar.

Dieselbe Identitätsregel gilt innerhalb von Referenzen und geschachtelten
generischen Argumenten. Verwenden Sie explizite `mount`-Anweisungen oder
qualifizierte Namen an Modulgrenzen, um die beabsichtigte Deklaration klarzumachen;
Qualifizierung führt keine Konversion durch. Siehe [Module](/de/docs/language/modules).

**Bekannte Einschränkung:** Importierte Signaturen und im Quelltext
qualifizierte Referenzparameter weisen in einigen Compilerpfaden noch eine
unvollständige Weitergabe der Typidentität auf. Kürzen Sie keinen Typnamen, um
einen nicht verwandten Typ akzeptabel zu machen, und behandeln Sie eine
Feldrate-Diagnose nicht als Beleg dafür, dass der Compiler das richtige
Record-Layout gewählt hat.

## Ressourcenlebensdauer {#resource-lifetime}

Wenn ein Funktionsparameter oder ein Ergebnis ein `Int` erfordert, kann er eine
ausgeliehene ganze Zahl erhalten. Beispielsweise kann eine als
`fn slot(n: &Int) -> Int` deklarierte Funktion `n` zurückgeben, und der Aufrufer
kann ihr Ergebnis als Array-Index verwenden. Ein uneingeschränkter Record, der
auf diese Weise übergeben wird, liefert eine unabhängige Kopie. Ein Parameter,
dessen gewählter Typ `&T` ist, behält die Referenz und ihre Zugriffsberechtigungen.

Ein Record kann einen Slice in Speicher halten, der seinem Aufrufer gehört. Bei
einem Feld `data: &[Int]` leiht `&cursor.data[i]` ein Element dieses Speichers
aus. `&cursor.data[start..end]` leiht einen Bereich mit derselben
Lebensdauerschranke aus. Ein lokaler Cursor kann jeden der beiden Werte
zurückgeben, solange der zugrunde liegende Speicher lebendig bleibt. Das Bilden
von `&cursor.data` leiht das Deskriptorfeld im Cursor selbst aus. Eine Methode
mit mehreren Rückgaben muss die Lebensdauerschranke auf jedem rückkehrenden
Zweig erfüllen.

Eine Methode kann ein Feld eines in einer Liste gespeicherten Elements
ausleihen. Wenn etwa `row = &rows[i]`, kann die `clone`-Methode auf `row.0`
einen Wert zurückgeben, der eine Referenz auf sein eigenes Feld hält. Die
Quellliste muss lebendig bleiben, solange die Kopie diese Referenz hält.

Eine Methode, die `@noescape &mut self` und `@noescape other: &Holder<T>`
entgegennimmt, kann eine Referenz zurückgeben, die bereits in einem der beiden
Holder gespeichert ist. Beide Ausleihen enden, wenn der Aufruf zurückkehrt. Der
Aufrufer kann den Empfänger erneut ausleihen, während er das Ergebnis nutzt,
sofern der referenzierte Wert lebendig bleibt.

Ein Polling-Frame kann einen Worker über eine exklusive Referenz halten und ein
separates Scratch-Feld an die Methode des Workers übergeben. Gibt der Worker ein
`&Int` zurück, das er bereits hält, kann der Aufrufer diese Referenz behalten,
nachdem der Frame konsumiert wurde. Die ursprüngliche ganze Zahl muss lebendig
bleiben. Ein Worker, der eine Referenz auf `scratch` in seinem eigenen Zustand
speichert, würde den Frame überleben, dem `scratch` gehört. Der Compiler weist
diesen Aufruf selbst dann ab, wenn die Methode eine besessene ganze Zahl
zurückgibt. Ein generischer Aufrufer prüft die gewählte Worker-Implementierung,
auch wenn er das Protokoll und den Frame aus einem kompilierten Archiv importiert.

Eine innerhalb einer Variante zurückgegebene Closure behält jeden erfassten Wert.
Eine konkrete Protokollmethode, deklariert als `fn command(&self) -> Job`, kann
ein `Int`-Feld mit `let n = self.n` kopieren und `Job.Run(move || n)` zurückgeben.
Der Befehl kann ausgeführt werden, nachdem das Modell den Gültigkeitsbereich
verlässt. Ist `n` ein Feld vom Typ `&Int`, behält das Kopieren des Feldes die
ursprüngliche Referenz. Ihr Referent muss bis zur letzten Verwendung des Befehls
lebendig bleiben. Das Bilden von `&self.n` für ein `Int`-Feld leiht das Modell
selbst aus und verhindert eine Veränderung dieses Feldes, solange der Befehl die
Ausleihe hält. Diese Lebensdauerprüfungen gelten auch, wenn der Aufrufer die
Implementierung aus einem kompilierten Archiv importiert.

Eine Referenz leiht den Zugriff auf einen Wert aus; der Ressourceneigentümer
entscheidet, wie dieser Wert zerstört wird. Das Übergeben von `&T`, das
Dereferenzieren eines Wrappers oder das Casten einer Adresse begründet keinen
neuen Eigentümer. Prüfungen der Referenzgültigkeit können daher korrektes
`Drop`-Verhalten nicht ersetzen.

Die Ressourcendisziplin gehört zum Wert, nicht zu einer Referenz, die auf ihn
zeigt. Das Matchen oder erneute Ausleihen einer Referenz auf einen affinen oder
linearen Wert konsumiert den Eigentümer nicht. Das Lesen einer Ressource als
Wert aus ausgeliehenem Speicher wird abgewiesen, einschließlich über Felder,
Tupelelemente, Indizierung und implizite Argumentkonversion. Referenzstufen
heben diese Eigentumsanforderung nicht auf.

**Bekannte Einschränkung:** Allgemeine native Zerstörung besessener Objekte und
die Freigabe von Lock-Guards sind unvollständig. Interpreter-Mutex-Prüfungen
können zudem melden, dass ein Lock freigegeben wurde, während sein Guard noch im
Gültigkeitsbereich ist. Ausgeliehener Zugriff kann funktionieren, während die
Lebensdauer des Eigentümers fehlerhaft ist; validieren Sie Eigentum während der
gesamten Nutzung und Bereinigung des Guards in jedem Backend.

Die Nutzung eines nativen ausgeliehenen Ergebnisses über Lazy-Initialization-Accessoren
kann nach erfolgreicher Initialisierung ebenfalls fehlschlagen. Die
Accessoren-Kette `root_supervisor()` ist ein betroffener Fall. Die Prüfung des
gespeicherten Wertes allein validiert noch keine Referenz, die durch die gesamte
Aufrufkette zurückgegeben wird. Siehe
[Laufzeit-Abdeckung](/de/docs/stdlib/runtime#submodule-status-overview).

## Kopieren besessener Werte {#copying-owned-values}

Ein explizites `.clone()` verwendet die ausgewählte Methode und ihren
deklarierten Vertrag. Ein Paar `(A, B)` implementiert das Protokoll `Clone`,
wenn beide Komponenten es implementieren. Das Klonen eines Paares ruft die
Implementierung jeder Komponente auf und bewahrt ihre Position. Generischer
Code, der `T: Clone` verlangt, prüft beide Zeugen.

Ein festes Array `[T; N]` implementiert `Clone`, wenn `T` es implementiert.
Das Klonen des Arrays ruft die Elementmethode einmal pro Index in aufsteigender
Reihenfolge auf und legt jedes Ergebnis in einem neuen Array derselben Länge ab.
Ein leeres Array ruft keine Elementmethode auf und verlangt dennoch `T: Clone`.

Wenn keine deklarierte Methode anwendbar ist, kann der Compiler eine strukturelle
Kopie eines uneingeschränkten Wertes zulassen, dessen vollständiges Layout
bekannt ist. Geschachtelte Records, Tupel, Summen-Nutzlasten und feste Arrays
kopieren ihre besessenen Komponenten unabhängig voneinander:

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

Das Ergebnis ist `73`: Das Ändern von `copied.item` lässt `original.item`
unverändert. Ein Referenzfeld behält seine Referenz und Lebensdauer; das
Kopieren des umgebenden Records kopiert nicht seinen Referenten und lässt auch
keine lokale Ausleihe entkommen.

Ein Getter kann einen Record zurückgeben, der eine beibehaltene Kopie eines
geteilten Handles enthält. Beispielsweise lässt das Konsumieren des von
`CancellationTokenSource.token()` zurückgegebenen Tokens die Quelle für
`cancel()` verfügbar. Im Handle gespeicherte Referenzen behalten ihre
ursprünglichen Lebensdauern. Ein Handle, das eine Referenz auf einen lokalen
Wert trägt, muss innerhalb der Lebensdauer dieses Wertes bleiben.

Strukturelles Kopieren erfordert die Berechtigung für jede besessene Komponente.
Affine und lineare Ressourcen, veränderliche Referenzen, unbekannte
Callable-Captures sowie opaker Speicher werden abgewiesen. Eine generische
Funktion kann daher nicht davon ausgehen, dass jedes mögliche `T` diese
Operation unterstützt. Sammlungs- und Shared-Handle-Methoden behalten ihre
eigenen deklarierten Eigentumsverträge; die strukturelle Regel ist kein
universeller Schnappschuss eines beliebigen Objektgraphen.

Eine fehlgeschlagene Eigentumsprüfung benennt die Evidenz, die zum Kopieren
eines Wertes oder zum Teilen eines Closure-Captures benötigt wird. Eine
fehlende VBC-Deklaration nennt den Typ, dessen Deskriptor der Bytecode
benötigt. Ein fehlender Feldtyp verweist auf den deklarierten Record und das
Feld, selbst wenn der äußere Wert mehrere Records enthält. Eine Diagnose über
affines oder lineares Eigentum benennt die Komponente, die diese Einschränkung
auferlegt. Leihen Sie diese Komponente aus oder übertragen Sie ihren Eigentümer,
wenn eine Duplizierung die Einschränkung verletzen würde.

## Veränderliche Referenzen {#mutable-references}

Jede Stufe besitzt eine veränderliche Variante.

```verum
&mut T            // exklusiv, CBGR-geprüft
&checked mut T    // exklusiv, ohne Laufzeitkosten
&unsafe mut T     // exklusiv, Eigenbeweis
```

Auf jeder Stufe gelten die Standard-Aliasing-Regeln: Solange eine veränderliche
Referenz existiert, darf keine andere Referenz auf denselben Wert (gleich welcher
Stufe) koexistieren.

Eine exklusive Referenz kann innerhalb eines `Result` transportiert werden. Die
extrahierte Referenz hält ihren ursprünglichen Eigentümer ausgeliehen. Hier
gibt der innere Block die erste Ausleihe frei, bevor der Code dieselbe
Heap-Allokation erneut ausleiht. Werden beide Referenzen gleichzeitig lebendig
gehalten, führt dies beim zweiten Aufruf zu einem Borrow-Fehler.

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

Ein Record kann eine Liste von Heap-Allokationen besitzen. Lautet sein Feld
`children: List<Heap<Node<T>>>`, leiht ein Aufruf von `bucket.children[0].as_mut()`
den gespeicherten Knoten aus. Das ausgewählte Kind bleibt ausgeliehen, solange
das Handle lebt. Nachdem das Handle den Gültigkeitsbereich verlassen hat, kann
der Aufrufer ein Geschwisterfeld wie `bucket.keys` aktualisieren. Eine über das
Handle an den Knoten angehängte Referenz muss lange genug leben, damit der
Knoten sie behalten kann.

Natives Tier-1-AOT bewahrt entliehenen Tupel-Elementspeicher sowohl über
veränderliche als auch über geteilte Methoden- und Funktionsaufrufe hinweg. Das
Entleihen eines Elements aus einem in einer Liste gespeicherten Tupel
(`&mut rows[i].1` oder `&rows[i].1`), das Entleihen eines direkten Stack-Tupels,
die Rückgabe einer veränderlichen Elementreferenz innerhalb einer Variante wie
`Maybe<&mut T>` sowie die Weitergabe einer veränderlichen Ausleihe durch eine
Nur-Lese-Methode `&self` erhalten die Slot-Identität für Feldaktualisierungen,
vollständigen Wertersatz und abgeschwächte gemeinsame Lesezugriffe.

## Innere Veränderlichkeit {#interior-mutability}

Manchmal benötigen Sie Mutation durch eine unveränderliche Referenz (Caching,
verzögerte Initialisierung). Die Standardbibliothek stellt dies bereit über:

- `Cell<T>` — kopierbasierte innere Veränderlichkeit, `!Sync`.
- `RefCell<T>` — zur Laufzeit borrow-geprüft, `!Sync`.
- `OnceCell<T>` — einmalig beschreibbar, `!Sync`.
- `AtomicInt`, `AtomicBool`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>` — sperrfreie Atomics (`core.sync.atomic`), `Sync`.
- `Mutex<T>` / `RwLock<T>` — gesperrt, `Sync`.

Diese Typen tragen die Mutations-API; ihre Referenz bleibt nach außen `&T`.

## Referenzen in Datenstrukturen {#references-in-data-structures}

Das Speichern einer Referenz in einem Record verlängert die Lebensdauer des
Referenten nicht. Der Compiler weist bekannte Entweichungen (*Escapes*) aus
lokalem Speicher ab, einschließlich Referenzen, die per `match` ausgewählt
werden, und Referenzen, die in zurückgegebenen Daten mitgeführt werden.
Verwaltete Referenzen erhalten beim Dereferenzieren zudem CBGR-Prüfungen.
Verwenden Sie ein besitzendes Feld, wenn die Datenstruktur ihren Inhalt lebendig
halten muss:

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

Ein Record kann einen anderen Record ausleihen, der bereits eine geteilte
Referenz hält. Zeigt beispielsweise `handle.cell` auf einen lokalen Record und
hält `cell.loan` eine vom Aufrufer bereitgestellte Referenz, so kopiert das
Lesen von `handle.cell.loan` diese Referenz. Sie kann beide Records überleben.
Hält das ausgewählte Feld eine Referenz auf eine lokale ganze Zahl, weist der
Compiler die Rückgabe ab.

Ein Summenfeld kann eine vom Aufrufer bereitgestellte geteilte Referenz halten.
Für `type Slot is Missing | Held(&Int);` kann ein Setter `self.slot = Slot.Held(input);`
zuweisen. Der Aufrufer kann den Record zurückgeben, solange der ursprüngliche
Referent lebt. Die Rückgabe mit einer Referenz auf eine lokale Variable, die
den Gültigkeitsbereich verlässt, ist ein Lebensdauerfehler.

Verwenden Sie einen besitzenden Typ wie `Shared<T>`, wenn der Record einen Wert
über den Gültigkeitsbereich hinaus lebendig halten muss, der ihn erzeugt hat.
Eine ausgeliehene Referenz überträgt selbst mit einem expliziten
Lebensdauerparameter kein Eigentum und verlängert nicht die Lebensdauer des
Referenten. Die oben genannte Einschränkung bei der Ressourcenbereinigung gilt
weiterhin für die native Ausführung.

## Ausleihen während der Iteration {#borrowing-during-iteration}

Eine verwaltete Ausleihe, die für einen `for`-Iteranden erstellt wird, endet mit
der Schleife, sofern keine Referenz entweicht. Die Sammlung kann danach verändert
werden:

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

Das Speichern einer Elementreferenz in einer äußeren Variable oder Datenstruktur
hält ihre Quelle nach der Schleife weiter ausgeliehen. Das Durchreichen der
Referenz durch eine Funktion hebt diese Verpflichtung nicht auf. Eine Referenz
in temporären Iterationsspeicher kann nicht an einem Ort gespeichert werden,
der diesen Speicher überlebt.

### Temporäre Ausleihen und Anweisungslebensdauer {#temporary-borrows-and-statement-lifetime}

Eine Ausleihe eines temporären Wertes ist zulässig, wenn sie innerhalb derselben
Anweisung verbraucht wird (zum Beispiel wenn `Text.from("hello").as_bytes()` oder
`&['a', 'e', 'i']` direkt an einen Aufruf übergeben wird). Das Beibehalten einer
Ausleihe über die Anweisung hinaus, die ihren temporären Eigentümer erzeugt hat,
wird mit `E312` abgelehnt; binden Sie den Eigentümer zuerst an eine benannte
Variable, wenn die Ausleihe nachfolgende Anweisungen umspannen muss:

```verum
// Gültig: Die temporäre Ausleihe wird in derselben Anweisung verbraucht.
let len = Text.from("hello").as_bytes().len();

// Gültig: Der benannte Eigentümer überlebt das ausgeliehene Slice.
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## Adressbildung {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // erfordert Beweis
let u: &unsafe Int  = &unsafe x;    // explizit
```

Adressbildungsoperatoren folgen der Stufe des Speichers. `&x` auf einer lokalen
Variable wird immer als `&T` gebildet; der Compiler kann es zu `&checked T`
hochstufen, wenn die Analyse erfolgreich ist.

## Rohzeiger {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

Rohzeiger können FFI-Grenzen überschreiten und durch explizite Zeiger-Casts
gebildet werden. Sie tragen keine verwaltete Lebensdauer; das Dereferenzieren
ist `unsafe`. Ein Cast hält die Quellallokation nicht lebendig.

Verwenden Sie Rohzeiger für:
- FFI mit C-APIs, die `void*` / `T*` erwarten;
- Memory-Mapped I/O (die `*volatile`-Variante verbietet Compiler-Umordnungen);
- die Implementierung des Speichersubsystems selbst.

## Capability-Bits auf Referenzen {#capability-bits-on-references}

Das `epoch_caps`-Wort jeder `ThinRef` / `FatRef` trägt 8 Capability-Bits aus
dem CBGR-Capability-Satz:

| Bit | Name | Bedeutung |
|-----|------|-----------|
| 0 | `READ` | Lesezugriffe erlaubt |
| 1 | `WRITE` | Schreibzugriffe erlaubt |
| 2 | `EXECUTE` | Ziel ist aufrufbar |
| 3 | `DELEGATE` | kann an einen anderen Kontext weitergegeben werden |
| 4 | `REVOKE` | Inhaber kann Kopien widerrufen |
| 5 | `BORROWED` | dies ist eine Ausleihe, kein Eigentümer |
| 6 | `MUTABLE` | `&mut`-Semantik |
| 7 | `NO_ESCAPE` | Optimierungshinweis — Referenz kann nicht entweichen |

Capabilities werden **monoton** abgeschwächt: Eine Referenz `Database with [READ]`
hat `WRITE` gelöscht und kann es niemals zurückerlangen. Explizite
Laufzeit-Abschwächung von Referenzen (`r.attenuate(Capability.ReadOnly)` und
`r.attenuate(Capability.ReadWrite)`) kodiert eine maßgebliche
CBGR-Capability-Bitmaske (`READ` oder `READ | WRITE`) sowohl auf Ebene 0
(VBC-Interpreter) als auch auf Ebene 1 (natives AOT). Das Abschwächen einer
veränderlichen Referenz auf `Capability.ReadOnly` entfernt die Schreibberechtigung
über `ThinRef`, `FatRef`, projizierte Slots und freigelegte Feldausleihen,
während das Anwenden von `Capability.ReadWrite` auf eine Nur-Lese- oder bereits
abgeschwächte Referenz diese niemals wieder beschreibbar macht. Nicht
unterstützte Capabilities (etwa reines `WriteOnly` oder benutzerdefinierte
Domänen-Capabilities) sowie gefälschte oder unbekannte Wire-Capability-Masken
werden bei der Codegenerierung, beim Bytecode-Dekodieren, beim Ebene-0-Dispatch
und beim Ebene-1-Lowering explizit abgewiesen. Capability-Prüfungen zur Laufzeit
kosten ein AND + eine Verzweigung (~1 ns).

## Hazard-Pointer-Protokoll {#hazard-pointer-protocol}

Zwischen dem Moment, in dem ein Leser die Generation aus einer `ThinRef` lädt,
und dem Moment, in dem er den Zeiger dereferenziert, könnte der Allokator das
Ziel freigeben und die Generation erhöhen. CBGR verhindert diesen Wettlauf über
**Hazard-Pointer** (`core/mem/hazard.vr`) und bereichsgebundene `affine`-Werte
vom Typ `ThinRefGuard<T>`, die von `ThinRef<T>.try_deref` und `deref_thin`
zurückgegeben werden:

1. Nach dem Ablehnen von Nullzeigern und fehlender Leseberechtigung
   veröffentlicht der Leser die Zieladresse mit `SeqCst`-Ordnung in einem
   Thread-lokalen Hazard-Slot, bevor Allokationsmetadaten gelesen werden.
2. Auf allen Ausführungsstufen einschließlich AOT läuft die vollständige
   CBGR-Generations- und Epochenvalidierung (ohne reine Null-Prüfungs-Abkürzung).
3. Bei Erfolg gibt `try_deref` / `deref_thin` einen bereichsgebundenen
   `affine`-Guard `ThinRefGuard<T>` zurück (der `Deref<Target = T>`, `as_ref`,
   `as_ptr`, `release` und `Drop` implementiert), der den veröffentlichten
   Hazard-Slot über alle Lesevorgänge bis zum Drop festhält und abgeleitete
   Ausleihen statisch an seinen Gültigkeitsbereich bindet.
4. `Heap<T>.drop` und `cbgr_dealloc` koordinieren den Rückzug über
   `core/mem/hazard.vr`: Die Generation wird sofort widerrufen, während
   Nutzlastzerstörung und physische Freigabe aufgeschoben werden, solange ein
   Hazard-Slot das Ziel schützt, mit deterministischer Rückforderung beim Drop
   des letzten schützenden Guards.

## VBC-Opcodes pro Stufe {#vbc-opcodes-per-tier}

Jede Stufe wird auf eine eigene VBC-Instruktion abgesenkt, sodass die
Stufenentscheidung den gesamten Weg vom Compiler bis zum Executor überdauert:

| Opcode | Hex | Stufe | Laufzeitverhalten |
|--------|-----|-------|-------------------|
| `Ref` | 0x70 | 0 | verwaltete Stufe-0-Referenz erzeugen (`&src`) |
| `RefMut` | 0x71 | 0 | veränderliche verwaltete Stufe-0-Referenz erzeugen (`&mut src`) |
| `Deref` | 0x72 | — | Dereferenzierung mit CBGR-Validierung (`< 15 ns` Ziel) |
| `DerefMut` | 0x73 | — | veränderliche Dereferenzierung mit CBGR-Validierung |
| `ChkRef` | 0x74 | — | expliziter Validierungs-Guard |
| `RefChecked` | 0x75 | 1 | 0 ns — vom Compiler als sicher bewiesen |
| `RefUnsafe` | 0x76 | 2 | 0 ns — unsicher, vom Benutzer attestiert |
| `DropRef` | 0x77 | — | Referenz fallen lassen (Buchführung) |

Das Backend muss beim Absenken dieser Instruktionen die Stufe und die Adresse
des referenzierten Wertes bewahren. Eine Referenz auf ein Feld muss auch dann
noch dieses Feld adressieren, wenn sie an eine andere Funktion übergeben wird;
ihr Inhalt ist kein Ersatz für ihre Adresse. Siehe
**[CBGR-Interna → VBC-Stufen-Opcodes](/de/docs/architecture/cbgr-internals#vbc-tier-opcodes)**.

## Hochstufungsmodell der Escape-Analyse {#escape-analysis-promotion-model}

Die Escape-Analysesuite des Compilers (`verum_cbgr`) klassifiziert jede
Referenz in einen von vier Escape-Zuständen:

| Zustand | Bedeutung | Stufenentscheidung |
|---------|-----------|--------------------|
| `NoEscape` | Referenz bleibt nachweislich lokal | → Stufe 1 (`RefChecked`) |
| `MayEscape` | nicht entscheidbar | → Stufe 0 (`Ref`) |
| `Escapes` | in Heap-Speicher abgelegt, zurückgegeben usw. | → Stufe 0 (`Ref`) |
| `Unknown` | Analyse fehlgeschlagen | → Stufe 0 (`Ref`, konservativ) |

Nur `NoEscape` qualifiziert sich für eine Hochstufung. Die SMT-Alias-Analyse
(`smt_alias_verification.rs`) wird aufgerufen, wenn die einfacheren Analysen
nicht entscheidbar sind. Typische Hochstufungsrate bei idiomatischem Code: 60–95 %.

## Ausgearbeitetes Beispiel — alle drei Stufen {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Stufe 0 (&T): die Referenz `data` kann in Logger entweichen
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Stufe 1 (&checked): der Compiler beweist, dass `record` den
        // Schleifenrumpf nicht verlassen kann. Hier kein CBGR-Overhead.
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Stufe 2 (&unsafe): Rohzeiger in einen per mmap eingeblendeten Puffer.
    // Wir wissen, dass der Puffer diesen Aufruf überlebt, weil der Aufrufer
    // den mmap-Guard hält.
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## Siehe auch {#see-also}

- **[Speichermodell](/de/docs/language/memory-model)** — Eigentum,
  Veränderlichkeit, Drops, Allokator-Interna.
- **[CBGR](/de/docs/language/cbgr)** — wie die Generationenprüfung funktioniert.
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals)** — Header-Layout,
  8-Capability-Bit-System, Compile-Zeit-Analysesuite.
- **[Cookbook → Referenzen](/de/docs/cookbook/references)** — wann welche Stufe
  in der Praxis verwendet wird.
