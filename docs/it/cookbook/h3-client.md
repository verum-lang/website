---
title: Client HTTP/3
description: "Configurare impostazioni, richieste e risposte del client HTTP/3 con `core.net.h3.client.H3Client` sopra lo stack QUIC in puro Verum."
locale: "it"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/it/docs/cookbook/h3-client"
---

# Client HTTP/3 {#http-3-client}

Le API dei messaggi e dei frame HTTP/3 operano sui byte degli stream QUIC.
`H3Client` risolve l'indirizzo del peer e accoda gli stream unidirezionali
iniziali di controllo HTTP/3 e QPACK in un `H3Connection` in memoria, mentre i
suoi hook di invio e ricezione sul trasporto di rete QUIC non sono ancora
collegati per scambiare byte con il peer. Gli esempi seguenti coprono la
configurazione delle opzioni e delle impostazioni del client, la costruzione
delle richieste e l'ispezione delle risposte in memoria.

## Configurare un limite per la field section {#configure-a-field-section-limit}

Annuncia un limite di 32 KiB sulle field section non compresse inviate dal peer.
`H3Settings.defaults()` omette l'impostazione (`field_section_limit()`
restituisce `Maybe.None`). Passando `0_u64` si annuncia un limite finito di
zero byte; valori superiori a `QUIC_VARINT_MAX` (`2⁶² − 1`) restituiscono
`H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Passa le impostazioni restituite a `ClientOptions.default().with_settings(settings)`
prima di creare il client. `ClientOptions.default()` parte con un trust store
vuoto (`TrustStore.empty()`), ALPN `[b"h3"]`, `idle_timeout` di 30 secondi,
`connect_timeout` di 10 secondi e `verify_hostname: true`; chiama
`ClientOptions.with_system_trust()` per caricare i trust anchor di sistema
quando disponibili.

## Costruire una richiesta {#build-a-request}

`H3Request.get(authority, path)` costruisce una richiesta HTTPS GET. Usa
`H3Request.post(authority, path, body)` per un corpo `List<Byte>` di proprietà
e concatena `with_header(name, value)` per aggiungere `content-type` o un altro
campo header. `to_field_list()` emette prima i quattro pseudo-header della
richiesta (`:method`, `:scheme`, `:authority`, `:path`), seguiti dagli header
regolari in ordine di inserimento.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

Su un `H3Client`, `send(&req).await` accoda la richiesta sul successivo stream
bidirezionale del client e avanza finché non arriva una risposta o scade
`idle_timeout`. I metodi di comodità `get(path).await` e
`post(path, content_type, body).await` riutilizzano l'authority analizzata
dall'URL della connessione.

## Leggere una risposta {#read-a-response}

Leggi direttamente i campi pubblici di `H3Response`: `status` è un `UInt16`,
`body` è un `List<Byte>` di proprietà, e `headers` e `trailers` sono liste di
valori `QpackHeaderField` (testo `name` e `value`). Itera nell'ordine della
lista quando i nomi di campo ripetuti sono rilevanti. Una lista `trailers` vuota
rappresenta una risposta senza field section finale.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Quando costruisci una risposta, usa `H3Response.ok(body)` per lo stato `200_u16`
oppure `H3Response.status(code)` per un codice di stato esplicito. Aggiungi header
con `with_header(name, value)`. Puoi impostare `body` e `trailers` prima di
passare la risposta a `H3Connection.send_response`. Vedi la
[panoramica del modulo HTTP/3](/it/docs/stdlib/net/http3/).

## Trasporto e ripresa (resumption) {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` analizza un URL `https` (restituendo
`H3ClientError.UnsupportedScheme` per qualsiasi altro schema), risolve
l'indirizzo del peer tramite `core.net.dns.resolve_async` (oppure analizza
direttamente un letterale IPv6 tra parentesi quadre) e crea un
`H3Connection.new_client(opts.settings)` in memoria. Ispeziona lo stato risolto
con `authority()`, `peer_addr()` e `selected_alpn()`.

`H3Client.connect_resumed(url_text, opts, session, early_data).await` controlla
prima `early_data.len()` rispetto a `session.early_data_limit()`, restituendo
`H3ClientError.EarlyDataTooLarge` in caso di superamento prima di delegare a
`H3Client.connect`. L'invio di richieste, la ricezione di risposte dal peer e la
conferma dell'accettazione degli early data richiedono un trasporto stream QUIC
collegato; senza di esso, `send`, `get` e `post` attendono fino a
`opts.idle_timeout` e restituiscono `H3ClientError.Timeout`. Un limite di
field section controlla il dimensionamento degli header HTTP/3 indipendentemente
dal limite di early data del ticket.

## Errori {#errors}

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

`H3Layer(_)` incapsula il modello di errore RFC 9114 §8.1 — vedi il
[catalogo degli errori HTTP/3](/it/docs/stdlib/net/http3/).

## Vedi anche {#see-also}

- [Frame HTTP/3](/it/docs/stdlib/net/http3/frames) — il livello wire emesso
  da `H3Client`.
- [QPACK](/it/docs/stdlib/net/http3/qpack) — come vengono compressi gli header
  delle richieste.
- [`core.net.quic.api.QuicClient`](/it/docs/cookbook/quic-client) — il
  trasporto sottostante.
