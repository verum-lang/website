---
title: HTTP/3-Client
description: HTTP/3-Anfragen mit `core.net.h3.client.H3Client` auf Basis des reinen Verum-QUIC-Stacks stellen.
locale: "de"
canonicalId: "cookbook/h3-client"
canonicalSha256: "12efbb3d85e533d8"
slug: "/de/docs/cookbook/h3-client"
---

# HTTP/3-Client {#http-3-client}

Die HTTP/3-Nachrichten- und Frame-APIs arbeiten auf QUIC-Stream-Bytes. Der
High-Level-Client löst derzeit die Gegenstelle auf und reiht deren
Steuerungsstreams in die Warteschlange ein, sein Transport tauscht jedoch keine
Anwendungsbytes aus. Die folgenden Beispiele behandeln die Konfiguration der
Verbindung und die Arbeit mit Antwortdaten im Speicher.

## Ein Feldabschnitts-Limit konfigurieren {#configure-a-field-section-limit}

Kündigen Sie ein Limit von 32 KiB für die unkomprimierten Feldabschnitte an,
die die Gegenstelle sendet. Standardmäßig wird die Einstellung weggelassen.
Ein Wert von null stellt ein endliches Limit dar.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Übergeben Sie die zurückgegebenen Einstellungen an
`ClientOptions.default().with_settings(settings)`, bevor Sie den Client
erstellen.

## Eine Anfrage erstellen {#build-a-request}

`H3Request.get(authority, path)` erstellt ein GET. Verwenden Sie
`H3Request.post(authority, path, body)` für einen eigenen Byte-Body und
verketten Sie `with_header(name, value)`, um einen Content-Type oder ein
anderes Feld anzugeben. `to_field_list()` gibt zuerst die
Anfrage-Pseudo-Header aus. Reguläre Header folgen in der Reihenfolge, in der
Sie sie hinzugefügt haben. Übergeben Sie die Anfrage an `client.send(&req)`.
Die Hilfsmethoden `get(path)` und `post(path, content_type, body)` des Clients
verwenden die Authority aus der Verbindungs-URL.

## Eine Antwort lesen {#read-a-response}

Lesen Sie die Felder direkt aus. `status` ist ein `UInt16`, und `body` ist
eine eigene `List<Byte>`. Die Listen `headers` und `trailers` enthalten
`QpackHeaderField`-Werte mit `name` und `value` als Text. Iterieren Sie in
Listenreihenfolge, wenn wiederholte Namen eine Rolle spielen. Eine leere
`trailers`-Liste steht für eine Antwort ohne abschließenden Feldabschnitt.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Verwenden Sie beim Erstellen einer Antwort `H3Response.ok(body)` für Status 200
oder `H3Response.status(code)`, um einen Status explizit zu wählen. Hängen Sie
Header mit `with_header(name, value)` an. Sie können den Body zuweisen und
Trailer anhängen, bevor Sie die Antwort an `H3Connection.send_response`
übergeben. [HTTP/3-Antwortbeispiel](/de/docs/stdlib/net/http3/)

## Transport und Wiederaufnahme {#transport-and-resumption}

`H3Client.connect` parst eine HTTPS-URL und löst die Adresse der Gegenstelle
auf. `connect_resumed` prüft außerdem die Early-Data-Länge gegen das
TLS-Session-Ticket. Beide Konstruktoren bauen eine HTTP/3-Verbindung im
Speicher auf. Das Senden von Anfragen, das Empfangen von Antworten und die
Bestätigung der Early-Data-Akzeptanz mit einer Gegenstelle erfordern einen
QUIC-Stream-Transport. Ein Feldabschnitts-Limit steuert die HTTP/3-Headergröße
unabhängig vom Early-Data-Limit des Tickets.

## Fehler {#errors}

```verum
public type H3ClientError is
    | UrlParse(UrlError)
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

`H3Layer(_)` umschließt die Fehlercodes nach RFC 9114 §8.1 — siehe
[`h3_error_variants`](/de/docs/stdlib/net/http3/).

## Siehe auch {#see-also}

- [HTTP/3-Frames](/de/docs/stdlib/net/http3/frames) — die Wire-Schicht, die
  `H3Client` ausgibt.
- [QPACK](/de/docs/stdlib/net/http3/qpack) — wie Anfrage-Header komprimiert
  werden.
- [`core.net.quic.api.QuicClient`](/de/docs/cookbook/quic-client) — der
  Transport darunter.
