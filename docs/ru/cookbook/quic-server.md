---
title: "QUIC-сервер"
description: "Закодируйте транспортные параметры QUIC-сервера и изучите API слушателя."
locale: "ru"
canonicalId: "cookbook/quic-server"
canonicalSha256: "1a34b14d0fe8715e"
slug: "/ru/docs/cookbook/quic-server"
---

# QUIC-сервер {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` принимает цепочку DER-сертификатов
в порядке от конечного к корневому (leaf-first) и `Heap<dyn CertSigner>`.
Реализуйте протокол подписывающего объекта из `core.net.tls13.handshake.server_sm`,
чтобы выбрать схему подписи TLS и подписать входные данные CertificateVerify.
Чтение объявляемых транспортных параметров не использует ключ подписи.
Интерпретатор может сообщить об ошибке разрушения при освобождении упакованного
в `Heap` протокольного подписывающего объекта. Чтобы проверить объявление сервера
независимо от учётных данных, используйте `TransportParams.server_defaults()`.

Для цепочек сертификатов в формате PEM функция `Certificate.from_pem_chain` из
`core.security.x509.credential` сохраняет порядок блоков сертификатов.

## Объявление сервера {#server-advertisement}

`opts.transport_params()` заимствует параметры для передачи в
`core.net.quic.transport_params.encode`. Сервер предоставляет партнёру окно
приёма соединения размером 10 МиБ и 1 МиБ на каждый поток. Он объявляет по 128
потоков в каждом направлении, тайм-аут простоя 30 секунд и лимит активных
идентификаторов соединений, равный четырём. Используйте `opts.with_alpn(protocols)`,
чтобы задать предпочтения ALPN сервера.

## Прослушивание {#listening}

`QuicServer.bind(addr, opts).await` разбирает адрес слушателя. Фасад возвращает
`QuicServerError.Bind` при ошибке разбора или недоступности UDP-транспорта
слушателя. Успешно созданный слушатель и завершённое рукопожатие TLS являются
необходимыми условиями для принятого соединения и его потоков.

## Наблюдаемость {#observability}

Храните `EndpointStats` в компоненте, который собирает измерения. Выполняйте
слияние итогового снимка каждого соединения один раз и обновляйте индикатор
активных соединений при изменении их числа.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Передайте снимок конечной точки в `render_endpoint` из
`core.net.quic.stats_prometheus`, чтобы сформировать текст для ответа с метриками.

## См. также {#see-also}

- [`core.net.quic`](/ru/docs/stdlib/net/quic/) — справочник модуля.
- [Транспортные параметры](/ru/docs/stdlib/net/quic/transport-params) —
  что объявляется в серверном сообщении EncryptedExtensions.
- [Рукопожатие TLS 1.3](/ru/docs/stdlib/net/tls/handshake) — серверный
  типизированный конечный автомат, управляющий каждым рукопожатием.
