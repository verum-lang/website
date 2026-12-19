---
id: "page:/ru/docs/category/stdlib-network"
slug: "/ru/docs/category/stdlib-network"
title: "Сеть"
description: "Указатель страниц документации Verum в разделе «Сеть»."
locale: "ru"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "9b97c191596d51d9"
---

# Сеть {#network}

Просмотрите все руководства и справочные страницы в разделе **Сеть**:

- [net](/ru/docs/stdlib/net) — TCP, UDP, HTTP, TLS и DNS через сетевые интерфейсы и платформенные интерфейсы среды выполнения Verum.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/ru/docs/stdlib/http2) — Протокол передачи данных HTTP/2 на чистом Verum (уровень кадров, SETTINGS, конечный автомат потока) и сжатие заголовков HPACK (статическая/динамическая таблицы, код Хаффмана, литеральные формы). Основа для любого клиента, сервера или прокси HTTP/2.
- [QUIC и HTTP/3 — перенаправление](/ru/docs/stdlib/quic-http3) — Стек QUIC v1 (RFC, покрытое подмножество/9002) + HTTP/3 (RFC 9114) + QPACK (RFC 9204) на чистом Verum теперь находится в отдельных разделах.
- [TLS 1.3](/ru/docs/stdlib/net/tls)
- [QUIC](/ru/docs/stdlib/net/quic)
- [HTTP/3](/ru/docs/stdlib/net/http3)
- [Weft (серверный фреймворк)](/ru/docs/stdlib/net/weft/overview)
- [core.net.proxy — инструментарий L7 обратного прокси](/ru/docs/stdlib/proxy) — Пулы исходящих соединений, активные проверки работоспособности, балансировщики нагрузки (round-robin, случайный, взвешенный least-conn), автоматические выключатели (circuit breakers) в стиле Hystrix, уровни повторных попыток с бюджетами и ограничители скорости на основе token/leaky/sliding-window. Строительные блоки для API-шлюзов и плоскостей данных service-mesh.
- [core.protobuf — кодек формата передачи Protocol Buffers](/ru/docs/stdlib/protobuf) — Низкоуровневый кодировщик / декодировщик для канонического формата передачи Protocol Buffers (google.protobuf от Google). Кодирование tag / varint / fixed / length-delimited с потоковым читателем Cursor и вспомогательными представлениями без копирования (zero-copy).
- [core.compress — кодеки сжатия](/ru/docs/stdlib/compress) — Сжатие Gzip, raw DEFLATE, zlib, LZ4, Brotli и Zstd, ограниченное декодирование и выбор кодека.
- [encoding](/ru/docs/stdlib/encoding) — Кодирование и сериализация данных (JSON, CBOR, MessagePack, Base64/покрытое подмножество, hex, PEM, JCS, JSON Pointer, varint, DER)
- [signal](/ru/docs/stdlib/signal) — Подписка на сигналы процесса в Linux и macOS
- [mesh](/ru/docs/stdlib/mesh) — Интеграция с service-mesh (Envoy xDS, Kubernetes Gateway API)
