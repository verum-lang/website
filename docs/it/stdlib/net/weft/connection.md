---
sidebar_position: 8
title: Connessione — pipeline HTTP/1.1
description: Ciclo keep-alive HTTP/1.1 per connessione con decodifica dell'input chunked, scadenze di fase, limite alla dimensione del payload, negoziazione della chiusura consapevole del drenaggio e cancellazione a ogni lettura.
status: partial
status_detail: "core-tests/net/weft/connection passa sotto l'interprete coprendo i valori predefiniti e la clonazione di ConnectionConfig e le varianti di ConnError; il servizio HTTP/1.1 end-to-end e la parità AOT nativa richiedono una validazione separata."
locale: "it"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/it/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Pipeline HTTP/1.1 per singola connessione. Un task avviato guida un singolo
flusso `WeftTransport` (TCP semplice, TCP avvolto in TLS o un trasporto personalizzato)
attraverso il ciclo keep-alive finché arrivano richieste, uscendo quando il client
chiude, il listener esegue il drenaggio, una scadenza trascorre oppure il token di cancellazione
viene attivato.

Sorgente: `core/net/weft/connection.vr`.

## Avvio rapido {#quick-start}

Creare una configurazione HTTP/1.1 per singola connessione utilizzando i limiti standard e le scadenze di fase:

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## Riepilogo API {#api-summary}

| Simbolo | Ruolo | Comportamento chiave |
|---|---|---|
| `ConnectionConfig` | Limiti e scadenze per connessione | `default()` imposta dimensione massima richiesta 1 MiB, buffer di lettura 16 KiB, keep-alive attivo, scadenze 5 s intestazioni / 30 s corpo / 60 s inattività; `with_pool` e `with_arena_pool` abilitano slab/arena in pool. |
| `serve_http1<T, S>(...)` | Ciclo della pipeline keep-alive HTTP/1.1 | Verifica `CancellationToken` e il flag `draining` del listener a ogni iterazione, applica le scadenze di fase, imposta `x-weft-submitted-at` e invoca l'`Handler`. |
| `ConnError` | ADT tipizzato per errori di connessione | Distingue `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), sintassi wire malformata (`Parse`) ed errori di I/O del trasporto; implementa `Display`, `Debug`, `PartialEq`, `Eq`. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // predefinito 1 MiB
    public read_buffer_capacity: Int,       // predefinito 16 KiB
    public keep_alive: Bool,                // predefinito true
    public header_deadline_ms: Int,         // predefinito 5_000 (0 disabilita)
    public body_deadline_ms: Int,           // predefinito 30_000 (0 disabilita)
    public idle_deadline_ms: Int,           // predefinito 60_000 (0 disabilita)
    pool: Maybe<Shared<BufferPool>>,        // privato; predefinito Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // privato; predefinito Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` implementa `Clone`. Le sovrascritture a livello di applicazione
passano tramite `WeftApp.with_connection_config(cfg)` (`ListenerConfig.connection` è
privato e `ListenerConfig.with_connection_config` è `public(in core.net.weft)`).
Scegliendo `with_pool` si ottiene in prestito uno slot `BufferHandle` per messaggio e si
replicano le letture in ingresso in tale slab; scegliendo `with_arena_pool` si ottiene
in prestito per richiesta un `ArenaLease` la cui arena si azzera al drop.

## `serve_http1` — il punto di ingresso della pipeline {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

Il runner possiede l'handler per tutta la durata della connessione. Il
ciclo HTTP/1.1 prende in prestito quell'handler a ogni richiesta.

Comportamento:

1. **Controllo del token** all'inizio di ogni iterazione del ciclo. Se cancellato,
   restituisce `Result.Err(ConnError.Cancelled)`.
2. **Controllo del drenaggio** — se il flag `draining` a livello di listener è impostato,
   il keep-alive viene disabilitato per il messaggio successivo in modo che la risposta venga
   contrassegnata con `Connection: close` e il ciclo termini dopo averla scritta.
3. **Lettura della richiesta** — accumula i byte tramite `read_until` con la scadenza
   di fase attiva (`header_deadline_ms` sulla prima richiesta; `idle_deadline_ms`
   prima del primo byte delle successive richieste keep-alive, passando a
   `header_deadline_ms` al primo byte) e alimenta `HttpParser` per ottenere
   `ParseProgress.Done { consumed, body_len, body_start }` oppure `ParseProgress.Error`
   (gli errori di parsing dell'intestazione restituiscono direttamente `ConnError.Parse(e)`
   senza scrivere una risposta `400`). Il superamento di `max_request_size` restituisce
   `413` (`ConnError.TooLarge`); lo scadere di una deadline restituisce `408`
   (`ConnError.ReadTimeout`).
4. **Marcatura del tempo di permanenza** — registra `x-weft-submitted-at` (ms) affinché
   il layer di ammissione CoDel possa calcolare il tempo di coda a valle.
   Qualsiasi valore fornito dal client viene preservato come
   `x-weft-submitted-at-client` per rilevare tentativi di injection.
5. **Lettura del corpo** — content-length o chunked sotto `body_deadline_ms`. Limite rigido
   a `max_request_size`. I corpi troppo grandi restituiscono `413` (`ConnError.TooLarge`),
   i chunk malformati restituiscono `400` (`ConnError.Parse`) e i timeout del corpo restituiscono
   `408` (`ConnError.ReadTimeout`).
