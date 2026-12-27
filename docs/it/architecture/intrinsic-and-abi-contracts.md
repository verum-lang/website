---
sidebar_position: 20
title: "Contratti per intrinseci, copia di valori e ABI"
description: "Invarianti del compilatore e del runtime che regolano il dispatch degli intrinseci VBC, i riferimenti restituiti, la copia di valori, i buffer di byte FFI, il lowering cross-target e l'attraversamento limitato dello stack."
locale: "it"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/it/docs/architecture/intrinsic-and-abi-contracts"
---

# Contratti per intrinseci, copia di valori e ABI {#intrinsic-value-copy-abi-contracts}

Verum esegue ogni programma attraverso un'unica rappresentazione intermedia — il [bytecode VBC](/it/docs/architecture/vbc-bytecode) — consumata sia dall'interprete di Livello 0 sia dal backend AOT LLVM di Livello 1. Poiché entrambi i livelli devono osservare una semantica identica senza shim di runtime nascosti, il confine tra dichiarazioni del linguaggio, opcode VBC, layout di memoria e ABI esterne è regolato da sei rigorosi contratti architetturali:

1. **Dispatch degli intrinseci VBC-First** — un unico registro detiene l'identità delle primitive; in nessun livello esistono livelli intermedi C/C++ scritti nel progetto.
2. **Attraversamento limitato e legge di divieto di crescita dello stack** — i pass del compilatore e del runtime utilizzano liste di lavoro esplicite e limitate sui normali stack dei thread del sistema operativo.
3. **Contratto dei riferimenti restituiti (`&T`)** — i produttori nativi effettivamente selezionati e le ricevute dei siti di chiamata stabiliscono se un registro trasporta un indirizzo o un valore pre-caricato.
4. **Contratto di copia dei valori** — `CloneTyped` copia la memoria di proprietà secondo le dichiarazioni risolte attraverso sette confini sintattici di copia.
5. **Contratto dei buffer di byte FFI** — buffer compatti `[Byte; N]`, slice `FatRef<T>` con stride riservato e layout `sockaddr` dipendenti dal target attraversano in modo pulito l'ABI C.
6. **Invariante di lowering cross-target** — ogni decisione di generazione del codice specifica della piattaforma legge la tripla target del modulo LLVM, mai il sistema operativo o l'architettura dell'host di compilazione.

```mermaid
flowchart LR
    Src["Sorgente Verum (.vr)"] --> VBC["Bytecode VBC + TypeRef"]
    Reg["Registro degli intrinseci<br/>(verum_vbc::intrinsics)"] -. "identità e arità" .-> VBC
    VBC --> T0["Livello 0: Interprete VBC<br/>gestori diretti degli opcode"]
    VBC --> T1["Livello 1: Lowering AOT LLVM<br/>target_triple.rs + ricevute native"]
    T0 --> OS["ABI documentata del SO<br/>(syscall / libSystem / Win32)"]
    T1 --> OS
```

---

## Avvio rapido {#quick-start}

Verifica le letture di campi presi in prestito e la copia esplicita dei valori attraverso il confine di un record in uno snippet eseguibile:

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

## 1. Contratto di dispatch degli intrinseci VBC-First {#vbc-intrinsic-dispatch}

### Modello mentale {#mental-model}

Le primitive del linguaggio e della libreria standard sono **intrinseci VBC**. Il registro degli intrinseci (`crates/verum_vbc/src/intrinsics/`) detiene l'identità canonica e l'arità di ciascuna operazione. L'interprete di Livello 0 esegue direttamente l'istruzione VBC; il backend di Livello 1 effettua il lowering della stessa istruzione VBC in istruzioni macchina target o LLVM IR.

:::caution{title="Nessun livello intermedio C/C++ scritto nel progetto"}
Nessun livello di esecuzione può implementare una primitiva Verum invocando codice C o C++ scritto nel progetto, compilando uno shim C in bitcode o in un archivio statico, oppure sostituendola con una scorciatoia opaca nell'host Rust. I binding dell'host di compilazione verso LLVM, LLD e TableGen, insieme alle ABI documentate del sistema operativo al confine della piattaforma (si veda [Architettura senza libc](/it/docs/architecture/no-libc-architecture)), sono distinti dal lowering delle operazioni Verum.
:::

La libreria standard dichiara gli intrinseci in due forme lecite:

