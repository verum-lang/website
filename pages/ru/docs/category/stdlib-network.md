---
id: "page:/ru/docs/category/stdlib-network"
slug: "/ru/docs/category/stdlib-network"
title: "Сеть и Service Mesh"
description: "Указатель страниц документации Verum в разделе «Сеть и Service Mesh»."
locale: "ru"
canonicalId: "page:/docs/category/stdlib-network"
canonicalSha256: "7c71a1af3b303a5f"
---

# Сеть и Service Mesh {#network-service-mesh}

Обзор всех руководств и справочных страниц в разделе **«Сеть и Service Mesh»**:

- [net](/ru/docs/stdlib/net) — TCP, UDP, HTTP, TLS и DNS через сетевые и платформенные интерфейсы среды выполнения Verum.
- [core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK](/ru/docs/stdlib/http2) — Протокол передачи HTTP/2 на чистом Verum (уровень фреймов, SETTINGS, конечный автомат потоков) и сжатие заголовков HPACK (статическая/динамическая таблицы, код Хаффмана, литеральные формы). Основа для любого клиента, сервера или прокси HTTP/2.
- [TLS 1.3](/ru/docs/stdlib/net/tls)
- [QUIC](/ru/docs/stdlib/net/quic)
- [HTTP/3](/ru/docs/stdlib/net/http3)
- [Weft (серверный фреймворк)](/ru/docs/stdlib/net/weft/overview)
- [core.net.proxy — инструментарий L7-обратного прокси](/ru/docs/stdlib/proxy) — Пулы исходящих соединений, активные проверки работоспособности (health checks), балансировщики нагрузки (round-robin, случайный выбор, взвешенный least-conn), автоматические выключатели (circuit breakers) в стиле Hystrix, уровни повторных попыток с бюджетами и ограничители скорости на основе корзины токенов, дырявого ведра и скользящего окна. Строительные блоки для API-шлюзов и плоскостей данных service mesh.
- [mesh](/ru/docs/stdlib/mesh) — Интеграция с service mesh (Envoy xDS, Kubernetes Gateway API)
