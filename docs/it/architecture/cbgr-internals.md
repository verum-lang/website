---
sidebar_position: 5
title: "Dettagli interni di CBGR"
description: "Documentazione Verum: dettagli interni di CBGR."
locale: "it"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "57fbb3b370d8b80d"
slug: "/it/docs/architecture/cbgr-internals"
---

# Dettagli interni di CBGR {#cbgr-internals}

Questa pagina descrive il layout a runtime, la sequenza di verifica e le
analisi di promozione a tempo di compilazione alla base dei riferimenti
generazionali basati su capability (CBGR). Per il modello rivolto all'utente,
vedere [Linguaggio → CBGR](/it/docs/language/cbgr).

## Avvio rapido {#quick-start}

Passa un borrow condiviso gestito (`&SlotCounter`) e un borrow mutabile (`&mut SlotCounter`) attraverso i confini di funzione per osservare direttamente la semantica dei riferimenti CBGR:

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

## Strutture dati {#data-structures}

### AllocationHeader {#allocationheader}

32 byte, anteposti immediatamente prima di ogni payload sull'heap tracciato
da CBGR, allineati a 32 byte (**metà di una linea di cache da 64 byte** su
x86_64 e aarch64). Sia l'interprete di Livello 0 sia il runtime AOT di
Livello 1 condividono questo singolo layout canonico, dichiarato in
`core/mem/header.vr` e fissato dalle costanti di offset
`ALLOCATION_HEADER_*` in `crates/verum_common/src/layout.rs`.

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // Offset  0 (4 B) — dimensione del payload in byte (escluso l'header)
    alignment: UInt16,       // Offset  4 (2 B) — allineamento richiesto dall'utente (validato ≤ 4096)
    base_offset: UInt16,     // Offset  6 (2 B) — indirizzo header − base malloc (margine iniziale)
    generation: UInt32,      // Offset  8 (4 B) — contatore di generazione CBGR (atomico)
    epoch_and_caps: UInt32,  // Offset 12 (4 B) — compattato: epoca (16 bit bassi) + capability (16 bit alti)
    type_id: UInt32,         // Offset 16 (4 B) — identificatore di tipo a runtime
    flags: UInt32,           // Offset 20 (4 B) — flag di stato dell'allocazione
    ref_count: UInt32,       // Offset 24 (4 B) — contatore di riferimenti atomico (inizia a 1)
    total: UInt32,           // Offset 28 (4 B) — estensione malloc completa (margine iniziale + 32 + dimensione utente)
};
```

`generation` (offset 8) ed `epoch_and_caps` (offset 12) sono adiacenti su
un confine di 8 byte, così `load_generation_epoch_combined()` può leggerli
entrambi in un'unica load atomica `Acquire` a 64 bit sul percorso critico.
La deallocazione e la revoca aggiornano l'header con ordinamento
`Release`/`AcqRel`, garantendo la visibilità ai lettori senza una barriera
completa aggiuntiva.

### ThinRef\<T\> {#thinref}

16 byte (entra in due registri a 64 bit). Usato per `T` con dimensione
nota al Livello 0 (`&T`) e al Livello 1 (`&checked T`); il Livello 2
(`&unsafe T`) viene abbassato a un puntatore grezzo a 8 byte.

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // Offset  0 (8 B) — puntatore al payload utente (header a ptr - 32)
    generation: UInt32,      // Offset  8 (4 B) — contatore di generazione atteso
    epoch_and_caps: UInt32,  // Offset 12 (4 B) — capability (bit 0–15) + epoca (bit 16–31)
};
```

### FatRef\<T\> {#fatref}

32 byte (metà di una linea di cache da 64 byte). Usato quando `T` non ha
dimensione fissa (slice, oggetti protocollo `dyn`) oppure per viste su
sottoslice che trasportano un offset in byte dall'allocazione base.

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // Offset  0 (8 B) — puntatore al payload utente
    generation: UInt32,        // Offset  8 (4 B) — contatore di generazione atteso
    epoch_and_caps: UInt32,    // Offset 12 (4 B) — capability (bit 0–15) + epoca (bit 16–31)
    metadata: Int,             // Offset 16 (8 B) — lunghezza della slice o puntatore alla vtable dyn
    offset_from_base: UInt32,  // Offset 24 (4 B) — offset in byte dall'allocazione base (per sottoslice)
    reserved: UInt32,          // Offset 28 (4 B) — formato di archiviazione della slice (0 = slot di valori, 1/2/4/8 = interi impacchettati, 0x84/0x88 = float impacchettati)
};
```

## Sequenza di verifica {#check-sequence}

Poiché il payload utente inizia 32 byte dopo `AllocationHeader`
(`HEADER_SIZE = 32`) e `generation` si trova all'offset `+8` dentro
l'header, `header.generation` risiede all'indirizzo **`user_ptr - 24`**
(`-32 + 8`).

```verum
// Controllo concettuale sul percorso rapido corrispondente a core/mem/header.vr
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

