---
id: "page:/uk/docs/category/stdlib-data"
slug: "/uk/docs/category/stdlib-data"
title: "Дані"
description: "Покажчик сторінок документації Verum у розділі «Дані»."
locale: "uk"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "fa343c8a6b3848a5"
---

# Дані {#data}

Перегляньте всі посібники та довідкові сторінки в розділі **«Дані»**:

- [core.database — нативний SQLite (кодова назва «loom»)](/uk/docs/stdlib/database) — Реалізація SQLite 3.x на чистому Verum — 8-рівневий стек зберігання (від L0 VFS до L7 API) з акторним пейджером, сторінковим кешем на аренах CBGR, WAL + журналом відкоту, а також інваріантами B-дерева і WAL, верифікованими за допомогою SMT.
- [Loom — поглиблений огляд рушія SQLite](/uk/docs/stdlib/database-sqlite-architecture) — Порівнева архітектура core.database.sqlite.native — від VFS до публічного API, з розбивкою за модулями, потоком даних, інваріантами та посиланнями на розділи специфікації.
- [core.database.postgres — драйвер PostgreSQL на чистому Verum](/uk/docs/stdlib/database-postgres) — Реалізація мережевого протоколу PostgreSQL v3 на чистому Verum — без libpq, без прошарку FFI. Афінні транзакції, скасування запитів, LISTEN/NOTIFY, потокове передавання COPY, автентифікація SCRAM-SHA-256, розширений протокол із кешем підготовлених запитів.
- [core.database.mysql — драйвер MySQL 8 на чистому Verum](/uk/docs/stdlib/database-mysql) — Реалізація бінарного протоколу MySQL 8 на чистому Verum — без libmysqlclient, без прошарку FFI. Афінні транзакції, підготовлені запити COM_STMT_PREPARE/EXECUTE, автентифікація caching_sha2_password, ізоляція за замовчуванням REPEATABLE READ.
- [Money — грошове значення з урахуванням валюти](/uk/docs/stdlib/money) — Тип Currency із дрібними одиницями ISO 4217, тип Money з коректною для валют арифметикою, справедливим розподілом і явними помилками для несумісних валют.
- [storage](/uk/docs/stdlib/storage) — Абстрактна підсистема об'єктного сховища — протокол ObjectStore + конкретні адаптери (S3-сумісний сьогодні; GCS / Azure Blob / локальна файлова система в майбутньому).
- [cache](/uk/docs/stdlib/cache) — Абстрактна підсистема кешування — протокол CacheBackend + конкретні адаптери (Redis, у майбутньому LRU/Memcached).
- [search](/uk/docs/stdlib/search) — Конструювання типізованих пошукових запитів, споживання результатів і підключення індексу до HTTP-адаптера Meilisearch.
- [redis](/uk/docs/stdlib/redis) — Багатоцільова підсистема Redis — клієнт RESP3 + команди + pub/sub + потоки + транзакції + скрипти.
- [archive](/uk/docs/stdlib/archive) — Створення tar-архівів, інспектування запозичених представлень записів і валідація повних обмежених архівних потоків.
- [configuration](/uk/docs/stdlib/configuration) — Універсальна підсистема конфігурації — розбір / серіалізація / валідація / перетворення / злиття / інтерполяція між форматами (TOML / YAML / JSON / INI / env).
