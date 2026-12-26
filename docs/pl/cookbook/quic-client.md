---
title: Klient QUIC
description: Połącz się z serwerem QUIC v1 przez UDP i TLS 1.3, otwieraj wielokrotne strumienie, wymieniaj datagramy, obsługuj błędy i eksportuj metryki.
locale: "pl"
canonicalId: "cookbook/quic-client"
canonicalSha256: "69a2301ab8f45a4c"
slug: "/pl/docs/cookbook/quic-client"
---

# Klient QUIC {#quic-client}

Transport QUIC w czystym Verum (`core.net.quic`) implementuje RFC 9000,
RFC 9001 (harmonogram kluczy i uzgadnianie TLS 1.3) oraz RFC 9002 (wykrywanie
utraty pakietów i sterowanie przeciążeniem) bezpośrednio nad UDP. Użyj
`QuicConfig` oraz `QuicConnection` do aktywnych połączeń klienckich, a
`core.net.quic.transport_params` / `core.net.quic.stats` do inspekcji
parametrów na poziomie przewodowym i obserwowalności w formacie Prometheus.

## Połączenie i wymiana bajtów na strumieniu dwukierunkowym {#connect-and-exchange-bytes-on-a-bidirectional-stream}

Zbuduj konfigurację klienta za pomocą `QuicConfig.client(server_name)` (co
domyślnie włącza weryfikację certyfikatu partnera), wybierz protokoły ALPN
oraz limity sterowania przepływem, rozwiąż `SocketAddr` partnera i nawiąż
połączenie przez `QuicConnection.connect(&peer, config).await?`:

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.quic.{
    ApplicationErrorCode, QuicConfig, QuicConnection, QuicError,
};
mount core.time.duration.{Duration};

async fn quic_echo(host: &Text, port: Int, payload: &[Byte]) -> Result<List<Byte>, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["echo-v1"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_initial_max_data(16 * 1024 * 1024)
        .with_initial_max_stream_data_bidi_local(1 * 1024 * 1024)
        .with_initial_max_streams_bidi(100)
        .with_max_idle_timeout(Duration.from_secs(30));

    let conn = QuicConnection.connect(&peer, config)
        .await
        .map_err(|e| f"connect: {e}")?;

    let stream = conn.open_bidi_stream()
        .await
        .map_err(|e| f"open stream: {e}")?;

    stream.write_all(payload).await.map_err(|e| f"write: {e}")?;
    stream.finish().await.map_err(|e| f"finish: {e}")?;

    let mut reply: List<Byte> = [];
    let mut buf: [Byte; 4096] = [0_u8; 4096];
    loop {
        let n = stream.read(&mut buf[..]).await.map_err(|e| f"read: {e}")?;
        if n == 0 {
            break; // partner wysłał FIN
        }
        reply.extend_from_slice(&buf[..n]);
    }

    conn.close(ApplicationErrorCode.new(0_u64), &"done")
        .await
        .map_err(|e| f"close: {e}")?;

    Result.Ok(reply)
}
```

Najważniejsze konstruktory klienta `QuicConfig`:

| Konstruktor / metoda | Efekt |
| --- | --- |
| `QuicConfig.client(server_name)` | Rola klienta z SNI `server_name`, `verify_peer = true`, limitem bezczynności 30 s i oknem połączenia 16 MiB. |
| `.with_alpn(&[Text])` | Dopisuje identyfikatory protokołów ALPN (na przykład `&["h3"]` lub `&["my-rpc"]`). |
| `.with_verify_peer(Bool)` | Włącza lub wyłącza walidację certyfikatu partnera (utrzymuj `true` w produkcji). |
| `.with_initial_max_data(UInt64)` | Okno odbioru sterowania przepływem na poziomie połączenia w bajtach. |
| `.with_initial_max_stream_data_bidi_local(UInt64)` | Początkowe okno odbioru dla lokalnie otwartych strumieni dwukierunkowych. |
| `.with_initial_max_streams_bidi(UInt64)` | Maksymalna liczba współbieżnych strumieni dwukierunkowych inicjowanych przez partnera. |
| `.with_max_idle_timeout(Duration)` | Limit bezczynności połączenia (ogranicza również czas trwania uzgadniania). |
| `.with_datagrams(Bool)` | Ogłasza obsługę zawodnych datagramów RFC 9221. |
| `.with_early_data(Bool)` | Włącza wczesne dane 0-RTT tam, gdzie są obsługiwane. |

Aktywne punkty końcowe możesz sprawdzić za pomocą `conn.local_addr()`,
`conn.peer_addr()` oraz `conn.is_established()`.

## Strumienie jednokierunkowe i zakańczanie strumieni {#unidirectional-streams-and-stream-termination}

Użyj `conn.open_uni_stream().await?` dla komunikatów sterujących lub
telemetrii typu „wyślij i zapomnij”, gdy na tym samym strumieniu nie wraca
żadna odpowiedź. Każdy `QuicStream` udostępnia `stream_id()`,
`direction()` (`StreamDirection.Bidirectional` lub
`StreamDirection.Unidirectional`), `write(&[Byte])`, `write_all(&[Byte])`,
`read(&mut [Byte])`, `finish()`, `reset(code)` (`RESET_STREAM`, przerywający
stronę nadawczą) oraz `stop_sending(code)` (`STOP_SENDING`, przerywający
stronę odbiorczą):

```verum
mount core.net.quic.{ApplicationErrorCode, QuicConnection, QuicError};

