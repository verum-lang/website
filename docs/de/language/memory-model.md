---
sidebar_position: 10
title: Speichermodell
description: "Verum-Dokumentation: Speichermodell."
locale: "de"
canonicalId: "language/memory-model"
canonicalSha256: "c79ca7129b4f8088"
slug: "/de/docs/language/memory-model"
---

# Speichermodell {#memory-model}

Verums Speichermodell ist um eine einzige Frage herum entworfen: **Wie erreicht
man garantierte Speichersicherheit ohne Lebensdauer-Akrobatik?**

Die Antwort besteht aus drei Teilen:

1. Einem **dreistufigen Referenzmodell**, mit dem Sie den Kompromiss zwischen
   Sicherheit und Leistung pro Referenz wählen können.
2. **CBGR** — Capability-basierten Generationenreferenzen — einer schnellen
   Laufzeitprüfung, die Use-after-free verhindert. Gemessen mit
   **1,2–1,7 ns** im Benchmark `production_targets`, deutlich unter dem
   Entwurfsziel von ≤ 15 ns.
3. **Escape-Analyse**, die CBGR-Referenzen automatisch zu kostenfreien
   geprüften Referenzen heraufstuft, sobald sie beweisen kann, dass die Prüfung
   unnötig ist.

## Eigentümerschaft und Werte {#ownership-and-values}

Das Kopieren eines Werts, das Ausleihen und die Übertragung einer Ressource
haben unterschiedliche Verträge. `Heap<T>` deklariert die alleinige
Eigentümerschaft an einer Allokation; `Shared<T>` stellt mehrere
eigentumsführende Handles auf dieselbe Allokation bereit. Eine Referenz leiht
den Zugriff lediglich aus und wird beim Kopieren nicht zum Eigentümer.

### Kopiertiefe {#copy-depth}

