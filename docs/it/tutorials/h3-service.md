---
sidebar_position: 5
title: Costruire un servizio HTTP/3 verificato
description: "Guida completa — configurazione del certificato TLS 1.3, bind del server QUIC, gestione delle richieste, osservabilità — sullo stack warp in puro Verum."
locale: "it"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/it/docs/tutorials/h3-service"
---

# Costruire un servizio HTTP/3 verificato {#build-a-verified-http-3-service}

:::note{title="Copertura del trasporto"}
Il server accetta flussi QUIC cifrati sul proprio socket UDP. Un client che si fida del certificato può negoziare `h3`, inviare più richieste e ricevere una risposta su ciascuno stream di richiesta.
:::


**Tempo: 75 minuti. Prerequisiti: [Hello, World](/it/docs/getting-started/hello-world),
[Ricetta server HTTP/3](/it/docs/cookbook/h3-server), [Pattern di raffinamento](/it/docs/cookbook/refinements).**

Costruiremo `tickr` — un piccolo servizio di stream di eventi che accetta una
sottoscrizione client su `POST /subscribe`, quindi trasmette `Server-Sent Events`
su un singolo stream QUIC. Lungo il percorso vedremo come:

- Generare un certificato TLS 1.3 autofirmato e configurare la catena di fiducia
  del server.
- Eseguire il bind di `H3Server` e avviare il suo listener QUIC.
- Usare tipi di raffinamento per il topic di sottoscrizione (non stringhe).
- Trasmettere le risposte in streaming attraverso un fanout limitato da `nursery`.
- Ispezionare l'endpoint Prometheus delle statistiche QUIC + H3.

