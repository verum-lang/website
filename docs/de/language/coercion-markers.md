---
sidebar_position: 35
title: Coercion-Marker
description: "Wie ein Typ explizit an den typübergreifenden Coercions des Compilers teilnimmt — und warum Container dies niemals tun dürfen."
locale: "de"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/de/docs/language/coercion-markers"
---

# Coercion-Marker {#coercion-markers}

Der Unifikator von Verum rät **nicht**, welche Ihrer Typen für einen anderen stehen dürfen. Ein Typ meldet sich explizit an, indem er ein Marker-Protokoll aus `core/base/coercion.vr` implementiert. Die Marker sind leere Protokolle — keine Methoden, keine Laufzeitkosten —, sodass die Coercion-Oberfläche eine **lesbare Deklaration** ist und keine im Compiler vergrabene Tabelle.

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd darf nun für Int stehen

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

Marker funktionieren für Ihre eigenen Typen, nicht nur für die der Standardbibliothek.

## Schnellstart {#quick-start}

Melden Sie einen eigenen Newtype (`CustomFd`) mit
`implement IntCoercible for CustomFd {}` explizit für die Integer-Coercion an:

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## Die Marker {#the-markers}

| Marker | Was die Implementierung bewirkt | Implementieren für |
|--------|----------------------------------|--------------------|
| `IntCoercible` | Der Typ unifiziert in beide Richtungen mit `Int`. | Ein Newtype, dessen Laufzeitrepräsentation ein Integer **ist**: `FileDesc`, `Port`, `Duration` (Nanosekunden), `MachPort`, `VmAddress`. |
| `SizedNumeric` | Numerische Typen fester Größe koerzieren wechselseitig (`USize` ↔ `UInt64`, `Int32` ↔ `Int64`, `Duration` ↔ `Int64`). | Skalare numerische Wrapper fester Größe wie `Duration` und `Instant`. Im Benutzercode selten nötig. |
| `TensorLike` | `Float ↔ Tensor<Float>` in der Arithmetik, sodass `tensor + 1.0` kein Lifting benötigt. | Tensorförmige Werte: `DynTensor`, `Vector`. |
| `RangeLike` | Der Typ unifiziert mit einem `(start, end)`-Tupel, sodass Slice-Notation komponierbar ist. | Typen, die eine Intervallform darstellen: `Range`, `RangeInclusive`. |
| `ArrayCoercible` | Array-Literale (`[1, 2, 3]`) unifizieren an Verwendungsstellen mit dem Typ. | Sequenz-Container: `List`, `Deque`. |
| `BytewiseFfi` | Der Typ unifiziert für FFI mit `[Byte]` / `[UInt8]`. | Typen, deren Speicherlayout ein gepacktes C-Struct-Byte-Abbild **ist**: `Sockaddr`, `SockaddrIn`. Niemals ein höherrangiger Wrapper wie `SocketStream`. |

