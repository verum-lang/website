---
title: "QUIC-клиент"
description: "Сформируйте объявление QUIC-клиента и закодируйте его транспортные параметры."
locale: "ru"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/ru/docs/cookbook/quic-client"
---

# QUIC-клиент {#quic-client}

`QuicClientOptions.default()` формирует предложение TLS 1.3 и транспортные
параметры QUIC клиента. Хранилище доверенных сертификатов по умолчанию пустое
(`TrustStore.empty()`). Используйте `QuicClientOptions.with_system_trust()`,
чтобы запросить системные корневые сертификаты, и `with_alpn(protocols)`
(`List<List<Byte>>`), чтобы задать байтовые идентификаторы предлагаемых
прикладных протоколов.

## Кодирование объявления клиента {#encode-the-client-advertisement}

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

Закодированное объявление занимает 53 байта. Оно выделяет собеседнику окно
приёма соединения 1 МиБ и 256 КиБ на каждый поток. Начальные лимиты составляют
100 двунаправленных и 100 однонаправленных потоков. Таймаут простоя равен 30
секундам, а предел активных идентификаторов соединения — два.

## Подключение {#connecting}

`QuicClient.connect(authority, opts).await` разбирает `authority` (`"host:port"`,
с портом 443 по умолчанию, если порт опущен) и разрешает адрес через
`core.net.dns.resolve_async`. Ошибки разрешения возвращают
`QuicClientError.Resolve`. После разрешения высокоуровневый фасад возвращает
`QuicClientError.Handshake`, так как клиентский транспорт рукопожатия UDP/TLS
недоступен. Открытие потоков (`open_bidi_stream`, `open_uni_stream`), отправка
дейтаграмм (`send_datagram`) и закрытие (`close`) возвращают
`QuicClientError.Closed` до установления согласованного соединения и получения
кредита управления потоком от собеседника.

## Наблюдаемость {#observability}

Записывайте собранные приложением измерения в снимок `QuicStats`. Счётчик
хранит наблюдаемую накопленную сумму, а датчики (`Gauges`) хранят отдельные
значения, такие как сглаженный RTT в микросекундах и окно перегрузки в байтах.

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

Сформированные выборки помечаются меткой соединения `conn="conn-1"`.

## Смотрите также {#see-also}

- [`core.net.quic`](/ru/docs/stdlib/net/quic/) — справочник модуля и матрица
  контрактов уточнения.
- [Пакеты](/ru/docs/stdlib/net/quic/packets) — сетевые форматы QUIC.
- [`core.net.h3.client`](/ru/docs/stdlib/net/http3/) — прикладной API
  запросов и ответов HTTP/3 поверх QUIC.