async fn send_telemetry(conn: &QuicConnection, frame: &[Byte]) -> Result<(), QuicError> {
    let stream = conn.open_uni_stream().await?;
    match stream.write_all(frame).await {
        Result.Ok(()) => stream.finish().await,
        Result.Err(err) => {
            let _ = stream.reset(ApplicationErrorCode.new(1_u64)).await;
            Result.Err(err)
        }
    }
}
```

## Zdarzenia połączenia i zawodne datagramy (RFC 9221) {#connection-events-and-unreliable-datagrams-rfc-9221}

Włącz datagramy w `QuicConfig` za pomocą `.with_datagrams(true)` i wysyłaj
ładunki przez `conn.send_datagram(bytes).await?`. Odbieraj strumienie
inicjowane przez partnera, przychodzące datagramy i powiadomienia cyklu życia,
odpytując `conn.next_event().await?`:

```verum
mount core.net.quic.{
    ApplicationErrorCode, ConnectionEvent, QuicConnection, QuicError, StreamDirection,
};

async fn drive_events(conn: &QuicConnection) -> Result<(), QuicError> {
    conn.send_datagram("heartbeat".as_bytes()).await?;

    loop {
        match conn.next_event().await? {
            ConnectionEvent.HandshakeCompleted => {}
            ConnectionEvent.DatagramReceived(bytes) => {
                print(f"datagram ({bytes.len()} bytes)");
            }
            ConnectionEvent.IncomingStream(stream) => {
                let id = stream.stream_id();
                match stream.direction() {
                    StreamDirection.Bidirectional => {
                        let _ = stream.stop_sending(ApplicationErrorCode.new(0_u64)).await;
                    }
                    StreamDirection.Unidirectional => {
                        let mut buf: [Byte; 1024] = [0_u8; 1024];
                        let n = stream.read(&mut buf[..]).await?;
                        print(f"uni stream {id}: {n} bytes");
                    }
                }
            }
            ConnectionEvent.PeerClosed { code, reason } => {
                print(f"peer closed connection ({code}): {reason}");
                break;
            }
            ConnectionEvent.Closed => break,
        }
    }
    Result.Ok(())
}
```

## Obsługa błędów {#error-handling}

`core.net.quic.QuicError` rozróżnia błędy nawiązywania połączenia,
błędy transportowe RFC 9000 §20 (`TransportErrorCode`), kody zamknięcia i
resetu na poziomie aplikacji (`ApplicationErrorCode`) oraz przekroczenia czasu:

| Wariant `QuicError` | Znaczenie |
| --- | --- |
| `ConnectionRefused(Text)` | Partner lub lokalna tabela sesji odrzuciła połączenie. |
| `HandshakeFailed(Text)` | Uzgadnianie TLS 1.3 lub weryfikacja certyfikatu nie powiodły się. |
| `TransportError { code, frame_type, reason }` | Błąd transportowy RFC 9000 §20.1 niosący `TransportErrorCode` i typ ramki wyzwalającej. |
| `ApplicationError { code, reason }` | Partner zamknął połączenie z kodem `ApplicationErrorCode`. |
| `StreamReset { stream_id, code }` | Partner zresetował `stream_id` poprzez `RESET_STREAM`. |
| `IdleTimeout` | Zegar uzgadniania lub bezczynności wygasł bez postępu ze strony partnera. |
| `StatelessReset` | Otrzymano bezstanowy token resetu od partnera (RFC 9000 §10.3). |
| `VersionMismatch` | Partner nie obsługuje QUIC v1. |
| `InvalidTransportParameter(Text)` | Zniekształcony lub wykraczający poza zakres parametr transportowy partnera. |
| `Closed` | Podjęto operację na zamkniętym połączeniu lub strumieniu. |

## Niskopoziomowe parametry transportowe i `core.net.quic.api` {#low-level-transport-parameters-and-core-net-quic-api}

Gdy kodujesz lub walidujesz parametry transportowe QUIC bezpośrednio
(RFC 9000 §18), użyj `core.net.quic.transport_params.{TransportParams, encode, decode}`
lub `core.net.quic.api.QuicClientOptions`:

- `QuicClientOptions.default()` buduje ofertę TLS 1.3 i `TransportParams.client_defaults()` z pustym magazynem zaufania (`TrustStore.empty()`).
- `QuicClientOptions.with_system_trust()` wczytuje systemowe kotwice zaufania, a `.with_alpn(protocols)` (`List<List<Byte>>`) konfiguruje zakodowane przewodowo oferty ALPN.

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

Domyślne ogłoszenie klienta zajmuje 53 bajty: okno odbioru połączenia 1 MiB,
256 KiB na strumień, 100 strumieni dwukierunkowych i 100 jednokierunkowych,
limit bezczynności 30 sekund oraz limit aktywnych identyfikatorów połączeń
równy dwa.

:::note{title="QuicConnection a core.net.quic.api.QuicClient"}

Używaj `core.net.quic.QuicConnection.connect` (pokazanego powyżej) do
żywych połączeń QUIC przez UDP + TLS 1.3. Osobna fasada
`core.net.quic.api.QuicClient` rozwiązuje nazwy hostów przez
`core.net.dns.resolve_async` (zgłaszając `QuicClientError.Resolve` przy
błędzie DNS) i zwraca `QuicClientError.Handshake`, ponieważ jej punkt
podpięcia transportu nie jest podłączony do środowiska uruchomieniowego UDP;
wywołania strumieni, datagramów i zamykania na `QuicClient` zwracają
`QuicClientError.Closed`.

:::

## Obserwowalność {#observability}

Zapisz zaobserwowane liczniki i mierniki połączenia w migawce `QuicStats`
i wyeksportuj tekst w formacie Prometheus za pomocą `render_connection`:

```verum
mount core.net.quic.stats.{QuicCounter, QuicGauge, QuicStats};
mount core.net.quic.stats_prometheus.{render_connection};

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

Wyrenderowane próbki niosą etykietę połączenia `conn="conn-1"`.

## Zobacz także {#see-also}

- [`core.net.quic`](/pl/docs/stdlib/net/quic/) — referencja modułu i macierz kontraktów.
- [Pakiety](/pl/docs/stdlib/net/quic/packets) — formaty przewodowe QUIC.
- [Parametry transportowe](/pl/docs/stdlib/net/quic/transport-params) — katalog parametrów RFC 9000 §18.
- [Serwer QUIC](/pl/docs/cookbook/quic-server) — akceptowanie połączeń i strumieni QUIC.
- [Klient HTTP/3](/pl/docs/cookbook/h3-client) — API żądań/odpowiedzi HTTP/3 zbudowane na `QuicConnection`.
