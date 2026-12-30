---
sidebar_position: 4
title: mem
description: Riferimenti generazionali basati su capability — Heap, Shared, allocatore, operazioni raw.
status: partial
status_detail: "Il layout CBGR ThinRef/FatRef, le maschere di capability, le arene generazionali, i puntatori hazard, il recupero tramite epoche e le classi di dimensione dell'allocatore dispongono di copertura partial su interprete e nativo in core-tests/mem/*."
locale: "it"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/it/docs/stdlib/mem"
---

# `core.mem` — Gestione della memoria {#core-mem-memory-management}

`core.mem` è il livello di gestione della memoria dell'**Anello 1 (`platform`)** che implementa CBGR (riferimenti generazionali basati su capability), la rappresentazione dei riferimenti a tre livelli (`ThinRef`, `FatRef`), l'attenuazione delle capability, il recupero tramite epoche e puntatori hazard, le bump arena generazionali e lo stack dell'allocatore in stile Mimalloc (`Segment`, 73 classi di dimensione, `LocalHeap` thread-local).

- **Percorso di mount:** `mount core.mem.{...};` (per le riesportazioni dalla radice) oppure sottomoduli espliciti quali `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator` e `core.mem.arena`.
- **Quando usare `core.mem` rispetto a `core.base`:** Il codice applicativo alloca normalmente tramite `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>` e i riferimenti tipizzati di [`core.base`](/it/docs/stdlib/base) (in `core.prelude`). Ricorrere a `core.mem` quando si scrivono allocatori personalizzati, arene con ambito delimitato, lettori lock-free protetti da puntatori hazard, logica di attenuazione delle capability o diagnostica a runtime.

## Scegliere una strategia di allocazione {#choosing-an-allocation-strategy}

| Esigenza | Tipo / Modulo | Ambito e overhead |
|---|---|---|
| Singolo valore posseduto sull'heap | `Heap<T>` (`core.base` / preludio) | Proprietario unico, drop deterministico, tracciato da CBGR |
| Proprietà condivisa tra task | `Shared<T>` / `Weak<T>` (`core.base` / preludio) | Conteggio atomico dei riferimenti + riferimenti deboli per spezzare cicli |
| Allocazioni massive per richiesta/frame liberate insieme | `GenerationalArena` (`core.mem.arena`) | Allocazione bump rapida + `reset()` dell'intera arena |
| Letture concorrenti lock-free con liberazione differita | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Recupero lock-free sicuro senza lock globali |
| Attenuazione dei diritti di lettura/scrittura/delega su puntatori grezzi | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Verifiche esplicite su maschera di bit delle capability |
| Allocazione personalizzata slab / per classi di dimensione | `LocalHeap`, `Segment` (`core.mem.allocator`) | 73 classi di dimensione in stile Mimalloc per i componenti interni del runtime |

## Avvio rapido {#quick-start}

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

## Stato del modulo {#module-status}

Ogni modulo sorgente di `core.mem` contiene nel sorgente una dichiarazione
`@arch_module(..., lifecycle: Lifecycle.Definition)` insieme alla relativa
copertura di conformità sotto `core-tests/mem/`. La tabella seguente registra
il ciclo di vita dichiarato di ciascun sottomodulo e l'attuale copertura di
conformità a runtime tra Livello 0 (`--interp`) e Livello 1 (`--aot`).

| Asse | Simboli | Significato |
|---|---|---|
| **Livello** | `--interp` ✓ / `--aot` ✓ | Entrambi i livelli esercitano la superficie pubblica del modulo; `--interp` è obbligatorio, `--aot` traccia la parità nativa. |
| **Copertura test** | full / partial / none | «Full» richiede suite unitarie, di proprietà, di integrazione e di regressione sotto `core-tests/<x>/<y>/`. |

### Stato per modulo di `core.mem` {#core-mem-per-module-status}

La tabella riflette il ciclo di vita `@arch_module` dichiarato in ciascun file
sorgente più lo stato della copertura dei test in `core-tests/mem/`.

| File | Ciclo di vita | Livello | Test | Note |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/capability/` — bit di capability, maschere e leggi di attenuazione |
| `header.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/header/` — layout `AllocationHeader` da 32 byte e funzioni di accesso a generazione/epoca |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/size_class/` — ricerca delle classi di dimensione, allineamento e dimensionamento dell'intestazione di pagina |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/thin_ref/` — round-trip dei campi del costruttore, `.message()` ed `.eq()` sono coperti sotto l'interprete |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/fat_ref/` — layout dei riferimenti fat da 32 byte e funzioni di accesso ai metadati |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/hazard/` — `hazard_stats()`, `force_reclaim_all()` e `cleanup_thread_hazards()` live superano i test sotto l'interprete |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/epoch/` — la superficie di lettura e scrittura è coperta; l'avanzamento dell'epoca condivide la stessa cella scalare e le stesse operazioni atomiche di `current_epoch` e dell'helper di reset |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/allocator/` — forme statiche e round-trip `cbgr_alloc` live tramite `Heap<T>` / `Shared<T>`; `realloc` cross-boundary, allocatore di contesto e suite AOT complete restano parziali |
| `arena.vr` | Definition | partial | full | `core-tests/mem/arena/` — costanti, costruttori `ArenaConfig` (`default`, `fixed`, `custom`), payload delle varianti `ArenaError`, nonché crescita a chunk, snapshot/restore e ciclo di vita di reset live |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/segment/` — chunk da 32 MiB in stile Mimalloc |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/heap/` — percorso rapido thread-local, `Heap.new` live, varianti `HeapError`, campi `HeapStats`, conversione `From<SegmentError>` e chiavi di codifica dei puntatori basate su entropia OS (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/diagnostics/` — superficie di osservazione in sola lettura |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit/` — eventi di transizione delle capability |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit_ring/` — anello SPMC lock-free |
| `mem_raw.vr` (in `core.intrinsics.runtime`) | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` e primitive raw di caricamento/scrittura — vedere `core-tests/intrinsics/` |
| `mod.vr` (radice del modulo) | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/mod/` — tipi radice del modulo (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), funzioni di accesso al livello di esecuzione e riesportazioni ombrello (incluse `init_encoding_keys` ed `encoding_keys_are_seeded`) tramite `mount core.mem.{Name}` |

I moduli passano a `--interp` ✓ · `--aot` ✓ una volta che le suite unitarie,
di proprietà, di integrazione e di regressione vengono superate su entrambi i livelli.

### Confini di copertura {#coverage-boundaries}

Un controllo mirato sugli iteratori produce risultati corrispondenti tra interprete e codice nativo:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

Ciò non dimostra ogni percorso di adattatore di iteratore o costruttore. I
livelli di riferimento, `Heap<T>`, l'arena e le superfici delle epoche dispongono
di suite di conformità per l'interprete; la copertura nativa deve essere
verificata per la specifica API utilizzata. Vedere la suite di conformità di
ciascun modulo sotto `core-tests/mem/` per il relativo ambito esatto.

## Superficie API file per file {#file-by-file-api-surface}

