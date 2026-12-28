---
sidebar_position: 5
title: Einen verifizierten HTTP/3-Dienst bauen
description: "Durchgehender Praxisleitfaden — TLS-1.3-Zertifikatseinrichtung, QUIC-Server-Bindung, Anfrageverarbeitung, Streaming und Observability — auf dem reinen Verum-Weft- und HTTP/3-Stack."
locale: "de"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/de/docs/tutorials/h3-service"
---

# Einen verifizierten HTTP/3-Dienst bauen {#build-a-verified-http-3-service}

:::note{title="Transport-Abdeckung"}
Der Server akzeptiert verschlüsselte QUIC-Streams auf seinem UDP-Socket. Ein Client, der dem Zertifikat vertraut, kann `h3` aushandeln, mehrere Anfragen senden und auf jedem Anfrage-Stream eine Antwort empfangen.
:::

**Dauer: 75 Minuten. Voraussetzungen: [Hello, World](/de/docs/getting-started/hello-world),
[HTTP/3-Server-Rezept](/de/docs/cookbook/h3-server), [Verfeinerungsmuster](/de/docs/cookbook/refinements).**

Wir bauen `tickr` — einen kompakten HTTP/3-Dienst mit Health- und
Prometheus-Metrik-Endpunkten sowie einem validierten Subscription-Endpunkt.
Dabei werden wir:

- Ein selbstsigniertes Ed25519-TLS-1.3-Zertifikat erzeugen und `ServerOptions`
  konfigurieren.
- `H3Server` binden und `H3Handler` über `H3Request` und `H3Response`
  implementieren.
- Subscription-Topics als Verfeinerungstypen modellieren (keine rohen Strings).
- Streaming-Antwortbodys mit `H3StreamingResponse`, `H3StreamWriter` und
  `H3DataSink` implementieren.
- Prometheus-Metriken mit `WeftMetricsRegistry` und `MetricsLayer` bereitstellen
  und Weft-Anwendungen über `WeftH3Server` an HTTP/3 anbinden.

Der gesamte Stack besteht aus reinem Verum — ohne externe TLS- oder
QUIC-Bibliothek. Jedes Byte auf der Leitung läuft durch
`core.net.tls13.handshake`, `core.net.quic.frame` und `core.net.h3.qpack`,
abgesichert durch die Verifikationstheoreme V1–V10.

## Schnellstart {#quick-start}

Testen Sie den reinen HTTP/3-Route-Handler von `tickr` und den verfeinerten
Domänentyp `TopicName` offline, bevor Sie TLS und UDP-Sockets verdrahten:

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

## 1. Grundgerüst anlegen {#1-scaffold}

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

Die Standardbibliothek `core` ist in die Toolchain eingebaut (`verum new` schreibt standardmäßig außerdem `stdlib = "0.1"` unter `[dependencies]` zur Festlegung der Manifest-Version, aber `core.*`-Module werden automatisch aufgelöst, ohne dass zusätzliche Abhängigkeiten hinzugefügt werden müssen).

## 2. Selbstsigniertes Zertifikat {#2-self-signed-certificate}

Erzeugen Sie ein mit Ed25519 signiertes TLS-1.3-Zertifikat samt privatem
Schlüssel — dem Standardsignaturalgorithmus, den Verums TLS-1.3-Handshake
(`core.net.tls13`) bevorzugt:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Dies legt `tls/cert.pem` (eine Einzelzertifikatskette) und `tls/key.pem`
(einen privaten Ed25519-Schlüssel) an. Prüfen Sie dies mit
`openssl x509 -in tls/cert.pem -noout -text` — als Signaturalgorithmus steht
dort `ED25519`, und beide SANs sind aufgeführt. Für den Produktiveinsatz
stellen Sie CA-signierte Zertifikate bereit (z. B. über einen externen
ACME-Client) und laden die PEM-Kette mit
`core.security.x509.credential.Certificate.from_pem_chain`.

## 3. Domänentypen {#3-domain-types}

Subscriptions werden über einen Topic-Namen adressiert. Topics müssen
kleingeschriebene ASCII-Slugs von 1 bis 64 Bytes sein — modellieren Sie das als
Verfeinerungstyp, sodass ungültige Strings bereits an der Grenze abgewiesen
werden:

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

Sobald ein `TopicName` konstruiert wurde, müssen nachgelagerte Handler ihn
nicht erneut validieren — die Verfeinerung wandert mit dem Typ mit.

## 4. Server-Grundgerüst {#4-server-scaffold}

Erstellen Sie `ServerOptions` mit einer Leaf-first-DER-Zertifikatskette
(geladen über `Certificate.from_pem_chain` und konvertiert mit `.der_bytes()`)
sowie einem `Heap<dyn CertSigner>`, der das TLS-1.3-Handshake-Transkript
signiert. Mit diesen Optionen öffnet `H3Server.bind` den UDP-Socket:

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

## 5. Anfrageverarbeitung {#5-request-handling}

Ein synchroner Callback `fn(H3Request) -> H3Response` lässt sich an
`server.run` übergeben. Für asynchrone Handler implementieren Sie
`H3Handler.serve` und übergeben ein `Heap<dyn H3Handler>` an `server.run_with`.

`H3Request` hält seine Felder privat und überträgt den Besitz über
`req.into_parts()` (oder leiht die Nutzlast über `req.body_bytes()` aus).
`H3Response` stellt `H3Response.ok(body: List<Byte>)`,
`H3Response.status(code: UInt16)` und verkettbares
`.with_header(name: Text, value: Text)` bereit:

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

