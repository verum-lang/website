---
sidebar_position: 20
title: Intrinsic-, Value-Copy- & ABI-Verträge
description: Compiler- und Laufzeitinvarianten für VBC-Intrinsic-Dispatch, zurückgegebene Referenzen, Value-Copying, FFI-Bytepuffer, Cross-Target-Lowering und beschränkte Stack-Traversierung.
locale: "de"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/de/docs/architecture/intrinsic-and-abi-contracts"
---

# Intrinsic-, Value-Copy- & ABI-Verträge {#intrinsic-value-copy-abi-contracts}

Verum führt jedes Programm über eine einzige Zwischendarstellung aus — [VBC (Verum Bytecode)](/de/docs/architecture/vbc-bytecode) —, die sowohl vom Stufe-0-Interpreter als auch vom Stufe-1-LLVM-AOT-Backend verarbeitet wird. Da beide Stufen ohne versteckte Laufzeit-Shims eine identische Semantik einhalten müssen, wird die Grenze zwischen Sprachdeklarationen, VBC-Opcodes, Speicherlayouts und fremden ABIs durch sechs strikte Architekturverträge geregelt:

1. **VBC-First-Intrinsic-Dispatch** — eine einzige Registry besitzt die Primitive-Identität; in keiner Stufe existieren projektseitig verfasste C/C++-Zwischenschichten.
2. **Gesetz der beschränkten Traversierung & des Verbots von Stack-Erweiterungen** — Compiler- und Laufzeit-Passes verwenden explizite, beschränkte Worklists auf gewöhnlichen OS-Thread-Stacks.
3. **Vertrag für zurückgegebene Referenzen (`&T`)** — tatsächlich ausgewählte native Produzenten und Call-Site-Belege (Receipts) bestimmen, ob ein Register eine Adresse oder einen vorab geladenen Wert enthält.
4. **Value-Copy-Vertrag** — `CloneTyped` kopiert besessenen Speicher (owned storage) gemäß aufgelöster Deklarationen über sieben syntaktische Kopiergrenzen hinweg.
5. **FFI-Bytepuffer-Vertrag** — gepackte `[Byte; N]`-Puffer, `FatRef<T>`-Slices mit reserviertem Stride und zielabhängige `sockaddr`-Layouts überschreiten die C-ABI sauber.
6. **Cross-Target-Lowering-Invariante** — jede plattformspezifische Codegen-Entscheidung liest das Target-Triple des LLVM-Moduls, niemals das Betriebssystem oder die Architektur des Compiler-Hosts.

```mermaid
flowchart LR
    Src["Verum-Quellcode (.vr)"] --> VBC["VBC-Bytecode + TypeRef"]
    Reg["Intrinsic-Registry<br/>(verum_vbc::intrinsics)"] -. "Identität & Stelligkeit" .-> VBC
    VBC --> T0["Stufe 0: VBC-Interpreter<br/>direkte Opcode-Handler"]
    VBC --> T1["Stufe 1: LLVM-AOT-Lowering<br/>target_triple.rs + native Receipts"]
    T0 --> OS["Dokumentierte OS-ABI<br/>(Syscalls / libSystem / Win32)"]
    T1 --> OS
```

---

## Schnellstart {#quick-start}

