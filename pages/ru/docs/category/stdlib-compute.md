---
id: "page:/ru/docs/category/stdlib-compute"
slug: "/ru/docs/category/stdlib-compute"
title: "Вычисления"
description: "Указатель страниц документации Verum в разделе «Вычисления»."
locale: "ru"
canonicalId: "page:/docs/category/stdlib-compute"
canonicalSha256: "79387d8046b903bc"
---

# Вычисления {#compute}

Просмотрите все руководства и справочные страницы в разделе **Вычисления**:

- [math](/ru/docs/stdlib/math) — Многоуровневый математический стек — libm, linalg, анализ (calculus), тензоры, автодифференцирование, NN, SSM, агенты, чистая математика.
- [hash — дайджесты, сгруппированные по гарантиям](/ru/docs/stdlib/hash) — checksum / fast / crypto / legacy. Эти четыре группы не взаимозаменяемы, и строка mount явно указывает, на какую из них вы полагаетесь.
- [mac — HMAC + Poly1305](/ru/docs/stdlib/mac) — Коды аутентификации сообщений с ключом — семейство HMAC-SHA-2 и одноразовый аутентификатор Poly1305.
- [subtle — операции постоянного времени, зануление](/ru/docs/stdlib/subtle) — Операции, определяемые тем, чего машина НЕ должна делать — раскрывать время выполнения или пропускать затирание памяти.
- [random — криптостойкая и детерминированная случайность](/ru/docs/stdlib/random) — Два вида случайности под одним именем, чтобы выбор делался один раз и осознанно в строке mount.
- [id — уникальные идентификаторы](/ru/docs/stdlib/id) — UUID, ULID, NanoID и Snowflake. Не являются примитивами языка — они считывают часы и запрашивают энтропию.
- [simd](/ru/docs/stdlib/simd) — Переносимый SIMD — Vec<T,N>, Mask<N>, арифметика, редукция, перестановка (shuffle), gather/scatter, GPU.
