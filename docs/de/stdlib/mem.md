---
sidebar_position: 4
title: mem
description: Capability-basierte Generationenreferenzen — Heap, Shared, Allokator, Rohoperationen.
status: partial
status_detail: "CBGR-ThinRef/FatRef-Layout, Capability-Masken, generationale Arenen, Hazard-Pointer, Epochen-Rückgewinnung und Allokator-Größenklassen verfügen über partielle Interpreter- und native Abdeckung in core-tests/mem/*."
locale: "de"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/de/docs/stdlib/mem"
---

# `core.mem` — Speicherverwaltung {#core-mem-memory-management}

`core.mem` ist die **Ring-1-(`platform`)-Speicherverwaltungsschicht**, die CBGR (Capability-Based Generational References), die dreistufige Referenzrepräsentation (`ThinRef`, `FatRef`), Capability-Abschwächung, Epochen- und Hazard-Pointer-Rückgewinnung, generationale Bump-Arenen sowie den Allokator-Stack im Mimalloc-Stil (`Segment`, 73 Größenklassen, Thread-lokales `LocalHeap`) implementiert.

- **Mount-Pfad:** `mount core.mem.{...};` (für Wurzel-Reexporte) oder explizite Submodule wie `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator` und `core.mem.arena`.
- **Wann `core.mem` vs. `core.base` verwenden:** Anwendungscode allokiert gewöhnlich über `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>` und typisierte Referenzen aus [`core.base`](/de/docs/stdlib/base) (in `core.prelude`). Greifen Sie zu `core.mem`, wenn Sie eigene Allokatoren, bereichsgebundene Arenen, sperrfreie Hazard-geschützte Leser, Capability-Abschwächungslogik oder Laufzeitdiagnosen schreiben.

## Eine Allokationsstrategie wählen {#choosing-an-allocation-strategy}

| Bedarf | Typ / Modul | Umfang & Overhead |
|---|---|---|
| Einzelner Heap-besessener Wert | `Heap<T>` (`core.base` / Prelude) | Eindeutiger Eigentümer, deterministischer Drop, CBGR-verfolgt |
| Gemeinsame Eigentümerschaft über Tasks hinweg | `Shared<T>` / `Weak<T>` (`core.base` / Prelude) | Atomarer Refcount + zyklenbrechende schwache Referenzen |
| Massenallokationen pro Request/Frame gemeinsam freigeben | `GenerationalArena` (`core.mem.arena`) | Schnelle Bump-Allokation + vollständiges Arena-`reset()` |
| Sperrfreie nebenläufige Lesezugriffe mit verzögerter Freigabe | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Sichere sperrfreie Rückgewinnung ohne globale Locks |
| Abschwächung von Lese-/Schreib-/Delegationsrechten auf Rohzeigern | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Explizite Capability-Bitmasken-Prüfungen |
| Eigene Slab- / Größenklassen-Allokation | `LocalHeap`, `Segment` (`core.mem.allocator`) | 73 Größenklassen im Mimalloc-Stil für Laufzeit-Interna |

## Schnellstart {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## Modulstatus {#module-status}

Jedes Quelldateimodul von `core.mem` trägt eine `@arch_module(..., lifecycle: Lifecycle.Definition)`-Deklaration im Quellcode sowie seine Konformitätsabdeckung unter `core-tests/mem/`. Die folgende Tabelle dokumentiert den deklarierten Lebenszyklus jedes Submoduls und die aktuelle Laufzeitkonformität auf Tier 0 (`--interp`) und Tier 1 (`--aot`).

| Achse | Symbole | Bedeutung |
|---|---|---|
| **Stufe** | `--interp` ✓ / `--aot` ✓ | Beide Stufen prüfen die öffentliche Oberfläche des Moduls; `--interp` ist verpflichtend, `--aot` verfolgt native Parität. |
| **Testabdeckung** | full / partial / none | „Full“ erfordert Unit-, Property-, Integrations- und Regressions-Suites unter `core-tests/<x>/<y>/`. |

### Modulstatus von `core.mem` im Detail {#core-mem-per-module-status}

Die Tabelle spiegelt den in jeder Quelldatei deklarierten `@arch_module`-Lebenszyklus sowie den Testabdeckungsstand in `core-tests/mem/` wider.

| Datei | Lebenszyklus | Stufe | Tests | Hinweise |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/capability/` — Capability-Bits, Masken und Abschwächungsgesetze |
| `header.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/header/` — 32-Byte-`AllocationHeader`-Layout sowie Generations- und Epochen-Zugriffsfunktionen |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/size_class/` — Größenklassen-Lookup, Ausrichtung und Seitenkopf-Dimensionierung |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/thin_ref/` — Konstruktor-Feld-Roundtrips, `.message()` und `.eq()` sind unter dem Interpreter abgedeckt |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/fat_ref/` — 32-Byte-Fat-Reference-Layout und Metadaten-Zugriffsfunktionen |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/hazard/` — Live-Aufrufe von `hazard_stats()`, `force_reclaim_all()` und `cleanup_thread_hazards()` bestehen unter dem Interpreter |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/epoch/` — die Lese- und Schreiboberfläche ist abgedeckt; das Vorrücken der Epoche teilt dieselbe Skalarzelle und dieselben atomaren Operationen wie `current_epoch` und der Reset-Helfer |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/allocator/` — statische Formen und Live-`cbgr_alloc`-Roundtrips über `Heap<T>` / `Shared<T>`; grenzüberschreitendes `realloc`, Kontext-Allokator und vollständige AOT-Läufe bleiben teilweise |
| `arena.vr` | Definition | partial | full | `core-tests/mem/arena/` — Konstanten, `ArenaConfig`-Konstruktoren (`default`, `fixed`, `custom`), `ArenaError`-Varianten-Nutzlasten sowie Live-Lebenszyklus für gepinntes Chunk-Wachstum, Snapshot/Restore und Reset |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/segment/` — 32-MiB-Blöcke im Mimalloc-Stil |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/heap/` — Thread-lokaler Fast-Path, Live-`Heap.new`, `HeapError`-Varianten, `HeapStats`-Felder, `From<SegmentError>`-Konvertierung und OS-Entropie-Zeigerkodierungsschlüssel (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/diagnostics/` — schreibgeschützte Beobachteroberfläche |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/cap_audit/` — Capability-Übergangsereignisse |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/cap_audit_ring/` — sperrfreier SPMC-Ring |
| `mem_raw.vr` (in `core.intrinsics.runtime`) | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` sowie rohe Lade-/Speicherprimitive — siehe `core-tests/intrinsics/` |
| `mod.vr` (Modulwurzel) | Definition | `--interp` ✓ · `--aot` ausstehend | full | `core-tests/mem/mod/` — Modulwurzel-Typen (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), Ausführungsstufen-Zugriffsfunktionen und Sammel-Reexporte (einschließlich `init_encoding_keys` und `encoding_keys_are_seeded`) über `mount core.mem.{Name}` |

Module steigen zu `--interp` ✓ · `--aot` ✓ auf, sobald Unit-, Property-, Integrations- und Regressions-Suites auf beiden Stufen bestehen.

### Abdeckungsgrenzen {#coverage-boundaries}

Ein fokussiertes Iterator-Konstrukt liefert im Interpreter und nativ übereinstimmende Ergebnisse:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

Damit sind jedoch nicht sämtliche Iterator-Adapter- oder Konstruktorpfade nachgewiesen. Die
Referenzstufen, `Heap<T>`, Arena- und Epochenoberflächen verfügen über Interpreter-Konformitätssuites;
die native Abdeckung muss für die jeweils verwendete API gesondert
nachgewiesen werden. Den genauen Umfang entnehmen Sie der jeweiligen Konformitätssuite unter `core-tests/mem/`.

## API-Oberfläche nach Datei {#file-by-file-api-surface}

| Datei | Inhalt |
|---|---|
| `allocator.vr` | `Allocator`-Protokoll, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (32-Byte-CBGR-Metadaten), Alias `MemValidationError` / `ValidationError`, `FLAG_*`-Bits |
| `thin_ref.vr` | `ThinRef<T>` (16 Bytes), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 Bytes) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — Epochenverfolgung und Invalidierungs-Callbacks |
| `capability.vr` | `MemCapability` + `CAP_*`-Bits, Hilfsfunktionen für Enthaltensein, Abschwächung, Delegation, Widerruf und Validierung, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — Byte-Bump-Arena mit gepinntem Chunk-Wachstum und O(1)-Generationsinvalidierung |
| `segment.vr` | `Segment` — virtuelle 32-MiB-Regionen im Mimalloc-Stil |
| `size_class.vr` | Größenklassentabelle mit 73 Bins (im Mimalloc-Stil); `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — Thread-lokale Allokation; `init_encoding_keys` / `encoding_keys_are_seeded` Freelist-Zeigerkodierungsschlüssel |
| `diagnostics.vr` | Schreibgeschützte Beobachteroberfläche `MemHeaderView`; `live_allocations` |
| `cap_audit.vr` | Ereignistyp `CapEvent` für Capability-Übergänge |
| `cap_audit_ring.vr` | Sperrfreier SPMC-Ringpuffer für `CapEvent`; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (in `core.intrinsics.runtime`, nicht `core.mem`) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — nehmen sämtlich Adressen entgegen |

