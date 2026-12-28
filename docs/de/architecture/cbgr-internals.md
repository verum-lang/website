---
sidebar_position: 5
title: "CBGR-Interna"
description: "Verum-Dokumentation: CBGR-Interna."
locale: "de"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "f143a7102b3349dc"
slug: "/de/docs/architecture/cbgr-internals"
---

# CBGR-Interna {#cbgr-internals}

Diese Seite behandelt das Laufzeit-Layout, die Validierungssequenz und die
Compile-Zeit-Hochstufungsanalysen hinter CBGR (Capability-basierte
Generationenreferenzen). Das benutzerseitige Modell finden Sie unter
[Sprache → CBGR](/de/docs/language/cbgr).

## Schnellstart {#quick-start}

Übergeben Sie eine verwaltete geteilte Ausleihe (`&SlotCounter`) und eine veränderliche Ausleihe (`&mut SlotCounter`) über Funktionsgrenzen hinweg, um die CBGR-Referenzsemantik direkt zu beobachten:

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## Datenstrukturen {#data-structures}

### AllocationHeader {#allocationheader}

32 Bytes, unmittelbar vor jeder CBGR-verfolgten Heap-Nutzlast
vorangestellt, 32-Byte-ausgerichtet (**eine halbe 64-Byte-Cache-Line** auf
x86_64 und aarch64). Sowohl der Stufe-0-Interpreter als auch die
Stufe-1-AOT-Laufzeit teilen dieses eine kanonische Layout, das in
`core/mem/header.vr` deklariert und durch die `ALLOCATION_HEADER_*`-Offset-Konstanten
in `crates/verum_common/src/layout.rs` festgelegt ist.

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // Offset  0 (4 B) — Nutzlastgröße in Bytes (ohne Header)
    alignment: UInt16,       // Offset  4 (2 B) — angeforderte Benutzer-Ausrichtung (validiert ≤ 4096)
    base_offset: UInt16,     // Offset  6 (2 B) — Header-Adresse − malloc-Basis (vorderer Versatz)
    generation: UInt32,      // Offset  8 (4 B) — CBGR-Generationenzähler (atomar)
    epoch_and_caps: UInt32,  // Offset 12 (4 B) — gepackt: Epoche (untere 16 Bits) + Capabilities (obere 16 Bits)
    type_id: UInt32,         // Offset 16 (4 B) — Laufzeit-Typbezeichner
    flags: UInt32,           // Offset 20 (4 B) — Allokations-Zustandsflags
    ref_count: UInt32,       // Offset 24 (4 B) — atomarer Referenzzähler (startet bei 1)
    total: UInt32,           // Offset 28 (4 B) — voller malloc-Bereich (vorderer Versatz + 32 + Benutzergröße)
};
```

`generation` (Offset 8) und `epoch_and_caps` (Offset 12) liegen
benachbart auf einer 8-Byte-Grenze, sodass
`load_generation_epoch_combined()` beide auf dem Hot-Path in einem
einzigen atomaren 64-Bit-`Acquire`-Ladevorgang lesen kann. Freigabe und
Widerruf aktualisieren den Header mit `Release`/`AcqRel`-Speicherordnung,
sodass die Sichtbarkeit für Leser ohne eine zusätzliche vollständige
Speicherbarriere garantiert ist.

### ThinRef\<T\> {#thinref}

16 Bytes (passt in zwei 64-Bit-Register). Wird für `T` mit bekannter
Größe auf Stufe 0 (`&T`) und Stufe 1 (`&checked T`) verwendet; Stufe 2
(`&unsafe T`) wird auf einen 8-Byte-Rohzeiger abgesenkt.

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // Offset  0 (8 B) — Zeiger auf die Benutzer-Nutzlast (Header bei ptr - 32)
    generation: UInt32,      // Offset  8 (4 B) — erwarteter Generationenzähler
    epoch_and_caps: UInt32,  // Offset 12 (4 B) — Capabilities (Bits 0–15) + Epoche (Bits 16–31)
};
```

### FatRef\<T\> {#fatref}

32 Bytes (eine halbe 64-Byte-Cache-Line). Wird verwendet, wenn `T` ohne
feste Größe ist (Slices, `dyn`-Protokollobjekte) oder für Subslice-Sichten,
die einen Byte-Offset von der Basisallokation mitführen.

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // Offset  0 (8 B) — Zeiger auf die Benutzer-Nutzlast
    generation: UInt32,        // Offset  8 (4 B) — erwarteter Generationenzähler
    epoch_and_caps: UInt32,    // Offset 12 (4 B) — Capabilities (Bits 0–15) + Epoche (Bits 16–31)
    metadata: Int,             // Offset 16 (8 B) — Slice-Länge oder dyn-Vtable-Zeiger
    offset_from_base: UInt32,  // Offset 24 (4 B) — Byte-Offset von der Basisallokation (für Subslices)
    reserved: UInt32,          // Offset 28 (4 B) — Slice-Speicherformat (0 = Wert-Slots, 1/2/4/8 = gepackte Ints, 0x84/0x88 = gepackte Floats)
};
```

## Prüfsequenz {#check-sequence}

Da die Benutzer-Nutzlast 32 Bytes hinter `AllocationHeader` beginnt
(`HEADER_SIZE = 32`) und `generation` an Offset `+8` innerhalb des
Headers liegt, befindet sich `header.generation` bei **`user_ptr - 24`**
(`-32 + 8`).

```verum
// Konzeptionelle Fast-Path-Prüfung passend zu core/mem/header.vr
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

