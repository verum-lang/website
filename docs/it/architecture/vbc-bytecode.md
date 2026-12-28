---
sidebar_position: 3
title: Bytecode VBC
description: "Documentazione di Verum: Bytecode VBC."
locale: "it"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/it/docs/architecture/vbc-bytecode"
---

# VBC — Bytecode Verum {#vbc-verum-bytecode}

VBC (bytecode Verum) è la rappresentazione intermedia unificata di Verum. Ogni programma
viene abbassato a VBC; da lì, l'interprete lo esegue direttamente (Livello 0)
oppure il backend AOT lo abbassa a LLVM IR (Livello 1). Lo stesso formato di modulo
trasporta anche i kernel GPU abbassati tramite MLIR verso PTX / HSACO /
SPIR-V / Metal.

## Avvio rapido {#quick-start}

Esegui un nucleo compatto con ciclo e diramazione attraverso il Livello 0 (`verum run --interp`) oppure ispeziona il relativo bytecode a registri abbassato con `verum build --emit-vbc`:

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

## Obiettivi di progettazione {#design-goals}

1. **IR unica** — VBC è sia il bytecode sia il target di lowering;
   non esiste una MIR separata nella pipeline principale.
2. **Tipizzato** — ogni valore e registro ha un tipo che il verificatore può
   controllare.
3. **Consapevole di CBGR** — i controlli di generazione / epoca / capability di CBGR (riferimenti generazionali basati su capability) sono
   opcode espliciti (`Ref`, `Deref`, `ChkRef`, `RefChecked`,
   `RefUnsafe`, `DropRef`), così le decisioni sui livelli sopravvivono fino al
   backend.
4. **Consapevole della teoria cubica** — i tipi path e i trasporti dispongono di opcode che
   la generazione del codice cancella riducendoli all'identità nelle build di rilascio.
5. **Portabile** — serializzabile per la distribuzione (gli archivi `.vbca` compilati
   contengono VBC + metadati + certificati di prova opzionali).

## Ispezionare VBC nella pratica {#inspecting-vbc}

| Obiettivo | Comando | Note |
|---|---|---|
| Eseguire direttamente sull'interprete VBC di Livello 0 | `verum run --interp src/main.vr` | Salta la generazione del codice LLVM per cicli modifica-esecuzione inferiori al secondo |
| Verificare la versione del formato VBC del compilatore e la compatibilità degli archivi | `verum vbc-version <ARCHIVE>` | Stampa la versione dello schema/formato VBC di un archivio `.vbca` |
| Misurare i tempi di compilazione per fase (incluso il lowering VBC) | `verum build --timings` | Suddivide parsing, typecheck, lowering VBC e generazione del codice LLVM |
| Ispezionare le decisioni di promozione di livello dei riferimenti CBGR | `verum analyze --escape` | Mostra quali riferimenti `&T` vengono promossi da `Ref` a `RefChecked` |

## Mappa degli opcode {#opcode-map}

Le tabelle VBC dichiarano **249 opcode primari** e **973 sotto-opcode** in **20 tabelle di estensione** (`crates/verum_vbc/src/instruction.rs`).
Il conteggio include le voci riservate.

Il byte `0x82` è riservato nella tabella degli opcode primari. Una voce della cache non può determinare la funzione da chiamare.

| Intervallo     | Famiglia                    | Opcode rappresentativi |
|----------------|-----------------------------|------------------------|
| 0x00 – 0x0F    | Caricamento / spostamento / conversione | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Aritmetica intera ed est.   | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | Aritmetica float ed estesi  | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Bitwise + aritmetica generica | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Confronto                   | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Flusso di controllo         | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Oggetti / collezioni        | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **Riferimenti CBGR**        | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / testo / rif. tipizzati | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | Dispatch generico           | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | Pattern matching e logica   | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | Async / concorrenza strutturata | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | Contesto / capability / meta | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Iterazione / testo / insiemi | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Eccezioni / contratti / cubica / canali | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Syscall / atomiche / autodiff | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | Sistema / tempo / Mach / sync | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / tensori / ML          | `GpuExtended` (0xF8), `GpuSync` (0xF9), `GpuMemcpy` (0xFA), `GpuAlloc` (0xFB), `TensorExtended` (0xFC), `MlExtended` (0xFD) |