---

## Referenzen — drei Stufen {#references-three-tiers}

### `ThinRef<T>` — 16 Bytes {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // Bits 0-15: Capability-Flags; Bits 16-31: Epoche
};
```

Verwendet für `&T`, wenn `T: Sized` gilt. `generation` und `epoch_and_caps` werden
bei der Referenzerzeugung festgelegt; die CBGR-Prüfung vergleicht sie während der
Validierung mit dem `AllocationHeader` der Allokation. Die native Validierung prüft
die Zugehörigkeit zu aktiven Allokationen unter der Bucket-Sperre der
Allokationsregistrierung, bevor sie Generation ungleich null, Epoche und die
Schnittmenge aus Snapshot- und aktuellen Capabilities liest — dies verhindert
Fehler selbst nachdem der Allokator eine OS-Seite freigegeben hat. Die geprüfte
Dereferenzierung über `ThinRef<T>.try_deref(&self)` oder `deref_thin` gibt einen
bereichsgebundenen `affine`-Guard `ThinRefGuard<T>` zurück, der seinen
veröffentlichten Hazard-Slot über alle Lesevorgänge bis zum Drop hinweg aktiv hält.

Die Referenz packt **Capabilities in die unteren, die Epoche in die oberen Bits**: `pack_epoch_caps`
(`capability.vr`) ist `((epoch as UInt32) << 16) | (caps as UInt32)`. Lesen Sie sie
über `unpack_epoch` / `unpack_caps` oder die Zugriffsmethoden `.epoch()` /
`.capabilities()` auf der Referenz, statt manuell zu shiften.

### `FatRef<T>` — 32 Bytes {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // auf Byte gelöscht; der Elementtyp bleibt in `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // Bits 0-15: Capabilities; Bits 16-31: Epoche
    metadata: Int,            // Slice-Länge, dyn-Protokoll-Vtable-Zeiger usw.
    offset_from_base: UInt32, // ungleich null bei inneren Referenzen
    reserved: UInt32,         // Speicherformat des Slice
};
```

Ein Slice-Snapshot speichert seine Elementanzahl und den Byte-Offset ab der ursprünglichen Allokation. Sein Speicherformat hält fest, in welchem Abstand die Elemente im Speicher liegen. Null steht für 8-Byte-Wert-Slots, 1, 2, 4 und 8 für gepackte Ganzzahlen, und `0x84` sowie `0x88` für gepackte Gleitkommazahlen. Die Metadaten eines Protokollobjekts halten dessen Vtable-Zeiger. Die Slice-Operationen akzeptieren `FatRef<[T]>`.

Für eine aktive CBGR-Allokation liest der unsichere Konstruktor `fat_ref_from_heap` Generation, Epoche und aktuelle Rechte aus dem Allokations-Header. Übergeben Sie die initialisierte Elementanzahl, die angeforderten Rechte und das tatsächliche Speicherformat. `slice_view` und `split_at` bewahren diese Identität und berechnen Offsets in Bytes, auch für verschachtelte Slices.

Übergeben Sie beim Zugriff auf ein Element den ursprünglichen typisierten Hintergrundspeicher. `read_element` kopiert einen Wert, dessen Typ `Copy` implementiert. Die beiden Besucher erhalten ein Ein-Element-Slice, geteilt bei `with_element` und exklusiv bei `with_element_mut`. In diesem Beispiel erreicht der Schreibzugriff Index 3 des ursprünglichen Hintergrundspeichers.

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

Auch der Widerruf leiht sich den ursprünglichen Hintergrundspeicher aus. Mit dem Widerrufsrecht invalidiert `snapshot.revoke(backing)` jede Kopie und jedes Teil-Slice dieser Generation. Ein wiederholter Widerruf gibt einen Fehler zurück.

Der physische Träger besitzt das oben gezeigte Layout. Eine Bytecode-Abfrage wie `FatRef<[Int]>.size` benötigt Ziel-Layout-Nachweise für diese C-Repräsentation. Ein Image ohne diesen Nachweis meldet `unresolved declared type layout`.

### `AllocationHeader` — 32 Bytes, cache-ausgerichtet {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // Offset  0 — Nutzdaten-Bytes ohne Header
    alignment:      UInt16,   // Offset  4 — angeforderte Ausrichtung (validiert <= 4096)
    base_offset:    UInt16,   // Offset  6 — Header-Adresse minus malloc-Basis
    generation:     UInt32,   // Offset  8 — atomar; bei Freigabe erhöht (HOT)
    epoch_and_caps: UInt32,   // Offset 12 — atomar; Epoche niedrig, Caps hoch
    type_id:        UInt32,   // Offset 16
    flags:          UInt32,   // Offset 20
    ref_count:      UInt32,   // Offset 24 — atomar; eine Allokation startet bei 1
    total:          UInt32,   // Offset 28 — vorderer Verschnitt + Header + Nutzdaten
};
```

Exakt 32 Bytes, 32-Byte-ausgerichtet, und die Feldreihenfolge IST die Byte-Reihenfolge —
`ALLOCATION_HEADER_EPOCH_OFFSET` (12) und `_CAPABILITIES_OFFSET` (14) indizieren
auf einem Little-Endian-Ziel direkt in das `epoch_and_caps`-Feld des Headers.
Diese Repräsentation des Allokations-Headers unterscheidet sich vom Referenz-Snapshot.
Lesen Sie Header-Felder über `load_epoch()` und `load_capabilities()`; die
Pack-/Unpack-Hilfsfunktionen für Referenzen gelten ausschließlich für ThinRef- und FatRef-Snapshots.

Wird jeder CBGR-verfolgten Allokation vorangestellt. Der Header liegt in derselben
Cache-Zeile wie das Objekt (oder unmittelbar daneben), sodass die CBGR-Prüfung
typischerweise ein heißer L1-Treffer ist.

### Referenzvalidierung {#reference-validation}

Sicherer Zugriff setzt voraus, dass die Allokations-Metadaten während der gesamten
Validierung und des anschließenden Speicherzugriffs lebendig bleiben. Bei einer aktiven
Allokation vergleicht die Prüfung die von null verschiedene Generation und Epoche der
Referenz mit dem Allokations-Header und schneidet anschließend die Capabilities der
Referenz mit den aktuellen Capabilities des Eigentümers. Lesen erfordert Read; Mutation
erfordert zusätzlich Write. Eine widerrufene Capability lässt sich nicht wiederherstellen,
indem eine Feldreferenz aus einem älteren Snapshot erzeugt wird.

