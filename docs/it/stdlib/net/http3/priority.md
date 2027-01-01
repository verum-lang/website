---
sidebar_position: 4
title: "Priorità HTTP (RFC 9218)"
description: "Valori H3Priority tipizzati, parsing di Structured-Header Priority, frame PRIORITY_UPDATE e ordinamento dello scheduler."
status: partial
status_detail: "Il parsing e la codifica delle priorità RFC 9218 e i tipi PRIORITY_UPDATE in core.net.h3.priority dispongono di copertura parziale di conformità nell'interprete in core-tests/net/h3/priority; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/http3/priority"
canonicalSha256: "e77e15417c15a2ac"
slug: "/it/docs/stdlib/net/http3/priority"
---

# Priorità HTTP — RFC 9218 {#http-priority-rfc-9218}

RFC 9218 definisce uno schema di priorità HTTP trasversale alle versioni che
sostituisce l'albero delle dipendenze deprecato di HTTP/2. `core.net.h3.priority`
fornisce il parser wire, l'encoder, il modello tipizzato `H3Priority` e le
strutture dati dei frame `PRIORITY_UPDATE`.

## Avvio rapido {#quick-start}

```verum
mount core.net.h3.priority.{
    H3Priority, PriorityUpdate, PriorityUpdateTarget,
    parse_header, encode_header,
};

fn main() {
    // Analizza un header Priority Structured Field e confrontalo con il valore predefinito RFC (u=3, i=false).
    let urgent = parse_header("u=0, i".as_bytes()).unwrap();
    assert_eq(urgent.urgency(), 0_u8);
    assert(urgent.is_incremental());
    assert(urgent.beats(&H3Priority.default()));

    // La codifica canonica wire esegue il round-trip senza alterazioni.
    let wire = encode_header(&urgent);
    let reparsed = parse_header(wire.as_slice()).unwrap();
    assert_eq(reparsed.urgency(), 0_u8);

    // Un'urgenza fuori intervallo viene limitata a MAX_URGENCY (7); PRIORITY_UPDATE incorpora i byte dell'header.
    let bg = H3Priority.new(99_u8, false);
    assert_eq(bg.urgency(), 7_u8);
    let upd = PriorityUpdate.with_priority(PriorityUpdateTarget.RequestStream(4_u64), &urgent);
    assert_eq(upd.priority().unwrap().urgency(), 0_u8);
    print(f"h3 priority ok: wire={wire.len()}B\n");
}
```

## `H3Priority` {#h3priority}

`DEFAULT_URGENCY` è `3_u8` e `MAX_URGENCY` è `7_u8`.

