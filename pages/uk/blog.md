---
id: "page:/uk/blog"
slug: "/uk/blog"
ogType: "website"
title: "Інженерний блог Verum"
description: "Про мову Verum, її розвиток і застосування на практиці."
locale: "uk"
canonicalId: "page:/blog"
canonicalSha256: "167b87decd42fb68"
---

# Інженерний блог Verum {#verum-engineering-blog}

Про мову Verum, її розвиток і застосування на практиці.

## [ШІ-агенти, вісім правильних відповідей і один порушений контракт](/uk/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Команда Verum*

Агент змінив умову розгалуження. Для всіх восьми входів результати ті самі. Перевіримо виклики функцій і з’ясуємо, яку передумову порушено.

## [Коли запис можна вважати завершеним?](/uk/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Команда Verum*

Клієнт отримав підтвердження запису версії 42. Після перезапуску він читає версію 41. Простежимо шлях запису й оберемо мить, коли варто перервати процес для перевірки відновлення.

## [Що Verum може довести про номер порту?](/uk/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Команда Verum*

Сервіс приймає порт 443, але відхиляє 65535. Запустіть скрипт, змініть одне порівняння й подивіться, як верифікатор знаходить вхідні дані, за яких порушується контракт.
