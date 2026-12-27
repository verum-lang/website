---
sidebar_position: 5
title: Listener — ciclo di accept, arresto in due fasi, SO_REUSEPORT
description: Listener TCP con ciclo di accept condiviso, protocollo ConnectionRunner per varianti HTTP/1.1 in chiaro e TLS, drenaggio graduale più arresto immediato, isolamento per task di connessione e applicazione del budget di concorrenza.
status: unverified
status_detail: "Il ciclo di accept, ConnectionRunner, PlainHttp1Runner, il drenaggio/arresto in due fasi e il binding SO_REUSEPORT sono implementati in core.net.weft.listener; il servizio nativo completo e il ciclo di vita dell'arresto richiedono una validazione separata."
locale: "it"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "0edbf394c64c64dd"
slug: "/it/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

Il listener gestisce il ciclo di vita bind / accept. Il comportamento per singola
connessione è configurabile tramite il protocollo `ConnectionRunner`, così che
uno stesso ciclo di accept guidi le varianti TCP semplice (`Server<H>`),
con terminazione TLS (`TlsServer<H>`) e upgrade HTTP/2 in chiaro
(`Http2cRunner`) senza duplicazione di codice.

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
| `ListenerConfig` | Configurazione del ciclo di accept e drenaggio | `default()` imposta 10.000 connessioni massime, 30 s di grazia per il drenaggio, limite di 100 per IP; i builder `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max`. |
| `ConnectionRunner` | Protocollo collegabile per connessione | `run(&self, stream, peer)` guida le connessioni accettate; `refuse_overloaded(&self, stream)` rifiuta le connessioni in modo sincrono quando i budget sono esauriti. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner` | Runner di protocollo integrati | HTTP/1.1 in chiaro (invia `503` in sovraccarico), HTTP/1.1 con terminazione TLS e upgrade HTTP/2 in chiaro sul ciclo di accept condiviso. |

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

Su un `WeftApp`, `with_max_connections(n)` imposta tale limite e
`with_connection_config(cfg)` seleziona le impostazioni per connessione. Ciascun
builder preserva l'altra impostazione. `listener_config()` prende in prestito la
configurazione del listener risultante. Su `ListenerConfig`, `with_drain_grace_ms`,
`with_reuseport` e `with_per_ip_max` configurano l'arresto graduale, la condivisione della porta
e i limiti per peer.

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

Oltre a `Http2cRunner` per l'upgrade HTTP/2 in chiaro.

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

`run` chiama `serve_http1` da `core.net.weft.connection`.
`refuse_overloaded` scrive una risposta 503 fissa e poi rilascia la connessione.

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

    /// Esegue finché il token non si attiva o il listener non completa il drenaggio.
    public async fn serve(self) -> Result<(), Text>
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
- Gli handler già in esecuzione vedono la cancellazione al successivo punto
  `.await`, propagata tramite l'albero di cancellazione della nursery della
  connessione.
- Dopo `drain_grace_ms` di attesa, eventuali task ancora in esecuzione vengono
  eliminati (la loro nursery cattura e registra una metrica `nursery.leaked_tasks`).

Le due fasi offrono agli operatori una scelta: un drenaggio morbido (nessuna nuova
connessione, termina quelle attive) rispetto a un arresto netto (cancella tutto
con periodo di grazia).

## Passaggio di consegne blue/green con `SO_REUSEPORT` {#soreuseport-blue-green-handoff}

Quando `reuseport: true`, il bind passa attraverso `bind_reuseport`,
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
- il `idle_timeout` per connessione imposto dalla nursery propria della
  connessione,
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
