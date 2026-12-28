---
sidebar_position: 5
title: "Costruire un servizio HTTP/3 verificato"
description: "Guida completa — configurazione del certificato TLS 1.3, bind del server QUIC, gestione delle richieste, streaming e osservabilità — sullo stack Weft e HTTP/3 in puro Verum."
locale: "it"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/it/docs/tutorials/h3-service"
---

# Costruire un servizio HTTP/3 verificato {#build-a-verified-http-3-service}

:::note{title="Copertura del trasporto"}
Il server accetta flussi QUIC cifrati sul proprio socket UDP. Un client che si fida del certificato può negoziare `h3`, inviare più richieste e ricevere una risposta su ciascuno stream di richiesta.
:::

**Tempo: 75 minuti. Prerequisiti: [Hello, World](/it/docs/getting-started/hello-world),
[Ricetta server HTTP/3](/it/docs/cookbook/h3-server), [Pattern di raffinamento](/it/docs/cookbook/refinements).**

Costruiremo `tickr` — un servizio HTTP/3 compatto con endpoint di stato e
metriche Prometheus più un endpoint di sottoscrizione validato.
Lungo il percorso vedremo come:

- Generare un certificato TLS 1.3 autofirmato Ed25519 e configurare
  `ServerOptions`.
- Eseguire il bind di `H3Server` e implementare `H3Handler` su `H3Request` e
  `H3Response`.
- Modellare i topic di sottoscrizione come tipi di raffinamento (non stringhe grezze).
- Implementare corpi di risposta in streaming con `H3StreamingResponse`,
  `H3StreamWriter` e `H3DataSink`.
- Esporre metriche Prometheus con `WeftMetricsRegistry` e `MetricsLayer`
  e collegare applicazioni Weft a HTTP/3 tramite `WeftH3Server`.

L'intero stack è in puro Verum — nessuna libreria TLS o QUIC esterna.
Ogni byte sul filo attraversa `core.net.tls13.handshake`,
`core.net.quic.frame` e `core.net.h3.qpack`, supportati dai teoremi di
verifica V1–V10.

## Avvio rapido {#quick-start}

Metti alla prova offline il gestore di routing HTTP/3 puro di `tickr` e il tipo
di dominio raffinato `TopicName` prima di collegare TLS e socket UDP:

```verum
mount core.net.h3.request.{H3Request, H3Response};

type TopicName is Text { self.len() > 0 };

fn route_tickr(req: H3Request) -> H3Response {
    let (_, _, _, path, _, _) = req.into_parts();
    if path == "/health" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else if path == "/metrics" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else {
        H3Response.status(404_u16)
    }
}

fn main() {
    let topic: TopicName = "orders.v1";
    assert_eq(topic, "orders.v1");

    let health = route_tickr(H3Request.get("tickr.local", "/health"));
    assert_eq(health.status, 200_u16);
    let miss = route_tickr(H3Request.get("tickr.local", "/unknown"));
    assert_eq(miss.status, 404_u16);
    print(f"h3-service ok: health={health.status}, miss={miss.status}");
}
```

## 1. Struttura iniziale {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`:

```toml
[cog]
name    = "tickr"
version = "0.1.0"

[language]
profile = "application"
```

La libreria standard `core` è integrata nella toolchain (`verum new` scrive inoltre `stdlib = "0.1"` sotto `[dependencies]` per impostazione predefinita per il pinning della versione nel manifest, ma i moduli `core.*` si risolvono automaticamente senza aggiungere dipendenze extra).

## 2. Certificato autofirmato {#2-self-signed-certificate}

Genera un certificato TLS 1.3 e una chiave privata firmati con Ed25519 —
l'algoritmo di firma predefinito preferito dall'handshake TLS 1.3 di Verum
(`core.net.tls13`):

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Questo crea `tls/cert.pem` (una catena a singolo certificato) e
`tls/key.pem` (una chiave privata Ed25519). Verifica con
`openssl x509 -in tls/cert.pem -noout -text` — l'algoritmo di firma
riporta `ED25519` ed entrambi i SAN sono elencati. Per i deploy in produzione,
predisponi certificati firmati da una CA (ad esempio tramite un client ACME
esterno) e carica la catena PEM con
`core.security.x509.credential.Certificate.from_pem_chain`.

## 3. Tipi di dominio {#3-domain-types}

Le sottoscrizioni sono indirizzate da un nome di topic. I topic devono essere
slug ASCII minuscoli da 1 a 64 byte — modellalo come tipo di raffinamento in
modo che le stringhe non valide vengano rifiutate al confine:

