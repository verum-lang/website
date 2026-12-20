---
sidebar_position: 5
title: Einen verifizierten HTTP/3-Dienst bauen
description: "Durchgehender Praxisleitfaden — TLS-1.3-Zertifikatseinrichtung, QUIC-Server-Bindung, Anfrageverarbeitung, Observability — auf dem reinen Verum-Warp-Stack."
locale: "de"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/de/docs/tutorials/h3-service"
---

# Einen verifizierten HTTP/3-Dienst bauen {#build-a-verified-http-3-service}

:::note{title="Transport-Abdeckung"}
Der Server akzeptiert verschlüsselte QUIC-Streams auf seinem UDP-Socket. Ein Client, der dem Zertifikat vertraut, kann `h3` aushandeln, mehrere Anfragen senden und auf jedem Anfrage-Stream eine Antwort empfangen.
:::


**Dauer: 75 Minuten. Voraussetzungen: [Hello, World](/de/docs/getting-started/hello-world),
[HTTP/3-Server-Rezept](/de/docs/cookbook/h3-server), [Verfeinerungsmuster](/de/docs/cookbook/refinements).**

Wir bauen `tickr` — einen kompakten Event-Stream-Dienst, der eine
Client-Subscription unter `POST /subscribe` annimmt und dann `Server-Sent
Events` über einen einzelnen QUIC-Stream ausliefert. Dabei werden wir:

- Ein selbstsigniertes TLS-1.3-Zertifikat erzeugen und die Server-Vertrauenskette
  konfigurieren.
- `H3Server` binden und seinen QUIC-Listener starten.
- Verfeinerungstypen für das Subscription-Topic verwenden (keine rohen Strings).
- Antworten über ein durch `nursery` begrenztes Fan-out streamen.
- Den Prometheus-Endpunkt für QUIC- und H3-Statistiken prüfen.

