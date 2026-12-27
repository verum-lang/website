---
sidebar_position: 10
title: Speichermodell
description: Verums Speichermodell — Kopie-nach-Wert als Standard, optionale affine und lineare Eigentümerschaft, dreistufige CBGR-Referenzen, Value-Copy-Semantik und Allokator-Architektur.
locale: "de"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/de/docs/language/memory-model"
---

# Speichermodell {#memory-model}

Verums Speichermodell beruht auf einer Leitfrage: **Wie erhält man garantierte
Speichersicherheit ohne Lebenszeit-Akrobatik ab dem ersten Tag?**

## Das mentale Modell für den ersten Tag {#the-day-1-mental-model}

Drei Regeln decken nahezu jedes Verum-Programm ab, das Sie schreiben:

1. **Gewöhnliche Werte werden nach Wert kopiert.** Zahlen, Records (`Point`),
   `List<T>` und `Text` sind uneingeschränkt — eine Zuweisung `let b = a` oder die
   Übergabe von `a` an eine Funktion erhält `a` mit eigenständigem, selbst verwaltetem
   Speicher. Sie müssen für alltäglichen Code gegen keinen Borrow-Checker kämpfen.
2. **Heap- und Einmal-Eigentümerschaft sind explizit und opt-in.** Nutzen Sie `Heap<T>`
   für eindeutige Heap-Allokation, `Shared<T>` für atomar referenzgezählte geteilte
   Eigentümerschaft und `type affine` / `type linear`, wenn eine Ressource
   (Dateideskriptor, Socket, Transaktion) nicht dupliziert oder stillschweigend
   verworfen werden darf.
3. **Referenzen gibt es in drei Stufen.** Greifen Sie standardmäßig zu `&T` (Stufe 0,
   CBGR-generationsgeprüft, `< 15 ns` Zielbudget, keine Lebenszeit-Annotationen
   erforderlich). Die Escape-Analyse befördert nicht entweichende Referenzen
   automatisch zu `&checked T` (Stufe 1, `0 ns`). Reservieren Sie `&unsafe T`
   (Stufe 2, `0 ns`) für manuelle Sicherheitsbeweise innerhalb von `unsafe`-Code.