```verum
// Forma 1: Wrapper dotato di corpo che usa la forma di chiamata @intrinsic(...)
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// Forma 2: Dichiarazione priva di corpo con un nome intrinseco canonico LLVM
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### Autorità tra `@intrinsic` nel corpo e tabella {#body-intrinsic-vs-table-authority}

Ogni funzione pubblica della libreria standard il cui corpo è una singola chiamata `@intrinsic("...", args)` **non deve** essere anche preregistrata in `register_stdlib_intrinsics` (`crates/verum_vbc/src/codegen/mod.rs`).

- La chiamata `@intrinsic(...)` nel corpo sorgente è l'unica autorità di dispatch.
- La tabella di preregistrazione è riservata esclusivamente agli alias di metodi privi di corpo (come i metodi di runtime `Duration`, `Instant`, `Stopwatch`, `PerfCounter` e `DeadlineTimer`) che non dispongono di un corpo Verum parallelo.
- L'identità chiamabile deriva da `intrinsic_name`, mentre la titolarità del sorgente eseguibile deriva da `has_source_body`. Le chiamate dirette e quelle attraverso valori funzione di prima classe mantengono identici controlli di identità, arità e capability.
- Le implementazioni native si legano rigorosamente tramite l'identità canonica del registro e l'ABI verificata: un semplice nome di simbolo corrispondente non conferisce alcun binding intrinseco e le dichiarazioni di intrinseci non supportate falliscono esplicitamente invece di fabbricare valori `Unit` predefiniti.

### Requisito sugli alias canonici LLVM {#llvm-canonical-alias-requirement}

Ogni dichiarazione priva di corpo `@intrinsic("llvm.<name>.<width>")` in `core/` deve avere un alias corrispondente in `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic`. Senza tale mappatura, il lowering delle chiamate non riesce a intercettare la dichiarazione e ricade in una chiamata vuota priva di corpo che restituisce `Unit`.

| Attributo canonico LLVM | Voce canonica del registro |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### Disciplina dell'arità nei siti di chiamata {#call-site-arity-discipline}

Ogni sito di chiamata `@intrinsic("...", args)` deve passare un numero di argomenti uguale al `param_count` della voce di registro. Ad esempio, le rotazioni a due operandi (`rotl`, `rotr`) eseguono il dispatch verso `@intrinsic("rotate_left", x, n)` e `@intrinsic("rotate_right", x, n)`, mentre gli shift a imbuto a tre operandi (`fshl`, `fshr`) passano tutti e tre gli operandi (`@intrinsic("fshl", a, b, c)`). Il riempimento silenzioso con registri a zero o il troncamento degli operandi sono vietati.

### Architettura delle celle di supporto per `static mut` {#static-mut-backing-cell-architecture}

Una dichiarazione `static` ordinaria possiede una cella di supporto stabile per tutta la durata del programma; una `@thread_local static` possiede una cella di supporto stabile per ogni thread nativo del sistema operativo. L'acquisizione di un indirizzo raw di una static con nome effettua il lowering direttamente verso opcode di indirizzo di cella invece di fabbricare un pattern di bit di riferimento codificato in un registro:

- `MemSubOpcode::StaticMutAddr` (`0x40`) — codifica il registro di destinazione e uno slot di dichiarazione rilocato a 16 bit.
- `MemSubOpcode::StaticMutAddrSized` (`0x41`) — aggiunge una larghezza in byte inline per allocazioni piatte più ampie.

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // Esegue il lowering a StaticMutAddr (0x40) che punta alla cella di supporto stabile.
    &mut AUDIT_FLAGS as *mut UInt8
}
```

Entrambi i livelli di esecuzione rispettano gli stessi invarianti di memorizzazione:

- Caricamenti gestiti, assegnamenti, riferimenti in prestito (`StaticSlotRef`) e cast a puntatore raw osservano esattamente la stessa cella di supporto allineata alla larghezza dichiarata — preservando gli interi con segno ristretti, la codifica in byte di `Bool` e i pattern di bit IEEE `Float32`/`Float64`.
- All'avvio del programma i costruttori statici vengono eseguiti in ordine di dichiarazione dopo l'inizializzazione del runtime; ciascun thread nativo esegue i propri inizializzatori `@thread_local` in modo pigro al primo ingresso. Un inizializzatore completato mantiene il proprio valore al rientro, mentre un inizializzatore fallito può riprovare dopo l'unwinding.
- Istanze separate dell'interprete possiedono celle statiche indipendenti.

### Tagging dei riferimenti CBGR e dispatch a tre livelli {#cbgr-reference-tagging-three-tier-dispatch}

Il [modello di riferimenti a tre livelli](/it/docs/architecture/cbgr-internals) di Verum effettua il lowering dei prestiti secondo le garanzie dell'analisi di escape e delle prove di sicurezza:

| Livello | Sintassi | Overhead target | Applicazione |
|---|---|---|---|
| Livello 0 | `&T`, `&mut T` | `< 15 ns` | Controllo a runtime di generazione + epoca + capability |
| Livello 1 | `&checked T`, `&checked mut T` | `0 ns` | Sicurezza di escape dimostrata dal compilatore |
| Livello 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | Obbligo di prova esplicita `unsafe` |

Al Livello 0, l'interprete rappresenta i riferimenti in tre forme di runtime distinte — oltre alle proiezioni revocabili di slot heap (`RefField`, `RefFieldNamed`, `RefListElement`):