| File | Contenuto |
|---|---|
| `allocator.vr` | Protocollo `Allocator`, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (metadati CBGR da 32 byte), `MemValidationError` / alias `ValidationError`, bit FLAG_* |
| `thin_ref.vr` | `ThinRef<T>` (16 byte), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 byte) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — tracciamento delle epoche e callback di invalidazione |
| `capability.vr` | `MemCapability` + bit `CAP_*`, helper di contenimento/attenuazione/delegazione/revoca/validazione, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — bump arena a byte con crescita con pinning a chunk e invalidazione generazionale O(1) |
| `segment.vr` | `Segment` — regioni virtuali da 32 MiB, in stile mimalloc |
| `size_class.vr` | Tabella delle classi di dimensione a 73 bin (stile Mimalloc); `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — allocazione thread-local; chiavi di codifica dei puntatori della freelist `init_encoding_keys` / `encoding_keys_are_seeded` |
| `diagnostics.vr` | Superficie di osservazione in sola lettura `MemHeaderView`; `live_allocations` |
| `cap_audit.vr` | Tipo di evento di transizione delle capability `CapEvent` |
| `cap_audit_ring.vr` | Buffer ad anello SPMC lock-free per `CapEvent`; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (in `core.intrinsics.runtime`, non in `core.mem`) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — tutte accettano indirizzi |

---

## Riferimenti — tre livelli {#references-three-tiers}

### `ThinRef<T>` — 16 byte {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // bit 0-15: flag di capability; bit 16-31: epoca
};
```

Usato per `&T` quando `T: Sized`. I campi `generation` ed `epoch_and_caps` vengono
fissati alla creazione del riferimento; il controllo CBGR li confronta con
l'`AllocationHeader` dell'allocazione durante la validazione. La validazione nativa
verifica l'appartenenza a un'allocazione attiva sotto il lock di bucket del registro
delle allocazioni prima di leggere la generazione non nulla, l'epoca e l'intersezione
tra le capability dello snapshot e quelle correnti, prevenendo fault anche dopo che
l'allocatore ha rilasciato una pagina del sistema operativo. La dereferenziazione
controllata tramite `ThinRef<T>.try_deref(&self)` o `deref_thin` restituisce un
`ThinRefGuard<T>` `affine` con ambito delimitato che mantiene il proprio slot hazard
pubblicato per tutte le letture fino al rilascio.

Il riferimento impacchetta le **capability nei bit bassi e l'epoca nei bit alti**:
`pack_epoch_caps` (`capability.vr`) è `((epoch as UInt32) << 16) | (caps as UInt32)`.
Leggerle tramite `unpack_epoch` / `unpack_caps`, oppure con i metodi di accesso
`.epoch()` / `.capabilities()` sul riferimento, anziché eseguire shift manuali.

### `FatRef<T>` — 32 byte {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // tipo cancellato a Byte; il tipo degli elementi resta in `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // bit 0-15: capability; bit 16-31: epoca
    metadata: Int,            // lunghezza dello slice, puntatore alla vtable di dyn-protocol, ecc.
    offset_from_base: UInt32, // non nullo per riferimenti interni
    reserved: UInt32,         // formato di archiviazione dello slice
};
```

Uno snapshot di slice memorizza il numero di elementi e l'offset in byte rispetto
all'allocazione originale. Il suo formato di archiviazione registra la distanza in
memoria tra gli elementi. Zero indica slot di valore da otto byte, `1`, `2`, `4` e `8`
indicano interi impacchettati, mentre `0x84` e `0x88` indicano numeri in virgola
mobile impacchettati. I metadati di un oggetto di protocollo contengono il puntatore
alla sua vtable. Le operazioni sugli slice accettano `FatRef<[T]>`.

Per un'allocazione CBGR attiva, il costruttore unsafe `fat_ref_from_heap` legge
la generazione, l'epoca e i diritti correnti dall'intestazione dell'allocazione.
Fornire il numero di elementi inizializzati, i diritti richiesti e l'effettivo
formato di archiviazione. `slice_view` e `split_at` preservano tale identità e
calcolano gli offset in byte, inclusi gli slice annidati.

Passare il backing tipizzato originale quando si accede a un elemento. `read_element`
copia un valore il cui tipo implementa `Copy`. I due visitor ricevono uno slice di un
solo elemento, condiviso per `with_element` ed esclusivo per `with_element_mut`. In
questo esempio la scrittura raggiunge l'indice 3 del backing originale.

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

Anche la revoca prende in prestito il backing originale. Con il diritto di revoca,
`snapshot.revoke(backing)` invalida ogni copia e sottoslice di quella generazione.
Una revoca ripetuta restituisce un errore.

Il vettore fisico ha il layout mostrato sopra. Una query di bytecode come
`FatRef<[Int]>.size` necessita dell'evidenza di layout del target per questa
rappresentazione C. Un'immagine priva di tale evidenza segnala
`unresolved declared type layout`.

### `AllocationHeader` — 32 byte, allineato alla cache {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // offset  0 — byte di payload, intestazione esclusa
    alignment:      UInt16,   // offset  4 — allineamento richiesto (validato <= 4096)
    base_offset:    UInt16,   // offset  6 — indirizzo intestazione - base malloc
    generation:     UInt32,   // offset  8 — atomico; incrementato al free (HOT)
    epoch_and_caps: UInt32,   // offset 12 — atomico; epoca bassa, capability alte
    type_id:        UInt32,   // offset 16
    flags:          UInt32,   // offset 20
    ref_count:      UInt32,   // offset 24 — atomico; un'allocazione parte da 1
    total:          UInt32,   // offset 28 — slack iniziale + intestazione + payload
};
```

Esattamente 32 byte, allineato a 32 byte, e l'ordine dei campi È l'ordine dei byte:
`ALLOCATION_HEADER_EPOCH_OFFSET` (12) e `_CAPABILITIES_OFFSET` (14) indicizzano
direttamente il campo `epoch_and_caps` dell'intestazione su un target little-endian.
Questa rappresentazione dell'intestazione di allocazione differisce dallo snapshot
del riferimento. Leggere i campi dell'intestazione tramite `load_epoch()` e
`load_capabilities()`; gli helper di impacchettamento/spacchettamento dei riferimenti
si applicano solo agli snapshot `ThinRef` e `FatRef`.

Anteposto a ogni allocazione tracciata da CBGR. L'intestazione risiede nella
stessa linea di cache dell'oggetto (o adiacente a esso), pertanto il controllo
CBGR è in genere un hit hot in L1.

### Validazione dei riferimenti {#reference-validation}

Un accesso sicuro richiede che i metadati dell'allocazione rimangano attivi per
tutta la validazione e il successivo accesso in memoria. Per un'allocazione attiva,
il controllo confronta la generazione non nulla e l'epoca del riferimento con
l'intestazione dell'allocazione, quindi interseca le capability del riferimento con
le capability correnti del proprietario. La lettura richiede Read; la mutazione
richiede anche Write. Una capability revocata non può essere recuperata creando un
riferimento a un campo da uno snapshot più vecchio.