Auf x86_64 wird der Fast-Path der Generationenprüfung wie folgt abgesenkt:

```asm
    mov    rax, [rdi]                 ; r.ptr laden (Benutzer-Nutzlast, 32 Bytes hinter AllocationHeader)
    mov    ecx, [rax - 24]            ; header.generation laden (Offset +8 im 32-Byte-Header)
    cmp    ecx, [rdi + 8]             ; mit r.generation vergleichen
    jne    .uaf_handler
    ret
```

Der CBGR-Validierungs-Fast-Path zielt auf ein **`< 15 ns`-Entwurfsbudget**
pro Stufe-0-Dereferenzierung ab (und `0 ns` Prüf-Overhead für Stufe 1
`&checked T` und Stufe 2 `&unsafe T` unter AOT).

## Allokator {#allocator}

Die Speicherschicht der Standardbibliothek (`core/mem/segment.vr`,
`core/mem/size_class.vr`, `core/mem/allocator.vr`) folgt einem
segmentierten Heap-Design im Mimalloc-Stil:

- **Segment** (`MemSegment`): 32 MiB virtueller Speicherbereich, unterteilt
  in 64-KiB-Slices, bedarfsorientiert (lazy) committet.
- **Seite** (`Page`): 64-KiB-Slab-Seite innerhalb eines Segments; jede Seite
  bedient eine Größenklasse.
- **Größenklassen** (`core/mem/size_class.vr`): 73 Bins (`BIN_COUNT = 73`)
  in Abständen von ~12,5 % von 8 Bytes bis 5 MiB, wobei Bin 73 sehr große
  Direktallokationen übernimmt.
- **Thread-lokaler Heap** (`AllocatorLocalHeap`): thread-lokaler Cache für
  lockfreie Fast-Path-Allokation und das Abarbeiten entfernter Freigaben.

Freigeben eines Objekts:
1. Widerruft `header.generation` atomar (durch Inkrementieren und
   Überlaufbehandlung über Epochen-Fortschaltung).
2. Koordiniert den Rückzug über `core/mem/hazard.vr`:
   - `Heap<T>.drop` prüft das Schnellpfad-Prädikat `hazard_domain_active()`
     (`TABLE != 0`). Wenn noch kein Thread einen Hazard-Pointer veröffentlicht
     hat, führt es `@intrinsic("heap_slot_drop", self.ptr)` und `cbgr_dealloc`
     direkt aus; bei aktiver Domäne delegiert es an
     `retire_cbgr_with_drop(ptr, drop_fn)`, das zunächst die Generation
     widerruft (`cbgr_invalidate`, `SeqCst`) und sowohl Nutzlastzerstörung als
     auch physische Freigabe aufschiebt, solange ein aktiver `HazardGuard` /
     `ThinRefGuard<T>` `ptr` schützt.
   - `cbgr_dealloc` leitet über `retire_cbgr_raw(ptr)` weiter, das bei
     inaktiver Hazard-Domäne direkt zu `cbgr_deallocate` verzweigt und
     andernfalls die Generation widerruft (`cbgr_invalidate`) sowie die
     physische Freigabe aufschiebt, solange `ptr` durch einen Hazard-Guard
     geschützt ist.
   - Schlägt die Allokation eines `RetiredNode` unter Speichermangel (OOM)
     fehl, während `ptr` geschützt ist, lassen sowohl `retire_cbgr_raw` als
     auch `retire_cbgr_with_drop` die Allokation widerrufen und unfreigegeben,
     statt aus `Drop` heraus abzuwickeln oder einen geschützten Block
     freizugeben.

Die prozessweite Hazard-Domäne (`GLOBAL_HAZARD_DOMAIN` / `HazardDomain`)
verwaltet bis zu `MAX_THREADS = 256` Cache-Line-ausgerichtete Thread-Zeilen
mit jeweils `HAZARD_POINTERS_PER_THREAD = 8` atomaren Zeiger-Slots sowie eine
lockfreie Rückzugsliste, die in Chargen ab `RETIRED_THRESHOLD = 64` (oder
explizit über `force_reclaim_all()` und `cleanup_thread_hazards()`) gescannt
wird. Ein Leser kann eine CBGR-Allokation explizit über `acquire_hazard`
veröffentlichen, ihre Quelle erneut prüfen und den `affine`-`HazardGuard`
(`ptr`, `is_protecting`, `release`, `release_in_place`, `Drop`) bis zum
letzten Zugriff behalten; ein Eigentümer, der eine Allokation aus der
gemeinsamen Veröffentlichung entfernt, übergibt sie an
`retire_hazard(ptr, size)`. Geschützte Leser und der zurückziehende
Eigentümer müssen an diesem Protokoll teilnehmen.