Im nativen Ebene-1-AOT prüfen die CBGR-Validierung (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) und der
Widerruf (`verum_cbgr_invalidate`) die Zugehörigkeit zu aktiven Allokationen
unter der Bucket-Sperre der Allokationsregistrierung, bevor Generations-,
Epochen- oder Capability-Felder gelesen werden. Die Mitgliedschaftsprüfung
unter der Sperre verhindert Fehler bei nicht gemappten oder freigegebenen
Allokationen (einschließlich großer vom Betriebssystem entmappter Seiten) und
eliminiert nebenläufige Rückzugs-TOCTOU-Races ohne Signalmaskierung oder
ungeprüfte Header-Lesevorgänge nach der Validierung. Der Interpreter prüft
ebenso seine Allokationsregistrierung, bevor er Bridge-Allokations-Header liest.

Das Laufzeitdesign zielt auf eine CBGR-Prüfung unter 15 ns ab. Das ist ein Leistungsbudget,
keine Garantie für jedes Backend und kein Beweis der Speichersicherheit.

---

## `Heap<T>` — eindeutige besessene Allokation {#heap-unique-owned-allocation}

`Heap<T>` und `Shared<T>` sind in `core.base.memory` deklariert, nicht in
`core.mem` — binden Sie sie aus `core.base` ein (`mount core.base.{Heap, Shared};`).
Sie werden hier dokumentiert, weil ihr Layout das CBGR-Tripel
(`ptr`, `generation`, `epoch`) ist und jede Operation auf ihnen über den
Allokator von `core.mem` läuft.

```verum
Heap.new(value) -> Heap<T>                      // bricht bei OOM mit Panic ab
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // unsicher
```

### Eigentümerschaft {#ownership}

`Heap<T>` besitzt einen affinen Eigentümer. Ein By-Value-Argument überträgt diese Eigentümerschaft.
Eine Ausleihe mit `&Heap<T>` oder `&mut Heap<T>` belässt die Eigentümerschaft beim Aufrufer.
Eine abgeleitete Bindung wie `let item = Heap.new(value)` trägt denselben
Eigentümerschaftsvertrag wie eine explizit typisierte Bindung.

`into_raw` überträgt die Allokation auf den Aufrufer. Um sie zurückzugewinnen, übergeben Sie
denselben Zeiger genau einmal mit seinem ursprünglichen Elementtyp an `Heap.from_raw`.

Ein Heap kann eine Funktion oder eine Closure besitzen. Seine gespeicherte Signatur umfasst
die Parameter- und Rückgabetypen, benötigte Kontexte sowie die Information, ob die Funktion
unterbrechen (suspendieren) darf. Eine Operation, die eine andere Signatur erwartet, schlägt fehl,
bevor der gespeicherte Callback freigegeben wird. Eine Closure hält ihre eingefangenen Werte am Leben,
bis ihr letzter Eigentümer sie freigibt.

Eine `List<Heap<T>>` besitzt jede in sie eingefügte Allokation. Das Übergeben eines benannten
Heap-Werts an `push` überträgt die Verantwortung für die Freigabe dieser Allokation,
auch wenn die übergebende Funktion zurückkehrt, bevor die Liste gelesen wird.

### Introspektion {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // gibt Speicher bewusst nicht frei; liefert mut-Ref mit statischer Lebensdauer
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // Epoche des Headers, nicht der Referenz
```

### Implementierungen {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone` (falls `T: Clone`),
`Debug`, `Display` (beide falls `T` dies implementiert), `Eq`, `Ord`, `Hash`,
`Default` (falls `T: Default`).