Überprüfen Sie ausgeliehene Feldlesevorgänge und explizites Wertkopieren über eine Record-Grenze hinweg in einem ausführbaren Snippet:

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. VBC-First-Intrinsic-Dispatch-Vertrag {#vbc-intrinsic-dispatch}

### Mentales Modell {#mental-model}

Sprach- und Standardbibliotheks-Primitives sind **VBC-Intrinsics**. Die Intrinsic-Registry (`crates/verum_vbc/src/intrinsics/`) verwaltet die kanonische Identität und Stelligkeit (Arity) jeder Operation. Der Stufe-0-Interpreter führt die VBC-Instruktion direkt aus; das Stufe-1-Backend senkt dieselbe VBC-Instruktion auf Ziel-Maschineninstruktionen oder LLVM IR ab.

:::caution{title="Keine selbst verfassten C/C++-Zwischenschichten"}
Keine Ausführungsstufe darf ein Verum-Primitive implementieren, indem sie projektseitig verfassten C- oder C++-Code aufruft, einen C-Shim in Bitcode oder ein statisches Archiv kompiliert oder eine opake Host-Rust-Abkürzung unterschiebt. Compiler-Host-Bindings an LLVM, LLD und TableGen sowie dokumentierte OS-ABIs an der Plattformgrenze (siehe [Architektur ohne libc](/de/docs/architecture/no-libc-architecture)) sind vom Lowering der Verum-Operationen getrennt zu betrachten.
:::

Die Standardbibliothek deklariert Intrinsics in zwei zulässigen Formen:

```verum
// Form 1: Wrapper mit Rumpf unter Verwendung der Aufrufform @intrinsic(...)
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// Form 2: Rumpflose Deklaration mit LLVM-kanonischem Intrinsic-Namen
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### Rumpf-`@intrinsic` vs. Tabellenautorität {#body-intrinsic-vs-table-authority}

Jede öffentliche Standardbibliotheksfunktion, deren Rumpf aus einem einzigen `@intrinsic("...", args)`-Aufruf besteht, **darf nicht** zusätzlich in `register_stdlib_intrinsics` (`crates/verum_vbc/src/codegen/mod.rs`) vorregistriert werden.

- Der `@intrinsic(...)`-Aufruf im Quellrumpf ist die alleinige Dispatch-Autorität.
- Die Vorregistrierungstabelle ist ausschließlich rumpflosen Methodenaliasen (wie den Laufzeitmethoden von `Duration`, `Instant`, `Stopwatch`, `PerfCounter` und `DeadlineTimer`) vorbehalten, die keinen parallelen Verum-Rumpf besitzen.
- Die Identität von Aufrufbarem (Callable) stammt aus `intrinsic_name`, während die Eigentümerschaft ausführbaren Quellcodes aus `has_source_body` stammt. Direkte Aufrufe und Aufrufe über First-Class-Funktionswerte behalten identische Identitäts-, Stelligkeits- und Capability-Prüfungen bei.
- Native Implementierungen binden strikt über die kanonische Registry-Identität und die geprüfte ABI — ein übereinstimmender Symbolname allein gewährt keine Intrinsic-Bindung, und nicht unterstützte Intrinsic-Deklarationen schlagen explizit fehl, anstatt standardmäßige `Unit`-Werte zu fabrizieren.

### Anforderung an LLVM-kanonische Aliase {#llvm-canonical-alias-requirement}

Jede rumpflose `@intrinsic("llvm.<name>.<width>")`-Deklaration in `core/` muss über einen passenden Alias in `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic` verfügen. Ohne diese Zuordnung kann das Aufruf-Lowering die Deklaration nicht abfangen und fällt auf einen leeren, rumpflosen Aufruf zurück, der `Unit` zurückgibt.

| LLVM-kanonisches Attribut | Kanonischer Registry-Eintrag |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### Stelligkeitsdisziplin an Aufrufstellen {#call-site-arity-discipline}

Jede `@intrinsic("...", args)`-Aufrufstelle muss eine Argumentanzahl übergeben, die dem `param_count` des Registry-Eintrags entspricht. Beispielsweise dispatchen Rotationen mit zwei Operanden (`rotl`, `rotr`) an `@intrinsic("rotate_left", x, n)` und `@intrinsic("rotate_right", x, n)`, während Funnel-Shifts mit drei Operanden (`fshl`, `fshr`) alle drei Operanden übergeben (`@intrinsic("fshl", a, b, c)`). Stilles Auffüllen mit Nullregistern oder Abschneiden von Operanden ist verboten.

### Backing-Zellen-Architektur für `static mut` {#static-mut-backing-cell-architecture}

Eine gewöhnliche `static`-Deklaration besitzt für die Lebensdauer des Programms eine stabile Backing-Zelle; ein `@thread_local static` besitzt eine stabile Backing-Zelle pro nativem OS-Thread. Das Bilden einer Rohadresse auf ein benanntes `static` wird direkt auf Zelladress-Opcodes abgesenkt, anstatt ein registerkodiertes Referenz-Bitmuster zu erzeugen:

- `MemSubOpcode::StaticMutAddr` (`0x40`) — kodiert das Zielregister und einen 16-Bit-relokierten Deklarationsslot.
- `MemSubOpcode::StaticMutAddrSized` (`0x41`) — fügt eine Inline-Bytebreite für breitere flache Allokationen hinzu.

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // Wird auf StaticMutAddr (0x40) abgesenkt, das auf die stabile Backing-Zelle zeigt.
    &mut AUDIT_FLAGS as *mut UInt8
}
```

Beide Ausführungsstufen wahren dieselben Speicherinvarianten:

- Verwaltete Lesevorgänge, Zuweisungen, geliehene Referenzen (`StaticSlotRef`) und Rohzeiger-Casts beobachten exakt dieselbe ausgerichtete Backing-Zelle in der deklarierten Breite — unter Beibehaltung schmaler vorzeichenbehafteter Ganzzahlen, der `Bool`-Bytekodierung und von IEEE-`Float32`/`Float64`-Bitmustern.
- Der Programmstart führt statische Konstruktoren nach der Laufzeitinitialisierung in Deklarationsreihenfolge aus; jeder native Thread führt seine eigenen `@thread_local`-Initialisierer verzögert beim ersten Eintritt aus. Ein abgeschlossener Initialisierer behält seinen Wert beim Wiedereintritt bei, während ein fehlgeschlagener Initialisierer nach dem Unwinding erneut versucht werden kann.
- Getrennte Interpreter-Instanzen besitzen unabhängige statische Zellen.

### CBGR-Referenz-Tagging & dreistufiger Dispatch {#cbgr-reference-tagging-three-tier-dispatch}

Verums [dreistufiges Referenzmodell](/de/docs/architecture/cbgr-internals) senkt Ausleihen (Borrows) gemäß Escape-Analyse und Sicherheitsbeweisgarantien ab:

| Stufe | Syntax | Ziel-Overhead | Durchsetzung |
|---|---|---|---|
| Stufe 0 | `&T`, `&mut T` | `< 15 ns` | Laufzeitprüfung von Generation + Epoche + Capability |
| Stufe 1 | `&checked T`, `&checked mut T` | `0 ns` | Vom Compiler bewiesene Escape-Sicherheit |
| Stufe 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | Explizite `unsafe`-Beweispflicht |

Auf Stufe 0 stellt der Interpreter Referenzen in drei unterschiedlichen Laufzeitformen dar — zuzüglich widerruflicher Heap-Slot-Projektionen (`RefField`, `RefFieldNamed`, `RefListElement`):

1. **Diskriminierte CBGR-Registerreferenz (`Value::cbgr_regref`)** — wird für Ausleihen von Frame-Registern (`&x`) erzeugt. Gepackt innerhalb von `TAG_UNIT` (`0x3`) mit Nutzlastbit 47 als Diskriminatormarker, Bit 46 als Veränderbarkeit (Mutability), den Bits 24–45 als 22-Bit-Generationszähler und den Bits 0–23 als 24-Bit-absolutem Registerindex (`crates/verum_vbc/src/value.rs`). Da `TAG_UNIT` mit gesetztem Bit 47 vollständig disjunkt sowohl von `TAG_INTEGER` als auch von `Value::unit()` (Nutzlast 0) ist, kann keine Benutzer-Ganzzahl — unabhängig von Vorzeichen oder Größe — mit einer Registerreferenz kollidieren oder eine solche fälschen. Jeder Lookup validiert sowohl die Live-Register-Frame-Grenzen (`registers.is_live_slot`) als auch die Generationsgleichheit (`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`).
2. **Heap-Innenzeiger / Slot-Projektion** — wird beim Ausleihen eines Record-Felds oder Containerelements (`&record.field`, `&xs[i]`) erzeugt. Verwaltete Feldprojektionen stellen widerrufliche Heap-Tickets aus, die den genauen Eigentümer, den Feldbereich, die Generation, die Epoche und die Capabilities erfassen; das Freigeben des Eigentümers widerruft sofort alle ausstehenden Tickets.
3. **`ThinRef<T>`** — 16-Byte-Heap-/CBGR-Struktur (`ptr`, `generation`, `epoch_and_caps`).

Jede Entpackstelle im Interpreter (`resolve_arg_value`, Methoden-Dispatch, Indexierung) muss alle Referenzformen symmetrisch behandeln, sodass sich ein geliehener Skalar, ein geliehenes Feld und ein geliehenes Slice-Element identisch verhalten.

### Kanonische Slice-Schlüssel & Darstellungssymmetrie {#canonical-slice-keys-representation-symmetry}

Zwei zusammengehörige Dispatch-Invarianten verhindern stufenübergreifende Abweichungen:

- **Kanonischer Slice-Dispatch-Schlüssel (`Slice`)**: `implement<T> [T]` in `core/collections/slice.vr` registriert jede Slice-Methode unter dem Präfix `Slice` (`Slice.len`, `Slice.is_empty`, `Slice.iter`, …). Jede Methodenauflösungsschicht — VBC-Codegen, Stufe-0-Dispatch und Stufe-1-`lower_call_method` — normalisiert `[T]`, `&[T]`, `&mut [T]`, `&checked [T]` und `&unsafe [T]` auf `Slice`, während feste Arrays `[T; N]` getrennt bleiben. Die Erreichbarkeitsanalyse bewahrt ebenfalls `Slice.*`-Methoden, obwohl Slices durch `RefSlice` statt durch `New`/`NewG` erzeugt werden.
- **Layout-Eigentümerschaft von Konstruktor und Methoden**: Jeder Laufzeit-Intercept, der ein benutzerdefiniertes Heap-Layout für einen Standardbibliothekstyp substituiert, muss **sowohl** Konstruktion als auch Methoden-Lesevorgänge unter einem einzigen Prädikat (`WellKnownType::has_builtin_constructor_intercept`) besitzen oder keines von beiden. Typen wie `Channel<T>` und `Once` führen ihre deklarierten Standardbibliotheksrümpfe vollständig durchgängig aus, wenn kein einheitlicher Layout-Intercept alle Operationen abdeckt.

---

## 2. Gesetz der beschränkten Traversierung & des Verbots von Stack-Erweiterungen {#bounded-traversal}

Rekursive ASTs, verschachtelte generische Instanziierungen, zyklische Typdefinitionen und tiefe Wertegraphen dürfen niemals einen Überlauf des Host-Aufrufstacks riskieren.

:::warning{title="Workarounds zur Stack-Erweiterung sind verboten"}
`stacker`, dynamisches Stack-Switching, segmentierte Stacks sowie das Erhöhen von OS-Thread-Stackgrößen sind im gesamten Compiler, Precompiler und in der Laufzeit verboten. Rekursive Host-Stack-Amplifikation muss durch explizite Heap-gestützte Arbeitswarteschlangen und strukturell beschränkte Operationen ersetzt werden.
:::

Jede rekursive Domäne folgt drei Regeln:

1. **Explizite iterative Worklists**: Typ-Unifikation, Value-Copy-Planung (`copy_plan`), CFG-Datenflussanalyse und Serialisierung durchlaufen explizite, beschränkte Stacks oder Warteschlangen, anstatt auf dem nativen Aufrufstack zu rekurrieren.
2. **Endliche Ressourcenbudgets**: Jeder beschränkte Pass definiert explizite Obergrenzen, deren Ausschöpfung eine saubere Diagnose oder einen konservativen Fallback erzeugt — niemals undefiniertes Verhalten oder einen Stack-Fehler.
3. **Validierung auf gewöhnlichen Stacks**: Sowohl tief verschachtelte gültige Eingaben als auch Zurückweisungspfade bei Ressourcenlimits werden auf Standard-OS-Thread-Stacks getestet (einschließlich des eigenständigen `verum_stdlib_precompiler`-Worker-Threads).

| Subsystem | Beschränkte Struktur | Explizite Limits | Verhalten bei Ausschöpfung |
|---|---|---|---|
| Typisiertes Value-Copy (`verum_vbc::copy_plan`) | Expliziter Arbeits-Stack + Transaktionsledger | `CopyLimits`: `max_work = 1 << 20`, `max_allocation_bytes = 64 MiB` (Nutzlast/Backing) | Deterministisches `CopyFailure::WorkLimit` oder `AllocationLimit` + vollständiger Rollback |
| Native Emissionsbelege (`verum_codegen`) | Kompakte Site-/Body-Tabellen pro Kompilierung | `131,072` Sites, `524,288` Arg-Wörter, `1,024` Args/Site, `262,144` Instrs/Body | Verwirft Evidenz sauber; fällt konservativ zurück |
| Native Projektionsanalyse (`verum_codegen`) | Geordnete CFG-Worklist + vorallozierter symbolischer Baum | `512` symbolische Knoten (Tiefe `16`), `4,096` Live-Faktknoten, `256` Regs, `64` frische Objekte, `64` ausstehende CFG-Zustände, `16,384` Instrs/Body, `32` aktive rekursive Rümpfe, `2,000,000` Instruktionen insgesamt | Liefert `Unknown` (kein spekulativer Load erzeugt) |

---

## 3. Vertrag für zurückgegebene Referenzen (`&T`) {#returned-reference-contract}

### Mentales Modell {#mental-model-1}

Betrachten wir einen Standard-Accessor, der eine Referenz in den von seinem Receiver besessenen Speicher zurückgibt:

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

Zur Laufzeit teilt der Oberflächentyp `&Text` allein dem nativen Stufe-1-Backend nicht mit, welches physische 64-Bit-Wort im Zielregister des Aufrufers liegt:

- **Slot-ADDRESS-Konvention**: Das Register hält die Adresse des Speicherslots, der das `Text`-Handle enthält; ein Feldleser oder Methodenkonsument muss vor dem Anwenden eines Layouts einen Load ausführen, während `*r` oder das Weitergeben von `r` die Adresse direkt konsumiert.
- **Pre-loaded-VALUE-Konvention**: Das Register hält bereits den geladenen Elementwert (getaggt als `InteriorReference::LoadedElement`); ein Feldleser liest direkt aus diesem Wert, und ein zusätzlicher Load würde Benutzerdaten als Zeiger dereferenzieren.

### Die vier nativen Produzenten {#the-four-native-producers}

Da die Syntax allein den für eine Ausleihe erzeugten VBC-Opcode nicht eindeutig festlegt, klassifiziert der Vertrag Referenzproduzenten nach VBC-Instruktion:

| Quellform | VBC-Instruktion | Registerdarstellung Stufe 0 | Native Darstellung Stufe 1 |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | Widerrufliches Heap-Slot-Ticket | Slot-**ADDRESS** |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | Verwalteter Slot oder fremde ABI-Byte-**ADDRESS** | Feld-**ADDRESS** |
| `&self.items[i]` (geteilt) | `CbgrExtended::RefListElement` (`0x0B`, Zugriff `1`) | Geprüfte widerrufliche Elementreferenz | Vorab geladener Element-**VALUE** (`LoadedElement`) |
| `&mut self.items[i]` (schreibbar) | `CbgrExtended::RefListElement` (`0x0B`, Zugriff `2`) | Geprüfte schreibbare Elementreferenz | Speicher-**ADDRESS** + physische Elementbreite |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | Vorab geladener Element-**VALUE** | Speicher-**ADDRESS** |

:::note{title="Warum sich DerefValue zwischen den Stufen unterscheidet"}
`DerefValue` (`0x1E`) besagt, dass ein unveränderlicher Rohzeiger einen einzelnen Verum-`Value`-Slot adressiert (kein Inline-Array mit C-Layout-Records). Auf Stufe 0 kann generisches `Deref` eine integer-getaggte Adresse nicht von einem Integer-Wert unterscheiden, sodass `DerefValue` den Load bereits beim Produzenten durchführt. Auf Stufe 1 lädt `Deref` bereits über eine Rohadresse, sodass `DerefValue` die Adresse beibehält und eine doppelte Dereferenzierung vermeidet. Veränderliche Ausleihen (`&mut *p`) behalten auf beiden Stufen stets ihre Adresse, damit Schreibvorgänge den Backing-Speicher erreichen.
:::

### Warum deklariertes `&T` allein keine Autorität ist {#why-declared-t-alone-is-not-authority}

Das native Lowering kann sich nicht auf die deklarierte `&T`-Signatur — oder auch nur auf das isolierte Lesen eines VBC-Rumpfes — verlassen, um zu entscheiden, ob ein Load erzeugt werden soll:

1. **Gleiche Schreibweise, unterschiedliche Träger**: `SliceIter.next` (`RefListElement`) und Rohzeiger-Iteratoren (`RefRawAddr` / `0x0D`) deklarieren beide `-> Maybe<&T>`, können aber entgegengesetzte Nutzlastwörter tragen.
2. **Eingewickelte Referenzen (`Maybe<&T>`)**: Wenn eine Referenz eine Rückgabegrenze innerhalb einer Summen-Nutzlast (`GetVariantData` / `GetVariantDataRef`) überschreitet, muss die Extraktionsautorität auf den genauen Summen-Eigentümer, das Varianten-Tag und das Feld eingegrenzt sein. Ein bedingungsloses Auspacken (Peel) bei `Result<&T, E>` würde `Err` korrumpieren (das ebenfalls Feld 0 belegt), und das Auspacken von `Maybe<&mut T>` würde den Write-Through-Speicher verlieren.
3. **Laufzeitersetzung entkräftet VBC-Rumpf-Annahmen**: Wenn das native Lowering einen Aufruf auf ein Intrinsic oder einen Laufzeithelfer statt auf den Quell-VBC-Rumpf umleitet, würde das Lesen des nicht ausgeführten VBC-Rumpfes auf einem Skalarergebnis fälschlich eine Slot-Adresse ableiten.

### Gemeinsame native Aufrufbelege (`Call`, `CallG`, `CallM`) {#shared-native-call-receipts-call-callg-callm}

Statisch aufgelöste Methoden werden auf `Call { func_id }` abgesenkt, generische Aufrufe auf `CallG` und dynamische/Protokoll-Methodenaufrufe auf `CallM`. Alle drei Emissionspfade zeichnen einen einzigen gemeinsamen **nativen Emissionsbeleg (Native Emission Receipt)** auf, der den tatsächlich emittierten Aufruf repräsentiert:

```mermaid
flowchart TD
    Emit["Emission von Call / CallG / CallM"] --> Receipt["Nativer Emissionsbeleg<br/>• versiegelter LLVM-Callee-Rumpf<br/>• Arg-Positionen nach Anpassung<br/>• normalisierter Ergebnisträger"]
    Receipt --> Check{"Rumpf versiegelt &<br/>Produzent bewiesen?"}
    Check -- "Nein (ersetzt / opak / zyklisch / Budget erreicht)" --> Noop["Unknown → keinen spekulativen Load erzeugen"]
    Check -- "SlotAddress + Aufrufer will Inhalt" --> Load["Einzelnen Load an der Aufrufstelle erzeugen"]
    Check -- "SlotAddress + Aufrufer deref / schreibt / gibt zurück" --> Pass["Slot-Adresse beibehalten"]
    Check -- "LoadedElement" --> Mark["InteriorReference::LoadedElement vermerken"]
```

- **Asymmetrische Traversierungsstrenge**: Der Callee-seitige Rückwärtsdurchlauf ab `Ret` muss **korrekt (sound)** sein — jede unlesbare Instruktion, opake Ersetzung oder gemischte Rückgabe wirkt als Barriere und liefert `Unknown` (ein falsch-positives Ergebnis würde einen Nicht-Zeiger dereferenzieren). Der Aufrufer-seitige Vorwärts-Verbleibsdurchlauf (Fate Walk) ist über einander ausschließende Kontrollflussarme hinweg **nicht-tötend (non-killing)**, sodass eine zurückgegebene veränderliche Ausleihe (wie `MapEntry.or_insert_with`) niemals fälschlich für ein lokales Inhaltslesen gehalten wird.
- **Als Argumente übergebene Feldreferenzen**: Das native `RefField`-Lowering kann einen geladenen Feldwert für lokale Leser beibehalten und zugleich ein Laufzeit-Sidecar pro Alias führen, das die ursprüngliche Feldadresse hält (bei Überschreibung gelöscht, bei `Mov` propagiert). Skalarreferenz-, Unsafe-Referenz- und rein schreibende veränderliche Parameter erhalten die ursprüngliche Feldadresse, sodass In-Place-Ersetzungen (`swap`, `replace`) das Feld des besitzenden Records direkt aktualisieren.
- **Generische Adapter und schmale Strides**: Ein einzelner polymorpher Adapter wie `EnumerateIter.next` oder `SkipIter.next` dispatcht dynamisch über heterogene innere Iteratoren (`List<Int>` mit 8-Byte-Slots vs. `&[Byte]` mit 1-Byte-Stride). Keine statische Call-Site-Regel kann einen ausgelöschten schmalen Stride über eine beliebige Adaptertiefe hinweg wiederherstellen; der Referenztransport schmaler Elemente erfordert Breiten-Metadaten auf Trägerebene statt Vermutungen an der Aufrufstelle.

---

## 4. Value-Copy-Vertrag {#value-copy-contract}

### Mentales Modell {#mental-model-2}

In Verum bewahrt das Kopieren eines Wertes die Quelle und gewährt dem Ziel unabhängige Eigentümerschaft über jede besessene Komponente. Eigentumsgrenzen werden ausschließlich durch **aufgelöste Typdeklarationen** (`TypeRef`, die von `CloneTyped` in `verum_vbc::copy_plan` getragen wird) bestimmt — niemals abgeleitet aus kurzen Typnamen, Heap-Headern oder Rohzeigerformen.

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // Place-Kopie -> CloneTyped:
                                            //   title & tags tief kopiert;
                                            //   owner behält dieselbe Shared<Text>-Allokation.
    let fresh = Document {                  // Frisches Temporary -> verschiebt direkt, keine Extra-Kopie.
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Place-Kopie von Shared<Text> -> atomares Retain (+1).
    };
    (independent, fresh)
}
```

### Kernregeln des Kopierens {#core-copy-rules}

1. **Places werden kopiert, Temporaries übertragen**: Benannte Bindungen (einschließlich `self`) und explizite Dereferenzierungen (`*r`) kopieren, wenn ihr Typ das Kopieren erlaubt; frische Temporaries verschieben (move) direkt an ihr Ziel. Affine und lineare Eigentümer übertragen ihre Verpflichtung, anstatt `CloneTyped` aufzurufen.
2. **Besessene Komponenten werden nach deklariertem Typ kopiert**: Records, Tupel, aktive Summen-Nutzlasten, feste Arrays, `Text`, `List<T>`, `Deque<T>` und `Map<K, V>` allozieren unabhängigen besessenen Speicher und kopieren jedes besessene Kind rekursiv über `copy_plan`.
3. **Geteilte Eigentümerschaft bleibt geteilt**: Das Kopieren von `Shared<T>` behält die bestehende Allokation über `RetainCopy` (atomares Inkrement um 1) bei. Das Kopieren von `Weak<T>` fügt einen Beobachter hinzu (atomares Inkrement um 2, wobei das niedrige Claim-Bit der Strong-Gruppe erhalten bleibt, das bei der Nutzlastzerstörung verwendet wird). Ein `Weak<T>` kann auch nach dem Wegfall des letzten Strong-Handles noch kopiert werden und wird stets zu `Maybe.None` hochgestuft.
4. **Referenzen bleiben Referenzen**: Das Kopieren von `&T`, `&checked T` oder `&unsafe T` kopiert den Referenzdeskriptor und seine Qualifizierer, ohne den Referenten zu duplizieren oder dessen Lebensdauer zu verlängern.
5. **Berechtigung geht dem Kopieren voraus**: Eine affine oder lineare Ressource, eine veränderliche Referenz, eine unaufgelöste Typdeklaration oder eine Closure mit nicht-besessener erfasster Umgebung erhält niemals Kopierberechtigung aus ihrer Laufzeitdarstellung. Gewöhnliches Value-Copying ruft niemals eine beliebige benutzerdefinierte `Clone`-Methode auf.

### Die sieben syntaktischen Kopierpositionen {#the-seven-syntactic-copy-positions}

Die VBC-Codegenerierung erzeugt deklarationstragendes `CloneTyped` an sieben syntaktischen Grenzen (zuzüglich geprüfter struktureller `.clone()`-Aufrufe, wenn keine benutzerdefinierte Methodenüberschreibung greift):

| # | Kopierposition | Verum-Beispiel | Semantik |
|---|---|---|---|
| 1 | Lokale Bindung | `let b = a;` | Kopiert Place `a`; überträgt frische Temporaries |
| 2 | Zuweisung | `b = a;` | Kopiert Place `a` in Zielslot `b` |
| 3 | Record-Feld / Kurzschreibweise | `Holder { value }` | Kopiert benannten Place in besessenen Feldspeicher |
| 4 | Summen-Nutzlast / Variantenfeld | `Choice.Value(value)` | Kopiert Nutzlast in aktiven Variantenspeicher |
| 5 | Eager By-Value-Aufrufargument | `fn consume(v: Holder)` / `async fn` / `CallM` | Kopiert kopierbaren Place an Aufrufgrenze; Callee inventarisiert und bereinigt Wertparameter |
| 6 | Projiziertes Parameterergebnis | `fn take_item(h: Holder) -> Item { h.item }` | Kopiert projiziertes Feld/Element, bevor die Bereinigung des umschließenden Parameters läuft |
| 7 | Generische Owned-Übergabe & Array-Wiederholung | `[seed; count]` (`count > 1`) oder generischer `T`-Place | Kopiert jeden Slot unter konkretem Typzeugen; Einzelelement-Wiederholung verschiebt direkt |

Die Block-End-Übergabe wird durch `ResultDemand` gesteuert: Wenn ein umschließender Ausdruck den Endwert eines Blocks konsumiert und dieses Ende eine lokale Bindung benennt, wird die Bindung in das Ergebnisregister übertragen, ohne ein vorzeitiges lexikalisches `DropRef` auszulösen; wenn der Wert eines Blocks verworfen wird (wie bei einer Ausdrucksanweisung oder einem Schleifenrumpf), behält die lokale Variable die gewöhnliche Scope-Bereinigung.

### Speicheroperationen & transaktionale Garantien {#storage-operations-transactional-guarantees}

| Deklarierte Form | `CloneTyped`-Speicheroperation |
|---|---|
| Skalar- oder Immediate-`Text`-Codec | Trägerwert ohne Heap-Allokation bewahren |
| Heap-`Text`-Record | Unabhängigen Record und Bytepuffer für initialisiertes Präfix allozieren (Reservekapazität ausgelassen); verifiziert durch Speicherbeleg des Produzenten |
| Referenz (`&T`, `&checked T`, `&unsafe T`) | Referenz und Qualifizierer ohne Traversierung des Pointees bewahren |
| Aufrufbares (`fn(...) -> ...`) | Exakten Produzenten mit leerer Umgebung und semantischer Signatur vor Bewahren des Trägers prüfen; nicht-besessene Captures ablehnen |
| Record oder Tupel | Unabhängigen Speicher allozieren und jedes besessene Feld kopieren |
| Summentyp | Aktive deklarierte Varianten-Nutzlast in unabhängigen Speicher kopieren |
| Festes Array `[T; N]` | Exakt `N` Elemente gemäß Elementdeklaration kopieren (Prüfung von Leserecht, aktivem Umfang, Format und exakter Länge) |
| Registriertes `List<T>` oder `Deque<T>` | Unabhängigen Backing-Speicher allozieren und initialisierte Elemente kopieren |
| Registriertes `Map<K, V>` | Unabhängige Tabelle allozieren und belegte Schlüssel und Werte kopieren |
| Registriertes `Shared<T>` / `Weak<T>` | Flachen Handle-Wrapper allozieren und Zähler atomar über `RetainCopy` behalten (unter Wahrung der Slot-Schreibrechte beim nativen Lowering) |

Jede `CloneTyped`-Ausführung ist **transaktional**:

- Speichervalidierung und alle neuen Nutzlast-Allokationen werden abgeschlossen, **bevor** irgendein Retain-Inkrement für geteilte Handles ausgeführt wird.
- Ergebnisse werden erst veröffentlicht, nachdem jedes Retain erfolgreich war; bei jedem Fehler wird neu allozierter Speicher freigegeben und es werden ausschließlich die Retain-Inkremente der aktuellen Transaktion zurückgerollt.
- Wiederholte besessene Kinder werden unabhängig kopiert; Zyklen durch besessenen Speicher werden abgelehnt (`CopyFailure::OwnedCycle`), während Zyklen durch `Shared<T>` oder Referenzen nicht traversiert werden.
- Fehlercodes (`InvalidStorage`, `OwnedCycle`, `WorkLimit`, `AllocationLimit`, `AllocationFailure`, `RetainRefused`, `RollbackFailure`) fallen niemals auf flaches Aliasing zurück.
- Rohspeicher-Schreiboperationen fester Breite (`store_byte`, `store_i32`, `store_i64` und rohes `*ptr = v`) verfolgen das Schicksal des adressierten Slots und erzwingen lokale Nur-Lese-Ausleihrechte nativ sowohl in Stufe 1 AOT als auch in Stufe 0, indem Schreibzugriffe über Zeiger aus unveränderlichen Ausleihen abgelehnt werden.

---

## 5. FFI-Bytepuffer-Vertrag {#ffi-byte-buffer-contract}

### Mentales Modell {#mental-model-3}

Fremde C- und OS-APIs erwarten zusammenhängende Rohbytes (`void*`, `const uint8_t*`), während generische Verum-Container NaN-boxed 8-Byte-`Value`-Slots speichern. Das sichere Überschreiten der FFI-Grenze erfordert **gepackte Byte-Arrays**, **Slices mit reserviertem Stride** und **Slice-akzeptierende Wrapper-Signaturen**.

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// Regel: FFI-Wrapper akzeptieren &[Byte] / &mut [Byte] und extrahieren den Rohzeiger intern.
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // Regel: [Byte; N] explizit annotieren, um gepackten TypeId::U8-Speicher zu allozieren.
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### Gepacktes `[Byte; N]` vs. NaN-boxed `List<Byte>` {#packed-byte-n-vs-nan-boxed-list}

| Form | Backing-Darstellung | Element-Stride | Sicher für C `void*`? |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | Gepacktes `NewByteArray` (`0x30`, `TypeId::U8`) | `1 Byte` zusammenhängend | **Ja** |
| `let mut b = [0_u8; N];` (unannotiert) | Generisches `List` (`TypeId::LIST`) | `8 Bytes` (NaN-boxed `Value`-Slots) | **Nein** (bricht AOT; erfordert Marshalling) |

Stufe 0 und Stufe 1 platzieren Allokations-Metadaten um gepackte Arrays ebenfalls unterschiedlich:

- **Stufe-0-Interpreter**: `heap.alloc` stellt einen `ObjectHeader` voran; die Objektreferenz zeigt auf die Header-Basis, und die zusammenhängende Byte-Nutzlast beginnt bei `base + OBJECT_HEADER_SIZE`.
- **Stufe-1-LLVM-AOT**: `verum_cbgr_allocate` platziert den 32-Byte-`AllocationHeader` **hinter** dem zurückgegebenen Benutzerzeiger (`user_ptr - 32`). Vorwärts-Offsets ab dem Benutzerzeiger lesen Nutzlastbytes direkt, und die Kompilierzeitlänge `N` von `[T; N]` wird vom Frontend bei `.len()`, `is_empty()`, `len(x)`, `&a[..]`, `a[..]` und `&a` gefaltet.

### `FatRef<T>`-Layout mit reserviertem Stride {#reserved-stride-fatref-layout}

Unsized Slices reisen durch VBC als 32-Byte-`FatRef<T>`-Deskriptoren (`core/mem/fat_ref.vr`, `@repr(C, size(32), align(8))`):

```text
Offset   Größe  Feld               Bedeutung
------   -----  ----               ---------
0x00     8 B    ptr                Zusammenhängender Datenzeiger (Basis + Header oder Backing-Daten)
0x08     4 B    generation         Erwartete CBGR-Allokationsgeneration
0x0C     4 B    epoch_and_caps     Bits 0..15: Capabilities | Bits 16..31: Epoche
0x10     8 B    metadata           Elementanzahl (Slices) oder Vtable-Zeiger (dyn)
0x18     4 B    offset_from_base   Byte-Offset ab Allokationsbasis (Subslices)
0x1C     4 B    reserved           Speicherformat: 0 = Value-Slots, 1/2/4/8 = gepackte Ints,
                                   0x84/0x88 = gepacktes Float32/Float64