Die geprüfte Dereferenzierung über `ThinRef<T>.try_deref` und `deref_thin`
veröffentlicht einen `SeqCst`-Hazard-Pointer, bevor auf allen Ausführungsstufen
(einschließlich AOT) die vollständige Generations- und Epochenvalidierung läuft,
und gibt einen bereichsgebundenen `affine`-Guard `ThinRefGuard<T>` zurück
(`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` und `Drop`). Beim Drop von
`ThinRefGuard<T>` wird `HazardGuard.release_in_place()` aufgerufen, das den
Hazard-Slot (`SeqCst`) löscht und bei `RETIRED_COUNT != 0`
`force_reclaim_all()` ausführt, sodass aufgeschobene Nutzlastzerstörung und
physische Freigabe deterministisch erfolgen, sobald der letzte schützende
Guard freigegeben wird, während abgeleitete Ausleihen statisch an den
Gültigkeitsbereich des Guards gebunden bleiben.

## Generationen-Überlauf {#generation-wraparound}

Generationen sind 32-Bit-Werte (`GEN_INITIAL = 1` bis
`GEN_MAX = 0xFFFF_FFFE`, wobei `0` für `GEN_UNALLOCATED` reserviert ist),
die nach ~4,29 Milliarden Allokationen auf demselben Slot überlaufen können.

**Lösung**: 16-Bit-Epochen (`UInt16`), gespeichert in den unteren 16 Bits
von `AllocationHeader.epoch_and_caps` (Offset 12) und gespiegelt in den
oberen 16 Bits von `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`.
Wenn `AllocationHeader.increment_generation` `GEN_MAX` erreicht, führt es
folgende Schritte aus:

1. Erhöht atomar die 16-Bit-Epoche über eine CAS-Schleife auf
   `epoch_and_caps` (wobei die obere 16-Bit-Capability-Maske erhalten
   bleibt und bei einem `UInt16`-Überlauf bei `0xFFFF` ein Panic ausgelöst
   wird, statt stillschweigend überzulaufen und ABA-Aliasing zu erzeugen).
2. Setzt `generation` per CAS auf `GEN_INITIAL` zurück.
3. Benachrichtigt den globalen Epochen-Manager
   (`core.mem.epoch.notify_generation_wraparound` in `core/mem/epoch.vr`).

Jede veraltete Referenz, die noch die vorherige Epoche trägt, scheitert bei
ihrer nächsten Dereferenzierung an der Validierung, selbst wenn der
32-Bit-Generationenzähler wieder denselben Wert erreicht.

## Capability-Bits {#capability-bits}

Die unteren 8 Bits des 16-Bit-Felds `capabilities` (obere 16 Bits von
`AllocationHeader.epoch_and_caps`, untere 16 Bits von
`ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`) kodieren eine
monoton abgeschwächte Speicher-Capability-Menge (`MemCapability` in
`core/mem/capability.vr`):

| Bit | Name | Bedeutung |
|-----|------|-----------|
| 0 | `CAP_READ` | Lesezugriffe erlaubt (bei einer lebenden Referenz immer gesetzt) |
| 1 | `CAP_WRITE` | Schreibzugriffe erlaubt |
| 2 | `CAP_EXECUTE` | Das Ziel ist aufrufbar (Funktionszeiger) |
| 3 | `CAP_DELEGATE` | Die Referenz kann Unterreferenzen erzeugen |
| 4 | `CAP_REVOKE` | Der Inhaber kann ausstehende Kopien widerrufen |
| 5 | `CAP_BORROWED` | Dies ist eine Ausleihe, kein Eigentümer |
| 6 | `CAP_MUTABLE` | `&mut`-Semantik (exklusiver Zugriff) |
| 7 | `CAP_NO_ESCAPE` | Optimierungshinweis: kann die Funktion nicht verlassen |

**Monotone Abschwächung**: Capabilities können beim Weiterreichen einer
Referenz nur *entfernt* werden — eine `Database.readonly()`-Transformation
löscht `CAP_WRITE` einmalig und das Ergebnis kann es niemals
zurückerlangen. Der Compiler erzwingt dies an jedem Konvertierungspunkt,
und die Laufzeit-Header-Abschwächung (`AllocationHeader.attenuate_capabilities`)
wendet eine atomare `fetch_and`-Maske an, sodass nebenläufige Threads
entfernte Bits nicht wiederherstellen können.

Ein schreibgeschützter Dispatch prüft das erforderliche Bit:

```verum
assert(has_capability(caps, CAP_WRITE));
```

Die Prüfung wird auf ein einzelnes bitweises AND und einen bedingten Sprung
abgesenkt.

## Suite der Compile-Zeit-Analysen {#compile-time-analysis-suite}

Die Stufenentscheidungen, die es dem Compiler ermöglichen, `&checked T`
anstelle des Standard-Stufe-0-`&T` auszugeben, stammen aus einer Reihe von
Analysen in `verum_cbgr`:

| Modul | Rolle |
|-------|-------|
| `tier_analysis.rs`          | einheitliche API — führt die folgenden Ergebnisse zu Stufenentscheidungen pro Referenz zusammen |
| `escape_analysis.rs`        | Vorwärts-Datenfluss; vier Zustände: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | verfeinert `Escapes` mit Herkunftsdaten für SBGL-Entscheidungen |
| `ownership_analysis.rs`     | verfolgt Move/Borrow/Consume pro Referenz |
| `concurrency_analysis.rs`   | Data-Race-Erkennung gesteuert durch `Send`/`Sync` |
| `lifetime_analysis.rs`      | klassisches Borrow-Checking |
| `nll_analysis.rs`           | nicht-lexikalische Lebensdauern (feingranulare Regionen-Inferenz) |
| `polonius_analysis.rs`      | Polonius-artige Ursprungsverfolgung für schwierige Fälle |
| `dominance_analysis.rs`     | dominatorbasierte Hochstufung |
| `points_to_analysis.rs`     | Andersen-artiger Points-to-Graph |
| `smt_alias_verification.rs` | SMT-gestützte Alias-Beweise, wenn die übrigen Analysen unentschieden sind |

Die Pipeline führt Referenzen durch jede Analyse und erzeugt ein
`TierAnalysisResult`, das Entscheidungen pro `RefId` zusammen mit
Statistiken für den Stufenverteilungsbericht des Optimierers aufzeichnet.

### Hochstufungsregel {#promotion-rule}

Nur Referenzen, die als `NoEscape` klassifiziert sind, kommen für eine
SBGL-Hochstufung (stack-backed generation-less, stackgestützt ohne
Generationenprüfung) infrage. `MayEscape` und `Escapes` verbleiben auf
Stufe 0. Wenn rein syntaktische Analysen nicht eindeutig sind, fragt
`smt_alias_verification.rs` den SMT-Solver, ob zwei Referenzen aliasen
können — alles unterhalb eines Nicht-Aliasing-Beweises fällt auf Stufe 0
zurück.

## Latenzbudgets {#latency-budgets}

CBGR ist auf strikte benutzerseitige Latenz- und Speicherbudgets
ausgelegt:

| Operation | Entwurfsbudget | Hinweise |
|-----------|----------------|----------|
| Stufe-0-`&T`-Deref-Prüfung | `< 15 ns` | Einmaliges Laden-Vergleichen-Verzweigen gegen `header.generation` bei `[ptr - 24]` (oder kombinierter 64-Bit-Ladevorgang von `generation` + `epoch_and_caps`). |
| Stufe-1-`&checked T`-Deref | `0 ns` Prüf-Overhead | Direktes Laden nach Compile-Zeit-Escape-/Dominanz-Hochstufung. |
| Stufe-2-`&unsafe T`-Deref | `0 ns` Prüf-Overhead | Rohes 8-Byte-Zeiger-Laden innerhalb von `unsafe`. |
| Speicher-Overhead | `< 5%` Zielwert | 32-Byte-`AllocationHeader` (halbe Cache-Line) + 16-Byte-`ThinRef<T>`. |
| Allokations-/Freigabe-Fast-Path | Lockfrei pro Thread | Bedient aus `AllocatorLocalHeap`-64-KiB-Seiten mit atomarem `generation`-Inkrement bei Freigabe. |

## VBC-Stufen-Opcodes {#vbc-tier-opcodes}

Jede Stufe ist eine eigene VBC-Instruktion, sodass die Stufenentscheidung
bis hinunter zum Bytecode sichtbar bleibt — sowohl der Stufe-0-Interpreter
als auch die Stufe-1-AOT-Lowering-Pipeline lesen dieselben Opcodes:

| Opcode | Mnemonik | Bedeutung |
|--------|----------|-----------|
| 0x70 | `Ref`           | Stufe-0-unveränderliche Ausleihe |
| 0x71 | `RefMut`        | Stufe-0-veränderliche Ausleihe |
| 0x72 | `Deref`         | Dereferenzierung mit CBGR-Validierung |
| 0x73 | `DerefMut`      | veränderliche Dereferenzierung mit Validierung |
| 0x74 | `ChkRef`        | explizite Validierungsprüfung (Guard) |
| 0x75 | `RefChecked`    | Stufe 1 — vom Compiler als sicher bewiesen, 0 ns Prüf-Overhead in AOT |
| 0x76 | `RefUnsafe`     | Stufe 2 — unsicher, 0 ns Prüf-Overhead in AOT |
| 0x77 | `DropRef`       | Referenz verwerfen (nur Buchführung) |
| 0x7A | `RefLocal`      | typisierte stack-lokale Skalarreferenz (Alloca-Adresse in AOT) |
| 0x7B | `RefObj`        | typisierte Heap-Objektreferenz (Zeiger-Durchreichung in AOT) |
| 0x7C | `RefCheckedMut` | Stufe-1-veränderliche Referenz |
| 0x7D | `RefUnsafeMut`  | Stufe-2-veränderliche Referenz |

### Stufenverhalten über Ausführungsmodi hinweg {#tier-behaviour-across-execution-modes}

