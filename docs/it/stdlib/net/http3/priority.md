---
sidebar_position: 4
title: "Priorità HTTP (RFC 9218)"
description: "Valore Priority in Structured Header, frame PRIORITY_UPDATE e integrazione con lo scheduler."
locale: "it"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "d884a01e18ba6420"
slug: "/it/docs/stdlib/net/http3/priority"
---

# Priorità HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 definisce un piccolo schema di priorità trasversale alle versioni che
sostituisce l'albero delle dipendenze dei flussi di HTTP/2. Lo stesso schema si applica
a HTTP/2 (RFC 9113 §5.3.2) e HTTP/3 (`core.net.h3.priority`).

## Priorità tipizzata {#typed-priority}

`DEFAULT_URGENCY` è `3_u8` e `MAX_URGENCY` è `7_u8`.
`H3Priority.default()` restituisce urgenza `3_u8` con consegna incrementale
disabilitata (`false`). `H3Priority.new(urgency, incremental)` forza le urgenze
superiori a `7_u8` a `7_u8`, con `0_u8` come priorità massima e `7_u8` per il
traffico in background. Usa `urgency()` e `is_incremental()` per leggere i valori,
e `beats(&other)` per confrontare due priorità (vince l'urgenza minore; i pareggi favoriscono
il traffico non incrementale).

## Header Priority (§4) {#priority-header-4}

La forma wire è un dizionario Structured Field emesso negli header di richiesta o
di risposta:

```
priority: u=3, i
priority: u=0               ← massima urgenza, non incrementale
priority: u=6, i=?0         ← esplicito "non incrementale"
```

Parser e codificatore:

```verum
mount core.net.h3.priority.{H3Priority, parse_header, encode_header};

fn roundtrip_priority() {
    let p = parse_header("u=0, i".as_bytes()).unwrap();
    assert(p.urgency() == 0_u8);
    assert(p.is_incremental());

    let hdr_value = encode_header(&p);       // byte dell'header codificati
    assert(parse_header(hdr_value.as_slice()).unwrap().urgency() == 0_u8);
}
```

Regole di parsing in `core.net.h3.priority.parse_header`:

- Le chiavi `u` o `i` mancanti ricadono sui valori predefiniti RFC 9218 (`urgency = 3_u8`,
  `incremental = false`).
- I valori di urgenza a cifra singola fuori da `0..=7` (`u=8`, `u=9`) restituiscono
  `PriorityParseError.UrgencyOutOfRange(Int)`.
- Il parser implementa il sottoinsieme minimo RFC 9218 (`u=<digit>`, `i`, `i=?1`,
  `i=?0` e virgole separate da spazi); chiavi di dizionario sconosciute o
  token malformati restituiscono `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority.PrioritySlot` di Weft (`extract(&req)` /
  `PrioritySlot.from_header_value(bytes)`) ricade su `PrioritySlot.default()`
  ogni volta che l'header è assente o `parse_header` fallisce. Usa `is_explicit()` per
  verificare se è stato utilizzato un header analizzato, `into_h3_priority()` per ottenere
  `H3Priority` e `before(&other)` per confrontare gli slot.

Vedi [`priority_rfc9218`](#references).

## Frame PRIORITY_UPDATE (§7) {#priorityupdate-frame-7}

Client e server possono aggiornare in qualsiasi momento la priorità di un flusso o
di un push pendente tramite un frame sul flusso di controllo:

```
PRIORITY_UPDATE (flussi di richiesta) — tipo frame 0xF0700
PRIORITY_UPDATE (push ID)             — tipo frame 0xF0701

Frame Payload {
    Prioritized Element ID (i),     ← stream_id o push_id
    Priority Field Value (..)       ← byte Structured-Header
}
```

I tipi di frame sono interi a lunghezza variabile QUIC a 4 byte che segnalano un
frame di estensione che i peer possono ignorare se non supportato (RFC 9114 §7.2.8).

Tipi e costanti in `core.net.h3.priority`:

```verum
public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,        // byte grezzi del valore del campo Priority
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}

public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;
```

## Interazione con SETTINGS {#settings-interaction}

RFC 9218 §5.1 definisce `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`, valore `1`) affinché
i peer HTTP/2 segnalino che il precedente albero delle dipendenze dei flussi RFC 7540 è
disabilitato a favore di RFC 9218. HTTP/3 non possiede un albero delle dipendenze dei flussi RFC 7540,
quindi `core.net.h3.frame` non definisce una costante dedicata per `0x09`; qualsiasi
voce `0x09` annunciata dal peer passa attraverso `H3Settings.extras`.

## Integrazione con lo scheduler {#scheduler-integration}

`core.net.h3.priority` è un codec wire e un modello di priorità — non
esegue autonomamente la pianificazione delle code di invio. L'ordinamento è espresso da
`H3Priority.beats(&other)` (e incapsulato per i gestori Weft da
`PrioritySlot.before(&other)`):

```
1. L'urgenza minore invia per prima.
2. A parità di urgenza, il traffico non incrementale invia prima di quello incrementale.
3. I pareggi tra urgenza e flag incrementale uguali sono lasciati allo scheduler (es. round-robin).
```

`core.net.h3.server` e `core.net.h3.client` attualmente emettono le risposte in
ordine di completamento e non riordinano automaticamente i flussi in uscita in base a `H3Priority`;
gli scheduler e gli strati Weft consumano `H3Priority` / `PrioritySlot`
esplicitamente.

## Riferimenti {#references}

- `core/net/h3/priority.vr`
- `vcs/specs/L2-standard/net/h3/priority_rfc9218.vr`
- `vcs/specs/L2-standard/net/h3/priority_typecheck.vr`
