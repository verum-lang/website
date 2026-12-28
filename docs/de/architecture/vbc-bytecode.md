---
sidebar_position: 3
title: VBC-Bytecode
description: "Verum-Dokumentation: VBC-Bytecode."
locale: "de"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/de/docs/architecture/vbc-bytecode"
---

# VBC — Verum-Bytecode {#vbc-verum-bytecode}

VBC ist Verums einheitliche Zwischendarstellung. Jedes Programm wird nach
VBC abgesenkt; von dort aus führt der Interpreter es direkt aus (Stufe 0)
oder das AOT-Backend senkt es nach LLVM-IR ab (Stufe 1). Dasselbe
Modulformat trägt auch GPU-Kernel, die über MLIR nach PTX / HSACO /
SPIR-V / Metal abgesenkt werden.

## Schnellstart {#quick-start}

Führen Sie einen kompakten Schleifen- und Verzweigungskernel über Stufe 0 (`verum run --interp`) aus oder inspizieren Sie den abgesenkten Register-Bytecode mit `verum build --emit-vbc`:

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## Entwurfsziele {#design-goals}

1. **Einzelne IR** — VBC ist sowohl der Bytecode als auch das
   Lowering-Ziel; es gibt keine separate MIR in der Hauptpipeline.
2. **Typisiert** — jeder Wert und jedes Register besitzt einen Typ, den
   der Verifizierer prüfen kann.
3. **CBGR-bewusst** — Generations-, Epochen- und Capability-Prüfungen
   sind explizite Opcodes (`Ref`, `Deref`, `ChkRef`, `RefChecked`,
   `RefUnsafe`, `DropRef`), sodass Stufenentscheidungen bis in das
   Backend erhalten bleiben.
4. **Kubisch-bewusst** — Pfadtypen und Transporte besitzen Opcodes, die
   die Codegenerierung in Release-Builds zur Identität löscht.
5. **Portabel** — serialisierbar für die Distribution (kompilierte
   `.vbca`-Archive enthalten VBC + Metadaten + optionale
   Beweiszertifikate).

## VBC in der Praxis inspizieren {#inspecting-vbc}

| Ziel | Befehl | Hinweise |
|---|---|---|
| Direkt auf dem VBC-Interpreter (Stufe 0) ausführen | `verum run --interp src/main.vr` | Überspringt die LLVM-Codegenerierung für Edit-Run-Zyklen im Subsekundenbereich |
| VBC-Formatversion des Compilers und Archivkompatibilität prüfen | `verum vbc-version <ARCHIVE>` | Gibt die VBC-Schema-/Formatversion eines `.vbca`-Archivs aus |
| Kompilierungszeiten pro Phase messen (einschließlich VBC-Lowering) | `verum build --timings` | Schlüsselt Parsen, Typprüfung, VBC-Lowering und LLVM-Codegenerierung auf |
| Entscheidungen zur CBGR-Referenzstufen-Hochstufung inspizieren | `verum analyze --escape` | Zeigt, welche `&T`-Referenzen von `Ref` zu `RefChecked` hochgestuft werden |

## Opcode-Übersicht {#opcode-map}

Die VBC-Tabellen definieren **249 primäre Opcodes** und **973 Sub-Opcodes** in **20 Erweiterungstabellen** (`crates/verum_vbc/src/instruction.rs`).
Reservierte Einträge sind mitgezählt.

Das Byte `0x82` ist als primärer Opcode reserviert. Ein Cache-Eintrag kann keine aufzurufende Funktion festlegen.

| Bereich        | Familie                     | Repräsentative Opcodes |
|----------------|-----------------------------|------------------------|
| 0x00 – 0x0F    | Laden / Bewegen / Konvertieren | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Ganzzahlarithmetik & erw.   | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | Gleitkommaarithmetik & erw. | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Bitweise + generische Arithmetik | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Vergleiche                  | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Kontrollfluss               | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Objekte / Sammlungen        | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **CBGR-Referenzen**         | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / Text / typisierte Ref. | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | Generischer Dispatch        | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | Pattern-Matching & Logik    | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | Async / strukturierte Nebenläufigkeit | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | Kontext / Capability / Meta | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Iteration / Text / Set      | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Ausnahmen / Verträge / Kubisch / Kanäle | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Syscalls / Atomics / Autodiff | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | System / Zeit / Mach / Sync | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / Tensor / ML           | `GpuExtended` (0xF8), `GpuSync` (0xF9), `GpuMemcpy` (0xFA), `GpuAlloc` (0xFB), `TensorExtended` (0xFC), `MlExtended` (0xFD) |

Die Opcode-Slots `0xF4–0xF7` und `0xFE–0xFF` sind nicht belegt. Ältere
Top-Level-Tensor-Opcodes wurden in `TensorExtended` (`0xFC`)
zusammengefasst, wodurch `0xF0–0xF3` für Plattformzeit, OS/Laufzeit,
Mach-VM und Synchronisationserweiterungen frei wurden.