In AOT nativo di Livello 1, la validazione CBGR (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) e la
revoca (`verum_cbgr_invalidate`) verificano l'appartenenza a un'allocazione attiva
sotto il lock di bucket del registro delle allocazioni prima di leggere i campi
di generazione, epoca o capability. Verificare l'appartenenza sotto il lock
previene fault su allocazioni non mappate o rilasciate (incluse grandi pagine
unmappate dal sistema operativo) ed elimina le race condition TOCTOU di ritiro
concorrente senza mascheramento dei segnali né letture dell'intestazione non
controllate dopo la validazione. Analogamente, l'interprete controlla il proprio
registro delle allocazioni prima di leggere le intestazioni delle allocazioni bridge.

Il design del runtime punta a un controllo CBGR inferiore a 15 ns. Si tratta di
un budget prestazionale, non di una garanzia per ogni backend né di una prova di
sicurezza della memoria.

---

## `Heap<T>` — allocazione con proprietà esclusiva {#heap-unique-owned-allocation}

`Heap<T>` e `Shared<T>` sono dichiarati in `core.base.memory`, non in
`core.mem` — importarli da `core.base` (`mount core.base.{Heap, Shared};`).
Sono documentati qui perché il loro layout è la tripla CBGR
(`ptr`, `generation`, `epoch`) e ogni operazione su di essi passa attraverso
l'allocatore di `core.mem`.

```verum
Heap.new(value) -> Heap<T>                      // va in panic su OOM
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // unsafe
```

### Proprietà {#ownership}

`Heap<T>` ha un proprietario affine. Un argomento passato per valore trasferisce tale
proprietà. Il prestito con `&Heap<T>` o `&mut Heap<T>` lascia la proprietà al chiamante.
Un binding inferito come `let item = Heap.new(value)` comporta lo stesso contratto di
proprietà di un binding tipizzato esplicitamente.

`into_raw` trasferisce l'allocazione al chiamante. Per reclamarla, passare quello
stesso puntatore esattamente una volta a `Heap.from_raw` con il tipo degli elementi
originale.

Un heap può possedere una funzione o una closure. La sua firma memorizzata include
i tipi dei parametri e di ritorno, i contesti richiesti e se la funzione può sospendersi.
Un'operazione che si aspetta una firma diversa fallisce prima che la callback
memorizzata venga rilasciata. Una closure mantiene in vita i valori catturati fino al
rilascio dell'ultimo proprietario.

Una `List<Heap<T>>` possiede ciascuna allocazione inserita al suo interno. Il passaggio
di un valore heap con nome a `push` trasferisce la responsabilità del rilascio di tale
allocazione, anche quando la funzione che effettua l'inserimento ritorna prima che la
lista venga letta.

### Introspezione {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // esegue leak; restituisce un rif. mut a durata statica
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // l'epoca dell'intestazione, non del riferimento
```

### Implementazioni {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone` (se `T: Clone`),
`Debug`, `Display` (entrambi se `T` li implementa), `Eq`, `Ord`, `Hash`,
`Default` (se `T: Default`).

