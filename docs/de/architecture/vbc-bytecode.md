---
sidebar_position: 3
title: VBC-Bytecode
description: "Verum-Dokumentation: VBC-Bytecode."
locale: "de"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "8813b61fba8d7d01"
slug: "/de/docs/architecture/vbc-bytecode"
---

# VBC — Verum Bytecode {#vbc-verum-bytecode}

VBC (Verum Bytecode) ist Verums einheitliche Zwischendarstellung. Jedes
Programm wird nach VBC abgesenkt; von dort aus führt der Interpreter es direkt
aus (Stufe 0), oder das AOT-Backend senkt es nach LLVM IR ab (Stufe 1).
Dasselbe Modulformat transportiert auch GPU-Kernel, die über MLIR nach
PTX / HSACO / SPIR-V / Metal abgesenkt werden.

## Entwurfsziele {#design-goals}

1. **Einzelne IR** — VBC ist sowohl der Bytecode als auch das Lowering-Ziel;
   in der Hauptpipeline gibt es keine separate MIR.
2. **Typisiert** — jeder Wert und jedes Register besitzt einen Typ, den der
   Verifizierer prüfen kann.
3. **CBGR-bewusst** — Prüfungen von Generation, Epoche und Capability bei
   CBGR (Capability-basierte Generationenreferenzen) sind explizite Opcodes
   (`Ref`, `Deref`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`), sodass
   Stufenentscheidungen bis in das Backend erhalten bleiben.
4. **Kubisch-bewusst** — Pfadtypen und Transporte besitzen Opcodes, die die
   Codegenerierung in Release-Builds zur Identität löscht.
5. **Portabel** — serialisierbar für die Distribution (kompilierte
   `.vbca`-Archive enthalten VBC + Metadaten + optionale Beweiszertifikate).

## Opcode-Übersicht {#opcode-map}

Der VBC-Befehlssatz umfasst rund 350 primäre Opcodes sowie mehrere
erweiterte Opcode-Tabellen für Arithmetik, Tensor-Operationen, kubische
Primitive und CBGR-Stufen-Lowering.

| Bereich        | Familie                      | Repräsentative Opcodes |
|----------------|------------------------------|------------------------|
| 0x00 – 0x0F    | Laden / Verschieben / Konvertieren | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Ganzzahl-Arithmetik          | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI` |
| 0x20 – 0x2F    | Gleitkomma-Arithmetik & erweitert | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Bitweise + generische Arithmetik | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Vergleiche                   | `EqI`/`NeI`/`Lt`/`Le`/`Gt`/`Ge` (Int + Float), `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Kontrollfluss                | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Objekte / Collections        | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **CBGR-Referenzen**          | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR- / Text-Erweiterungen   | `CbgrExtended` (0x78), `TextExtended` (0x79) |
| 0x80 – 0x8F    | Generischer Dispatch         | `CallG`, `CallV`, `CallC`, `SizeOfG`, `AlignOfG`, `Instantiate`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf` |
| 0x90 – 0x9F    | Pattern Matching & Logik     | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not` |
| 0xA0 – 0xAF    | Async / strukturierte Nebenläufigkeit | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error` |
| 0xB0 – 0xBF    | Kontext / Capability / Meta  | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Iteration / Text / Set       | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Ausnahmen / Verträge / Kubisch / Kanäle | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Syscalls / Atomics / Autodiff | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xFF    | Tensor / GPU / ML            | `TensorNew`, `TensorBinop`, `TensorUnop`, `TensorMatmul`, `TensorReduce`, `TensorReshape`, `TensorTranspose`, `TensorSlice`, `GpuExtended` (0xF8), `GpuSync`, `GpuMemcpy`, `GpuAlloc`, `TensorExtended` (0xFC), `MlExtended` (0xFD), `TensorFull` (0xFE), `TensorFromSlice` (0xFF) |

### Erweiterte Opcode-Tabellen {#extended-opcode-tables}

Mehrere primäre Opcodes dienen als Präfixe für Tabellen mit zweitem Byte:

- **`CubicalExtended` (0xDE)** — Pfad / Intervall / Univalenz.
  `PathRefl`, `PathLambda`, `PathApp`, `PathSym`, `PathTrans`,
  `PathAp`, `Transport`, `Hcomp`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`.
- **`SimdExtended` (0x2A)** — 67 SIMD-Operationen einschließlich `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, Gather /
  Scatter. Die Variantenanzahl wird durch den Drift-Test
  `simd_meta_count_pinned_at_sixty_seven` auf `SimdSubOpcode::ALL` festgeschrieben.
- **`TensorExtended` (0xFC)** — Attention, Softmax, Layernorm,
  Batchnorm, Einsum, Conv, das Flash-Attention-Intrinsic.
- **`GpuExtended` (0xF8)** — Kernel-Start, Synchronisation, Memcpy,
  Stream-Verwaltung, Geräte-Allokation.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CmpExtended` (0x4F)**, **`MlExtended` (0xFD)** — familienspezifische
  Erweiterungen.
- **`Extended` (0x1F)** — allgemeines Erweiterungs-Byte für erstrangige
  Instruktionen, die in keinen der Familien-Namensräume passen.
  Wire-Format `[0x1F] [sub_op:u8] [operands...]`. Sub-Op `0x00`
  ist als Vorwärtskompatibilitäts-Anker reserviert; Encoder dürfen ihn
  nicht emittieren, Decoder akzeptieren ihn als No-Op, sodass künftige
  Erweiterungen sauber landen können, ohne ältere Interpreter zu brechen.
  Während eines Opcode-Raum-Audits aus einem zuvor reservierten Opcode-Slot
  herausgelöst.

#### Längenpräfix für erweiterte Operanden {#extended-operand-length-prefix}

Familien mit Längenpräfix umfassen Arithmetik, FFI, Speicher, CBGR, Tensoren
und GPU-Operationen. Ihr Wire-Layout lautet:

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

Die Byte-Anzahl erlaubt es einem strukturellen Decoder, die folgende Instruktion
zu lokalisieren, selbst wenn er die Nutzlast lediglich kopieren muss. Der
allgemeine Opcode `Extended` verwendet ein anderes Format: Sein Sub-Opcode
bestimmt die Operanden direkt.

Zur Ausführungszeit muss jeder Register-, Ganzzahl- und Gleitkomma-Operand
innerhalb der aktuellen Funktion liegen. Ein abgeschnittener Operand löst an
seinem Start-Programmzähler `InvalidBytecode` aus, selbst wenn unmittelbar
danach im Modul eine weitere Funktion folgt.

### Slice-Opcodes (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

Slices in VBC sind `FatRef`-Werte, die `(ptr, len, elem_size)`-Metadaten im
`reserved`-Feld tragen (`0 = NaN-geboxter Value`, `1/2/4/8 = roher
Ganzzahl-Stride`). Die zugehörigen Sub-Ops:

| Sub-Op             | Code  | Format                                   | Hinweise |
|--------------------|-------|------------------------------------------|----------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | Unterreferenz aus Array/List; leitet Stride vom Quell-`ObjectHeader` ab. |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | Innere Struct-Referenz. |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | Array-Element-Referenz. |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | Fat-Pointer für Trait-Objekt. |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | Extrahiert den rohen Zeiger. |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | Liest `metadata` aus der FatRef. |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | Stride-bewusst (berücksichtigt `reserved`). |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | Ebenso, ohne Bereichsprüfung. |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | Stride-bewusstes Subslicing. |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | Zwei FatRefs `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | Erzeugt eine FatRef ab dem rohen Zeiger mit dem angegebenen Element-Stride (1, 2, 4 oder 8 Bytes). |

`TextSubOpcode::AsBytes` (`0x34`, unter `TextExtended` 0x79) ist das
Dispatch-Ziel für `text.as_bytes()`, unabhängig davon, ob der Wert ein
NaN-geboxter kleiner String oder ein auf dem Heap allokierter `Text` ist. Es
materialisiert eine Byte-Slice-`FatRef` mit `elem_size=1` und kopiert die sechs
Inline-Bytes eines kleinen Strings in einen frischen Heap-Puffer, sodass die
zurückgegebene Referenz eine stabile Adresse besitzt.

Summiert man primäre + erweiterte Tabellen: 250 primäre Opcodes plus 863
Sub-Ops über 20 erweiterte Tabellen — **1113 insgesamt**, gezählt aus
`pub enum Opcode` und den zwanzig `*SubOpcode`-Enums in
`crates/verum_vbc/src/instruction.rs`.

Die größten Tabellen sind `Tensor` (149), `Gpu` (97), `Math` (84), die
allgemeine `Extended`-Tabelle (71), `Simd` (67), `Arith` (63), `Ml` (62) und
`Cbgr` (60).

## Modulformat {#module-format}

Ein VBC-Modul besitzt ein selbstbeschreibendes Layout:

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        Bitfeld
  module_name_offset: Offset in der String-Tabelle
string_table:   eindeutige UTF-8-Strings, mit dem leeren String an Offset 0
type_table:     Liste internierter Typen
const_table:    Liste internierter Konstanten
function_table: Liste der Funktionsdefinitionen
  jede Funktion:
    Name, Signatur, lokale Typen, Bytecode, Debug-Informationen
proof_certificates:  optional — für @verify(certified)
metadata:            Attribute auf Modulebene
```

Modul-Bytecode unterstützt LZ4- und Zstd-Kompression. Das Laden konstruiert
dekodierte Tabellen und Bytecode; das Format verspricht keine
Zero-Copy-Deserialisierung.

### Archivkompatibilität und Feldsichtbarkeit {#archive-compatibility-and-field-visibility}

Das aktuelle VBC-Modulformat ist **2.64**. Seit 2.25 können Felddeskriptoren
die vollständig deklarierte Sichtbarkeit tragen, einschließlich Beschränkungen
auf einen Cog- oder Modul-Gültigkeitsbereich. Dies ist das innere Modulformat;
der äußere `.vbca`-Archivcontainer besitzt eine eigene Version, **1.0**.

Der String-Offset null identifiziert stets den leeren String. Nicht-leere
Namen haben eindeutige Offsets; der Modul-Header identifiziert seinen Namen
über `module_name_offset`. String-Einträge besitzen eindeutige, zusammenhängende
Byte-Offsets. Das Laden lehnt Tabellen mit fehlendem Leerstring-Eintrag,
doppelten Strings oder inkonsistenten Offsets ab, statt zu raten, welche
Deklaration ein Offset benennen sollte. Erstellen Sie betroffene Archive mit der
aktuellen Toolchain aus den Quellen neu; ein Ändern des Versions-Headers kann
mehrdeutige Identitäten nicht reparieren.

Module aus der Zeit vor VBC 2.25 werden ohne diese Deklarations-Policy
dekodiert. Eine fehlende Policy bleibt unbekannt: Das ältere grobe
Sichtbarkeits-Flag kann sie nicht rekonstruieren. Das Bestehen einer
Formatkompatibilitätsprüfung belegt daher nicht die vom Compiler benötigte
Feldzugriffs-Policy.

Wenn der Compiler eine unbekannte archivierte oder deklarierte Sichtbarkeit
meldet und zum Neuerstellen des deklarierenden Cogs auffordert, bauen Sie
diesen Cog mit der aktuellen Toolchain über
[`verum cog precompile`](/de/docs/reference/cli-commands#verum-cog-precompile)
aus den Quellen neu. Das Neuerstellen bewahrt die Policies der Quelldeklarationen
im neuen Archiv; ein Ändern des Versions-Headers eines Archivs liefert keine
fehlenden Metadaten nach.

### Aufrufbare Deklarationen und Umgebungen {#callable-declarations-and-environments}

Quellmetadaten unterscheiden die Aufrufbarkeitsanforderung `F: fn(A) -> B`
von der exakten Typgleichung `where F = fn(A) -> B`. Eine
Aufrufbarkeitsanforderung prüft, ob ein Argument den deklarierten Aufrufvertrag
erfüllt; sie ersetzt nicht die Identität dieses Arguments durch die Signatur.
VBC 2.64 bewahrt diese Unterscheidung in beibehaltenen Funktions-, Typ- und
Implementierungsdeklarationen. Ältere Träger, die diese Unterscheidung nicht
herstellen können, werden abgelehnt; unabhängige, eindeutige Deklarationen
erfordern diese neuere Quelldarstellung nicht.
Compiler-Metadaten-Caches verwenden Schema 11 und müssen neu generiert werden,
wenn ihr Schema nicht zum verbrauchenden Compiler passt.

Die Closure-Erzeugung trägt ihre deklarierten Capture-Typen, lexikalischen
Typargumente und einen expliziten Eigentumsvertrag für die Umgebung. VBC 2.63
fügt diesen Eigentumsvertrag der bezeugten Erzeugungsinstruktion hinzu. Eine
Funktionssignatur allein legt nicht fest, wem ihre Captures gehören. Der
Interpreter kopiert unveränderliche Captures über die gemeinsame
Typ-Kopie-Transaktion und behält die resultierende Umgebung über aufrufbare
Kopien hinweg bei; der letzte Eigentümer zerstört seine Captures. Fehlende,
inkonsistente oder nicht unterstützte Evidenz führt zur Ablehnung. Siehe
[Closures](/de/docs/language/functions#closures) für die Grenzen nativer und
veränderlicher Captures.

### Bereichsgebundene polymorphe Funktionstypen {#scoped-polymorphic-function-types}

Rang-2-Typparameter besitzen einen expliziten lexikalischen Gültigkeitsbereich.
Unter einem Binder, der `N` Parameter einführt, verweisen IDs unterhalb von `N`
auf lokale Parameter; die ID `N + k` verweist auf Parameter `k` des
umschließenden Bereichs. Verschachtelte Binder wenden dieselbe Regel an. Die
Substitution bewahrt lokal quantifizierte Parameter und verschiebt freie
Parameter beim Überqueren eines Binders, sodass ein äußerer Typ keinen lokalen
einfangen kann.

VBC 2.35 verwendet für diese Repräsentation sowohl in Modulsignaturen als auch
in Instruktionsoperanden den Typ-Tag `0x0C`. Die früheren Rang-2-Tags, `0x09`
in Modultabellen und `0x08` in Instruktionen, werden abgelehnt, weil sie diese
Gültigkeitsbereiche nicht unterschieden haben. Das Ändern eines Headers kann
die fehlende Unterscheidung nicht beheben: Bauen Sie die Cog- und
Standardbibliothek-Artefakte mit dem passenden Compiler aus den Quellen neu.
Andere unterstützte ältere Typkodierungen behalten ihre Bedeutung.

JSON-Typträger verwenden `ScopedRank2Function`; der alte Name `Rank2Function`
wird abgelehnt. Unversionierte binäre Serde-Kodierungen können die beiden
Bedeutungen nicht unterscheiden und werden für Rang-2-Typen zurückgewiesen.
Binäre Werkzeuge müssen den versionierten VBC-Codec verwenden. Auch
Signature-Seals bei Quellnutzung verwenden diese kanonische Typkodierung und
eine neue Hash-Domäne; ein früheres Seal kann keine geänderte Bereichssemantik
autorisieren.

### Vorhandensein des Quellrumpfs {#source-body-presence}

Funktionsdeskriptoren in VBC 2.24 verwenden Flag-Bit 3, um festzuhalten, ob
die Quelldeklaration einen Rumpf besitzt. Ein leerer Block zählt als Rumpf;
eine Vorwärtsdeklaration nicht. Synthetische Deskriptoren und Module aus
älteren Formatversionen belegen diese Tatsache nicht. Leser schließen sie nicht
aus nicht-leerem Bytecode: Eine Vorwärtsdeklaration kann eine generierte
Return-Instruktion enthalten.

Das Laden von Archiven bewahrt diese Information für die Auswahl numerischer
Methoden. Es identifiziert einen deklarierten Quellrumpf, ohne dessen
Rückgabespeicher, Eigentumsverhalten oder Korrektheit festzulegen. Siehe
[numerischer Methoden-Dispatch](/de/docs/stdlib/base#method-dispatch-surface).

## Vertrauensgrenze beim Laden von Modulen {#module-load-trust-boundary}

Das Laden eines `.vbc`-Moduls überschreitet eine Vertrauensgrenze: Die Bytes
könnten aus dem eigenen Compiler dieses Prozesses stammen (vertrauenswürdig)
oder von der Festplatte, aus dem Netzwerk oder aus einem geteilten Cog-Archiv
(nicht vertrauenswürdig). Die Laufzeit stellt **zwei Ladestufen** bereit, sodass
jeder Aufrufort seine Vertrauensannahme explizit deklariert.

### Tolerantes Laden (vertrauenswürdige Quelle) {#lenient-load-trusted-source}

Die tolerante Stufe führt die strukturelle Dekodierung + die
V-LLSI-Flag-Prüfung „interpretierbar?“ durch, sonst nichts. Verwenden Sie sie,
wenn der Bytecode vom Compiler stammt, der gerade läuft — etwa nachdem
`verum run` ein Programm im selben Prozess gebaut hat und den frisch
emittierten Bytecode direkt an den Interpreter übergibt. Den Validator über
Bytecode laufen zu lassen, dessen Herkunft bereits vertrauenswürdig ist, wäre
nur verschwendete Arbeit.

### Validiertes Laden (nicht vertrauenswürdige Quelle) {#validated-load-untrusted-source}

Die validierte Stufe durchläuft vier Prüfgänge, bevor das Modul ausgeführt
werden darf:

1. **Strukturelle Dekodierung** — identisch zur toleranten Stufe.
2. **Prüfung des Inhalts-Hashs.** Der Header trägt einen blake3-Fingerabdruck
   über die Bytes nach dem Header. Zur Ladezeit berechnet die Laufzeit den
   Fingerabdruck neu und lehnt jede Abweichung ab. Dies erkennt
   Einzelbit-Manipulationen am Festplattenartefakt — jemand hat eine
   `.vbc`-Datei direkt editiert und vergessen, den Hash neu zu setzen. Die
   Prüfung läuft **vor der Dekompression**, da der Hash über die rohen
   On-Wire-Bytes gebildet wird. Bei einem komprimierten Modul ist das die
   komprimierte Nutzlast, exakt das, was der Serialisierer gehasht hat, sodass
   Manipulationen erkannt werden, ohne zuvor die Dekompressionskosten zu zahlen.
3. **Prüfung des Abhängigkeits-Hashs.** Ein unabhängiger Fingerabdruck des
   Abhängigkeitsgraphen der Cog-Distribution (ein blake3 über die
   konkatenierten Abhängigkeits-Hashes). Ermöglicht es einem Build-Cache,
   Reproduzierbarkeitsprüfer oder Cog-Resolver, die Abhängigkeitsbäume zweier
   Module in `O(8)` zu vergleichen, ohne die gesamte Abhängigkeitstabelle zu
   durchlaufen.
4. **Bytecode-Validierung je Instruktion.** Durchläuft den Bytecode jeder
   Funktion und lehnt ab:
   - Bereichsüberschreitende Funktionsreferenzen in `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Abweichungen der Aufruf-Stelligkeit** — die Argumentanzahl jedes
     Aufruforts muss zur deklarierten Parameteranzahl des Ziels passen.
   - Registerreferenzen jenseits der deklarierten Registerdateigröße der
     Funktion.
   - Sprung-Offsets (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`), die außerhalb des Bytecode-Bereichs der Funktion
     liegen ODER mitten in den Operandenstrom einer anderen Instruktion landen.
   - Bereichsüberschreitende Referenzen in Konstantenpool, String-Tabelle oder
     Typtabelle.
   - Decoder-Fehler mitten im Datenstrom (eine Bytecode-Byteanzahl der Funktion,
     die für die kodierte Instruktionsfolge zu klein ist).

Findet der Validator mehrere Fehler, wird die Diagnose als nummerierte Liste
ausgegeben — vollständiges forensisches Detail statt einer reinen
Anzahl-Zusammenfassung.

Verwenden Sie die validierte Stufe immer dann, wenn Bytecode von irgendwo
anders als dem Compiler in diesem Prozess stammt: von der Festplatte geladene
Archive, aus einer Cog-Registry bezogene Module, auf der Kommandozeile
übergebene Dateien, über das Netzwerk geladener Bytecode oder über IPC geteilte
Module. Die Kosten betragen `O(N)` in Gesamtbytes (Hash) + `O(M)` in
Instruktionsanzahl, einmalig beim Laden bezahlt. Die Ausführung prüft jeden
Operanden gegen die aktive Funktion.

### Warum die Architektur entscheidend ist {#why-the-architecture-matters}

Dasselbe architektonische Anti-Pattern existierte an drei Stellen: dem
Bytecode-Validator, dem Inhalts-Hash und dem Abhängigkeits-Hash. Jede davon
war eine sicherheitskritische Schutzmaßnahme, die als öffentliches Feld oder
öffentliche Funktion mit **null Produktionsaufrufern** implementiert war —
wirkungslos, bis die Verdrahtung zur Ladezeit darauf reagierte. Die Lehre: Ein
öffentliches Feld, das einen sicherheitskritischen Wert trägt, ohne einen
Codepfad, der auf diesen Wert REAGIERT, ist ein TODO — unabhängig davon, wie
das Feld benannt oder dokumentiert ist.

### Schutzmechanismen der Kodierungsschicht {#encoding-layer-defenses}

Die oben beschriebene vierstufige validierte Ladephase arbeitet auf bereits
dekodierten Bytes. Zwei weitere Schutzmechanismen sitzen eine Schicht tiefer —
direkt im Byte-Decoder:

#### Ganzzahlen variabler Länge mit voller Breite {#full-width-variable-length-integers}

Eine vorzeichenlose VBC-Ganzzahl verwendet bis zu zehn Bytes. Jedes der ersten
neun trägt sieben Nutzlast-Bits bei. Ist ein zehntes Byte vorhanden, sind seine
einzigen zulässigen Werte `0x00` und `0x01`. Eine größere Nutzlast würde 64 Bits
überschreiten, und ein Fortsetzungs-Bit würde ein elftes Byte erfordern. Neun
`0xff`-Bytes gefolgt von `0x01` kodieren `u64::MAX`. Dieselben Bytes kodieren
`i64::MIN`, wenn die Instruktion eine vorzeichenbehaftete ZigZag-Ganzzahl
verlangt.

Archiv und Interpreter erzwingen diese Breitenregel. Kurze Werte können dennoch
längere Kodierungen haben. Beispielsweise dekodieren sowohl `00` als auch
`80 00` zu null. Systeme, die eine eindeutige Byte-Repräsentation benötigen,
sollten die kürzeste Form des Encoders verwenden.

#### Schutz gegen feindselige Allokationsgrößen {#hostile-size-allocation-guards}

Mehrere Dispatch-Handler des VBC-Interpreters (`CbgrAlloc` in
`ffi_extended.rs`; `GpuAlloc`, `MallocManaged`, `GpuMemAlloc`, `Free` in
`gpu.rs`) konstruieren ein Allokations-`Layout` aus im Bytecode mitgeführten
Operandengrößen. Angreifender Bytecode kann Größen nahe `isize::MAX` anfordern;
`Layout::from_size_align` gibt für solche Größen korrekt einen Fehler zurück,
doch der umgebende Code pflegte entweder:

- Den Interpreter per `.unwrap()` auf einem verketteten Fallback zum **Absturz**
  zu bringen (DoS-Angriffsfläche), oder
- **Stillschweigend herabzustufen** auf ein 1-Byte-`Layout::new::<u8>()`,
  während der Aufrufer noch glaubte, er hätte `size` Bytes erhalten — ein
  vorprogrammierter Heap-Überlauf beim ersten Schreibzugriff hinter Byte 0, und
  auf dem Freigabepfad ein `dealloc(ptr, 1-byte-layout)` für eine
  `N`-Byte-Allokation = `std::alloc`-UB.

Die grundlegende Korrektur:

- **Allokationspfade** geben bei Layout-Fehlern einen Nullzeiger zurück (der
  Standardvertrag bei fehlgeschlagenem Malloc; der `Err(e) => ...`-Zweig des
  Aufrufers greift).
- **Der Freigabepfad** *leakt* den Puffer bei einem Layout-Fehler, statt
  `dealloc` mit einem falschen Layout aufzurufen. Die architektonische
  Invariante (`allocated_buffers` enthält ausschließlich Größen, für die ein
  Allokations-Layout erfolgreich konstruiert wurde) macht den Fehlerzweig in der
  Praxis unerreichbar; ein Leak ist der sichere Standard-Fallback für den
  unmöglichen Fall.

Die allgemeine Lehre: In einem Vertrauensgrenzen-Handler ist
`unwrap_or(default)` *besonders* gefährlich, wenn der Standardwert funktional
kleiner ist als die angeforderte Ressource — er belügt Aufrufer über die
Ressource und erzeugt einen schlimmeren Fehlermodus als der eigentliche
Fehlerfall.

#### Grenzen für Speicher-Amplifikation bei Archiven {#archive-memory-amplification-bounds}

Ein kompiliertes `.vbca`-Archiv auf der Festplatte ist ein Verzeichnis von
Moduleinträgen; der Header trägt `module_count`, und jeder Indexeintrag
deklariert `name_len`, `dep_count` und `data_size`. Ohne Grenzen verwandeln
diese vom Angreifer kontrollierten Größen einen 32-Byte-feindseligen Header in
eine Terabyte-Allokationsanforderung — ein Speicher-Amplifikations-Denial-of-Service,
der den Loader zu Fall bringt, bevor der eigentliche Dateiinhalt überhaupt
gelesen wird.

[`verum cog precompile`](/de/docs/reference/cli-commands#verum-cog-precompile)
erzeugt kompilierte `.vbca`-Archive.
[`verum package publish`](/de/docs/tooling/cog-packages#source-archive) sendet
komprimierte Quell-Tarballs in einem separaten Publikationsformat.

Der Deserialisierer erzwingt architektonische Obergrenzen **vor jeder
Allokation**:

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — Archive, die diese Modulanzahl
  überschreiten, einschließlich eines Headers, der `u32::MAX` behauptet, werden
  am Header-Gate abgelehnt.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — Modulnamen sind punktgetrennte
  Pfade; 16 KB entsprechen grob 1 000 Segmenten.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — ein einzelnes Modul, das von mehr als
  4 K anderen abhängt, ist unplausibel.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — Einzelmodul-Bytecode jenseits von 1 GB
  ist strukturell verdächtig und wird verweigert.

Jede Ablehnungsfehlermeldung benennt das verletzende Feld, sodass die
Fehleranalyse sofort möglich ist.

#### Grenzen für Speicher-Amplifikation bei Modultabellen {#module-table-memory-amplification-bounds}

Der modulbezogene Deserialisierer trägt dieselbe Schutzklasse eine Schicht
tiefer: Ein feindseliger Modul-Header (direkt geladen, nicht über ein Archiv)
deklariert vier `*_count`-Felder — `type_table_count`, `function_table_count`,
`constant_pool_count`, `specialization_table_count` — jeweils ein `u32`, das
eine `Vec::with_capacity(count as usize)`-Allokation steuert, **bevor** der
Deserialisierer auch nur einen einzigen Eintrag liest.

Ein 64-Byte-feindseliger Modul-Header könnte über die vier Tabellen hinweg
500 GB–2 TB anfordern. Der Deserialisierer erzwingt
`MAX_*_ENTRIES = 1 048 576` pro Tabelle und lehnt vor jeder Allokation ab.
Reale Module tragen höchstens einige Tausend Einträge in jeder dieser Tabellen;
1 M liegt bequem über jedem plausiblen Modul und bleibt weit unterhalb der
Überlaufklippe.

Ein typisierter Fehler `TableTooLarge { field, count, max }` benennt das
verletzende Feld für die Analyse.

#### Grenzen für Speicher-Amplifikation auf Deskriptorebene {#descriptor-level-memory-amplification-bounds}

Eine Schicht weiter unten trägt jeder Typ- / Funktions- /
Spezialisierungs-Deskriptor varint-kodierte Zähler (`type_params_count`,
`fields_count`, `variants_count`, `protocols_count`, `methods_count`, …), die
Allokationen je Deskriptor steuern. Ein Varint kann `u64::MAX` kodieren, was
auf 64-Bit-Plattformen zu `usize::MAX` gecastet wird —
`with_capacity(usize::MAX)` bricht den Prozess in den meisten Rust-Allokatoren
ab.

Enge architektonische Grenzen (gemäß realer Deskriptor-Oberfläche in der
eingebetteten Standardbibliothek):

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR   = 64`** — entspricht der
  `ast_to_type`-Rekursionsgrenze, die bereits das Frontend absichert, sodass ein
  vom Frontend akzeptierter Typ immer hineinpasst.
- **`MAX_FIELDS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR      = 4 096`**
- **`MAX_PROTOCOLS_PER_DESCRIPTOR     = 256`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL    = 4 096`**

Dieselbe Rekursion steigt hinab in Zähler je Typparameter / je Variante / je
Typ-Referenz, die jeweils eine engere Grenze besitzen:

- **`MAX_BOUNDS_PER_TYPE_PARAM      = 64`** — Protokollschranken auf einem
  Typparameter (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT         = 1 024`** — Struct-Felder je Variante
  (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — Stelligkeit generischer
  Instanziierungen (`List<Int, String, …>`).
- **`MAX_FN_TYPE_REF_PARAMS         = 256`** — Parameteranzahl einer
  Funktionstyp-Signatur.
- **`MAX_FN_TYPE_REF_CONTEXTS       = 32`** — Kontextliste eines Funktionstyps
  (`using [Logger, Database, …]`).

Zusammen mit den äußeren Deskriptorgrenzen schließen diese jede
varint-gesteuerte `Vec`- / `SmallVec`-Allokation im VBC-Deserialisierer.

#### Grenzen des Bytecode-Abschnitts {#bytecode-section-bounds}

Die komprimierten Zweige des Bytecode-Abschnitts lesen
`uncompressed_size: u32` aus dem On-Wire-Header und übergeben es an den
Dekompressor, der vor dem Lesen komprimierter Eingabedaten so viele Bytes per
`Vec::with_capacity` allokiert. Ein feindseliger Abschnitt, der `u32::MAX`
behauptete, löste ~4 GB Allokation aus. Grenze:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES  = 1 GB`** — reale Verum-Module sind
  Kilobytes groß; die eingebettete Standardbibliothek (alle `core/*.vr`
  kompiliert) umfasst insgesamt ~14 MB.

Eine separate Zuverlässigkeitskorrektur beseitigte einen arithmetischen
Unterlauf (`section_size as usize - 1`), der bei einer Eingabe mit
`section_size == 0` auf `usize::MAX` überlief und einen Multi-EB-Slice-Versuch
auslöste. Der Bytecode-Leser lehnt Abschnitte der Größe null nun direkt am
Einstieg ab und verwendet durchgehend `checked_add`.

### Implementierungsoberfläche (Rust) {#implementation-surface-rust}

Für Compiler- / Laufzeit-Entwickler: Die Vertrauensgrenze ist in der Crate
`verum_vbc` als zwei parallele Konstruktorfamilien offengelegt (tolerant →
validiert): `deserialize_module` / `deserialize_module_validated`,
`VbcArchive::load_module` / `load_module_validated` und
`Interpreter::try_new` / `try_new_validated`. Validierungsfehler treten als
`InterpreterError::ValidationFailed { module_name, reason }` auf; `reason`
enthält die aufbereitete Fehlerliste.

### Validierung zur Codegen-Zeit {#codegen-time-validation}

Über die Validierung zur Ladezeit hinaus führt die Codegen-Pipeline denselben
strukturellen Validator für jedes frisch gebaute Modul aus, bevor es an den
Aufrufer zurückgegeben wird. Das Gate ist `CodegenConfig.validate`,
standardmäßig auf `true` gesetzt, sodass Produktions-Builds stets über das
Sicherheitsnetz verfügen:

| Feld | Standard | Wirkung |
|------|----------|---------|
| `validate` | `true` | Nachdem `build_module()` das fertige `VbcModule` aus dem akkumulierten Codegen-Zustand konstruiert hat, ruft `finalize_module` `validate::validate_module(&module)` (strikter Modus) auf. Validator-Fehler erscheinen als `CodegenError::internal` mit dem Modulnamen und der zugrunde liegenden Diagnose in der Meldung eingebettet. Die Prüfung ist das Codegen-Gegenstück zu den Ladezeit-Schutzmechanismen des Deserialisierers — wenn Codegen einen Fehler hat, tritt der Fehlschlag hier am Codegen-Aufrufort auf, statt mehrere Schichten später als Interpreter-Panic / Serialisierer-Fehler. |

Schalten Sie dies über `config.validate = false` nur ab, wenn der Aufrufer
bereits vorgelagert validiert hat (z. B. ein inkrementeller Hot-Path-Rebuild,
der einen zuvor validierten Zustand wiederverwendet). Der Validator läuft in
`O(module-size)` und liegt für typische Module deutlich innerhalb des
Codegen-Budgets.

## Interpreter {#interpreter}

Der Bytecode-Interpreter (`verum_vbc::interpreter`) verteilt über eine Tabelle,
die auf **37 Handler-Dateien** in `interpreter/dispatch_table/handlers/`
aufgeteilt ist, gruppiert nach Familie:

- `cbgr.rs` + `cbgr_helpers.rs` — Ref / Deref / Stufenprüfungen.
- `cubical.rs` — 0xDE-Sub-Ops (werden beim AOT-Codegen gelöscht; für REPL /
  Interpreter implementiert).
- `tensor.rs` + `tensor_extended.rs` — Tensor-Opcodes (0xF0–0xF7, 0xFC, 0xFE,
  0xFF).
- `method_dispatch.rs` — Auflösung von Protokollmethoden.
- `async_nursery.rs` — 0xA0–0xAF strukturierte Nebenläufigkeit.
- `context.rs` — 0xB0–0xB7 Capability- / Kontext-Stack.
- `meta.rs` — 0xB8–0xBB Reflektion / Quoting.
- `gpu.rs` — 0xF8–0xFB GPU-Dispatch (im Interpreter gehen diese an einen
  CPU-Simulator).
- …und 29 weitere familienspezifische Handler für Arithmetik, Kontrollfluss,
  Collections, Strings, Iteratoren, Autodiff, Ausnahmen usw.

Der Ausführungszustand liegt in `interpreter::state` — einer Registerdatei,
einem Stack, dem CBGR-Heap und dem Kontext-Stack.

## AOT-Lowering {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` durchläuft VBC und emittiert äquivalenten
LLVM IR. Das stufenbewusste CBGR-Lowering wählt basierend auf dem Opcode der
Referenz (`Ref` vs. `RefChecked` vs. `RefUnsafe`) zwischen den Strategien
`CbgrValidated`, `DirectLoad` und `UncheckedLoad`. Kubische Opcodes werden zu
Identität / Passthrough abgesenkt (Beweislöschung).

Array-Aufrufbindungen behalten generischen Elementzugriff bei, bis der
physische Speicher feststeht. Das LLVM-Lowering leitet diesen Speicher vom
ausgewählten ausführbaren Erzeuger ab, nicht von der deklarierten Array-Form
oder dem Quellrumpf-Flag. Seine beschränkte Analyse unterscheidet Listen- und
gepackte Ergebnisse und lehnt nicht unterstützte Parameter- oder
Kontrollflussfälle ab; siehe
[Speicherung von Array-Aufrufergebnissen](/de/docs/architecture/codegen#storage-of-array-call-results).

## GPU-Lowering {#gpu-lowering}

`@device(GPU)`-Funktionen laufen über `verum_codegen::mlir` statt LLVM —
`TensorMatmul`, `TensorExtended::Attention` usw. werden zu
`verum.tensor` → `linalg` → `gpu`-Dialekt → PTX / HSACO / SPIR-V / Metal
abgesenkt. Siehe **[Codegen → MLIR-Backend](/de/docs/architecture/codegen#mlir-backend)**.

## Proof-Carrying Code {#proof-carrying-code}

Wenn `@verify(certified)` gesetzt ist, enthält VBC Beweiszertifikate:

```
certificate:
  obligation:   SMT-Verpflichtungs-Hash
  proof_term:   serialisierter Beweis (Größe variiert)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    Build-Identität
```

Nachgelagerte Verbraucher können dem Zertifikat vertrauen und die Verifikation
überspringen, den Beweis offline erneut prüfen oder mit einem frischen
Solver-Lauf neu verifizieren.

## Inspektion {#inspection}

Erzeugen Sie als Teil eines Builds einen menschenlesbaren VBC-Dump:

```bash
verum build --emit-vbc
```

Der Dump landet in `target/{debug,release}/<name>.vbc.txt` neben den üblichen
Artefakten. Für eine Aufschlüsselung je Phase fügen Sie `--timings` hinzu.

## Siehe auch {#see-also}

- **[Kompilierungspipeline](/de/docs/architecture/compilation-pipeline)**
  — VBC wird in Phase 5 emittiert.
- **[Codegen](/de/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — Interpretation
  auf Stufe 0 vs. AOT auf Stufe 1.
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — die 0x70–0x77-Opcodes im Detail.