`ArrayCoercible` stellt Typkompatibilität her. Seine Implementierung liefert keine Laufzeitkonvertierung für einen Container und ändert auch nicht die Speicherung eines bestehenden Werts. Die unterstützte [Array-zu-List-Rückgabekonvertierung](./types.md#returning-an-array-as-a-list) allokiert und kopiert an der Rückgabegrenze einer Funktion oder Closure. Andere Verwendungsstellen benötigen eigene Konvertierungsunterstützung.

`Indexable` liegt ebenfalls in `core/base/coercion.vr`, ist aber nur ein **deklarativer Marker** — der Unifikator liest ihn nicht, und seine Implementierung löst kein Coercion-Verhalten des Compilers aus. Indizierung (`xs[i]`) funktioniert auch ohne ihn.

## Wann kein Marker implementiert werden sollte {#when-not-to-implement}

| Szenario | Empfohlene Maßnahme | Warum |
|---|---|---|
| Domänen-Wrapper, der versehentliches Vermischen verhindern soll (`UserId` vs. `OrderId`) | `IntCoercible` **nicht** implementieren | Bewahrt die Unterscheidung auf Typebene, statt wieder auf `Int` zusammenzufallen |
| Höherrangiges Netzwerk- oder E/A-Handle (`TcpStream`, `File`) | `BytewiseFfi` **nicht** implementieren | Nur flache, gepackte C-Struct-Byte-Abbilder dürfen mit `[Byte]` unifizieren |
| Generischer Container, der eine Laufzeitkonvertierung benötigt | `From` / `Into` statt `ArrayCoercible` implementieren | Marker steuern die Unifikation; sie synthetisieren keine Laufzeit-Konvertierungslogik |

## Die entscheidende Regel {#the-rule-that-matters}

> Implementieren Sie einen Marker nur für einen Typ, der das, womit er koerziert, wirklich **ist**.

`IntCoercible` besagt: „Ein Wert dieses Typs darf überall dort verwendet werden, wo ein `Int` deklariert ist, und umgekehrt.“ Das stimmt für einen Dateideskriptor. Für ein `Maybe`, eine `List` oder eine Range stimmt es nicht — diese *enthalten* Dinge, sie sind keine Integer.

Der Unterschied ist nicht stilistischer Natur. Ein Marker auf einem Container deaktiviert die Typprüfung für jeden Wert dieses Typs, und der Fehler geschieht stillschweigend:

```verum
// Falls Maybe<T> IntCoercible wäre:
let m: Maybe<Int> = xs.first();
let z: Int = m;        // akzeptiert — nichts konvertiert irgendetwas
print(z + 1);          // gibt bei jedem Lauf eine andere große Zahl aus
```

`z` hält die Rohrepräsentation des `Maybe`, und `z + 1` addiert eins zu einem Zeiger. Keine Panic, keine Warnung, Exit-Status 0. Ein Test, der diesen Code einfach *ausführt*, besteht; nur ein Test, der die Ausgabe prüft, fängt ihn ab.

Dasselbe Muster gilt für `let y: Int = xs;` bei einer Liste und für ein Konstruktorargument: `Maybe.Some(xs.first())` baut `Maybe<Maybe<Int>>`, wo `Maybe<Int>` versprochen ist.

Alle drei werden vom Typprüfer abgewiesen:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## Indizierung benötigt keine Coercion {#indexing-does-not-need-a-coercion}

Ein häufiger Irrtum lautet: „`xs[i]` liefert einen Integer fester Größe, also muss der Container mit `Int` koerzieren.“ Das folgt daraus nicht. Ein Indexausdruck liefert das **Element**, und die Erweiterung zwischen Element und `Int` — `slice[i] + 1`, wenn das Element vom Typ `USize` ist — wird bereits durch `IntCoercible` und `SizedNumeric` auf dem Elementtyp abgedeckt. Der Container selbst geht nie in den Vergleich ein:

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // Element, keine Container-Coercion beteiligt
let n: Int = xs.len();
for i in 0..3 { ... }    // bei Ranges ebenso
```

## Marker-Checkliste {#marker-checklist}

Bevor Sie `implement <Marker> for MyType {}` hinzufügen, beantworten Sie Folgendes:

1. **Ist die Laufzeitrepräsentation dasselbe?** Ein Newtype über `Int` qualifiziert sich für `IntCoercible`; ein Record, der neben anderen Feldern ein `Int` hält, nicht.
2. **Benötigt die Verwendungsstelle eine Laufzeitkonvertierung?** Ein Marker allein stellt keine bereit. Prüfen Sie, ob der Compiler oder eine konkrete Methode an dieser Verwendungsstelle die erforderliche Konvertierung liefert; Typkompatibilität genügt nicht.
3. **Ist eine Methode klarer?** `fd.as_int()` kostet einen Aufruf und kann nicht versehentlich angewendet werden. Bevorzugen Sie sie, wenn die Coercion nur Bequemlichkeit und keine Identität ist.

## Siehe auch {#see-also}

- [Typen](./types.md) — Deklarationsformen, Newtypes, Aliase
- [Generics](./generics.md) — wie Typparameter unifizieren
- [FFI](./ffi.md) — `BytewiseFfi` und die Byte-Puffer-Grenze