L'implementazione dichiarata `Heap<T>.clone()` alloca un nuovo `Heap` contenente
il risultato di `T.clone()`. La nuova allocazione non rende tale risultato
ricorsivamente indipendente: i riferimenti annidati e gli handle `Shared`
mantengono la condivisione specificata dai rispettivi contratti di clonazione.
Vedere [profondità di copia](/it/docs/language/memory-model#copy-depth); `T: Clone`
da solo non promette uno snapshot profondamente isolato né il supporto in ogni backend.

L'interprete rifiuta una chiamata esplicita a `Heap.clone()` sulla propria
allocazione CBGR nativa con una diagnostica sul layout del vettore; le
allocazioni CBGR native non supportano `Heap.clone()` nell'interprete.
[Controlli del vettore nell'interprete](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — conteggio dei riferimenti atomico {#shared-atomically-ref-counted}

Ogni chiamata riuscita a `Shared.new(value)` crea un'allocazione separata.
La clonazione di un handle aggiunge un proprietario forte della stessa allocazione.
Se `s` parte come unico proprietario, `s.ptr_eq(&copy)` restituisce `true` per
`let copy = s.clone();`. Il conteggio forte sale da uno a due e torna a uno quando
`copy` esce dall'ambito.

Un modulo che dichiara il proprio `Shared<T>` può importare il tipo standard con
`mount core.base.memory.Shared as SharedAllocation;`. In quel modulo,
`SharedAllocation.new(37)` invoca il costruttore standard e `Shared.new(36)`
invoca il costruttore dichiarato localmente.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // incrementa il contatore dei riferimenti
s.downgrade() -> Weak<T>            // non incrementa il conteggio forte
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; NON dice nulla su weak
s.get_mut() -> Maybe<&mut T>        // Some quando strong == 1 E weak == 0
s.make_unique() -> &mut T           // clone-on-write; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok quando unico
s.ptr_eq(&other) -> Bool            // stessa allocazione, non stesso valore
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

Le due condizioni differiscono: dopo un singolo `downgrade()`,
`is_unique()` resta `true` (il conteggio forte è ancora 1) mentre `get_mut()`
restituisce `Maybe.None` perché esiste un osservatore debole.

`Weak<T>` trasporta la stessa tripla e non mantiene in vita il valore:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some finché il target è attivo
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

La copia di un handle debole incrementa `weak_count()` di uno. Il rilascio di tale
copia libera un osservatore. L'allocazione rimane disponibile agli altri osservatori
dopo il rilascio dell'ultimo proprietario forte, e `upgrade()` restituisce quindi
`Maybe.None`.

---

## Protocollo Allocator {#allocator-protocol}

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

Due aspetti di questa firma sono strutturali:

* il protocollo accetta **`size` e `align` separatamente**, non un `Layout` —
  `Layout` è un tipo helper usato dal codice dei contenitori, non parte di questo
  protocollo;
* `alloc` restituisce una **tripla** `(ptr, generation, epoch)`, non un
  puntatore nudo. Questi sono i componenti puntatore, generation ed epoch
  necessari per costruire un `ThinRef` validato direttamente dalla risposta
  dell'allocatore invece di rileggere l'intestazione.

`GlobalAllocator` è l'implementazione predefinita; inoltra le chiamate a
`cbgr_alloc` e funzioni correlate descritte di seguito.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // byte
    public align_: Int,   // byte (potenza di 2)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // panic su input non valido
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // fallibile
    fn from_size(size: Int) -> Layout                       // allineamento naturale
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // layout di [T; N]
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // layout sequenziale
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` va in panic in caso di allineamento non valido (non positivo o
non potenza di 2) o dimensione negativa — usare `try_from_size_align` a ogni
confine di fiducia (FFI, input deserializzato).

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

e.message() -> Text          // leggibile dall'uomo
```

Implementa `Display` (instradato tramite `.message()`), `Debug` ed `Eq`
(per variante; le varianti con payload confrontano i payload).

### Allocatore predefinito — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

Il rilascio e il ridimensionamento raw richiedono un ambito unsafe. Il chiamante
possiede in modo esclusivo il blocco attivo, fornisce la dimensione originale
durante il ridimensionamento e termina tutti gli usi del vecchio indirizzo in caso
di successo. Un ridimensionamento fallito lascia disponibile l'allocazione originale.
`cbgr_dealloc` legge la dimensione dall'intestazione dell'allocazione.

### Allocatore con ambito di contesto {#context-scoped-allocator}

Una funzione dichiara `using [AllocationContext]` per usare l'allocatore del
chiamante. Associare l'istanza con `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`.
Un ambito annidato può fornire la propria istanza. L'uscita da tale ambito
ripristina il provider che lo racchiude.

`alloc`, `alloc_zeroed` e `realloc` restituiscono un puntatore raw scrivibile, la
generazione dell'allocazione e l'epoca. Passare nuovamente il puntatore allo stesso
allocatore. Per un `MemStackAllocator`, `reset()` rende i byte riservati disponibili
per il riutilizzo e `shutdown()` rilascia il blocco di backing. Terminare prima
l'uso di qualsiasi puntatore ancora attivo. L'arena ha un unico proprietario. Il
suo rilascio libera il blocco di backing.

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

Le scritture raw a larghezza fissa (`store_byte`, `store_i32`, `store_i64` e
`*ptr = value` raw) tracciano nativamente le concessioni di scrittura degli slot
locali sia in AOT di Livello 1 sia al Livello 0, rifiutando le scritture tramite
puntatori derivati da prestiti in sola lettura e preservando al contempo le
concessioni di scrittura delle allocazioni trattenute attraverso `retain_copy`.

### Statistiche dell'heap a slab {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` crea un heap esplicito (insieme a
`TieredAllocator`, `SimpleAllocator` e `MemStackAllocator`). Il relativo snapshot
`stats() -> AllocStats` conteggia allocazioni riuscite, deallocazioni, mappature dirette di
grandi dimensioni, byte richiesti cumulativi e pagine slab attualmente mappate.
La funzione a livello di processo `mapped_slab_pages()` conta le mappature slab
tra questi heap. Una pagina vuota può rimanere mappata per il riutilizzo. Chiamare
`release_empty_pages()` sul proprietario per raccogliere gli slot restituiti e
rimuovere il mapping delle pagine vuote. Il risultato riuscito fornisce il numero
di pagine rilasciate.

Per un blocco attivo ottenuto direttamente da `cbgr_alloc` o `cbgr_realloc`,
la funzione unsafe `get_header_from_ptr` legge la relativa intestazione CBGR in linea.

---

## Allineamento {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

Non esiste `is_aligned(value, align)` — verificarlo come
`align_down(value, align) == value`. I predicati a livello di puntatore risiedono in
`core.intrinsics.memory` (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Puntatori hazard {#hazard-pointers}

Un lettore chiama `acquire_hazard(ptr)`, ricontrolla la sorgente condivisa che ha
fornito il puntatore e mantiene attivo l'`HazardGuard` restituito per tutta la
durata dell'accesso. Ogni thread può detenere otto guard. Il drop di una guard
libera il suo slot per il riutilizzo immediato, in qualsiasi ordine. Il metodo a
consumo `guard.release()` termina esplicitamente la protezione, e
`guard.release_in_place()` azzera la pubblicazione in modo idempotente (usato
dai drop dei wrapper come `ThinRefGuard<T>`).

Il thread proprietario rimuove l'allocazione dalla pubblicazione condivisa prima
di chiamare `unsafe { retire_hazard(ptr, size); }` esattamente una volta. Passare
un blocco ottenuto da `core.mem.allocator.cbgr_alloc` o dall'intrinseco a basso
livello `core.intrinsics.runtime.cbgr.cbgr_allocate` e la sua dimensione positiva
originale. Una scansione rilascia lo spazio di archiviazione CBGR sottostante dopo
il drop dell'ultima guard che protegge l'indirizzo. `force_reclaim_all()` esamina
i ritiri in sospeso da tutti i thread. `cleanup_thread_hazards()` rilascia la
registrazione del thread chiamante. Le guard che restano attive continuano a
proteggere le rispettive allocazioni.

La dereferenziazione controllata tramite `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>`
o `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>`
restituisce un `ThinRefGuard<T>` `affine` con ambito delimitato (che implementa
`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` e `Drop`). Dopo aver rifiutato
i puntatori nulli e l'assenza della capability di lettura, `try_deref` pubblica un
puntatore hazard con ordinamento `SeqCst` prima di eseguire la validazione completa
di generazione ed epoca su ogni livello di esecuzione incluso AOT (senza alcun bypass
basato solo sul controllo di nullità), e trattiene lo slot hazard pubblicato
all'interno di `ThinRefGuard<T>` per tutte le letture fino al drop della guard.
I prestiti derivati tramite `*guard` o `guard.as_ref()` sono vincolati staticamente
all'ambito della guard (`E312` rifiuta i prestiti che sfuggono dall'ambito).
`Heap<T>.drop` e `cbgr_dealloc` coordinano il ritiro tramite `core.mem.hazard`: la
generazione viene revocata immediatamente mentre la distruzione del payload e la
deallocazione fisica vengono rinviate fino al rilascio di tutte le guard hazard
attive, reclamando la memoria in modo deterministico al drop dell'ultima guard
protettiva.

### API del dominio hazard, della guard e del ritiro CBGR {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats` e `force_reclaim_all` sono riesportati in `core.mem`. Montare `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards` e le costanti di configurazione direttamente da `core.mem.hazard`.

```verum
// Handle del dominio hazard a livello di processo (montare da core.mem.hazard)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // fetch-add AcqRel; restituisce l'epoca precedente
    public fn current_epoch(&self) -> Int;   // caricamento Acquire
}

// Controllo su percorso rapido: true non appena un thread ha pubblicato un puntatore hazard
public fn hazard_domain_active() -> Bool;

// Guard affine di pubblicazione a singolo slot
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // idempotente; attiva il recupero se ci sono ritiri in sospeso
}

// Acquisizione, ritiro, recupero e pulizia del thread
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| Funzione | Comportamento |
|---|---|
| `retire_hazard(ptr, size)` | Invalida la generazione CBGR e accoda `ptr` (da `cbgr_alloc` o `core.intrinsics.runtime.cbgr.cbgr_allocate`) per `cbgr_deallocate` differita; attiva `force_reclaim_all()` al raggiungimento di `RETIRED_THRESHOLD`. Va in panic se `ptr` è nullo o `size <= 0`. |
| `retire_cbgr_raw(ptr)` | Usata da `cbgr_dealloc`. Esegue il percorso rapido direttamente verso `cbgr_deallocate` quando nessun dominio hazard è attivo; altrimenti revoca la generazione (`SeqCst`) e libera immediatamente se non protetta, oppure accoda se un `HazardGuard` attivo fissa `ptr`. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | Usata da `Heap<T>.drop`. Revoca prima la generazione (`SeqCst`), poi esegue `drop_fn(ptr)` e `cbgr_deallocate` immediatamente quando non protetta, oppure rinvia sia la distruzione del payload sia la deallocazione fino al drop dell'ultima guard protettiva. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Avanza o legge atomicamente il contatore d'epoca del dominio hazard (`AcqRel` / `Acquire`). |

### Osservabilità — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // indirizzi protetti distinti non nulli tra tutti i thread
    retired_count:   Int,    // ritiri in sospeso tra tutti i thread
    thread_count:    Int,    // thread registrati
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

### Costanti {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // numero di slot per thread
const RETIRED_THRESHOLD:          Int = 64;     // ammortizza il costo di scansione
const MAX_THREADS:                Int = 256;    // limite globale
```

---

## Gestore delle epoche {#epoch-manager}

Un unico gestore globale, raggiunto tramite la variabile statica `GLOBAL_EPOCH`
anziché tramite un costruttore `global()`:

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

// Wrapper a livello di modulo sulla stessa static — preferire questi.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

I contatori globali delle epoche e di wraparound vengono letti dallo stesso gestore
che registra i cambiamenti di generazione. Un avanzamento aggiorna i contatori prima
di invocare le callback registrate. Il gestore acquisisce uno snapshot della propria
lista di callback sotto il lock e rilascia il lock prima di invocarle. La rimozione
di una callback le impedisce di entrare negli snapshot successivi.

`MemHeaderView.from_header(&header)` cattura i flag di allocazione al momento della
creazione dello snapshot. La chiamata a `flags()` su tale snapshot restituisce il
valore catturato anche dopo modifiche successive all'intestazione.

La corrispondenza dell'epoca è una parte separata della validazione dello snapshot.
L'allocatore bridge dell'interprete e l'allocatore CBGR nativo utilizzano un
emettitore di generazioni limitato: l'allocazione rifiuta l'esaurimento invece di
andare in wraparound, e il ritiro di un'allocazione imposta a zero la sua generazione.
Una richiesta esplicita di generazione usa lo stesso emettitore e solleva un errore
a runtime quando si esaurisce; non revoca le allocazioni esistenti. Queste regole
non rendono sicuro l'accesso a metadati già rilasciati.

Per il gestore delle epoche della libreria standard:

* il contatore è **`UInt64`**, ma solo i suoi 16 bit bassi raggiungono un
  riferimento — ossia la metà `EPOCH_MAX: UInt16 = 0xFFFF` di `epoch_and_caps`;
* avanza quando qualcosa chiama `increment_epoch()`, non su base temporale.
  `DEFAULT_SYNC_INTERVAL = 1000` è un conteggio di **controlli** tra un
  ricaricamento e l'altro nella `EpochCache` per thread, non millisecondi.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Controlli deterministici dell'epoca riservati ai test
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Capability {#capabilities}

`core.mem.capability` (riesportato integralmente in `core.mem`) definisce il reticolo monotono delle capability trasportato nei 16 bit bassi di ogni `ThinRef` e `FatRef`. Le capability possono soltanto essere attenuate (ristrette) — una volta rimosso, un diritto non può essere ripristinato senza creare un nuovo riferimento da un proprietario con privilegi superiori.

```verum
// I bitflag raw, uno per capability.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // i bit 8..15 non sono assegnati

// Combinazioni con nome, definite in termini dei bit sopra.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Wrapper type-safe sugli otto bit delle capability di memoria.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Helper per le capability (`core.mem.capability`) {#capability-helpers-core-mem-capability}

Tutte le funzioni helper seguenti sono riesportate da `core.mem`:

| Categoria | Funzione | Semantica |
|---|---|---|
| **Contenimento** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `true` quando `(flags & cap) != 0`. |
| **Contenimento** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `true` quando ogni bit in `required` è presente in `flags`. |
| **Attenuazione** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Mantiene solo i bit in `flags & mask` (restringimento monotono). |
| **Attenuazione** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Azzera i bit specificati (`flags & !to_remove`). |
| **Predicati** | `can_delegate(flags: UInt16) -> Bool` | Verifica `CAP_DELEGATE`. |
| **Predicati** | `can_revoke(flags: UInt16) -> Bool` | Verifica `CAP_REVOKE`. |
| **Predicati** | `is_borrowed(flags: UInt16) -> Bool` | Verifica `CAP_BORROWED`. |
| **Predicati** | `can_mutate(flags: UInt16) -> Bool` | Richiede **sia** `CAP_MUTABLE` sia `CAP_WRITE`. |
| **Predicati** | `can_execute(flags: UInt16) -> Bool` | Verifica `CAP_EXECUTE`. |
| **Delegazione** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Restituisce `Maybe.Some(requested)` sse `can_delegate(parent_caps)` e `has_all_capabilities(parent_caps, requested)`; altrimenti `Maybe.None`. |
| **Revoca** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Restituisce `Maybe.Some(caps & !to_revoke)` sse `can_revoke(caps)`; altrimenti `Maybe.None`. |
| **Preset** | `owned_capabilities() -> UInt16` | Restituisce `CAP_OWNED`. |
| **Preset** | `shared_borrow_capabilities() -> UInt16` | Restituisce `CAP_BORROW_SHARED`. |
| **Preset** | `mutable_borrow_capabilities() -> UInt16` | Restituisce `CAP_BORROW_MUT`. |
| **Validazione** | `validate_read(flags: UInt16) -> Bool` | Richiede `CAP_READ`. |
| **Validazione** | `validate_write(flags: UInt16) -> Bool` | Richiede sia `CAP_WRITE` sia `CAP_MUTABLE`. |
| **Validazione** | `validate_execute(flags: UInt16) -> Bool` | Richiede `CAP_EXECUTE`. |
| **Impacchettamento** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Impacchetta l'epoca nei bit 16..31 e le capability nei bit 0..15. |
| **Impacchettamento** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Estrae l'epoca superiore a 16 bit da una parola di riferimento. |
| **Impacchettamento** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Estrae le capability inferiori a 16 bit da una parola di riferimento. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // nessun CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Incorporati nei 16 bit **bassi** del campo `epoch_and_caps` dei riferimenti —
`unpack_caps` è `(epoch_and_caps & 0xFFFF) as UInt16`.
`Database with [Read]` compila in un riferimento con il solo bit `CAP_READ`
impostato; i tentativi di chiamare un metodo di scrittura incontrano un controllo a
tempo di compilazione rispetto all'insieme di capability richieste dal metodo.

---

## `GenerationalArena` {#generationalarena}

Una **bump arena su byte**, non una slotmap: non è generica, restituisce
indirizzi raw (`Int`) anziché handle tipizzati, e non esistono `ArenaHandle`,
`insert`, `get` o `remove`. Nulla viene liberato individualmente — `reset()`
libera eventuali chunk ritirati, riutilizza il buffer attivo e incrementa un unico
contatore di generazione condiviso per invalidare in blocco ogni riferimento attivo
all'interno dell'arena.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // indirizzo; 0 in caso di fallimento
a.alloc_aligned(size: Int, alignment: Int) -> Int // nessuna crescita automatica su questo percorso
a.reset()                     // libera i chunk ritirati, riutilizza il buffer attivo, incrementa la generazione
a.destroy()                   // libera tutti i chunk e contrassegna l'arena come distrutta

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Salva e ripristina una posizione di bump tra chunk all'interno di una generazione.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false se obsoleto o se è intervenuto reset()
```

### Crescita con pinning a chunk {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` crea un'arena a dimensione fissa tramite
`ArenaConfig.fixed(capacity)`. Quando costruita con un `ArenaConfig` espandibile
(come `ArenaConfig.default()` o `ArenaConfig.custom(initial, max, growth)`),
`alloc(size)` utilizza la **crescita con pinning a chunk**: quando il chunk attivo
non può soddisfare una richiesta, l'arena alloca un nuovo chunk azzerato e fissa
(pin) sul posto il chunk precedente invece di rilocare o liberare la memoria
precedente. I puntatori raw esistenti e gli handle interni `ArenaRegion` rimangono
pertanto validi ai loro esatti indirizzi finché non vengono riportati indietro
tramite `restore()`, invalidati tramite `reset()` o liberati tramite `destroy()`.

- `alloc(size)` cresce fino a `config.max_capacity` su tutti i chunk attivi;
  impostare `max_capacity == 0` in `ArenaConfig.custom` seleziona una **crescita
  illimitata** (limitata soltanto dall'allocazione del sistema operativo e dai
  limiti degli interi).
- `alloc_aligned(size, alignment)` **non** attiva la crescita automatica —
  restituisce `0` quando l'allocazione allineata supera la capacità del chunk attivo
  (o quando `alignment` non è positivo o non è una potenza di due).
  Pre-dimensionare la capacità iniziale quando le allocazioni richiedono un
  allineamento superiore a `ARENA_ALIGNMENT`.
- `used()` e `capacity()` riportano i totali su **tutti i chunk attivi**
  (chunk corrente più chunk ritirati fissati).
- `remaining()` riporta i byte rimanenti del **chunk attivo** prima della
  crescita (`active_capacity - active_used`).
- `contains_ptr(ptr)` verifica l'appartenenza dell'indirizzo sia nel chunk attivo
  sia in tutti i chunk ritirati fissati (solo controllo dell'indirizzo; non valida
  la generazione).

### Snapshot, reset e rilascio {#snapshots-reset-and-teardown}

`snapshot()` cattura la posizione dell'arena tra i chunk (byte totali usati,
indice del chunk attivo, offset nel chunk attivo, numero di allocazioni, generazione
e revisione di rewind). `restore(snap)` riavvolge oltre i confini dei chunk quando
l'arena è cresciuta dopo lo snapshot: libera il chunk attivo e gli eventuali chunk
ritirati più recenti, ripristina il chunk dello snapshot come attivo e riporta
indietro il relativo puntatore di bump e `alloc_count`. `restore` restituisce `false`
se lo snapshot è obsoleto (arena diversa, `reset()` o `destroy()` intercorso, oppure
uno snapshot proveniente da un ramo di rewind scartato).

`restore` riavvolge **senza** incrementare la generazione, così i riferimenti raw
nell'intervallo annullato diventano invalidi per indirizzo (e i chunk liberati
vengono smappati) senza fallire un controllo generazionale CBGR; gli handle interni
`ArenaRegion` registrano anche le revisioni di rewind in modo che le allocazioni
scartate non vengano mai resuscitate. `reset()` è l'operazione che fa avanzare la
generazione affinché CBGR rilevi i riferimenti obsoleti: libera tutti i chunk
ritirati, azzera la contabilità dei ritiri, reimposta a `0` il puntatore di bump
e `alloc_count` del buffer attivo mantenendo il buffer attivo mappato per il
riutilizzo, e incrementa `generation` e `reset_count`.

`GenerationalArena` non ha un'implementazione di `Drop`: chiamare esplicitamente
`destroy()` per liberare sia i chunk ritirati sia il buffer attivo e contrassegnare
l'arena come distrutta (`is_destroyed() == true`).

`GenerationalArena` **non** implementa `Allocator` — per installare un bump
allocator per un ambito, usare `MemStackAllocator` (vedere
[l'allocatore con ambito di contesto](#context-scoped-allocator)).

Le arene sono la scelta idiomatica per:
- Alberi AST (durata di vita del parser)
- Oggetti di motori di gioco (legati al singolo frame)
- Dati legati a una richiesta (task di server web)

### Configurazione — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // byte
    max_capacity:     Int,    // byte; 0 = crescita illimitata
    growth_factor:    Int,    // percentuale; 200 = raddoppio alla crescita
};
```

| Costruttore | Iniziale / massimo / crescita |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100% (nessuna crescita) |
| `ArenaConfig.custom(initial, max, growth)` | byte espliciti; `max == 0` consente crescita illimitata |

### Errori — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // formattatore leggibile dall'uomo
```

Implementa `Display` (instradato tramite `.message()`), `Debug` (rende il nome
della variante e le parentesi graffe del payload), `PartialEq` ed `Eq`.

### Costanti {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = raddoppio
const ARENA_ALIGNMENT:        Int = 8;            // parola a 64 bit
const ARENA_GEN_INITIAL:      Int = 1;            // corrisponde a GEN_INITIAL di CBGR
```

---

## Allocatore a segmenti (interno) {#segment-allocator-internal}

```verum
// Costanti di partizionamento
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Byte di stato dello slice
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Tipi di segmento
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // alias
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
fn get_segment_stats() -> SegmentStats;   // insieme a SliceInfo per ogni slice
```

Le allocazioni sono raggruppate in `BIN_COUNT` (73) classi di dimensione spaziate
a intervalli di ~12,5% (`SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`, `QUEUE_COUNT`,
`SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`, `HUGE_SIZE_THRESHOLD`,
`PageKind`, `SizeClassStats` e gli helper `size_to_bin`, `bin_to_size`,
`slices_for_bin`, `page_size_for_bin`, `blocks_per_page`, `aligned_size`,
`is_small_size`, `is_medium_size`, `is_large_size`, `is_huge_size`,
`page_kind_for_bin`, `optimal_bin`, `fragmentation_percent` in `size_class.vr`).
I piccoli oggetti provengono da segmenti thread-local tramite `segment_alloc`;
le allocazioni medie e grandi sono tracciate separatamente.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// Ciclo di vita
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Chiavi di codifica dei puntatori della freelist (riesportate da `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Allocazione (Livello 0: tramite CBGR `cbgr_alloc` anziché direttamente)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Osservabilità
get_heap_stats() -> HeapStats
```

`heap_alloc` restituisce `(ptr, generation, epoch)`. Per un'allocazione slab la
generazione è la generazione base della pagina più il contatore dello slot.
Un'allocazione huge dedicata preleva entrambi i valori dall'intestazione del
segmento. Passare la generazione e l'epoca salvate a `heap_free_validated`. Ogni
operazione sull'heap prende in prestito l'heap del thread corrente per la durata
della chiamata. Un chiamante che acquisisce un riferimento mutabile con `get_heap`
deve rilasciarlo prima della successiva operazione sull'heap o dello shutdown. La
prima allocazione ottiene l'ID del thread corrente dal sistema operativo. Un ID non
disponibile produce `ThreadIdUnavailable`. La lettura delle statistiche lascia
intatto un heap non inizializzato.

`init_encoding_keys()` inizializza il seed della chiave di codifica dei puntatori
dell'heap di processo (`ENCODE_KEY`) dalla sorgente di entropia del sistema operativo
tramite `core.sys.common.random_bytes`, eseguendo un tentativo limitato a 2 prove
per ottenere un valore non nullo e installando la chiave con un compare-and-swap
atomico (`AcqRel`/`Acquire`). La chiamata è idempotente e ogni pagina slab
inizializzata possiede la chiave selezionata, quindi ripetere la lettura dalla
sorgente di entropia non può invalidare i collegamenti esistenti della freelist.
`encoding_keys_are_seeded() -> Bool` è un predicato di stato a 1 bit che segnala se
la chiave di codifica dei puntatori dell'heap di processo è stata inizializzata senza
esporre alcun bit della chiave. Entrambe le funzioni sono riesportate da `core.mem`.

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

HeapStats.new() -> HeapStats   // ogni campo a zero — inizializzatore di bootstrap
```

### Errori — `HeapError` {#errors-heaperror}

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
| `e.message() -> Text` | leggibile dall'uomo |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | impl di `From` |

Implementa `Display` (instradato tramite `.message()`), `Debug` ed `Eq`
(per variante; le varianti con payload confrontano i payload).

### Costanti {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (percorso rapido lock-free)
const PAGE_HEADER_SIZE:          Int    = 128;   // dichiarato in size_class.vr,
                                                 // dove viene usato da blocks_per_page

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Ogni thread possiede il proprio heap. Una deallocazione cross-thread aggiunge il
blocco restituito alla lista atomica della rispettiva pagina proprietaria.

Ogni pagina slab riserva 128 byte (`PAGE_HEADER_SIZE`) per la propria
`HeapPageHeader`. Il relativo spazio contiguo per i blocchi è seguito da un byte di generazione per blocco.
`blocks_per_page(bin)` tiene conto di entrambe le regioni. Una pagina da 64 KiB
contiene 7.267 blocchi da otto byte.

`PageQueue.peek()` restituisce l'indirizzo mappato della pagina frontale. I
metodi unsafe `push_front`, `push_back` e `remove` richiedono una coda posseduta
in modo esclusivo. Una pagina collegata deve rimanere mappata allo stesso indirizzo
fino alla rimozione. La rimozione di una pagina che appartiene a un'altra coda
restituisce `false` e preserva entrambe le code.

---

## Tipi di errore CBGR {#cbgr-error-types}

La superficie di validazione dei riferimenti restituisce due tipi di errore: il record `UseAfterFreeError` e il tipo somma a 4 varianti `RevocationError`.

### `UseAfterFreeError` — tipo record {#useafterfreeerror-record-type}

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

`expected_snapshot()` restituisce la generazione e l'epoca memorizzate nel
riferimento. `actual_snapshot()` restituisce `Maybe.Some((generation, epoch))`
quando il controllo ha osservato entrambi i valori. Un riferimento nullo, un
rifiuto di capability, una mancata corrispondenza del proprietario o un controllo
di allocazione che ha restituito solo un booleano contengono `Maybe.None`.
`type_name()` identifica il tipo del valore. `message()` descrive il rifiuto.
Implementa `Display`, `Debug`, `PartialEq` ed `Eq`.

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

Usare `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`
quando sono disponibili entrambi i valori osservati. `null_pointer(type_name)` e
`capability_violation(capability, type_name)` costruiscono le diagnostiche
corrispondenti. `Display` e `Debug` includono il messaggio.

### `RevocationError` — somma a 4 varianti {#revocationerror-4-variant-sum}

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

Implementa `Display`, `Debug`, `PartialEq` ed `Eq`.

---

## Anello di audit delle capability {#capability-audit-ring}

Il sistema CBGR registra ogni transizione di stato delle capability come un
`CapEvent` e lo inserisce in un anello single-producer / multi-consumer lock-free
(`cap_audit_ring.vr`). Gli osservatori — gestori post-mortem di panic, monitor
a runtime e interfacce di debugger — leggono gli eventi recenti tramite `recent(n)`.

### `CapEventKind` — tag a 6 varianti {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // capability revocata (ad es., write→read)
    | Attenuate      // capability ristretta (mantenuto un sottoinsieme)
    | RefIncr        // incremento del contatore dei riferimenti
    | RefDecr        // decremento del contatore dei riferimenti
    | GenBump        // campo generazione incrementato (percorso di free)
    | EpochAdvance   // incremento dell'epoca di sicurezza contro il wraparound
    ;
```

### `CapEvent` — record a 8 campi {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // assegnato dall'anello al commit; 0 = non ancora confermato
    ptr_id:              UInt64,    // indirizzo del puntatore utente CBGR, come id stabile
    generation_before:   UInt32,
    generation_after:    UInt32,    // uguale quando l'evento non la incrementa
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // uguale quando l'evento non modifica le capability
    timestamp_ns:        UInt64,    // orologio monotonico; 0 quando non supportato
};
```

L'ultimo campo è un **timestamp**, non un'epoca — l'anello registra quando si
è verificata una transizione e l'epoca non fa parte dell'evento.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | restituisce seq=0 |
| `event.bumped_generation() -> Bool` | true per Revoke + GenBump |


`bumped_generation()` è **guidato dal tipo di evento (`kind`)**, non dalla
differenza dei valori: restituisce `true` se e solo se il tipo è `Revoke` o
`GenBump`, indipendentemente dal fatto che i valori prima/dopo della generazione
risultino diversi. Questa semantica basata sull'intento corrisponde al contratto
nei doc-comment ed è fissata nella suite di audit.

### API dell'anello {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // potenza di 2 per modulo efficiente

is_enabled() -> Bool
enable()                                         // idempotente
disable()
count() -> UInt64                                // ultima sequenza riservata dal reset
recent(n: Int) -> List<CapEvent>                 // limitato da min(n, riempimento anello)

// Ciascuna funzione di scrittura accetta solo i campi che il proprio tipo può modificare
// e restituisce la sequenza di commit (0 quando l'anello è disabilitato).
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
                     timestamp_ns: UInt64) -> UInt64   // globale; ptr_id = 0

commit(event: CapEvent) -> UInt64                // coda condivisa delle funzioni di scrittura
```

`count()` restituisce l'ultima sequenza riservata. Un writer può trovarsi ancora
nella fase di pubblicazione di quell'evento al momento della lettura del contatore.
La disabilitazione della registrazione preserva il contatore e le voci esistenti.

`recent(n)` esamina al massimo 256 slot e restituisce gli eventi in ordine di
sequenza crescente. Una richiesta non positiva restituisce una lista vuota. Un
lettore acquisisce uno slot mentre ne copia il payload e salta gli slot occupati o
sovrascritti. Ogni evento restituito è uno snapshot indipendente, per cui commit
successivi e un reset di test preservano il contenuto già restituito.

Alla radice ombrello `core.mem`, gli helper dell'anello senza prefisso sono
riesportati come `commit_cap_event`, `recent_cap_events`, `cap_event_count`,
`enable_cap_audit`, `disable_cap_audit` e `cap_audit_is_enabled`.

---

## Diagnostica in sola lettura {#read-only-diagnostics}

`core.mem.diagnostics` è la superficie di introspezione — nessuna operazione
mutante. È utilizzata da gestori post-mortem di panic, monitor a runtime e
integrazioni di debugger.

### `MemHeaderView` — snapshot di un'intestazione di allocazione {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // 16 bit bassi del campo epoch_and_caps dell'intestazione
    capabilities: UInt16,   // 16 bit alti della stessa parola
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — voce di traccia dello stack {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // vuoto se la simbolizzazione è fallita
    file:                Text,   // vuoto se la mappa dei sorgenti non ha trovato corrispondenza
    line:                Int,    // indicizzato da 1; 0 = sconosciuto
    column:              Int,    // indicizzato da 1; 0 = sconosciuto
    instruction_pointer: UInt64, // 0 è il valore sentinella "nessun frame"
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // frame non simbolizzato
}
```

### Funzioni {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

Il collegamento lato produttore (scrittura degli snapshot `MemHeaderView`
dall'allocatore a ogni `cbgr_alloc`, popolamento dello stack di chiamate dalle
informazioni di debug VBC) è di proprietà dell'allocatore CBGR e del debugger
dell'interprete — questi sono testati separatamente.

---

## Operazioni raw sulla memoria {#raw-memory-operations}

Esistono due famiglie, e non sono intercambiabili.

`core.intrinsics.memory` — accetta riferimenti, abbassata all'intrinseco LLVM
con lo stesso nome:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // sicura per sovrapposizioni
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — accetta **indirizzi**, con un fallback per
l'interprete scritto in Verum, per codice che detiene un indirizzo raw anziché
un riferimento:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // sicura per sovrapposizioni
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // terminata da NUL
fn strcmp(a: Int, b: Int) -> Int
```

Entrambe aggirano CBGR. Usarle soltanto nelle implementazioni di allocatori, ai
confini FFI o quando si può dimostrare la sicurezza con altri mezzi.

Quando operazioni raw su parole da 8 byte (`ptr_read`, `ptr_write`) accedono a
un puntatore esportato da `List<Int>.as_ptr()` / `as_mut_ptr()` o a un backing
heap di slot di valori `Deque<Int>`, il runtime traccia l'intervallo di backing
esportato tra Livello 0 e Livello 1 (preservando la codifica/decodifica degli
slot `Value` di Verum e revocando le proiezioni prima che il backing venga
liberato) senza alterare la semantica delle parole macchina semplici per memoria
`cbgr_alloc` raw, `List<Byte>` impacchettate o buffer esterni.

`core.base.memory.zero(&mut first, count)` richiede un ambito unsafe. Il
chiamante fornisce un'allocazione scrivibile in modo esclusivo che copre `count`
valori consecutivi e garantisce che byte nulli formino una rappresentazione valida
di ciascun valore. Il conteggio deve essere non negativo e il numero totale di
byte deve rientrare in `Int`. L'operazione sovrascrive i valori precedenti senza
eseguirne i distruttori.

---

## Costanti {#constants-3}

```verum
// Layout e flag di AllocationHeader (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// Costanti di bit per AllocationFlags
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
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // periodo di risincronizzazione della epoch-cache

const SSO_CAPACITY:    Int = 23;              // core.text — capacità inline
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // ovvero 16 pagine OS da 4 KiB
```

`PAGE_SIZE` qui è la pagina dell'**allocatore**, non la pagina del sistema
operativo; quella da 4096 byte è `core.sys.common.PAGE_SIZE` (un `USize`).

---

## Errori {#errors}

I tre tipi di errore sono dichiarati una sola volta ciascuno, sopra:
`UseAfterFreeError` e `RevocationError` sotto [Tipi di errore CBGR](#cbgr-error-types),
`AllocError` sotto [il protocollo Allocator](#allocerror).

In caso di violazione CBGR, il runtime:
1. Costruisce un `UseAfterFreeError` con il contesto diagnostico completo.
2. Invoca il gestore di panic installato (predefinito: interruzione con traccia
   dello stack).

---

## Livelli di esecuzione CBGR {#cbgr-execution-tiers}

Il selettore proprio di `core.mem` è `CbgrTier` — quattro varianti, non due, e
non esistono `ExecutionMode` o `current_mode()`:

```verum
type CbgrTier is
    | Interpreter    // validazione completa
    | BaselineJit
    | OptimizingJit
    | Aot            // validazione minima
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

Le probe a runtime risiedono in `core.intrinsics.runtime.tier`:

```verum
fn is_interpreted() -> Bool    // true solo sotto l'interprete VBC (bytecode Verum)
fn get_tier() -> UInt8         // 0 = VBC, 1 = JIT baseline,
                               // 2 = JIT ottimizzato, 3 = AOT
```

In modalità AOT entrambe sono costanti a tempo di compilazione. Il livello
influisce su come il controllo CBGR viene prodotto, non sul fatto che venga eseguito:

- **Interprete**: controllo software a ogni dereferenziazione, tramite gli opcode
  VBC `Deref` / `DerefMut` — il percorso sicuro per impostazione predefinita, perché
  l'interprete valida ogni riferimento indipendentemente dal livello CBGR statico
  del riferimento stesso.
- **AOT**: ciascun livello CBGR viene abbassato a una sequenza di codice distinta
  in LLVM IR. I riferimenti di Livello 0 emettono lo schema load-compare-branch;
  i riferimenti di Livello 1 dimostrati sicuri dall'analisi di escape vengono elisi
  a un caricamento diretto (0 ns); i riferimenti `&unsafe T` di Livello 2 compilano
  in un caricamento diretto senza alcun controllo.

Non esiste alcun livello JIT intermedio; un programma Verum viene eseguito
nell'interprete oppure come codice nativo compilato AOT. `CbgrTier.BaselineJit`,
`CbgrTier.OptimizingJit` e i valori `1` / `2` di `get_tier` sono nomi riservati
che non vengono né selezionati né restituiti — trattare un livello non nullo come
«compilato», non come «compilato JIT».

---

## Vedi anche {#cross-references}

- **[Linguaggio → modello di memoria](/it/docs/language/memory-model)** — la panoramica a livello utente.
- **[Linguaggio → riferimenti](/it/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Linguaggio → CBGR](/it/docs/language/cbgr)** — modello concettuale.
- **[Architettura → meccanismi interni di CBGR](/it/docs/architecture/cbgr-internals)** — strutture dati + algoritmi.
- **[intrinsics](/it/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/it/docs/stdlib/sys)** — `os_alloc` / `os_free` a livello OS sotto l'allocatore a segmenti.