1. **Riferimento a registro CBGR discriminato (`Value::cbgr_regref`)** — emesso per i prestiti di registri di frame (`&x`). Impacchettato dentro `TAG_UNIT` (`0x3`) con il bit 47 del payload come marcatore discriminatore, il bit 46 come mutabilità, i bit 24–45 come contatore di generazione a 22 bit e i bit 0–23 come indice assoluto del registro a 24 bit (`crates/verum_vbc/src/value.rs`). Poiché `TAG_UNIT` con il bit 47 impostato è completamente disgiunto sia da `TAG_INTEGER` sia da `Value::unit()` (payload 0), nessun intero utente — indipendentemente da segno o grandezza — può collidere con o contraffare un riferimento a registro. Ogni ricerca convalida sia i limiti del frame dei registri attivi (`registers.is_live_slot`) sia l'uguaglianza di generazione (`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`).
2. **Puntatore interno allo heap / proiezione di slot** — emesso quando si prende in prestito un campo di record o un elemento di contenitore (`&record.field`, `&xs[i]`). Le proiezioni di campo gestite rilasciano ticket heap revocabili che registrano proprietario esatto, estensione del campo, generazione, epoca e capability; la liberazione del proprietario revoca immediatamente tutti i ticket in sospeso.
3. **`ThinRef<T>`** — struttura heap/CBGR da 16 byte (`ptr`, `generation`, `epoch_and_caps`).

Ogni punto di estrazione dell'interprete (`resolve_arg_value`, dispatch di metodi, indicizzazione) deve gestire tutte le forme di riferimento in modo simmetrico, così che uno scalare in prestito, un campo in prestito e un elemento di slice in prestito si comportino in modo identico.

### Chiavi canoniche per slice e simmetria di rappresentazione {#canonical-slice-keys-representation-symmetry}

Due invarianti di dispatch correlati prevengono divergenze tra i livelli:

- **Chiave canonica di dispatch per slice (`Slice`)**: `implement<T> [T]` in `core/collections/slice.vr` registra ogni metodo delle slice sotto il prefisso `Slice` (`Slice.len`, `Slice.is_empty`, `Slice.iter`, …). Ogni livello di risoluzione dei metodi — codegen VBC, dispatch di Livello 0 e `lower_call_method` di Livello 1 — normalizza `[T]`, `&[T]`, `&mut [T]`, `&checked [T]` e `&unsafe [T]` a `Slice` mantenendo distinti gli array a dimensione fissa `[T; N]`. L'analisi di raggiungibilità preserva analogamente i metodi `Slice.*` anche se le slice sono create da `RefSlice` anziché da `New`/`NewG`.
- **Titolarità del layout tra costruttore e metodi**: qualsiasi intercettazione a runtime che sostituisca un layout heap personalizzato a un tipo della libreria standard deve detenere **sia** la costruzione **sia** le letture dei metodi sotto un unico predicato (`WellKnownType::has_builtin_constructor_intercept`), oppure non detenerne nessuna. Tipi come `Channel<T>` e `Once` eseguono i propri corpi dichiarati nella libreria standard end-to-end quando nessuna intercettazione di layout unificata copre tutte le operazioni.

---

## 2. Attraversamento limitato e legge di divieto di crescita dello stack {#bounded-traversal}

AST ricorsivi, istanziazioni generiche annidate, definizioni di tipi cicliche e grafi di valori profondi non devono mai minacciare un overflow dello stack di chiamata dell'host.

:::warning{title="I workaround di crescita dello stack sono vietati"}
`stacker`, lo stack switching dinamico, gli stack segmentati e l'incremento delle dimensioni dello stack dei thread del sistema operativo sono vietati in tutto il compilatore, nel precompilatore e nel runtime. L'amplificazione ricorsiva dello stack host deve essere sostituita da code di lavoro esplicite allocate su heap e operazioni strutturalmente limitate.
:::

Ogni dominio ricorsivo segue tre regole:

1. **Liste di lavoro iterative esplicite**: l'unificazione dei tipi, la pianificazione della copia di valori (`copy_plan`), l'analisi dataflow del CFG e la serializzazione percorrono stack o code esplicite e limitate invece di ricorrere sullo stack di chiamata nativo.
2. **Budget di risorse finiti**: ogni pass limitato definisce tetti espliciti il cui esaurimento produce una diagnostica pulita o un ripiego conservativo — mai comportamento indefinito o un fault di stack.
3. **Convalida su stack ordinario**: sia gli input validi profondamente annidati sia i percorsi di rifiuto per limite di risorse sono testati sugli stack predefiniti dei thread del sistema operativo (incluso il thread worker standalone di `verum_stdlib_precompiler`).

| Sottosistema | Struttura limitata | Limiti espliciti | Comportamento all'esaurimento |
|---|---|---|---|
| Copia tipizzata di valori (`verum_vbc::copy_plan`) | Stack di lavoro esplicito + registro transazionale | `CopyLimits`: `max_work = 1 << 20`, `max_allocation_bytes = 64 MiB` (payload/supporto) | `CopyFailure::WorkLimit` o `AllocationLimit` deterministico + rollback completo |
| Ricevute di emissione nativa (`verum_codegen`) | Tabelle compatte sito/corpo per compilazione | `131,072` siti, `524,288` word argomento, `1,024` arg/sito, `262,144` istr./corpo | Scarta le evidenze in modo pulito; ripiega in modo conservativo |
| Analisi nativa delle proiezioni (`verum_codegen`) | Lista di lavoro CFG ordinata + albero simbolico pre-allocato | `512` nodi simbolici (profondità `16`), `4,096` nodi di fatti attivi, `256` reg., `64` oggetti freschi, `64` stati CFG in sospeso, `16,384` istr./corpo, `32` corpi ricorsivi attivi, `2,000,000` istruzioni totali | Restituisce `Unknown` (nessun caricamento speculativo emesso) |

