---
title: "Клієнт QUIC"
description: "Побудуйте клієнтське оголошення QUIC і закодуйте його транспортні параметри."
locale: "uk"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/uk/docs/cookbook/quic-client"
---

# Клієнт QUIC {#quic-client}

`QuicClientOptions.default()` формує пропозицію TLS 1.3 і транспортні
параметри QUIC клієнта. Сховище довірених сертифікатів за замовчуванням
порожнє (`TrustStore.empty()`). Використовуйте
`QuicClientOptions.with_system_trust()`, щоб запросити системні кореневі
сертифікати, та `with_alpn(protocols)` (`List<List<Byte>>`), щоб задати
байтові назви прикладних протоколів, які пропонуються.

## Кодування оголошення клієнта {#encode-the-client-advertisement}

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

Закодоване оголошення займає 53 байти. Воно надає співрозмовнику вікно
приймання з’єднання 1 МіБ і 256 КіБ для кожного потоку. Початкові ліміти
становлять 100 двонаправлених і 100 однонаправлених потоків. Таймаут простою
дорівнює 30 секундам, а ліміт активних ідентифікаторів з’єднання — два.

## Підключення {#connecting}

`QuicClient.connect(authority, opts).await` розділяє `authority` (`"host:port"`,
з портом 443 за замовчуванням, якщо порт опущено) і розв’язує його через
`core.net.dns.resolve_async`. Помилки розв’язання повертають
`QuicClientError.Resolve`. Після розв’язання високорівневий фасад повідомляє
`QuicClientError.Handshake`, оскільки клієнтський транспорт рукостискання
UDP/TLS недоступний. Відкриття потоків (`open_bidi_stream`, `open_uni_stream`),
надсилання дейтаграм (`send_datagram`) і закриття (`close`) повертають
`QuicClientError.Closed`, доки не існує узгодженого з’єднання та кредиту
керування потоком від співрозмовника.

## Спостережуваність {#observability}

Записуйте зібрані застосунком вимірювання у знімок `QuicStats`. Лічильник
зберігає спостережувану накопичену суму, а вимірювачі (`Gauges`) зберігають
окремі значення, такі як згладжений RTT у мікросекундах і вікно перевантаження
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

Сформовані зразки містять мітку з’єднання `conn="conn-1"`.

## Див. також {#see-also}

- [`core.net.quic`](/uk/docs/stdlib/net/quic/) — довідник модуля та матриця
  контрактів уточнення.
- [Пакети](/uk/docs/stdlib/net/quic/packets) — мережеві формати QUIC.
- [`core.net.h3.client`](/uk/docs/stdlib/net/http3/) — API запитів і
  відповідей HTTP/3 поверх QUIC.
