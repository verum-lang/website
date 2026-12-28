---
sidebar_position: 6
title: "Codegenerierung"
description: "Verum-Dokumentation: Codegenerierung."
locale: "de"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/de/docs/architecture/codegen"
---

# Codegenerierung {#code-generation}

`verum_codegen` übersetzt VBC-Bytecode über zwei AOT-Backends in nativen
Maschinencode: **LLVM** für die Ahead-of-Time-CPU-Kompilierung (Stufe 1)
und **MLIR** für den GPU-Pfad (`@device(gpu)`-Funktionen und Tensor-Kernel).
Verums zwei **Produktions-Ausführungsstufen** sind der Stufe-0-VBC-Interpreter
und Stufe-1-AOT-kompilierte native Binärdateien. Experimentelle JIT-Modi
(`CompilationMode::Jit` über LLVM `ExecutionEngine` und
`CompilationMode::MlirJit` über MLIR `ExecutionEngine`) existieren für die
interaktive Entwicklung und Hot-Reload, nicht für die Auslieferung von
Produktions-Binärdateien.

## Schnellstart {#quick-start}

Führen Sie eine rein numerische Schleife aus, die identisch aus VBC über den Stufe-0-Interpreter und das Stufe-1-LLVM-Backend abgesenkt wird:

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## LLVM-Backend {#llvm-backend}