```verum
mount core.text.Text;

public type TopicName is Text where
    self.len() >= 1
    && self.len() <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');

public fn parse_topic(raw: Text) -> Result<TopicName, Text> {
    if raw.len() >= 1
        && raw.len() <= 64
        && raw.chars().all(|c|
            (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '-'
            || c == '_')
    {
        Result.Ok(raw)
    } else {
        Result.Err("topic must be 1..=64 chars of [a-z0-9_-]")
    }
}
```

Una volta costruito un `TopicName`, gli handler a valle non devono
ri-validarlo — il raffinamento viaggia insieme al tipo.

## 4. Struttura base del server {#4-server-scaffold}

Costruisci `ServerOptions` con una catena di certificati DER leaf-first
(caricata tramite `Certificate.from_pem_chain` e convertita con `.der_bytes()`)
e un `Heap<dyn CertSigner>` che firma la trascrizione dell'handshake TLS 1.3.
Con tali opzioni, `H3Server.bind` apre il socket UDP:

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## 5. Gestione delle richieste {#5-request-handling}

È possibile passare una callback sincrona `fn(H3Request) -> H3Response` a
`server.run`. Per handler asincroni, implementa `H3Handler.serve` e passa
un `Heap<dyn H3Handler>` a `server.run_with`.

`H3Request` mantiene privati i propri campi e trasferisce la proprietà tramite
`req.into_parts()` (oppure prende in prestito il payload tramite `req.body_bytes()`).
`H3Response` espone `H3Response.ok(body: List<Byte>)`,
`H3Response.status(code: UInt16)` e `.with_header(name: Text, value: Text)`
concatenabile:

```verum
mount core.net.h3.request.{H3Method, H3Request, H3Response};
mount core.net.h3.server.H3Handler;
mount core.net.weft.metrics.WeftMetricsRegistry;
mount self.domain.parse_topic;

public type TickrHandler is {
    public metrics: Shared<WeftMetricsRegistry>,
};

implement H3Handler for TickrHandler {
    async fn serve(&self, req: H3Request) -> H3Response {
        let (method, _scheme, _authority, path, _headers, body) = req.into_parts();
        self.metrics.counter(&Text.from("tickr_requests_total")).incr();

        match (method, path.as_str()) {
            (H3Method.Get, "/healthz") =>
                H3Response.ok("ok".into_bytes())
                    .with_header("content-type", "text/plain; charset=utf-8"),

            (H3Method.Get, "/metrics") => {
                let text = self.metrics.render_prometheus();
                H3Response.ok(text.into_bytes())
                    .with_header("content-type", "text/plain; version=0.0.4")
            }

            (H3Method.Post, "/subscribe") =>
                handle_subscribe(body).await,

            _ =>
                H3Response.status(404_u16),
        }
    }
}

async fn handle_subscribe(body: List<Byte>) -> H3Response {
    let raw = match Text.from_utf8(body.as_slice()) {
        Result.Ok(t)  => t.trim(),
        Result.Err(_) => return H3Response.status(400_u16),
    };
    let topic = match parse_topic(raw) {
        Result.Ok(t)  => t,
        Result.Err(_) => return H3Response.status(400_u16),
    };

    let ack = f"data: {{\"subscribed\":\"{topic}\"}}\n\n";
    H3Response.ok(ack.into_bytes())
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 6. Risposte in streaming {#6-streaming-responses}

:::caution{title="H3Handler.serve bufferizzato vs H3StreamingResponse in streaming"}
`H3Handler.serve` restituisce una `H3Response` bufferizzata, che possiede
l'intero corpo come `List<Byte>`. Corpi a lunga durata o a blocchi — come
i Server-Sent Events o i download di grandi dimensioni — usano
`H3StreamingResponse`, `H3StreamWriter` e `H3DataSink` da
`core.net.h3.streaming`. Il modulo include anche `BytesWriter` (che avvolge
una `List<Byte>` di proprietà) e `CallbackWriter` (che preleva blocchi da una
callback `fn() -> Maybe<List<Byte>> + Send`).
:::

Implementa `H3StreamWriter` per emettere eventi SSE in un `H3DataSink` con
contropressione basata sul controllo di flusso:

```verum
mount core.net.h3.error.H3Error;
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount self.domain.TopicName;

public type TopicEventWriter is {
    public topic:  TopicName,
    public events: List<Text>,
};

implement H3StreamWriter for TopicEventWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        for payload in &self.events {
            let frame = f"data: {{\"topic\":\"{self.topic}\",\"event\":{payload}}}\n\n";
            sink.write_text(&frame).await?;
        }
        Result.Ok(())
    }
}