Gli slot di opcode `0xF4–0xF7` e `0xFE–0xFF` non sono assegnati. I precedenti
opcode tensoriali di primo livello sono stati consolidati in `TensorExtended`
(`0xFC`), liberando `0xF0–0xF3` per le estensioni di tempo di piattaforma, SO/runtime, Mach VM
e sincronizzazione.

### Tabelle degli opcode estesi {#extended-opcode-tables}

Gli opcode prefisso primari smistano verso tabelle di sotto-opcode a secondo byte:

- **`TimeExtended` (0xF0)** — clock monotonico, realtime, raw-monotonic,
  clock CPU di thread/processo, sleep in nanosecondi/millisecondi e
  `Rdtscp` (`TimeSubOpcode`, 8 op).
- **`SysExtended` (0xF1)** — PID/TID, `Mmap`/`Munmap`/`Madvise`,
  entropia e RNG, monitoraggio dei segnali Linux, query del livello di esecuzione, frame
  di backtrace, environment/argv, operazioni sugli slot di contesto e attese
  di prontezza I/O (`SysSubOpcode`, 32 op).
- **`MachExtended` (0xF2)** — Darwin Mach VM (`VmAllocate`,
  `VmDeallocate`, `VmProtect`), semafori Mach, stringhe di errore e
  `SleepUntil` (`MachSubOpcode`, 9 op).
- **`SyncExtended` (0xF3)** — futex wait/wake, spinlock, park/unpark,
  waitgroup, RMW atomiche, barriere di thread/compilatore e accesso agli slot TLS
  (`SyncSubOpcode`, 23 op).
- **`TensorExtended` (0xFC)** — spazio dei nomi unificato per istruzioni tensoriali
  supportato da `TensorSubOpcode` (152 op: matmul, batch matmul,
  convoluzione, einsum, softmax, layer norm, batch norm, riduzioni,
  indicizzazione, helper regex/geometria) e dalla tabella di overflow
  `TensorExtSubOpcode` (17 op: `RmsNorm`, `FlashAttention`, `Fft`,
  `Scatter`, viste contigue, hook di permessi).
- **`GpuExtended` (0xF8)** — avvio di kernel, sincronizzazione, memcpy, gestione
  di stream ed eventi, allocazione su dispositivo (`GpuSubOpcode`, 97 op).
- **`CubicalExtended` (0xDE)** — path / intervallo / univalenza
  (`CubicalSubOpcode`, 19 op): `PathRefl`, `PathLambda`, `PathApp`,
  `PathSym`, `PathTrans`, `PathAp`, `Transport`, `Hcomp`,
  `IntervalI0`, `IntervalI1`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`, `GlueEmpty`, `Unglue`.
- **`SimdExtended` (0x2A)** — 67 operazioni SIMD incluse `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, gather /
  scatter. Il numero di varianti è fissato dal test di regressione
  `simd_meta_count_pinned_at_sixty_seven` su
  `SimdSubOpcode::ALL`.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CbgrExtended` (0x78)**, **`CmpExtended` (0x4F)**,
  **`MlExtended` (0xFD)** — estensioni specifiche per famiglia.
- **`Extended` (0x1F)** — byte di estensione generico per
  istruzioni di prima classe che non rientrano in un singolo spazio dei nomi
  di famiglia (`ExtendedSubOpcode`, 109 op). Formato wire
  `[0x1F] [sub_op:u8] [operands...]`. Il sotto-op `0x00` è riservato come
  ancora di compatibilità in avanti; i codificatori non lo emettono e i decodificatori
  lo accettano come no-op.

#### Prefisso di lunghezza per operandi estesi {#extended-operand-length-prefix}

Le famiglie con prefisso di lunghezza includono operazioni aritmetiche, FFI, di memoria, CBGR,
tensoriali e GPU. Il loro layout wire è:

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

Il conteggio dei byte consente a un decodificatore strutturale di individuare l'istruzione
successiva anche quando deve soltanto copiare il payload. L'opcode generico
`Extended` utilizza un formato diverso il cui
sotto-opcode determina direttamente gli operandi.

A tempo di esecuzione ciascun registro e ciascun operando intero e in virgola mobile
deve rientrare nella funzione corrente. Un operando troncato solleva
`InvalidBytecode` al proprio program counter iniziale, anche quando un'altra
funzione segue immediatamente nel modulo.

### Opcode per slice (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

Gli slice in VBC sono valori `FatRef` che trasportano metadati `(ptr, len, elem_size)`
nel campo `reserved` (`0 = Value NaN-boxed`,
`1/2/4/8 = passo intero grezzo`, `0x84/0x88 = float impacchettati`). I
corrispondenti sotto-op:

| Sotto-op           | Codice | Formato                                  | Note |
|--------------------|--------|------------------------------------------|------|
| `RefSlice`         | 0x00   | `dst, src, start, len`                   | Sotto-rif. da array/lista; deduce il passo dall'ObjectHeader sorgente. |
| `RefInterior`      | 0x01   | `dst, base, field_offset:u32`            | Riferimento interno a un record. |
| `RefArrayElement`  | 0x02   | `dst, base, index`                       | Riferimento a elemento di array. |
| `RefTrait`         | 0x03   | `dst, src, vtable_id:u32`                | Puntatore fat a trait object. |
| `Unslice`          | 0x04   | `dst, slice_ref`                         | Estrae il puntatore grezzo. |
| `SliceLen`         | 0x05   | `dst, slice_ref`                         | Legge `metadata` dal FatRef. |
| `SliceGet`         | 0x06   | `dst, slice_ref, index`                  | Sensibile al passo (rispetta `reserved`). |
| `SliceGetUnchecked`| 0x07   | `dst, slice_ref, index`                  | Idem, senza controllo dei limiti. |
| `SliceSubslice`    | 0x08   | `dst, src, start, end`                   | Subslice sensibile al passo. |
| `SliceSplitAt`     | 0x09   | `dst1, dst2, src, mid`                   | Due FatRef `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A   | `dst, ptr, len, stride:u8`               | Costruisce un FatRef a partire dal puntatore grezzo con il passo elemento specificato (1, 2, 4 o 8 byte). |

