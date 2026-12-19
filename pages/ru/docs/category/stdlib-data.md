---
id: "page:/ru/docs/category/stdlib-data"
slug: "/ru/docs/category/stdlib-data"
title: "Базы данных, кэширование и хранение"
description: "Указатель страниц документации Verum в разделе «Базы данных, кэширование и хранение»."
locale: "ru"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# Базы данных, кэширование и хранение {#databases-caching-storage}

Просмотрите все руководства и справочные страницы в разделе **Базы данных, кэширование и хранение**:

- [core.database — фреймворк баз данных Spindle и нативный SQLite ("loom")](/ru/docs/stdlib/database) — Spindle — единый мультибэкендный фреймворк баз данных Verum (SQLite, PostgreSQL, MySQL) с вендор-независимыми протоколами, аффинными транзакциями, пулингом и встраиваемым движком SQLite на чистом Verum ("loom").
- [Loom — подробный разбор движка SQLite](/ru/docs/stdlib/database-sqlite-architecture) — Послойная архитектура core.database.sqlite.native — от VFS до публичного API, с разбивкой по модулям, потоками данных, инвариантами и ссылками на разделы спецификации.
- [core.database.postgres — драйвер PostgreSQL на чистом Verum](/ru/docs/stdlib/database-postgres) — Реализация сетевого протокола PostgreSQL v3 на чистом Verum — без libpq и FFI-прослоек. Аффинные транзакции, отмена запросов, LISTEN/NOTIFY, потоковая передача COPY, аутентификация SCRAM-SHA-256, расширенный протокол с кэшем подготовленных выражений.
- [core.database.mysql — драйвер MySQL 8 на чистом Verum](/ru/docs/stdlib/database-mysql) — Реализация бинарного протокола MySQL 8 на чистом Verum — без libmysqlclient и FFI-прослоек. Аффинные транзакции, подготовленные выражения COM_STMT_PREPARE/EXECUTE, аутентификация caching_sha2_password, уровень изоляции по умолчанию REPEATABLE READ.
- [redis](/ru/docs/stdlib/redis) — Многоцелевая подсистема Redis — клиент RESP3 + команды + pub/sub + потоки (streams) + транзакции + скрипты.
- [cache](/ru/docs/stdlib/cache) — Абстрактная подсистема кэширования — протокол CacheBackend + конкретные адаптеры (Redis, в будущем LRU/Memcached).
- [storage](/ru/docs/stdlib/storage) — Абстрактная подсистема объектного хранилища — протокол ObjectStore + конкретные адаптеры (S3-совместимые уже сейчас; в будущем GCS / Azure Blob / локальная файловая система).
- [search](/ru/docs/stdlib/search) — Построение типизированных поисковых запросов, обработка результатов и подключение индекса к HTTP-адаптеру Meilisearch.
- [Money — денежная величина с учётом валюты](/ru/docs/stdlib/money) — Тип Currency с дробными единицами по ISO 4217, тип Money с арифметикой с учётом валюты, справедливым разделением (fair-split) и явными ошибками для несовместимых валют.