### Erweiterte Opcode-Tabellen {#extended-opcode-tables}

Primäre Präfix-Opcodes verzweigen in Sub-Opcode-Tabellen mit zweitem Byte:

- **`TimeExtended` (0xF0)** — monoton, Echtzeit, roh-monoton,
  Thread-/Prozess-CPU-Uhren, Sleep im Nanosekunden-/Millisekundenbereich
  sowie `Rdtscp` (`TimeSubOpcode`, 8 Operationen).
- **`SysExtended` (0xF1)** — PID/TID, `Mmap`/`Munmap`/`Madvise`,
  Entropie und RNG, Linux-Signalüberwachung, Abfrage der Ausführungsstufe,
  Backtrace-Frames, Umgebungsvariablen/argv, Kontext-Slot-Operationen und
  Warten auf I/O-Bereitschaft (`SysSubOpcode`, 32 Operationen).
- **`MachExtended` (0xF2)** — Darwin-Mach-VM (`VmAllocate`,
  `VmDeallocate`, `VmProtect`), Mach-Semaphore, Fehlerzeichenketten und
  `SleepUntil` (`MachSubOpcode`, 9 Operationen).
- **`SyncExtended` (0xF3)** — Futex-Wait/Wake, Spinlocks, Park/Unpark,
  Waitgroups, atomare RMW-Operationen, Thread-/Compiler-Barrieren und
  TLS-Slot-Zugriff (`SyncSubOpcode`, 23 Operationen).
- **`TensorExtended` (0xFC)** — einheitlicher Tensor-Befehlsnamensraum,
  getragen von `TensorSubOpcode` (152 Operationen: Matmul, Batch-Matmul,
  Faltung, Einsum, Softmax, Layer-Norm, Batch-Norm, Reduktionen,
  Indizierung, Regex-/Geometrie-Hilfsfunktionen) und der Überlauftabelle
  `TensorExtSubOpcode` (17 Operationen: `RmsNorm`, `FlashAttention`, `Fft`,
  `Scatter`, zusammenhängende Views, Berechtigungs-Hooks).
- **`GpuExtended` (0xF8)** — Kernel-Start, Synchronisation, Memcpy,
  Stream- und Event-Verwaltung, Geräteallokation (`GpuSubOpcode`,
  97 Operationen).
- **`CubicalExtended` (0xDE)** — Pfad / Intervall / Univalenz
  (`CubicalSubOpcode`, 19 Operationen): `PathRefl`, `PathLambda`, `PathApp`,
  `PathSym`, `PathTrans`, `PathAp`, `Transport`, `Hcomp`,
  `IntervalI0`, `IntervalI1`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`, `GlueEmpty`, `Unglue`.
- **`SimdExtended` (0x2A)** — 67 SIMD-Operationen einschließlich
  `VecSplat`, `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`,
  Gather / Scatter. Die Anzahl der Varianten ist durch den
  Regressionstest `simd_meta_count_pinned_at_sixty_seven` auf
  `SimdSubOpcode::ALL` festgeschrieben.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CbgrExtended` (0x78)**, **`CmpExtended` (0x4F)**,
  **`MlExtended` (0xFD)** — familienspezifische Erweiterungen.
- **`Extended` (0x1F)** — allgemeines Erweiterungsbyte für erstklassige
  Instruktionen, die in keinen einzelnen Familiennamensraum passen
  (`ExtendedSubOpcode`, 109 Operationen). Wire-Format
  `[0x1F] [sub_op:u8] [operands...]`. Sub-Op `0x00` ist als
  Vorwärtskompatibilitätsanker reserviert; Encoder geben ihn nicht aus,
  und Decoder akzeptieren ihn als No-Op.

#### Längenpräfix für erweiterte Operanden {#extended-operand-length-prefix}

Zu den längenpräfigierten Familien gehören Arithmetik, FFI, Speicher,
CBGR, Tensoren und GPU-Operationen. Ihr Wire-Layout lautet:

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

Die Byteanzahl ermöglicht es einem strukturellen Decoder, die
nachfolgende Instruktion auch dann zu lokalisieren, wenn er die Nutzdaten
lediglich kopieren muss. Der allgemeine Opcode `Extended` verwendet ein
anderes Format, bei dem der Sub-Opcode die Operanden direkt bestimmt.

Zur Ausführungszeit muss jeder Register-, Ganzzahl- und Gleitkommaoperand
innerhalb der aktuellen Funktion liegen. Ein abgeschnittener Operand löst
`InvalidBytecode` an seinem Start-Programmcounter aus, selbst wenn
unmittelbar dahinter eine weitere Funktion im Modul folgt.

### Slice-Opcodes (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

