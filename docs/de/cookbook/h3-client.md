---
locale: "de"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/de/docs/cookbook/h3-client"
title: "HTTP/3-Client"
description: "Konfiguration von HTTP/3-Client-Einstellungen, Anfragen und Antworten mit `core.net.h3.client.H3Client` auf dem reinen Verum-QUIC-Stack."
---

# HTTP/3-Client {#http-3-client}

Die HTTP/3-Nachrichten- und Frame-APIs arbeiten auf QUIC-Stream-Bytes.
`H3Client` löst die Adresse der Gegenseite auf und reiht die initialen
unidirektionalen HTTP/3-Steuer- und QPACK-Streams in einer In-Memory-Instanz
von `H3Connection` ein, während seine Sende- und Empfangs-Hooks für den
QUIC-Netzwerktransport noch nicht für den Byte-Austausch mit einer Gegenseite
verdrahtet sind. Die folgenden Beispiele zeigen die Konfiguration von
Client-Optionen und -Einstellungen, das Erstellen von Anfragen und das
Auslesen von Antworten im Speicher.

## Begrenzung der Feldsektion konfigurieren {#configure-a-field-section-limit}

Kündigen Sie eine Obergrenze von 32 KiB für unkomprimierte Feldsektionen der
Gegenseite an. `H3Settings.defaults()` lässt die Einstellung aus
(`field_section_limit()` liefert `Maybe.None`). Die Übergabe von `0_u64`
kündigt eine endliche Null-Byte-Grenze an; Werte oberhalb von `QUIC_VARINT_MAX`
(`2⁶² − 1`) geben `H3Error.SettingOutOfRange` zurück.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Übergeben Sie die zurückgegebenen Einstellungen vor dem Erzeugen des Clients an
`ClientOptions.default().with_settings(settings)`. `ClientOptions.default()`
startet mit einem leeren Trust-Store (`TrustStore.empty()`), ALPN `[b"h3"]`,
einem `idle_timeout` von 30 Sekunden, einem `connect_timeout` von 10 Sekunden
und `verify_hostname: true`; rufen Sie `ClientOptions.with_system_trust()` auf,
um Vertrauensanker des Systems zu laden, sofern verfügbar.

## Eine Anfrage erstellen {#build-a-request}

`H3Request.get(authority, path)` erstellt eine HTTPS-GET-Anfrage. Nutzen Sie
`H3Request.post(authority, path, body)` für einen eigenen `List<Byte>`-Body und
verketten Sie `with_header(name, value)`, um einen `content-type` oder weitere
Header-Felder hinzuzufügen. `to_field_list()` gibt zuerst die vier
Anfrage-Pseudo-Header (`:method`, `:scheme`, `:authority`, `:path`) aus,
gefolgt von regulären Headern in Einfügereihenfolge.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

Auf einem `H3Client` reiht `send(&req).await` die Anfrage auf dem nächsten
bidirektionalen Client-Stream ein und verarbeitet so lange weiter, bis eine
Antwort eintrifft oder `idle_timeout` abläuft. Die Komfortmethoden
`get(path).await` und `post(path, content_type, body).await` verwenden die aus
der Verbindungs-URL geparste Authority wieder.

## Eine Antwort lesen {#read-a-response}

Lesen Sie die öffentlichen Felder von `H3Response` direkt aus: `status` ist ein
`UInt16`, `body` ist ein eigenes `List<Byte>`, und `headers` sowie `trailers`
sind Listen von `QpackHeaderField`-Werten (`name` und `value` als Text).
Iterieren Sie in Listenreihenfolge, wenn mehrfach vorkommende Feldnamen eine
Rolle spielen. Eine leere `trailers`-Liste steht für eine Antwort ohne
nachgestellte Feldsektion.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Verwenden Sie beim Erstellen einer Antwort `H3Response.ok(body)` für Status
`200_u16` oder `H3Response.status(code)` für einen expliziten Statuscode. Hängen
Sie Header mit `with_header(name, value)` an. Sie können `body` und `trailers`
setzen, bevor Sie die Antwort an `H3Connection.send_response` übergeben. Siehe
die [HTTP/3-Modulübersicht](/de/docs/stdlib/net/http3/).

## Transport und Sitzungswiederaufnahme {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` parst eine `https`-URL (und liefert
`H3ClientError.UnsupportedScheme` für jedes andere Schema), löst die Adresse
der Gegenseite über `core.net.dns.resolve_async` auf (oder parst ein
geklammertes IPv6-Literal direkt) und erzeugt eine In-Memory-Instanz
`H3Connection.new_client(opts.settings)`. Prüfen Sie den aufgelösten Zustand
mit `authority()`, `peer_addr()` und `selected_alpn()`.

`H3Client.connect_resumed(url_text, opts, session, early_data).await` prüft
zunächst `early_data.len()` gegen `session.early_data_limit()`, gibt bei
Überschreitung `H3ClientError.EarlyDataTooLarge` zurück und delegiert
anschließend an `H3Client.connect`. Das Senden von Anfragen, Empfangen von
Antworten der Gegenseite und Bestätigen der Early-Data-Annahme erfordern einen
angebundenen QUIC-Stream-Transport; ohne diesen warten `send`, `get` und `post`
bis `opts.idle_timeout` und geben `H3ClientError.Timeout` zurück. Eine
Feldsektionsbegrenzung steuert die Größe von HTTP/3-Headern unabhängig vom
Early-Data-Limit des Tickets.

## Fehler {#errors}

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

`H3Layer(_)` kapselt das Fehlermodell gemäß RFC 9114 §8.1 — siehe den
[HTTP/3-Fehlerkatalog](/de/docs/stdlib/net/http3/).

## Siehe auch {#see-also}

- [HTTP/3-Frames](/de/docs/stdlib/net/http3/frames) — die Wire-Schicht, die
  `H3Client` ausgibt.
- [QPACK](/de/docs/stdlib/net/http3/qpack) — wie Anfrage-Header komprimiert
  werden.
- [`core.net.quic.api.QuicClient`](/de/docs/cookbook/quic-client) — der
  zugrundeliegende Transport.
