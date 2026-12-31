---
sidebar_position: 3
title: core.diagnostics
description: "Ombrello di introspezione a runtime in sola lettura — PanicReport, viste di allocazione CBGR, ring di audit delle capability, frame di chiamata e snapshot di task asincroni."
status: partial
status_detail: "core-tests/diagnostics offre una copertura parziale dell'interprete su PanicReport, composizione di Location e formattazione del contesto di panic; i builder runtime asincroni TaskInfo e MemHeaderView restano tracciati."
locale: "it"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/it/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` è l'ombrello di osservabilità rivolto all'utente di Verum (Ring 4, `language-services`, definito in `core/diagnostics.vr`). Compone interfacce di introspezione in sola lettura provenienti da tre livelli inferiori in un unico punto di importazione stabile e aggiunge `PanicReport` per assemblare dump di panic multilivello:

| Modulo sorgente | Ring | Interfaccia riesportata da `core.diagnostics` |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, helper `record_*`, funzioni di commit/interrogazione/attivazione del ring |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Importa da `core.diagnostics` anziché accedere direttamente ai moduli locali di ciascun livello, così che il codice applicativo e gli hook di panic restino isolati da modifiche interne di layout.

## Garanzie di progettazione {#design-guarantees}

- **Snapshot in sola lettura.** Ogni tipo diagnostico è uno snapshot di metadati per valore. Nessuno espone stato mutable del runtime, continuazioni grezze di task, future o puntatori di payload `&unsafe T` che potrebbero aggirare il CBGR o la cancellazione asincrona.
- **Sicuro tra thread.** I valori snapshot non contengono riferimenti in prestito a uno stack in panic né a un frame attivo dell'esecutore, per cui i report possono attraversare i confini dei thread ed essere serializzati nei log in sicurezza.
- **Costo a runtime opt-in.** Le riesportazioni non hanno alcun costo quando non sono referenziate, e il ring di audit delle capability parte disabilitato dietro un gate atomico (`enable_cap_audit` / `disable_cap_audit`) in modo che il percorso critico CBGR mantenga il proprio budget di validazione inferiore a 15 ns.

## Scegliere una primitiva diagnostica {#choosing-a-diagnostic-primitive}

| Esigenza | Primitiva | Note |
| --- | --- | --- |
| Assemblare un dump nel sito del panic combinando contesto di thread, task e CBGR | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | `Display` compatto su singola riga per percorsi OOM; dump multi-sezione per i log di crash |
| Ispezionare gli header di allocazione CBGR o i conteggi di allocazioni attive | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | Snapshot in sola lettura per valore senza esporre puntatori di payload `&unsafe` |
| Effettuare l'audit dei controlli di capability CBGR su richiesta | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | Disabilitato per impostazione predefinita dietro un gate atomico per mantenere invariato il percorso critico inferiore a 15 ns |
| Catturare i frame di chiamata dal più interno al più esterno | `CallFrame`, `current_call_stack(skip)` | Passa `1` per saltare il frame dell'hook di panic oppure `0` per iniziare dal punto di cattura |
| Acquisire uno snapshot dei metadati dei task dell'esecutore asincrono | `TaskInfo`, `TaskLifecycleState` | Snapshot di metadati sicuro tra thread senza prendere in prestito continuazioni attive |
| Contatori continui in produzione, istogrammi o span distribuiti | [`core.metrics`](/it/docs/stdlib/metrics) / [`core.tracing`](/it/docs/stdlib/tracing) | Usa i moduli di telemetria operativa anziché gli snapshot diagnostici al momento del crash |

## Avvio rapido {#quick-start}

Costruisci un `PanicReport` a partire da un `PanicInfo`, aggiungi il contesto disponibile relativo a thread, task, CBGR o stack di chiamata, e formattalo come voce di log compatta su singola riga (`Display`) oppure come dump multi-sezione (`format_panic_context`):

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Riepilogo su singola riga tramite Display:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Dump indentato multi-sezione:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` è il tipo record compositivo dell'ombrello per i dump nel sito del panic. Solo `info` è obbligatorio; ogni altro campo riflette un contesto che può esistere o meno nel sito del panic (codice sincrono vs. task dell'esecutore vs. violazione di puntatore CBGR).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Campo | Significato |
| --- | --- |
| `info` | Sempre presente. Messaggio di panic e `Location` sorgente opzionale. |
| `task` | Snapshot del task asincrono quando il panic si è verificato all'interno di un task guidato dall'esecutore con diagnostica dei task disponibile. |
| `header` | Snapshot dell'allocazione CBGR quando un'operazione su puntatore (use-after-free, violazione di capability) ha scatenato il panic e aveva accesso all'`AllocationHeader`. |
| `call_stack` | Frame di chiamata in ordine dal più interno al più esterno (coerente con `current_call_stack`). Vuoto quando l'ispezione dei frame non è disponibile o viene saltata. |
| `thread_name` | Etichetta del thread OS quando impostata. Un `Text` vuoto è trattato come privo di nome. |