```verum
type Point is { x: Float, y: Float };          // uneingeschränkt: Kopie nach Wert
type affine FileHandle is { fd: Int };         // opt-in: nur verschiebbare Ressource

fn distance_sq(p: &Point) -> Float {           // Stufe-0-Borrow (&T) — bei Nicht-Entweichen befördert
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // Wertekopie: a und b sind unabhängig
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b bleibt unberührt

    let d = distance_sq(&b);                   // Ausleihen ohne Kopieren
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // eindeutiger Heap-Eigentümer
    let shared: Shared<Point> = Shared.new(a); // atomar referenzgezählter Eigentümer
    let shared2 = shared.clone();              // teilt dieselbe Allokation
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

Die tieferliegenden VBC/LLVM-Regeln hinter diesen drei Säulen finden Sie unter
**[CBGR-Interna](/de/docs/architecture/cbgr-internals)** und im
**[Value-Copy-Vertrag](/de/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**.

## Eigentümerschaft und Werte {#ownership-and-values}

Das Kopieren eines Werts, das Ausleihen und die Übertragung einer Ressource folgen
unterschiedlichen Verträgen. `Heap<T>` deklariert eindeutige Eigentümerschaft an einer
Allokation; `Shared<T>` stellt mehrere besitzende Handles auf dieselbe Allokation
bereit. Eine Referenz leiht Zugriff aus und wird beim Kopieren nicht zum Eigentümer.

### Kopiertiefe {#copy-depth}

Der **[Value-Copy-Vertrag](/de/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
folgt der deklarierten Eigentümerschaft. Eine unterstützte typisierte Kopie dupliziert
besessene Komponenten und wahrt dabei explizite Ausleihen und Teilungsgrenzen:

| Zu kopierender Wert | Vertrag zur Kopiertiefe |
|--------------------|-------------------------|
| Skalar oder unveränderlicher Text | Wert beibehalten. |
| Record, Variante oder Tupel | Eigenständiger Speicher, wobei besessene Felder gemäß ihren Deklarationen kopiert werden. |
| Festes Array | Eigenständige Elemente, jeweils gemäß ihrem deklarierten Typ kopiert. |
| Unterstützter Sammlungsspeicher (`List<T>`, `Map<K, V>`, `Deque<T>`) | Eigenständiger zugrunde liegender Speicher mit Kopien initialisierter besessener Elemente. |
| Referenz (`&T`, `&mut T`, …) | Eine weitere Referenz auf denselben Referenten; das Kopieren verlängert nicht die Lebensdauer des Referenten. |
| `Shared<T>` | Ein weiteres besitzendes Handle auf dieselbe Allokation mit Erhöhung des starken Referenzzählers. |

Ein kopierter Record besitzt beispielsweise seinen verschachtelten Record unabhängig:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

Ein als `P.Output` deklariertes besessenes Feld übernimmt seine Kopier- und
Aufräumregeln aus der für `P` ausgewählten Implementierung. Ist `Output` ein Record,
erhalten seine Felder beim Kopieren des umschließenden Werts eigenständigen Speicher.
Ist `Output` affin, erfordert auch der umschließende Wert eine Übertragung. Fehlende
oder mehrdeutige Informationen zu assoziierten Typen verhindern, dass die Laufzeit
eine Kopie autorisiert.

Ein Referenzfeld oder geteiltes Handle behält seine explizite Teilungsgrenze bei.
Das Kopieren eines beliebigen Objektgraphen ist daher kein tief isolierter Snapshot.
Die Laufzeit weist Zyklen durch besessenen Speicher zurück und erzwingt Arbeits- sowie
Allokationslimits. Sie traversiert keine beliebigen rohen Zeiger und akzeptiert
keine stillschweigend fehlenden Eigentumsdeklarationen.

Einmal-Ressourcen folgen der
**[affinen oder linearen Disziplin](/de/docs/language/linearity)** des Typs. Diese
Regeln autorisieren weder das Duplizieren einer exklusiven Ressource noch das Erzeugen
einer zweiten Zerstörungspflicht. Unterstützte Quellgrenzen und aktuelle Einschränkungen
sind [unten](#move-vs-copy) beschrieben.

## Referenzen: die drei Stufen {#references-the-three-tiers}

### `&T` — verwaltet (Stufe 0, Standard) {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **Was es ist**: eine durch CBGR (Capability-basierte Generationenreferenzen)
  geprüfte Referenz.
- **Größe**: 16 Byte (`ThinRef<T>`) für Typen bekannter Größe; 32 Byte (`FatRef<T>`)
  für Typen ohne feste Größe (Slices, `dyn`) und innere Borrows.
- **Zielkosten**: eine Generationen-/Epochen-Validierung pro Dereferenzierung mit
  einem Zielbudget von `< 15 ns` (auf `0 ns` eliminiert, wann immer die Escape-Analyse
  sie zu Stufe 1 befördert).
- **Sicherheit**: Use-after-free und Double-free werden zur Laufzeit erkannt.

Dies ist der Standard. Greifen Sie zuerst zu `&T` und lassen Sie den Compiler nicht
entweichende Referenzen automatisch befördern.

### `&checked T` — vom Compiler verifiziert, null Kosten (Stufe 1) {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **Was es ist**: eine Referenz, bei der der Compiler statisch bewiesen hat, dass
  sie nicht baumeln (dangling) kann.
- **Größe**: 8 Byte (Zeigerbreite).
- **Laufzeitkosten**: `0 ns`.
- **Wie Sie eine erhalten**: Die Escape-Analyse befördert `&T` automatisch zu
  `&checked T`, wo immer sie Sicherheit beweisen kann. Sie können `&checked T` auch
  explizit schreiben, wenn der Compiler diesen Beweis erzwingen oder den Code
  andernfalls ablehnen soll.

### `&unsafe T` — ungeprüft, null Kosten (Stufe 2) {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **Was es ist**: eine ungeprüfte Referenz, die durch einen manuellen
  Sicherheitsbeweis abgesichert ist.
- **Größe**: 8 Byte.
- **Laufzeitkosten**: `0 ns`.
- **Sicherheit**: vom Programmierer garantiert — das Dereferenzieren erfordert einen
  `unsafe`-Block.

Verwendet für FFI, Allokatoren und innere Schleifen, in denen die Invariante aus
Gründen gilt, die außerhalb der Escape-Analyse liegen.

### Wahl einer Stufe {#choosing-a-tier}

```text
standardsicher:       &T verwenden
geschwindigkeitskritisch: &T verwenden, Escape-Analyse auf &checked T befördern lassen (oder &checked T festschreiben)
FFI / manuelle Beweise:   &unsafe T innerhalb von unsafe verwenden, mit einem // SAFETY:-Kommentar
```

Siehe **[Referenzen](/de/docs/language/references)** und
**[CBGR-Interna](/de/docs/architecture/cbgr-internals)** für vollständige
Stufen-Konvertierungsregeln, VBC-Opcodes und Details zur Escape-Analyse.

## Veränderbarkeit {#mutability}

Referenzen sind standardmäßig unveränderlich. Veränderbare Varianten:

```verum
&mut T            // veränderbare verwaltete Referenz (Stufe 0)
&checked mut T    // veränderbare geprüfte Referenz (Stufe 1)
&unsafe mut T     // veränderbare unsichere Referenz (Stufe 2)
```

**Aliasing-Regeln**:

- Mehrere `&T`-Referenzen können gleichzeitig existieren — Lesezugriffe sind frei
  teilbar.
- Eine `&mut T`-Referenz ist exklusiv — solange sie existiert, darf keine andere
  Referenz auf denselben Wert existieren.

Dies sind Aliasing-Anforderungen. Eine Generationenprüfung stellt die Lebendigkeit für
den validierten Zugriff fest; sie begründet für sich genommen weder exklusiven Zugriff
noch korrekte Ressourcenbereinigung. Siehe
**[Referenzen → Ressourcenlebensdauer](/de/docs/language/references#resource-lifetime)**
für die aktuellen Einschränkungen bei Lebensdauern.

## Rohe Zeiger {#raw-pointers}

```verum
*const T        // unveränderlicher roher Zeiger
*mut T          // veränderlicher roher Zeiger
*volatile T     // flüchtiges Lesen (MMIO)
*volatile mut T // flüchtiges Schreiben (MMIO)
```

Rohe Zeiger sind reine Adressen — ohne Größen-Metadaten, ohne Lebensdauer, ohne
Generationenprüfung. Sie interoperieren über `extern "C"`- und `ffi`-Blöcke mit C;
das Dereferenzieren erfordert `unsafe`.

Ein von einer Hilfsfunktion zurückgegebener Elementzeiger behält seine Position in
einem Array von Records bei. Bei einem Record `Reading` mit mehreren Feldern erreicht
das Lesen oder Schreiben eines Felds über `*mut Reading` genau dieses Feld des
ausgewählten Elements, und `*const Reading` erlaubt das Lesen der Felder.

In nativen macOS-Builds kann ein generisches `ptr_write` einen Record mit mehreren
Feldern teilweise uninitialisiert lassen, wenn sein Ziel aus `base.offset(i)` stammt.
Einzelne Feldzuweisungen auf dem allokierten Element initialisieren den Record
zuverlässig über beide Ausführungsstufen hinweg.

## Heap-Allokation {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // erhöht den atomaren Referenzzähler
```