| Modus                | Stufe-0-Deref | Stufe-1-Deref | Stufe-2-Deref |
|----------------------|---------------|---------------|---------------|
| Stufe-0-Interpreter  | vollständige Prüfung | vollständige Prüfung (Sicherheit zuerst) | vollständige Prüfung (Sicherheit zuerst) |
| Stufe-1-AOT (LLVM, Debug)   | vollständige Prüfung | direktes Laden | direktes Laden |
| Stufe-1-AOT (LLVM, Release) | vollständige Prüfung, elidiert wo die Escape-Analyse Sicherheit beweist | direktes Laden | direktes Laden |

Der Interpreter validiert *jede* Dereferenzierung unabhängig von der
Stufe absichtlich — er ist der standardmäßig sichere Ausführer. Stufe 1
und Stufe 2 entfalten ihren Vorteil von `0 ns` Prüf-Elision unter
Stufe-1-LLVM-AOT, wo die Prüfung statisch wegbeweist wird. Die
Produktionsausführung nutzt diese beiden Stufen (Stufe-0-VBC-Interpreter
und Stufe-1-LLVM-AOT, mit MLIR-AOT für GPU-Kernel); experimentelle
JIT-Einstiegspunkte existieren in `verum_compiler` und
`verum_codegen::mlir::jit` für die interaktive Entwicklung, nicht jedoch
als Produktionsstufe.

### MLIR-Lowering {#mlir-lowering}

Der `verum`-MLIR-Dialekt spiegelt die VBC-CBGR-Operationen wider (`crates/verum_codegen/src/mlir/dialect/cbgr.rs`):

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

Beim LLVM-Lowering (`crates/verum_codegen/src/llvm/vbc_lowering.rs`) wird
jedes `verum_vbc::types::CbgrTier` auf das entsprechende `RefTier` abgebildet:

- `CbgrTier::Tier0` (`RefTier::Tier0`) — verwaltete Referenz; emittiert eine
  vollständige Validierung gegen den `core/mem`-Header-Vertrag.
- `CbgrTier::Tier1` (`RefTier::Tier1`) — vom Compiler bewiesenes `&checked T`;
  senkt auf ein direktes Laden ohne Generationsprüfung ab.
- `CbgrTier::Tier2` (`RefTier::Tier2`) — vom Programmierer bewiesenes `&unsafe T`;
  senkt auf ein ungeprüftes rohes Laden ab.

## Threads und Nebenläufigkeit {#threads-and-concurrency}

CBGR ist auf dem Fast-Path lockfrei ausgelegt:

- Ein thread-lokaler Heap vermeidet Kontention.
- Generationen sind atomare Ladevorgänge (auf x86_64-TSO sind keine
  Speicherbarrieren nötig).
- Hazard Pointer (`core/mem/hazard.vr`) schützen nebenläufige Leser vor
  vorzeitiger Speicherfreigabe.

Auf schwach geordneten Architekturen (aarch64) sorgen `Acquire`-Ordnung
beim Dereferenzieren sowie `Release`/`AcqRel`-Ordnung bei Freigabe und
Widerruf für die erforderliche Thread-übergreifende Sichtbarkeit.

## Konfigurationsschalter der Analysen {#analysis-configuration-knobs}

CBGR liefert eine einheitliche Konfigurationsoberfläche über jeden
statischen Analysepass hinweg. **Jedes unten aufgeführte Gate wird vom
Konsumentencode beachtet** und durch einen Unit-Test im entsprechenden
Analysemodul abgesichert — der benutzerseitige Vertrag lautet: „Feld
setzen, Unterschied beobachten“.

Die Konfigurationen teilen eine einheitliche Struktur:

* Jede `*Config` trägt produktionstaugliche Standardwerte.
* Wo dieselbe Konfiguration mehrere Ausprägungen besitzt (aggressiv vs.
  konservativ vs. deaktiviert), stellen Factory-Konstruktoren sie bereit.
* Wo ein Ergebnis-Struct existiert, spiegelt es die Konfigurations-Booleans
  über `*()`-Zugriffsmethoden wider, sodass Diagnose-Builder niemals den
  internen Zustand des Analysators erneut lesen müssen.
* Schwellenwertfelder im Stil von `min_confidence` filtern jede
  Warnungsklasse identisch (ein zentral angewendeter Filterpass pro
  Detektor).
* Begrenzungsfelder `max_*` mit dem Standardwert `0` bedeuten
  „unbegrenzt“; jeder positive Wert begrenzt die Analysekosten auf Kosten
  potenziell übersehener Einträge im abgeschnittenen Rest (inline in der
  Analysator-Quelle dokumentiert).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Feld                   | Standard | Was es steuert                                         |