---

## 3. Contratto dei riferimenti restituiti (`&T`) {#returned-reference-contract}

### Modello mentale {#mental-model-1}

Si consideri un metodo di accesso standard che restituisce un riferimento a una memoria di proprietà del proprio ricevitore:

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

A runtime, il solo tipo superficiale `&Text` non indica al backend nativo di Livello 1 quale word fisica a 64 bit risieda nel registro di destinazione del chiamante:

- **Convenzione indirizzo dello slot (Slot ADDRESS)**: il registro contiene l'indirizzo dello slot di memoria che ospita l'handle `Text`; un lettore di campo o consumatore di metodo deve eseguire un caricamento prima di applicare un layout, mentre `*r` o il rinvio ulteriore di `r` consuma direttamente l'indirizzo.
- **Convenzione valore pre-caricato (Pre-loaded VALUE)**: il registro contiene già il valore dell'elemento caricato (etichettato `InteriorReference::LoadedElement`); un lettore di campo legge direttamente da quel valore e un caricamento aggiuntivo dereferenzierebbe dati utente come se fossero un puntatore.

### I quattro produttori nativi {#the-four-native-producers}

Poiché la sola sintassi non determina in modo univoco l'opcode VBC emesso per un prestito, il contratto classifica i produttori di riferimenti per istruzione VBC:

| Forma sorgente | Istruzione VBC | Rappresentazione nel registro (Livello 0) | Rappresentazione nativa (Livello 1) |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | Ticket di slot heap revocabile | **INDIRIZZO** dello slot |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | Slot gestito o **INDIRIZZO** in byte dell'ABI esterna | **INDIRIZZO** del campo |
| `&self.items[i]` (condiviso) | `CbgrExtended::RefListElement` (`0x0B`, accesso `1`) | Riferimento revocabile controllato all'elemento | **VALORE** dell'elemento pre-caricato (`LoadedElement`) |
| `&mut self.items[i]` (scrivibile) | `CbgrExtended::RefListElement` (`0x0B`, accesso `2`) | Riferimento scrivibile controllato all'elemento | **INDIRIZZO** della memoria + larghezza fisica dell'elemento |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | **VALORE** dell'elemento pre-caricato | **INDIRIZZO** della memoria |

:::note{title="Perché DerefValue differisce tra i livelli"}
`DerefValue` (`0x1E`) dichiara che un puntatore raw immutabile indirizza un singolo slot `Value` Verum (non un array inline di record con layout C). Al Livello 0, il `Deref` generico non riesce a distinguere un indirizzo etichettato come intero da un valore intero, quindi `DerefValue` esegue il caricamento presso il produttore. Al Livello 1, `Deref` carica già attraverso un indirizzo raw, quindi `DerefValue` preserva l'indirizzo ed evita una doppia dereferenziazione. I prestiti mutabili (`&mut *p`) mantengono sempre il proprio indirizzo in entrambi i livelli affinché le scritture raggiungano la memoria di supporto.
:::

### Perché `&T` dichiarato da solo non costituisce autorità {#why-declared-t-alone-is-not-authority}

Il lowering nativo non può fare affidamento sulla sola firma dichiarata `&T` — né sulla lettura isolata di un corpo VBC — per decidere se emettere un caricamento:

