---
title: Serwer QUIC
description: "Zakoduj parametry transportowe serwera QUIC i poznaj API nasłuchiwania."
locale: "pl"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/pl/docs/cookbook/quic-server"
---

# Serwer QUIC {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` przyjmuje łańcuch
certyfikatów DER zaczynający się od liścia (`List<List<Byte>>`) oraz
`Heap<dyn CertSigner>`. Zaimplementuj protokół `CertSigner` z
`core.net.tls13.handshake.server_sm`, aby wybrać schemat podpisu TLS
(`scheme(&self) -> SignatureScheme`) oraz podpisać dane wejściowe
CertificateVerify (`sign(&self, scheme, signed_input)`). Odczytanie
ogłaszanych parametrów transportowych nie wywołuje klucza podpisującego.
Aby zbadać ogłoszenie serwera niezależnie od poświadczeń, użyj
`TransportParams.server_defaults()`.

W przypadku łańcuchów certyfikatów PEM metoda `Certificate.from_pem_chain`
w `core.security.x509.credential` zachowuje kolejność bloków certyfikatów.

## Ogłoszenie serwera {#server-advertisement}

`opts.transport_params()` wypożycza parametry do przekazania funkcji
`core.net.quic.transport_params.encode`. Serwer przyznaje drugiej stronie
okno odbiorcze połączenia o rozmiarze 10 MiB oraz 1 MiB na każdy strumień.
Ogłasza 128 strumieni w każdym kierunku, 30-sekundowy limit czasu
bezczynności oraz limit aktywnych identyfikatorów połączeń równy cztery.
Użyj `opts.with_alpn(protocols)` (`List<List<Byte>>`), aby ustawić
preferencje ALPN serwera.

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

Zakodowane domyślne ogłoszenie serwera zajmuje 53 bajty.

## Nasłuchiwanie {#listening}

`QuicServer.bind(addr, opts).await` parsuje `addr` za pomocą
`SocketAddr.from_text`. Wysokopoziomowa fasada zwraca `QuicServerError.Bind`
w razie błędu parsowania adresu lub niedostępności transportu nasłuchującego
UDP. `accept().await` zwraca `QuicServerError.Closed` bez powiązanego
gniazda nasłuchującego, a `accept_loop(handler)` wywołuje `accept()` do
momentu otrzymania `QuicServerError.Closed`. Warunkiem wstępnym akceptowanego
połączenia i jego strumieni są powiązany transport nasłuchujący oraz
zakończone uzgadnianie TLS.

## Obserwowalność {#observability}

Utrzymuj `EndpointStats` w komponencie zbierającym pomiary. Scal końcową
migawkę każdego połączenia dokładnie raz i aktualizuj wskaźnik aktywnych
połączeń przy każdej zmianie ich liczby.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Przekaż migawkę punktu końcowego do `render_endpoint` z
`core.net.quic.stats_prometheus`, aby wygenerować wyjście tekstowe w
formacie Prometheus na potrzeby odpowiedzi z metrykami.

## Zobacz także {#see-also}

- [`core.net.quic`](/pl/docs/stdlib/net/quic/) — referencja modułu.
- [Parametry transportowe](/pl/docs/stdlib/net/quic/transport-params) —
  co jest ogłaszane w komunikacie EncryptedExtensions serwera.
- [Uzgadnianie TLS 1.3](/pl/docs/stdlib/net/tls/handshake) — typowana
  maszyna stanów serwera sterująca każdym uzgadnianiem.