```

Sowohl `RefSlice` als auch Slice-Konsumenten (`Unslice`, `SliceLen`, `Subslice`, `SplitAt`, `SliceGet`) konsultieren einen einzigen einheitlichen Container-Klassifizierer (`emit_container_view`), der kanonische 24-Byte-Slice-Zellen (`{data@0, len@8, elem@16}`), gestempelte `BYTE_SLICE`-Packs (erzeugt durch `Text.as_bytes()`) und `List`-Objekte abdeckt und dabei stets den vom Frontend emittierten statischen Element-Stride beachtet, sobald der Array-Typ statisch bekannt ist.

### Zeigerextraktion, Unsizing und Record-Ausleihe {#pointer-extraction-unsizing-and-record-borrowing}

- **Subslice-Koerzierung**: Ein bloßes `&arr` / `&mut arr` auf einem beliebigen `[T; N]` wird über `RefSlice` auf exakt dasselbe Stride-getaggte `FatRef` unsized wie `&arr[..]` / `&mut arr[..]`. Das Ausschreiben von `&buf[..]` / `&mut buf[..]` bleibt an FFI-Grenzen die klarste Schreibweise.
- **`.as_ptr()` / `.as_mut_ptr()`**: gibt den zusammenhängenden Datenzeiger auf das erste Element sowohl bei `&[Byte]`- / `&mut [Byte]`-Subslices als auch bei gepackten `[Byte; N]`-Arrays zurück.
- **Niemals ein Slice mit `transmute` umwandeln**: `transmute(slice)` reinterpretiert die 32-Byte-Deskriptorbits von `FatRef`, anstatt `slice.ptr` zu extrahieren, wodurch C-Schreibzugriffe den Deskriptor statt des Puffers korrumpieren.
- **Slices statt Rohzeiger in sicheren Wrappern akzeptieren**: Sichere FFI-Helfer nehmen `&[Byte]` / `&mut [Byte]` entgegen und rufen `.as_ptr()` / `.as_mut_ptr()` innerhalb des Wrappers auf.
- **Skalare und Records sind keine untypisierten Bytepuffer**: Casten Sie niemals `&scalar as &unsafe Byte` oder `&record as &unsafe Byte` für eine rohe `void*`-Nutzlast — serialisieren Sie untypisierte Bytes in ein gepacktes `[Byte; N]`. Deklarieren Sie für typisierte C-Structs `@repr(C)`: Zeiger-Feldzugriffe `(*p).field` verwenden den Byte-Offset der Ziel-ABI, und fremde Aufrufe mit fester Signatur, die einen konkreten `@repr(C)`-Record aus booleschen und ganzzahligen Feldern ausleihen, packen dessen Verum-Wort-Slots in ein ausgerichtetes C-Temporary und kopieren veränderliche Felder bei Rückkehr zurück.
- **Veränderliche Ausgabeparameter für Rohzeiger-Aliase**: Das Nehmen von `&mut handle as *mut Handle` auf einer veränderlichen lokalen Bindung oder einem Parameter, dessen Typ ein Rohzeiger-Alias ist (wie `type Handle is *mut Byte;` oder `PthreadT`), adressiert den Stack-Slot der Bindung statt des gespeicherten Zeigerwerts, sodass C-Ausgabeparameter (`*mut Handle`) Handles auf beiden Stufen sauber zurückschreiben können, während Prüfungen unveränderlicher Ausleihen auf `&ptr` erhalten bleiben.

### Plattformspezifisches `sockaddr`-Layout {#per-platform-sockaddr-layout}

Die Serialisierung von Socket-Adressen (`serialize_socket_addr` und `deserialize_socket_addr` in `core/net/udp.vr` und `core/net/tcp.vr`) muss mit dem Bytelayout des Zielkernels übereinstimmen:

| Offset | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len` (`16` für IPv4, `28` für IPv6) | `sin_family` Low-Byte (`AF_INET` / `AF_INET6`) |
| `1` | `sin_family` (`AF_INET` / `AF_INET6`) | `sin_family` High-Byte (`0`) |
| `2..3` | `sin_port` (Big-Endian) | `sin_port` (Big-Endian) |
| `4..7` | `sin_addr` (4 IPv4-Oktette) | `sin_addr` (4 IPv4-Oktette) |
| `8..15` | `sin_zero` (8 Nullbytes) | `sin_zero` (8 Nullbytes) |

