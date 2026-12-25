---
title: Klient QUIC
description: "Zbuduj ogłoszenie klienta QUIC i zakoduj jego parametry transportowe."
locale: "pl"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/pl/docs/cookbook/quic-client"
---

# Klient QUIC {#quic-client}

`QuicClientOptions.default()` konstruuje ofertę TLS 1.3 klienta oraz
parametry transportowe QUIC. Domyślny magazyn zaufania jest pusty
(`TrustStore.empty()`). Użyj `QuicClientOptions.with_system_trust()`, aby
zażądać systemowych kotwic zaufania, oraz `with_alpn(protocols)`
(`List<List<Byte>>`), aby ustawić zakodowane na potrzeby sieci protokoły
aplikacyjne do zaoferowania.

## Kodowanie ogłoszenia klienta {#encode-the-client-advertisement}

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

Zakodowane ogłoszenie zajmuje 53 bajty. Przyznaje ono drugiej stronie
okno odbiorcze połączenia o rozmiarze 1 MiB oraz 256 KiB na każdy strumień.
Początkowe limity strumieni to 100 strumieni dwukierunkowych i 100
jednokierunkowych. Limit czasu bezczynności wynosi 30 sekund, a limit
aktywnych identyfikatorów połączeń to dwa.

## Łączenie {#connecting}

`QuicClient.connect(authority, opts).await` rozdziela `authority`
(`"host:port"`, domyślnie port 443 w razie pominięcia) i rozwiązuje nazwę
przez `core.net.dns.resolve_async`. Błędy rozwiązywania nazw zwracają
`QuicClientError.Resolve`. Po rozwiązaniu nazwy wysokopoziomowa fasada
zgłasza `QuicClientError.Handshake`, ponieważ transport uzgadniania
klienta UDP/TLS jest niedostępny. Otwieranie strumieni (`open_bidi_stream`,
`open_uni_stream`), wysyłanie datagramów (`send_datagram`) oraz zamykanie
(`close`) zwracają `QuicClientError.Closed`, dopóki nie istnieją
wynegocjowane połączenie oraz kredyt sterowania przepływem partnera.

## Obserwowalność {#observability}

Zapisuj pomiary zebrane przez aplikację w migawce `QuicStats`. Licznik
przechowuje zaobserwowaną sumę skumulowaną. Wskaźniki (gauges) przechowują
pojedyncze pomiary, takie jak wygładzony czas RTT w mikrosekundach oraz
okno przeciążenia w bajtach.

```verum
mount core.net.quic.stats.{QuicStats, QuicCounter, QuicGauge};
mount core.net.quic.stats_prometheus.render_connection;

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

Wyrenderowane próbki są opatrzone etykietą połączenia `conn="conn-1"`.

## Zobacz także {#see-also}

- [`core.net.quic`](/pl/docs/stdlib/net/quic/) — referencja modułu oraz
  macierz kontraktów uściśleń.
- [Pakiety](/pl/docs/stdlib/net/quic/packets) — formaty sieciowe QUIC.
- [`core.net.h3.client`](/pl/docs/stdlib/net/http3/) — API żądań/odpowiedzi
  HTTP/3 zbudowane na tej warstwie.