1. **Stessa grafia, vettori diversi**: `SliceIter.next` (`RefListElement`) e gli iteratori su puntatore raw (`RefRawAddr` / `0x0D`) dichiarano entrambi `-> Maybe<&T>`, eppure possono trasportare word di payload opposte.
2. **Riferimenti incapsulati (`Maybe<&T>`)**: quando un riferimento attraversa un confine di ritorno all'interno di un payload somma (`GetVariantData` / `GetVariantDataRef`), l'autorità di estrazione deve essere limitata all'esatto proprietario somma, al tag di variante e al campo. Un'estrazione incondizionata su `Result<&T, E>` corromperebbe `Err` (che occupa anch'esso il campo 0) e l'estrazione su `Maybe<&mut T>` farebbe perdere la memoria di scrittura diretta.
3. **La sostituzione a runtime invalida le ipotesi sul corpo VBC**: se il lowering nativo reindirizza una chiamata verso un intrinseco o un helper di runtime invece del corpo VBC sorgente, leggere il corpo VBC non eseguito dedurrebbe un indirizzo di slot su un risultato scalare.

### Ricevute condivise di chiamata nativa (`Call`, `CallG`, `CallM`) {#shared-native-call-receipts-call-callg-callm}

I metodi risolti staticamente effettuano il lowering a `Call { func_id }`, le chiamate generiche a `CallG` e le chiamate dinamiche o di protocollo a `CallM`. Tutti e tre i percorsi di emissione registrano una **ricevuta di emissione nativa** condivisa che rappresenta la chiamata effettivamente emessa:

```mermaid
flowchart TD
    Emit["Emissione Call / CallG / CallM"] --> Receipt["Ricevuta di emissione nativa<br/>• corpo LLVM sigillato del chiamato<br/>• posizioni degli argomenti post-adattamento<br/>• vettore del risultato normalizzato"]
    Receipt --> Check{"Corpo sigillato e<br/>produttore dimostrato?"}
    Check -- "No (sostituito / opaco / ciclico / budget esaurito)" --> Noop["Unknown → nessun caricamento speculativo emesso"]
    Check -- "SlotAddress + il chiamante vuole il contenuto" --> Load["Emetti un singolo caricamento al sito di chiamata"]
    Check -- "SlotAddress + il chiamante dereferenzia / scrive / restituisce" --> Pass["Mantieni l'indirizzo dello slot"]
    Check -- "LoadedElement" --> Mark["Registra InteriorReference::LoadedElement"]
```

- **Rigore asimmetrico della scansione**: la scansione a ritroso lato chiamato a partire da `Ret` deve essere **sound** — qualsiasi istruzione illeggibile, sostituzione opaca o ritorno misto agisce come barriera che produce `Unknown` (un falso positivo dereferenzierebbe un non-puntatore). La scansione in avanti del destino lato chiamante è **non distruttiva (non-killing)** tra rami di flusso di controllo mutuamente esclusivi, in modo che un prestito mutabile restituito (come `MapEntry.or_insert_with`) non venga mai scambiato per una lettura locale del contenuto.
- **Riferimenti a campo passati come argomenti**: il lowering nativo di `RefField` può trattenere un valore di campo caricato per i lettori locali mantenendo al contempo un sidecar di runtime per alias che conserva l'indirizzo originale del campo (azzerato alla sovrascrittura, propagato su `Mov`). I parametri per riferimento scalare, riferimento unsafe e mutabili a sola scrittura ricevono l'indirizzo originale del campo affinché le sostituzioni sul posto (`swap`, `replace`) aggiornino direttamente il campo del record proprietario.
- **Adattatori generici e stride ristretti**: un singolo adattatore polimorfico come `EnumerateIter.next` o `SkipIter.next` effettua il dispatch dinamico su iteratori interni eterogenei (`List<Int>` con slot da 8 byte rispetto a `&[Byte]` con stride da 1 byte). Nessuna regola statica al sito di chiamata può recuperare uno stride ristretto cancellato attraverso una profondità arbitraria di adattatori; il trasporto di riferimenti a elementi ristretti richiede metadati di larghezza a livello di vettore anziché ipotesi al sito di chiamata.

---

## 4. Contratto di copia dei valori {#value-copy-contract}

### Modello mentale {#mental-model-2}

In Verum, la copia di un valore preserva la sorgente e conferisce alla destinazione la titolarità indipendente di ogni componente di proprietà. I confini di titolarità sono determinati esclusivamente dalle **dichiarazioni di tipo risolte** (`TypeRef` trasportato da `CloneTyped` dentro `verum_vbc::copy_plan`), mai dedotti da nomi brevi di tipo, intestazioni heap o forme di puntatori raw.

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // Copia di place -> CloneTyped:
                                            //   title e tags copiati in profondità;
                                            //   owner mantiene la stessa allocazione Shared<Text>.
    let fresh = Document {                  // Temporaneo fresco -> trasferito direttamente, nessuna copia extra.
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Copia di place di Shared<Text> -> retain atomico (+1).
    };
    (independent, fresh)
}
```

### Regole fondamentali di copia {#core-copy-rules}

1. **I place copiano, i temporanei trasferiscono**: i binding con nome (incluso `self`) e le dereferenziazioni esplicite (`*r`) copiano quando il loro tipo consente la copia; i temporanei freschi si spostano direttamente nella loro destinazione. I proprietari affini e lineari trasferiscono il proprio obbligo invece di invocare `CloneTyped`.
2. **I componenti di proprietà copiano secondo il tipo dichiarato**: record, tuple, payload somma attivi, array a dimensione fissa, `Text`, `List<T>`, `Deque<T>` e `Map<K, V>` allocano memoria indipendente di proprietà e copiano ricorsivamente ciascun figlio di proprietà attraverso `copy_plan`.
3. **La titolarità condivisa resta condivisa**: la copia di `Shared<T>` trattiene l'allocazione esistente tramite `RetainCopy` (incremento atomico di 1). La copia di `Weak<T>` aggiunge un osservatore (incremento atomico di 2, preservando il bit di richiesta basso del gruppo forte usato durante la distruzione del payload). Un `Weak<T>` può ancora essere copiato dopo il rilascio dell'ultimo handle forte e viene sempre promosso a `Maybe.None`.
4. **I riferimenti restano riferimenti**: la copia di `&T`, `&checked T` o `&unsafe T` copia il descrittore di riferimento e i suoi qualificatori senza duplicare né estendere il tempo di vita del referente.
5. **Il permesso precede la copia**: una risorsa affine o lineare, un riferimento mutabile, una dichiarazione di tipo non risolta o una closure con un ambiente catturato non di proprietà non ottiene mai il permesso di copia dalla propria rappresentazione a runtime. La copia ordinaria dei valori non invoca mai un metodo `Clone` arbitrario definito dall'utente.

### Le sette posizioni sintattiche di copia {#the-seven-syntactic-copy-positions}

La generazione di codice VBC emette `CloneTyped` dotato di dichiarazione in sette confini sintattici (oltre alle chiamate strutturali verificate `.clone()` quando non si applica alcuna sovrascrittura di metodo utente):

| # | Posizione di copia | Esempio Verum | Semantica |
|---|---|---|---|
| 1 | Binding locale | `let b = a;` | Copia il place `a`; trasferisce i temporanei freschi |
| 2 | Assegnamento | `b = a;` | Copia il place `a` nello slot di destinazione `b` |
| 3 | Campo di record / forma abbreviata | `Holder { value }` | Copia il place nominato nella memoria del campo di proprietà |
| 4 | Payload somma / campo di variante | `Choice.Value(value)` | Copia il payload nella memoria della variante attiva |
| 5 | Argomento di chiamata eager per valore | `fn consume(v: Holder)` / `async fn` / `CallM` | Copia il place copiabile al confine di chiamata; il chiamato inventaria e ripulisce i parametri per valore |
| 6 | Risultato da parametro proiettato | `fn take_item(h: Holder) -> Item { h.item }` | Copia il campo/elemento proiettato prima che venga eseguita la pulizia del parametro contenitore |
| 7 | Passaggio generico di proprietà e ripetizione array | `[seed; count]` (`count > 1`) o place generico `T` | Copia ciascuno slot sotto testimone di tipo concreto; la ripetizione a elemento singolo trasferisce direttamente |

Il passaggio della coda di un blocco è governato da `ResultDemand`: quando un'espressione contenitrice consuma il valore di coda di un blocco e tale coda nomina un binding locale, il binding si trasferisce nel registro del risultato senza attivare prematuramente `DropRef` lessicale; quando il valore di un blocco viene scartato (come un'istruzione espressione o il corpo di un ciclo), il locale mantiene la normale pulizia di scope.

### Operazioni di archiviazione e garanzie transazionali {#storage-operations-transactional-guarantees}

| Forma dichiarata | Operazione di archiviazione di `CloneTyped` |
|---|---|
| Scalare o codec `Text` immediato | Preserva il valore vettore senza allocazione su heap |
| Record `Text` su heap | Alloca record e buffer di byte indipendenti per il prefisso inizializzato (capacità superflua omessa); verificato dalla ricevuta di archiviazione del produttore |
| Riferimento (`&T`, `&checked T`, `&unsafe T`) | Preserva il riferimento e i qualificatori senza attraversare il referente |
| Chiamabile (`fn(...) -> ...`) | Verifica l'esatto produttore con ambiente vuoto e la firma semantica prima di preservare il vettore; rifiuta catture non di proprietà |
| Record o tupla | Alloca memoria indipendente e copia ogni campo di proprietà |
| Tipo somma | Copia il payload della variante dichiarata attiva in memoria indipendente |
| Array fisso `[T; N]` | Copia esattamente `N` elementi secondo la dichiarazione dell'elemento (verificando concessione di lettura, estensione attiva, formato e lunghezza esatta) |
| `List<T>` o `Deque<T>` registrati | Alloca memoria di supporto indipendente e copia gli elementi inizializzati |
| `Map<K, V>` registrata | Alloca tabella indipendente e copia chiavi e valori occupati |
| `Shared<T>` / `Weak<T>` registrati | Alloca wrapper handle superficiale e trattiene atomicamente il contatore tramite `RetainCopy` (preservando le concessioni di scrittura degli slot attraverso il lowering nativo) |

Ogni esecuzione di `CloneTyped` è **transazionale**:

- La convalida della memoria e tutte le nuove allocazioni di payload vengono completate **prima** che venga eseguito qualsiasi incremento retain su handle condivisi.
- I risultati vengono pubblicati solo dopo il successo di ogni retain; in caso di qualsiasi fallimento, la memoria appena allocata viene rilasciata e vengono annullati esclusivamente gli incrementi retain della transazione corrente.
- Figli di proprietà ripetuti vengono copiati indipendentemente; i cicli attraverso memoria di proprietà vengono rifiutati (`CopyFailure::OwnedCycle`), mentre i cicli attraverso `Shared<T>` o riferimenti non vengono attraversati.
- I codici di errore (`InvalidStorage`, `OwnedCycle`, `WorkLimit`, `AllocationLimit`, `AllocationFailure`, `RetainRefused`, `RollbackFailure`) non ripiegano mai su aliasing superficiale.
- Le scritture raw in memoria a larghezza fissa (`store_byte`, `store_i32`, `store_i64` e `*ptr = v` raw) tracciano il destino dello slot indirizzato e applicano le concessioni locali di prestito a sola lettura nativamente nell'AOT di Livello 1 così come al Livello 0, rifiutando scritture attraverso puntatori derivati da prestiti immutabili.

---

## 5. Contratto dei buffer di byte FFI {#ffi-byte-buffer-contract}

### Modello mentale {#mental-model-3}

Le API C esterne e del sistema operativo si aspettano byte raw contigui (`void*`, `const uint8_t*`), mentre i contenitori generici Verum memorizzano slot `Value` a 8 byte con NaN-boxing. Attraversare in sicurezza il confine FFI richiede **array di byte compatti**, **slice con stride riservato** e **firme wrapper che accettano slice**.

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// Regola: i wrapper FFI accettano &[Byte] / &mut [Byte] ed estraggono all'interno il puntatore raw.
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // Regola: annotare esplicitamente [Byte; N] per allocare memoria compatta TypeId::U8.
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### `[Byte; N]` compatto rispetto a `List<Byte>` NaN-boxed {#packed-byte-n-vs-nan-boxed-list}

| Forma | Rappresentazione di supporto | Stride dell'elemento | Sicuro per `void*` C? |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | `NewByteArray` compatto (`0x30`, `TypeId::U8`) | `1 byte` contiguo | **Sì** |
| `let mut b = [0_u8; N];` (non annotato) | `List` generica (`TypeId::LIST`) | `8 byte` (slot `Value` NaN-boxed) | **No** (rompe l'AOT; richiede marshalling) |

Il Livello 0 e il Livello 1 collocano inoltre i metadati di allocazione in modo diverso attorno agli array compatti:

- **Interprete di Livello 0**: `heap.alloc` antepone un `ObjectHeader`; il riferimento all'oggetto punta alla base dell'intestazione e il payload contiguo di byte inizia a `base + OBJECT_HEADER_SIZE`.
- **AOT LLVM di Livello 1**: `verum_cbgr_allocate` colloca `AllocationHeader` da 32 byte **dietro** il puntatore utente restituito (`user_ptr - 32`). Gli offset in avanti dal puntatore utente leggono direttamente i byte di payload e la lunghezza a tempo di compilazione `N` di `[T; N]` viene ripiegata dal frontend in `.len()`, `is_empty()`, `len(x)`, `&a[..]`, `a[..]` e `&a`.

### Layout di `FatRef<T>` con stride riservato {#reserved-stride-fatref-layout}

Le slice unsized viaggiano attraverso VBC come descrittori `FatRef<T>` da 32 byte (`core/mem/fat_ref.vr`, `@repr(C, size(32), align(8))`):

```text
Offset   Dim.   Campo              Significato
------   ----   -----              -----------
0x00     8 B    ptr                Puntatore ai dati contigui (base + intestazione o dati di supporto)
0x08     4 B    generation         Generazione di allocazione CBGR attesa
0x0C     4 B    epoch_and_caps     Bit 0..15: capability | Bit 16..31: epoca
0x10     8 B    metadata           Conteggio elementi (slice) o puntatore vtable (dyn)
0x18     4 B    offset_from_base   Offset in byte dalla base di allocazione (sottoslice)
0x1C     4 B    reserved           Formato di archiviazione: 0 = slot Value, 1/2/4/8 = interi compatti,
                                   0x84/0x88 = Float32/Float64 compatti