Slices in VBC sind `FatRef`-Werte, die `(ptr, len, elem_size)`-Metadaten
im Feld `reserved` tragen (`0 = NaN-boxed Value`,
`1/2/4/8 = roher Ganzzahl-Stride`, `0x84/0x88 = gepackte Gleitkommazahlen`).
Die zugehörigen Sub-Ops:

| Sub-Op             | Code  | Format                                   | Hinweise |
|--------------------|-------|------------------------------------------|----------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | Teilreferenz aus einem Array/einer Liste; leitet den Stride aus dem Quell-ObjectHeader ab. |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | Innere Strukturreferenz. |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | Array-Elementreferenz. |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | Fat-Pointer für Trait-Objekte. |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | Rohzeiger extrahieren. |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | Liest `metadata` aus der FatRef. |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | Stride-bewusst (berücksichtigt `reserved`). |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | Wie zuvor, ohne Bereichsprüfung. |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | Stride-bewusstes Subslicing. |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | Zwei FatRefs `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | Erzeugt eine FatRef ab dem Rohzeiger mit dem angegebenen Element-Stride (1, 2, 4 oder 8 Bytes). |

`TextSubOpcode::AsBytes` (`0x34`, unter `TextExtended` 0x79) ist das
Dispatch-Ziel für `text.as_bytes()`, unabhängig davon, ob der Wert ein
NaN-geboxter kleiner String oder ein auf dem Heap allokierter `Text` ist.
Es materialisiert eine Byte-Slice-`FatRef` mit `elem_size = 1` und kopiert
die sechs Inline-Bytes eines kleinen Strings in einen frischen Heap-Puffer,
sodass die zurückgegebene Referenz eine stabile Adresse besitzt.

Die größten Tabellen sind `TensorSubOpcode` (152), `ExtendedSubOpcode`
(109), `GpuSubOpcode` (97), `MathSubOpcode` (84), `MlSubOpcode` (70),
`MemSubOpcode` (67), `SimdSubOpcode` (67), `ArithSubOpcode` (64) und
`CbgrSubOpcode` (60).

## Modulformat {#module-format}

Ein VBC-Modul besitzt ein selbstbeschreibendes Layout:

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        bitfield
  module_name_offset: string-table offset
string_table:   unique UTF-8 strings, with the empty string at offset 0
type_table:     list of interned types
const_table:    list of interned constants
function_table: list of function definitions
  each function:
    name, signature, local types, bytecode, debug info
proof_certificates:  optional — for @verify(certified)
metadata:            module-level attributes
```

Modul-Bytecode unterstützt LZ4- und Zstd-Kompression. Das Laden erzeugt
dekodierte Tabellen und Bytecode; das Format verspricht keine
Zero-Copy-Deserialisierung.

### Archivkompatibilität und Feldsichtbarkeit {#archive-compatibility-and-field-visibility}

Das aktuelle binäre VBC-Modulformat ist **`2.157`** (`VERSION_MAJOR = 2`,
`VERSION_MINOR = 157` in `crates/verum_vbc/src/format.rs`). Der äußere
`.vbca`-Archivcontainer trägt seine eigene Version, **`1.2`**
(`ARCHIVE_VERSION_MAJOR = 1`, `ARCHIVE_VERSION_MINOR = 2` in
`crates/verum_vbc/src/archive.rs`), die komprimierte gemeinsame
Konstanten-/Typ-Bytebereichsseiten (`ArchiveFlags::SHARED_BASE`, dekodiert
über `crates/verum_vbc/src/archive/compact.rs`) mit reversiblen
Byte-Prädiktor-Delta-Läufen hinzufügt, sodass Module innerhalb eines
Archivs gemeinsame Tabellenpräfixe wiederverwenden können, ohne identische
Bytes erneut zu speichern.

Compiler-Metadaten-Sidecars verwenden das geshardete, bei Bedarf geladene
Format **`VRMETA2`** (`b"VRMETA2\0"`, Schema **v51**,
`CORE_METADATA_VERSION = 51` in `crates/verum_types/src/core_metadata.rs`
und `core_metadata_index.rs`). Ein 64-Byte-Header stellt einen
BLAKE3-Inhaltshash in O(1) bereit, gefolgt von einem Zstd-komprimierten
Metadatenverzeichnis und Zstd-Shards pro Modul, die gegen ihren
jeweiligen Shard-BLAKE3-Digest verifiziert und beim ersten Zugriff verzögert
dekodiert werden. Metadaten-Caches, deren Schemaversion nicht mit dem
verwendenden Compiler übereinstimmt, werden zurückgewiesen und müssen aus
dem Quelltext neu generiert werden.

