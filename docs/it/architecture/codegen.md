---
sidebar_position: 6
title: "Generazione del codice"
description: "Documentazione Verum: generazione del codice."
locale: "it"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/it/docs/architecture/codegen"
---

# Generazione del codice {#code-generation}

`verum_codegen` traduce il bytecode VBC in codice macchina nativo tramite
due backend AOT: **LLVM** per la compilazione CPU ahead-of-time (Livello 1)
e **MLIR** per il percorso GPU (funzioni `@device(gpu)` e kernel tensoriali).
I due **livelli di esecuzione in produzione** di Verum sono l'interprete
VBC di Livello 0 e i binari nativi compilati AOT di Livello 1. Modalità JIT
sperimentali (`CompilationMode::Jit` tramite LLVM `ExecutionEngine` e
`CompilationMode::MlirJit` tramite MLIR `ExecutionEngine`) esistono per
lo sviluppo interattivo e l'hot-reload, non per distribuire eseguibili di
produzione.

## Avvio rapido {#quick-start}

Esegui un ciclo numerico puro che viene abbassato in modo identico dal VBC attraverso l'interprete di Livello 0 e il backend LLVM di Livello 1:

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

## Backend LLVM {#llvm-backend}

Si trova in `verum_codegen::llvm`. Organizzato per responsabilità:
abbassamento delle istruzioni (`instruction.rs` e `instruction/`),
traduzione VBC (`vbc_lowering.rs`), binding di intrinseci di proprietà
dell'emissione (`native_intrinsic.rs`), helper IR di runtime
(`runtime.rs`), trampolini FFI (`ffi.rs`), mappatura di intrinseci
tensoriali / SIMD (`tensor_ir.rs`, `simd.rs`), IR specifico per
piattaforma (`platform_ir.rs`), registro delle syscall
(`syscall_registry.rs`) e selezione tramite target triple
(`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` percorre le funzioni VBC ed emette LLVM IR:

- **Valori** diventano registri SSA.
- **Flusso di controllo** viene mappato su blocchi base LLVM + `br` / `br-cond`.
- **Chiamate a funzione** vengono mappate su `call` / `invoke`
  (quest'ultima per i contesti che propagano eccezioni).
- **Controlli CBGR** si abbassano a una sequenza load-compare-branch
  rispetto a `header.generation` a `[ptr - 24]`, quindi ottimizzata dai
  passaggi LLVM.
- **Opcode cubici** si abbassano a identità / noop (cancellazione delle
  prove).

### Abbassamento degli intrinseci VBC e moduli LLVM `.ll` {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum impone un confine rigoroso sui sorgenti in tutti i livelli di
esecuzione: **zero shim C/C++ scritti nel progetto o strati intermedi C
compilati** implementano primitive del linguaggio Verum o della libreria
standard.

- Il registro degli intrinseci VBC (`crates/verum_vbc/src/intrinsics/`)
  detiene l'identità canonica di ogni primitiva.
- L'interprete di Livello 0 esegue ogni primitiva direttamente tramite il
  proprio gestore di dispatch VBC.
- Il backend LLVM di Livello 1 abbassa ogni operazione VBC direttamente a
  istruzioni target, a LLVM IR costruito programmaticamente oppure a moduli
  intrinseci LLVM IR incorporati (`.ll`).
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`
  (`NativeIntrinsicImplementations`) associa ogni identità intrinseca
  canonica al relativo corpo nativo emesso, garantendo corrispondenza
  esatta dell'ABI di funzione LLVM e unicità a singolo proprietario.

Routine di runtime complesse a basso livello che beneficiano di IR scritto
a mano risiedono come moduli LLVM IR incorporati sotto
`crates/verum_codegen/src/llvm/` e vengono collegate direttamente nel
modulo in fase di abbassamento:

| Modulo LLVM `.ll` | Scopo | Modulo caricatore |
|-------------------|-------|-------------------|
| `context_slots.ll` | Ricerca negli slot di contesto a runtime VBC e binding di frame | `platform_ir.rs` |
| `float_math.ll` | Intrinseci matematici in virgola mobile | `instruction/float_math.rs` |
| `x25519.ll` | Aritmetica scalare su curva ellittica X25519 | `instruction/x25519.rs` |
| `linux_signal.ll` | Colla del gestore di signal-watch del kernel Linux (syscall dirette, contatore atomico) | `linux_signal.rs` |
| `static_initialization.ll` | Coordinamento dell'inizializzazione singola per gli static di modulo | `static_initialization.rs` |
| `recording_guards.ll` | Guardie di registrazione del gradiente per autodiff | `recording_guards.rs` |
| `dense_hessian.ll` | Helper autodiff per Hessiana densa | `dense_hessian.rs` |
| `reverse_tape.ll` | Registrazione su nastro e replay VJP per autodiff scalare in modalità inversa | `dense_hessian.rs` |

Vedere **[Contratti degli intrinseci e ABI](/it/docs/architecture/intrinsic-and-abi-contracts)**
per l'autorità completa di dispatch degli intrinseci, le regole sul
vettore dei riferimenti restituiti e i contratti per i buffer di byte FFI.

### Selezione tramite target triple (contratto di cross-compilazione) {#target-triple-gating-cross-compilation-contract}

Ogni decisione dipendente dalla piattaforma nell'emissione LLVM IR — numeri
di syscall, layout di `sockaddr`, nomi delle funzioni errno, costanti delle
opzioni socket, abbassamento nativo dei futex e soglie minime plausibili
per i puntatori heap — legge `module.get_triple()` (la triple del
**target**), **mai** le direttive `#[cfg(target_os = "...")]` dell'host di
compilazione. Le guardie `cfg` dell'host vengono risolte quando viene
compilato `verum_codegen` stesso e generano silenziosamente cross-build
errati (per esempio emettendo chiamate a `libSystem` di Darwin in un
binario Linux o istruzioni `syscall` Linux in un binario macOS).

L'API di ispezione canonica risiede in
`crates/verum_codegen/src/llvm/target_triple.rs`:

- **Predicati sul modulo LLVM** (leggono `module.get_triple()`):
  `target_is_linux`, `target_is_darwin`, `target_is_windows`,
  `target_is_freebsd`, `target_is_bsd`, `target_is_aarch64`,
  `target_is_x86_64`, `target_supports_native_futex` e `heap_floor`.
- **Predicati su stringa triple grezza** (per la configurazione del linker
  e del driver prima del modulo): `triple_str_is_linux`,
  `triple_str_is_darwin`, `triple_str_is_windows`,
  `triple_str_is_freebsd`, `triple_str_is_bsd` e `triple_str_os_family`.

### Archiviazione dei risultati di chiamata ad array {#storage-of-array-call-results}

Un tipo risultato a dimensione fissa `[T; N]` specifica il tipo degli
elementi e la lunghezza. Il valore restituito può usare archiviazione a
lista oppure archiviazione numerica impacchettata, a seconda del
produttore selezionato. Sia i binding di chiamata inferiti sia quelli
esplicitamente tipizzati preservano questa distinzione: la sola firma non
seleziona una load impacchettata né copia il risultato in un buffer
contiguo.

L'abbassamento nativo esamina il corpo eseguibile finale selezionato per la
chiamata. Può seguire allocazioni lineari supportate e spostamenti di
valore fino al registro restituito, distinguendo i risultati a lista da
quelli impacchettati anche quando due funzioni hanno firme array
identiche. Indicizzazione, assegnazione indicizzata e lunghezza utilizzano
la stessa evidenza di archiviazione. Il flag del corpo sorgente di una
dichiarazione stabilisce la presenza del corpo, non il suo layout fisico
del risultato.

Questa analisi è conservativa. Produttori sconosciuti, risultati inoltrati
da un'altra chiamata, percorsi di ritorno misti e proprietà ambigua del
corpo selezionato non forniscono alcuna prova di archiviazione. Risultati
array impacchettati o sconosciuti in una funzione con accesso generico
agli elementi o alla lunghezza e flusso di controllo non supportato,
inclusi rami e cicli, fanno fallire la compilazione nativa. Anche una
funzione che combina un parametro array fisso, incluso un riferimento a
esso, con un accesso generico agli elementi o alla lunghezza viene
rifiutata finché non viene stabilita l'archiviazione del relativo
argomento. Questi rifiuti segnalano `Unproven native array storage`; non
possono essere sostituiti da uno stub a risultato zero con esito positivo.

L'implementazione risiede in
`crates/verum_vbc/src/codegen/statements.rs` e
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
I controlli su sorgente e bytecode decodificato coprono binding di
risultato inferiti ed espliciti per `Byte`, `UInt32` e `Float` sia per
produttori a lista sia impacchettati, inclusi indicizzazione, mutazione e
lunghezza. I controlli ordinari dell'interprete coprono anche la
[conversione di endianness](/it/docs/stdlib/intrinsics#byte-conversion-limitations)
e un [input a risposta nota SHA-256](/it/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Questi risultati non stabiliscono conversioni generali ai confini di
chiamata né un eseguibile AOT distribuito. La restituzione di un array
impacchettato come lista espandibile resta una
[conversione separata con i propri limiti](/it/docs/language/types#returning-an-array-as-a-list).

### Supporto a runtime {#runtime-support}

`runtime.rs` genera:
- Funzioni helper CBGR (percorso rapido espanso inline; percorso lento
  emesso come helper IR nello stesso modulo).
- `Heap.new(value)` utilizza l'allocatore heap. I suoi helper di
  allocazione del sistema operativo sono `verum_os_alloc` e
  `verum_os_free`. Entrambi sono emessi da `platform_ir.rs` su
  `mmap` / `munmap` su Unix e `VirtualAlloc` / `VirtualFree` su Windows.
  Questi helper implementano il confine SO dell'allocatore; non
  stabiliscono l'insieme delle dipendenze dell'eseguibile completo —
  vedere **[architettura senza libc](/it/docs/architecture/no-libc-architecture)**.
- Primitive dello stack dei contesti (push, pop, lookup).
- Meccanismi di panic e unwind.

### Trampolini FFI {#ffi-trampolines}

`ffi.rs` emette trampolini per funzioni `extern "C"`:
- Marshalling degli argomenti (tipi Verum ↔ tipi C).
- Gestione del valore di ritorno.
- Conversione delle eccezioni (errno / codici di ritorno C → `Result` Verum).
- Protezione CBGR dei puntatori in uscita (incapsulati come `&unsafe T`).

### Tensori e SIMD {#tensor-and-simd}

`tensor_ir.rs` e `simd.rs` mappano gli opcode tensoriali e SIMD in LLVM IR
e intrinseci di piattaforma — SSE / AVX / AVX-512 su x86_64, NEON su
aarch64 e fallback scalari su altri target. Le operazioni tensoriali con
una forma target fusa (flash attention, layer norm, RMS norm, …) restano
come singola operazione VBC fino in fondo così che gli intrinseci target
possano essere emessi direttamente invece di essere ricostruiti da cicli
primitivi.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` emette IR del linguaggio di shading Metal per funzioni
`@kernel`.

### Assembly inline {#inline-assembly}

`asm.rs` abbassa l'attributo `@asm(...)` di Verum e le chiamate ad assembly
inline direttamente ad assembly inline LLVM per kernel e driver, con template
di istruzioni specifici per il target abbinati a `@cfg(target_arch = ...)` e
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

Il layout dei campi di bit è gestito da `bitfield.rs` per l'I/O mappato in
memoria, affiancato da `mmio.rs` e `interrupt.rs`.

## Backend MLIR {#mlir-backend}

Si trova in `verum_codegen::mlir`. Gestisce il percorso GPU (funzioni
`@device(gpu)` e kernel tensoriali). Il backend LLVM gestisce l'AOT su CPU;
MLIR gestisce la famiglia di target GPU.

Nelle build AOT di produzione (`verum build`), MLIR viene eseguito
rigorosamente ahead-of-time — i kernel GPU vengono compilati nel loro IR
target (PTX, HSACO, SPIR-V o Metal AIR) e incorporati nell'eseguibile
finale. Il runtime cerca un kernel per ID e lo avvia senza invocare MLIR.

### Stack di dialetti {#dialect-stack}

Il VBC si abbassa progressivamente attraverso una scala fissa di dialetti:

```mermaid
flowchart TD
    VBC[["Opcode VBC TensorExtended / GPU"]]
    VT["verum.tensor<br/><i>personalizzato · preserva la semantica Verum</i>"]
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

I passaggi in `passes/` guidano ogni fase di abbassamento. I dialetti
standard (`arith`, `cf`, `math`, `memref`) gestiscono l'infrastruttura di
base; `verum.tensor` mantiene vive le informazioni di forma ad alto livello
abbastanza a lungo da consentire l'esecuzione dei passaggi di fusione prima
di scendere a `linalg`.

### Mappatura VBC → dialetti (selezione) {#vbc-dialect-mapping-selected}

Tutte le operazioni tensoriali passano attraverso l'opcode primario
`TensorExtended` (`0xFC`), smistando su un secondo byte `TensorSubOpcode`
definito in `crates/verum_vbc/src/instruction.rs`. Le operazioni di
overflow in `TensorExtSubOpcode` utilizzano il byte di escape riservato
`TENSOR_EXT_ESCAPE_SUB_OP = 0xFF` in un involucro prefissato da lunghezza
(`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`, mostrato
sotto tramite il prefisso di opcode `0xFC 0xFF <ext_sub_op>`):

| Sub-opcode VBC (`TensorExtended`, `0xFC`) | Codifica | Op `verum.tensor` / MLIR | Abbassamento target |
|-------------------------------------------|----------|--------------------------|---------------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | GEMM implicita |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | MMA / WMMA in batch |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | contrazione specifica del target |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | softmax online |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | personalizzato | kernel fuso |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | personalizzato | kernel fuso |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | personalizzato | kernel fuso |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | intrinseco del vendor |

La flash attention (`TensorExtSubOpcode::FlashAttention`, `0xFC 0xFF 0x01`)
rimane una singola operazione `verum.tensor.flash_attention` fino al
target — l'abbassamento emette direttamente gli intrinseci del vendor
invece di ricostruire il pattern da `linalg`.

### Target GPU {#gpu-targets}

Quattro backend condividono la pipeline MLIR. La mappatura canonica è
l'enum `GpuTarget` in `crates/verum_codegen/src/mlir/vbc_lowering.rs` —
ogni riga sotto è una proiezione diretta degli accessor
`target_triple()` / `dialect()` / `memory_space()` di quell'enum:

| Target | Target triple MLIR        | Dialetto primario | Spazio di memoria memref |
|--------|---------------------------|-------------------|:------------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`          | 1 (globale dispositivo)   |
| ROCm (AMD)                  | `amdgpu-amd-amdhsa`       | `rocdl`         | 1 (globale dispositivo)   |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`         | 0 (condiviso con l'host)  |
| Metal (Apple)               | `air64-apple-macos`       | `metal`         | 0 (condiviso con l'host)  |

Due partizioni naturali sulla superficie di `GpuTarget`:

* **Memoria globale del dispositivo** (`memory_space == 1`): CUDA + ROCm.
  Questi target hanno uno spazio di indirizzi separato sul dispositivo; gli
  attributi memref fissano le allocazioni nella memoria globale del
  dispositivo.
* **Memoria condivisa con l'host** (`memory_space == 0`): Vulkan + Metal.
  Lo spazio di indirizzi 0 è il predefinito; il modello condiviso con
  l'host consente a CPU e GPU di accedere alla stessa allocazione senza
  una copia esplicita. Una classificazione errata su questo asse compila
  silenziosamente in modo sbagliato gli attributi memref — comportamento
  fissato dal test `meta_pin_gpu_target_round_trip_unique_and_classification`
  in `crates/verum_codegen/src/mlir/vbc_lowering.rs`.

Le dimensioni delle tile di matmul vengono selezionate durante
l'abbassamento GPU MLIR in base alle capacità rilevate del dispositivo
anziché essere dichiarate staticamente per target — i numeri variano con
la versione SM di CUDA, la variante CDNA di ROCm, il driver Vulkan e la
famiglia GPU Metal, e non sono enumerabili come una tabella a singola
riga per target.

### Compilazione AOT {#aot-compilation}

`aot/` esegue l'intera pipeline di passaggi ed emette un file oggetto
collegato insieme al codice host prodotto da LLVM. Ogni kernel GPU in un
binario Verum di produzione viene generato in questo modo — durante
`verum build`, mai a runtime. L'output è un binario specifico del target
(PTX, HSACO, SPIR-V o Metal AIR) incorporato nell'eseguibile e caricato
dal runtime al primo lancio del kernel.

### Caching {#caching}

I binari dei kernel compilati vengono memorizzati in cache con chiave
`(vbc_fingerprint, target, opt_level)`, così una ricostruzione
incrementale tocca soltanto i kernel il cui VBC è effettivamente
cambiato. Il costo della compilazione dei kernel alla prima build si paga
una volta per modifica, non a ogni esecuzione del programma.

### Perché il JIT non è un livello di esecuzione in produzione {#why-jit-is-not-a-production-execution-tier}

I due livelli di esecuzione **in produzione** di Verum sono l'interprete
VBC di Livello 0 e il binario nativo compilato AOT di Livello 1. Nel
compilatore esistono modalità JIT sperimentali — `CompilationMode::Jit`
(`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`) che usa
l'`ExecutionEngine` di LLVM e `CompilationMode::MlirJit`
(`crates/verum_codegen/src/mlir/jit/`) che usa l'`ExecutionEngine` di MLIR
— pensate per l'hot-reload interattivo e lo sviluppo incrementale, *non*
per distribuire codice in produzione.

Le ragioni per tenere il JIT fuori dall'elenco dei livelli di produzione:

* L'interprete di Livello 0 si avvia già in millisecondi e gestisce l'intero
  set di istruzioni VBC (inclusi gli opcode cubici, HoTT e autodiff).
* Il percorso AOT di Livello 1 produce codice nativo con ottimizzazione LLVM
  completa e latenza di avvio pari a zero.
* Promuovere il JIT a un terzo livello di produzione espanderebbe la
  matrice di verifica dei backend (interprete × JIT × AOT, ciascuno con i
  propri abbassamenti dei livelli CBGR) senza servire un carico di lavoro
  di produzione che i due livelli esistenti non coprano già.

I punti di ingresso JIT sperimentali sono raggiungibili solo selezionando
esplicitamente `CompilationMode::Jit` o `CompilationMode::MlirJit`; i flussi
canonici `verum run` e `verum build` passano rispettivamente attraverso
l'interprete di Livello 0 e il backend AOT di Livello 1.

### Binari GPU {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs` fornisce utilità MLIR di
ispezione e verifica (`GpuBinary`, `gpu_binaries`, `outlined_modules`,
`verify_emission`) sugli attributi `gpu.binary` e `#gpu.object` emessi
dalla pipeline di abbassamento GPU, controllando i moduli di dispositivo
estratti prima del linking nativo.

## Abbassamento autodiff {#autodiff-lowering}

La differenziazione automatica ha percorsi separati per compilatore e
interprete. La fase [`@differentiable` del compilatore](/it/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
costruisce dichiarazioni derivate dall'AST sorgente. La registrazione
scalare dell'interprete è implementata in
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs),
dove l'aritmetica eseguita contribuisce con operazioni a un nastro dei
gradienti.

Metodi numerici sorgente selezionati usano chiamate ordinarie
dell'interprete, preservando le connessioni dei gradienti per i
[percorsi supportati su ricevitore e argomenti scalari](/it/docs/stdlib/math#scalar-gradients-in-the-interpreter).
Ciò è separato dall'abbassamento GPU MLIR. L'AOT su CPU, i gradienti su
tensori e la differenziazione dei kernel GPU richiedono una propria
validazione; i controlli scalari dell'interprete non stabiliscono la
fusione né il supporto nativo ai gradienti.

## Linking {#linking}

`link.rs` guida il wrapper LLD integrato (`verum_llvm_sys::lld`) e
definisce la configurazione di linking **senza libc** per ciascuna
piattaforma. I confini richiesti per il runtime AOT generato sono:

- **Linux**: `lld` (variante ELF). Nessuna libc, nessuna libm, nessuna
  libpthread — le operazioni di runtime devono usare syscall dirette.
- **macOS**: `lld` (variante Mach-O) collegando solo `libSystem.B.dylib`,
  il confine di sistema supportato da Apple.
- **Windows**: `lld-link` collegando solo `ntdll.dll` + `kernel32.dll`
  — niente MSVC CRT, niente UCRT.
- **FreeBSD**: `lld` (variante ELF) con syscall dirette.
- **Cross-compilazione**: ogni decisione di generazione del codice
  dipendente dalla piattaforma legge la triple del **target** tramite
  `target_triple.rs`, mai la `#[cfg(target_os)]` dell'host — vedere
  [architettura senza libc](/it/docs/architecture/no-libc-architecture)
  per ciò che questo garantisce e ciò che resta aperto. `verum` **non**
  include sysroot né cross-linker; il link finale richiede la toolchain
  propria del target, installata separatamente.

Il fallback del driver del compilatore non abilita ancora per impostazione
predefinita la configurazione completa senza libc. Alcune operazioni di
runtime generate mantengono inoltre chiamate a libc. Verificare
l'eseguibile AOT finale; la presenza di `NoLibcConfig` non è prova che
ogni link sia conforme. La CLI host e l'interprete possono usare libc
nell'ambito del loro requisito separato di compatibilità su target pulito.

Opzioni LTO:
- `thin` (predefinita): veloce, buon inlining.
- `full`: più lenta, massima ottimizzazione cross-modulo.

Vedere **[architettura senza libc](/it/docs/architecture/no-libc-architecture)**
per l'insieme completo delle regole e la procedura di verifica del link
per piattaforma (`readelf` / `otool` / `dumpbin`).

## Informazioni di debug {#debug-information}

- **DWARF** su Linux / macOS.
- **PDB** su Windows.
- Debug a livello sorgente: variabili, tipi, espressioni.
- **Consapevolezza dell'header CBGR**: i debugger possono stampare in
  formato leggibile generazione ed epoca.

## Layout degli artefatti {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (eseguibile nativo compilato)
├── release/
│   └── <name>         (eseguibile nativo ottimizzato)
└── cog-vbca/
    └── <name>.vbca    (archivio cog precompilato da `verum cog precompile`)
```

Il disassemblaggio testuale VBC (`<input>.vbc.txt`) è opzionale tramite
`verum build --emit-vbc` anziché essere emesso incondizionatamente a ogni
build. Gli archivi cog precompilati (`.vbca`) impacchettano bytecode VBC
e metadati per il riutilizzo tra moduli.

## Vedi anche {#see-also}

- **[Contratti degli intrinseci e ABI](/it/docs/architecture/intrinsic-and-abi-contracts)**
  — autorità di dispatch degli intrinseci VBC, abbassamento senza shim C
  e contratti ABI.
- **[Bytecode VBC](/it/docs/architecture/vbc-bytecode)** — l'input della
  generazione del codice.
- **[Livelli di esecuzione](/it/docs/architecture/runtime-tiers)** —
  quando viene eseguito ciascun backend.
- **[Architettura senza libc](/it/docs/architecture/no-libc-architecture)**
  — confini OS AOT e verifica dei link.
- **[Linguaggio → FFI](/it/docs/language/ffi)** — confine FFI rivolto
  all'utente.