```

Sia `RefSlice` sia i consumatori di slice (`Unslice`, `SliceLen`, `Subslice`, `SplitAt`, `SliceGet`) consultano un unico classificatore unificato di contenitori (`emit_container_view`) che copre le celle canoniche di slice da 24 byte (`{data@0, len@8, elem@16}`), i pacchetti marcati `BYTE_SLICE` (prodotti da `Text.as_bytes()`) e gli oggetti `List`, rispettando lo stride statico dell'elemento emesso dal frontend ogni volta che il tipo di array è noto staticamente.

### Estrazione di puntatori, unsizing e prestito di record {#pointer-extraction-unsizing-and-record-borrowing}

- **Coercizione a sottoslice**: un semplice `&arr` / `&mut arr` su qualsiasi `[T; N]` effettua l'unsizing tramite `RefSlice` verso esattamente lo stesso `FatRef` con tag di stride di `&arr[..]` / `&mut arr[..]`. Scrivere `&buf[..]` / `&mut buf[..]` rimane la grafia più chiara ai confini FFI.
- **`.as_ptr()` / `.as_mut_ptr()`**: restituisce il puntatore contiguo al primo elemento dei dati sia su sottoslice `&[Byte]` / `&mut [Byte]` sia su array compatti `[Byte; N]`.
- **Non usare mai `transmute` su una slice**: `transmute(slice)` reinterpreta i bit del descrittore `FatRef` da 32 byte invece di estrarre `slice.ptr`, facendo sì che le scritture C corrompano il descrittore anziché il buffer.
- **Accettare slice, mai puntatori raw, nei wrapper sicuri**: gli helper FFI sicuri accettano `&[Byte]` / `&mut [Byte]` e invocano `.as_ptr()` / `.as_mut_ptr()` all'interno del wrapper.
- **Scalari e record non sono buffer di byte non tipizzati**: non effettuare mai cast `&scalar as &unsafe Byte` o `&record as &unsafe Byte` per un payload `void*` raw — serializzare i byte non tipizzati dentro un `[Byte; N]` compatto. Per struct C tipizzate, dichiarare `@repr(C)`: gli accessi ai campi di puntatore `(*p).field` usano l'offset in byte dell'ABI target, e le chiamate esterne a firma fissa che prendono in prestito un record `@repr(C)` concreto composto da campi booleani e interi impacchettano le sue slot di word Verum in un temporaneo C allineato e copiano indietro i campi mutabili al ritorno.
- **Parametri di output mutabili per alias di puntatori raw**: acquisire `&mut handle as *mut Handle` su una variabile locale o parametro mutabile il cui tipo è un alias di puntatore raw (come `type Handle is *mut Byte;` o `PthreadT`) indirizza lo slot di stack del binding anziché il valore del puntatore memorizzato, consentendo ai parametri di output C (`*mut Handle`) di scrivere indietro gli handle in modo pulito in entrambi i livelli preservando al contempo i controlli di prestito immutabile su `&ptr`.

### Layout `sockaddr` per piattaforma {#per-platform-sockaddr-layout}

La serializzazione degli indirizzi socket (`serialize_socket_addr` e `deserialize_socket_addr` in `core/net/udp.vr` e `core/net/tcp.vr`) deve corrispondere al layout in byte del kernel target:

| Offset | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len` (`16` per IPv4, `28` per IPv6) | byte basso di `sin_family` (`AF_INET` / `AF_INET6`) |
| `1` | `sin_family` (`AF_INET` / `AF_INET6`) | byte alto di `sin_family` (`0`) |
| `2..3` | `sin_port` (big-endian) | `sin_port` (big-endian) |
| `4..7` | `sin_addr` (4 ottetti IPv4) | `sin_addr` (4 ottetti IPv4) |
| `8..15` | `sin_zero` (8 byte a zero) | `sin_zero` (8 byte a zero) |