## 6. Streaming-Antworten {#6-streaming-responses}

:::caution{title="Gepufferter H3Handler.serve vs. Streaming mit H3StreamingResponse"}
`H3Handler.serve` gibt eine gepufferte `H3Response` zurück, die ihren
vollständigen Body als `List<Byte>` besitzt. Langlebige oder stückweise
Antwortbodys — wie Server-Sent Events oder große Downloads — nutzen
`H3StreamingResponse`, `H3StreamWriter` und `H3DataSink` aus
`core.net.h3.streaming`. Das Modul enthält außerdem `BytesWriter` (umhüllt ein
eigenes `List<Byte>`) und `CallbackWriter` (zieht Chunks aus einem
`fn() -> Maybe<List<Byte>> + Send`-Callback).
:::

Implementieren Sie `H3StreamWriter`, um SSE-Ereignisse mit
Flusssteuerungs-Gegendruck in ein `H3DataSink` auszugeben:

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

## 7. Gegendruck (Backpressure) {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` gibt einen Writer
(`H3DataSink`) und ein Transport-Handle (`H3DataDrain`) zurück, die sich ein
gemeinsames Byte-Fenster teilen. Der Writer nimmt über `write` einen
ausgeliehenen Slice, über `write_text` UTF-8-Text oder über `write_chunk` eine
eigene Byte-Liste entgegen. Übersteigt eine Eingabe den verfügbaren Kredit,
reiht der Writer ein Präfix in die Warteschlange ein und wartet auf weiteren
Kredit.

Der Transport ruft `take_pending()` auf, um eingereihte Bytes der Reihe nach
abzuholen. Nach dem Schreiben in den QUIC-Stream gibt er den Kredit über
`acknowledge(count)` zurück. Wird der Drain oder sein `CancellationToken`
abgebrochen, liefert ein wartender Writer
`Result.Err(H3Error.StreamCancelled)` zurück.

Der Weft-HTTP/3-Adapter nutzt dieses Fenster beim Ausgeben von
Streaming-Antworten und sendet dann Trailer sowie schließt den Stream, sobald
der Writer `Result.Ok(())` zurückgibt.

## 8. Observability und Weft-Integration {#8-observability-and-weft-integration}

Metriken werden über `core.net.weft.metrics` erfasst: `WeftMetricsRegistry`
verfolgt benannte Zähler (`counter`) und Latenzhistogramme in Millisekunden
(`histogram`), rendert das Prometheus-Textformat über `render_prometheus()` und
stellt deterministische Snapshots über `counter_snapshot()` und
`histogram_snapshot()` bereit.

Wenn Sie einen Weft-`Handler` oder `Router` über HTTP/3 bereitstellen,
umschließen Sie ihn mit `MetricsLayer` und binden ihn an `WeftH3Server`
(`core.net.weft.h3`):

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

Traces auf Leitungsebene verteilen sich über `core.tracing` —
QUIC-Paketverarbeitung, TLS-Handshake-Flights und
QPACK-Tabellenaktualisierungen erzeugen Spans ohne zusätzliche Instrumentierung
im Handler-Code.

## 9. Testen {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# In einem anderen Terminal — mit curl über HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

Das Flag `--http3-only` erzwingt den QUIC-+-HTTP/3-Pfad. Jedes Byte auf der
Leitung läuft durch Verums reine Verum-Module für TLS 1.3, QUIC und QPACK, die
für die Interoperabilität mit Standard-HTTP/3-Clients den Testvektoren aus
RFC 9001 Anhang A entsprechen.

## 10. Was verifiziert ist und was nicht {#10-what-s-verified-what-isn-t}

Protokollinvarianten mit Theoremabdeckung:

| Theorem | Was es beweist |
|---------|----------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` für verschiedene Labels |
| V2 | `KeyUpdate`-Generationszähler ist monoton, Peer-Lücke ≤ 1 |
| V3 | `AckRanges.insert(pn)` erhält Überlappungsfreiheit + absteigende Ordnung |
| V4 | Im PN-Raum gilt stets `next_pn > largest_acked` |
| V5 | NewReno-Invariante `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Anzahl aktiver CIDs ≤ `active_connection_id_limit` |
| V7 | Anti-Amplification-Budget ≤ 3× empfangene Bytes |
| V8 | AEAD-Record-`seq` pro Richtung streng monoton |
| V9 | Schranken der Transportparameter (RFC 9000 §18.2) |
| V10 | X.509-Kettenvalidierung: nicht-leer + Signaturkante vollständig |

Was weiterhin in Ihrer Verantwortung als Anwendungsautor liegt:

- Schema-Validierung von Topic und Nutzlast (Verfeinerungstypen helfen, und
  Sie definieren die Prädikate).
- Autorisierung (injizieren Sie `using [Auth]` aus `core.context.standard` oder
  erzwingen Sie Zugriffsprüfungen in Ihrem Handler bzw. Ihrer Middleware).
- Speichersemantik, falls Sie Subscription-Zustand persistieren.

## Siehe auch {#see-also}

- [HTTP/3-Server-Cookbook](/de/docs/cookbook/h3-server) — kompaktere Fassung
  dieses Beispiels.
- [QUIC-Pakete](/de/docs/stdlib/net/quic/packets) — das Wire-Format,
  dem jedes gesendete Byte entspricht.
- [TLS-1.3-Handshake](/de/docs/stdlib/net/tls/handshake) — was beim
  ersten Flight abläuft.
- [Verifikation → Verfeinerungsreflexion](/de/docs/verification/refinement-reflection)
  — wie die obigen Theoreme geprüft werden.