|------------------------|----------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`   | Phase 1 (Lebensdauer-Erzeugung pro Referenz). Bei `false` überspringt der Analysator Phase 1 vollständig; nachgelagerte Phasen sehen eine leere `ref_lifetimes`-Map. Wird von Einbettern verwendet, die Lebensdauer-IDs aus einer vorgelagerten IR importieren. |
| `check_outlives`       | `true`   | Phase 4 (Constraint-Lösung). Bei `false` wird der Constraint-Vektor weiterhin bereitgestellt (Aufrufer mit eigenem Solver verarbeiten ihn), aber `violations` bleibt leer und `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true`   | Bereitgestellt über `LifetimeAnalysisResult.detailed_diagnostics()`. Diagnose-Builder werten dies aus, um zwischen ausführlicher (Span-/Region-/Kettendetails) und kompakter (einzeilige Zusammenfassung) Darstellung zu wählen. |
| `max_iterations`       | `1000`   | Obergrenze für die Lebendigkeits-Fixpunktschleife. Verhindert unbegrenzte Analysezeiten bei pathologischen CFGs. |

### `NllConfig` {#nllconfig}

| Feld                   | Standard | Was es steuert                                         |
|------------------------|----------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`   | Bereitgestellt über `NllAnalysisResult.two_phase_borrows_enabled()`. Diagnose-Builder nutzen dies zur Erklärung einer einphasigen Ausleihe-Ablehnung — bei `false` kann die Meldung vorschlagen, Zweiphasen-Ausleihen zu aktivieren; bei `true` ist die Ablehnung strukturell. |
| `polonius_mode`        | `false`  | Bereitgestellt über `NllAnalysisResult.polonius_mode()`. Markiert das Ergebnis für die nachgelagerte Polonius-Ursprungsverfolgung. |
| `max_iterations`       | `1000`   | Obergrenze sowohl für die Lebendigkeits- als auch für die Constraint-Solver-Fixpunktschleife. |
| `detailed_diagnostics` | `true`   | Bereitgestellt über `NllAnalysisResult.detailed_diagnostics()` für ausführliche vs. kompakte Darstellung. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Feld                 | Standard        | Was es steuert                                      |
|----------------------|-----------------|-----------------------------------------------------|
| `track_stack`        | `false`         | Bei `false` werden `AllocationKind::Stack`-Allokationen aus der Analyse herausgefiltert (Stack-Lebensdauer ist strukturell, nicht Heap-artig). |
| `track_temporaries`  | `false`         | Gleiche Form wie `track_stack` für `AllocationKind::Temporary` (Ausdrucks-Ergebnisallokationen). Einbetter, die sie verfolgen müssen, schalten dies gezielt ein. |
| `detect_leaks`       | `true`          | Leak-Erkennungspass. Bei `false` ist die Leak-Warnungsliste unabhängig vom Analysezustand leer. |
| `min_confidence`     | `0.5`           | Filtert jede Warnungsklasse (Double-Free, Use-after-Free, Leak), deren `confidence` unter dem Schwellenwert liegt. |
| `max_blocks`         | `0` (unbegrenzt)| Begrenzt den CFG-Blockdurchlauf in `extract_allocation_sites`. Kompromiss: begrenzte Analysekosten auf Kosten potenziell übersehener Allokationen im abgeschnittenen Rest. |

### `PoloniusConfig` {#poloniusconfig}

| Feld                   | Standard | Was es steuert                                         |
|------------------------|----------|--------------------------------------------------------|
| `max_iterations`       | `1000`   | Obergrenze für die Datalog-artige Fixpunktschleife in `compute_output_facts`. |
| `location_sensitive`   | `true`   | Bereitgestellt über `PoloniusAnalysisResult.is_location_sensitive()`. Diagnose-Builder werten dies bei der Erklärung einer Loan-Ablehnung aus — bei `false` kann die Meldung vorschlagen, die ortssensitive Analyse zu aktivieren; bei `true` ist die Ablehnung strukturell. |
| `check_moves`          | `true`   | Bereitgestellt über `PoloniusAnalysisResult.check_moves_enabled()`. Nachgelagerte Konsumenten, die den Analysator mit `MoveTracker`-Integration umschließen, prüfen dieses Flag vor der Abfrage des Trackers — `false` unterdrückt die Move-Fehlerklasse in der Diagnoseausgabe. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Feld                     | Standard | Was es steuert                                         |
|--------------------------|----------|--------------------------------------------------------|
| `enable_interprocedural` | `true`   | Funktionsübergreifende Escape-Analyse. Deaktivierung fällt auf konservative Ergebnisse pro Funktion zurück. |
| `max_iterations`         | `100`    | Obergrenze für die interprozedurale Fixpunktschleife. |

### `AbstractionConfig` (pfadsensitive Prädikatenabstraktion) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Feld                   | Standard | Was es steuert                                         |
|------------------------|----------|--------------------------------------------------------|
| `max_abstraction_level`| `4`      | Begrenzt die von `abstract_predicate` angeforderte Abstraktionsebene. Höher → aggressiver (weniger präzise). |
| `path_threshold`       | `50`     | `merge_similar_paths` überspringt Arbeit, wenn die Pfadanzahl unter diesem Wert liegt. |
| `use_z3_equivalence`   | `true`   | Steuert `check_equivalence_z3`. Bei `false` liefert die Methode die konservative Antwort „nicht beweisbar äquivalent“, ohne die SMT-Schicht aufzurufen (Statistikzähler wird weiterhin erhöht). Bereitgestellt über `z3_equivalence_enabled()`. |
| `use_subsumption`      | `true`   | Steuert `check_subsumption_z3` symmetrisch. Bereitgestellt über `subsumption_enabled()`. |
| `use_widening`         | `true`   | Hauptschalter über `abstract_level3`. Bei `false` fällt Ebene 3 auf Ebene 2 (kein Widening) zurück — bewahrt Präzision auf Kosten langsamerer Konvergenz bei tief verschachtelten Schleifen. Bereitgestellt über `widening_enabled()`. |
| `widening_threshold`   | `3`      | Wenn Widening aktiviert ist: nach so vielen Iterationen auf demselben Prädikat-Hash ausweiten. |
| `max_cache_size`       | `10000`  | Begrenzt die Abstraktions-, Äquivalenz- und Subsumptions-Caches, um das Speicherwachstum bei langen Läufen zu beschränken. |
| `incremental_merging`  | `true`   | Bereitgestellt über `incremental_merging_enabled()`. Externe Enumeratoren, die Pfadlisten erzeugen, werten dies aus, um zu entscheiden, ob Pfade während der Erzeugung in den Merger gefaltet werden (inkrementell) oder die vollständige Liste gesammelt und am Ende einmalig zusammengeführt wird. |