Su x86_64, il percorso rapido di controllo della generazione si abbassa a:

```asm
    mov    rax, [rdi]                 ; carica r.ptr (payload utente, 32 byte dopo AllocationHeader)
    mov    ecx, [rax - 24]            ; carica header.generation (offset +8 dentro l'header da 32 byte)
    cmp    ecx, [rdi + 8]             ; confronta con r.generation
    jne    .uaf_handler
    ret
```

Il percorso rapido di validazione CBGR punta a un **budget di progetto
`< 15 ns`** per dereferenziazione di Livello 0 (e `0 ns` di sovraccarico
di verifica per Livello 1 `&checked T` e Livello 2 `&unsafe T` in AOT).

## Allocatore {#allocator}

Lo strato di memoria della libreria standard (`core/mem/segment.vr`,
`core/mem/size_class.vr`, `core/mem/allocator.vr`) segue un design a heap
segmentato in stile Mimalloc:

- **Segmento** (`MemSegment`): regione di memoria virtuale da 32 MiB
  divisa in slice da 64 KiB, con commit pigro (lazy).
- **Pagina**: pagina slab da 64 KiB all'interno di un segmento; ogni
  pagina serve una sola classe di dimensione.
- **Classi di dimensione** (`core/mem/size_class.vr`): 73 classi
  (`BIN_COUNT = 73`) spaziate a intervalli di circa ~12.5% da 8 byte fino
  a 5 MiB, con la classe 73 dedicata alle allocazioni dirette enormi.
- **Heap locale per thread** (`AllocatorLocalHeap`): cache thread-local
  per allocazione su percorso rapido senza lock e svuotamento delle
  liberazioni remote.

