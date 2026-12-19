---
id: "page:/uk/docs/category/stdlib-network"
slug: "/uk/docs/category/stdlib-network"
title: "Мережа та сервісна сітка"
description: "Покажчик сторінок документації Verum у розділі «Мережа та сервісна сітка»."
locale: "uk"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "7c71a1af3b303a5f"
---

# Мережа та сервісна сітка {#network-service-mesh}

Перегляньте всі посібники та довідкові сторінки в розділі **Мережа та сервісна сітка**:

- [net](/uk/docs/stdlib/net) — TCP, UDP, HTTP, TLS і DNS через мережеві інтерфейси Verum та інтерфейси середовища виконання платформи.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/uk/docs/stdlib/http2) — Дротовий протокол HTTP/2 на чистому Verum (рівень фреймів, SETTINGS, скінченний автомат потоків) і стиснення заголовків HPACK (статичні/динамічні таблиці, кодування Гаффмана, літеральні форми). Основа для будь-якого HTTP/2-клієнта, сервера чи проксі.
- [TLS 1.3](/uk/docs/stdlib/net/tls)
- [QUIC](/uk/docs/stdlib/net/quic)
- [HTTP/3](/uk/docs/stdlib/net/http3)
- [Weft (серверний фреймворк)](/uk/docs/stdlib/net/weft/overview)
- [core.net.proxy — інструментарій зворотного проксі рівня L7](/uk/docs/stdlib/proxy) — Пули з’єднань до апстрімів, активні перевірки справності, балансувальники навантаження (round-robin, випадковий, зважений за найменшою кількістю з’єднань), запобіжники у стилі Hystrix, рівні повторних спроб із бюджетами та обмежувачі швидкості (токенне відро, діряве відро, ковзне вікно). Будівельні блоки для API-шлюзів і площин даних сервісних сіток.
- [mesh](/uk/docs/stdlib/mesh) — Інтеграція із сервісною сіткою (Envoy xDS, Kubernetes Gateway API)
