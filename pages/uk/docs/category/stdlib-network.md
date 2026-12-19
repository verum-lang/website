---
id: "page:/uk/docs/category/stdlib-network"
slug: "/uk/docs/category/stdlib-network"
title: "Мережа"
description: "Покажчик сторінок документації Verum у розділі «Мережа»."
locale: "uk"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "9b97c191596d51d9"
---

# Мережа {#network}

Перегляньте всі посібники та довідкові сторінки в розділі **«Мережа»**:

- [net](/uk/docs/stdlib/net) — TCP, UDP, HTTP, TLS і DNS через мережеві інтерфейси та інтерфейси платформного середовища виконання Verum.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/uk/docs/stdlib/http2) — Дротовий протокол HTTP/2 на чистому Verum (фреймовий рівень, SETTINGS, скінченний автомат потоків) і стиснення заголовків HPACK (статичні/динамічні таблиці, Хаффман, літеральні форми). Субстрат для будь-якого клієнта, сервера чи проксі HTTP/2.
- [QUIC та HTTP/3 — перенаправлення](/uk/docs/stdlib/quic-http3) — Стек QUIC v1 (RFC: охоплена підмножина/9002) + HTTP/3 (RFC 9114) + QPACK (RFC 9204) на чистому Verum тепер розміщений в окремих розділах.
- [TLS 1.3](/uk/docs/stdlib/net/tls)
- [QUIC](/uk/docs/stdlib/net/quic)
- [HTTP/3](/uk/docs/stdlib/net/http3)
- [Weft (серверний фреймворк)](/uk/docs/stdlib/net/weft/overview)
- [core.net.proxy — інструментарій зворотного L7-проксі](/uk/docs/stdlib/proxy) — Пули вихідних з'єднань, активні перевірки стану, балансувальники навантаження (round-robin, випадковий, зважений із найменшою кількістю з'єднань), автоматичні вимикачі в стилі Hystrix, рівні повторних спроб із бюджетами та обмежувачі частоти (token bucket / leaky bucket / ковзне вікно). Будівельні блоки для API-шлюзів і площин даних сервісної сітки.
- [core.protobuf — кодек дротового формату Protocol Buffers](/uk/docs/stdlib/protobuf) — Низькорівневий кодер / декодер для канонічного дротового формату Protocol Buffers (google.protobuf від Google). Кодування tag / varint / fixed / length-delimited із потоковим читачем Cursor і допоміжними засобами zero-copy представлень.
- [core.compress — кодеки стиснення](/uk/docs/stdlib/compress) — Стиснення Gzip, сирий DEFLATE, zlib, LZ4, Brotli та Zstd, обмежене декодування та вибір кодека.
- [encoding](/uk/docs/stdlib/encoding) — Кодування та серіалізація даних (JSON, CBOR, MessagePack, Base64/охоплена підмножина, hex, PEM, JCS, JSON Pointer, varint, DER)
- [signal](/uk/docs/stdlib/signal) — Підписка на сигнали процесів у Linux і macOS
- [mesh](/uk/docs/stdlib/mesh) — Інтеграція із сервісною сіткою (Envoy xDS, Kubernetes Gateway API)