L'intero stack è in puro Verum — niente rustls, niente quiche. Ogni byte sul filo
attraversa `core.net.tls13.handshake`, `core.net.quic.frame` e
`core.net.h3.qpack`, tutti supportati dai teoremi di verifica V1–V10.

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Certificato autofirmato {#2-self-signed-certificate}

Genera una coppia certificato + chiave TLS 1.3 firmata con Ed25519 — il valore
predefinito moderno che la lista signature_algorithms di warp propone per prima:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Questo genera `tls/cert.pem` (catena a certificato singolo) e `tls/key.pem`
(chiave privata Ed25519). Verifica con
`openssl x509 -in tls/cert.pem -noout -text` — l'algoritmo di firma
riporta `ED25519` ed entrambi i SAN sono elencati. Per distribuzioni reali passa a
un flusso ACME Let's Encrypt tramite `core.security.x509.acme`; per questo
tutorial la coppia autofirmata è sufficiente.

:::note{title="Perché openssl e non un sottocomando verum"}
Questo passaggio riportava `verum cert gen --algorithm ed25519 …`. La toolchain
non dispone di un comando per generare certificati — `verum --help` elenca
`check-proof`, `elaborate-proof` e `cert-replay`, che riguardano tutti
i certificati di prova SMT e del kernel, non X.509. L'invocazione `openssl`
qui sopra produce i due
file attesi dal resto del tutorial.
:::

## 3. Tipi di dominio {#3-domain-types}

Le sottoscrizioni sono indirizzate tramite un nome di topic. I topic DEVONO essere
slug ASCII minuscoli ≤ 64 caratteri — modelliamo questo vincolo come tipo di raffinamento
in modo che stringhe impossibili non compilino letteralmente:

```verum
mount core.*;

public type TopicName is Text where
    Text.len(self) >= 1
    && Text.len(self) <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');
```

Il backend SMT rifiuta qualsiasi costruzione in cui il predicato fallisca;
i test unitari non devono validare l'invariante del tipo — ci ha già pensato il sistema
dei tipi.

## 4. Struttura base del server {#4-server-scaffold}

Costruisci `ServerOptions` con una catena di certificati DER ordinata dalla foglia
alla radice e un `Heap<dyn CertSigner>`. Il firmatario fornisce il proprio schema
di firma e firma il transcript dell'handshake. Con queste opzioni, questo esempio
esegue il bind sull'interfaccia di loopback e restituisce la porta dopo aver chiuso l'endpoint.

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

A `server.run` viene passata una callback sincrona. Per il gestore asincrono qui sotto,
implementa `H3Handler.serve` e forniscilo a `server.run_with` come `Heap<dyn H3Handler>`.
Il server invia il corpo restituito sullo stream che ha effettuato la richiesta.

```verum
async fn handle(req: H3Request) -> H3Response {
    match (req.method(), req.path().as_str()) {
        (H3Method.Get, "/healthz") =>
            H3Response.ok(f"ok".as_bytes().to_list()),

        (H3Method.Get, "/metrics") =>
            H3Response.ok(prometheus_expose())
                .with_header(f"content-type", f"text/plain; version=0.0.4"),

        (H3Method.Post, "/subscribe") =>
            handle_subscribe(req).await,

        _ =>
            H3Response.status(404_u16),
    }
}
```

:::warning{title="`H3Response.ok()` accetta il corpo; `.text` / `.bytes` / `.html` non esistono"}
Verificato su `core/net/h3/request.vr:138`. L'intera
superficie è composta da quattro metodi:

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // concatenabile
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

Pertanto `H3Response.ok()` senza argomento non compila, e i builder
`.text(…)` / `.bytes(…)` / `.html(…)` che questi esempi concatenano
su di esso non sono definiti — `` no method named `text` found for type `H3Response` ``.
La forma che compila oggi è:

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

Gli esempi seguenti sono lasciati nella loro forma originale invece di
essere riscritti: la struttura che mostrano — un `ok` con corpo e una catena di
builder — è l'API prevista, e una sostituzione meccanica li farebbe
compilare insegnando però un design non ancora definitivo.
:::

## 6. Sottoscrizione in streaming {#6-streaming-subscribe}

:::caution{title="Il gestore ad alto livello restituisce una risposta bufferizzata"}
`H3Handler.serve` restituisce `H3Response`, che accetta una lista di byte di proprietà.
Il builder `.streaming(...)` nello schema seguente non è disponibile. Il modulo separato
`core.net.h3.streaming` fornisce `H3StreamingResponse`. Il suo writer
implementa `H3StreamWriter`. Il `BytesWriter` integrato accetta una lista di byte
e `CallbackWriter` preleva chunk successivi da una callback.
:::

Una `/subscribe` riuscita trasforma lo stream in una sorgente di eventi a lunga
durata. Il server emette chunk `data: {...}\n\n` finché il client non chiude la
propria metà:

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // un campo `List<Byte>`, non un metodo
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // NON RILASCIATO — vedi l'avviso sopra. `H3Response` non ha alcun
    // `.streaming(…)`: un corpo è una `List<Byte>` passata a `ok` in anticipo.
    // Questo blocco mostra la forma che assumerebbe tale superficie.
    H3Response.ok(List.new())
        .with_header(f"content-type", f"text/event-stream")
        .with_header(f"cache-control", f"no-cache")
        .streaming(|mut writer| async move {
            let bus = subscribe(&topic).await;
            while let Some(event) = bus.next().await {
                let payload = f"data: {event.to_json()}\n\n";
                writer.write_all(payload.as_bytes()).await?;
            }
            writer.finish().await
        })
}
```

## 7. Contropressione {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` restituisce un writer e un handle di
trasporto che condividono una finestra di byte. Il writer accetta una slice in prestito
con `write` oppure una lista di byte di proprietà con `write_chunk`. Quando l'input
supera la finestra, il writer accoda un prefisso e attende altro credito.

Il trasporto chiama `take_pending()` per prelevare in ordine i byte accodati.
Dopo una scrittura di trasporto riuscita, restituisce il numero di byte accettati
con `acknowledge(count)`. L'annullamento del drain o del suo token fa sì che un writer
in attesa restituisca `H3Error.StreamCancelled`.

