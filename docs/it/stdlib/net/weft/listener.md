---
sidebar_position: 5
title: Listener — ciclo di accept, arresto in due fasi, SO_REUSEPORT
description: Listener TCP con ciclo di accept condiviso, protocollo ConnectionRunner per varianti HTTP/1.1 in chiaro e TLS, drenaggio graduale più arresto immediato, isolamento per task di connessione e applicazione del budget di concorrenza.
status: partial
status_detail: "core-tests/net/weft/listener passa sotto l'interprete coprendo i builder di ListenerConfig, il rilascio RAII al drop di ConnectionLimiter e i limiti di PerIpLimiter; il servizio nativo completo su socket e l'arresto controllato richiedono una validazione separata."
locale: "it"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/it/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

Il listener gestisce il ciclo di vita bind / accept. Il comportamento per singola
connessione è configurabile tramite il protocollo `ConnectionRunner`, così che
uno stesso ciclo di accept guidi le varianti TCP semplice (`Server<H>.serve()`),
con terminazione TLS (`Server<H>.serve_tls(tls)` tramite `TlsHttp1Runner<H>`) e
HTTP/2 in chiaro prior-knowledge (`Server<H>.serve_h2c(limits)` tramite
`Http2cRunner<H>`) senza duplicazione di codice.

Sorgente: `core/net/weft/listener.vr`.

## Avvio rapido {#quick-start}

Configurare un `ListenerConfig` con la durata di grazia per il drenaggio, `SO_REUSEPORT` e i limiti di concorrenza per singolo IP:

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## Riepilogo API {#api-summary}

| Simbolo | Ruolo | Comportamento chiave |
|---|---|---|
| `ListenerConfig` | Configurazione del ciclo di accept e drenaggio | `default()` imposta 10.000 connessioni massime, 30 s di grazia per il drenaggio, limite di 100 per IP; i builder `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`, `with_io_uring_strategy`. |
| `ConnectionRunner` | Protocollo collegabile per connessione | `run(&self, stream, peer)` guida le connessioni accettate; `refuse_overloaded(&self, stream)` rifiuta le connessioni quando i budget sono esauriti. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Runner di protocollo integrati | HTTP/1.1 in chiaro (avvia un writer `503` limitato a 1 s in sovraccarico), HTTP/1.1 con terminazione TLS e scaffold h2c prior-knowledge (attualmente restituisce `501 Not Implemented`). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Primitive per il budget di concorrenza | Contatori globali e per IP delle connessioni attive con rilascio RAII al drop. |

:::caution{title="Copertura di listener e arresto"}

I controlli mirati sull'interprete e sul backend nativo preservano i valori memorizzati tramite
`Shared<AtomicBool>` e `Shared<AtomicInt>`. Questi controlli atomici non
dimostrano un ciclo di vita completo di listener, cancellazione o arresto.