Der [Vertrag zum Kopieren von Werten](https://github.com/verum-lang/verum/blob/main/docs/architecture/value-copy-contract.md)
folgt der deklarierten Eigentümerschaft. Eine unterstützte typisierte Kopie
dupliziert eigene Komponenten und bewahrt zugleich explizites Ausleihen und
Teilen.

| Zu kopierender Wert | Vertrag zur Kopiertiefe |
|---|---|
| Skalar oder unveränderlicher Text | Wert beibehalten. |
| Record, Variante oder Tupel | Eigenständiger Speicher, wobei eigene Felder gemäß ihrer Deklaration kopiert werden. |
| Festes Array | Eigenständige Elemente, jeweils gemäß ihrem deklarierten Typ kopiert. |
| Unterstützter Collection-Speicher | Eigenständiger Backing-Speicher mit Kopien initialisierter eigener Elemente. |
| Referenz | Eine weitere Referenz auf denselben Referenten; das Kopieren verlängert nicht die Lebensdauer des Referenten. |
| `Shared<T>` | Ein weiteres eigentumsführendes Handle auf dieselbe Allokation mit Erhöhung des starken Referenzzählers. |

Ein kopierter Record besitzt beispielsweise seinen verschachtelten Record
eigenständig:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() -> Int {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    copied.leaf.value // 73
}
```

Ein eigenes Feld, das als `P.Output` deklariert ist, übernimmt seine Kopier-
und Bereinigungsregeln aus der für `P` gewählten Implementierung. Wenn `Output`
ein Record ist, erhalten seine Felder beim Kopieren des umschließenden Werts
eigenständigen Speicher. Ist `Output` affin, erfordert auch der umschließende
Wert eine Übertragung (Transfer). Fehlende oder mehrdeutige Informationen zu
assoziierten Typen verhindern, dass die Laufzeit eine Kopie autorisiert.

Ein Referenzfeld oder ein geteiltes Handle behält seine explizite
Teilungsgrenze bei. Das Kopieren eines beliebigen Objektgraphen erzeugt daher
keinen tief isolierten Snapshot. Die Laufzeit weist Zyklen durch eigenen
Speicher zurück und erzwingt Arbeits- und Allokationsgrenzen. Sie traversiert
keine beliebigen Rohzeiger und akzeptiert fehlende Eigentümerschaftsdeklarationen
nicht stillschweigend.

Die Ressourcenverwendung folgt der [affinen oder linearen Disziplin](/de/docs/language/linearity)
des jeweiligen Typs. Diese Regeln autorisieren weder das Duplizieren einer
exklusiven Ressource noch das Erzeugen einer zweiten Destruktionspflicht.
Unterstützte Quellgrenzen und verbleibende Einschränkungen sind
[unten](#move-vs-copy) beschrieben.

## Referenzen: die drei Stufen {#references-the-three-tiers}

### `&T` — verwaltet (Standard) {#t-managed-default}

```verum
fn process(x: &User) { ... }
```

- **Was es ist**: eine CBGR-geprüfte Referenz.
- **Größe**: 16 Byte (`ThinRef`) für Typen bekannter Größe, 32 Byte (`FatRef`) für Typen unbekannter Größe.
- **Laufzeitkosten**: eine Generationsprüfung pro Dereferenzierung — **1,2–1,7 ns**
  in `cargo bench -p verum_cbgr --bench production_targets`, gegenüber einem
  Entwurfsziel von ≤ 15 ns.
- **Sicherheit**: Use-after-free und Double-free werden zur Laufzeit erkannt.

Dies ist der Standard. Verwenden Sie ihn, sofern Sie keinen Grund dagegen haben.

### `&checked T` — vom Compiler verifiziert, null Kosten {#checked-t-compiler-verified-zero-cost}

```verum
fn process(x: &checked User) { ... }
```

- **Was es ist**: der Compiler hat bewiesen, dass diese Referenz nicht baumeln (dangling) kann.
- **Größe**: 8 Byte (Rohzeiger).
- **Laufzeitkosten**: null.
- **Wie Sie sie erhalten**: Die Escape-Analyse stuft `&T` automatisch zu
  `&checked T` hoch, wo sie Sicherheit beweisen kann. Sie können `&checked`
  auch explizit anfordern; in diesem Fall _muss_ der Compiler den Beweis
  führen oder den Code ablehnen.

### `&unsafe T` — ungeprüft, null Kosten {#unsafe-t-unchecked-zero-cost}

```verum
fn process(x: &unsafe User) { ... }
```

- **Was es ist**: eine Referenz, deren Sicherheit Sie selbst zusichern.
- **Größe**: 8 Byte.
- **Laufzeitkosten**: null.
- **Sicherheit**: keine — Sie behaupten, dass die Referenz lebendig ist.

Wird für FFI, manuelle Speicherverwaltung und leistungskritischen Code
verwendet, bei dem der Compiler das von Ihnen Gewusste nicht beweisen kann.
Erfordert zum Dereferenzieren einen `unsafe`-Block.

### Auswahl {#choosing}

```
standardmäßig sicher:    &T verwenden
leistungskritisch:       &T verwenden, Escape-Analyse zu &checked hochstufen lassen
FFI / Rohzeiger:         &unsafe T verwenden, mit einem Kommentar begründen
```

## Veränderbarkeit {#mutability}

Referenzen sind standardmäßig unveränderlich. Veränderliche Varianten:

```verum
&mut T            // veränderliche verwaltete Referenz
&checked mut T    // veränderliche geprüfte Referenz
&unsafe mut T     // veränderliche ungeprüfte Referenz
```

**Aliasing-Regeln**:
- Mehrere `&T` dürfen koexistieren — Lesezugriffe sind frei teilbar.
- Ein `&mut T` ist exklusiv — solange es existiert, darf keine andere Referenz
  auf denselben Wert existieren.

Dies sind Aliasing-Anforderungen. Eine Generationsprüfung belegt die Lebendigkeit
für den Zugriff, den sie validiert; sie belegt für sich genommen noch keinen
exklusiven Zugriff und keine korrekte Ressourcenbereinigung. Siehe
[Referenzen](/de/docs/language/references#resource-lifetime) für die aktuellen
Lebensdauer-Einschränkungen.

## Rohzeiger {#raw-pointers}

```verum
*const T        // unveränderlicher Rohzeiger
*mut T          // veränderlicher Rohzeiger
*volatile T     // flüchtiger Lesezugriff (volatile read)
*volatile mut T // flüchtiger Schreibzugriff (volatile write)
```

Rohzeiger sind reine Adressen — ohne Größe, ohne Lebensdauer, ohne Generation.
Sie interoperieren über `extern "C"` mit C. Das Dereferenzieren erfordert
`unsafe`.

Ein von einer Hilfsfunktion zurückgegebener Elementzeiger behält seine Position
in einem Array von Records. Bei einem dreifeldrigen Record `Reading` erreicht
das Lesen oder Schreiben eines Felds über `*mut Reading` genau dieses Feld des
ausgewählten Elements. Ein Zeiger vom Typ `*const Reading` erlaubt das Lesen der
Felder.

Auf nativen macOS-Builds kann der generische `ptr_write`-Aufruf einen
mehrfeldrigen Record unvollständig initialisiert zurücklassen, wenn sein Ziel
aus `base.offset(i)` stammt. Einzelne Feldzuweisungen auf dem allokierten
Element initialisieren den Record in beiden Ausführungsstufen.

## Heap-Allokation {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // erhöht den Referenzzähler
```

- `Heap<T>` — eindeutige, eigene Heap-Allokation.
- `Shared<T>` — atomar referenzgezählt, CBGR-verfolgt.

:::note{title="Status (0.1.0)"}

Die Laufzeitkonstruktion von `Shared<T>` funktioniert sowohl im
Stufe-0-Interpreter als auch in AOT, einschließlich `Shared<Int>.new(42)`,
`Shared<Bool>.new(true)` und `Shared<Text>.new("hello")`. Der frühere
Interpreter-Bootstrap-Absturz ging auf zwei sich überlagernde Codegen-Fehler
zurück (TypeExpr-Layout-Eigenschaft + statischer Methodendispatch auf
`Foo<T>.method(...)`-Empfängern) und ist behoben.

:::

## Drops und Destruktoren {#drops-and-destructors}

Das `Drop`-Protokoll definiert die Bereinigung für einen eigenen Wert:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

Eine korrekte Ressourceneigentümerschaft muss bestimmen, welcher Gültigkeitsbereich
oder welcher verbrauchende Aufruf für die Bereinigung verantwortlich ist. Das
Kopieren eines Werts oder die Übergabe eines Arguments als Wert (*by value*)
begründet für sich genommen noch keinen neuen Eigentümer mit eigenständigem
Destruktor. Der Bytecode-Compiler unterstützt explizite affine Rückgaben aus
einer nachgewiesenen direkten lokalen Variable sowie aus unterstützten frischen
Aggregat-Konstruktoren. Eine Eigentümerschaftsübertragung in ein Funktions- oder
Methodenargument beweist noch nicht die Eigentümerschaft an dessen Ergebnis:
Die Rückgabe dieses Ergebnisses, auch innerhalb eines weiteren Konstruktors,
wird abgelehnt, solange der ressourcentragende Ergebnisproduzent nicht
nachgewiesen ist. Ein unbeschränktes Ergebnis kann weiterhin zurückgegeben
werden, während der Aufrufer seine verbleibenden lokalen Variablen bereinigt.
Verzögerte oder entweichende Bereinigung schränkt diese Rückgabepfade ebenfalls
ein. Die allgemeine native Destruktion eigener Objekte unterliegt weiterhin den
[Einschränkungen der Ressourcenlebensdauer](/de/docs/language/references#resource-lifetime).

## Move vs. Copy {#move-vs-copy}

Bei gewöhnlichen kopierbaren Werten lässt eine unterstützte Kopie aus einer
benannten Speicherstelle (*place*) die Quelle weiterhin verfügbar: `let b = a`
gibt `b` seinen eigenen äußeren Wert. Ein temporärer Wert kann direkt ohne
zusätzliche Kopie verwendet werden. Diese Unterscheidung ist getrennt vom
`Copy`-Protokoll sowie von der affinen oder linearen Ressourcenübertragung; das
Fehlen von `Copy` bedeutet nicht, dass jede Zuweisung oder jedes Argument
automatisch die Eigentümerschaft verschiebt.

Die Zuweisung über eine veränderliche Referenz ersetzt den Wert im Slot des
Aufrufers. Bei `*slot = next` wird die Ersetzung sichtbar, bevor der Destruktor
des alten Eigentümers läuft. Der neue Eigentümer wird zerstört, wenn seine
eigene Lebensdauer endet. Dies gilt auch, wenn eine andere Funktion die Referenz
weiterreicht. Das Überschreiben eines lebendigen linearen Werts würde seine
ausstehende Verpflichtung verlieren, sodass der Checker diese Zuweisung —
einschließlich über ein Feld — ablehnt.

Ein explizites `.clone()` folgt dem Clone-Vertrag des gewählten Typs. Bei einem
gewöhnlichen Record ohne deklarierte Clone-Methode prüft der Checker die
Feldtypen, bevor er der VM erlaubt, den äußeren Record zu kopieren. Eine
exklusive Referenz, eine affine Ressource oder ein verschachtelter Record mit
beschreibbarem Speicher verhindert dieses implizite Klonen. Um einem
verschachtelten Wert einen eigenständigen Eigentümer zu geben, definieren Sie
eine Clone-Methode, die den äußeren Wert konstruiert und seine eigenen Felder
kopiert. Eine deklarierte Methode mit veränderlichem Empfänger erfordert
exklusiven Zugriff. Das feldweise Klonen bewahrt weiterhin jedes durch diese
Felder festgelegte Teilen: Ein `Shared<T>`-Klon behält dieselbe Zelle bei, und
eine kopierte Referenz behält denselben Referenten bei. Siehe
[Derives](/de/docs/language/meta/derives#clone) für den gesonderten
Generatorstatus und die Semantik.

Synchrone Quellaufrufe mit vollständigen Parameterdeklarationen begründen an
der Argumentgrenze einen Eigentümer. Kopierbare Speicherstellen behalten den
Eigentümer ihres Aufrufers über eine deklarierte Wertekopie bei; affine Werte
übertragen die Eigentümerschaft, und frische temporäre Werte werden direkt
übergeben. Sowohl unveränderliche als auch veränderliche Wertparameter werden
bei der Rückkehr bereinigt. Ein zurückgegebener Parameter behält seine
Verpflichtung, während ein zurückgegebenes Feld oder Element kopiert wird,
bevor sein umschließender Parameter bereinigt wird. Referenzen und Rohadressen
übertragen keine Eigentümerschaft an ihrem Referenten.

Der Interpreter kopiert Funktionen und leere Closures, einschließlich solcher,
die in Records und Varianten gespeichert sind, erst nach Prüfung des
tatsächlichen Produzenten, der semantischen Signatur und des Nachweises einer
lebendigen Umgebung (*live environment receipt*). Ein Funktionstyp allein
reicht nicht aus. Native lokale Kopien und Aufrufe erfordern ebenfalls den
exakten Produzenten einer leeren Umgebung; Registerüberschreibungen,
Kontrollflusszusammenführungen und dazwischenliegende Operationen, die diese
Information ungültig machen, können sie nicht wiederverwenden. Closure-Rümpfe
deklarieren ihre Umgebung und Benutzerparameter explizit, unabhängig von ihren
generierten Namen.

**Implementierungsgrenzen:** Einige zur Laufzeit abgefangene
Collection-Argumente und wiederholte Initialisierungspfade verwenden noch ältere
Kopierproduzenten. Das Kopieren eines aufrufbaren Werts innerhalb eines nativen
Aggregats wird weiterhin nicht unterstützt, da seine Payload den erforderlichen
Produzentennachweis noch nicht bewahrt. Erfasste aufrufbare Umgebungen ohne
bewiesenen Eigentümerschaftslebenszyklus werden beim Kopieren und bei der
Bereinigung eigener Parameter abgelehnt. Die native Bereinigung aufrufbarer
Werte erfordert weiterhin einen Eigentümerschaftsnachweis der Umgebung.
Inkompatible Archiv-Aufrufkonventionen werden abgelehnt, bevor der gewählte
Rumpf ausgeführt wird; eine Deklaration allein zertifiziert keine Bereinigung.
Diese Grenzen qualifizieren nicht alle Collection-APIs, Closure-Lebenszyklen
oder native Destruktionen.

Die Parameterbereinigung beweist außerdem keine Referenzlebensdauern. Der
Checker kann eine Referenz auf einen By-Value-Parameter akzeptieren, der in
Zustand im Besitz des Aufrufers gespeichert ist; dies verlängert die Lebensdauer
des Parameters nicht. Eine API, die Snapshot-Isolation verspricht, muss
angeben, wie Referenzen, geteilte Handles und veränderliche verschachtelte
Komponenten behandelt werden; weder ein generisches `.clone()` noch eine
erfolgreiche äußere Kopie begründen dieses Versprechen.

## Zusammenfassung {#summary}

| Konzept | Syntax | Kosten |
|---------|--------|--------|
| Verwaltete Referenz | `&T` | 1,2–1,7 ns CBGR-Prüfung (Ziel ≤ 15 ns) |
| Geprüfte Referenz | `&checked T` | 0 ns |
| Ungeprüfte Referenz | `&unsafe T` | 0 ns |
| Veränderliche Varianten | `&mut T`, `&checked mut T`, ... | wie oben |
| Rohzeiger | `*const T`, `*mut T` | 0 ns, erfordert `unsafe` |
| Heap | `Heap<T>` | 1 Allokation, CBGR-Header |
| Shared | `Shared<T>` | 1 Allokation, atomarer Referenzzähler |

## Allokationsinterna {#allocation-internals}

Das native Allokationsdesign verwendet einen **von mimalloc inspirierten
Allokator** mit drei hierarchischen Ebenen für `Heap<T>`, `Shared<T>` und
Collection-Backing-Speicher. Generierte AOT-Allokation muss dem
[Zero-libc-Vertrag](/de/docs/architecture/no-libc-architecture) folgen, der
weiterhin die Prüfung der vollständigen nativen ausführbaren Datei erfordert.
Der Host-Interpreter darf Host-Bibliotheken verwenden und dabei dieselbe
Wert- und Lebensdauersemantik wahren. Die folgende Struktur beschreibt das
Allokationsmodell und kein stabiles Repräsentations-ABI.

### Dreistufige Hierarchie {#three-tier-hierarchy}

```
Heap (thread-lokal)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — pro Thread, in einem TLS-Kontext-Slot gespeichert. Besitzt 73
  Page-Warteschlangen sowie ein Direktzugriffs-Array für Allokationen ≤ 1 KiB.
  Kein Lock auf dem Fast Path.
- **Segment** — ein 32-MiB-Chunk, unterlegt durch ein einzelnes `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Verfolgt, welche
  seiner 512 × 64-KiB-Slices committed und welche zum Zurückgeben (Purging)
  vorgesehen sind.
- **Page** — eine einzelne Größenklasse pro Page. Drei Freilisten:
  thread-lokal (`free`), verzögert lokal (`local_free`) und
  thread-übergreifend (`xthread_free`, atomar).

### 73 Größenklassen (12,5 % Abstufung) {#73-size-classes-12-5-spacing}

| Bereich          | Klassen | Abstufung |
|------------------|---------|-----------|
| 8 – 64 B         | 8       | exakte 8-Byte-Bins |
| 80 – 1 024 B     | 16      | logarithmisch, 12,5 % |
| 1 280 B – 64 KiB | 32      | logarithmisch |
| 80 KiB – 4 MiB   | 16      | logarithmisch |
| > 5 MiB          | 1       | `huge`-Bin — dediziertes Segment |

Allokationsklassen:

| Klasse | Größe       | Page-Größe |
|--------|-------------|------------|
| small  | ≤ 8 KiB     | 64 KiB     |
| medium | ≤ 64 KiB    | 512 KiB    |
| large  | ≤ 16 MiB    | dediziert  |
| huge   | > 16 MiB    | dediziertes Segment |

### Fast Path (~7 Instruktionen) {#fast-path-7-instructions}

Für eine kleine Allokation lautet die Sequenz: `CURRENT_HEAP` aus TLS laden,
das Direktzugriffs-Array nach Wortgröße indizieren, den Kopf der
thread-lokalen Freiliste entnehmen, `used` erhöhen. Keine Atomics, keine Locks,
keine Syscalls.

### Thread-übergreifende Freigaben {#cross-thread-frees}

Das Freigeben eines Blocks, dessen besitzender Thread nicht der aktuelle ist,
schiebt den Block mit einem einzigen CAS auf `page.xthread_free`. Der
besitzende Thread leert diese Liste verzögert beim nächsten Mal, wenn er aus
dieser Page allokiert. Dies hält Freigabepfade symmetrisch, ohne bei jeder
Freigabe eine Cache-Line springen zu lassen.

### Segment-Aufgabe {#segment-abandonment}

Wenn ein Thread beendet wird, werden seine Segmente **aufgegeben**, statt
freigegeben zu werden — ihre `thread_id` wird auf 0 gesetzt. Ein anderer
Thread, der einen Block in ein aufgegebenes Segment freigibt, kann die
Eigentümerschaft per CAS beanspruchen und die lebendigen Pages des Segments in
seinen eigenen Heap übernehmen.

### Verzögertes Zurückgeben (Lazy Purging) {#lazy-purging}

Wenn sich eine Page leert, werden ihre Slices mit einem Zeitstempel in eine
`purge_mask` eingetragen. Ein Purge-Durchlauf setzt `madvise(MADV_FREE)`
(Linux), `MADV_FREE` (macOS) oder `VirtualFree(MEM_DECOMMIT)` (Windows) ab,
sobald das 10-ms-Kulanzfenster verstrichen ist. Dadurch bleibt Working-Set-Speicher
über kurzzeitige Allokationsspitzen hinweg im RAM.

### CBGR-Integration {#cbgr-integration}

Eine Allokation gibt ein Tripel `(ptr, generation, epoch)` zurück:

- der **ptr** identifiziert den Slot,
- die **generation** ist die Basisgeneration der Page plus das Generationsbyte des Blocks,
- die **epoch** ist der Wert, der bei der Initialisierung der Page gespeichert wurde. Eine dedizierte Huge-Allokation verwendet Generation und Epoche in ihrem Segment-Header.

Eine `ThinRef<T>` speichert `(ptr, generation, epoch_caps)` in 16 Byte; beim
Dereferenzieren liest sie die drei Atomics erneut und schlägt fehl, falls sich
einer davon weiterentwickelt hat. Das Freigeben eines Blocks erhöht die
Slot-Generation, sodass jede ausstehende Referenz darauf bei der nächsten
Dereferenzierung die Abweichung erkennt.

### Leistungsziele {#performance-targets}

| Operation                       | Ziel |
|---------------------------------|------|
| small alloc, hot path           | < 20 ns |
| small alloc, cold (neue Page)   | < 100 ns |
| large alloc                     | < 5 µs |
| thread-local free               | < 15 ns |
| cross-thread free               | < 50 ns |
| CBGR-Deref-Validierung          | < 5 ns |
| Speicher-Overhead               | < 5 % |

Skalierbarkeit: thread-lokale Fast Paths ohne Konkurrenz bis zu ~32 Kernen;
darüber hinaus dominiert die Rückgewinnung aufgegebener Segmente.

Zu den Interna von CBGR siehe **[CBGR](/de/docs/language/cbgr)** und
**[CBGR-Interna](/de/docs/architecture/cbgr-internals)**. Zur
allokatorseitigen Kostenrechnung über Laufzeitstufen hinweg siehe
**[Laufzeitstufen → Speicherkosten](/de/docs/architecture/runtime-tiers#memory-costs-across-tiers)**.