Liberazione di un oggetto:
1. Revoca atomicamente `header.generation` (incrementandola e gestendo
   il wraparound tramite avanzamento dell'epoca).
2. Coordina il ritiro tramite `core/mem/hazard.vr`:
   - `Heap<T>.drop` controlla il predicato sul percorso rapido
     `hazard_domain_active()` (`TABLE != 0`). Quando nessun thread ha
     pubblicato un hazard pointer, esegue direttamente
     `@intrinsic("heap_slot_drop", self.ptr)` e `cbgr_dealloc`; quando il
     dominio è attivo, delega a `retire_cbgr_with_drop(ptr, drop_fn)`,
     che revoca la generazione (`cbgr_invalidate`, `SeqCst`) e differisce
     sia la distruzione del payload sia la deallocazione fisica finché
     qualunque `HazardGuard` / `ThinRefGuard<T>` attivo protegge `ptr`.
   - `cbgr_dealloc` instrada attraverso `retire_cbgr_raw(ptr)`, che sul
     percorso rapido chiama direttamente `cbgr_deallocate` quando nessun
     dominio hazard è attivo, e altrimenti revoca la generazione
     (`cbgr_invalidate`) e differisce la deallocazione fisica finché
     `ptr` è protetto da hazard.
   - Se l'allocazione di un `RetiredNode` fallisce per OOM mentre `ptr` è
     protetto, sia `retire_cbgr_raw` sia `retire_cbgr_with_drop` mantengono
     l'allocazione revocata e non reclamata invece di effettuare unwind fuori
     da `Drop` o liberare un blocco protetto.

Il dominio hazard globale di processo (`GLOBAL_HAZARD_DOMAIN` /
`HazardDomain`) mantiene fino a `MAX_THREADS = 256` righe per thread
allineate alla linea di cache, ciascuna con `HAZARD_POINTERS_PER_THREAD = 8`
slot di puntatori atomici, oltre a una lista di ritiro lock-free
scansionata a batch alla soglia `RETIRED_THRESHOLD = 64` (oppure su
richiesta tramite `force_reclaim_all()` e `cleanup_thread_hazards()`). Un
lettore può pubblicare esplicitamente un'allocazione CBGR tramite
`acquire_hazard`, ricontrollare la sua sorgente e trattenere il guard
`affine` `HazardGuard` (`ptr`, `is_protecting`, `release`,
`release_in_place`, `Drop`) fino all'ultimo accesso; un proprietario che
rimuove un'allocazione dalla pubblicazione condivisa la passa a
`retire_hazard(ptr, size)`. I lettori protetti e il proprietario che
ritira l'allocazione devono partecipare a questo protocollo.

La dereferenziazione verificata tramite `ThinRef<T>.try_deref` e
`deref_thin` pubblica un hazard pointer `SeqCst` prima di eseguire la
validazione completa di generazione ed epoca su tutti i livelli di
esecuzione (incluso AOT) e restituisce un `ThinRefGuard<T>` `affine` con
ambito delimitato (`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` e
`Drop`). L'eliminazione di `ThinRefGuard<T>` chiama
`HazardGuard.release_in_place()`, che azzera lo slot hazard (`SeqCst`) ed
esegue `force_reclaim_all()` ogniqualvolta `RETIRED_COUNT != 0`, in modo
che la distruzione differita del payload e il rilascio fisico vengano
reclamati deterministicamente al rilascio dell'ultimo guard protettivo,
mentre i prestiti derivati restano staticamente vincolati all'ambito del
guard.

## Wraparound della generazione {#generation-wraparound}

Le generazioni sono a 32 bit (`GEN_INITIAL = 1` fino a
`GEN_MAX = 0xFFFF_FFFE`, riservando `0` per `GEN_UNALLOCATED`), quindi
possono andare in wrap dopo circa ~4,29 miliardi di allocazioni sullo
stesso slot.

**Soluzione**: epoche a 16 bit (`UInt16`), memorizzate nei 16 bit bassi di
`AllocationHeader.epoch_and_caps` (offset 12) e rispecchiate nei 16 bit
alti di `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`. Quando
`AllocationHeader.increment_generation` raggiunge `GEN_MAX`, esegue:

1. Incrementa atomicamente l'epoca a 16 bit tramite un ciclo CAS su
   `epoch_and_caps` (preservando la maschera di capability nei 16 bit
   alti e andando in panic su overflow di `UInt16` a `0xFFFF` invece di
   andare in wrap silenziosamente e creare aliasing ABA).
2. Reimposta `generation` a `GEN_INITIAL` tramite CAS.
3. Notifica il gestore globale delle epoche
   (`core.mem.epoch.notify_generation_wraparound` in `core/mem/epoch.vr`).

Qualunque riferimento stantio che trasporta l'epoca precedente fallisce la
validazione alla successiva dereferenziazione, anche se il contatore di
generazione a 32 bit raggiunge nuovamente lo stesso valore.

## Bit di capability {#capability-bits}

Gli 8 bit bassi del campo `capabilities` a 16 bit (16 bit alti di
`AllocationHeader.epoch_and_caps`, 16 bit bassi di
`ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`) codificano un insieme
di capability di memoria a attenuazione monotonica (`MemCapability` in
`core/mem/capability.vr`):

| Bit | Nome | Significato |
|-----|------|-------------|
| 0 | `CAP_READ` | lettura consentita (sempre impostato per un riferimento attivo) |
| 1 | `CAP_WRITE` | scrittura consentita |
| 2 | `CAP_EXECUTE` | il target è invocabile (puntatori a funzione) |
| 3 | `CAP_DELEGATE` | il riferimento può creare sotto-riferimenti |
| 4 | `CAP_REVOKE` | il detentore può revocare le copie in circolazione |
| 5 | `CAP_BORROWED` | è un prestito, non un proprietario |
| 6 | `CAP_MUTABLE` | semantica `&mut` (accesso esclusivo) |
| 7 | `CAP_NO_ESCAPE` | suggerimento di ottimizzazione: non può sfuggire dalla funzione |

**Attenuazione monotonica**: le capability possono solo essere *rimosse*
man mano che un riferimento viene passato — una trasformazione
`Database.readonly()` azzera `CAP_WRITE` una volta e il risultato non può
mai più riacquisirla. Il compilatore impone questa regola a ogni punto di
conversione, e l'attenuazione dell'header a runtime
(`AllocationHeader.attenuate_capabilities`) applica una maschera `fetch_and`
atomica così che thread concorrenti non possano ripristinare bit rimossi.

Un dispatch protetto in scrittura controlla il bit richiesto:

```verum
assert(has_capability(caps, CAP_WRITE));
```

Il controllo si abbassa a un singolo AND bit a bit e a un salto
condizionale.

## Suite di analisi a tempo di compilazione {#compile-time-analysis-suite}

Le decisioni di livello che consentono al compilatore di emettere
`&checked T` invece del Livello 0 predefinito `&T` provengono da una serie
di analisi in `verum_cbgr`:

| Modulo | Ruolo |
|--------|-------|
| `tier_analysis.rs`          | API unificata — compone i risultati sottostanti in decisioni di livello per riferimento |
| `escape_analysis.rs`        | dataflow in avanti; quattro stati: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | raffina `Escapes` con dati di provenienza per le decisioni SBGL |
| `ownership_analysis.rs`     | traccia move/borrow/consume per ciascun riferimento |
| `concurrency_analysis.rs`   | rilevamento di data race guidato da `Send`/`Sync` |
| `lifetime_analysis.rs`      | borrow checking classico |
| `nll_analysis.rs`           | lifetime non lessicali (inferenza di regioni a grana fine) |
| `polonius_analysis.rs`      | tracciamento delle origini in stile Polonius per i casi complessi |
| `dominance_analysis.rs`     | promozione basata sui dominatori |
| `points_to_analysis.rs`     | grafo points-to in stile Andersen |
| `smt_alias_verification.rs` | dimostrazioni di aliasing basate su SMT quando le altre analisi non sono conclusive |

La pipeline fa attraversare ai riferimenti ciascuna analisi, producendo un
`TierAnalysisResult` che registra le decisioni per ogni `RefId` insieme
alle statistiche usate per il report di distribuzione dei livelli
dell'ottimizzatore.

### Regola di promozione {#promotion-rule}

Solo i riferimenti classificati come `NoEscape` sono idonei alla
promozione SBGL (stack-backed generation-less). `MayEscape` ed `Escapes`
restano al Livello 0. Quando le analisi puramente sintattiche non sono
conclusive, `smt_alias_verification.rs` chiede al risolutore SMT se due
riferimenti possano essere alias — qualunque esito inferiore a una
dimostrazione di non-aliasing ricade al Livello 0.

## Budget di latenza {#latency-budgets}

CBGR è progettato attorno a budget rigorosi di latenza e memoria rivolti
all'utente:

| Operazione | Budget di progetto | Note |
|------------|--------------------|------|
| Controllo deref Livello 0 `&T` | `< 15 ns` | Singola load-compare-branch rispetto a `header.generation` a `[ptr - 24]` (o load combinata a 64 bit di `generation` + `epoch_and_caps`). |
| Deref Livello 1 `&checked T` | `0 ns` di sovraccarico di verifica | Load diretta dopo la promozione a tempo di compilazione per escape/dominanza. |
| Deref Livello 2 `&unsafe T` | `0 ns` di sovraccarico di verifica | Load diretta da puntatore grezzo a 8 byte dentro `unsafe`. |
| Sovraccarico di memoria | obiettivo `< 5%` | `AllocationHeader` da 32 byte (mezza linea di cache) + `ThinRef<T>` da 16 byte. |
| Percorso rapido allocazione / liberazione | Lock-free per thread | Servito dalle pagine da 64 KiB di `AllocatorLocalHeap` con incremento atomico di `generation` alla liberazione. |

## Opcode VBC dei livelli {#vbc-tier-opcodes}

Ogni livello è un'istruzione VBC distinta, così che la decisione di
livello sia visibile fino al bytecode — sia l'interprete di Livello 0 sia
la pipeline di abbassamento AOT di Livello 1 leggono gli stessi opcode:

| Opcode | Mnemonico | Significato |
|--------|-----------|-------------|
| 0x70 | `Ref`           | Prestito immutabile di Livello 0 |
| 0x71 | `RefMut`        | Prestito mutabile di Livello 0 |
| 0x72 | `Deref`         | Dereferenziazione con validazione CBGR |
| 0x73 | `DerefMut`      | Dereferenziazione mutabile con validazione |
| 0x74 | `ChkRef`        | Controllo di validazione esplicito (guard) |
| 0x75 | `RefChecked`    | Livello 1 — dimostrato sicuro dal compilatore, `0 ns` di sovraccarico di verifica in AOT |
| 0x76 | `RefUnsafe`     | Livello 2 — unsafe, `0 ns` di sovraccarico di verifica in AOT |
| 0x77 | `DropRef`       | Rilascio di un riferimento (solo contabilità) |
| 0x7A | `RefLocal`      | Riferimento tipizzato a scalare locale sullo stack (indirizzo alloca in AOT) |
| 0x7B | `RefObj`        | Riferimento tipizzato a oggetto su heap (passthrough del puntatore in AOT) |
| 0x7C | `RefCheckedMut` | Riferimento mutabile di Livello 1 |
| 0x7D | `RefUnsafeMut`  | Riferimento mutabile di Livello 2 |

### Comportamento dei livelli nelle modalità di esecuzione {#tier-behaviour-across-execution-modes}

| Modalità                | Deref Livello 0 | Deref Livello 1 | Deref Livello 2 |
|-------------------------|-----------------|-----------------|-----------------|
| Interprete di Livello 0 | controllo completo | controllo completo (sicurezza prima di tutto) | controllo completo (sicurezza prima di tutto) |
| AOT di Livello 1 (LLVM, debug)   | controllo completo | load diretta | load diretta |
| AOT di Livello 1 (LLVM, release) | controllo completo, eliso dove l'analisi di escape dimostra la sicurezza | load diretta | load diretta |

L'interprete valida intenzionalmente *ogni* dereferenziazione a prescindere
dal livello — è l'esecutore sicuro per impostazione predefinita. I
livelli 1 e 2 offrono il vantaggio dell'elisione dei controlli a `0 ns`
sotto LLVM AOT di Livello 1, dove il controllo viene eliminato staticamente
per dimostrazione. L'esecuzione in produzione utilizza questi due livelli
(interprete VBC di Livello 0 e LLVM AOT di Livello 1, con MLIR AOT per i
kernel GPU); punti di ingresso JIT sperimentali esistono in
`verum_compiler` e `verum_codegen::mlir::jit` per lo sviluppo interattivo,
non come livello di produzione.

### Abbassamento MLIR {#mlir-lowering}

Il dialetto MLIR `verum` rispecchia le operazioni CBGR di VBC (`crates/verum_codegen/src/mlir/dialect/cbgr.rs`):

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

Nell'abbassamento LLVM (`crates/verum_codegen/src/llvm/vbc_lowering.rs`), ciascun
`verum_vbc::types::CbgrTier` corrisponde al relativo `RefTier`:

- `CbgrTier::Tier0` (`RefTier::Tier0`) — riferimento gestito; emette la
  validazione completa rispetto al contratto dell'header `core/mem`.
- `CbgrTier::Tier1` (`RefTier::Tier1`) — `&checked T` dimostrato dal
  compilatore; si abbassa a una load diretta senza controllo di generazione.
- `CbgrTier::Tier2` (`RefTier::Tier2`) — `&unsafe T` dimostrato dal
  programmatore; si abbassa a una load raw non controllata.

## Thread e concorrenza {#threads-and-concurrency}

CBGR è progettato per essere lock-free sul percorso rapido:

- L'heap locale per thread evita la contesa.
- Le generazioni sono load atomiche (nessuna barriera necessaria su
  x86_64 TSO).
- Gli hazard pointer (`core/mem/hazard.vr`) proteggono i lettori
  concorrenti dal recupero prematuro.

Sulle architetture a ordinamento debole (aarch64), l'ordinamento `Acquire`
in dereferenziazione e `Release`/`AcqRel` in liberazione e revoca
forniscono la visibilità cross-thread richiesta.

## Parametri di configurazione delle analisi {#analysis-configuration-knobs}

CBGR espone una superficie di configurazione uniforme su ogni passo di
analisi statica. **Ogni controllo elencato di seguito è rispettato dal
codice consumatore** e verificato da uno unit test all'interno del
rispettivo modulo analizzatore — il contratto rivolto all'utente è
«imposta il campo, osserva la differenza».

Le configurazioni condividono una forma uniforme:

* Ogni `*Config` contiene valori predefiniti adatti alla produzione.
* Quando la stessa configurazione ha più impostazioni (aggressiva vs
  conservativa vs disabilitata), costruttori factory le espongono.
* Quando esiste una struct di risultato, essa rispecchia i booleani di
  configurazione tramite accessor `*()`, così che i costruttori di
  diagnostica non debbano rileggere lo stato interno dell'analizzatore.
* I campi soglia in stile `min_confidence` filtrano ogni classe di avvisi
  in modo identico (un solo passo di filtro per rilevatore, applicato
  centralmente).
* I campi limite `max_*` con valore predefinito `0` significano
  «illimitato»; qualunque valore positivo limita il costo dell'analisi al
  prezzo di poter omettere elementi nella coda troncata (documentato
  inline nel sorgente dell'analizzatore).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Campo                  | Predefinito | Cosa controlla                                         |
|------------------------|-------------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`      | Fase 1 (creazione del lifetime per riferimento). Quando è `false`, l'analizzatore salta interamente la Fase 1; le fasi successive vedono una mappa `ref_lifetimes` vuota. Usato dagli embedder che importano gli ID di lifetime da un IR a monte. |
| `check_outlives`       | `true`      | Fase 4 (risoluzione dei vincoli). Quando è `false`, il vettore dei vincoli viene comunque esposto (i chiamanti che guidano il proprio risolutore lo consumano) ma `violations` rimane vuoto e `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true`      | Esposto tramite `LifetimeAnalysisResult.detailed_diagnostics()`. I costruttori di diagnostica lo consultano per scegliere tra resa dettagliata (dettaglio su span / regione / catena) e compatta (riepilogo su una riga). |
| `max_iterations`       | `1000`      | Limite superiore per il ciclo a punto fisso di liveness. Impedisce che CFG patologici consumino un tempo di analisi illimitato. |

### `NllConfig` {#nllconfig}

| Campo                  | Predefinito | Cosa controlla                                         |
|------------------------|-------------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`      | Esposto tramite `NllAnalysisResult.two_phase_borrows_enabled()`. I costruttori di diagnostica lo consultano quando spiegano il rifiuto di un prestito a fase singola — quando è `false`, il messaggio può suggerire di abilitare il prestito a due fasi come correzione; quando è `true`, il rifiuto è strutturale. |
| `polonius_mode`        | `false`     | Esposto tramite `NllAnalysisResult.polonius_mode()`. Contrassegna il risultato per il consumo successivo da parte del tracciamento delle origini Polonius. |
| `max_iterations`       | `1000`      | Limite superiore per entrambi i cicli a punto fisso di liveness e del risolutore di vincoli. |
| `detailed_diagnostics` | `true`      | Esposto tramite `NllAnalysisResult.detailed_diagnostics()` per la resa dettagliata vs compatta. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Campo                | Predefinito       | Cosa controlla                                      |
|----------------------|-------------------|-----------------------------------------------------|
| `track_stack`        | `false`           | Quando è `false`, le allocazioni `AllocationKind::Stack` vengono escluse dall'analisi (il lifetime sullo stack è strutturale, non in stile heap). |
| `track_temporaries`  | `false`           | Stessa forma di `track_stack` per `AllocationKind::Temporary` (allocazioni risultanti da espressioni). Gli embedder che hanno bisogno di tracciarle attivano l'opzione. |
| `detect_leaks`       | `true`            | Passo di rilevamento dei leak. Quando è `false`, la lista degli avvisi di leak è vuota indipendentemente dallo stato dell'analisi. |
| `min_confidence`     | `0.5`             | Filtra ogni classe di avvisi (double-free, use-after-free, leak) la cui `confidence` sia inferiore alla soglia. |
| `max_blocks`         | `0` (illimitato)  | Limita l'attraversamento dei blocchi CFG in `extract_allocation_sites`. Compromesso: costo di analisi limitato al prezzo di poter omettere allocazioni nella coda troncata. |

### `PoloniusConfig` {#poloniusconfig}

| Campo                  | Predefinito | Cosa controlla                                         |
|------------------------|-------------|--------------------------------------------------------|
| `max_iterations`       | `1000`      | Limite superiore per il ciclo a punto fisso in stile Datalog in `compute_output_facts`. |
| `location_sensitive`   | `true`      | Esposto tramite `PoloniusAnalysisResult.is_location_sensitive()`. I costruttori di diagnostica lo consultano quando spiegano il rifiuto di un prestito — quando è `false`, il messaggio può suggerire di abilitare l'analisi sensibile alla posizione come correzione; quando è `true`, il rifiuto è strutturale. |
| `check_moves`          | `true`      | Esposto tramite `PoloniusAnalysisResult.check_moves_enabled()`. I consumatori a valle che incapsulano l'analizzatore con l'integrazione `MoveTracker` controllano questo flag prima di consultare il tracker — `false` sopprime la classe di errori di spostamento dalla superficie diagnostica. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Campo                    | Predefinito | Cosa controlla                                         |
|--------------------------|-------------|--------------------------------------------------------|
| `enable_interprocedural` | `true`      | Analisi di escape tra funzioni. La disabilitazione ripiega su risultati conservativi per singola funzione. |
| `max_iterations`         | `100`       | Limite superiore per il ciclo a punto fisso interprocedurale. |

### `AbstractionConfig` (astrazione di predicati sensibile al percorso) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Campo                  | Predefinito | Cosa controlla                                         |
|------------------------|-------------|--------------------------------------------------------|
| `max_abstraction_level`| `4`         | Limita il livello di astrazione richiesto da `abstract_predicate`. Più alto → più aggressivo (meno preciso). |
| `path_threshold`       | `50`        | `merge_similar_paths` salta il lavoro quando il conteggio dei percorsi è inferiore a questo valore. |
| Gate di equivalenza SMT | `true`      | Abilita il controllo di equivalenza dei predicati supportato da SMT. Quando è `false`, il merger restituisce la risposta conservativa «non provabilmente equivalente» senza invocare lo strato SMT (il contatore delle statistiche viene comunque incrementato). |
| `use_subsumption`      | `true`      | Controlla simmetricamente le verifiche di sussunzione dei predicati supportate da SMT. Esposto tramite `subsumption_enabled()`. |
| `use_widening`         | `true`      | Interruttore principale su `abstract_level3`. Quando è `false`, il livello 3 ripiega al livello 2 (nessun widening) — preserva la precisione al costo di una convergenza più lenta su cicli profondamente annidati. Esposto tramite `widening_enabled()`. |
| `widening_threshold`   | `3`         | Quando il widening è abilitato: applica il widening dopo questo numero di iterazioni sullo stesso hash di predicato. |
| `max_cache_size`       | `10000`     | Limita le cache di astrazione / equivalenza / sussunzione per contenere la crescita della memoria nelle esecuzioni lunghe. |
| `incremental_merging`  | `true`      | Esposto tramite `incremental_merging_enabled()`. Gli enumeratori esterni che producono liste di percorsi lo consultano per decidere se incorporare i percorsi nel merger man mano che vengono prodotti (incrementale) oppure accumulare l'intera lista e unire una volta alla fine. |

### `PromotionConfig` {#promotionconfig}

| Campo                  | Predefinito | Cosa controlla                                         |
|------------------------|-------------|--------------------------------------------------------|
| `enable_promotion`     | `true`      | Interruttore principale. Quando è `false`, ogni riferimento ricade in `KeepManagedConservative` indipendentemente dall'analisi. |
| `extra_conservative`   | `false`     | Aggiunge al verdetto di promozione i controlli di sicurezza su attraversamento async/await + percorsi di eccezione. `aggressive()` lo disattiva; `conservative()` lo attiva. |
| `allow_heap_promotion` | `false`     | Quando è `false` (predefinito), un riferimento con `is_stack_allocated == false` ricade in `KeepManagedConservative` anche quando l'analisi di dominanza + analisi di escape lo approva. È il valore predefinito sicuro — le promozioni radicate su heap richiedono un'analisi di liveness aggiuntiva che l'analizzatore non ha prodotto per quel riferimento. `PromotionConfig::aggressive()` lo imposta a `true`. |
| `confidence_threshold` | `0.95`      | Soglia informativa di confidenza registrata sulla configurazione di promozione. |

Costruttori di comodità:

| Costruttore      | Effetto |
|------------------|---------|
| `default()`      | Abilitato con il valore predefinito sicuro per l'heap (nessuna promozione su heap). |
| `aggressive()`   | Abilitato, consente la promozione su heap, soglia di confidenza più bassa (0.80). |
| `conservative()` | Abilitato con `extra_conservative` attivo e una soglia di confidenza restrittiva (0.99). |
| `disabled()`     | Interruttore principale spento — ogni riferimento resta gestito. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Campo                | Predefinito      | Cosa controlla                                        |
|----------------------|------------------|-------------------------------------------------------|
| `detect_data_races`  | `true`           | Passo di rilevamento delle race. `false` restituisce una lista vuota di avvisi di data race. |
| `detect_deadlocks`   | `true`           | Rilevamento di cicli di lock. `false` restituisce una lista vuota di avvisi di deadlock. |
| `check_thread_safety`| `true`           | Scansione di superficie Send/Sync. |
| `min_confidence`     | `0.5`            | Filtra ogni avviso la cui `confidence` sia inferiore alla soglia. |
| `max_accesses`       | `0` (illimitato) | Limita la lista degli accessi in memoria dell'analizzatore. Raggiunto il limite, `extract_accesses` termina anticipatamente. |

### `EnhancedContextConfig` (analisi sensibile al contesto) {#enhancedcontextconfig-context-sensitive-analysis}

| Campo             | Predefinito | Cosa controlla                                      |
|-------------------|-------------|-----------------------------------------------------|
| `flow_sensitive`  | `false`     | Esposto tramite `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Le analisi a valle che mantengono uno stato per flusso lo consultano per decidere se installare o saltare la mappa di stato di flusso. |
| `adaptive_depth`  | `false`     | Quando è `true`, `with_config` installa un `AdaptiveDepthPolicy::new(default_depth, max_depth)` così lo slot dipendente entra in gioco. Esposto tramite `adaptive_depth_enabled()`. |
| `compression`     | `false`     | Quando è `true`, `with_config` installa un nuovo `ContextCompressor` se non ne è impostato alcuno; eventuali compressori personalizzati preesistenti vengono preservati. Esposto tramite `compression_enabled()`. |
| `default_depth`   | `3`         | Profondità di analisi predefinita usata quando `adaptive_depth == false`. Esposto tramite `default_depth()`. |
| `max_depth`       | `10`        | Limite superiore rigido sulla profondità del contesto (controllo di sicurezza). Esposto tramite `max_depth()`. |

Il costruttore di comodità `EnhancedContextConfig::all_enabled()` imposta
i tre booleani a `true` e mantiene i valori predefiniti di profondità
(`3` / `10`). Chiamare `with_config(EnhancedContextConfig::all_enabled())`
su un nuovo `ContextSensitiveAnalyzer::new()` produce la stessa forma
effettiva del costruttore `with_all_enhancements()` — `depth_policy` +
compressore vengono installati automaticamente.

### `ParallelConfig` (analisi parallela sensibile al contesto) {#parallelconfig-context-sensitive-parallel-analysis}

| Campo            | Predefinito | Cosa controlla                                         |
|------------------|-------------|--------------------------------------------------------|
| `threshold`      | `10`        | `should_parallelize` restituisce `true` solo quando la dimensione dell'input raggiunge questa soglia. Al di sotto della soglia, `analyze_parallel` viene eseguito sequenzialmente. |
| `max_threads`    | `0` (predefinito di rayon) | Quando `> 0`, `analyze_parallel` installa un `rayon::ThreadPool` dedicato limitato a quel numero di worker per la durata della chiamata. Eventuali errori di creazione del pool ripiegano sul pool globale. |
| `work_stealing`  | `true`      | Impostazione documentata. Lo scheduler sottostante di Rayon è sempre work-stealing; l'accessor `work_stealing_enabled()` esiste per le diagnostiche che espongono l'impostazione dichiarata. |

### `ValueTrackingConfig` (tracciamento dei valori concreti per il raffinamento di escape) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Campo                          | Predefinito | Cosa controlla                                     |
|--------------------------------|-------------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`      | Scritture di valori concreti in `propagate_constant`, il percorso rapido costante dentro `propagate_binop` e il percorso di unione in valore concreto dentro `propagate_phi`. Quando è `false`, non viene registrato alcuno stato concreto; il constant folding a valle non vede nulla. |
| `enable_range_analysis`        | `true`      | Ramo di raffinamento dell'intervallo dentro `propagate_binop`. Quando è `false`, il calcolo dell'intervallo viene saltato interamente. |
| `enable_symbolic_execution`    | `true`      | Scritture dello specchio simbolico in `propagate_constant`, `propagate_binop` e `propagate_phi`. Quando è `false`, non viene costruito alcun `SymbolicValue`. |
| `max_iterations`               | `100`       | Limite di iterazioni della worklist in `track_concrete_values_with_config`. Limita il costo dell'analisi su CFG patologici; una volta superato, la propagazione si arresta con gli stati dei blocchi registrati fino a quel momento (risultato parziale best-effort). |

I tre controlli di dominio sono indipendenti — escludere il tracciamento
delle costanti mantiene attivi il tracciamento simbolico e degli
intervalli (e viceversa), così che i chiamanti possano costruire un profilo
preciso di costo / precisione per singola analisi. La configurazione viene
passata alla costruzione di un `ValuePropagator` o quando si guida
l'analizzatore di escape potenziato; entrambi rispettano la stessa forma
`ValueTrackingConfig` e propagano uniformemente i controlli attraverso la
propria worklist.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Campo                  | Predefinito | Cosa controlla                                      |
|------------------------|-------------|-----------------------------------------------------|
| `file_name`            | `<source>`  | Nome del file sorgente dello span usato nelle diagnostiche renderizzate. |
| `include_tier_reasons` | `true`      | Allega come nota la motivazione del Livello 0 (tipo di escape, stato di dominanza, ecc.). |
| `confidence_threshold` | `0.7`       | Sopprime gli avvisi la cui confidenza sia inferiore alla soglia. |
| `include_help`         | `true`      | Allega il suggerimento canonico di correzione. |
| `include_doc_urls`     | `true`      | Allega l'URL `verum-lang.org/errors/<code>`. |

### Test di collegamento (prova d'effetto) {#wire-up-tests-proof-of-effect}

Ogni controllo elencato sopra ha un corrispondente unit test all'interno
del proprio modulo analizzatore che asserisce l'effetto documentato del
campo:

| Modulo                 | Test di collegamento                                               |
|------------------------|--------------------------------------------------------------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result` (tabella di verità a 8 celle sui tre booleani) |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result` (tabella di verità a 4 celle sui due booleani) |
| `predicate_abstraction`| `config_accessors_mirror_construction_values` (tabella di verità a 16 celle sui quattro booleani, in `tests/predicate_abstraction_integration_tests.rs`) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive`                       |

Eseguire localmente l'inventario con:

```bash
cargo test -p verum_cbgr --lib analysis
```

## Vedi anche {#see-also}

- **[Stdlib → mem](/it/docs/stdlib/mem)** — API rivolta all'utente.
- **[Linguaggio → CBGR](/it/docs/language/cbgr)** — modello del programmatore.
- **[Livelli di esecuzione](/it/docs/architecture/runtime-tiers)** — CBGR tra interprete e AOT.