`TextSubOpcode::AsBytes` (`0x34`, sotto `TextExtended` 0x79) è il
target di dispatch per `text.as_bytes()`, indipendentemente dal fatto che il
valore sia una piccola stringa NaN-boxed o un `Text` allocato su heap.
Materializza un `FatRef` di slice di byte con `elem_size = 1`, copiando i
sei byte inline di una piccola stringa in un nuovo buffer su heap così che il
riferimento restituito abbia un indirizzo stabile.

Le tabelle più grandi sono `TensorSubOpcode` (152), `ExtendedSubOpcode`
(109), `GpuSubOpcode` (97), `MathSubOpcode` (84), `MlSubOpcode` (70),
`MemSubOpcode` (67), `SimdSubOpcode` (67), `ArithSubOpcode` (64) e
`CbgrSubOpcode` (60).

## Formato del modulo {#module-format}

Un modulo VBC ha un layout autodescrittivo:

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        bitfield
  module_name_offset: offset nella string-table
string_table:   stringhe UTF-8 univoche, con la stringa vuota all'offset 0
type_table:     elenco dei tipi internati
const_table:    elenco delle costanti internate
function_table: elenco delle definizioni di funzione
  ciascuna funzione:
    nome, firma, tipi locali, bytecode, info di debug
proof_certificates:  opzionale — per @verify(certified)
metadata:            attributi a livello di modulo
```

Il bytecode del modulo supporta la compressione LZ4 e Zstd. Il caricamento costruisce
tabelle e bytecode decodificati; il formato non garantisce deserializzazione
zero-copy.

### Compatibilità degli archivi e visibilità dei campi {#archive-compatibility-and-field-visibility}

L'attuale formato binario dei moduli VBC è **`2.157`** (`VERSION_MAJOR = 2`,
`VERSION_MINOR = 157` in `crates/verum_vbc/src/format.rs`). Il contenitore
esterno dell'archivio `.vbca` reca una propria versione, **`1.2`**
(`ARCHIVE_VERSION_MAJOR = 1`, `ARCHIVE_VERSION_MINOR = 2` in
`crates/verum_vbc/src/archive.rs`), che aggiunge pagine compresse condivise di
intervalli di byte di costanti/tipi (`ArchiveFlags::SHARED_BASE`, decodificate
tramite `crates/verum_vbc/src/archive/compact.rs`) con run delta reversibili a
predittore di byte, così che i moduli dentro un archivio riutilizzino prefissi di
tabella comuni senza memorizzare nuovamente byte identici.

I sidecar dei metadati del compilatore utilizzano il formato sharded, caricato su richiesta, **`VRMETA2`**
(`b"VRMETA2\0"`, schema **v51**, `CORE_METADATA_VERSION = 51`
in `crates/verum_types/src/core_metadata.rs` e
`core_metadata_index.rs`). Un header di 64 byte espone un hash di contenuto BLAKE3
in O(1) seguito da una directory di metadati compressa con zstd e
shard per modulo compressi con zstd, che vengono verificati rispetto al proprio digest
BLAKE3 per shard e decodificati in modo lazy al primo accesso. Le cache di metadati
la cui versione di schema non corrisponde al compilatore utilizzatore vengono
rifiutate e devono essere rigenerate dal sorgente.

L'offset di stringa zero identifica sempre la stringa vuota. I nomi non vuoti
hanno offset distinti; l'header del modulo identifica il proprio nome tramite
`module_name_offset`. Le voci delle stringhe hanno offset di byte univoci e
contigui. Il caricamento rifiuta le tabelle con una voce per la stringa vuota mancante,
stringhe duplicate o offset incoerenti, anziché indovinare quale
dichiarazione un offset intendesse nominare. Ricostruisci gli archivi interessati
dal sorgente con la toolchain attuale; modificare l'header di versione
non può riparare identità ambigue.

A partire da VBC 2.25, i descrittori di campo trasportano la visibilità dichiarata completa,
incluse le restrizioni a un ambito di cog o modulo. I moduli precedenti a
VBC 2.25 vengono decodificati senza questa politica di dichiarazione; una politica assente
rimane sconosciuta perché il vecchio flag di visibilità grossolana non può
ricostruirla. Superare un controllo di compatibilità del formato pertanto
non stabilisce la politica di accesso ai campi necessaria al compilatore.

Se il compilatore segnala una visibilità archiviata o di dichiarazione sconosciuta e
chiede di ricostruire il cog dichiarante, ricostruisci quel cog dal sorgente con la
toolchain attuale utilizzando
[`verum cog precompile`](/it/docs/reference/cli-commands#verum-cog-precompile).
La ricostruzione preserva le politiche delle dichiarazioni sorgente nel nuovo
archivio; modificare l'header di versione di un archivio non fornisce i metadati mancanti.

### Dichiarazioni richiamabili e ambienti {#callable-declarations-and-environments}

I metadati sorgente distinguono il requisito richiamabile `F: fn(A) -> B`
dall'equazione di tipo esatta `where F = fn(A) -> B`. Un requisito richiamabile
verifica se un argomento soddisfa il contratto di chiamata dichiarato;
non sostituisce l'identità di quell'argomento con la
firma. VBC preserva questa distinzione nelle dichiarazioni conservate di funzione, tipo
e implementazione (introdotta in VBC 2.64 e mantenuta
in 2.155). I contenitori più vecchi che non possono stabilire tale
distinzione vengono rifiutati; dichiarazioni non correlate e non ambigue non
richiedono quella rappresentazione sorgente più recente.

La creazione di closure trasporta i propri tipi di cattura dichiarati, gli argomenti di tipo
lessicali e un contratto esplicito di proprietà dell'ambiente (aggiunto in
VBC 2.63). Una firma di funzione da sola non stabilisce chi possiede le sue
catture. L'interprete copia le catture immutabili tramite la transazione condivisa di
copia tipizzata e trattiene l'ambiente risultante tra le
copie richiamabili; l'ultimo proprietario distrugge le proprie catture. Evidenze mancanti,
incoerenti o non supportate comportano un rifiuto. Vedi
[closure](/it/docs/language/functions#closures) per i confini nativi e delle
catture mutabili.

### Tipi funzione polimorfi con scope {#scoped-polymorphic-function-types}

I parametri di tipo di rango 2 hanno uno scope lessicale esplicito. Sotto un binder
che introduce `N` parametri, gli ID inferiori a `N` si riferiscono ai parametri locali;
l'ID `N + k` si riferisce al parametro `k` dello scope racchiudente. I binder
annidati applicano la stessa regola. La sostituzione preserva i parametri quantificati
localmente e sposta i parametri liberi quando attraversano un binder, così che un
tipo esterno non possa catturarne uno locale.

A partire da VBC 2.35, il tag di tipo `0x0C` codifica questa rappresentazione sia nelle
firme dei moduli sia negli operandi delle istruzioni. I precedenti tag di rango 2,
`0x09` nelle tabelle dei moduli e `0x08` nelle istruzioni, vengono rifiutati
perché non distinguevano questi scope. Modificare un header
non può riparare la distinzione mancante: ricostruisci gli artefatti del cog e
della libreria standard dal sorgente con il compilatore corrispondente.
Le altre codifiche di tipo legacy supportate mantengono il loro significato.

I vettori di tipo JSON utilizzano `ScopedRank2Function`; il vecchio nome `Rank2Function`
viene rifiutato. Le codifiche binarie serde senza versione non possono
distinguere i due significati e vengono rifiutate per i tipi di rango 2. Gli strumenti
binari devono utilizzare il codec VBC versionato. Anche i sigilli di firma per l'uso sorgente
utilizzano quella codifica di tipo canonica e un dominio di hash dedicato; un
sigillo precedente non può autorizzare una semantica di scope modificata.

### Presenza del corpo sorgente {#source-body-presence}

A partire da VBC 2.24, i descrittori di funzione utilizzano il bit 3 dei flag per registrare se
la dichiarazione sorgente ha un corpo. Un blocco vuoto conta come corpo; una
dichiarazione forward no. I descrittori sintetici e i moduli di
versioni di formato precedenti non stabiliscono questo fatto. I lettori non
lo deducono da un bytecode non vuoto: una dichiarazione forward può contenere
un'istruzione di ritorno generata.

Il caricamento dell'archivio preserva questa informazione per la selezione dei metodi
numerici. Identifica un corpo sorgente dichiarato, senza stabilirne
l'archiviazione di ritorno, il comportamento di proprietà o la correttezza. Vedi
[dispatch dei metodi numerici](/it/docs/stdlib/base#method-dispatch-surface).

## Confine di fiducia al caricamento del modulo {#module-load-trust-boundary}

Il caricamento di un modulo `.vbc` attraversa un confine di fiducia: i byte potrebbero
provenire dal compilatore di questo stesso processo (sorgente fidata) oppure dal disco,
dalla rete o da un archivio cog condiviso (sorgente non fidata). Il runtime espone
**due livelli di caricamento** in modo che ogni punto di chiamata dichiari esplicitamente
la propria assunzione di fiducia.

### Caricamento tollerante (sorgente fidata) {#lenient-load-trusted-source}

Il livello tollerante esegue la decodifica strutturale + il controllo del flag V-LLSI
"interpretabile?", nient'altro. Usalo quando il
bytecode proviene dal compilatore attualmente in esecuzione — ad
esempio, dopo che `verum run` compila un programma in-process e consegna
il bytecode appena emesso direttamente all'interprete. Eseguire
il validatore su bytecode la cui provenienza è già fidata sarebbe
lavoro sprecato.

### Caricamento validato (sorgente non fidata) {#validated-load-untrusted-source}

Il livello validato esegue quattro passate prima che al modulo sia consentito
essere eseguito:

1. **Decodifica strutturale** — identica al livello tollerante.
2. **Verifica dell'hash del contenuto.** L'header reca un'impronta BLAKE3
   sui byte successivi all'header. Al momento del caricamento il
   runtime ricalcola l'impronta e rifiuta qualsiasi discrepanza.
   Questo intercetta alterazioni di un singolo bit sull'artefatto su disco. Il controllo
   viene eseguito **prima della decompressione**, poiché l'hash copre i byte grezzi
   on-wire — l'alterazione viene rilevata senza pagare prima il
   costo della decompressione.
3. **Verifica dell'hash delle dipendenze.** Un'impronta indipendente
   del grafo delle dipendenze di distribuzione del cog (un BLAKE3 sugli
   hash delle dipendenze concatenati). Consente a una cache di build,
   a un verificatore di riproducibilità o a un resolver di cog di confrontare gli alberi
   delle dipendenze di due moduli in `O(1)` senza attraversare l'intera tabella delle
   dipendenze.
4. **Validazione per istruzione del bytecode.** Esamina il bytecode di ogni
   funzione e rifiuta:
   - Riferimenti a funzioni fuori intervallo in `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Mancate corrispondenze di arità di chiamata** — il numero di argomenti di ogni sito
     di chiamata deve corrispondere al numero di parametri dichiarato del target.
   - Riferimenti a registri oltre la dimensione del file dei registri dichiarata
     dalla funzione.
   - Offset di salto (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`) che cadono al di fuori della regione di bytecode della
     funzione, o che atterrano a metà istruzione nel flusso degli operandi di un'altra
     istruzione.
   - Riferimenti fuori intervallo al pool delle costanti, alla string-table o alla
     type-table.
   - Errori del decodificatore a metà flusso (un conteggio dei byte di bytecode di una
     funzione troppo piccolo per la sequenza di istruzioni codificata).

Quando il validatore rileva più difetti, la diagnostica viene
renderizzata come elenco numerato — dettaglio forense completo anziché un
riepilogo con il solo conteggio.

Usa il livello validato ogni volta che il bytecode proviene da qualsiasi fonte diversa
dal compilatore in questo processo: archivi caricati da disco,
moduli scaricati da un registro cog, file passati da riga di
comando, bytecode caricato dalla rete o moduli condivisi via IPC. Il costo è
`O(N)` sui byte totali (hash) + `O(M)` sul numero di istruzioni, pagato
una sola volta al caricamento. L'esecuzione controlla ogni operando rispetto alla funzione
attiva.

### Difese al livello di codifica {#encoding-layer-defenses}

Il caricamento validato in quattro passate descritto sopra opera su byte già
decodificati. Ulteriori difese risiedono un livello più in basso — nel decodificatore
di byte e nel lettore di archivi stessi:

#### Interi a lunghezza variabile a larghezza piena {#full-width-variable-length-integers}

Un intero VBC senza segno utilizza fino a dieci byte. Ciascuno dei primi nove
contribuisce con sette bit di payload. Se è presente un decimo byte, i suoi unici
valori legali sono `0x00` e `0x01`. Un payload maggiore supererebbe i 64
bit e un bit di continuazione richiederebbe un undicesimo byte. Nove
byte `0xff` seguiti da `0x01` codificano `u64::MAX`. Gli stessi byte
codificano `i64::MIN` quando l'istruzione richiede un intero con segno ZigZag.

L'archivio e l'interprete impongono questa regola di larghezza. I valori brevi possono
comunque avere codifiche più lunghe (ad esempio, sia `00` sia `80 00` decodificano
a zero). I sistemi che necessitano di una rappresentazione univoca in byte dovrebbero usare
la forma più corta del codificatore.

#### Protezioni contro allocazioni di dimensioni ostili {#hostile-size-allocation-guards}

I gestori di dispatch dell'interprete che costruiscono un `Layout` di allocazione
dagli operandi del bytecode (`CbgrAlloc` in `ffi_extended.rs`; `GpuAlloc`,
`MallocManaged`, `GpuMemAlloc`, `Free` in `gpu.rs`) gestiscono dimensioni
ostili vicine a `isize::MAX` senza andare in panic né degradare silenziosamente a
un layout più piccolo:

- **I percorsi di allocazione** restituiscono un puntatore nullo in caso di fallimento del layout (il
  contratto standard di fallimento dell'allocazione).
- **I percorsi di deallocazione** rifiutano di chiamare `dealloc` con un layout non
  corrispondente, ripiegando in modo sicuro qualora la ricostruzione del layout fallisca.

#### Limiti all'amplificazione di memoria degli archivi {#archive-memory-amplification-bounds}

Un archivio `.vbca` compilato su disco è una directory di voci di modulo;
l'header reca `module_count`, e ogni voce dell'indice dichiara
`name_len`, `dep_count` e `data_size`. Senza limiti, queste
dimensioni controllate da un attaccante potrebbero trasformare un header ostile di 32 byte in una
richiesta di allocazione multi-terabyte prima ancora che il payload venga letto.

[`verum cog precompile`](/it/docs/reference/cli-commands#verum-cog-precompile)
produce archivi `.vbca` compilati.
[`verum package publish`](/it/docs/tooling/cog-packages#source-archive)
invia tarball sorgente compressi utilizzando un formato di pubblicazione separato.

Il deserializzatore impone limiti superiori architetturali **prima di qualsiasi
allocazione** (`crates/verum_vbc/src/archive.rs`):

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — gli archivi che superano questo
  numero di moduli, incluso un header che dichiara `u32::MAX`, vengono rifiutati
  al controllo dell'header.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — i nomi dei moduli sono
  percorsi separati da punti; 16 KB contengono circa 1 000 segmenti.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — rifiuta conteggi di dipendenze
  per modulo non plausibili.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — il bytecode di un singolo modulo
  oltre 1 GB viene rifiutato.

Ciascun errore di rifiuto nomina il campo responsabile per un triage immediato.

#### Limiti all'amplificazione di memoria delle tabelle dei moduli {#module-table-memory-amplification-bounds}

Il deserializzatore per modulo impone la stessa classe di difese un
livello più in basso (`crates/verum_vbc/src/deserialize.rs`): l'header di un modulo
dichiara quattro campi `*_count` — `type_table_count`,
`function_table_count`, `constant_pool_count` e
`specialization_table_count` — ciascuno limitato a **`1 048 576`**
(`MAX_*_ENTRIES = 1 << 20`) prima che venga allocato qualsiasi buffer di tabella.
Le violazioni restituiscono un errore tipizzato `TableTooLarge { field, count, max }`.

#### Limiti all'amplificazione di memoria a livello di descrittore {#descriptor-level-memory-amplification-bounds}

Ciascun descrittore di tipo, funzione e specializzazione trasporta
conteggi codificati in varint che vengono limitati prima che venga allocata qualsiasi
collezione per descrittore:

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — corrisponde al
  limite di ricorsione del front-end.
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

I conteggi annidati per parametro, per variante e per type-ref applicano
limiti più stringenti:

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — vincoli di protocollo
  su un parametro di tipo (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — campi record
  per variante (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — arità dell'istanziazione
  generica (`MyType<Int, Text, …>`).
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — numero di parametri nella
  firma di un tipo funzione.
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — elenco dei contesti di un
  tipo funzione (`using [Logger, Database, …]`).

#### Limiti alle sezioni di bytecode {#bytecode-section-bounds}

Le sezioni di bytecode compresse limitano `uncompressed_size` prima
dell'allocazione per la decompressione:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — rifiuta header con lunghezza
  gonfiata prima di riservare i buffer di decompressione.

Le sezioni di bytecode di dimensione zero vengono rifiutate all'ingresso e l'aritmetica
degli offset di sezione utilizza ovunque l'addizione controllata.

### Superficie di implementazione (Rust) {#implementation-surface-rust}

Il confine di fiducia è esposto nel crate `verum_vbc` come coppie
tollerante/validato (`deserialize_module` / `deserialize_module_validated` e
`Interpreter::try_new` / `try_new_validated`), mentre
`VbcArchive::load_module` chiama incondizionatamente
`deserialize_archive_member_validated`. Il fallimento della validazione emerge come
`InterpreterError::ValidationFailed { module_name, reason }`, dove
`reason` trasporta l'elenco renderizzato dei difetti.

### Validazione in fase di generazione del codice {#codegen-time-validation}

Oltre alla validazione al momento del caricamento, la pipeline di generazione del codice esegue lo stesso
validatore strutturale su ogni modulo appena costruito prima di
restituirlo al chiamante. Il gate è `CodegenConfig.validate`,
impostato per impostazione predefinita a `true` affinché le build di produzione dispongano sempre della rete di sicurezza:

| Campo | Predefinito | Cosa fa |
|-------|-------------|---------|
| `validate` | `true` | Dopo che `build_module()` costruisce il `VbcModule` finale dallo stato accumulato della generazione del codice, `finalize_module` chiama `validate::validate_module(&module)` (modalità strict). I fallimenti del validatore emergono come `CodegenError::internal` con il nome del modulo e la diagnostica sottostante incorporata nel messaggio. |

Disattiva tramite `config.validate = false` solo quando il chiamante ha
già validato a monte (ad esempio, una ricompilazione incrementale che
riutilizza un modulo precedentemente validato). Il validatore viene eseguito in
`O(module-size)`.

## Interprete {#interpreter}

L'interprete di bytecode (`verum_vbc::interpreter`) effettua il dispatch tramite una
tabella suddivisa in **89 file gestori** sotto
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` (75
file di primo livello incluso `mod.rs`, più 14 annidati tra
`arith_extended/`, `extended/`, `memory_collections/`, `scalar_leaf/`
e `scalar_run/`), raggruppati per famiglia:

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / controlli di livello e
  `CbgrExtended` (`0x78`).
- `cubical.rs` — sotto-op `0xDE` (cancellati nella generazione del codice AOT; eseguiti
  direttamente nell'interprete / REPL).
- `time_extended.rs`, `sys_extended.rs`, `mach_extended.rs`,
  `sync_extended.rs` — sotto-opcode `0xF0–0xF3` per temporizzazione, SO/runtime, Mach VM e
  sincronizzazione.
- `tensor_extended.rs` — sotto-opcode tensoriali unificati `0xFC`
  (`TensorSubOpcode` e `TensorExtSubOpcode`).
- `ml_extended.rs` — sotto-opcode ML `0xFD`.
- `gpu.rs` — dispatch GPU `0xF8–0xFB` (eseguito tramite un simulatore
  CPU nell'interprete).
- `method_dispatch.rs` + `object_dispatch.rs` — risoluzione dei metodi di
  protocollo e di oggetto.
- `async_nursery.rs` + `async_runtime.rs` — concorrenza strutturata `0xA0–0xAF`.
- `context.rs` + `ctx_runtime.rs` — stack delle capability e dei
  contesti `0xB0–0xB7`.
- `meta.rs` — reflection e quoting a tempo di compilazione `0xB8–0xBB`.
- I restanti gestori per famiglia coprono l'aritmetica intera/float/generica,
  le operazioni bitwise, i confronti, il flusso di controllo, le chiamate, la
  copia/ritenzione tipizzata, le collezioni (`list_storage.rs`, `deque_storage.rs`,
  `text_storage.rs`), gli iteratori, i generatori, le eccezioni, i bridge runtime
  per file/rete/processi/stdio/env/path e SIMD.

Lo stato di esecuzione risiede in `interpreter::state` — un file dei registri, uno
stack delle chiamate, l'heap CBGR e lo stack dei contesti.

## Lowering AOT {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` esamina VBC ed emette LLVM IR
equivalente. Il lowering CBGR consapevole dei livelli mappa `verum_vbc::types::CbgrTier`
(`Tier0` / `Tier1` / `Tier2`) su `RefTier` (`Tier0` / `Tier1` / `Tier2`)
in base all'opcode del riferimento (`Ref` vs `RefChecked` vs `RefUnsafe`).
Gli opcode cubici vengono abbassati a identità / passthrough (cancellazione delle prove).

I binding delle chiamate ad array mantengono l'accesso generico agli elementi finché l'archiviazione
fisica non è stabilita. Il lowering LLVM deriva tale archiviazione dal
produttore eseguibile selezionato, non dalla forma dichiarata dell'array né dal
flag del corpo sorgente. La sua analisi limitata distingue i risultati list e packed
e rifiuta i casi di parametri o flusso di controllo non supportati; vedi
[archiviazione dei risultati delle chiamate ad array](/it/docs/architecture/codegen#storage-of-array-call-results).

## Lowering GPU {#gpu-lowering}

Le funzioni `@device(gpu)` passano attraverso `verum_codegen::mlir` anziché
LLVM — le operazioni `TensorExtended` (`0xFC`) come
`BatchMatmul`, `Conv` e `FlashAttention` vengono abbassate tramite
`verum.tensor` → `linalg` → dialetto `gpu` → PTX / HSACO / SPIR-V /
Metal. Vedi **[codegen → backend MLIR](/it/docs/architecture/codegen#mlir-backend)**.

## Codice con prove (proof-carrying code) {#proof-carrying-code}

Quando `@verify(certified)` è impostato, VBC include certificati di prova:

```
certificate:
  obligation:   hash dell'obbligo SMT
  proof_term:   prova serializzata (dimensione variabile)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    identità della build
```

I consumatori a valle possono fidarsi del certificato e saltare la verifica,
ricontrollare la prova offline tramite `verum_proof`, oppure rieseguire la verifica con una
nuova esecuzione del risolutore.

## Ispezione {#inspection}

Genera un dump VBC leggibile dall'uomo come parte di una build:

```bash
verum build --emit-vbc
```

Il dump viene scritto accanto al file di input come `<input>.vbc.txt`
(`input.with_extension("vbc.txt")`). Per la ripartizione per fase, aggiungi
`--timings`.

## Vedi anche {#see-also}

- **[Pipeline di compilazione](/it/docs/architecture/compilation-pipeline)**
  — VBC viene emesso nella Fase 5.
- **[Codegen](/it/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Livelli di runtime](/it/docs/architecture/runtime-tiers)** — interpretazione
  Livello 0 vs AOT Livello 1.
- **[Interni di CBGR](/it/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — gli opcode 0x70–0x77 (e 0x7A–0x7D per riferimenti tipizzati) in dettaglio.
