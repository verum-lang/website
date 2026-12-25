---
sidebar_position: 7
title: cache
description: "Sottosistema di cache astratto — protocollo CacheBackend, modelli di valori ed errori, helper tipizzati e adattatore Redis."
status: regression-only
locale: "it"
canonicalId: "stdlib/cache"
canonicalSha256: "6f8fbade8891458c"
slug: "/it/docs/stdlib/cache"
---

# `core.cache` — Sottosistema di cache astratto {#core-cache-abstract-cache-subsystem}

`core.cache` fornisce un'interfaccia di cache indipendente dal backend. I consumatori
programmano contro il protocollo `CacheBackend` e scelgono al momento della costruzione
un adattatore concreto (attualmente `RedisCacheAdapter` su `core.redis`).

Ciò separa *cosa* metti in cache (la superficie del protocollo) da *dove*
risiede (l'implementazione del backend), consentendo al codice chiamante di rimanere indipendente
da uno specifico archivio.

## Struttura {#layout}

| File | Contenuto |
|---|---|
| `mod.vr` | Riesportazioni pubbliche (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, helper tipizzati) |
| `types.vr` | Protocollo `CacheBackend`, modelli di valori/TTL/errori e funzioni helper generiche |
| `adapters/mod.vr` | Modulo ombrello degli adattatori |
| `adapters/redis.vr` | `RedisCacheAdapter` su `core.redis` |

Disciplina di composizione: gli adattatori non reimplementano aspetti a livello di
protocollo. Delegano al sottosistema multiuso sottostante
(come `core.redis` per Redis) ed espongono soltanto la superficie sagomata su
`CacheBackend`. Ulteriori backend appartengono a `core/cache/adapters/<name>.vr`
senza richiedere modifiche ai chiamanti.

## Modello dei valori {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // payload di byte grezzi
    | TextValue(Text)                // stringa UTF-8 (tipicamente JSON)
    | Counter(Int)                   // contatore monotono — INCR/DECR atomico
    | StringSet(List<Text>);         // insieme di stringhe (gruppi di tagging / invalidazione)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // nessuna scadenza
    | Seconds(Int { >= 1 })          // scade dopo N secondi
    | Millis(Int { >= 1 });          // precisione sub-secondo

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` esporta inoltre tre helper di ispezione di valori e TTL:

- `cache_value_kind(&CacheValue) -> Text` — restituisce `"Bytes"`, `"TextValue"`,
  `"Counter"` oppure `"StringSet"`.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — restituisce `Maybe.None` per
  `Persistent`, arrotonda `Millis` per eccesso a secondi interi tramite `(ms + 999) / 1000`.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — restituisce `Maybe.None` per
  `Persistent` o la durata in millisecondi altrimenti.

Nota sulla fedeltà del backend: in `RedisCacheAdapter`, `set` codifica `Bytes`,
`TextValue` (UTF-8) e `Counter` (testo decimale) in valori stringa Redis, e
`get` / `mget` restituiscono i valori memorizzati come `CacheValue.Bytes`. Passare
`CacheValue.StringSet` a `RedisCacheAdapter.set` o `set_if_absent` restituisce
`CacheError.Encoding`; usa direttamente `core.redis.commands.sadd` per gli insiemi Redis.

## Modello degli errori {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // chiave assente o scaduta
    | Network(Text)                                          // raggiungibilità del backend
    | Encoding(Text)                                         // serializzazione / deserializzazione
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // il valore ha superato il limite del backend
    | InvalidKey(Text)                                       // la chiave viola i vincoli del backend
    | Backend(Text);                                         // errore generico specifico del backend
```

Un backend segnala i tipi richiesto e memorizzato nei campi pubblici `expected` e
`found` di `CacheError.TypeMismatch`. `RedisCacheAdapter` converte
`RedisError.TypeMismatch` preservando entrambi i campi, mappa direttamente `NotFound` e
`Network`, e incapsula gli errori `Auth`, `InvalidReply`, `RedirectLoop` e
`Backend` in `CacheError.Backend`.

`Display` e `Debug` formattano ciascuna variante per la registrazione nei log.

## Protocollo `CacheBackend` {#cachebackend-protocol}

Ogni backend concreto implementa queste otto primitive `async`:

```verum
public type CacheBackend is protocol {
    async fn get(&self, key: &Text) -> Result<Maybe<CacheValue>, CacheError>;
    async fn set(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<(), CacheError>;
    async fn set_if_absent(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn delete(&self, key: &Text) -> Result<Int, CacheError>;
    async fn mget(&self, keys: &List<Text>) -> Result<List<Maybe<CacheValue>>, CacheError>;
    async fn incr_by(&self, key: &Text, delta: Int) -> Result<Int, CacheError>;
    async fn expire(&self, key: &Text, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn ping(&self) -> Result<(), CacheError>;
};
```

| Primitiva | Scopo |
|---|---|
| `get(&self, key)` | Recupera il valore per chiave; `Maybe.None` se assente o scaduto |
| `set(&self, key, value, ttl)` | Memorizza il valore con TTL; sostituisce la voce esistente |
| `set_if_absent(&self, key, value, ttl)` | Memorizza solo se la chiave è assente; restituisce `true` quando memorizzato |
| `delete(&self, key)` | Elimina la chiave; restituisce il numero di chiavi rimosse (`0` o `1`) |
| `mget(&self, keys)` | Recupera più chiavi; restituisce una voce per chiave nell'ordine della richiesta |
| `incr_by(&self, key, delta)` | Incremento atomico del contatore; crea a `0` se assente |
| `expire(&self, key, ttl)` | Aggiorna il TTL (`Persistent` rimuove la scadenza); `false` se la chiave è assente |
| `ping(&self)` | Controllo di integrità andata e ritorno |

Le operazioni di livello superiore sono fornite come funzioni `async` generiche autonome in
`core.cache` (anziché metodi predefiniti del protocollo):

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (esegue `get` seguito da `delete` quando presente)

Costruisci `RedisCacheAdapter` (`core.cache.adapters.redis`) con
`from_client(client: RedisClient)` o
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>`.
Nota che `RedisCacheAdapter.set_if_absent` chiama `set_nx` seguito da `pexpire`
quando viene richiesto un TTL finito (due comandi Redis anziché un singolo
`SET ... NX PX`).

## Stato {#status}

| File | Stato | Note |
|---|---|---|
| `mod.vr` | **non documentato** | Solo riesportazioni |
| `types.vr` | **solo regressione** | Protocollo, modello di valori/errori ed helper — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **non documentato** | Delega a `core.redis` |

## Contratto degli adattatori per nuovi backend {#adapter-contract-for-new-backends}

Per aggiungere un backend `XYZ`:

1. Aggiungi `core/cache/adapters/xyz.vr`.
2. Implementa `CacheBackend` per `XyzAdapter`.
3. Delega a `core.xyz` (il sottosistema multiuso) per gli aspetti a livello di
   protocollo — pool di connessioni, tentativi ripetuti, oscuramento dei dati sensibili.
4. Esponi soltanto i metodi sagomati su `CacheBackend`.
5. Aggiungi un test di regressione sotto `core-tests/cache/xyz/` che eserciti
   l'intero insieme di primitive rispetto a uno stub di backend.

Il protocollo `CacheBackend` costituisce il confine: i chiamanti restano disaccoppiati
dall'adattatore scelto e ciascun adattatore resta concentrato sulla traduzione delle
chiamate `CacheBackend` verso il proprio client sottostante.
