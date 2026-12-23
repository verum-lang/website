---
id: "page:/ru/blog"
slug: "/ru/blog"
ogType: "website"
title: "Инженерный блог Verum"
description: "О языке Verum, его развитии и применении на практике."
locale: "ru"
canonicalId: "page:/blog"
canonicalSha256: "f6f9a602eb45d1e7"
---

# Инженерный блог Verum {#verum-engineering-blog}

О языке Verum, его развитии и применении на практике.

## [Как проверить правку ИИ-агента, которая проходит все тесты](/ru/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Команда Verum*

Уберём одно условие и получим восемь верных ответов при нарушенном контракте. Затем изменим сам тест и посмотрим, почему проверка доказательства всё ещё проходит.

## [В кэше версия 42. Что прочитаем после сбоя?](/ru/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Команда Verum*

Смоделируем сбой между записью и ответом клиенту. Затем сохраним документ без ключа запроса и выясним, откуда при повторе берётся версия 43.

## [Когда в Verum допустим порт 0?](/ru/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Команда Verum*

Сравним SocketAddrV4.new и PortNumber.parse, найдём ошибку на границе 65535 и проверим, почему контракт допускает отказ на любом входе.
