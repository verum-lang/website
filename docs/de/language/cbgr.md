---
sidebar_position: 12
title: CBGR
description: "Verum-Dokumentation: CBGR."
locale: "de"
canonicalId: "language/cbgr"
canonicalSha256: "f46ad7be4a29bcd9"
slug: "/de/docs/language/cbgr"
---

# CBGR — Capability-basierte Generationenreferenzen {#cbgr-capability-based-generational-references}

**CBGR** (Capability-basierte Generationenreferenzen) ist Verums
standardmäßiger Speichersicherheitsmechanismus für `&T`-Referenzen.
Er erkennt Use-after-free und Double-free zur Laufzeit innerhalb eines
**`< 15 ns`-Entwurfsbudgets** pro Dereferenzierung (gemessen mit
**~1,2–1,7 ns** auf warmen Headern) — schneller als ein `malloc`, langsamer
als ein Registerzugriff.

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

**`AllocationHeader` — 32 Bytes, `@repr(C, align(32))`, unmittelbar vor der Objektnutzlast platziert (`core/mem/header.vr`):**

| Offset | Typ | Feld | Zweck |
|-------:|-----|------|-------|
| 0 | `UInt32` | `size` | Nutzlastgröße in Bytes (ohne Header) |
| 4 | `UInt16` | `alignment` | angeforderte Benutzerausrichtung (validiert ≤ 4096) |
| 6 | `UInt16` | `base_offset` | Header-Adresse − malloc-Basis (vorderer Ausrichtungsspielraum) |
| 8 | `UInt32` | `generation` | aktueller Generationenzähler (atomar; bei Freigabe/Widerruf erhöht) |
| 12 | `UInt32` | `epoch_and_caps` | gepacktes atomares Wort: `UInt16` Epoche (Offset 12, untere 16 Bit) + `UInt16` Capabilities (Offset 14, obere 16 Bit) |
| 16 | `UInt32` | `type_id` | Laufzeit-Typkennung |
| 20 | `UInt32` | `flags` | Allokations-Zustandsflags |
| 24 | `UInt32` | `ref_count` | atomarer Referenzzähler (beginnt bei 1) |
| 28 | `UInt32` | `total` | vollständige malloc-Ausdehnung (vorderer Spielraum + 32-Byte-Header + Benutzergröße) |

`generation` (`UInt32` bei Offset 8) und `epoch_and_caps` (`UInt32` bei
Offset 12) liegen benachbart an einer 8-Byte-Grenze, sodass sie auf dem
heißen Pfad in ein einziges atomares 64-Bit-`Acquire`-Load passen; Freigabe
oder Widerruf eines Objekts aktualisiert sie mit `Release`/`AcqRel`-Ordnung.
Siehe **[Architektur → CBGR-Interna](/de/docs/architecture/cbgr-internals#allocationheader)**
für das genaue Bitlayout.

## Wie CBGR beim Dereferenzieren die Generation prüft {#the-check}

In Benutzercode führen gewöhnliche `&T`- und `&mut T`-Referenzen automatisch
eine CBGR-Validierung durch, während `&checked T` Laufzeitprüfungen
auslässt, sobald die Escape-Analyse die Sicherheit bewiesen hat:

```verum
fn read_point(p: &Int) -> Int {
    *p
}

fn add_checked(a: &checked Int, b: &checked Int) -> Int {
    *a + *b
}

fn main() {
    let x = Heap.new(40);
    let y = 2;
    assert_eq(read_point(&*x) + add_checked(&checked y, &checked 0), 42);
}
```

Konzeptionell führt jede Stufe-0-Dereferenzierung eine Generations- und
Epochenprüfung durch:

```text
deref(r: ThinRef<T>) -> &T:
    hdr = allocation_header(r.pointer)
    if hdr.generation != r.generation || hdr.epoch != r.epoch:
        panic("use after free / expired reference")
    return &*r.pointer
```

Drei Loads, ein Vergleich, ein bedingter Sprung — damit bleibt die
Stufe-0-Validierung deutlich innerhalb von Verums `< 15 ns`-Entwurfsbudget
(dreistufiges Referenzmodell). Der Mechanismus selbst ist unter
[Architektur → CBGR-Interna](/de/docs/architecture/cbgr-internals) beschrieben.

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
zeigen, nutzt der Allokator **Epochen**: Wenn eine 32-Bit-Generation
überläuft, erhöht ein atomares CAS die 16-Bit-Epoche und setzt die
Generation zurück (Epochen schreiten explizit beim Überlauf voran, nicht
über eine periodische Hintergrunduhr), wodurch Referenzen mit früheren
Epochen ungültig werden. Dies übernimmt die Laufzeitumgebung automatisch.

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

Zur Kompilierzeit erzwingt Capability-Subtyping eine monotone Abschwächung
in genau einer Richtung:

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

Der Compiler emittiert die vollständige CBGR-Prüfung (Ziel `< 15 ns`) für
`&T`. Er emittiert **nichts** für `&checked T` — die Escape-Analyse
(eine von elf Kompilierzeitanalysen in `verum_cbgr`) hat bewiesen, dass
die Prüfung unnötig ist. Der Beweis wird in den Kompilierungsartefakten
bezeugt; welche Referenzen hochgestuft wurden, können Sie prüfen mit:

```bash
$ verum analyze --escape
CBGR Escape Analysis Report
  Functions analyzed: 12
  Tier 1 (0ns):       47 references promoted (94.0%)
  Tier 0 (~1.5ns):     3 references retained (6.0%)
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

Verums Entwurfsbudget für die Stufe-0-CBGR-Validierung liegt bei
`< 15 ns` pro Prüfung. Criterion-Mikrobenchmarks in
`crates/verum_cbgr/benches/production_targets.rs` messen die
Validierungsroutinen auf dem heißen Pfad deutlich unterhalb dieses Budgets:

| Operation | Gemessen / Ziel | Hinweise |
|-----------|-----------------|----------|
| `&checked T` / `&unsafe T` Dereferenzierung | `0 ns` Prüfungs-Overhead | Zur Kompilierzeit verifiziert oder manueller Nachweis; kein CBGR-Header-Load |
| `&T` gültige CBGR-Prüfung | `~1,6 ns` (Ziel `< 15 ns`) | Generations- + Epochenvalidierung bei warmem Header |
| `&T` ungültige CBGR-Prüfung | `~1,2 ns` | Schnellpfad-Zurückweisung bei Generationsabweichung |
| `&T` 100-Prüfungen-Batch | `~1,25 ns` / Prüfung | Amortisierte Warm-Cache-Header-Validierung |

Messen Sie auf Ihrer Zielhardware erneut mit `cargo bench -p verum_cbgr --bench production_targets`.
Der Header liegt direkt neben der Allokation, sodass ihn typische
Zugriffsmuster in derselben Cache-Line wie die Nutzlast halten.

## Mentales Modell {#mental-model}

Betrachten Sie CBGR als **den Tausch eines kleinen konstanten
Mehraufwands bei jeder Referenzdereferenzierung gegen die vollständige
Beseitigung einer ganzen Klasse von CVEs**. Bei wenigen Nanosekunden pro Prüfung ist das im Großteil des Codes unsichtbar. Bei heißen Schleifen entfernt die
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