Das Lesen von Byte `0` liefert unter macOS `sin_len` (`16`), nicht `AF_INET`; plattformgesteuerte `@cfg(target_os = ...)`-Zweige stellen sicher, dass sowohl Serialisierung als auch Deserialisierung mit dem Kernel übereinstimmen.

---

## 6. Cross-Target-Lowering-Invariante (`target_triple.rs`) {#cross-target-lowering}

Jede plattformspezifische Entscheidung bei der LLVM-IR-Emission — Syscall-Nummern, `sockaddr`-Layouts, Socket-Optionskonstanten, `errno`-Zugriffsfunktionen, Futex-Primitives und Heap-Untergrenzen für Zeigerplausibilität — **muss das Target-Triple des LLVM-Moduls prüfen**, niemals Host-Rust-Gates wie `#[cfg(target_os = "...")]` oder `#[cfg(target_arch = "...")]`.

:::warning{title="Host-#[cfg]-Gates brechen die Cross-Kompilierung"}
Host-`#[cfg(target_os = "...")]` bindet beim Kompilieren von `verum_codegen` selbst, nicht beim Lowering eines Benutzerprogramms. Ein macOS-Compiler mit Ziel Linux aarch64 würde Darwin-`libSystem`-Aufrufe und Darwin-`CLOCK_MONOTONIC`-Konstanten statt Linux-`svc #0`-Syscalls (`SYS_clock_gettime = 113` auf aarch64 vs. `228` auf x86_64) emittieren; ein Linux-Compiler mit Ziel Darwin würde rohe Linux-Kernel-Traps in eine Mach-O-Binärdatei emittieren.
:::