### Costruttori, builder e predicati {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)` crea un report minimale in cui `task` e `header` sono `Maybe.None`, `call_stack` è vuoto e `thread_name` è vuoto (`has_*()` restituiscono tutti `false`).
- `with_thread_name("")` fa sì che `has_thread_name()` continui a restituire `false`.
- `with_call_stack(current_call_stack(1))` salta il frame dell'hook di panic stesso; passa `0` per iniziare dalla chiamata di cattura.

### Protocolli di formattazione {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** produce un dump multi-sezione che inizia con `PanicReport at panic site:`, con sezioni indentate di due spazi nell'ordine: `panic`, `at` (quando `info.location()` è `Some`), `thread`, `task` (tramite `TaskInfo.format_panic_context`), `header` (tramite `MemHeaderView.format_panic_context`) e `call stack` (`#0`, `#1`, …). Poiché costruisce un `Text` di proprietà, i gestori di panic su percorso OOM dovrebbero preferire `Display` o i formattatori dei singoli componenti.
- **`Display`** emette una singola riga adatta ai log: `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`, omettendo ogni segmento opzionale assente.
- **`Debug`** emette un dump strutturato su più righe delegando all'implementazione `Debug` di ciascun componente presente.

## Identità del panic (`PanicInfo` e `Location`) {#panic-identity-panicinfo-and-location}

Riesportati da `core.base.panic`:

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| Tipo / Metodo | Firma / Comportamento |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | Formatta come `file:line:column`. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | Formatta come `PanicInfo { message: ..., at file:line:column }` (omettendo `at` quando `location` è `Maybe.None`). |

## Introspezione delle allocazioni CBGR (`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

