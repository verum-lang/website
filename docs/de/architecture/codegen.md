---
sidebar_position: 6
title: Codegenerierung
description: "Verum-Dokumentation: Codegenerierung."
locale: "de"
canonicalId: "architecture/codegen"
canonicalSha256: "52bf2961d59dbbf7"
slug: "/de/docs/architecture/codegen"
---

# Codegenerierung {#code-generation}

`verum_codegen` übersetzt VBC-Bytecode über zwei Backends in nativen Maschinencode:
**LLVM** für Ahead-of-Time-CPU-Kompilierung und **MLIR** für den GPU-Pfad
(`@device(gpu)`-Funktionen, Tensor-Kernel). Keines von beiden ist ein JIT;
Verum besitzt zwei und genau zwei Ausführungsmodi: den VBC-Interpreter und die
AOT-abgesenkte native Binärdatei. Alles, was `verum_codegen` erzeugt, wird ahead of time kompiliert.

## LLVM-Backend {#llvm-backend}

Zu finden in `verum_codegen::llvm`. Nach Zuständigkeit organisiert: Instruktions-Lowering
(`instruction.rs`), VBC-Übersetzung (`vbc_lowering.rs`),
Laufzeit-Hilfsfunktionen (`runtime.rs`), FFI-Trampoline (`ffi.rs`), Tensor-/SIMD-Intrinsic-Zuordnung
(`tensor_ir.rs`, `simd.rs`), plattformabhängige IR (`platform_ir.rs`) und Target-Triple-Steuerung
(`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` durchläuft VBC-Funktionen und emittiert LLVM IR:

- **Werte** werden zu SSA-Registern.
- **Kontrollfluss** wird auf LLVM-Basic-Blocks + `br` / `br-cond` abgebildet.
- **Funktionsaufrufe** werden auf `call` / `invoke` abgebildet (Letzteres für
  Ausnahme-propagierende Kontexte).
- **CBGR-Prüfungen** werden zu einer Load-Compare-Branch-Sequenz abgesenkt und
  anschließend von LLVMs Passes optimiert.
- **Kubische Opcodes** werden zu Identity / No-Op abgesenkt (Proof-Erasure).

### Speicherung von Array-Aufrufergebnissen {#storage-of-array-call-results}

Ein Ergebnistyp fester Größe `[T; N]` legt seinen Elementtyp und seine Länge fest.
Der zurückgegebene Wert kann abhängig vom gewählten Erzeuger Listenspeicherung
oder gepackte numerische Speicherung verwenden. Sowohl inferierte als auch
explizit typisierte Aufrufbindungen bewahren diese Unterscheidung: Die Signatur
allein wählt weder einen gepackten Ladevorgang noch kopiert sie das Ergebnis in
einen zusammenhängenden Puffer.

Das native Lowering untersucht den endgültigen ausführbaren Rumpf, der für den
Aufruf ausgewählt wurde. Es kann unterstützten geradlinigen Allokationen und
Wertverschiebungen bis zum zurückgegebenen Register folgen und unterscheidet
Listen- von gepackten Ergebnissen selbst dann, wenn zwei Funktionen identische
Array-Signaturen haben. Indizierung, indizierte Zuweisung und Länge nutzen
dieselben Speichernachweise. Ein Quellrumpf-Flag einer Deklaration belegt das
Vorhandensein eines Rumpfs, nicht jedoch dessen physisches Ergebnis-Layout.

Diese Analyse ist konservativ. Unbekannte Erzeuger, aus einem anderen Aufruf
weitergeleitete Ergebnisse, gemischte Rückgabepfade und mehrdeutige
Eigentümerschaft des ausgewählten Rumpfs liefern keinen Speichernachweis.
Gepackte oder unbekannte Array-Ergebnisse in einer Funktion mit generischem
Element- oder Längenzugriff sowie nicht unterstütztem Kontrollfluss einschließlich
Verzweigungen und Schleifen führen zum Fehlschlagen der nativen Kompilierung.
Eine Funktion, die einen Parameter vom Typ festes Array – einschließlich einer
Referenz darauf – mit generischem Element- oder Längenzugriff kombiniert, wird
ebenfalls zurückgewiesen, bis ihre Argumentspeicherung nachgewiesen ist. Diese
Zurückweisungen melden `Unproven native array storage`; sie können nicht durch
einen erfolgreichen Null-Ergebnis-Stub ersetzt werden.

Die Implementierung befindet sich in
`crates/verum_vbc/src/codegen/statements.rs` und
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
Quell- und dekodierte Bytecode-Kontrollen decken inferierte und explizite `Byte`-,
`UInt32`- und `Float`-Ergebnisbindungen sowohl für Listen- als auch für gepackte
Erzeuger ab, einschließlich Indizierung, Mutation und Länge. Gewöhnliche
Interpreter-Prüfungen decken außerdem die
[Endian-Konvertierung](/de/docs/stdlib/intrinsics#byte-conversion-limitations) und eine
[SHA-256-Known-Answer-Eingabe](/de/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests) ab.
Diese Ergebnisse belegen keine allgemeinen Aufrufgrenzen-Konvertierungen oder eine
ausgelieferte AOT-Ausführungsdatei. Die Rückgabe eines gepackten Arrays als
wachsende Liste bleibt eine separate
[Konvertierung mit eigenen Grenzen](/de/docs/language/types#returning-an-array-as-a-list).

### Laufzeitunterstützung {#runtime-support}

`runtime.rs` erzeugt:
- CBGR-Hilfsfunktionen (Fast-Path open-coded inline; Slow-Path
  als IR-Hilfsfunktionen im selben Modul emittiert).
- `Heap.new(value)` verwendet den Heap-Allokator. Seine OS-Allokationshilfen sind
  `verum_os_alloc` und `verum_os_free`. Beide werden von `platform_ir.rs` gegen
  `mmap` / `munmap` unter Unix und `VirtualAlloc` / `VirtualFree` unter Windows
  emittiert. Diese Hilfsfunktionen implementieren die OS-Grenze des Allokators;
  sie begründen nicht die Abhängigkeitsmenge der vollständigen ausführbaren Datei —
  siehe **[Zero-libc-Architektur](/de/docs/architecture/no-libc-architecture)**.
- Kontext-Stack-Primitive (Push, Pop, Lookup).
- Panic- und Unwind-Maschinerie.

### FFI-Trampoline {#ffi-trampolines}

`ffi.rs` emittiert Trampoline für `extern "C"`-Funktionen:
- Argument-Marshalling (Verum-Typen ↔ C-Typen).
- Rückgabewert-Behandlung.
- Ausnahmekonvertierung (C-`errno` / Rückgabecodes → Verum `Result`).
- CBGR-Absicherung ausgehender Zeiger (verpackt als `&unsafe T`).

### Tensor und SIMD {#tensor-and-simd}

`tensor_ir.rs` und `simd.rs` bilden Tensor- und SIMD-Opcodes auf
Plattform-Intrinsics ab — SSE / AVX / AVX-512 auf x86_64, NEON auf aarch64,
skalare Fallbacks auf anderen Targets. Tensor-Operationen, die auf dem Target eine
fusionierte Intrinsic-Form besitzen (Flash Attention, Layer Norm, …), werden bis
ganz nach unten als einzelne Operation behalten, sodass Hersteller-Intrinsics direkt
emittiert werden können, anstatt sie aus primitivem `linalg` zu rekonstruieren.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` emittiert Metal-Shading-Language-IR für `@kernel`-Funktionen.

### Inline-Assembly {#inline-assembly}

`asm.rs` unterstützt `@llvm_only unsafe asm!(...)` für Kernel und
Treiber. Das Bitfield-Layout wird für Memory-mapped I/O von `bitfield.rs` übernommen.

## MLIR-Backend {#mlir-backend}

Zu finden in `verum_codegen::mlir`. Es übernimmt den GPU-Pfad
(`@device(gpu)`-Funktionen und Tensor-Kernel). Das LLVM-Backend übernimmt
CPU-AOT; MLIR verantwortet die GPU-Target-Familie.

MLIR wird **nur zur AOT-Kompilierzeit** aufgerufen. Es gibt in Verum keine
Just-in-Time-Kompilierung — GPU-Kernel werden während `verum build` in ihre
Ziel-IR (PTX, HSACO, SPIR-V, Metal AIR) kompiliert und in die endgültige
ausführbare Datei eingebettet. Die Laufzeit sucht einen Kernel per ID heraus und
startet ihn; sie ruft niemals MLIR auf.

### Dialekt-Stack {#dialect-stack}

VBC wird schrittweise über eine feste Leiter von Dialekten abgesenkt:

```mermaid
flowchart TD
    VBC[["VBC-Tensor- / SIMD-Opcodes"]]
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

Passes in `passes/` steuern jeden Lowering-Schritt. Standarddialekte
(`arith`, `cf`, `math`, `memref`) übernehmen die Verknüpfung; `verum.tensor`
hält High-Level-Shape-Informationen lange genug lebendig, damit Fusion-Passes
laufen können, bevor auf `linalg` abgesenkt wird.

### VBC → Dialekt-Zuordnung (Auswahl) {#vbc-dialect-mapping-selected}

| VBC-Opcode | `verum.tensor` | `linalg` | Ziel-Lowering |
|------------|----------------|----------|---------------|
| `TENSOR_MATMUL` (0xE8) | `verum.matmul` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TENSOR_CONV` (0xEA) | `verum.conv2d` | `linalg.conv_2d_nhwc` | implizites GEMM |
| `TENSOR_SOFTMAX` (0xF4) | `verum.softmax` | `scf.for` + `arith` | Online-Softmax |
| `TENSOR_LAYERNORM` (0xF5) | `verum.layer_norm` | benutzerdefiniert | fusionierter Kernel |
| `TENSOR_BATCHNORM` (0xF6) | `verum.batch_norm` | benutzerdefiniert | fusionierter Kernel |
| `TENSOR_EINSUM` (0xEC) | `verum.einsum` | `linalg.generic` | zielspezifisch |
| `TENSOR_FLASH_ATTENTION` (0xFC) | `verum.attention` | — | Intrinsic |

Flash Attention bleibt bis zum Target eine einzelne Operation — das Lowering
emittiert direkt Hersteller-Intrinsics, anstatt das Muster aus `linalg` zu
rekonstruieren.

### GPU-Targets {#gpu-targets}

Vier Backends teilen sich die MLIR-Pipeline. Die kanonische Zuordnung ist das
Enum `GpuTarget` in
`crates/verum_codegen/src/mlir/vbc_lowering.rs` — jede Zeile unten
ist eine direkte Projektion der Zugriffsmethoden `target_triple()` /
`dialect()` / `memory_space()` dieses Enums:

| Target | MLIR-Target-Triple        | Primärdialekt | `memref`-Speicherraum |
|--------|---------------------------|-----------------|:-------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`          | 1 (Device Global)   |
| ROCm (AMD)                  | `amdgcn-amd-amdhsa`       | `rocdl`         | 1 (Device Global)   |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`         | 0 (Host-geteilt)    |
| Metal (Apple)               | `air64-apple-macos`       | `metal`         | 0 (Host-geteilt)    |

Zwei natürliche Partitionen auf der `GpuTarget`-Oberfläche:

* **Device-Global-Speicher** (`memory_space == 1`): CUDA + ROCm.
  Diese Targets führen einen separaten Device-Adressraum; `memref`-Attribute
  heften Allokationen in den globalen Device-Speicher.
* **Host-geteilter Speicher** (`memory_space == 0`): Vulkan + Metal.
  Adressraum 0 ist der Standard; das Host-geteilte Modell erlaubt
  CPU und GPU den Zugriff auf dieselbe Allokation ohne explizite
  Kopie. Eine falsche Klassifikation auf dieser Achse fehlkompiliert
  `memref`-Attribute stillschweigend — abgesichert durch den Test
  `meta_pin_gpu_target_round_trip_unique_and_classification` im Lowering-Crate.

Matmul-Tile-Größen werden pro Start vom MLIR-Pass
`gpu.lower-matmul-tile` auf Basis der erkannten Gerätefähigkeit gewählt
und nicht statisch pro Target deklariert — die Werte variieren je nach
CUDA-SM-Version, ROCm-CDNA-Variante, Vulkan-Treiber und Metal-GPU-Familie
und lassen sich nicht als Tabelle mit einer Zeile pro Target aufzählen.

### AOT-Kompilierung {#aot-compilation}

`aot/` führt die vollständige Pass-Pipeline aus und emittiert eine Objektdatei,
die zusammen mit dem von LLVM erzeugten Host-Code gelinkt wird. Jeder GPU-Kernel
in einer Verum-Binärdatei wird auf diese Weise erzeugt — während `verum build`,
niemals zur Laufzeit. Die Ausgabe ist eine zielspezifische Binärdatei (PTX, HSACO,
SPIR-V oder Metal AIR), die in die ausführbare Datei eingebettet und von der
Laufzeit beim ersten Kernel-Start geladen wird.

### Caching {#caching}

Kompilierte Kernel-Binärdateien werden unter dem Schlüssel
`(vbc_fingerprint, target, opt_level)` gecacht, sodass ein inkrementeller Rebuild
nur die Kernel neu baut, deren VBC sich tatsächlich geändert hat. Zeiten für
den ersten Build variieren je nach Target (~50 ms pro Kernel für NVPTX auf moderner
Hardware), fallen aber nur einmal pro Änderung an, nicht pro Programmlauf.

### Warum JIT keine Produktions-Ausführungsstufe ist {#why-jit-is-not-a-production-execution-tier}

Verums zwei **produktive** Ausführungsstufen sind der VBC-Interpreter
(Stufe 0) und die AOT-kompilierte native Binärdatei (Stufe 1). Ein durch MLIR
`ExecutionEngine` gestützter JIT existiert als **experimenteller Modus
`CompilationMode::MlirJit`** (siehe `pipeline.rs::CompilationMode`
+ `pipeline/mlir.rs::JitEngine`) — sein Hauptanwendungsfall ist Hot-Reload
während der interaktiven Entwicklung und inkrementeller Rebuilds, *nicht*
die Auslieferung von Produktionscode.

Die Gründe, JIT aus der Liste der Produktionsstufen herauszuhalten:

  * Der Interpreter startet bereits in Millisekunden und beherrscht den
    vollständigen VBC-Befehlssatz (einschließlich kubischer, HoTT- und
    Autodiff-Opcodes, die ein JIT bei jeder Änderung des Typprüfers neu
    kompilieren müsste).
  * Der AOT-Pfad erzeugt nativen Code, der die Spitzenleistung eines JIT nach
    dem Aufwärmen erreicht oder übertrifft — es gibt kein Aufwärmen zu vermeiden,
    da der Interpreter die Rolle ohne AOT-Schritt ausfüllt.
  * Die Beförderung von JIT zu einer dritten Produktionsstufe würde die
    kombinatorische Oberfläche des Backends verdoppeln (Interpreter × JIT × AOT,
    jeweils mit eigenen CBGR-Stufen-Lowerings), ohne einen Anwendungsfall
    abzudecken, den nicht bereits eine der beiden bestehenden Stufen abdeckt.

Die beibehaltene JIT-Infrastruktur unter `crates/verum_codegen/src/
mlir/jit/` (Engine, Hot-Reload, Incremental, REPL, Symbol-Resolver)
ist ausschließlich durch explizite Auswahl des experimentellen
Kompilierungsmodus `MlirJit` erreichbar; die kanonischen Abläufe
`verum run` / `verum build` laufen über den Interpreter beziehungsweise AOT.

### GPU-Binärdateien {#gpu-binaries}

`gpu_binary.rs` setzt Metal-`.metallib`, SPIR-V-Module oder PTX-/HSACO-Blobs aus
MLIR-abgesenkten Kerneln zusammen und bettet sie über den Abschnitt `__TEXT,__const`
des Linkers (macOS) oder einen dedizierten Abschnitt `.rodata.verum_gpu` (Linux / Windows)
in die endgültige ausführbare Datei ein. Die Laufzeit sucht sie zur Startzeit per
Kernel-ID heraus; der Startpfad hat keine Abhängigkeit von einem aktiven MLIR-Kontext.

## Autodiff-Lowering {#autodiff-lowering}

Automatische Differenzierung besitzt getrennte Compiler- und Interpreter-Pfade.
Die [`@differentiable`-Phase](/de/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
des Compilers erstellt Ableitungsdeklarationen aus dem Quell-AST. Die skalare
Interpreter-Aufzeichnung ist in
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs)
implementiert, wo ausgeführte Arithmetik Operationen auf ein Gradienten-Tape schreibt.

Ausgewählte numerische Quellmethoden nutzen gewöhnliche Interpreter-Aufrufe und
bewahren Gradientenverbindungen für die
[unterstützten skalaren Empfänger- und Argumentpfade](/de/docs/stdlib/math#scalar-gradients-in-the-interpreter).
Dies ist vom MLIR-GPU-Lowering getrennt. CPU-AOT, Tensor-Gradienten und
GPU-Kernel-Differenzierung erfordern eine eigene Validierung; die skalaren
Interpreter-Kontrollen belegen weder Fusion noch native Gradientenunterstützung.

## Linking {#linking}

`link.rs` steuert den bauminternen LLD-Wrapper (`verum_llvm_sys::lld`) und
definiert die Link-Konfiguration **ohne libc** für jede Plattform.
Die erforderlichen Grenzen für erzeugte AOT-Laufzeiten sind:

- **Linux**: `lld` (ELF-Variante). Keine libc, keine libm, keine libpthread —
  Laufzeitoperationen müssen direkte Syscalls verwenden.
- **macOS**: `lld` (Mach-O-Variante), die nur gegen `libSystem.B.dylib` linkt,
  Apples unterstützte Systemgrenze.
- **Windows**: `lld-link`, das nur gegen `ntdll.dll` + `kernel32.dll` linkt
  — keine MSVC CRT, keine UCRT.
- **FreeBSD**: `lld` (ELF-Variante) mit direkten Syscalls.
- **Cross-Kompilierung**: jede plattformspezifische Codegen-Entscheidung liest das
  **Target**-Triple, niemals das `cfg(target_os)` des Hosts — siehe
  [Zero-libc-Architektur](/de/docs/architecture/no-libc-architecture) dazu,
  was dadurch garantiert wird und was noch offen ist. `verum` bündelt **keine**
  Sysroots oder Cross-Linker; das abschließende Linken benötigt die eigene
  Toolchain des Targets, separat installiert.

Der Compiler-Treiber-Fallback aktiviert die vollständige Konfiguration ohne libc
standardmäßig noch nicht. Einige erzeugte Laufzeitoperationen behalten ebenfalls
libc-Aufrufe bei. Prüfen Sie die endgültige ausführbare AOT-Datei; das Vorhandensein
von `NoLibcConfig` ist kein Beweis dafür, dass jeder Link konform ist. Host-CLI
und Interpreter dürfen libc im Rahmen ihrer separaten Anforderung an die
Kompatibilität auf sauberen Zielsystemen verwenden.

LTO-Optionen:
- `thin` (Standard): schnell, gutes Inlining.
- `full`: langsamer, maximale modulübergreifende Optimierung.

Siehe **[Zero-libc-Architektur](/de/docs/architecture/no-libc-architecture)**
für das vollständige Regelwerk und das plattformspezifische Link-Prüfverfahren
(`readelf` / `otool` / `dumpbin`).

## Debug-Informationen {#debug-information}

- **DWARF** unter Linux / macOS.
- **PDB** unter Windows.
- Debugging auf Quellebene: Variablen, Typen, Ausdrücke.
- **CBGR-Header-Unterstützung**: Debugger können Generation und Epoche
  lesbar darstellen.

## Artefakt-Layout {#artefact-layout}

```
target/
├── debug/
│   ├── <name>         (ausführbare Datei oder .cog)
│   ├── <name>.vbc     (Bytecode, wird immer ausgegeben)
│   └── <name>.dwarf
└── release/
    └── <name>         (mit LTO optimiert, gestrippt)
```

`.cog` ist ein Bibliotheksartefakt: VBC + Metadaten + optionale Beweiszertifikate.

## Siehe auch {#see-also}

- **[VBC-Bytecode](/de/docs/architecture/vbc-bytecode)** — die Eingabe für die
  Codegenerierung.
- **[Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — wann welches
  Backend läuft.
- **[Sprache → FFI](/de/docs/language/ffi)** — benutzerseitige FFI-Grenze.
