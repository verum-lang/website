---
id: "page:/ru/blog"
slug: "/ru/blog"
ogType: "website"
title: "Инженерный блог Verum"
description: "О языке Verum, его развитии и применении на практике."
locale: "ru"
canonicalId: "page:/blog"
canonicalSha256: "167b87decd42fb68"
---

# Инженерный блог Verum {#verum-engineering-blog}

О языке Verum, его развитии и применении на практике.

## [ИИ-агенты, восемь верных ответов и один нарушенный контракт](/ru/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Команда Verum*

Агент изменил условие ветвления. На всех восьми входах программа выдаёт прежний результат. Проверим, какие функции она вызывает по пути и чьё предусловие нарушает.

## [Когда запись можно считать завершённой?](/ru/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Команда Verum*

Клиент получил подтверждение записи версии 42. После перезапуска он читает версию 41. Проследим путь записи и выберем момент, в который стоит прервать процесс для проверки восстановления.

## [Что Verum может доказать о номере порта?](/ru/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Команда Verum*

Сервис принимает порт 443, но отказывает на 65535. Запустите скрипт, измените одно сравнение и посмотрите, как верификатор находит вход, на котором нарушается контракт.