Riesportato da `core.mem.diagnostics`, `MemHeaderView` cattura uno snapshot coerente con ordinamento Acquire di un `AllocationHeader` CBGR da 32 byte senza esporre alcun puntatore grezzo ai dati utente.

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| Elemento | Firma / Comportamento |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — carica `generation`/`epoch` tramite percorso rapido Acquire e acquisisce uno snapshot di capability, campi di layout, flag e contatore di riferimenti. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — risale indietro di `HEADER_SIZE` (32 byte) da un puntatore utente gestito da CBGR. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — restituisce `Maybe.None` per un puntatore nullo; altrimenti acquisisce lo snapshot dell'header associato a `ptr`. Punto d'ingresso consigliato per gli hook di panic. |
| `generation(&self)` / `flags(&self)` | Metodi di accesso che restituiscono `UInt32`. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Predicati sui bit di capability (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (byte dell'header più quelli del payload). |
| `format_panic_context(&self)` | Blocco dell'header CBGR indentato di due spazi per i dump di panic. |
| `Display` / `Debug` | Singola riga `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` (`Display`) e dettaglio dei campi su più righe (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — confine di enumerazione con formato stabile. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — confine di conteggio delle allocazioni vive con formato stabile. |

## Stack di chiamata (`CallFrame` e `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

Riesportato da `core.mem.diagnostics`, `CallFrame` rappresenta un frame per valore all'interno di uno stack di chiamata ordinato dal più interno al più esterno:

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Elemento | Firma / Comportamento |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — costruisce un frame non simbolicato da un indirizzo di ritorno grezzo o offset di istruzione VBC (`0` è riservato come sentinella di assenza frame). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — costruisce un frame simbolicato. |
| `is_symbolicated(&self)` | Restituisce `true` quando `function` non è vuoto. |
| `Display` / `Debug` | `Display` formatta `function (file:line:column)` quando è simbolicato, oppure `<unsymbolicated 0xIP>` in caso contrario. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — cattura i frame in ordine dal più interno al più esterno, saltando i primi `skip` frame. |

:::note{title="Funzioni di confine in attesa dei produttori a runtime"}
`live_allocations()`, `live_allocation_count()` e `current_call_stack(skip)` sono confini API con formato stabile i cui hook a runtime lato produttore non sono ancora collegati. Finché non saranno disponibili la tabella globale laterale dell'indice di allocazione e i walker di frame VBC di Livello 0 / DWARF di Livello 1, `live_allocations()` e `current_call_stack(_)` restituiscono un `List` vuoto, mentre `live_allocation_count()` restituisce `0`. Un risultato vuoto indica quindi che il produttore è inattivo, non che esistano zero allocazioni o zero frame.
:::

## Ring di audit delle capability CBGR (`CapEvent` e `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

Laddove `MemHeaderView` fotografa lo stato attuale di un'allocazione, il ring di audit delle capability registra una cronologia limitata delle transizioni di stato CBGR confermate per il debug forense di bug use-after-free, doppia revoca, restringimento delle capability e contatori di riferimenti.

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

Implementa `Display` (nomi in snake-case: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq` ed `Eq`.

| Variante | Transizione registrata |
| --- | --- |
| `Revoke` | CAS `try_revoke` riuscito (generazione incrementata; le race fallite non emettono nulla). |
| `Attenuate` | Restringimento monotonico delle capability tramite `attenuate_capabilities`. |
| `RefIncr` | Incremento del contatore di riferimenti sul percorso lento (i prestiti `&checked` non modificano `ref_count`). |
| `RefDecr` | Decremento del contatore di riferimenti. |
| `GenBump` | `increment_generation` esplicito al riutilizzo del segmento. |
| `EpochAdvance` | Avanzamento globale dell'epoca al wraparound della generazione (`ptr_id == 0`; il delta dell'epoca è portato nei campi `capabilities_before` / `capabilities_after`). |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| Metodo | Firma / Comportamento |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — costruisce un evento non confermato (`seq == 0`). |
| `sequence(&self)` | Restituisce il numero di sequenza monotonico assegnato dal ring (`0` prima del commit). |
| `is_committed(&self)` | Restituisce `self.seq != 0`. |
| `bumped_generation(&self)` | Restituisce `true` per `CapEventKind.Revoke` e `CapEventKind.GenBump`. |
| `modified_capabilities(&self)` | Restituisce `true` per `CapEventKind.Revoke` e `CapEventKind.Attenuate`. |
| `cleared_capabilities(&self)` | Restituisce `self.capabilities_before & !self.capabilities_after`. |
| `format_panic_context(&self)` | Blocco dell'evento di audit indentato di due spazi per i dump di panic. |
| `Display` / `Debug` | Singola riga `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` (`Display`) e dump su più righe (`Debug`). |

### Controlli del ring buffer, registratori e lettori {#ring-buffer-controls-recorders-and-readers}

Riesportati con nomi stabili da `core.mem.cap_audit_ring`:

| Elemento | Firma | Ruolo |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Capacità fissa a potenza di due degli slot del ring di audit globale. |
| `enable_cap_audit` | `fn enable_cap_audit()` | Memorizza con semantica Release il flag di registrazione a runtime su abilitato (idempotente). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Disabilita i nuovi commit; gli eventi già confermati restano leggibili. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Verifica Relaxed sul percorso critico per sapere se la registrazione è attiva. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Restituisce `0` quando disabilitato; altrimenti riserva un numero di sequenza monotonico, pubblica nel ring di slot lock-free e restituisce la sequenza assegnata. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Acquisisce uno snapshot fino a `n` (limitato a `CAP_AUDIT_RING_CAPACITY`) eventi confermati più recenti in ordine crescente di `seq`, saltando gli slot attualmente occupati o sovrascritti. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Restituisce il numero di sequenza più alto riservato dall'avvio del processo. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transizione `CapEventKind.Revoke`. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transizione `CapEventKind.Attenuate`. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transizione `CapEventKind.RefIncr`. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transizione `CapEventKind.RefDecr`. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transizione `CapEventKind.GenBump`. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Registra una transizione globale `CapEventKind.EpochAdvance`. |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## Introspezione dei task asincroni (`TaskInfo` e `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

Riesportati da `core.async.diagnostics`, questi tipi forniscono una proiezione a tipo cancellato dello stato dei task dell'esecutore adatta a tabelle eterogenee di task e ai report di panic.

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

Implementa `Display` (minuscolo: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq` ed `Eq`. `Completed`, `Cancelled` e `Failed` sono stati terminali.

### `TaskInfo` {#taskinfo}

Tutti e cinque i campi di `TaskInfo` sono privati; costruisci i valori tramite `TaskInfo.new` e leggi i campi tramite i getter pubblici seguenti:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Metodo | Firma / Comportamento |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | Restituisce `&TaskId` (chiama `.as_int()` per l'identificativo numerico del task). |
| `state(&self)` | Restituisce `&TaskLifecycleState` — lo stato del ciclo di vita corrente del task. |
| `name(&self)` | Restituisce `&Text` — il nome diagnostico del task (vuoto se senza nome). |
| `poll_count(&self)` | Restituisce `Int` — numero totale di poll completati finora dal task. |
| `last_error(&self)` | Restituisce `&Text` — ultima descrizione di errore registrata (vuota se assente). |
| `is_terminal(&self)` | Restituisce `true` per `Completed`, `Cancelled` o `Failed`; `false` per `Pending`, `Running` o `Parked`. |
| `format_panic_context(&self)` | Blocco del task asincrono indentato di due spazi (include `last_error` quando non è vuoto). |
| `Display` / `Debug` | Singola riga `task[id=...,state=...,polls=...,name=...]` (`Display`) e dump strutturato su più righe (`Debug`). |

## Stato di conformità {#conformance-status}

| Modulo | Stato | Suite di conformità |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — copre `PanicReport.from_info`, `with_thread_name`, i predicati `has_*`, `format_panic_context`, `Display`/`Debug` e la composizione di `Location` sull'interprete. I percorsi di integrazione `with_task`, `with_header` e `with_call_stack` dal vivo, i test dell'ombrello per l'audit delle capability e la parità AOT nativa restano aperti. |

Vedi [convenzione sugli stati](/it/docs/stdlib/status-convention) per le definizioni delle etichette.

## Documentazione correlata {#related-documentation}

- [`core.mem`](/it/docs/stdlib/mem) — allocatore CBGR, `AllocationHeader` e maschere di capability.
- [`core.async`](/it/docs/stdlib/async) — task, esecutori, nursery e cancellazione.
- [`core.tracing`](/it/docs/stdlib/tracing) — tracciamento distribuito compatibile con OpenTelemetry.
- [`core.metrics`](/it/docs/stdlib/metrics) — contatori, gauge e istogrammi compatibili con Prometheus.
- [Diagnostica dei crash](/it/docs/tooling/diagnostics) — report dei crash a livello di toolchain e `verum diagnose`.