String-Offset null bezeichnet immer die leere Zeichenkette. Nichtleere
Namen besitzen eindeutige Offsets; der Modul-Header identifiziert seinen
Namen über `module_name_offset`. String-Einträge haben eindeutige,
zusammenhängende Byte-Offsets. Beim Laden werden Tabellen mit fehlendem
Leerstring-Eintrag, doppelten Strings oder inkonsistenten Offsets
abgelehnt, statt zu raten, welche Deklaration ein Offset benennen sollte.
Bauen Sie betroffene Archive mit der aktuellen Toolchain aus dem Quelltext
neu; das Ändern des Versions-Headers kann mehrdeutige Identitäten nicht
reparieren.

Seit VBC 2.25 tragen Felddeskriptoren die vollständige deklarierte
Sichtbarkeit einschließlich Einschränkungen auf einen Cog- oder
Modul-Gültigkeitsbereich. Module von vor VBC 2.25 werden ohne diese
Deklarationsrichtlinie dekodiert; eine fehlende Richtlinie bleibt
unbekannt, da das ältere grobe Sichtbarkeits-Flag sie nicht rekonstruieren
kann. Das Bestehen einer Formatkompatibilitätsprüfung weist daher nicht
die vom Compiler benötigte Feldzugriffsrichtlinie nach.

