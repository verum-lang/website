---
id: "page:/uk/docs/category/stdlib-data"
slug: "/uk/docs/category/stdlib-data"
title: "Бази даних, кешування та сховище"
description: "Покажчик сторінок документації Verum у розділі «Бази даних, кешування та сховище»."
locale: "uk"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# Бази даних, кешування та сховище {#databases-caching-storage}

Перегляньте всі посібники та довідкові сторінки в розділі **Бази даних, кешування та сховище**:

- [core.database — фреймворк баз даних Spindle та нативний SQLite («loom»)](/uk/docs/stdlib/database) — Spindle — уніфікований багатобекендний фреймворк баз даних Verum (SQLite, PostgreSQL, MySQL) із незалежними від постачальника протоколами, афінними транзакціями, пулінгом і вбудованим рушієм SQLite на чистому Verum («loom»).
- [Loom — поглиблений огляд рушія SQLite](/uk/docs/stdlib/database-sqlite-architecture) — Пошарова архітектура core.database.sqlite.native — від VFS до публічного API, із розбивкою за модулями, потоком даних, інваріантами та посиланнями на розділи специфікації.
- [core.database.postgres — драйвер PostgreSQL на чистому Verum](/uk/docs/stdlib/database-postgres) — Реалізація мережевого протоколу PostgreSQL v3 на чистому Verum — без libpq і без FFI-прошарків. Афінні транзакції, скасування запитів, LISTEN/NOTIFY, потокова передача COPY, автентифікація SCRAM-SHA-256, розширений протокол із кешем підготовлених запитів.
- [core.database.mysql — драйвер MySQL 8 на чистому Verum](/uk/docs/stdlib/database-mysql) — Реалізація бінарного протоколу MySQL 8 на чистому Verum — без libmysqlclient і без FFI-прошарків. Афінні транзакції, підготовлені запити COM_STMT_PREPARE/EXECUTE, автентифікація caching_sha2_password, типовий рівень ізоляції REPEATABLE READ.
- [redis](/uk/docs/stdlib/redis) — Багатоцільова підсистема Redis: клієнт RESP3 + команди + pub/sub + потоки (streams) + транзакції + скриптування.
- [cache](/uk/docs/stdlib/cache) — Абстрактна підсистема кешування: протокол CacheBackend + конкретні адаптери (Redis, у майбутньому LRU/Memcached).
- [storage](/uk/docs/stdlib/storage) — Абстрактна підсистема об’єктного сховища: протокол ObjectStore + конкретні адаптери (наразі S3-сумісні; у майбутньому GCS / Azure Blob / локальна файлова система).
- [search](/uk/docs/stdlib/search) — Формування типізованих пошукових запитів, обробка результатів та підключення індексу до HTTP-адаптера Meilisearch.
- [Money — грошове значення з урахуванням валюти](/uk/docs/stdlib/money) — Тип Currency із дробовими одиницями ISO 4217, тип Money із коректною щодо валюти арифметикою, справедливим розподілом (fair-split) і явними помилками для несумісних валют.
