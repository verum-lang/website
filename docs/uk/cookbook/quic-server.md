---
title: "Сервер QUIC"
description: "Закодуйте транспортні параметри сервера QUIC та ознайомтеся з API слухача."
locale: "uk"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/uk/docs/cookbook/quic-server"
---

# Сервер QUIC {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` приймає ланцюжок DER-сертифікатів,
починаючи з кінцевого (`List<List<Byte>>`), і `Heap<dyn CertSigner>`.
Реалізуйте протокол `CertSigner` із `core.net.tls13.handshake.server_sm`, щоб
вибрати схему підпису TLS (`scheme(&self) -> SignatureScheme`) і підписувати
вхідні дані `CertificateVerify` (`sign(&self, scheme, signed_input)`). Читання
оголошених транспортних параметрів не викликає ключ підпису. Щоб перевірити
серверне оголошення незалежно від облікових даних, використовуйте
`TransportParams.server_defaults()`.

Для PEM-ланцюжків сертифікатів функція `Certificate.from_pem_chain` у
`core.security.x509.credential` зберігає порядок блоків сертифікатів.

## Оголошення сервера {#server-advertisement}

`opts.transport_params()` позичає параметри для передавання в
`core.net.quic.transport_params.encode`. Сервер надає співрозмовнику вікно
приймання з’єднання 10 МіБ і 1 МіБ на кожний потік. Він оголошує 128 потоків у
кожному напрямку, 30-секундний таймаут простою та ліміт у чотири активні
ідентифікатори з’єднання. Використовуйте `opts.with_alpn(protocols)`
(`List<List<Byte>>`), щоб задати пріоритети ALPN сервера.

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

Закодоване стандартне оголошення сервера займає 53 байти.

## Прослуховування {#listening}

`QuicServer.bind(addr, opts).await` розбирає `addr` через
`SocketAddr.from_text`. Високорівневий фасад повертає `QuicServerError.Bind`
у разі помилки розбору адреси або недоступності UDP-транспорту слухача. Без
прив’язаного слухача `accept().await` повертає `QuicServerError.Closed`, а
`accept_loop(handler)` викликає `accept()` до отримання
`QuicServerError.Closed`. Прив’язаний транспорт слухача та завершене
рукостискання TLS є передумовами для прийнятого з’єднання та його потоків.

## Спостережуваність {#observability}

Зберігайте `EndpointStats` у компоненті, що збирає вимірювання. Об’єднуйте
підсумковий знімок кожного закритого з’єднання один раз і оновлюйте вимірювач
активних з’єднань при зміні їхньої кількості.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Передайте знімок кінцевої точки у `render_endpoint` з
`core.net.quic.stats_prometheus`, щоб сформувати текстовий вивід Prometheus
для відповіді з метриками.

## Див. також {#see-also}

- [`core.net.quic`](/uk/docs/stdlib/net/quic/) — довідник модуля.
- [Транспортні параметри](/uk/docs/stdlib/net/quic/transport-params) — що
  оголошується в серверному повідомленні `EncryptedExtensions`.
- [Рукостискання TLS 1.3](/uk/docs/stdlib/net/tls/handshake) — типізований
  скінченний автомат сервера, що керує кожним рукостисканням.