- **`Heap<T>`** — eindeutige, besessene Heap-Allokation.
- **`Shared<T>`** — atomar referenzgezählte, durch CBGR verfolgte geteilte Allokation.

Sowohl `Heap<T>` als auch `Shared<T>` funktionieren sowohl im VBC-Interpreter als auch
bei nativer AOT-Ausführung.

## Drops und Destruktoren {#drops-and-destructors}

Das `Drop`-Protokoll definiert die Bereinigung für einen besessenen Wert:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

Die korrekte Eigentümerschaft an Ressourcen bestimmt, welcher Gültigkeitsbereich oder
konsumierende Aufruf für die Bereinigung verantwortlich ist. Das Kopieren eines Werts
oder die Übergabe eines Arguments als Wert begründet für sich genommen noch keinen
neuen Eigentümer mit einem unabhängigen Destruktor. Der Bytecode-Compiler unterstützt
explizite affine Rückgaben aus einem nachweislich direkten Lokalwert sowie aus
unterstützten frischen Aggregat-Konstruktoren. Eine Eigentumsübertragung in ein
Funktions- oder Methodenargument beweist nicht die Eigentümerschaft an deren Ergebnis:
Das Zurückgeben dieses Ergebnisses, auch innerhalb eines weiteren Konstruktors, wird
abgelehnt, solange der ressourcentragende Ergebnisproduzent nicht nachgewiesen ist.
Ein uneingeschränktes Ergebnis kann weiterhin zurückgegeben werden, während der
Aufrufer seine verbleibenden lokalen Variablen bereinigt. Verzögerte oder entweichende
Bereinigung schränkt diese Rückgabepfade ebenfalls ein. Allgemeine native Zerstörung
besessener Objekte unterliegt weiterhin den
**[Einschränkungen der Ressourcenlebensdauer](/de/docs/language/references#resource-lifetime)**.

## Move vs. Copy {#move-vs-copy}

Bei gewöhnlichen kopierbaren Werten lässt eine unterstützte Kopie aus einer benannten
Speicherstelle (Place) die Quelle verfügbar: `let b = a` gibt `b` einen eigenen
äußeren Wert. Ein frisches Temporary wird direkt ohne zusätzliche Kopie übertragen.
Diese Unterscheidung ist getrennt vom `Copy`-Protokoll sowie von `affine`- oder
`linear`-Ressourcenübertragungen; das Fehlen von `Copy` bedeutet nicht, dass jede
Zuweisung oder jedes Argument automatisch Eigentümerschaft verschiebt.

Die Zuweisung über eine veränderbare Referenz ersetzt den Wert im Slot des Aufrufers.
In `*slot = next` wird der Ersatz sichtbar, bevor der Destruktor des alten Eigentümers
läuft, und der neue Eigentümer wird zerstört, wenn seine eigene Lebensdauer endet.
Dies gilt auch, wenn eine andere Funktion die Referenz weiterleitet. Das Überschreiben
eines aktiven `linear`-Werts würde seine offene Verpflichtung verlieren, sodass der
Checker diese Zuweisung zurückweist — auch über ein Feld.

Ein explizites `.clone()` folgt dem Clone-Vertrag des gewählten Typs. Bei einem
gewöhnlichen Record ohne deklarierte `clone`-Methode prüft der Checker dessen
Feldtypen, bevor er der VM das Kopieren des äußeren Records erlaubt. Eine exklusive
Referenz, eine affine Ressource oder ein verschachtelter Record mit beschreibbarem
Speicher verhindert dieses implizite Klonen. Um einem verschachtelten Wert einen
eigenständigen Eigentümer zu geben, definieren Sie eine `clone`-Methode, die den
äußeren Wert konstruiert und seine besessenen Felder kopiert. Eine deklarierte Methode
mit veränderbarem Receiver erfordert exklusiven Zugriff. Feldweises Klonen bewahrt
weiterhin explizite Teilungsgrenzen: Das Klonen von `Shared<T>` behält dieselbe Zelle,
und das Kopieren einer Referenz behält denselben Referenten. Siehe
**[Derives → Clone](/de/docs/language/meta/derives#clone)** für die separaten Regeln
des Derive-Generators.

Synchrone Quellaufrufe mit vollständigen Parameterdeklarationen etablieren an der
Argumentgrenze einen Eigentümer. Kopierbare Stellen behalten durch eine deklarierte
Wertekopie den Eigentümer des Aufrufers bei; affine Werte übertragen Eigentümerschaft,
und frische Temporaries werden direkt übergeben. Sowohl unveränderliche als auch
veränderbare Wertparameter werden bei Rückkehr bereinigt. Ein zurückgegebener Parameter
behält seine Verpflichtung, während ein zurückgegebenes Feld oder Element kopiert wird,
bevor sein umschließender Parameter bereinigt wird. Referenzen und rohe Adressen
übertragen keine Eigentümerschaft an ihrem Referenten.

Der Interpreter kopiert Funktionen und leere Closures — einschließlich solcher in
Records und Varianten — erst nach Prüfung des tatsächlichen Produzenten, der
semantischen Signatur und des Live-Umgebungsnachweises; ein Funktionstyp allein reicht
nicht aus. Native lokale Kopien und Aufrufe erfordern ebenfalls den exakten
Produzenten mit leerer Umgebung; Register-Überschreibungen, Kontrollfluss-Joins und
dazwischenliegende Operationen, die diese Information ungültig machen, können sie nicht
wiederverwenden. Closure-Rümpfe deklarieren ihre Umgebung und Benutzerparameter
explizit, unabhängig von ihren generierten Namen.

**Implementierungsgrenzen:** Einige zur Laufzeit abgefangene Sammlungsargumente und
Wiederholungs-Initialisierungspfade verwenden noch ältere Kopierproduzenten. Das
Kopieren eines Callables innerhalb eines nativen Aggregats wird weiterhin nicht
unterstützt, da seine Nutzlast noch nicht den erforderlichen Produzentennachweis
mitführt. Eingefangene Callable-Umgebungen ohne nachgewiesenen
Eigentümer-Lebenszyklus werden beim Kopieren und bei der Bereinigung besessener
Parameter abgelehnt. Native Bereinigung von Callables erfordert weiterhin einen
Umgebungs-Eigentumsnachweis. Inkompatible Archiv-Aufrufkonventionen werden abgelehnt,
bevor der gewählte Rumpf ausgeführt wird; eine Deklaration allein zertifiziert keine
Bereinigung. Diese Grenzen qualifizieren nicht sämtliche Sammlungs-APIs,
Closure-Lebenszyklen oder native Zerstörungen.

Die Parameterbereinigung beweist zudem keine Referenzlebensdauern. Der Checker kann
eine Referenz auf einen Wertparameter akzeptieren, die in vom Aufrufer besessenem
Zustand gespeichert wird; dies verlängert die Lebensdauer des Parameters nicht. Eine
API, die Snapshot-Isolation zusichert, muss festlegen, wie Referenzen, geteilte
Handles und veränderbare verschachtelte Komponenten behandelt werden; weder ein
generisches `.clone()` noch eine erfolgreiche äußere Kopie begründet eine solche
Zusicherung.

Die vollständige Absenkungsspezifikation über VBC und LLVM finden Sie im
**[Value-Copy-Vertrag](/de/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
und im
**[Returned-Reference-Vertrag](/de/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**.

## Zusammenfassung {#summary}

| Konzept | Syntax | Eigentümerschaft / Laufzeitkosten |
|---------|--------|-----------------------------------|
| Gewöhnlicher Wert | `let b = a;` | Kopie nach Wert (eigenständiger besessener Speicher) |
| Affiner / linearer Typ | `type affine T`, `type linear T` | Compile-Time nur verschiebbar / muss konsumiert werden (`0 ns`) |
| Verwaltete Referenz (Stufe 0) | `&T`, `&mut T` | `< 15 ns` CBGR-Prüfungsziel (`0 ns` bei Beförderung) |
| Geprüfte Referenz (Stufe 1) | `&checked T`, `&checked mut T` | `0 ns` (vom Compiler als sicher bewiesen) |
| Unsichere Referenz (Stufe 2) | `&unsafe T`, `&unsafe mut T` | `0 ns` (manueller Beweis in `unsafe`) |
| Roher Zeiger | `*const T`, `*mut T` | `0 ns`, erfordert `unsafe` |
| Eindeutige Heap-Allokation | `Heap<T>` | 1 Heap-Allokation + CBGR-Header |
| Geteiltes Heap-Handle | `Shared<T>` | 1 Heap-Allokation + atomarer Referenzzähler |

## Allokations-Interna {#allocation-internals}

Das native Allokationsdesign nutzt einen **von mimalloc inspirierten Allokator** mit
drei hierarchischen Ebenen für `Heap<T>`, `Shared<T>` und Sammlungsspeicher.
Generierte AOT-Allokation folgt der
**[Architektur ohne libc](/de/docs/architecture/no-libc-architecture)** (direkte
OS-Syscalls unter Linux/FreeBSD, `libSystem` unter macOS, `kernel32`/`ntdll` unter
Windows). Der Host-Interpreter darf Host-Bibliotheken verwenden und bewahrt dabei
dieselbe Wert- und Lebensdauersemantik. Die folgende Struktur beschreibt das
Allokationsmodell und keine stabile Repräsentations-ABI.

### Dreistufige Hierarchie {#three-tier-hierarchy}

```text
Heap (thread-lokal)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — pro Thread, gespeichert in einem TLS-Kontext-Slot. Besitzt 73
  Page-Warteschlangen sowie ein Direktzugriffs-Array für Allokationen ≤ 1 KiB. Kein
  Lock auf dem Fast Path.
- **Segment** — ein 32-MiB-Chunk, hinterlegt durch ein einzelnes `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Verfolgt, welche seiner
  512 × 64-KiB-Slices festgeschrieben (committed) sind und welche zur Bereinigung
  vorgesehen sind.
- **Page** — eine einzelne Größenklasse pro Page. Drei Freilisten: thread-lokal
  (`free`), verzögert-lokal (`local_free`) und thread-übergreifend (`xthread_free`,
  atomar).

### 73 Größenklassen (4 Sub-Bins pro Oktave) {#73-size-classes-12-5-spacing}

| Bereich          | Klassen | Abstand |
|------------------|---------|---------|
| 8 – 64 B         | 8       | exakte 8-Byte-Bins |
| 80 – 1 024 B     | 16      | logarithmisch, 4 Bins pro Oktave |
| 1 280 B – 64 KiB | 24      | logarithmisch, 4 Bins pro Oktave |
| 80 KiB – 4 MiB   | 24      | logarithmisch, 4 Bins pro Oktave |
| 5 MiB            | 1       | oberster regulärer Bin (`5 242 880` B) |
| > 5 MiB          | —       | `huge`-Bin — dediziertes Segment |

Allokationsklassen:

| Klasse | Größe     | Page-Größe |
|--------|-----------|------------|
| small  | ≤ 8 KiB   | 64 KiB |
| medium | ≤ 64 KiB  | 512 KiB |
| large  | ≤ 5 MiB   | dediziert |
| huge   | > 5 MiB   | dediziertes Segment |

### Fast Path (~7 Instruktionen) {#fast-path-7-instructions}

Bei einer kleinen Allokation lautet die Sequenz: `CURRENT_HEAP` aus dem TLS laden,
das Direktzugriffs-Array nach Wortgröße indizieren, den Kopf der thread-lokalen
Freiliste entnehmen und `used` erhöhen. Keine Atomics, keine Locks, keine Syscalls.

### Thread-übergreifende Freigaben {#cross-thread-frees}

Die Freigabe eines Blocks, dessen besitzender Thread nicht der aktuelle ist, schiebt
den Block mit einem einzigen CAS auf `page.xthread_free`. Der besitzende Thread
leert diese Liste verzögert beim nächsten Mal, wenn er aus dieser Page allokiert. Das
hält Freigabepfade symmetrisch, ohne bei jeder Freigabe eine Cache-Zeile hin- und
herzuschieben.

### Segment-Aufgabe {#segment-abandonment}

Wenn ein Thread beendet wird, werden seine Segmente **aufgegeben** statt sofort
freigegeben — ihre `thread_id` wird auf 0 gesetzt. Ein anderer Thread, der einen
Block in ein aufgegebenes Segment freigibt, kann per CAS die Eigentümerschaft
übernehmen und die aktiven Pages des Segments in seinen eigenen Heap zurückholen.

### Verzögerte Bereinigung {#lazy-purging}

Wenn sich eine Page leert, werden ihre Slices mit einem Zeitstempel in eine
`purge_mask` aufgenommen. Ein Bereinigungsdurchlauf setzt `madvise(MADV_FREE)` (Linux),
`MADV_FREE` (macOS) oder `VirtualFree(MEM_DECOMMIT)` (Windows) ab, sobald das
10-ms-Kulanzfenster verstrichen ist, sodass der Working-Set-Speicher bei
vorübergehenden Allokationsspitzen resident bleibt.

### CBGR-Integration {#cbgr-integration}

Eine Allokation liefert ein Tripel `(ptr, generation, epoch)`:

- **`ptr`** identifiziert den Slot,
- **`generation`** ist die Basisgeneration der Page plus der Generationszähler des
  Blocks,
- **`epoch`** ist die Epoche, die bei der Initialisierung der Page gespeichert wird
  (eine dedizierte `huge`-Allokation nutzt Generation und Epoche in ihrem
  Segment-Header).

Eine `ThinRef<T>` speichert `(ptr, generation, epoch_caps)` in 16 Byte (`FatRef<T>`
umfasst 32 Byte für Typen ohne feste Größe und innere Referenzen). Bei der
Dereferenzierung lädt der Validierungspfad das kombinierte `generation`- und
`epoch`-Wort des Allokations-Headers atomar und löst einen Trap aus, falls eines von
beiden fortgeschritten ist. Das Freigeben eines Blocks erhöht seine Slot-Generation,
sodass jede noch ausstehende Referenz bei ihrer nächsten Dereferenzierung die
Abweichung erkennt.

### Leistungsziele {#performance-targets}

| Operation                         | Zielbudget |
|-----------------------------------|------------|
| Kleine Allokation, Hot Path       | `< 20 ns` |
| Kleine Allokation, kalt (neue Page) | `< 100 ns` |
| Große Allokation                  | `< 5 µs` |
| Thread-lokale Freigabe            | `< 15 ns` |
| Thread-übergreifende Freigabe     | `< 50 ns` |
| CBGR-Deref-Validierung            | `< 15 ns` (`0 ns` bei Beförderung zu `&checked T`) |
| Speicher-Overhead                 | `< 5 %` |

Skalierbarkeit: Thread-lokale Fast Paths laufen bis ~32 Kerne ohne Contention; darüber
hinaus dominiert die Rückgewinnung aufgegebener Segmente.

## Siehe auch {#see-also}

- **[Mentales Modell & Rosetta-Stein](/de/docs/getting-started/mental-model)** — Kopie-nach-Wert-Standard und dreistufige Referenzen auf einen Blick.
- **[Referenzen](/de/docs/language/references)** und **[CBGR](/de/docs/language/cbgr)** — nutzerorientierte Leitfäden zu Referenzen und CBGR.
- **[Linearität](/de/docs/language/linearity)** — substrukturelle Ressourcentypen `affine` und `linear`.
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals)** — Header, Capability-Bits, Escape-Analyse-Durchläufe und VBC-Opcodes.
- **[Intrinsic-, Value-Copy- & ABI-Verträge](/de/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** — VBC/LLVM-Verträge für Value-Copy und zurückgegebene Referenzen.
- **[Laufzeitstufen → Speicherkosten](/de/docs/architecture/runtime-tiers#memory-costs-across-tiers)** — Kostenbilanz des Allokators über alle Laufzeitstufen hinweg.