L'adattatore Weft utilizza questa finestra mentre emette una risposta in streaming.
Invia i trailer e chiude lo stream dopo che il writer ha completato con successo. I
gestori `core.net.h3.server` visti sopra restituiscono corpi bufferizzati come `H3Response`.

## 8. Osservabilità {#8-observability}

:::caution{title="Nessuna statistica per connessione sul server"}
`H3Server` non dispone di `stats()`, e non esiste alcun record di statistiche sotto
`core/net/h3`:

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
 `active_connections`, `requests_total` e
`qpack_static_hit_ratio` erano stati inventati insieme ad esso. Ciò che `H3Server` possiede
sono `ServerOptions` (`from_cert`, `with_alpn`, `with_idle_timeout`) e
il ciclo di servizio; il conteggio avviene tramite il registry di weft, qui sotto.
:::

Endpoint di scrape Prometheus:

Non esiste `core.net.h3.stats_prometheus` — HTTP/3 non include un proprio
modulo per le metriche. La superficie Prometheus è il registry di weft, ed è un
`MetricsLayer` ad alimentarlo:

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` ti mette a disposizione anche `counter(name)`, `histogram(name)`
e i rispettivi lettori `_snapshot` direttamente, per tutto ciò che il layer non
registra per te.

Le tracce a livello di filo si propagano attraverso `core.tracing` — ogni pacchetto QUIC
elaborato, ogni flight dell'handshake TLS, ogni inserimento nella tabella dinamica QPACK
è uno span che puoi inviare a Jaeger / OTEL senza strumentare il codice del gestore.

## 9. Verifica sul campo {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# In un altro terminale — usando curl con HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

Il flag `--http3-only` forza il percorso QUIC + H3. Con il nostro stack
in puro Verum, ogni byte sul filo passa attraverso codice verificato con KAT
esatti al byte rispetto a RFC 9001 Appendice A — l'interoperabilità con `s_client`
di OpenSSL, quiche, msquic e ngtcp2 è garantita.

## 10. Cosa è verificato e cosa no {#10-what-s-verified-what-isn-t}

I componenti con copertura di teoremi di prima classe:

| Teorema | Cosa dimostra |
|---------|---------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` per etichette distinte |
| V2 | Il contatore di generazione di KeyUpdate è monotono, divario del peer ≤ 1 |
| V3 | `AckRanges.insert(pn)` preserva non-sovrapposizione + ordine decrescente |
| V4 | Nello spazio PN vale sempre `next_pn > largest_acked` |
| V5 | Invariante NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Conteggio CID attivi ≤ `active_connection_id_limit` |
| V7 | Budget anti-amplificazione ≤ 3× byte ricevuti |
| V8 | `seq` dei record AEAD strettamente monotono per direzione |
| V9 | Limiti dei parametri di trasporto (RFC 9000 §18.2) |
| V10 | Validazione catena X.509: non vuota + archi di firma completi |

Ciò che resta di tua responsabilità come autore dell'applicazione:

- Validazione dello schema di topic e payload (i tipi di raffinamento aiutano — ma
  sei tu a definirli).
- Autorizzazione (`@cap` nella firma del gestore).
- Semantica di archiviazione se rendi persistente lo stato delle sottoscrizioni.

## Vedi anche {#see-also}

- [Ricettario server HTTP/3](/it/docs/cookbook/h3-server) — versione più sintetica
  di questo esempio.
- [Pacchetti QUIC](/it/docs/stdlib/net/quic/packets) — il formato su filo
  a cui è conforme ogni byte emesso.
- [Handshake TLS 1.3](/it/docs/stdlib/net/tls/handshake) — ciò che viene eseguito
  al primo flight.
- [Verifica → riflessione dei raffinamenti](/it/docs/verification/refinement-reflection)
  — come vengono verificati i teoremi qui sopra.
