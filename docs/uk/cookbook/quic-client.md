---
title: "Клієнт QUIC"
description: "Побудуйте клієнтське оголошення QUIC і закодуйте його транспортні параметри."
locale: "uk"
canonicalId: "cookbook/quic-client"
canonicalSha256: "52bd37e85ba62aa4"
slug: "/uk/docs/cookbook/quic-client"
---

# Клієнт QUIC {#quic-client}

`QuicClientOptions.default()` створює TLS-пропозицію клієнта та його
транспортні параметри. Сховище довірених сертифікатів за замовчуванням
порожнє. Використовуйте `QuicClientOptions.with_system_trust()`, щоб
запросити системні корені довіри, та `with_alpn(protocols)`, щоб задати
протоколи прикладного рівня для пропозиції.

## Кодування клієнтського оголошення {#encode-the-client-advertisement}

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

Закодоване оголошення займає 53 байти. Воно надає вузлу-співрозмовнику
вікно приймання з’єднання 1 МіБ і 256 КіБ для кожного потоку. Початкова
кількість потоків становить 100 двонапрямлених і 100 однонапрямлених
потоків. Тайм-аут простою дорівнює 30 секундам, а ліміт активних
ідентифікаторів з’єднання — два.

## Встановлення з’єднання {#connecting}

`QuicClient.connect(authority, opts).await` розв’язує адресу вузла
(`authority`). Помилки розв’язання повертають `QuicClientError.Resolve`.
Після розв’язання фасад повідомляє про `QuicClientError.Handshake`,
оскільки драйвер з’єднання UDP/TLS недоступний. Відкриття потоків і
надсилання дейтаграм потребують узгодженого з’єднання та кредиту керування
потоком від співрозмовника.

## Спостережуваність {#observability}

Записуйте вимірювання, зібрані застосунком, у знімок `QuicStats`.
Лічильник зберігає спостережуваний накопичувальний підсумок. Шкали
(`gauge`) зберігають окремі вимірювання, як-от згладжений RTT у
мікросекундах і вікно перевантаження в байтах.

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

Згенеровані вибірки мають мітку з’єднання `conn="conn-1"`.

## Дивіться також {#see-also}

- [`core.net.quic`](/uk/docs/stdlib/net/quic/) — довідник модуля + матриця
  закриття V-теорем.
- [Пакети](/uk/docs/stdlib/net/quic/packets) — дротові формати QUIC.
- [`core.net.h3.client`](/uk/docs/stdlib/net/http3/) — API запитів/відповідей
  H3, побудований поверх QUIC.