I controlli HTTP dell'interprete coprono le risposte binarie, le scadenze delle intestazioni e la
cancellazione prima della lettura. La durata della guardia dei mutex resta incompleta e la
propagazione della cancellazione nativa e il servizio end-to-end richiedono una
validazione separata. Considerare le API seguenti come contratti soggetti a tali limiti; si vedano
[copertura dei backend asincroni](/it/docs/stdlib/async#backend-coverage) e
[durata delle guardie](/it/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` usa un limite di 10.000 connessioni, impostazioni
di connessione HTTP/1 predefinite, un periodo di grazia per il drenaggio di 30 secondi e un limite
per IP di 100. `max_connections()` legge il limite di connessioni configurato.

Su un `WeftApp`, `with_max_connections(n)`, `with_connection_config(cfg)` e
`with_listener_config(cfg)` configurano i budget di connessione e le impostazioni
per connessione (`listener_config()` prende in prestito la configurazione risultante).
Su `ListenerConfig`, `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max` e
`with_io_uring_strategy` configurano l'arresto graduale, la condivisione della porta,
i limiti per peer e la selezione della strategia di accept su Linux.

## `ConnectionRunner` — strategia per connessione collegabile {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// Guida una connessione accettata fino al completamento. Possiede lo stream.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Rifiuta una connessione perché il budget a livello di listener è
    /// esaurito. Invocato in modo sincrono nel ciclo di accept;
    /// viene eseguito sul task di accept, non su uno avviato.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Chi implementa il protocollo decide:

- se avvolgere il socket in TLS o in qualsiasi altro trasporto,
- quale protocollo parlare (HTTP/1.1, HTTP/2 tramite ALPN, WebSocket),
- cosa rispondere a un client rifiutato per sovraccarico.

La libreria standard include due implementazioni HTTP/1.1:

- `PlainHttp1Runner<H>` — HTTP/1.1 in chiaro, rifiuta il sovraccarico con
  un `503 Service Unavailable` minimale.
- `TlsHttp1Runner<H>` — avvolge lo stream in TLS prima di HTTP/1.1,
  chiude silenziosamente i socket in sovraccarico (non può parlare in chiaro).

Oltre a `Http2cRunner<H>` per le connessioni HTTP/2 in chiaro prior-knowledge (legge
direttamente il preface client HTTP/2 di 24 byte; attualmente è uno scaffold che
risponde `501 Not Implemented` senza effettuare il dispatch ad `app`).

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>` implementa `ConnectionRunner`, `Clone` e (per
`H: Send + Sync`) `Send` e `Sync`. `run` chiama `serve_http1` da
`core.net.weft.connection`. `refuse_overloaded` avvia un task distaccato con un
timeout di 1.000 ms per scrivere una risposta fissa `503 Service Unavailable` senza
bloccare nuove accept.

## `accept_loop` — nucleo condiviso per ogni variante di server Weft {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Generico sul runner — polimorfismo a costo zero tramite
monomorfizzazione, nessun oggetto di protocollo boxed sul percorso critico. Il ciclo:

1. Controlla il token di cancellazione; esce se cancellato.
2. Controlla il flag `draining`; esce se è stato richiesto il drenaggio.
3. Chiama `listener.accept_cancellable(&token)`. In caso di errore diverso dalla
   cancellazione (`EMFILE`, ecc.) attende 10 ms prima di riprovare.
4. In caso di successo, il ciclo di accept cerca il peer nella propria mappa e
   acquisisce uno slot per peer, quindi uno slot di connessione globale. Una connessione
   rifiutata passa a `runner.refuse_overloaded`.
5. Il task della connessione riceve il proprio ticket e un runner che condivide
   l'handler. Il drop del ticket rilascia i contatori. La mappa dei peer
   rimane nel ciclo di accept.

Dopo l'uscita dal ciclo, esegue il drenaggio: attende il completamento delle connessioni attive
fino a `drain_grace_ms` (basato su polling, tick da 50 ms).

## `Server<H>` — server HTTP/1.1 su TCP semplice {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Associa un listener TCP e lo avvolge con l'handler fornito.
    /// Rispetta config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Drenaggio graduale: smette di accettare nuove connessioni e segnala alle
    /// connessioni keep-alive di marcare `Connection: close` al prossimo giro.
    public fn begin_drain(&self)

    /// Arresto completo: drenaggio più cancellazione del token. Gli handler in esecuzione
    /// rilevano la cancellazione al prossimo punto await.
    public fn shutdown(&self)

    /// Esegue HTTP/1.1 in chiaro finché il token non si attiva o il listener non completa il drenaggio.
    public async fn serve(self) -> Result<(), Text>

    /// Esegue HTTP/1.1 con terminazione TLS utilizzando `TlsHttp1Runner<H>`.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Esegue HTTP/2 in chiaro prior-knowledge utilizzando `Http2cRunner<H>`.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## Connessioni WebSocket {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` acquisisce la proprietà di un
handler. Ogni connessione accettata passa la propria `WsSession` al metodo
`on_connect` di quell'handler. Un contatore memorizzato nell'handler osserva
quindi ogni sessione servita da quel server. Il tipo dell'handler deve implementare
`WsHandler`, `Send` e `Sync` e soddisfare `'static`. Può mantenere uno stato
che non implementa `Clone`.

## Arresto in due fasi {#two-phase-shutdown}

Stadio 1 — `begin_drain()`:

- Il flag `draining` passa a `true`.
- Il ciclo di accept verifica il flag all'inizio di ogni iterazione ed esce.
- Le connessioni keep-alive esistenti rilevano il flag al messaggio
  HTTP/1.1 successivo e imprimono `Connection: close` sulla risposta,
  così che il client si disconnetta in modo pulito dopo un altro roundtrip.

Stadio 2 — `shutdown()`:

- Chiama `begin_drain()`.
- Cancella il token di cancellazione.
- I task di connessione già in esecuzione osservano la cancellazione al successivo
  punto `.await` sensibile alla cancellazione tramite il token clonato del listener.
- Dopo un polling fino a `drain_grace_ms` (intervalli di 50 ms), `accept_loop`
  restituisce `Result.Ok(())` anche se i task di connessione distaccati non sono ancora usciti.

Le due fasi offrono agli operatori una scelta: un drenaggio morbido (nessuna nuova
connessione, termina quelle attive) rispetto a un arresto netto (cancella tutto
con periodo di grazia).

## Passaggio di consegne blue/green con `SO_REUSEPORT` {#soreuseport-blue-green-handoff}

Quando configurato con `.with_reuseport(true)` (`ListenerConfig.reuseport` è
privato), `ListenerConfig.bind_listener` esegue il bind tramite `TcpListener.bind_reuseport`,
consentendo a più processi di associarsi alla stessa porta. Schema:

1. Il nuovo processo si avvia con `reuseport: true`. Sia il vecchio sia il nuovo
   processo accettano connessioni simultaneamente.
2. Il nuovo processo si annuncia pronto, il vecchio processo inizia il drenaggio.
3. Dopo che il vecchio processo ha drenato tutte le connessioni attive, termina.
4. Il nuovo processo ora possiede la porta.

Zero connessioni perse, nessuna interruzione del listener.

Per QUIC / UDP, lo schema analogo utilizza un router eBPF per connection-ID
affinché le connessioni QUIC esistenti continuino a raggiungere il vecchio
processo mentre quelle nuove vanno al nuovo processo. Questo supporto di instradamento
eBPF per connection-ID per QUIC non è ancora implementato.

## Propagazione della cancellazione {#cancellation-propagation}

La durata di una connessione è delimitata da:

- il token di cancellazione a livello di listener (`shutdown()`),
- il `ConnectionConfig.idle_deadline_ms` per connessione imposto da `read_until` all'interno di `serve_http1`,
- il `TimeoutLayer.ms(N)` per richiesta,
- gli errori a livello di protocollo (RST, GOAWAY).

Il token del listener viene clonato in ogni task di connessione avviato.
Quando il token a livello di listener viene cancellato, ogni connessione attiva
lo rileva al suo prossimo `.await` — `read_cancellable`,
`write_cancellable`, ricezioni da canale, attese di timer — tutti verificano il
token. Questi sono i confini di propagazione previsti; la piena correttezza nativa di
arresto e pulizia rimane soggetta ai limiti di copertura indicati sopra.

## Limitazioni note {#known-limitations}

- I controlli atomici e HTTP mirati sull'interprete non dimostrano la piena correttezza nativa di servizio o arresto (si veda l'avviso precedente).
- L'accept multi-shot con `io_uring`, i buffer fissi registrati e l'invio zero-copy richiedono ulteriori intrinsic del kernel su Linux.
- L'instradamento eBPF per connection-ID per riavvii blue/green UDP/QUIC senza interruzioni non è implementato.

## Documentazione correlata {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connessione — pipeline HTTP/1.1](./connection)
- [WeftApp](./overview)
