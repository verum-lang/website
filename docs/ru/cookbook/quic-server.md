---
title: "QUIC-сервер"
description: "Закодируйте транспортные параметры QUIC-сервера и изучите API слушателя."
locale: "ru"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/ru/docs/cookbook/quic-server"
---

# QUIC-сервер {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` принимает цепочку DER-сертификатов
начиная с конечного (`List<List<Byte>>`) и объект `Heap<dyn CertSigner>`.
Реализуйте протокол `CertSigner` из `core.net.tls13.handshake.server_sm`, чтобы
выбрать схему подписи TLS (`scheme(&self) -> SignatureScheme`) и подписывать
входные данные `CertificateVerify` (`sign(&self, scheme, signed_input)`). Чтение
объявляемых транспортных параметров не обращается к ключу подписи. Чтобы
проверить серверное объявление независимо от учётных данных, используйте
`TransportParams.server_defaults()`.

Для PEM-цепочек сертификатов функция `Certificate.from_pem_chain` из
`core.security.x509.credential` сохраняет порядок блоков сертификатов.

## Объявление сервера {#server-advertisement}

`opts.transport_params()` заимствует параметры для передачи в
`core.net.quic.transport_params.encode`. Сервер предоставляет собеседнику окно
приёма соединения 10 МиБ и 1 МиБ на каждый поток. Он объявляет 128 потоков в
каждом направлении, таймаут простоя 30 секунд и лимит в четыре активных
идентификатора соединения. Используйте `opts.with_alpn(protocols)`
(`List<List<Byte>>`), чтобы задать предпочтения ALPN сервера.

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

Закодированное серверное объявление по умолчанию занимает 53 байта.

## Прослушивание {#listening}

`QuicServer.bind(addr, opts).await` разбирает `addr` через
`SocketAddr.from_text`. Высокоуровневый фасад возвращает `QuicServerError.Bind`
при ошибке разбора адреса или недоступности UDP-транспорта слушателя. Без
привязанного слушателя `accept().await` возвращает `QuicServerError.Closed`, а
`accept_loop(handler)` вызывает `accept()` до получения `QuicServerError.Closed`.
Привязанный транспорт слушателя и завершённое рукопожатие TLS являются
обязательными условиями для принятого соединения и его потоков.

## Наблюдаемость {#observability}

Храните `EndpointStats` в компоненте, собирающем метрики. Объединяйте итоговый
снимок каждого закрытого соединения один раз и обновляйте датчик активных
соединений при изменении их числа.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Передайте снимок конечной точки в `render_endpoint` из
`core.net.quic.stats_prometheus`, чтобы сформировать текстовый вывод Prometheus
для ответа с метриками.

## Смотрите также {#see-also}

- [`core.net.quic`](/ru/docs/stdlib/net/quic/) — справочник модуля.
- [Транспортные параметры](/ru/docs/stdlib/net/quic/transport-params) — что
  объявляется в серверном сообщении `EncryptedExtensions`.
- [Рукопожатие TLS 1.3](/ru/docs/stdlib/net/tls/handshake) — типизированный
  конечный автомат сервера, управляющий каждым рукопожатием.