Befindet sich in `verum_codegen::llvm`. Nach Zuständigkeiten gegliedert:
Instruktions-Lowering (`instruction.rs` und `instruction/`),
VBC-Übersetzung (`vbc_lowering.rs`), von der Emission getragene
Intrinsic-Bindungen (`native_intrinsic.rs`), Laufzeit-IR-Helfer
(`runtime.rs`), FFI-Trampoline (`ffi.rs`), Tensor-/SIMD-Intrinsic-Abbildung
(`tensor_ir.rs`, `simd.rs`), plattformspezifische IR (`platform_ir.rs`),
Syscall-Registry (`syscall_registry.rs`) und Target-Triple-Gating
(`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` durchläuft VBC-Funktionen und emittiert LLVM IR:

- **Werte** werden zu SSA-Registern.
- **Kontrollfluss** bildet auf LLVM-Basic-Blocks + `br` / `br-cond` ab.
- **Funktionsaufrufe** bilden auf `call` / `invoke` ab (letzteres für
  Kontexte mit Ausnahmefortpflanzung).
- **CBGR-Prüfungen** werden auf eine Laden-Vergleichen-Verzweigen-Sequenz
  gegen `header.generation` bei `[ptr - 24]` abgesenkt und anschließend
  durch LLVMs Pässe optimiert.
- **Kubische Opcodes** werden auf Identität / No-Op abgesenkt (Beweis-Tilgung).

### VBC-Intrinsic-Lowering und LLVM-`.ll`-Module {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum erzwingt über alle Ausführungsstufen hinweg eine strikte
Quellcode-Grenze: **keinerlei projekt-eigene C/C++-Shims oder kompilierte
C-Zwischenschichten** implementieren Sprach- oder
Standardbibliotheks-Primitive von Verum.

- Die VBC-Intrinsic-Registry (`crates/verum_vbc/src/intrinsics/`) besitzt
  die kanonische Identität jedes Primitivs.
- Der Stufe-0-Interpreter führt jedes Primitiv direkt über seinen
  VBC-Dispatch-Handler aus.
- Das Stufe-1-LLVM-Backend senkt jede VBC-Operation direkt auf
  Zielinstruktionen, programmatisch konstruierte LLVM IR oder eingebettete
  LLVM-IR-(`.ll`)-Intrinsic-Module ab.
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`
  (`NativeIntrinsicImplementations`) bindet jede kanonische Intrinsic-Identität
  an ihren emittierten nativen Rumpf und erzwingt dabei exakte
  LLVM-Funktions-ABI-Übereinstimmung sowie Eindeutigkeit eines einzigen
  Eigentümers.

Komplexe Low-Level-Laufzeitroutinen, die von handgeschriebener IR
profitieren, liegen als eingebettete LLVM-IR-Module unter
`crates/verum_codegen/src/llvm/` und werden direkt in das Lowering-Modul
gelinkt:

| LLVM-`.ll`-Modul | Zweck | Lade-Modul |
|-------------------|-------|------------|
| `context_slots.ll` | VBC-Laufzeit-Kontext-Slot-Lookup und Frame-Bindungen | `platform_ir.rs` |
| `float_math.ll` | Gleitkomma-Mathematik-Intrinsics | `instruction/float_math.rs` |
| `x25519.ll` | X25519-Elliptische-Kurven-Skalararithmetik | `instruction/x25519.rs` |
| `linux_signal.ll` | Linux-Kernel-Signalüberwachungs-Handler-Anbindung (direkte Syscalls, atomarer Zähler) | `linux_signal.rs` |
| `static_initialization.ll` | Einmal-Initialisierungskoordination für Modul-Statics | `static_initialization.rs` |
| `recording_guards.ll` | Autodiff-Gradientenaufzeichnungs-Guards | `recording_guards.rs` |
| `dense_hessian.ll` | Dichte-Hesse-Matrix-Autodiff-Helfer | `dense_hessian.rs` |
| `reverse_tape.ll` | Skalare Reverse-Mode-Autodiff-Tape-Aufzeichnung und VJP-Replay | `dense_hessian.rs` |

Siehe **[Intrinsic- und ABI-Verträge](/de/docs/architecture/intrinsic-and-abi-contracts)**
für die vollständige Intrinsic-Dispatch-Autorität, Trägerregeln für
zurückgegebene Referenzen und FFI-Bytepuffer-Verträge.

### Target-Triple-Gating (Cross-Kompilierungs-Vertrag) {#target-triple-gating-cross-compilation-contract}

Jede plattformspezifische Entscheidung bei der LLVM-IR-Emission —
Syscall-Nummern, `sockaddr`-Layout, Errno-Funktionsnamen,
Socket-Option-Konstanten, natives Futex-Lowering und Plausibilitätsgrenzen
für Heap-Zeiger — liest `module.get_triple()` (das **Ziel**-Triple),
**niemals** Compile-Host-`#[cfg(target_os = "...")]`-Direktiven.
Host-`cfg`-Gates binden bereits beim Kompilieren von `verum_codegen`
selbst und kompilieren Cross-Builds stillschweigend falsch (beispielsweise
indem sie Darwin-`libSystem`-Aufrufe in eine Linux-Binärdatei oder
Linux-`syscall`-Instruktionen in eine macOS-Binärdatei emittieren).

Die kanonische Inspektions-API befindet sich in
`crates/verum_codegen/src/llvm/target_triple.rs`:

- **LLVM-Modul-Prädikate** (lesen `module.get_triple()`):
  `target_is_linux`, `target_is_darwin`, `target_is_windows`,
  `target_is_freebsd`, `target_is_bsd`, `target_is_aarch64`,
  `target_is_x86_64`, `target_supports_native_futex` und `heap_floor`.
- **Rohe Triple-String-Prädikate** (für Linker- und Treiberkonfiguration
  vor Modulerstellung): `triple_str_is_linux`, `triple_str_is_darwin`,
  `triple_str_is_windows`, `triple_str_is_freebsd`, `triple_str_is_bsd`
  und `triple_str_os_family`.

### Speicherung von Array-Aufrufergebnissen {#storage-of-array-call-results}

Ein Ergebnistyp fester Größe `[T; N]` spezifiziert seinen Elementtyp und
seine Länge. Der zurückgegebene Wert kann Listen-Speicher oder gepackten
numerischen Speicher verwenden, abhängig vom gewählten Erzeuger. Sowohl
inferierte als auch explizit typisierte Aufrufbindungen bewahren diese
Unterscheidung: Die Signatur allein wählt keinen gepackten Ladevorgang
und kopiert das Ergebnis nicht in einen zusammenhängenden Puffer.

Das native Lowering untersucht den endgültigen ausführbaren Rumpf, der
für den Aufruf ausgewählt wurde. Es kann unterstützten geradlinigen
Allokationen und Wertverschiebungen bis zum zurückgegebenen Register
folgen und unterscheidet Listen- und gepackte Ergebnisse selbst dann, wenn
zwei Funktionen identische Array-Signaturen besitzen. Indizierung,
indizierte Zuweisung und Länge nutzen denselben Speichernachweis. Das
Quellrumpf-Flag einer Deklaration belegt das Vorhandensein eines Rumpfes,
nicht sein physisches Ergebnislayout.

Diese Analyse ist konservativ. Unbekannte Erzeuger, aus einem anderen
Aufruf weitergeleitete Ergebnisse, gemischte Rückgabepfade und uneindeutige
Eigentümerschaft des ausgewählten Rumpfes liefern keinen Speichernachweis.
Gepackte oder unbekannte Array-Ergebnisse in einer Funktion mit
generischem Element- oder Längenzugriff und nicht unterstütztem
Kontrollfluss — einschließlich Verzweigungen und Schleifen — führen zum
Fehlschlag der nativen Kompilierung. Eine Funktion, die einen
Festgrößen-Array-Parameter — einschließlich einer Referenz auf einen
solchen — mit generischem Element- oder Längenzugriff kombiniert, wird
ebenfalls abgewiesen, bis die Speicherung ihres Arguments nachgewiesen
ist. Diese Zurückweisungen melden `Unproven native array storage`; sie
dürfen nicht durch einen erfolgreichen Null-Ergebnis-Stub ersetzt werden.

Die Implementierung befindet sich in
`crates/verum_vbc/src/codegen/statements.rs` und
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
Quell- und dekodierte Bytecode-Kontrollen decken inferierte und explizite
`Byte`-, `UInt32`- und `Float`-Ergebnisbindungen sowohl für Listen- als
auch für gepackte Erzeuger ab, einschließlich Indizierung, Mutation und
Länge. Gewöhnliche Interpreter-Prüfungen decken auch
[Endianness-Konvertierung](/de/docs/stdlib/intrinsics#byte-conversion-limitations)
und eine [SHA-256-Known-Answer-Eingabe](/de/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
ab. Diese Ergebnisse belegen keine allgemeinen Aufrufgrenzen-Konvertierungen
und keine ausgelieferte AOT-Binärdatei. Das Zurückgeben eines gepackten
Arrays als wachsende Liste bleibt eine separate
[Konvertierung mit eigenen Grenzen](/de/docs/language/types#returning-an-array-as-a-list).

### Laufzeitunterstützung {#runtime-support}

`runtime.rs` generiert:
- CBGR-Hilfsfunktionen (Fast-Path inline open-coded; Slow-Path als
  IR-Helfer im selben Modul emittiert).
- `Heap.new(value)` nutzt den Heap-Allokator. Seine OS-Allokationshelfer
  sind `verum_os_alloc` und `verum_os_free`. Beide werden von
  `platform_ir.rs` gegen `mmap` / `munmap` unter Unix und
  `VirtualAlloc` / `VirtualFree` unter Windows emittiert. Diese Helfer
  implementieren die OS-Grenze des Allokators; sie begründen nicht die
  Abhängigkeitsmenge der gesamten ausführbaren Datei — siehe
  **[Architektur ohne libc](/de/docs/architecture/no-libc-architecture)**.
- Kontext-Stack-Primitive (Push, Pop, Lookup).
- Panic- und Unwind-Maschinerie.

### FFI-Trampoline {#ffi-trampolines}

`ffi.rs` emittiert Trampoline für `extern "C"`-Funktionen:
- Argument-Marshalling (Verum-Typen ↔ C-Typen).
- Rückgabewert-Behandlung.
- Ausnahme-Konvertierung (C-`errno` / Rückgabecodes → Verum `Result`).
- CBGR-Absicherung ausgehender Zeiger (eingewickelt als `&unsafe T`).

### Tensor und SIMD {#tensor-and-simd}

`tensor_ir.rs` und `simd.rs` bilden Tensor- und SIMD-Opcodes auf LLVM IR
und Plattform-Intrinsics ab — SSE / AVX / AVX-512 auf x86_64, NEON auf
aarch64 und skalare Fallbacks auf anderen Zielen. Tensor-Operationen mit
einer fusionierten Zielform (Flash Attention, Layer Norm, RMS Norm, …)
bleiben bis ganz nach unten eine einzige VBC-Operation, sodass
Ziel-Intrinsics direkt emittiert werden können, anstatt sie aus primitiven
Schleifen zu rekonstruieren.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` emittiert Metal-Shading-Language-IR für `@kernel`-Funktionen.

### Inline-Assembly {#inline-assembly}

`asm.rs` senkt Verums `@asm(...)`-Attribut und Inline-Assembly-Aufrufe direkt
auf LLVM-Inline-Assembly für Kernel und Treiber ab, mit zielspezifischen
Instruktionsvorlagen gepaart mit `@cfg(target_arch = ...)` und
`@llvm_only(...)`:

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

Bitfeld-Layout wird von `bitfield.rs` für Memory-Mapped I/O behandelt,
kombiniert mit `mmio.rs` und `interrupt.rs`.

## MLIR-Backend {#mlir-backend}

Befindet sich in `verum_codegen::mlir`. Es übernimmt den GPU-Pfad
(`@device(gpu)`-Funktionen und Tensor-Kernel). Das LLVM-Backend übernimmt
CPU-AOT; MLIR verantwortet die GPU-Zielfamilie.

In Produktions-AOT-Builds (`verum build`) läuft MLIR strikt Ahead of
Time — GPU-Kernel werden in ihre Ziel-IR (PTX, HSACO, SPIR-V oder
Metal AIR) kompiliert und in die fertige ausführbare Datei eingebettet.
Die Laufzeit schlägt einen Kernel über seine ID nach und startet ihn,
ohne MLIR aufzurufen.

### Dialekt-Stack {#dialect-stack}

VBC wird schrittweise über eine feste Leiter von Dialekten abgesenkt:

```mermaid
flowchart TD
    VBC[["VBC TensorExtended- / GPU-Opcodes"]]
    VT["verum.tensor<br/><i>benutzerdefiniert · bewahrt Verum-Semantik</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

Pässe in `passes/` treiben jeden Absenkungsschritt voran.
Standard-Dialekte (`arith`, `cf`, `math`, `memref`) übernehmen die
Verbindungslogik; `verum.tensor` hält hochstufige Shape-Informationen
lange genug am Leben, damit Fusionspässe vor dem Übergang nach `linalg`
laufen können.

### VBC → Dialekt-Abbildung (Auswahl) {#vbc-dialect-mapping-selected}

Alle Tensor-Operationen laufen über den primären Opcode `TensorExtended`
(`0xFC`) und verzweigen über einen Zwei-Byte-Unter-Opcode `TensorSubOpcode`,
definiert in `crates/verum_vbc/src/instruction.rs`. Überlauf-Operationen in
`TensorExtSubOpcode` nutzen das reservierte Escape-Byte
`TENSOR_EXT_ESCAPE_SUB_OP = 0xFF` in einem längenpräfigierten Umschlag
(`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`, unten mit
dem Opcode-Präfix `0xFC 0xFF <ext_sub_op>` dargestellt):

| VBC-Unter-Opcode (`TensorExtended`, `0xFC`) | Kodierung | `verum.tensor` / MLIR-Op | Ziel-Lowering |
|---------------------------------------------|-----------|--------------------------|---------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | implizites GEMM |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | gebatchtes MMA / WMMA |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | zielspezifische Kontraktion |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | Online-Softmax |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | benutzerdefiniert | fusionierter Kernel |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | benutzerdefiniert | fusionierter Kernel |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | benutzerdefiniert | fusionierter Kernel |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | Hersteller-Intrinsic |

Flash Attention (`TensorExtSubOpcode::FlashAttention`, `0xFC 0xFF 0x01`)
bleibt bis hinunter zum Ziel eine einzelne
`verum.tensor.flash_attention`-Operation — das Lowering emittiert direkt
Hersteller-Intrinsics, statt das Muster aus `linalg` zu rekonstruieren.

### GPU-Ziele {#gpu-targets}

Vier Backends teilen sich die MLIR-Pipeline. Die kanonische Abbildung ist
das `GpuTarget`-Enum in
`crates/verum_codegen/src/mlir/vbc_lowering.rs` — jede Zeile unten ist
eine direkte Projektion der Zugriffsmethoden `target_triple()` /
`dialect()` / `memory_space()` dieses Enums:

| Ziel | MLIR-Target-Triple        | Primärer Dialekt | memref-Speicherraum |
|------|---------------------------|------------------|:-------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`           | 1 (Geräte-Global)   |
| ROCm (AMD)                  | `amdgpu-amd-amdhsa`       | `rocdl`          | 1 (Geräte-Global)   |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`          | 0 (Host-geteilt)    |
| Metal (Apple)               | `air64-apple-macos`       | `metal`          | 0 (Host-geteilt)    |

Zwei natürliche Partitionen auf der `GpuTarget`-Oberfläche:

* **Geräte-globaler Speicher** (`memory_space == 1`): CUDA + ROCm.
  Diese Ziele besitzen einen getrennten Geräte-Adressraum;
  `memref`-Attribute legen Allokationen in den geräteglobalen Speicher.
* **Host-geteilter Speicher** (`memory_space == 0`): Vulkan + Metal.
  Adressraum 0 ist der Standard; das Host-geteilte Modell erlaubt es CPU
  und GPU, ohne explizite Kopie auf dieselbe Allokation zuzugreifen. Eine
  falsche Klassifizierung auf dieser Achse führt zu stiller
  Fehlkompilierung von `memref`-Attributen — abgesichert durch den Test
  `meta_pin_gpu_target_round_trip_unique_and_classification` in
  `crates/verum_codegen/src/mlir/vbc_lowering.rs`.

Matmul-Kachelgrößen werden während des MLIR-GPU-Lowerings anhand der
erkannten Gerätefähigkeit gewählt, statt statisch pro Ziel deklariert zu
werden — die Zahlen variieren mit der CUDA-SM-Version, der
ROCm-CDNA-Variante, dem Vulkan-Treiber und der Metal-GPU-Familie und
lassen sich nicht als einzeilige Tabelle pro Ziel aufzählen.

### AOT-Kompilierung {#aot-compilation}

`aot/` führt die vollständige Pass-Pipeline aus und emittiert eine
Objektdatei, die zusammen mit dem von LLVM erzeugten Host-Code gelinkt
wird. Jeder GPU-Kernel in einer Verum-Produktionsbinärdatei entsteht auf
diesem Weg — während `verum build`, niemals zur Laufzeit. Die Ausgabe
ist ein zielspezifisches Binärartefakt (PTX, HSACO, SPIR-V oder
Metal AIR), das in die ausführbare Datei eingebettet und von der Laufzeit
beim ersten Kernel-Start geladen wird.

### Caching {#caching}

Kompilierte Kernel-Binärdateien werden unter dem Schlüssel
`(vbc_fingerprint, target, opt_level)` zwischengespeichert, sodass ein
inkrementeller Rebuild nur die Kernel neu baut, deren VBC sich
tatsächlich geändert hat. Die Kompilierungskosten des ersten Builds
fallen einmal pro Änderung an, nicht pro Programmlauf.

### Warum JIT keine Produktions-Ausführungsstufe ist {#why-jit-is-not-a-production-execution-tier}

Verums zwei **Produktions**-Ausführungsstufen sind der
Stufe-0-VBC-Interpreter und die Stufe-1-AOT-kompilierte native
Binärdatei. Im Compiler existieren experimentelle JIT-Modi —
`CompilationMode::Jit`
(`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`) auf Basis
von LLVMs `ExecutionEngine` sowie `CompilationMode::MlirJit`
(`crates/verum_codegen/src/mlir/jit/`) auf Basis von MLIRs
`ExecutionEngine` — vorgesehen für interaktives Hot-Reload und
inkrementelle Entwicklung, *nicht* für die Auslieferung von
Produktionscode.

Die Begründung, JIT aus der Liste der Produktionsstufen herauszuhalten:

* Der Stufe-0-Interpreter startet bereits in Millisekunden und beherrscht
  den vollständigen VBC-Instruktionssatz (einschließlich kubischer,
  HoTT- und Autodiff-Opcodes).
* Der Stufe-1-AOT-Pfad erzeugt nativen Code mit vollständiger
  LLVM-Optimierung und null Aufwärm-Latenz.
* Eine Hochstufung von JIT zu einer dritten Produktionsstufe würde die
  Backend-Verifikationsmatrix (Interpreter × JIT × AOT, jeweils mit
  eigenen CBGR-Stufen-Lowerings) aufblähen, ohne eine Produktionslast zu
  bedienen, die die bestehenden beiden Stufen nicht bereits abdecken.

Die experimentellen JIT-Einstiegspunkte sind nur erreichbar, wenn
`CompilationMode::Jit` oder `CompilationMode::MlirJit` explizit gewählt
wird; die kanonischen Abläufe `verum run` und `verum build` laufen über
den Stufe-0-Interpreter bzw. das Stufe-1-AOT-Backend.

### GPU-Binärdateien {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs` stellt MLIR-Inspektions- und
Verifikationswerkzeuge (`GpuBinary`, `gpu_binaries`, `outlined_modules`,
`verify_emission`) über `gpu.binary`- und `#gpu.object`-Attribute bereit,
die von der GPU-Lowering-Pipeline emittiert werden, und prüft ausgelagerte
Gerätemodule vor dem nativen Linken.

## Autodiff-Lowering {#autodiff-lowering}

Automatische Differenzierung besitzt getrennte Compiler- und
Interpreter-Pfade. Die [`@differentiable`-Phase](/de/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
des Compilers erzeugt Ableitungsdeklarationen aus dem Quell-AST. Die
skalare Interpreter-Aufzeichnung ist in
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs)
implementiert, wo ausgeführte Arithmetik Operationen auf ein
Gradienten-Tape schreibt.

Ausgewählte numerische Quellmethoden verwenden gewöhnliche
Interpreter-Aufrufe und bewahren Gradientenverbindungen für die
[unterstützten skalaren Empfänger- und Argumentpfade](/de/docs/stdlib/math#scalar-gradients-in-the-interpreter).
Dies ist getrennt vom MLIR-GPU-Lowering. CPU-AOT, Tensor-Gradienten und
GPU-Kernel-Differenzierung erfordern eine eigene Validierung; die
Kontrollen des skalaren Interpreters belegen weder Fusion noch native
Gradientenunterstützung.

## Linking {#linking}

`link.rs` steuert den baumeigenen LLD-Wrapper (`verum_llvm_sys::lld`) und
definiert die **Zero-libc**-Link-Konfiguration für jede Plattform. Die
erforderlichen generierten AOT-Laufzeitgrenzen sind:

- **Linux**: `lld` (ELF-Variante). Keine libc, keine libm, keine
  libpthread — Laufzeitoperationen müssen direkte Syscalls verwenden.
- **macOS**: `lld` (Mach-O-Variante), das ausschließlich
  `libSystem.B.dylib` linkt, Apples unterstützte Systemgrenze.
- **Windows**: `lld-link`, das ausschließlich `ntdll.dll` +
  `kernel32.dll` linkt — keine MSVC CRT, keine UCRT.
- **FreeBSD**: `lld` (ELF-Variante) mit direkten Syscalls.
- **Cross-Kompilierung**: Jede plattformspezifische Codegen-Entscheidung
  liest das **Ziel**-Triple über `target_triple.rs`, niemals das
  `#[cfg(target_os)]` des Hosts — siehe
  [Architektur ohne libc](/de/docs/architecture/no-libc-architecture)
  dazu, was dies garantiert und was noch offen ist. `verum` bündelt
  **keine** Sysroots oder Cross-Linker; der abschließende Link-Schritt
  benötigt die eigene Toolchain des Ziels, die separat installiert ist.

Der Fallback des Compiler-Treibers aktiviert die vollständige
Zero-libc-Konfiguration noch nicht standardmäßig. Einige generierte
Laufzeitoperationen enthalten zudem weiterhin libc-Aufrufe. Auditieren Sie
die fertige AOT-Ausführungsdatei; das Vorhandensein von `NoLibcConfig`
ist kein Beweis dafür, dass jeder Link konform ist. Host-CLI und
Interpreter dürfen unter ihrer separaten Anforderung an
Clean-Target-Kompatibilität libc verwenden.

LTO-Optionen:
- `thin` (Standard): schnell, gutes Inlining.
- `full`: langsamer, maximale modulübergreifende Optimierung.

Siehe **[Architektur ohne libc](/de/docs/architecture/no-libc-architecture)**
für das vollständige Regelwerk und das plattformspezifische
Link-Audit-Verfahren (`readelf` / `otool` / `dumpbin`).

## Debug-Informationen {#debug-information}

- **DWARF** unter Linux / macOS.
- **PDB** unter Windows.
- Debugging auf Quellebene: Variablen, Typen, Ausdrücke.
- **CBGR-Header-Unterstützung**: Debugger können Generation und Epoche
  übersichtlich darstellen.

## Artefakt-Layout {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (kompilierte native ausführbare Datei)
├── release/
│   └── <name>         (optimierte native ausführbare Datei)
└── cog-vbca/
    └── <name>.vbca    (vorkompiliertes Cog-Archiv aus `verum cog precompile`)
```

Eine textuelle VBC-Disassemblierung (`<input>.vbc.txt`) ist über
`verum build --emit-vbc` opt-in, statt bei jedem Build bedingungslos
emittiert zu werden. Vorkompilierte Cog-Archive (`.vbca`) bündeln
VBC-Bytecode und Metadaten zur Wiederverwendung über Module hinweg.

## Siehe auch {#see-also}

- **[Intrinsic- und ABI-Verträge](/de/docs/architecture/intrinsic-and-abi-contracts)**
  — VBC-Intrinsic-Dispatch-Autorität, Zero-C-Shim-Lowering und
  ABI-Verträge.
- **[VBC-Bytecode](/de/docs/architecture/vbc-bytecode)** — die Eingabe
  für die Codegenerierung.
- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — wann welches
  Backend läuft.
- **[Architektur ohne libc](/de/docs/architecture/no-libc-architecture)** —
  AOT-OS-Grenzen und Link-Auditing.
- **[Sprache → FFI](/de/docs/language/ffi)** — benutzerseitige FFI-Grenze.