La lettura del byte `0` su macOS restituisce `sin_len` (`16`), non `AF_INET`; i rami `@cfg(target_os = ...)` vincolati alla piattaforma garantiscono che sia la serializzazione sia la deserializzazione concordino con il kernel.

---

## 6. Invariante di lowering cross-target (`target_triple.rs`) {#cross-target-lowering}

Ogni decisione specifica della piattaforma nell'emissione LLVM IR — numeri di syscall, layout `sockaddr`, costanti delle opzioni socket, funzioni di accesso `errno`, primitive futex e soglie inferiori di plausibilità dei puntatori su heap — **deve ispezionare la tripla target del modulo LLVM**, mai i gate Rust dell'host `#[cfg(target_os = "...")]` o `#[cfg(target_arch = "...")]`.

:::warning{title="I gate #[cfg] dell'host compromettono la cross-compilazione"}
`#[cfg(target_os = "...")]` dell'host si lega quando viene compilato `verum_codegen` stesso, non quando viene effettuato il lowering del programma di un utente. Un compilatore macOS destinato a Linux aarch64 emetterebbe chiamate Darwin `libSystem` e costanti Darwin `CLOCK_MONOTONIC` invece delle syscall Linux `svc #0` (`SYS_clock_gettime = 113` su aarch64 rispetto a `228` su x86_64); un compilatore Linux destinato a Darwin emetterebbe trap raw del kernel Linux in un binario Mach-O.
:::

