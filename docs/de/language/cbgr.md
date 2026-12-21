---
sidebar_position: 12
title: CBGR
description: "Verum-Dokumentation: CBGR."
locale: "de"
canonicalId: "language/cbgr"
canonicalSha256: "4045b81ce4a3b72c"
slug: "/de/docs/language/cbgr"
---

# CBGR — Capability-basierte Generationenreferenzen {#cbgr-capability-based-generational-references}

**CBGR** (Capability-basierte Generationenreferenzen) ist Verums
standardmäßiger Speichersicherheitsmechanismus für `&T`-Referenzen.
Er erkennt Use-after-free und Double-free zur Laufzeit mit einem
Overhead von etwa **15 Nanosekunden** pro Dereferenzierung — schneller
als ein `malloc`, langsamer als ein Registerzugriff.

Diese Seite erläutert die Grundidee. Details zu den Datenstrukturen
finden Sie unter **[CBGR-Interna](/de/docs/architecture/cbgr-internals)**.

## Welches Problem löst CBGR? {#the-problem}

Manuelle Speicherverwaltung stürzt ab, wenn Sie einen Zeiger
dereferenzieren, nachdem sein Objekt freigegeben wurde. Garbage
Collection löst dies, indem sie die Freigabe verweigert, solange noch
jemand das Objekt erreichen kann; der Preis dafür sind Latenzspitzen
und Kontrollverlust.

Verum möchte die Kontrolle _und_ die Sicherheit. CBGR ist der Kompromiss.

## Die Idee in einem Absatz {#the-idea-in-one-paragraph}

Jede Heap-Allokation trägt einen kleinen **Header** mit einem
**Generationenzähler**. Jede Referenz enthält eine Kopie der
Generation, gegen die sie ausgestellt wurde. Beim Dereferenzieren
vergleicht die Laufzeitumgebung beide Werte. Stimmen sie überein,
handelt es sich noch um dasselbe Objekt, auf das Sie eine Referenz
erhalten haben, und der Zugriff wird fortgesetzt. Unterscheiden sie
sich, wurde das Objekt freigegeben (oder widerrufen) und der Zugriff
wird zurückgewiesen.

## Wie eine Referenz aussieht {#what-a-reference-looks-like}

**`ThinRef<T>` — 16 Bytes:**

| Offset | Größe | Feld            | Zweck                                       |
|-------:|------:|-----------------|---------------------------------------------|
|      0 | 8 B   | `pointer`       | Objektadresse                               |
|      8 | 4 B   | `generation`    | Zähler bei Ausstellung                      |
|     12 | 4 B   | `epoch / caps`  | Scope-Epoche + Capability-Bitvektor         |

Für Typen ohne feste Größe, Slices, Protokollobjekte und innere
Referenzen verwendet die Laufzeitumgebung `FatRef<T>` — insgesamt
32 Bytes. Sie legt drei Felder über ein `ThinRef`: ein
8-Byte-Metadatenwort (Länge bei Slices, Vtable-Zeiger bei `dyn`),
einen 4-Byte-Offset (für innere Referenzen) und ein
4-Byte-Reserviert-Feld für Ausrichtung und zukünftige Nutzung.

## Wie ein Header aussieht {#what-a-header-looks-like}

**`AllocationHeader` — 32 Bytes, Cache-Line-ausgerichtet (32-Byte), unmittelbar vor der Objektnutzlast platziert:**

| Offset | Größe | Feld            | Zweck                                       |
|-------:|------:|-----------------|---------------------------------------------|
|      0 | `u32` | `size`          | Nutzlastgröße in Bytes                      |
|      4 | `u32` | `align`         | Ausrichtung der Nutzlast                    |
|      8 | `u32` | `generation`    | bei Freigabe/Widerruf erhöht                |
|     12 | `u16` | `epoch`         | Scope-Epoche                                |
|     14 | `u16` | `capabilities`  | Capability-Bits                             |
|     16 | `u32` | `type_id`       | Laufzeit-Typkennung                         |
|     20 | `u32` | `flags`         | Mark-/Pin-/Frozen-Bits                      |
|     24 | `u64` | `reserved`      | für zukünftige Nutzung reserviert           |