public fn sse_response(topic: TopicName, events: List<Text>) -> H3StreamingResponse {
    let writer = Heap.new(TopicEventWriter { topic, events }) as Heap<dyn H3StreamWriter>;
    H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 7. Contropressione {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` restituisce un writer
(`H3DataSink`) e un handle di trasporto (`H3DataDrain`) che condividono una
finestra di byte. Il writer accetta una slice in prestito con `write`, testo
UTF-8 con `write_text` oppure una lista di byte di proprietà con
`write_chunk`. Quando un input supera il credito disponibile, il writer accoda
un prefisso e attende ulteriore credito.

Il trasporto chiama `take_pending()` per svuotare in ordine i byte accodati.
Dopo averli scritti sullo stream QUIC, restituisce credito tramite
`acknowledge(count)`. La cancellazione del drain o del suo `CancellationToken`
fa sì che un writer in attesa restituisca `Result.Err(H3Error.StreamCancelled)`.

L'adattatore HTTP/3 di Weft utilizza questa finestra mentre emette le risposte
in streaming, quindi emette i trailer e chiude lo stream una volta che il
writer restituisce `Result.Ok(())`.

## 8. Osservabilità e integrazione con Weft {#8-observability-and-weft-integration}

Le metriche vengono raccolte tramite `core.net.weft.metrics`:
`WeftMetricsRegistry` tiene traccia di contatori con nome (`counter`) e
istogrammi di latenza in millisecondi (`histogram`), renderizza l'esposizione
testuale Prometheus tramite `render_prometheus()` ed espone snapshot
deterministici tramite `counter_snapshot()` e `histogram_snapshot()`.

Quando esponi un `Handler` o un `Router` Weft su HTTP/3, avvolgilo in
`MetricsLayer` e montalo su `WeftH3Server` (`core.net.weft.h3`):

```verum
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};
mount core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry};
mount core.net.weft.service.Layer;
mount core.net.weft.router.Router;
mount core.net.tls13.handshake.server_sm.CertSigner;

async fn serve_weft_h3(
    router: Router,
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();
    let app = metrics_layer.wrap(router);

    let cfg = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(10_000);
    let server = WeftH3Server.bind(&"0.0.0.0:8443", app, cfg).await?;
    server.serve().await
}
```

Le tracce a livello wire si propagano attraverso `core.tracing` — elaborazione
dei pacchetti QUIC, flight dell'handshake TLS e aggiornamenti della tabella
QPACK emettono span senza strumentazione aggiuntiva nel codice dell'handler.

## 9. Verifica sul campo {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# In un altro terminale — usando curl con HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

Il flag `--http3-only` forza il percorso QUIC + HTTP/3. Ogni byte sul filo
attraversa i moduli TLS 1.3, QUIC e QPACK in puro Verum, conformi ai vettori
di test dell'Appendice A della RFC 9001 per l'interoperabilità con i client
HTTP/3 standard.

## 10. Cosa è verificato e cosa no {#10-what-s-verified-what-isn-t}

Invarianti di protocollo supportati dalla copertura dei teoremi:

| Teorema | Cosa dimostra |
|---------|---------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` per etichette distinte |
| V2 | Il contatore di generazione KeyUpdate è monotono, divario del peer ≤ 1 |
| V3 | `AckRanges.insert(pn)` preserva la non sovrapposizione + ordine decrescente |
| V4 | Nello spazio PN vale sempre `next_pn > largest_acked` |
| V5 | Invariante NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Conteggio CID attivi ≤ `active_connection_id_limit` |
| V7 | Budget anti-amplificazione ≤ 3× i byte ricevuti |
| V8 | `seq` del record AEAD strettamente monotono per direzione |
| V9 | Limiti dei parametri di trasporto (RFC 9000 §18.2) |
| V10 | Validazione della catena X.509: non vuota + archi di firma completi |

Ciò di cui resti comunque responsabile come autore dell'applicazione:

- Validazione di topic e schema del payload (i tipi di raffinamento aiutano,
  ma sei tu a definire i predicati).
- Autorizzazione (inietta `using [Auth]` da `core.context.standard` oppure
  applica i controlli di accesso nel tuo handler/middleware).
- Semantica di archiviazione se rendi persistente lo stato delle sottoscrizioni.

## Vedi anche {#see-also}

- [Ricettario server HTTP/3](/it/docs/cookbook/h3-server) — versione più sintetica
  di questo esempio.
- [Pacchetti QUIC](/it/docs/stdlib/net/quic/packets) — il formato wire a cui è
  conforme ogni byte emesso.
- [Handshake TLS 1.3](/it/docs/stdlib/net/tls/handshake) — ciò che viene
  eseguito sul primo flight.
- [Verifica → riflessione dei raffinamenti](/it/docs/verification/refinement-reflection)
  — come vengono verificati i teoremi sopra elencati.