### `PromotionConfig` {#promotionconfig}

| Feld                   | Standard | Was es steuert                                         |
|------------------------|----------|--------------------------------------------------------|
| `enable_promotion`     | `true`   | Hauptschalter. Bei `false` fällt jede Referenz unabhängig von der Analyse auf `KeepManagedConservative` zurück. |
| `extra_conservative`   | `false`  | Fügt dem Hochstufungsurteil die Sicherheitsprüfungen für Async/Await-Übergänge und Ausnahmepfade hinzu. `aggressive()` löscht es; `conservative()` setzt es. |
| `allow_heap_promotion` | `false`  | Bei `false` (Standard) fällt eine Referenz mit `is_stack_allocated == false` auf `KeepManagedConservative` zurück, selbst wenn Dominanz- und Escape-Analyse zustimmen. Der sichere Standard — Heap-verwurzelte Hochstufungen benötigen eine zusätzliche Lebendigkeitsanalyse, die der Analysator für diese Referenz nicht erzeugt hat. `PromotionConfig::aggressive()` schaltet dies auf `true`. |
| `confidence_threshold` | `0.95`   | Informativer Konfidenzschwellenwert in der Hochstufungskonfiguration. |

Komfort-Konstruktoren:

| Konstruktor      | Wirkung |
|------------------|---------|
| `default()`      | Aktiviert mit dem sicheren Heap-Standard (keine Heap-Hochstufung). |
| `aggressive()`   | Aktiviert, erlaubt Heap-Hochstufung, niedrigerer Konfidenz-Schwellenwert (`0.80`). |
| `conservative()` | Aktiviert mit gesetztem `extra_conservative` und einem strengen Konfidenz-Schwellenwert (`0.99`). |
| `disabled()`     | Hauptschalter aus — jede Referenz bleibt verwaltet. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Feld                 | Standard        | Was es steuert                                        |
|----------------------|-----------------|-------------------------------------------------------|
| `detect_data_races`  | `true`          | Race-Erkennungspass. `false` liefert eine leere Data-Race-Warnungsliste. |
| `detect_deadlocks`   | `true`          | Lock-Zyklen-Erkennung. `false` liefert eine leere Deadlock-Warnungsliste. |
| `check_thread_safety`| `true`          | Send/Sync-Oberflächenscan. |
| `min_confidence`     | `0.5`           | Filtert jede Warnung, deren `confidence` unter dem Schwellenwert liegt. |
| `max_accesses`       | `0` (unbegrenzt)| Begrenzt die Speicherzugriffsliste des Analysators. Sobald das Limit erreicht ist, kehrt `extract_accesses` vorzeitig zurück. |

### `EnhancedContextConfig` (kontextsensitive Analyse) {#enhancedcontextconfig-context-sensitive-analysis}

