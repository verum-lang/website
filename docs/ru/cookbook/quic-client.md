---
title: "QUIC-клиент"
description: "Сформируйте объявление QUIC-клиента и закодируйте его транспортные параметры."
locale: "ru"
canonicalId: "cookbook/quic-client"
canonicalSha256: "52bd37e85ba62aa4"
slug: "/ru/docs/cookbook/quic-client"
---

# QUIC-клиент {#quic-client}

`QuicClientOptions.default()` формирует клиентское TLS-предложение и транспортные
параметры. Хранилище доверенных сертификатов по умолчанию пусто. Используйте
`QuicClientOptions.with_system_trust()`, чтобы запросить системные корневые
сертификаты доверия, и `with_alpn(protocols)` для задания предлагаемых прикладных
протоколов.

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

Закодированное объявление занимает 53 байта. Оно предоставляет узлу-партнёру
окно приёма соединения размером 1 МиБ и 256 КиБ на каждый поток. Начальное
количество потоков составляет 100 двунаправленных и 100 однонаправленных. Тайм-аут
простоя равен 30 секундам, а лимит активных идентификаторов соединений равен двум.

## Подключение {#connecting}

`QuicClient.connect(authority, opts).await` разрешает имя узла (`authority`).
Ошибки разрешения имён приводят к `QuicClientError.Resolve`. После разрешения фасад
возвращает `QuicClientError.Handshake`, поскольку драйвер UDP/TLS-соединений
недоступен. Открытие потоков и отправка дейтаграмм требуют согласованного
соединения и квоты управления потоком от партнёра.

## Наблюдаемость {#observability}

Фиксируйте собранные приложением измерения в снимке `QuicStats`. Счётчик
(`counter`) хранит накопленное итоговое значение. Индикаторы (`gauges`) хранят
отдельные измерения, такие как сглаженный RTT в микросекундах и окно перегрузки
в байтах.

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

Отрисованные выборки содержат метку соединения `conn="conn-1"`.

## См. также {#see-also}

- [`core.net.quic`](/ru/docs/stdlib/net/quic/) — справочник модуля и матрица
  закрытия V-теорем.
- [Пакеты](/ru/docs/stdlib/net/quic/packets) — форматы проводного представления QUIC.
- [`core.net.h3.client`](/ru/docs/stdlib/net/http3/) — API запросов/ответов HTTP/3,
  построенный поверх.