6. **Invio** a `app.handle(request)` all'interno di una barriera di panic `try ... recover`.
   Gli errori dell'handler vengono convertiti tramite `IntoResponse`; un panic dell'handler produce un
   generico `500 Internal Server Error` con `Connection: close` senza esporre
   il payload del panic.
7. **Marcatura** di `Connection: keep-alive` oppure `Connection: close` sulla
   risposta in base alla versione HTTP, all'intestazione `Connection` della richiesta,
   alla configurazione del server, al recupero da panic e allo stato di drenaggio.
8. **Scrittura della risposta** — serializza il frame della risposta in `List<Byte>` e lo invia
   tramite `stream.write_frame(out).await`. Gli errori di I/O restituiscono
   `Result.Err(ConnError.IoFailed(e))`.
9. **Continua o ritorna** — la decisione interna sul keep-alive prosegue alla
   richiesta successiva oppure esce in modo pulito con `Result.Ok(())`.

## `ConnError` — errori tipizzati del ciclo di connessione {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // l'errore tipizzato, non Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // protezione da slowloris
    | HandlerError(WeftError);
```

`ConnError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`. Queste varianti non
raggiungono mai il client come byte sul wire — sono classificazioni
interne per logging e metriche. La risposta sul wire è
già stata scritta (o non è stato possibile scriverla) nel momento in cui l'errore
emerge.

## Marcatura del tempo di permanenza {#sojourn-time-stamping}

La marca è un timestamp in millisecondi acquisito quando la connessione inizia
a leggere la richiesta. `CoDelLayer` (`core.net.weft.backpressure`) legge
`x-weft-submitted-at` e calcola `now - stamp` come tempo di permanenza della
richiesta. Quando il tempo di permanenza minimo osservato in una finestra
mobile `interval_ms` (predefinito `100` ms) supera `target_ms` (predefinito `5` ms),
CoDel entra in modalità di scarto e rifiuta le richieste in eccesso con
`WeftError.Overloaded`.

La marca è utile anche per il tracing: la durata dall'accept all'avvio
dell'handler fornisce la profondità della coda senza strumentare i layer intermedi.

## Codifica di trasferimento chunked {#chunked-transfer-encoding}

La decodifica chunked in ingresso passa attraverso `ChunkedDecoder` da
`core.net.http_parser`. Il decodificatore riceve le slice accumulate del buffer
ed emette le varianti di `ChunkProgress`:

- `ChunkOutput { consumed, data_start, data_len }` per il payload di ciascun
  chunk (la connessione accoda `data_len` byte al buffer di output
  del corpo);
- `ChunkEnd { consumed }` dopo il chunk di lunghezza zero e il terminatore dei trailer.
  Il conteggio include la riga vuota finale.
- `ChunkNeedMore` quando servono più byte (la connessione legge
  ulteriori dati dal flusso e rialimenta il decodificatore);
- `ChunkErr(error)` in caso di violazione del protocollo — la connessione scrive
  una risposta 400 e restituisce `ConnError.Parse(error)`.

Il limite rigido sulla dimensione totale del corpo decodificato è `max_request_size`. Un
client malevolo o difettoso non può esaurire la memoria inviando chunk in streaming
all'infinito.

Le risposte lato server usano il framing a content-length fisso; lo streaming
chunked della risposta non è disponibile.

## Decisione sul keep-alive {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Regole:

- Se la configurazione del server disabilita il keep-alive o il listener è
  in drenaggio, restituisce `false`.
- Per HTTP/1.1: keep-alive **a meno che** il client non abbia inviato
  `Connection: close`.
- Per HTTP/1.0: keep-alive **solo se** il client ha inviato
  `Connection: keep-alive`.
- Per altre versioni: nessun keep-alive (HTTP/2 / HTTP/3 usano il proprio
  multiplexing; questo percorso non dovrebbe essere raggiunto).

Il confronto è un `eq_ignore_case` veloce in ASCII sul valore preso in prestito —
nessuna nuova allocazione `Text` per richiesta.

## Propagazione della cancellazione {#cancellation-propagation}

Ogni lettura dell'intestazione e del corpo usa `read_until` con il
`CancellationToken` della connessione e la scadenza di fase attiva. Il flusso:

1. `accept_loop` clona il token a livello di listener nel task
   avviato.
2. `serve_http1` verifica `token.is_cancelled()` all'inizio di ogni iterazione del ciclo.
3. All'interno di `read_until`, ogni poll verifica `token.throw_if_cancelled()` e la
   scadenza di fase prima di chiamare `poll_transport_read`.
4. Anche i punti `await` dell'handler possono osservare lo stesso token quando
   propagato tramite `provide CancellationToken = ...`.

Quando viene richiesto l'arresto, ogni connessione inattiva o in lettura osserva
la cancellazione al poll successivo o entro `idle_deadline_ms` / `header_deadline_ms`,
mentre un `write_frame` attivo termina la trasmissione della propria risposta a meno che il
trasporto non fallisca o sia chiuso a metà.

## Limitazioni note {#known-limitations}

- Le risposte lato server usano il framing a `Content-Length` fisso; lo streaming chunked della risposta non è implementato in `serve_http1`.
- Il pipelining delle richieste HTTP/1.1 (più richieste contemporaneamente in volo su un singolo flusso TCP) non è supportato.
- Gli upgrade del protocollo HTTP (come WebSocket) sono gestiti separatamente da `WsServer` anziché essere aggiornati sul posto da `serve_http1`.

## Documentazione correlata {#related-documentation}

- [Listener](./listener)
- [Trasporto](./transport)
- [TLS](../tls/)