| Feld              | Standard | Was es steuert                                      |
|-------------------|----------|-----------------------------------------------------|
| `flow_sensitive`  | `false`  | Bereitgestellt über `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Nachgelagerte Analysen, die pro Fluss einen Zustand pflegen, prüfen dies, um zu entscheiden, ob die Flusszustands-Map installiert oder übersprungen wird. |
| `adaptive_depth`  | `false`  | Bei `true` installiert `with_config` eine `AdaptiveDepthPolicy::new(default_depth, max_depth)`, sodass der abhängige Slot aktiv wird. Bereitgestellt über `adaptive_depth_enabled()`. |
| `compression`     | `false`  | Bei `true` installiert `with_config` einen frischen `ContextCompressor`, sofern keiner gesetzt ist; bereits vorhandene benutzerdefinierte Kompressoren bleiben erhalten. Bereitgestellt über `compression_enabled()`. |
| `default_depth`   | `3`      | Standard-Analysetiefe bei `adaptive_depth == false`. Bereitgestellt über `default_depth()`. |
| `max_depth`       | `10`     | Harte Obergrenze für die Kontexttiefe (Sicherheitsprüfung). Bereitgestellt über `max_depth()`. |

Der Komfort-Konstruktor `EnhancedContextConfig::all_enabled()` setzt die
drei Booleans auf `true` und behält die Tiefen-Standardwerte (`3` / `10`)
bei. Der Aufruf von `with_config(EnhancedContextConfig::all_enabled())`
auf einem frischen `ContextSensitiveAnalyzer::new()` erzeugt dieselbe
effektive Form wie der Konstruktor `with_all_enhancements()` — `depth_policy`
und Kompressor werden automatisch installiert.

### `ParallelConfig` (kontextsensitive parallele Analyse) {#parallelconfig-context-sensitive-parallel-analysis}

| Feld             | Standard          | Was es steuert                                         |
|------------------|-------------------|--------------------------------------------------------|
| `threshold`      | `10`              | `should_parallelize` liefert nur dann `true`, wenn die Eingabegröße diesen Wert erreicht. Unterhalb des Schwellenwerts läuft `analyze_parallel` sequentiell. |
| `max_threads`    | `0` (Rayon-Standard) | Bei `> 0` installiert `analyze_parallel` einen eigenen `rayon::ThreadPool`, der für die Dauer des Aufrufs auf diese Anzahl von Workern begrenzt ist. Fehler beim Pool-Aufbau fallen auf den globalen Pool zurück. |
| `work_stealing`  | `true`            | Dokumentierte Ausprägung. Der zugrunde liegende Scheduler von Rayon arbeitet immer mit Work-Stealing; die Zugriffsmethode `work_stealing_enabled()` existiert für Diagnosen, die die deklarierte Ausprägung anzeigen. |

### `ValueTrackingConfig` (Konkretwert-Verfolgung für Escape-Verfeinerung) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Feld                           | Standard | Was es steuert                                     |
|--------------------------------|----------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`   | Konkretwert-Schreibvorgänge in `propagate_constant`, der Konstanten-Fast-Path in `propagate_binop` und der Merge-into-Concrete-Pfad in `propagate_phi`. Bei `false` wird kein konkreter Zustand aufgezeichnet; nachgelagertes Constant Folding sieht nichts. |
| `enable_range_analysis`        | `true`   | Bereichsverfeinerungs-Zweig innerhalb von `propagate_binop`. Bei `false` wird die Bereichsberechnung vollständig übersprungen. |
| `enable_symbolic_execution`    | `true`   | Symbolische Spiegel-Schreibvorgänge in `propagate_constant`, `propagate_binop` und `propagate_phi`. Bei `false` wird kein `SymbolicValue` konstruiert. |
| `max_iterations`               | `100`    | Iterationslimit der Worklist in `track_concrete_values_with_config`. Begrenzt die Analysekosten bei pathologischen CFGs; nach Überschreitung stoppt die Propagation mit den bis dahin aufgezeichneten Blockzuständen (Best-Effort-Teilergebnis). |

Die drei Domänen-Gates sind unabhängig — wer die Konstantenverfolgung
abwählt, hält die symbolische Verfolgung und die Bereichsverfolgung aktiv
(und umgekehrt), sodass Aufrufer ein präzises Kosten-/Präzisionsprofil
pro Analyse zusammenstellen können. Die Konfiguration wird beim Konstruieren
eines `ValuePropagator` oder beim Steuern des erweiterten Escape-Analysators
übergeben; beide beachten dieselbe `ValueTrackingConfig`-Form und
propagieren die Gates einheitlich durch ihre Worklist.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Feld                   | Standard    | Was es steuert                                      |
|------------------------|-------------|-----------------------------------------------------|
| `file_name`            | `<source>`  | Span-Quelldateiname, der in gerenderten Diagnosen verwendet wird. |
| `include_tier_reasons` | `true`      | Hängt den Stufe-0-Grund (Escape-Art, Dominanzstatus usw.) als Hinweis an. |
| `confidence_threshold` | `0.7`       | Unterdrückt Warnungen, deren Konfidenz unter dem Schwellenwert liegt. |
| `include_help`         | `true`      | Hängt den kanonischen Korrekturvorschlag an. |
| `include_doc_urls`     | `true`      | Hängt die URL `verum-lang.org/errors/<code>` an. |

### Verdrahtungstests (Wirkungsnachweis) {#wire-up-tests-proof-of-effect}

Jedes oben aufgeführte Gate besitzt einen entsprechenden Unit-Test in
seinem Analysemodul, der die dokumentierte Wirkung des Felds zusichert:

| Modul                  | Verdrahtungstests                                                |
|------------------------|------------------------------------------------------------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result` (8-zellige Wahrheitstabelle über die drei Booleans) |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result` (4-zellige Wahrheitstabelle über die zwei Booleans) |
| `predicate_abstraction`| `config_accessors_mirror_construction_values` (16-zellige Wahrheitstabelle über die vier Booleans, in `tests/predicate_abstraction_integration_tests.rs`) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive`                     |

Führen Sie die Bestandsaufnahme lokal aus mit:

```bash
cargo test -p verum_cbgr --lib analysis
```

## Siehe auch {#see-also}

- **[Stdlib → mem](/de/docs/stdlib/mem)** — benutzerseitige API.
- **[Sprache → CBGR](/de/docs/language/cbgr)** — Programmiermodell.
- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — CBGR über
  Interpreter / AOT hinweg.