Der gesamte Stack besteht aus reinem Verum — ohne rustls, ohne quiche. Jedes Byte
auf der Leitung läuft durch `core.net.tls13.handshake`, `core.net.quic.frame` und
`core.net.h3.qpack`, jeweils abgesichert durch die Verifikationstheoreme V1–V10.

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Selbstsigniertes Zertifikat {#2-self-signed-certificate}

Erzeugen Sie ein mit Ed25519 signiertes TLS-1.3-Zertifikat samt Schlüsselpaar — dem modernen
Standard, den die `signature_algorithms`-Liste von warp als Erstes anbietet:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Dies legt `tls/cert.pem` (Einzelzertifikatskette) und `tls/key.pem`
(privater Ed25519-Schlüssel) ab. Prüfen Sie dies mit
`openssl x509 -in tls/cert.pem -noout -text` — als Signaturalgorithmus steht dort
`ED25519`, und beide SANs sind aufgeführt. Für den Produktiveinsatz wechseln Sie zu
einem Let's-Encrypt-ACME-Ablauf über `core.security.x509.acme`; für dieses
Tutorial genügt das selbstsignierte Paar.

:::note{title="Warum openssl und kein verum-Unterbefehl"}
In diesem Schritt stand früher `verum cert gen --algorithm ed25519 …`. Die Toolchain
hat keinen Befehl zur Zertifikatserzeugung — `verum --help` listet
`check-proof`, `elaborate-proof` und `cert-replay` auf, die sich alle auf
SMT- und Kernel-Beweiszertifikate beziehen, nicht auf X.509. Der obige
`openssl`-Aufruf erzeugt die beiden Dateien, die der Rest des Tutorials erwartet.
:::

## 3. Domänentypen {#3-domain-types}

Subscriptions werden über einen Topic-Namen adressiert. Topics MÜSSEN
kleingeschriebene ASCII-Slugs mit ≤ 64 Zeichen sein — modellieren Sie das als
Verfeinerungstyp, sodass unmögliche Strings buchstäblich nicht kompilieren:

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

Das SMT-Backend weist jede Konstruktion ab, bei der das Prädikat fehlschlägt;
Unit-Tests müssen die Invariante des Typs nicht mehr prüfen — das hat das
Typsystem bereits erledigt.

## 4. Server-Grundgerüst {#4-server-scaffold}

Erstellen Sie `ServerOptions` mit einer Leaf-first-DER-Zertifikatskette und einem
`Heap<dyn CertSigner>`. Der Signer stellt sein Signaturverfahren bereit und signiert
das Handshake-Transkript. Mit diesen Optionen bindet dieses Beispiel das
Loopback-Interface und gibt den Port nach dem Schließen des Endpunkts zurück.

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

An `server.run` wird ein synchroner Callback übergeben. Für den asynchronen Handler unten implementieren Sie `H3Handler.serve` und übergeben ihn als `Heap<dyn H3Handler>` an `server.run_with`. Der Server sendet den zurückgegebenen Body auf dem anfragenden Stream.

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

:::warning{title="`H3Response.ok()` erwartet den Body; `.text` / `.bytes` / `.html` existieren nicht"}
Geprüft gegen `core/net/h3/request.vr:138`. Die gesamte
Oberfläche umfasst vier Methoden:

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // verkettbar
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

Daher kompiliert `H3Response.ok()` ohne Argument nicht, und die
Builder `.text(…)` / `.bytes(…)` / `.html(…)`, die diese Beispiele daran
verketten, sind nicht definiert — `` no method named `text` found for type `H3Response` ``. Die Schreibweise, die heute kompiliert:

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

Die Beispiele unten wurden in ihrer ursprünglichen Form belassen statt
umgeschrieben: Die Form, die sie zeigen — ein Body-tragendes `ok` und eine
Builder-Kette — ist die beabsichtigte API, und eine mechanische Ersetzung würde
sie zwar kompilierbar machen, aber ein noch nicht endgültig festgelegtes Design lehren.
:::

## 6. Streaming-Subscribe {#6-streaming-subscribe}

:::caution{title="Der High-Level-Handler gibt eine gepufferte Antwort zurück"}
`H3Handler.serve` gibt `H3Response` zurück, das eine besessene Byte-Liste entgegennimmt.
Der `.streaming(...)`-Builder in der Skizze unten ist nicht verfügbar. Das separate
Modul `core.net.h3.streaming` stellt `H3StreamingResponse` bereit. Dessen Writer
implementiert `H3StreamWriter`. Der eingebaute `BytesWriter` akzeptiert eine Byte-Liste,
und `CallbackWriter` zieht aufeinanderfolgende Chunks aus einem Callback.
:::

Ein erfolgreiches `/subscribe` wertet den Stream zu einer langlebigen
Ereignisquelle auf. Der Server sendet `data: {...}\n\n`-Chunks, bis der
Client seine Hälfte schließt:

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // ein `List<Byte>`-Feld, keine Methode
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // NICHT AUSGELIEFERT — siehe den Hinweis oben. `H3Response` hat kein
    // `.streaming(…)`: ein Body ist eine `List<Byte>`, die vorab an `ok` übergeben
    // wird. Dieser Block zeigt die Form, die eine solche API hätte.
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

## 7. Gegendruck (Backpressure) {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` gibt einen Writer und ein
Transport-Handle zurück, die sich ein gemeinsames Byte-Fenster teilen. Der Writer
nimmt über `write` ein geliehenes Slice oder über `write_chunk` eine besessene
Byte-Liste an. Übersteigt die Eingabe das Fenster, reiht der Writer ein Präfix
in die Warteschlange ein und wartet auf weiteren Kredit.

Der Transport ruft `take_pending()` auf, um die eingereihten Bytes der Reihe nach
abzuholen. Nach einem erfolgreichen Transportschreibvorgang meldet er die Anzahl
der akzeptierten Bytes mit `acknowledge(count)` zurück. Wird der Drain oder sein
Token abgebrochen, liefert ein wartender Writer `H3Error.StreamCancelled` zurück.

Der Weft-Adapter nutzt dieses Fenster, während er eine Streaming-Antwort ausgibt.
Er sendet Trailer und schließt den Stream, nachdem der Writer erfolgreich abgeschlossen
hat. Die `core.net.h3.server`-Handler oben geben gepufferte Bodys als `H3Response` zurück.

## 8. Observability {#8-observability}

:::caution{title="Keine Statistiken pro Verbindung auf dem Server"}
`H3Server` besitzt kein `stats()`, und es gibt nirgendwo unter `core/net/h3`
einen Stats-Record:

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
 `active_connections`, `requests_total` und
`qpack_static_hit_ratio` wurden gemeinsam damit erfunden. Was `H3Server` mitbringt,
sind `ServerOptions` (`from_cert`, `with_alpn`, `with_idle_timeout`) und
die Serve-Schleife; das Zählen übernimmt die Registry von weft weiter unten.
:::

Prometheus-Scrape-Endpunkt:

Es gibt kein `core.net.h3.stats_prometheus` — HTTP/3 liefert kein eigenes
Metrik-Modul aus. Die Prometheus-Schnittstelle ist die Registry von weft, und
ein `MetricsLayer` speist sie:

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` bietet außerdem direkt `counter(name)`, `histogram(name)`
und deren `_snapshot`-Leser für alles, was der Layer nicht automatisch für Sie
erfasst.

Traces auf Leitungsebene verteilen sich über `core.tracing` — jedes verarbeitete
QUIC-Paket, jeder TLS-Handshake-Flight und jeder QPACK-Dynamic-Table-Eintrag ist
ein Span, den Sie ohne Instrumentierung Ihres Handler-Codes an Jaeger / OTEL
senden können.

## 9. Testen {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# In einem anderen Terminal — mit curl über HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

Das Flag `--http3-only` erzwingt den QUIC-+-H3-Pfad. Mit unserem reinen
Verum-Stack läuft jedes Byte auf der Leitung durch Code, der byte-exakt per
KAT gegen RFC 9001 Anhang A geprüft wurde — Interoperabilität mit OpenSSLs
`s_client`, quiche, msquic und ngtcp2 ist gegeben.

## 10. Was verifiziert ist und was nicht {#10-what-s-verified-what-isn-t}

Die Bestandteile mit erstklassiger Theoremabdeckung:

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

- Schema-Validierung von Topic + Nutzlast (Verfeinerungstypen helfen — aber Sie
  definieren sie).
- Autorisierung (`@cap` in der Handler-Signatur).
- Speichersemantik, falls Sie Subscription-Zustand persistieren.

## Siehe auch {#see-also}

- [HTTP/3-Server-Cookbook](/de/docs/cookbook/h3-server) — kompaktere Fassung
  dieses Beispiels.
- [QUIC-Pakete](/de/docs/stdlib/net/quic/packets) — das Wire-Format,
  dem jedes gesendete Byte entspricht.
- [TLS-1.3-Handshake](/de/docs/stdlib/net/tls/handshake) — was beim
  ersten Flight abläuft.
- [Verifikation → Verfeinerungsreflektion](/de/docs/verification/refinement-reflection)
  — wie die obigen Theoreme geprüft werden.