- `H3Priority.default()` restituisce urgenza `3_u8` con consegna incrementale `false`.
- `H3Priority.new(urgency: UInt8, incremental: Bool)` limita `urgency > 7_u8` a
  `7_u8` (`0_u8` è l'urgenza massima; `7_u8` è il traffico in background).
- `p.urgency() -> UInt8` e `p.is_incremental() -> Bool` leggono i campi privati.
- `p.beats(&other) -> Bool` definisce l'ordine di preferenza dello scheduler:
  vince l'urgenza minore; a parità di urgenza, il traffico non incrementale
  (`false`) batte quello incrementale (`true`).

### Riepilogo API {#api-summary}

| Simbolo | Firma / Ruolo | Comportamento |
|---|---|---|
| `H3Priority.default()` | `() -> H3Priority` | Restituisce i valori predefiniti RFC 9218 urgenza `3_u8`, `incremental = false`. |
| `H3Priority.new(u, inc)` | `(UInt8, Bool) -> H3Priority` | Limita l'urgenza superiore a `7_u8` (`MAX_URGENCY`) fino a `7_u8`. |
| `p.urgency()` / `p.is_incremental()` | `(&self) -> UInt8` / `Bool` | Funzioni di accesso in sola lettura ai campi privati di priorità. |
| `p.beats(&other)` | `(&self, &H3Priority) -> Bool` | Preferenza stretta dello scheduler (prima `u` minore, poi non incrementale). |
| `parse_header(bytes)` | `(&[Byte]) -> Result<H3Priority, PriorityParseError>` | Analizza il dizionario Structured Field RFC 9218 (`u=0..7`, `i`, `i=?0/?1`). |
| `encode_header(&p)` | `(&H3Priority) -> List<Byte>` | Codifica i byte canonici del valore dell'header `Priority` (`u=<d>`, più `, i` quando incrementale). |
| `PriorityUpdate.with_priority(target, &p)` | `(PriorityUpdateTarget, &H3Priority) -> PriorityUpdate` | Costruisce un payload `PRIORITY_UPDATE` indirizzato a uno stream di richiesta o a un ID push. |
| `update.priority()` | `(&self) -> Result<H3Priority, PriorityParseError>` | Decodifica il campo `field_value` incorporato nuovamente in `H3Priority`. |

## Header `Priority` (§4) {#priority-header-4}

L'header wire è un dizionario Structured Field:

```text
priority: u=3, i
priority: u=0               // massima urgenza, non incrementale
priority: u=6, i=?0         // esplicitamente non incrementale
```

Usa `parse_header` ed `encode_header` per eseguire il round-trip dei valori degli header (vedi [Avvio rapido](#quick-start)).

### Regole di parsing (`parse_header`) {#parsing-rules-parseheader}

- Le chiavi `u` o `i` omesse assumono i valori predefiniti `urgency = 3_u8` e
  `incremental = false`.
- I valori di urgenza a singola cifra fuori da `0..=7` (`u=8`, `u=9`)
  restituiscono `PriorityParseError.UrgencyOutOfRange(Int)`.
- Supporta il sottoinsieme compatto RFC 9218 (`u=<digit>`, `i`, `i=?1`,
  `i=?0`, separatori virgola/spazio bianco); chiavi sconosciute o token
  malformati restituiscono `PriorityParseError.Malformed`.
- `core.net.weft.h3_priority` di Weft espone la funzione libera `extract(&req)`
  accanto a `PrioritySlot.from_header_value(bytes)`, ripiegando su
  `PrioritySlot.default()` ogni volta che l'header è assente o fallisce il
  parsing, con `is_explicit()`, `into_h3_priority()` e `before(&other)`.

## Frame `PRIORITY_UPDATE` (§7) {#priorityupdate-frame-7}

Client e server possono riprioritizzare uno stream attivo o un push sullo stream
di controllo tramite i tipi di frame di estensione RFC 9218 `0xF0700` (stream di
richiesta) e `0xF0701` (ID push):

```verum
public const PRIORITY_UPDATE_REQUEST: UInt64 = 0xF0700_u64;
public const PRIORITY_UPDATE_PUSH:    UInt64 = 0xF0701_u64;

public type PriorityUpdateTarget is
      RequestStream(UInt64)
    | PushId(UInt64);

public type PriorityUpdate is {
    target: PriorityUpdateTarget,
    field_value: List<Byte>,
};

implement PriorityUpdate {
    public fn priority(&self) -> Result<H3Priority, PriorityParseError>;
    public fn with_priority(target: PriorityUpdateTarget, p: &H3Priority)
        -> PriorityUpdate;
}
```

HTTP/3 non ha alcun albero delle dipendenze RFC 7540, quindi `core.net.h3.frame`
non riserva una costante dedicata per `SETTINGS_NO_RFC7540_PRIORITIES` (`0x09`)
di HTTP/2; qualsiasi voce `0x09` fornita dal peer viene preservata all'interno
di `H3Settings` (osservabile tramite `to_entries(&self)`; il campo sottostante
`extras` è privato).

## Integrazione con lo scheduler {#scheduler-integration}

`core.net.h3.priority` modella ed esegue il parsing dei segnali di priorità
senza riordinare autonomamente la coda di invio. `core.net.h3.server` e
`core.net.h3.client` emettono attualmente le risposte in ordine di
completamento; gli scheduler e il middleware Weft consumano esplicitamente
`H3Priority.beats(&other)` oppure `PrioritySlot.before(&other)`:

1. L'urgenza minore trasmette per prima.
2. All'interno della stessa urgenza, gli stream non incrementali trasmettono prima
   degli stream incrementali.
3. I pareggi tra uguale urgenza e flag incrementale sono risolti dalla policy
   dello scheduler del chiamante (ad esempio, round-robin).

## Vedi anche {#see-also}

- [Panoramica `core.net.h3`](/it/docs/stdlib/net/http3/) — mappa dei moduli e stato di conformità.
- [Frame HTTP/3](/it/docs/stdlib/net/http3/frames) — frame di estensione dello stream di controllo.
- [`core.net.weft`](/it/docs/stdlib/net/weft/overview) — integrazione di `core.net.weft.h3_priority.PrioritySlot`.