`generation` (u32) und `epoch` (u16) sind so angeordnet, dass sie auf
dem schnellen Pfad in ein einziges atomares 64-Bit-Load passen; die
Freigabe eines Objekts inkrementiert dieses Wort mit `Release`-Semantik,
und jeder Leser führt vor dem Vergleich ein `Acquire`-Load aus. Siehe
**[Architektur → CBGR-Interna](/de/docs/architecture/cbgr-internals#allocationheader)**
für das genaue Bitlayout.

## Wie CBGR beim Dereferenzieren die Generation prüft {#the-check}

```
fn deref(r: ThinRef<T>) -> &T {
    let hdr = header_of(r.pointer);
    if hdr.generation != r.generation {
        panic_use_after_free();
    }
    unsafe { &*r.pointer }
}
```

Drei Loads, ein Vergleich, ein bedingter Sprung. Auf dem Benchmark
`production_targets` (x86_64, Release-Build) misst dies **1,2–1,7 ns** —
deutlich unter dem Entwurfsziel von ≤ 15 ns, das in der eigenen
[`CLAUDE.md`](https://github.com/verum-lang/verum/blob/main/CLAUDE.md)
des Projekts (Dreistufiges Referenzmodell) festgelegt ist. Der
Mechanismus selbst ist unter
[Architektur → CBGR-Interna](../architecture/cbgr-internals.md) beschrieben.

Im nativen Ebene-1-AOT prüfen Laufzeitvalidierung (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) und
Widerruf (`verum_cbgr_invalidate`) die Zugehörigkeit zu aktiven Allokationen
unter der Bucket-Sperre der Allokationsregistrierung, bevor Generations-,
Epochen- oder Capability-Felder gelesen werden. Dies verhindert Fehler bei
nicht gemappten oder freigegebenen Allokationen (einschließlich großer vom
Betriebssystem entmappter Seiten) und eliminiert nebenläufige
Rückzugs-TOCTOU-Races ohne Signalmaskierung oder ungeprüfte Header-Lesevorgänge
nach der Validierung.

Die geprüfte Dereferenzierung über `ThinRef<T>.try_deref` oder `deref_thin`
gibt einen bereichsgebundenen `affine`-Guard `ThinRefGuard<T>` zurück
(`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` und `Drop`). Nach dem
Ablehnen von Nullzeigern und fehlender Leseberechtigung veröffentlicht sie
einen Hazard-Pointer mit `SeqCst`-Ordnung, bevor auf allen Ausführungsstufen
einschließlich AOT (ohne reine Null-Prüfungs-Abkürzung) die vollständige
Generations- und Epochenvalidierung läuft, und hält den Hazard-Slot über alle
Lesevorgänge bis zum Drop fest, wodurch abgeleitete Ausleihen statisch an den
Gültigkeitsbereich des Guards gebunden werden. `Heap<T>.drop` und `cbgr_dealloc`
widerrufen die Generation sofort und schieben Nutzlastzerstörung sowie
physische Freigabe auf, bis aktive Hazard-Guards freigegeben sind, mit
deterministischer Rückforderung beim Drop des letzten schützenden Guards.

## Warum nicht einfach eine Bereichsprüfung? {#why-not-just-bounds-check}

Eine Bereichsprüfung (Bounds Check) verhindert Indizierung außerhalb
gültiger Grenzen; gegen veraltete Zeiger nach einer Freigabe richtet
sie nichts aus. Umgekehrt verhindert CBGR den Zugriff über veraltete
Zeiger, führt aber selbst keine Index-Bereichsprüfung durch. Es sind
orthogonale Sicherheitsmechanismen — und Verum nutzt beide.

## Überlauf der Generationen {#generation-wraparound}

Generationen sind 32 Bit breit. Bei einer Allokation pro Objekt und
Nanosekunde dauert ein Überlauf ~4,3 Sekunden. Um die Wiederverwendung
einer Generation zu verhindern, während noch alte Referenzen auf sie
zeigen, nutzt der Allokator **Epochen**: Ein thread-lokaler
Epochenzähler rückt periodisch vor, und Referenzen werden über
Epochengrenzen hinweg ungültig gemacht. Dies übernimmt die
Laufzeitumgebung automatisch.

## Capability-Bits {#capability-bits}

Das `epoch / caps`-Wort einer Referenz ist zwischen der Epochenkennung
und **acht Capability-Bits** aufgeteilt, die aus einer festen Menge mit
**monotoner Abschwächung** stammen (Capabilities können beim Weitergeben
der Referenz nur entfernt werden):

| Bit | Name | Bedeutung |
|-----|------|-----------|
| 0 | `READ`       | Lesezugriffe erlaubt (bei jeder lebenden Referenz gesetzt) |
| 1 | `WRITE`      | Schreibzugriffe erlaubt |
| 2 | `EXECUTE`    | das Ziel ist aufrufbar |
| 3 | `DELEGATE`   | kann an einen anderen Kontext übergeben werden |
| 4 | `REVOKE`     | der Inhaber kann ausstehende Kopien widerrufen |
| 5 | `BORROWED`   | dies ist ein Borrow, kein Eigentümer |
| 6 | `MUTABLE`    | `&mut`-Semantik (exklusiver Zugriff) |
| 7 | `NO_ESCAPE`  | Optimierungshinweis — kann den Scope nicht verlassen |

So wird `Database with [Read]` zur Laufzeit zu einem Wert — bei der
`Database`-Referenz ist `Write` gelöscht, und ein Aufruf von
`Database.write(...)` scheitert an einer Capability-Prüfung, die aus
einem UND plus einem Sprung (~1 ns) besteht.

Zur Kompilierzeit wird die Richtung geprüft, und beide Seiten wurden mit einer Gegenprobe überprüft:

    ein [ReadWrite]-Wert, wo [Read] erforderlich ist    akzeptiert
    ein [Read]-Wert, wo [ReadWrite] erforderlich ist    error<E411>

`ReadWrite` gewährt `Read` und `Write`, und `Admin` gewährt alles,
sodass das Weitergeben einer Capability keine Zeremonie erfordert —
übergeben Sie einfach den Wert. Das Erwerben einer Capability wird
abgewiesen: „eine Capability kann abgegeben, niemals erworben werden“.

An Aufrufspunkten erfolgt die Abschwächung direkt aus der deklarierten
Capability-Menge des Parameters. Referenzen lassen sich außerdem explizit mit
`r.attenuate(Capability.ReadOnly)` oder `r.attenuate(Capability.ReadWrite)`
abschwächen; dabei wird eine maßgebliche CBGR-Capability-Bitmaske (`READ` oder
`READ | WRITE`) kodiert und monotone Nicht-Erweiterung sowohl auf Ebene 0
(VBC-Interpreter) als auch auf Ebene 1 (natives AOT) für `ThinRef`, `FatRef`,
projizierte Slots und freigelegte Feldausleihen durchgesetzt. Das Abschwächen
einer Nur-Lese- oder bereits abgeschwächten Referenz mit `Capability.ReadWrite`
gewinnt niemals Schreibrechte zurück, und nicht unterstützte Capabilities oder
gefälschte Wire-Capability-Masken werden während Codegenerierung,
Bytecode-Dekodierung, Ebene-0-Dispatch und Ebene-1-Lowering explizit abgewiesen.
Lokale Nur-Lese-Borrow-Berechtigungen werden auch bei rohen Schreibvorgängen
fester Breite (`store_byte`, `store_i32`, `store_i64` und rohem `*ptr = value`)
nativ durchgesetzt, sodass ein aus einer unveränderlichen Ausleihe abgeleiteter
Zeiger den Schreibschutz nicht umgehen kann.

## Wann die Prüfung entfällt {#when-the-check-is-elided}

Der Compiler emittiert die vollständige CBGR-Prüfung (1,2–1,7 ns) für
`&T`. Er emittiert **nichts** für `&checked T` — die Escape-Analyse
(eine von elf Kompilierzeitanalysen in `verum_cbgr`) hat bewiesen, dass
die Prüfung unnötig ist. Der Beweis wird in den Kompilierungsartefakten
bezeugt; welche Referenzen hochgestuft wurden, können Sie prüfen mit:

```bash
$ verum analyze --escape ./src/main.vr
function     total   tier0   tier1   tier2   promoted
process        42       3      39       0          39/42 (92.9%)
tight_loop      8       0       8       0           8/8  (100%)
```

Oder geben Sie die gesamte Analysesuite mit `verum analyze --all` aus.
Bei idiomatischem Code liegt die typische Hochstufungsrate bei 60–95 %.

## Stufenweise Ausführung {#tiered-execution}

Im VBC-Interpreter laufen CBGR-Prüfungen in Software. Im LLVM-AOT-Backend
werden sie in native Instruktionen abgesenkt und vom LLVM-Optimierer
häufig zusammengezogen, wenn sie nebeneinander oder in engen Schleifen
liegen. In GPU-Kerneln ist CBGR konstruktionsbedingt deaktiviert
(Kernels arbeiten auf einer separaten Speicherarena mit statisch
geprüften Zugriffen).

## Leistungswerte {#performance-numbers}

Gemessen auf einem Apple M3 Max, Release-Build mit LTO:

| Operation | Zyklen | Nanosekunden |
|-----------|--------|--------------|
| Ungeprüfte Zeiger-Dereferenzierung | 2 | 0,5 |
| `&checked T`-Dereferenzierung | 2 | 0,5 |
| `&T` CBGR-Prüfung + Dereferenzierung | 55 | 13,8 |
| `&T` Prüfung + Cache-Miss auf Header | 220 | 55 |
| Freigabe + Generation erhöhen | 80 | 20 |

Die Zeile „Cache-Miss“ ist der ungünstigste Fall — der Header ist
darauf ausgelegt, sich eine Cache-Line mit dem Objekt zu teilen, sodass
er bei typischen Zugriffsmustern bereits warm ist.

## Mentales Modell {#mental-model}

Betrachten Sie CBGR als **den Tausch eines kleinen konstanten
Mehraufwands bei jeder Referenzdereferenzierung gegen die vollständige
Beseitigung einer ganzen Klasse von CVEs**. Bei 1,2–1,7 ns ist das im
Großteil des Codes unsichtbar. Bei heißen Schleifen entfernt die
Escape-Analyse die Prüfung. Für Code, bei dem sie das nicht kann,
können Sie explizit `&checked T` verlangen und sich vom Compiler zeigen
lassen, was umstrukturiert werden muss.

## Siehe auch {#see-also}

- **[Referenzen](/de/docs/language/references)** — die drei Stufen aus
  Anwendersicht.
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals)** —
  Laufzeitumgebung, Algorithmus der Escape-Analyse und Implementierungsdetails.
- **[Werkzeuge → analyze](/de/docs/tooling/cli)** — Ausführen des
  CBGR-Hochstufungsberichts.