Die deklarierte `Heap<T>.clone()`-Implementierung allokiert einen neuen `Heap`,
der das Ergebnis von `T.clone()` enthält. Die neue Allokation macht dieses Ergebnis
nicht rekursiv unabhängig: verschachtelte Referenzen und `Shared`-Handles behalten
die in ihren eigenen Clone-Verträgen festgelegte gemeinsame Nutzung bei.
Siehe [Kopiertiefe](/de/docs/language/memory-model#copy-depth); `T: Clone` allein
verspricht weder einen tief isolierten Snapshot noch Unterstützung in jedem Backend.

Der Interpreter lehnt ein explizites `Heap.clone()` auf seiner nativen
CBGR-Allokation mit einer Trägerlayout-Diagnose ab; native CBGR-Allokationen
unterstützen `Heap.clone()` im Interpreter nicht.
[Trägerprüfungen im Interpreter](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — atomar referenzgezählt {#shared-atomically-ref-counted}

Jeder erfolgreiche Aufruf von `Shared.new(value)` erzeugt eine eigene Allokation.
Das Klonen eines Handles fügt einen starken Eigentümer derselben Allokation hinzu. Beginnt `s` als
einziger Eigentümer, liefert `s.ptr_eq(&copy)` für `let copy = s.clone();` den Wert `true`.
Der starke Zähler steigt von eins auf zwei und sinkt wieder auf eins, wenn `copy` den Gültigkeitsbereich verlässt.

Ein Modul, das ein eigenes `Shared<T>` deklariert, kann den Standardtyp über
`mount core.base.memory.Shared as SharedAllocation;` importieren. In diesem Modul
ruft `SharedAllocation.new(37)` den Standardkonstruktor und `Shared.new(36)`
den lokal deklarierten Konstruktor auf.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // erhöht den Referenzzähler
s.downgrade() -> Weak<T>            // erhöht den starken Zähler nicht
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; sagt NICHTS über weak aus
s.get_mut() -> Maybe<&mut T>        // Some, wenn strong == 1 UND weak == 0
s.make_unique() -> &mut T           // Copy-on-Write; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok, wenn eindeutig
s.ptr_eq(&other) -> Bool            // dieselbe Allokation, nicht derselbe Wert
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

Die beiden Bedingungen unterscheiden sich: Nach einem einzelnen `downgrade()`
bleibt `is_unique()` weiterhin `true` (der starke Referenzzähler beträgt noch 1),
während `get_mut()` `Maybe.None` zurückgibt, weil ein schwacher Beobachter existiert.

`Weak<T>` trägt dasselbe Tripel und hält den Wert nicht am Leben:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some, solange das Ziel aktiv ist
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

Das Kopieren eines schwachen Handles erhöht `weak_count()` um eins. Das Verwerfen dieser Kopie
gibt einen Beobachter frei. Die Allokation bleibt anderen Beobachtern zugänglich,
nachdem der letzte starke Eigentümer verworfen wurde, und `upgrade()` liefert dann `Maybe.None`.

---

## Allokator-Protokoll {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

Zwei Aspekte dieser Signatur sind tragend:

* Das Protokoll nimmt **`size` und `align` getrennt** entgegen, nicht als `Layout` —
  `Layout` ist ein Hilfstyp für Container-Code, nicht Bestandteil dieses
  Protokolls;
* `alloc` liefert ein **Tripel** `(ptr, generation, epoch)`, keinen
  nackten Zeiger. Das sind die Zeiger-, Generations- und Epochenkomponenten,
  die benötigt werden, um eine validierte `ThinRef` direkt aus der Antwort
  des Allokators zu konstruieren, statt den Header erneut auszulesen.

`GlobalAllocator` ist die Standardimplementierung; er leitet an
`cbgr_alloc` und verwandte Funktionen unten weiter.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // Bytes
    public align_: Int,   // Bytes (Zweierpotenz)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // Panic bei ungültiger Eingabe
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // fehlbar
    fn from_size(size: Int) -> Layout                       // natürliche Ausrichtung
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // Layout von [T; N]
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // sequentielles Layout
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` bricht bei ungültiger Ausrichtung (nicht positiv oder
keine Zweierpotenz) oder negativer Größe mit einer Panic ab — verwenden Sie
`try_from_size_align` an jeder Vertrauensgrenze (FFI, deserialisierte Eingaben).

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // menschenlesbar
```

Implementiert `Display` (leitet über `.message()`), `Debug` und `Eq`
(variantenweise; Varianten mit Nutzdaten vergleichen die Nutzdaten).

### Standardallokator — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

Rohe Freigabe und Größenänderung erfordern einen `unsafe`-Bereich. Der Aufrufer besitzt
den aktiven Block exklusiv, übergibt bei der Größenänderung seine ursprüngliche Größe und beendet
bei Erfolg jede Verwendung der alten Adresse. Eine fehlgeschlagene Größenänderung belässt die
ursprüngliche Allokation verfügbar. `cbgr_dealloc` liest die Größe aus dem Allokations-Header.

### Kontextbezogener Allokator {#context-scoped-allocator}

Eine Funktion deklariert `using [AllocationContext]`, um den Allokator des Aufrufers zu verwenden. Binden Sie die Instanz mit `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`. Ein verschachtelter Gültigkeitsbereich kann eine eigene Instanz bereitstellen. Das Verlassen dieses Gültigkeitsbereichs stellt den umschließenden Provider wieder her.

`alloc`, `alloc_zeroed` und `realloc` liefern einen beschreibbaren Rohzeiger, die Allokationsgeneration und die Epoche. Geben Sie den Zeiger an denselben Allokator zurück. Bei einem `MemStackAllocator` stellt `reset()` die reservierten Bytes zur Wiederverwendung bereit und `shutdown()` gibt den Hintergrundspeicherblock frei. Schließen Sie die Nutzung aller ausstehenden Zeiger zuvor ab. Die Arena hat genau einen Eigentümer. Ihr Verwerfen gibt den Hintergrundspeicherblock frei.

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

Rohspeicher-Schreiboperationen fester Breite (`store_byte`, `store_i32`, `store_i64` und rohes `*ptr = value`) verfolgen lokale Slot-Schreibrechte nativ sowohl in Stufe 1 AOT als auch in Stufe 0, lehnen Schreibzugriffe über Zeiger ab, die aus Nur-Lese-Ausleihen stammen, und bewahren Schreibrechte beibehaltener Allokationen über `retain_copy` hinweg.

### Slab-Heap-Statistiken {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` erzeugt einen expliziten Heap (neben
`TieredAllocator`, `SimpleAllocator` und `MemStackAllocator`). Seine
`stats() -> AllocStats`-Momentaufnahme zählt erfolgreiche Allokationen,
Deallokationen, direkte Groß-Mappings, kumulierte angeforderte Bytes und
aktuell gemappte Slab-Seiten. Das prozessweite `mapped_slab_pages()` zählt die
Slab-Mappings über diese Heaps hinweg. Eine leere Seite kann zur
Wiederverwendung gemappt bleiben. Rufen Sie `release_empty_pages()` auf dem
Eigentümer auf, um zurückgegebene Slots einzusammeln und leere Seiten aus dem
Mapping zu entfernen. Das erfolgreiche Ergebnis liefert die Anzahl der
freigegebenen Seiten.

Für einen aktiven Block, der direkt über `cbgr_alloc` oder `cbgr_realloc` bezogen wurde, liest das unsichere `get_header_from_ptr` seinen Inline-CBGR-Header.

---

## Ausrichtung {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

Es gibt kein `is_aligned(value, align)` — prüfen Sie dies als
`align_down(value, align) == value`. Die Prädikate auf Zeigerebene befinden sich in
`core.intrinsics.memory` (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Hazard-Zeiger {#hazard-pointers}

Ein Leser ruft `acquire_hazard(ptr)` auf, prüft die gemeinsame Quelle, die den Zeiger geliefert hat, erneut und hält den zurückgegebenen `HazardGuard` während des gesamten Zugriffs am Leben. Jeder Thread kann acht Guards halten. Das Verwerfen eines Guards gibt seinen Slot in beliebiger Reihenfolge zur sofortigen Wiederverwendung frei. Die konsumierende Methode `guard.release()` beendet den Schutz explizit, und `guard.release_in_place()` hebt die Veröffentlichung idempotent auf (verwendet von Wrapper-Drops wie `ThinRefGuard<T>`).

Der besitzende Thread entfernt die Allokation aus der gemeinsamen Veröffentlichung, bevor er `unsafe { retire_hazard(ptr, size); }` genau einmal aufruft. Übergeben Sie einen über `core.mem.allocator.cbgr_alloc` oder das Low-Level-Intrinsic `core.intrinsics.runtime.cbgr.cbgr_allocate` bezogenen Block und dessen ursprüngliche positive Größe. Ein Scan gibt den zugrunde liegenden CBGR-Speicher frei, nachdem der letzte Guard, der diese Adresse schützt, verworfen wurde. `force_reclaim_all()` durchsucht ausstehende Rückzüge aller Threads. `cleanup_thread_hazards()` gibt die Registrierung des aufrufenden Threads frei. Weiterhin aktive Guards schützen ihre Allokationen auch danach.

Die geprüfte Dereferenzierung über `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` oder `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` gibt einen bereichsgebundenen `affine`-Guard `ThinRefGuard<T>` zurück (der `Deref<Target = T>`, `as_ref`, `as_ptr`, `release` und `Drop` implementiert). Nach dem Ablehnen von Nullzeigern und fehlender Leseberechtigung veröffentlicht `try_deref` einen Hazard-Pointer mit `SeqCst`-Ordnung, bevor auf allen Ausführungsstufen einschließlich AOT (ohne reine Null-Prüfungs-Abkürzung) die vollständige Generations- und Epochenvalidierung läuft, und hält den veröffentlichten Hazard-Slot in `ThinRefGuard<T>` über alle Lesevorgänge bis zum Drop des Guards fest. Über `*guard` oder `guard.as_ref()` abgeleitete Ausleihen sind statisch an den Gültigkeitsbereich des Guards gebunden (`E312` lehnt entweichende Ausleihen ab). `Heap<T>.drop` und `cbgr_dealloc` koordinieren den Rückzug über `core.mem.hazard`: Die Generation wird sofort widerrufen, während Nutzlastzerstörung und physische Freigabe aufgeschoben werden, bis alle aktiven Hazard-Guards freigegeben sind, und deterministisch beim Drop des letzten schützenden Guards zurückgefordert werden.

### Hazard-Domain-, Guard- und CBGR-Rückzugs-API {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats` und `force_reclaim_all` werden über `core.mem` re-exportiert. Mounten Sie `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards` sowie die Abstimmungskonstanten direkt aus `core.mem.hazard`.

```verum
// Prozessweites Hazard-Domain-Handle (aus core.mem.hazard mounten)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // AcqRel fetch-add; gibt vorherige Epoche zurück
    public fn current_epoch(&self) -> Int;   // Acquire-Lesezugriff
}

// Fast-Path-Prüfung: true, sobald ein Thread einen Hazard-Pointer veröffentlicht hat
public fn hazard_domain_active() -> Bool;

// Affiner Einzel-Slot-Veröffentlichungs-Guard
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // idempotent; löst Rückgewinnung bei ausstehenden Rückzügen aus
}

// Erwerb, Rückzug, Rückgewinnung und Thread-Abbau
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| Funktion | Verhalten |
|---|---|
| `retire_hazard(ptr, size)` | Invalidiert die CBGR-Generation und reiht `ptr` (aus `cbgr_alloc` oder `core.intrinsics.runtime.cbgr.cbgr_allocate`) für ein verzögertes `cbgr_deallocate` ein; löst `force_reclaim_all()` aus, sobald `RETIRED_THRESHOLD` erreicht ist. Bricht mit Panic ab, wenn `ptr` null oder `size <= 0` ist. |
| `retire_cbgr_raw(ptr)` | Verwendet von `cbgr_dealloc`. Nutzt den Fast-Path direkt zu `cbgr_deallocate`, wenn keine Hazard-Domain aktiv ist; widerruft andernfalls die Generation (`SeqCst`) und gibt ungeschützt sofort frei oder reiht ein, falls ein lebender `HazardGuard` `ptr` pinnt. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | Verwendet von `Heap<T>.drop`. Widerruft zuerst die Generation (`SeqCst`), führt dann `drop_fn(ptr)` und `cbgr_deallocate` sofort aus, sofern ungeschützt, oder schiebt sowohl Nutzlastzerstörung als auch Freigabe auf, bis der letzte schützende Guard gedroppt wird. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Erhöht oder liest atomar den Epochenzähler der Hazard-Domain (`AcqRel` / `Acquire`). |

### Beobachtbarkeit — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // verschiedene nicht-null geschützte Adressen über alle Threads
    retired_count:   Int,    // ausstehende Rückzüge über alle Threads
    thread_count:    Int,    // registrierte Threads
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### Konstanten {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // Slot-Anzahl pro Thread
const RETIRED_THRESHOLD:          Int = 64;     // amortisiert die Scan-Kosten
const MAX_THREADS:                Int = 256;    // globale Obergrenze
```

---

## Epochenmanager {#epoch-manager}

Ein einzelner globaler Manager, erreichbar über das Static `GLOBAL_EPOCH` statt
über einen `global()`-Konstruktor:

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// Wrapper auf Modulebene über dasselbe Static — diese bevorzugen.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

Die globalen Epochen- und Überlaufzähler werden aus demselben Manager gelesen, der Generationenänderungen protokolliert. Ein Vorrücken aktualisiert die Zähler, bevor registrierte Callbacks aufgerufen werden. Der Manager erstellt unter der Sperre einen Snapshot seiner Callback-Liste und gibt die Sperre vor dem Aufruf der Callbacks frei. Das Entfernen eines Callbacks verhindert dessen Aufnahme in nachfolgende Snapshots.

`MemHeaderView.from_header(&header)` erfasst die Allokations-Flags zum Zeitpunkt der Snapshot-Erstellung. Der Aufruf von `flags()` auf diesem Snapshot liefert auch nach späteren Änderungen am Header den erfassten Wert.

Der Epochenabgleich ist ein eigenständiger Teil der Snapshot-Validierung. Der Interpreter-Bridge-Allokator und der native CBGR-Allokator verwenden einen begrenzten Generationenausgeber: Bei Erschöpfung lehnt die Allokation ab statt überzulaufen, und das Zurückziehen einer Allokation setzt deren Generation auf null. Eine explizite Generationenanforderung nutzt denselben Ausgeber und löst bei Erschöpfung einen Laufzeitfehler aus; bestehende Allokationen werden dadurch nicht widerrufen. Diese Regeln machen freigegebene Metadaten nicht sicher zugreifbar.

Für den Epochenmanager der Standardbibliothek gilt:

* Der Zähler ist **`UInt64`**, aber nur seine unteren 16 Bits erreichen eine
  Referenz — das ist die Hälfte `EPOCH_MAX: UInt16 = 0xFFFF` von
  `epoch_and_caps`;
* er rückt vor, wenn etwas `increment_epoch()` aufruft, nicht über einen Timer.
  `DEFAULT_SYNC_INTERVAL = 1000` ist eine Anzahl von **Prüfungen** zwischen
  Neuladevorgängen im Thread-lokalen `EpochCache`, nicht Millisekunden.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Deterministische Epochensteuerung ausschließlich für Tests
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Capabilities {#capabilities}

`core.mem.capability` (vollständig unter `core.mem` re-exportiert) definiert den monotonen Capability-Verband in den unteren 16 Bits jedes `ThinRef` und `FatRef`. Capabilities lassen sich ausschließlich abschwächen (einschränken) — einmal entfernte Rechte können nicht wiederhergestellt werden, ohne eine neue Referenz von einem Eigentümer mit höheren Rechten zu erzeugen.

```verum
// Die rohen Bitflags, eines pro Capability.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // Bits 8..15 sind nicht zugewiesen

// Benannte Kombinationen, definiert über die obigen Bits.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Typsicherer Wrapper über die acht Speicher-Capability-Bits.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Capability-Hilfsfunktionen (`core.mem.capability`) {#capability-helpers-core-mem-capability}

Alle nachstehenden Hilfsfunktionen werden aus `core.mem` re-exportiert:

| Kategorie | Funktion | Semantik |
|---|---|---|
| **Enthaltensein** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `true`, wenn `(flags & cap) != 0`. |
| **Enthaltensein** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `true`, wenn jedes Bit in `required` in `flags` gesetzt ist. |
| **Abschwächung** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Behält nur Bits in `flags & mask` (monotone Einschränkung). |
| **Abschwächung** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Löscht die angegebenen Bits (`flags & !to_remove`). |
| **Prädikate** | `can_delegate(flags: UInt16) -> Bool` | Prüft `CAP_DELEGATE`. |
| **Prädikate** | `can_revoke(flags: UInt16) -> Bool` | Prüft `CAP_REVOKE`. |
| **Prädikate** | `is_borrowed(flags: UInt16) -> Bool` | Prüft `CAP_BORROWED`. |
| **Prädikate** | `can_mutate(flags: UInt16) -> Bool` | Erfordert **sowohl** `CAP_MUTABLE` als auch `CAP_WRITE`. |
| **Prädikate** | `can_execute(flags: UInt16) -> Bool` | Prüft `CAP_EXECUTE`. |
| **Delegation** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Liefert `Maybe.Some(requested)` genau dann, wenn `can_delegate(parent_caps)` und `has_all_capabilities(parent_caps, requested)`; sonst `Maybe.None`. |
| **Widerruf** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Liefert `Maybe.Some(caps & !to_revoke)` genau dann, wenn `can_revoke(caps)`; sonst `Maybe.None`. |
| **Voreinstellungen** | `owned_capabilities() -> UInt16` | Liefert `CAP_OWNED`. |
| **Voreinstellungen** | `shared_borrow_capabilities() -> UInt16` | Liefert `CAP_BORROW_SHARED`. |
| **Voreinstellungen** | `mutable_borrow_capabilities() -> UInt16` | Liefert `CAP_BORROW_MUT`. |
| **Validierung** | `validate_read(flags: UInt16) -> Bool` | Erfordert `CAP_READ`. |
| **Validierung** | `validate_write(flags: UInt16) -> Bool` | Erfordert sowohl `CAP_WRITE` als auch `CAP_MUTABLE`. |
| **Validierung** | `validate_execute(flags: UInt16) -> Bool` | Erfordert `CAP_EXECUTE`. |
| **Packen** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Packt die Epoche in die Bits 16..31 und Capabilities in die Bits 0..15. |
| **Packen** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Extrahiert die obere 16-Bit-Epoche aus einem Referenzwort. |
| **Packen** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Extrahiert die unteren 16-Bit-Capabilities aus einem Referenzwort. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // kein CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Eingebettet in die **unteren** 16 Bits des Felds `epoch_and_caps` von
Referenzen — `unpack_caps` ist `(epoch_and_caps & 0xFFFF) as UInt16`.
`Database with [Read]` kompiliert zu einer Referenz, bei der nur `CAP_READ`
gesetzt ist; Versuche, eine Schreibmethode aufzurufen, treffen auf eine
Prüfung zur Kompilierzeit gegen die erforderliche Capability-Menge der Methode.

---

## `GenerationalArena` {#generationalarena}

Eine **Bump-Arena über Bytes**, keine Slotmap: Sie ist nicht generisch, gibt
Rohadressen (`Int`) statt typisierter Handles zurück, und es gibt weder `ArenaHandle`,
`insert`, `get` noch `remove`. Nichts wird einzeln freigegeben — `reset()`
gibt sämtliche ausgemusterten Chunks frei, verwendet den aktiven Puffer wieder und erhöht
einen einzigen gemeinsamen Generationszähler, um auf einen Schlag jede ausstehende Referenz
in die Arena zu invalidieren.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // Adresse; 0 bei Fehlschlag
a.alloc_aligned(size: Int, alignment: Int) -> Int // kein automatisches Wachstum auf diesem Pfad
a.reset()                     // gibt ausgemusterte Chunks frei, nutzt aktiven Puffer wieder, erhöht Generation
a.destroy()                   // gibt alle Chunks frei und markiert die Arena als zerstört

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Bump-Position über Chunks hinweg innerhalb einer Generation sichern und zurücksetzen.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false, wenn veraltet oder reset() dazwischenlag
```

### Gepinntes Chunk-Wachstum {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` erzeugt eine Arena fester Größe über
`ArenaConfig.fixed(capacity)`. Bei der Konstruktion mit einer wachstumsfähigen
`ArenaConfig` (etwa `ArenaConfig.default()` oder `ArenaConfig.custom(initial, max, growth)`)
nutzt `alloc(size)` **gepinntes Chunk-Wachstum** (*chunked pinning growth*): Kann der aktive
Chunk eine Anforderung nicht erfüllen, alloziert die Arena einen neuen genullten Chunk und
pinnt den vorherigen Chunk an Ort und Stelle, statt bisherigen Speicher zu verschieben oder
freizugeben. Bestehende Rohzeiger und interne `ArenaRegion`-Handles bleiben daher an ihren
exakten Adressen gültig, bis sie über `restore()` zurückgesetzt, über `reset()` invalidiert
oder über `destroy()` freigegeben werden.

- `alloc(size)` wächst bis zu `config.max_capacity` über alle lebenden Chunks hinweg;
  `max_capacity == 0` in `ArenaConfig.custom` wählt **unbegrenztes Wachstum** (nur begrenzt
  durch OS-Allokation und Ganzzahlgrenzen).
- `alloc_aligned(size, alignment)` löst **kein** automatisches Wachstum aus — es gibt `0`
  zurück, wenn die ausgerichtete Allokation die Kapazität des aktiven Chunks übersteigt (oder
  wenn `alignment` nicht positiv oder keine Zweierpotenz ist). Dimensionieren Sie die
  Anfangskapazität vorab, wenn Allokationen eine Ausrichtung oberhalb von `ARENA_ALIGNMENT`
  erfordern.
- `used()` und `capacity()` melden Gesamtwerte über **alle lebenden Chunks**
  (aktiver Chunk plus ausgemusterte gepinnte Chunks).
- `remaining()` meldet die verbleibenden Bytes des **aktiven Chunks** vor einem Wachstum
  (`active_capacity - active_used`).
- `contains_ptr(ptr)` prüft die Adresszugehörigkeit über den aktiven Chunk sowie alle
  ausgemusterten gepinnten Chunks hinweg (reine Adressprüfung; die Generation wird dabei
  nicht validiert).

### Snapshots, Reset und Freigabe {#snapshots-reset-and-teardown}

`snapshot()` erfasst die Position der Arena über Chunks hinweg (insgesamt genutzte Bytes,
Index des aktiven Chunks, Offset im aktiven Chunk, Allokationszähler, Generation und
Rückspul-Revision). `restore(snap)` spult über Chunk-Grenzen hinweg zurück, wenn die Arena
nach dem Snapshot gewachsen ist: Es gibt den aktiven Chunk sowie alle neueren ausgemusterten
Chunks frei, stellt den Chunk des Snapshots wieder als aktiv her und rollt dessen Bump-Zeiger
und `alloc_count` zurück. `restore` gibt `false` zurück, wenn der Snapshot veraltet ist
(andere Arena, dazwischenliegendes `reset()` oder `destroy()`, oder ein Snapshot aus einem
verworfenen Rückspul-Zweig).

`restore` spult zurück, **ohne** die Generation zu erhöhen, sodass Rohreferenzen in den
zurückgerollten Bereich adressungültig werden (und freigegebene Chunks aus dem Speicher-Mapping
entfernt werden), ohne an einer CBGR-Generationsprüfung zu scheitern; interne
`ArenaRegion`-Handles zeichnen zudem Rückspul-Revisionen auf, damit verworfene Allokationen
niemals wiederbelebt werden. `reset()` ist die Operation, die die Generation vorrückt, sodass
CBGR veraltete Referenzen erkennt: Es gibt alle ausgemusterten Chunks frei, nullt die
Buchführung ausgemusterter Chunks, setzt den Bump-Zeiger des aktiven Puffers und `alloc_count`
auf `0` zurück, behält dabei den aktiven Puffer für die Wiederverwendung gemappt und erhöht
`generation` sowie `reset_count`.

`GenerationalArena` besitzt keine `Drop`-Implementierung: Rufen Sie `destroy()` explizit auf,
um sowohl ausgemusterte Chunks als auch den aktiven Puffer freizugeben und die Arena als
zerstört zu markieren (`is_destroyed() == true`).

`GenerationalArena` implementiert **nicht** `Allocator` — um einen Bump-Allokator für einen
Gültigkeitsbereich einzurichten, verwenden Sie `MemStackAllocator` (siehe
[der kontextbezogene Allokator](#context-scoped-allocator)).

Arenas sind die idiomatische Wahl für:
- AST-Bäume (Parser-Lebensdauern)
- Spiel-Engine-Objekte (Frame-bezogen)
- Anfragebezogene Daten (Webserver-Tasks)

### Konfiguration — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // Bytes
    max_capacity:     Int,    // Bytes; 0 = unbegrenztes Wachstum
    growth_factor:    Int,    // Prozent; 200 = Verdopplung bei Wachstum
};
```

| Konstruktor | Initial / Max / Wachstum |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200 % (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100 % (kein Wachstum) |
| `ArenaConfig.custom(initial, max, growth)` | explizite Bytes; `max == 0` erlaubt unbegrenztes Wachstum |

### Fehler — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // menschenlesbarer Formatierer
```

Implementiert `Display` (leitet über `.message()`), `Debug` (gibt den
Variantennamen und geschweifte Klammern für Nutzdaten aus), `PartialEq` und `Eq`.

### Konstanten {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200 % = Verdopplung
const ARENA_ALIGNMENT:        Int = 8;            // 64-Bit-Wort
const ARENA_GEN_INITIAL:      Int = 1;            // entspricht CBGR GEN_INITIAL
```

---

## Segment-Allokator (intern) {#segment-allocator-internal}

```verum
// Partitionierungskonstanten
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Slice-Zustandsbytes
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Segmentarten
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // Alias
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // neben SliceInfo pro Slice
```

Allokationen werden in `BIN_COUNT` (73) Größenklassen mit ~12,5 % Abstand
gruppiert (`SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`, `QUEUE_COUNT`,
`SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`,
`HUGE_SIZE_THRESHOLD`, `PageKind`, `SizeClassStats` sowie die Hilfsfunktionen
`size_to_bin`, `bin_to_size`, `slices_for_bin`, `page_size_for_bin`,
`blocks_per_page`, `aligned_size`, `is_small_size`, `is_medium_size`,
`is_large_size`, `is_huge_size`, `page_kind_for_bin`, `optimal_bin`,
`fragmentation_percent` in `size_class.vr`). Kleine Objekte stammen aus
Thread-lokalen Segmenten über `segment_alloc`; mittlere und große Allokationen
werden getrennt verwaltet.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// Lebenszyklus
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Freelist-Zeigerkodierungsschlüssel (re-exportiert aus `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Allokation (Stufe 0: über CBGR `cbgr_alloc` statt direkt)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Beobachtbarkeit
get_heap_stats() -> HeapStats
```

`heap_alloc` liefert `(ptr, generation, epoch)`. Bei einer Slab-Allokation ist die Generation die Basisgeneration der Seite plus ihr Slot-Zähler. Eine dedizierte Huge-Allokation entnimmt beide Werte dem Segment-Header. Übergeben Sie die gespeicherte Generation und Epoche an `heap_free_validated`. Jede Heap-Operation leiht den Heap des aktuellen Threads für die Dauer des Aufrufs aus. Ein Aufrufer, der mit `get_heap` eine veränderliche Referenz entnimmt, muss sie vor der nächsten Heap-Operation oder dem Herunterfahren freigeben. Die erste Allokation bezieht die aktuelle Thread-ID vom Betriebssystem. Eine nicht verfügbare ID führt zu `ThreadIdUnavailable`. Das Lesen von Statistiken lässt einen nicht initialisierten Heap unberührt.

`init_encoding_keys()` initialisiert den Prozess-Heap-Zeigerkodierungsschlüssel (`ENCODE_KEY`) aus der OS-Entropiequelle über `core.sys.common.random_bytes`, führt dabei eine begrenzte Wiederholung von höchstens 2 Versuchen für einen von null verschiedenen Schlüssel durch und installiert ihn per atomarem Compare-and-Swap (`AcqRel`/`Acquire`). Der Aufruf ist idempotent, und jede initialisierte Slab-Seite besitzt ihren gewählten Schlüssel selbst, sodass erneute Entropieversuche bestehende Freelist-Verkettungen nicht ungültig machen können. `encoding_keys_are_seeded() -> Bool` ist ein 1-Bit-Statusprädikat, das meldet, ob der Prozess-Heap-Zeigerkodierungsschlüssel initialisiert wurde, ohne Schlüsselbits offenzulegen. Beide Funktionen werden aus `core.mem` re-exportiert.

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // jedes Feld null — Bootstrap-Initialisierer
```

### Fehler — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | menschenlesbar |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | `From`-Implementierung |

Implementiert `Display` (leitet über `.message()`), `Debug` und `Eq`
(variantenweise; Varianten mit Nutzdaten vergleichen die Nutzdaten).

### Konstanten {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (sperrfreier Fast-Path)
const PAGE_HEADER_SIZE:          Int    = 128;   // deklariert in size_class.vr,
                                                 // wo blocks_per_page sie nutzt

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Jeder Thread besitzt seinen Heap. Eine thread-übergreifende Freigabe fügt den zurückgegebenen Block in die atomare Liste seiner besitzenden Seite ein.

Jede Slab-Seite reserviert 128 Bytes (`PAGE_HEADER_SIZE`) für ihren
`HeapPageHeader`. Auf ihren zusammenhängenden Blockspeicher folgt ein
Generationsbyte pro Block. `blocks_per_page(bin)` berücksichtigt beide
Bereiche. Eine 64-KiB-Seite fasst 7.267 Acht-Byte-Blöcke.

`PageQueue.peek()` liefert die gemappte Adresse der vordersten Seite. Die unsicheren Methoden `push_front`, `push_back` und `remove` erfordern eine exklusiv besessene Queue. Eine eingehängte Seite muss bis zum Entfernen an derselben Adresse gemappt bleiben. Das Entfernen einer Seite, die zu einer anderen Queue gehört, liefert `false` und lässt beide Queues unverändert.

---

## CBGR-Fehlertypen {#cbgr-error-types}

Die Referenzvalidierungs-Oberfläche gibt zwei Fehlertypen zurück: den Record `UseAfterFreeError` und den 4-Varianten-Summentyp `RevocationError`.

### `UseAfterFreeError` — Record-Typ {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` liefert die in der Referenz gespeicherte Generation und Epoche.
`actual_snapshot()` liefert `Maybe.Some((generation, epoch))`, wenn die Prüfung
beide Werte beobachtet hat. Eine Nullreferenz, eine Capability-Verweigerung, eine
Eigentümer-Abweichung oder eine Allokationsprüfung, die nur einen booleschen Wert
zurückgab, trägt `Maybe.None`. `type_name()` benennt den Werttyp. `message()` beschreibt
die Ablehnung.
Implementiert `Display`, `Debug`, `PartialEq` und `Eq`.

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

Verwenden Sie `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`,
wenn beide beobachteten Werte vorliegen. `null_pointer(type_name)` und
`capability_violation(capability, type_name)` konstruieren die entsprechenden
Diagnosen. `Display` und `Debug` schließen die Meldung ein.

### `RevocationError` — 4-Varianten-Summentyp {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

Implementiert `Display`, `Debug`, `PartialEq` und `Eq`.

---

## Capability-Audit-Ring {#capability-audit-ring}

Das CBGR-System zeichnet jeden Capability-Zustandsübergang als
`CapEvent` auf und schreibt ihn in einen sperrfreien Single-Producer-/Multi-Consumer-Ring
(`cap_audit_ring.vr`). Beobachter — Panic-Post-Mortem-Handler,
Laufzeitmonitore und Debugger-UIs — lesen aktuelle Ereignisse
über `recent(n)`.

### `CapEventKind` — 6-Varianten-Tag {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // Capability widerrufen (z. B. write→read)
    | Attenuate      // Capability eingeschränkt (Teilmenge beibehalten)
    | RefIncr        // Referenzzähler-Inkrement
    | RefDecr        // Referenzzähler-Dekrement
    | GenBump        // Generationsfeld erhöht (Freigabepfad)
    | EpochAdvance   // überlaufsichere Epochenerhöhung
    ;
```

### `CapEvent` — 8-Felder-Record {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // beim Commit vom Ring vergeben; 0 = nicht committet
    ptr_id:              UInt64,    // CBGR-Benutzerzeigeradresse als stabile ID
    generation_before:   UInt32,
    generation_after:    UInt32,    // identisch, wenn das Ereignis sie nicht erhöht
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // identisch, wenn das Ereignis Caps nicht berührt
    timestamp_ns:        UInt64,    // monotone Uhr; 0 falls nicht unterstützt
};
```

Das letzte Feld ist ein **Zeitstempel**, keine Epoche — der Ring protokolliert, wann ein
Übergang stattfand; die Epoche ist nicht Bestandteil des Ereignisses.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | liefert seq=0 |
| `event.bumped_generation() -> Bool` | true für Revoke + GenBump |


`bumped_generation()` ist **artgesteuert**, nicht differenzgesteuert: Es liefert
genau dann `true`, wenn die Art `Revoke` oder `GenBump` ist, unabhängig davon, ob
sich die Generationenwerte vor und nach dem Ereignis tatsächlich unterscheiden. Diese
absichtsbasierte Semantik entspricht dem Doc-Comment-Vertrag und ist in der Audit-Suite
festgelegt.

### Ring-API {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // Zweierpotenz für effizientes Modulo

is_enabled() -> Bool
enable()                                         // idempotent
disable()
count() -> UInt64                                // letzte reservierte Sequenz seit Reset
recent(n: Int) -> List<CapEvent>                 // begrenzt durch min(n, Ring-Füllstand)

// Jeder Schreiber nimmt nur die Felder entgegen, die seine eigene Art ändern kann,
// und liefert die Commit-Sequenz (0, wenn der Ring deaktiviert ist).
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // global; ptr_id = 0

commit(event: CapEvent) -> UInt64                // gemeinsames Ende der Schreiber
```

`count()` liefert die zuletzt reservierte Sequenz. Ein Schreiber kann dieses Ereignis noch veröffentlichen, während der Zähler gelesen wird. Das Deaktivieren der Aufzeichnung bewahrt den Zähler und vorhandene Einträge.

`recent(n)` prüft höchstens 256 Slots und liefert Ereignisse in aufsteigender Sequenzreihenfolge. Eine nicht positive Anfrage liefert eine leere Liste. Ein Leser belegt einen Slot beim Kopieren der Nutzdaten und überspringt belegte oder überschriebene Slots. Jedes zurückgegebene Ereignis ist eine unabhängige Momentaufnahme, sodass spätere Commits und ein Test-Reset die bereits zurückgegebenen Inhalte bewahren.

An der Dach-Wurzel `core.mem` werden die präfixlosen Ring-Hilfsfunktionen
als `commit_cap_event`, `recent_cap_events`, `cap_event_count`,
`enable_cap_audit`, `disable_cap_audit` und `cap_audit_is_enabled` re-exportiert.

---

## Schreibgeschützte Diagnose {#read-only-diagnostics}

`core.mem.diagnostics` bildet die Introspektionsoberfläche — ohne mutierende
Operationen. Verwendet von Panic-Post-Mortem-Handlern, Laufzeitmonitoren
und Debugger-Integrationen.

### `MemHeaderView` — Momentaufnahme eines Allokations-Headers {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // untere 16 Bits von epoch_and_caps des Headers
    capabilities: UInt16,   // obere 16 Bits desselben Worts
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — Stack-Trace-Eintrag {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // leer, wenn Symbolauflösung fehlgeschlagen ist
    file:                Text,   // leer bei verfehlter Source-Map
    line:                Int,    // 1-basiert; 0 = unbekannt
    column:              Int,    // 1-basiert; 0 = unbekannt
    instruction_pointer: UInt64, // 0 ist der Sentinel für „kein Frame“
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // unsymbolisierter Frame
}
```

### Funktionen {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

Die Erzeugerseite (Schreiben von `MemHeaderView`-Momentaufnahmen durch den
Allokator bei jedem `cbgr_alloc`, Befüllen des Aufrufstacks aus VBC-Debug-Informationen)
liegt beim CBGR-Allokator und dem Interpreter-Debugger — diese werden gesondert getestet.

---

## Rohe Speicheroperationen {#raw-memory-operations}

Es gibt zwei Familien, und sie sind nicht gegeneinander austauschbar.

`core.intrinsics.memory` — referenzbasiert, auf das gleichnamige LLVM-Intrinsic
heruntergebrochen:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // überlappungssicher
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — **adress**basiert, mit einem in Verum
geschriebenen Interpreter-Fallback für Code, der eine Rohadresse statt
einer Referenz hält:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // überlappungssicher
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // NUL-terminiert
fn strcmp(a: Int, b: Int) -> Int
```

Beide umgehen CBGR. Verwenden Sie sie nur in Allokator-Implementierungen, an
FFI-Grenzen oder wenn Sie die Sicherheit anderweitig beweisen können.

Wenn 8-Byte-Rohwortoperationen (`ptr_read`, `ptr_write`) auf einen aus
`List<Int>.as_ptr()` / `as_mut_ptr()` oder aus dem Value-Slot-Heap-Speicher eines
`Deque<Int>` exportierten Zeiger zugreifen, verfolgt die Laufzeit den exportierten
Speicherbereich auf Tier 0 und Tier 1 (mit konsistenter Value-Slot-Kodierung und
-Dekodierung sowie Widerruf der Projektionen vor der Freigabe), ohne die gewöhnliche
Maschinenwort-Semantik für rohen `cbgr_alloc`-Speicher, gepackte `List<Byte>` oder
fremde Puffer zu verändern.

`core.base.memory.zero(&mut first, count)` erfordert einen `unsafe`-Bereich. Der
Aufrufer stellt eine exklusiv beschreibbare Allokation bereit, die `count` aufeinanderfolgende
Werte umfasst, und garantiert, dass Null-Bytes für jeden Wert eine gültige Repräsentation
bilden. `count` muss nichtnegativ sein und die Gesamtbyteanzahl muss in `Int` passen. Die
Operation überschreibt die vorherigen Werte, ohne deren Destruktoren auszuführen.

---

## Konstanten {#constants-3}

```verum
// AllocationHeader-Layout und -Flags (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// AllocationFlags-Bitkonstanten
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // Resync-Periode des Epochencaches

const SSO_CAPACITY:    Int = 23;              // core.text — Inline-Kapazität
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // d. h. 16 OS-Seiten zu je 4 KiB
```

`PAGE_SIZE` bezeichnet hier die Seite des **Allokators**, nicht die OS-Seite;
die 4096-Byte-Größe ist `core.sys.common.PAGE_SIZE` (ein `USize`).

---

## Fehler {#errors}

Die drei Fehlertypen sind jeweils einmal oben deklariert: `UseAfterFreeError`
und `RevocationError` unter [CBGR-Fehlertypen](#cbgr-error-types),
`AllocError` unter [das Allokator-Protokoll](#allocerror).

Bei einer CBGR-Verletzung unternimmt die Laufzeit Folgendes:
1. Sie konstruiert einen `UseAfterFreeError` mit vollständigem Diagnosekontext.
2. Sie ruft den installierten Panic-Handler auf (Standard: Abbruch mit Stack-Trace).

---

## CBGR-Ausführungsstufen {#cbgr-execution-tiers}

Der eigene Selektor von `core.mem` ist `CbgrTier` — vier Varianten, nicht zwei, und
es gibt weder `ExecutionMode` noch `current_mode()`:

```verum
type CbgrTier is
    | Interpreter    // vollständige Validierung
    | BaselineJit
    | OptimizingJit
    | Aot            // minimale Validierung
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

Die Laufzeitsonden befinden sich in `core.intrinsics.runtime.tier`:

```verum
fn is_interpreted() -> Bool    // nur unter dem VBC-Interpreter true
fn get_tier() -> UInt8         // 0 = VBC, 1 = JIT-Baseline,
                               // 2 = optimierender JIT, 3 = AOT
```

Unter AOT sind beide Kompilierzeit-Konstanten. Die Stufe beeinflusst, wie die CBGR-Prüfung
erzeugt wird, nicht ob sie läuft:

- **Interpreter**: Softwareprüfung bei jeder Dereferenzierung über die VBC-Opcodes
  `Deref` / `DerefMut` — der standardmäßig sichere Pfad, da der Interpreter
  jede Referenz unabhängig von der statischen CBGR-Stufe der Referenz validiert.
- **AOT**: Jede CBGR-Stufe wird auf eine eigene Codesequenz in LLVM IR
  heruntergebrochen. Stufe-0-Referenzen emittieren das Load-Compare-Branch-Muster;
  durch Escape-Analyse als sicher bewiesene Stufe-1-Referenzen werden zu einem
  direkten Load elidiert (0 ns); Stufe-2-Referenzen `&unsafe T` kompilieren
  ohne Prüfung zu einem direkten Load.

Es gibt keine JIT-Stufe dazwischen; ein Verum-Programm läuft entweder im
Interpreter oder als AOT-kompilierter nativer Code. `CbgrTier.BaselineJit`,
`CbgrTier.OptimizingJit` sowie die Werte `1` / `2` von `get_tier` sind
reservierte Namen, die weder ausgewählt noch zurückgegeben werden —
behandeln Sie eine Stufe ungleich null als „kompiliert“, nicht als „JIT-kompiliert“.

---

## Siehe auch {#cross-references}

- **[Sprache → Speichermodell](/de/docs/language/memory-model)** — die Darstellung aus Benutzersicht.
- **[Sprache → Referenzen](/de/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Sprache → CBGR](/de/docs/language/cbgr)** — konzeptionelles Modell.
- **[Architektur → CBGR-Interna](/de/docs/architecture/cbgr-internals)** — Datenstrukturen + Algorithmen.
- **[intrinsics](/de/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/de/docs/stdlib/sys)** — OS-seitiges `os_alloc` / `os_free` unter dem Segment-Allokator.