`crates/verum_codegen/src/llvm/target_triple.rs` ist die einzige kanonische Inspektions-API:

| Helfer-API | Geltungsbereich | Was ausgewählt wird |
|---|---|---|
| `target_is_linux(module)` | LLVM-`Module` | Direktes `syscall`- / `svc #0`-Lowering ohne libc |
| `target_is_darwin(module)` | LLVM-`Module` | Apple-`libSystem.B.dylib`-ABI (`macos`, `ios`, `tvos`, `watchos`) |
| `target_is_windows(module)` | LLVM-`Module` | `kernel32.dll`- + `ntdll.dll`-ABI |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | LLVM-`Module` | BSD-ABI-Familie (`freebsd`, `openbsd`, `netbsd`, `dragonfly`) |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | LLVM-`Module` | Architekturspezifische Syscall-Tabellen und Instruktions-Lowering |
| `target_supports_native_futex(module)` | LLVM-`Module` | Darwin `__ulock_wait`/`__ulock_wake` oder Linux x86_64/aarch64 `SYS_futex` |
| `heap_floor(module)` | LLVM-`Module` | Zeigerplausibilitäts-Untergrenze (`0x1_0000_0000` unter Darwin; `0x1_0000` anderswo) |
| `triple_str_is_*` / `triple_str_os_family(triple)` | Roher Triple-String | Linker-Flags und Laufzeitauswahl vor der Modulerstellung |

---

## Siehe auch {#see-also}

- [VBC-Bytecode](/de/docs/architecture/vbc-bytecode) — Instruktionskodierung, erweiterte Opcode-Tabellen und Bytecode-Wire-Format.
- [CBGR-Interna](/de/docs/architecture/cbgr-internals) — `AllocationHeader`, `ThinRef<T>`, `FatRef<T>` und die Mechanik der Generationsprüfung.
- [Codegen](/de/docs/architecture/codegen) — Stufe-1-Lowering-Pipeline von VBC nach LLVM.
- [Architektur ohne libc](/de/docs/architecture/no-libc-architecture) — strikte OS-Grenzen für generierte Programme und Verifikations-Workflow.
- [Ring-Architektur der Standardbibliothek](/de/docs/architecture/stdlib-ring-architecture) — die Neun-Ring-Schichtung von `core/` und die `.vbca`-Vorkompilierung.