Wenn der Compiler eine unbekannte archivierte oder Deklarationssichtbarkeit
meldet und dazu auffordert, den deklarierenden Cog neu zu bauen, bauen
Sie diesen Cog mit der aktuellen Toolchain über
[`verum cog precompile`](/de/docs/reference/cli-commands#verum-cog-precompile)
aus dem Quelltext neu. Ein Neuaufbau bewahrt die Richtlinien der
Quelldeklarationen im neuen Archiv; das Ändern eines Versions-Headers im
Archiv liefert keine fehlenden Metadaten nach.

### Aufrufbare Deklarationen und Umgebungen {#callable-declarations-and-environments}

Quell-Metadaten unterscheiden die Aufrufanforderung `F: fn(A) -> B` von
der exakten Typgleichung `where F = fn(A) -> B`. Eine Aufrufanforderung
prüft, ob ein Argument den deklarierten Aufrufvertrag erfüllt; sie ersetzt
nicht die Identität dieses Arguments durch die Signatur. VBC bewahrt diese
Unterscheidung in beibehaltenen Funktions-, Typ- und
Implementierungsdeklarationen (eingeführt in VBC 2.64 und fortgeführt in
2.155). Ältere Träger, die diese Unterscheidung nicht herstellen können,
werden abgelehnt; unabhängige, eindeutige Deklarationen benötigen diese
neuere Quelldarstellung nicht.

Die Closure-Erzeugung trägt ihre deklarierten Capture-Typen, lexikalischen
Typargumente und einen expliziten Eigentumsvertrag für die Umgebung
(hinzugefügt in VBC 2.63). Eine Funktionssignatur allein legt nicht fest,
wem ihre Captures gehören. Der Interpreter kopiert unveränderliche Captures
über die gemeinsame Transaktion für typisiertes Kopieren und behält die
resultierende Umgebung über Kopien des aufrufbaren Werts hinweg bei; der
letzte Eigentümer zerstört seine Captures. Fehlende, inkonsistente oder
nicht unterstützte Nachweise führen zur Ablehnung. Siehe
[Closures](/de/docs/language/functions#closures) für die Grenzen nativer
und veränderlicher Captures.

### Polymorphe Funktionstypen mit Gültigkeitsbereich {#scoped-polymorphic-function-types}

Rang-2-Typparameter besitzen einen expliziten lexikalischen
Gültigkeitsbereich. Unter einem Binder, der `N` Parameter einführt,
verweisen IDs unter `N` auf lokale Parameter; ID `N + k` verweist auf
Parameter `k` des umgebenden Bereichs. Verschachtelte Binder wenden
dieselbe Regel an. Die Substitution bewahrt lokal quantifizierte
Parameter und verschiebt freie Parameter beim Überschreiten eines Binders,
sodass ein äußerer Typ keinen lokalen einfangen kann.

Seit VBC 2.35 kodiert der Typ-Tag `0x0C` diese Darstellung sowohl in
Modulsignaturen als auch in Instruktionsoperanden. Die früheren
Rang-2-Tags, `0x09` in Modultabellen und `0x08` in Instruktionen, werden
abgelehnt, da sie diese Gültigkeitsbereiche nicht unterschieden. Das
Ändern eines Headers kann die fehlende Unterscheidung nicht beheben:
Bauen Sie den Cog und die Artefakte der Standardbibliothek mit dem
passenden Compiler aus dem Quelltext neu. Andere unterstützte ältere
Typkodierungen behalten ihre Bedeutung.

JSON-Typträger verwenden `ScopedRank2Function`; der alte Name
`Rank2Function` wird abgelehnt. Unversionierte binäre Serde-Kodierungen
können die beiden Bedeutungen nicht unterscheiden und werden für
Rang-2-Typen abgewiesen. Binärwerkzeuge müssen den versionierten
VBC-Codec verwenden. Signatursiegel für die Quellnutzung verwenden
ebenfalls diese kanonische Typkodierung und eine eigene Hash-Domäne; ein
früheres Siegel kann eine geänderte Gültigkeitsbereichssemantik nicht
autorisieren.

### Vorhandensein eines Quell-Rumpfs {#source-body-presence}

Seit VBC 2.24 verwenden Funktionsdeskriptoren Flag-Bit 3, um festzuhalten,
ob die Quelldeklaration einen Rumpf besitzt. Ein leerer Block zählt als
Rumpf; eine Vorwärtsdeklaration nicht. Synthetische Deskriptoren und
Module aus älteren Formatversionen stellen diese Tatsache nicht fest.
Reader leiten dies nicht aus nichtleerem Bytecode ab: Eine
Vorwärtsdeklaration kann eine generierte Return-Instruktion enthalten.

Das Laden von Archiven bewahrt diese Information für die numerische
Methodenauswahl. Sie identifiziert einen deklarierten Quell-Rumpf, ohne
dessen Rückgabespeicher, Eigentumsverhalten oder Korrektheit festzulegen.
Siehe [numerischer Methoden-Dispatch](/de/docs/stdlib/base#method-dispatch-surface).

## Vertrauensgrenze beim Laden von Modulen {#module-load-trust-boundary}

Das Laden eines `.vbc`-Moduls überschreitet eine Vertrauensgrenze: Die
Bytes könnten vom eigenen Compiler dieses Prozesses stammen
(vertrauenswürdig) oder von der Festplatte, aus dem Netzwerk oder aus
einem gemeinsam genutzten Cog-Archiv (nicht vertrauenswürdig). Die
Laufzeit stellt **zwei Ladestufen** bereit, sodass jede Aufrufstelle ihre
Vertrauensannahme explizit deklariert.

### Tolerantes Laden (vertrauenswürdige Quelle) {#lenient-load-trusted-source}

Die tolerante Stufe führt ausschließlich die strukturelle Dekodierung
sowie die Prüfung des V-LLSI-Flags „interpretierbar?“ durch — sonst
nichts. Verwenden Sie sie, wenn der Bytecode vom aktuell laufenden
Compiler stammt — zum Beispiel, nachdem `verum run` ein Programm
in-process erstellt und den frisch erzeugten Bytecode direkt an den
Interpreter übergibt. Den Validator über Bytecode laufen zu lassen,
dessen Herkunft bereits vertrauenswürdig ist, wäre verschwendete Arbeit.

### Validiertes Laden (nicht vertrauenswürdige Quelle) {#validated-load-untrusted-source}

Die validierte Stufe führt vier Durchläufe aus, bevor das Modul
ausgeführt werden darf:

1. **Strukturelle Dekodierung** — identisch zur toleranten Stufe.
2. **Inhaltshash-Verifikation.** Der Header trägt einen
   BLAKE3-Fingerabdruck über die Bytes nach dem Header. Zur Ladezeit
   berechnet die Laufzeit den Fingerabdruck neu und weist jede
   Abweichung zurück. Dies erkennt Manipulationen einzelner Bits am
   Artefakt auf der Festplatte. Die Prüfung läuft **vor der
   Dekompression**, da der Hash die rohen Wire-Bytes abdeckt —
   Manipulationen werden erkannt, ohne zuvor die Dekompressionskosten
   zu bezahlen.
3. **Abhängigkeitshash-Verifikation.** Ein unabhängiger Fingerabdruck
   des Abhängigkeitsgraphen der Cog-Distribution (ein BLAKE3 über die
   konkatenierten Abhängigkeitshashes). Ermöglicht es einem Build-Cache,
   Reproduzierbarkeitsprüfer oder Cog-Resolver, die Abhängigkeitsbäume
   zweier Module in `O(1)` zu vergleichen, ohne die vollständige
   Abhängigkeitstabelle zu durchlaufen.
4. **Bytecode-Validierung pro Instruktion.** Durchläuft den Bytecode
   jeder Funktion und weist zurück:
   - Funktionsreferenzen außerhalb des gültigen Bereichs in `Call` /
     `TailCall` / `CallG` / `NewClosure`.
   - **Abweichungen der Aufruf-Stelligkeit** — die Argumentanzahl jeder
     Aufrufstelle muss zur deklarierten Parameteranzahl des Ziels
     passen.
   - Registerreferenzen jenseits der deklarierten Registerdateigröße der
     Funktion.
   - Sprung-Offsets (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` / `Switch` /
     `TryBegin`), die außerhalb des Bytecode-Bereichs der Funktion
     liegen oder mitten im Operandenstrom einer anderen Instruktion
     landen.
   - Referenzen auf Konstantenpool, String-Tabelle oder Typentabelle
     außerhalb des gültigen Bereichs.
   - Decoder-Fehler mitten im Strom (eine Bytecode-Byteanzahl einer
     Funktion, die für die kodierte Instruktionsfolge zu klein ist).

Findet der Validator mehrere Mängel, wird die Diagnose als nummerierte
Liste ausgegeben — vollständiges forensisches Detail statt einer reinen
Anzahlzusammenfassung.

Verwenden Sie die validierte Stufe immer dann, wenn Bytecode von
irgendwo anders als dem Compiler in diesem Prozess stammt: von der
Festplatte geladene Archive, aus einer Cog-Registry bezogene Module, auf
der Kommandozeile übergebene Dateien, über das Netzwerk geladener
Bytecode oder per IPC geteilte Module. Die Kosten betragen `O(N)` in
Gesamtbytes (Hash) + `O(M)` in Instruktionsanzahl und fallen einmalig
beim Laden an. Die Ausführung prüft jeden Operanden gegen die aktive
Funktion.

### Schutzmaßnahmen auf Kodierungsebene {#encoding-layer-defenses}

Der oben beschriebene vierstufige validierte Ladevorgang arbeitet auf
bereits dekodierten Bytes. Weitere Schutzmaßnahmen sitzen eine Schicht
darunter — direkt im Byte-Decoder und im Archiv-Reader:

#### Ganzzahlen variabler Länge mit voller Breite {#full-width-variable-length-integers}

Eine vorzeichenlose VBC-Ganzzahl verwendet bis zu zehn Bytes. Jedes der
ersten neun Bytes trägt sieben Nutzbits bei. Ist ein zehntes Byte
vorhanden, sind seine einzigen zulässigen Werte `0x00` und `0x01`. Eine
größere Nutzlast würde 64 Bits überschreiten, und ein Fortsetzungsbit
würde ein elftes Byte erfordern. Neun `0xff`-Bytes gefolgt von `0x01`
kodieren `u64::MAX`. Dieselben Bytes kodieren `i64::MIN`, wenn die
Instruktion eine vorzeichenbehaftete ZigZag-Ganzzahl verlangt.

Archiv und Interpreter erzwingen diese Breitenregel. Kurze Werte können
weiterhin längere Kodierungen besitzen (beispielsweise dekodieren sowohl
`00` als auch `80 00` zu null). Systeme, die eine eindeutige
Bytedarstellung benötigen, sollten die kürzeste Form des Encoders
verwenden.

#### Schutzprüfungen gegen feindselige Allokationsgrößen {#hostile-size-allocation-guards}

Interpreter-Dispatch-Handler, die ein Allokations-`Layout` aus
Bytecode-Operanden konstruieren (`CbgrAlloc` in `ffi_extended.rs`;
`GpuAlloc`, `MallocManaged`, `GpuMemAlloc`, `Free` in `gpu.rs`),
behandeln feindselige Größen nahe `isize::MAX`, ohne zu paniken oder
stillschweigend auf ein kleineres Layout herabzustufen:

- **Allokationspfade** geben bei einem Layout-Fehler einen Nullzeiger
  zurück (der Standardvertrag für fehlgeschlagene Allokationen).
- **Deallokationspfade** verweigern den Aufruf von `dealloc` mit einem
  nicht passenden Layout und greifen sicher zurück, falls die
  Layout-Rekonstruktion jemals fehlschlägt.

#### Grenzen gegen Speicheramplifikation bei Archiven {#archive-memory-amplification-bounds}

Ein kompiliertes `.vbca`-Archiv auf der Festplatte ist ein Verzeichnis von
Moduleinträgen; der Header trägt `module_count`, und jeder Indexeintrag
deklariert `name_len`, `dep_count` und `data_size`. Ohne Obergrenzen
könnten von einem Angreifer kontrollierte Größen einen feindseligen
32-Byte-Header vor dem Lesen der Nutzdaten in eine
Multi-Terabyte-Allokationsanforderung verwandeln.

[`verum cog precompile`](/de/docs/reference/cli-commands#verum-cog-precompile)
erzeugt kompilierte `.vbca`-Archive.
[`verum package publish`](/de/docs/tooling/cog-packages#source-archive)
sendet komprimierte Quell-Tarballs in einem separaten
Veröffentlichungsformat.

Der Deserializer erzwingt architektonische Obergrenzen **vor jeder
Allokation** (`crates/verum_vbc/src/archive.rs`):

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — Archive, die diese
  Modulanzahl überschreiten, einschließlich eines Headers mit `u32::MAX`,
  werden am Header-Gate abgewiesen.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — Modulnamen sind durch Punkte
  getrennte Pfade; 16 KB fassen rund 1 000 Segmente.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — weist unplausible
  Abhängigkeitsanzahlen pro Modul zurück.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — Einzelmodul-Bytecode über
  1 GB wird abgelehnt.

Jeder Ablehnungsfehler benennt das auslösende Feld für eine sofortige
Triage.

#### Grenzen gegen Speicheramplifikation bei Modultabellen {#module-table-memory-amplification-bounds}

Der Deserializer pro Modul erzwingt dieselbe Klasse von Schutzmaßnahme
eine Schicht tiefer (`crates/verum_vbc/src/deserialize.rs`): Ein
Modul-Header deklariert vier `*_count`-Felder — `type_table_count`,
`function_table_count`, `constant_pool_count` und
`specialization_table_count` — jeweils gedeckelt auf **`1 048 576`**
(`MAX_*_ENTRIES = 1 << 20`), bevor irgendein Tabellenpuffer allokiert wird.
Verstöße liefern einen typisierten Fehler
`TableTooLarge { field, count, max }`.

#### Grenzen gegen Speicheramplifikation auf Deskriptorebene {#descriptor-level-memory-amplification-bounds}

Jeder Typ-, Funktions- und Spezialisierungsdeskriptor trägt
Varint-kodierte Zähler, die begrenzt werden, bevor eine
Deskriptor-Sammlung allokiert wird:

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — entspricht der
  Rekursionsgrenze des Frontends.
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

Verschachtelte Zähler pro Parameter, pro Variante und pro Typ-Referenz
tragen engere Grenzen:

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — Protokoll-Bounds an einem
  Typparameter (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — Strukturfelder pro
  Variante (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — Stelligkeit generischer
  Instanziierung (`MyType<Int, Text, …>`).
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — Parameteranzahl einer
  Funktionstyp-Signatur.
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — Kontextliste eines
  Funktionstyps (`using [Logger, Database, …]`).

#### Grenzen für Bytecode-Abschnitte {#bytecode-section-bounds}

Komprimierte Bytecode-Abschnitte deckeln `uncompressed_size` vor der
Dekompressionsallokation:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — weist aufgeblähte
  Längen-Header zurück, bevor Dekompressionspuffer reserviert werden.

Bytecode-Abschnitte der Größe null werden am Eingang abgewiesen, und
Abschnittsoffset-Arithmetik verwendet durchgängig geprüfte Addition.

### Implementierungsschnittstelle (Rust) {#implementation-surface-rust}

Die Vertrauensgrenze wird auf der Crate `verum_vbc` als
tolerant/validiert-Paare bereitgestellt (`deserialize_module` /
`deserialize_module_validated` und `Interpreter::try_new` /
`try_new_validated`), während `VbcArchive::load_module` bedingungslos
`deserialize_archive_member_validated` aufruft. Ein Validierungsfehler
erscheint als `InterpreterError::ValidationFailed { module_name, reason }`,
wobei `reason` die aufbereitete Mängelliste enthält.

### Validierung während der Codegenerierung {#codegen-time-validation}

Über die Validierung zur Ladezeit hinaus führt die Codegen-Pipeline
denselben strukturellen Validator für jedes frisch erzeugte Modul aus,
bevor es an den Aufrufer zurückgegeben wird. Das Gate ist
`CodegenConfig.validate` mit dem Standardwert `true`, sodass
Produktions-Builds stets dieses Sicherheitsnetz erhalten:

| Feld | Standard | Wirkung |
|------|----------|---------|
| `validate` | `true` | Nachdem `build_module()` das finale `VbcModule` aus dem akkumulierten Codegen-Zustand konstruiert hat, ruft `finalize_module` `validate::validate_module(&module)` (strikter Modus) auf. Fehler des Validators erscheinen als `CodegenError::internal` mit dem Modulnamen und der zugrunde liegenden Diagnose in der Meldung. |

Schalten Sie dies über `config.validate = false` nur ab, wenn der Aufrufer
bereits vorgelagert validiert hat (beispielsweise bei einem
inkrementellen Rebuild, der ein zuvor validiertes Modul wiederverwendet).
Der Validator läuft in `O(module-size)`.

## Interpreter {#interpreter}

Der Bytecode-Interpreter (`verum_vbc::interpreter`) verzweigt über eine
Tabelle, die auf **89 Handler-Dateien** unter
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` aufgeteilt
ist (75 Top-Level-Dateien einschließlich `mod.rs` sowie 14 verschachtelte
Dateien in `arith_extended/`, `extended/`, `memory_collections/`,
`scalar_leaf/` und `scalar_run/`), gruppiert nach Familien:

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / Stufenprüfungen und
  `CbgrExtended` (`0x78`).
- `cubical.rs` — `0xDE`-Sub-Ops (beim AOT-Codegen gelöscht; im
  Interpreter / REPL direkt ausgeführt).
- `time_extended.rs`, `sys_extended.rs`, `mach_extended.rs`,
  `sync_extended.rs` — `0xF0–0xF3`-Sub-Opcodes für Zeitmessung,
  OS/Laufzeit, Mach-VM und Synchronisation.
- `tensor_extended.rs` — `0xFC` einheitliche Tensor-Sub-Opcodes
  (`TensorSubOpcode` und `TensorExtSubOpcode`).
- `ml_extended.rs` — `0xFD` ML-Sub-Opcodes.
- `gpu.rs` — `0xF8–0xFB` GPU-Dispatch (im Interpreter über einen
  CPU-Simulator ausgeführt).
- `method_dispatch.rs` + `object_dispatch.rs` — Auflösung von
  Protokoll- und Objektmethoden.
- `async_nursery.rs` + `async_runtime.rs` — `0xA0–0xAF` strukturierte
  Nebenläufigkeit.
- `context.rs` + `ctx_runtime.rs` — `0xB0–0xB7` Capability- und
  Kontext-Stack.
- `meta.rs` — `0xB8–0xBB` Compile-Zeit-Reflexion und Quoting.
- Verbleibende familienspezifische Handler decken Ganzzahl-/Gleitkomma-/
  generische Arithmetik, bitweise Operationen, Vergleiche, Kontrollfluss,
  Aufrufe, typisiertes Kopieren/Retain, Sammlungen (`list_storage.rs`,
  `deque_storage.rs`, `text_storage.rs`), Iteratoren, Generatoren,
  Ausnahmen, Laufzeitbrücken für Datei/Netzwerk/Prozess/Stdio/Umgebung/Pfad
  sowie SIMD ab.

Der Ausführungszustand liegt in `interpreter::state` — einer
Registerdatei, einem Aufruf-Stack, dem CBGR-Heap und dem Kontext-Stack.

## AOT-Lowering {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` durchläuft VBC und emittiert
äquivalente LLVM-IR. Stufenbewusstes CBGR-Lowering bildet
`verum_vbc::types::CbgrTier` (`Tier0` / `Tier1` / `Tier2`) anhand des
Opcodes der Referenz (`Ref` vs. `RefChecked` vs. `RefUnsafe`) auf
`RefTier` (`Tier0` / `Tier1` / `Tier2`) ab. Kubische Opcodes werden zu
Identität / Durchleitung abgesenkt (Beweislöschung).

Array-Aufrufbindungen behalten den generischen Elementzugriff bei, bis
die physische Speicherung feststeht. Das LLVM-Lowering leitet diese
Speicherung vom ausgewählten ausführbaren Produzenten ab, nicht von der
deklarierten Array-Form oder dem Quell-Rumpf-Flag. Seine begrenzte
Analyse unterscheidet Listen- und gepackte Ergebnisse und weist nicht
unterstützte Parameter- oder Kontrollflussfälle zurück; siehe
[Speicherung von Array-Aufrufergebnissen](/de/docs/architecture/codegen#storage-of-array-call-results).

## GPU-Lowering {#gpu-lowering}

`@device(gpu)`-Funktionen laufen über `verum_codegen::mlir` statt über
LLVM — `TensorExtended` (`0xFC`)-Operationen wie `BatchMatmul`, `Conv`
und `FlashAttention` werden über `verum.tensor` → `linalg` →
`gpu`-Dialekt → PTX / HSACO / SPIR-V / Metal abgesenkt. Siehe
**[Codegen → MLIR-Backend](/de/docs/architecture/codegen#mlir-backend)**.

## Proof-Carrying Code {#proof-carrying-code}

Wenn `@verify(certified)` gesetzt ist, enthält VBC Beweiszertifikate:

```
certificate:
  obligation:   SMT obligation hash
  proof_term:   serialised proof (size varies)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    build identity
```

Nachgelagerte Konsumenten können dem Zertifikat vertrauen und die
Verifikation überspringen, den Beweis offline über `verum_proof` erneut
prüfen oder mit einem frischen Solver-Lauf neu verifizieren.

## Inspektion {#inspection}

Erzeugen Sie im Rahmen eines Builds einen menschenlesbaren VBC-Dump:

```bash
verum build --emit-vbc
```

Der Dump wird neben der Eingabedatei als `<input>.vbc.txt`
(`input.with_extension("vbc.txt")`) geschrieben. Für eine Aufschlüsselung
nach Phasen fügen Sie `--timings` hinzu.

## Siehe auch {#see-also}

- **[Kompilierungspipeline](/de/docs/architecture/compilation-pipeline)**
  — VBC wird in Phase 5 emittiert.
- **[Codegen](/de/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** —
  Interpretation auf Stufe 0 vs. AOT auf Stufe 1.
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — die Opcodes 0x70–0x77 (und typisierte Referenzen 0x7A–0x7D) im Detail.