`crates/verum_codegen/src/llvm/target_triple.rs` è l'unica API canonica di ispezione:

| API helper | Ambito | Che cosa seleziona |
|---|---|---|
| `target_is_linux(module)` | LLVM `Module` | Lowering diretto senza libc `syscall` / `svc #0` |
| `target_is_darwin(module)` | LLVM `Module` | ABI Apple `libSystem.B.dylib` (`macos`, `ios`, `tvos`, `watchos`) |
| `target_is_windows(module)` | LLVM `Module` | ABI `kernel32.dll` + `ntdll.dll` |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | LLVM `Module` | Famiglia ABI BSD (`freebsd`, `openbsd`, `netbsd`, `dragonfly`) |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | LLVM `Module` | Tabelle delle syscall e lowering delle istruzioni specifici per architettura |
| `target_supports_native_futex(module)` | LLVM `Module` | Darwin `__ulock_wait`/`__ulock_wake` o Linux x86_64/aarch64 `SYS_futex` |
| `heap_floor(module)` | LLVM `Module` | Soglia di plausibilità dei puntatori (`0x1_0000_0000` su Darwin; `0x1_0000` altrove) |
| `triple_str_is_*` / `triple_str_os_family(triple)` | Stringa tripla raw | Selezione pre-modulo dei flag del linker e del runtime |

---

## Vedi anche {#see-also}

- [Bytecode VBC](/it/docs/architecture/vbc-bytecode) — codifica delle istruzioni, tabelle estese degli opcode e formato wire del bytecode.
- [Funzionamento interno di CBGR](/it/docs/architecture/cbgr-internals) — `AllocationHeader`, `ThinRef<T>`, `FatRef<T>` e meccanismi di controllo della generazione.
- [Codegen](/it/docs/architecture/codegen) — pipeline di lowering VBC-to-LLVM di Livello 1.
- [Architettura senza libc](/it/docs/architecture/no-libc-architecture) — confini rigorosi del sistema operativo per i programmi generati e flusso di verifica.
- [Architettura ad anelli della libreria standard](/it/docs/architecture/stdlib-ring-architecture) — stratificazione a nove anelli di `core/` e precompilazione `.vbca`.
