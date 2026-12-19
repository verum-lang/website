---
id: "page:/ru/docs/category/stdlib-data"
slug: "/ru/docs/category/stdlib-data"
title: "Данные"
description: "Указатель страниц документации Verum в разделе «Данные»."
locale: "ru"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "fa343c8a6b3848a5"
---

# Данные {#data}

Просмотрите все руководства и справочные страницы в разделе **Данные**:

- [core.database — нативный SQLite (кодовое имя «loom»)](/ru/docs/stdlib/database) — Реализация SQLite 3.x на чистом Verum — 8-уровневый стек хранения (от L0 VFS до L7 API) с акторным пейджером, страничным кэшем на базе арены CBGR, WAL + журналом отката и верифицированными в SMT инвариантами B-дерева и WAL.
- [Loom — подробный разбор движка SQLite](/ru/docs/stdlib/database-sqlite-architecture) — Поуровневая архитектура core.database.sqlite.native — от VFS до публичного API, с разбивкой по модулям, потоком данных, инвариантами и ссылками на разделы спецификации.
- [core.database.postgres — драйвер PostgreSQL на чистом Verum](/ru/docs/stdlib/database-postgres) — Реализация протокола передачи данных PostgreSQL v3 на чистом Verum — без libpq, без FFI-прослоек. Аффинные транзакции, отмена запросов, LISTEN/NOTIFY, потоковая передача COPY, аутентификация SCRAM-SHA-256, расширенный протокол с кэшем подготовленных выражений.
- [core.database.mysql — драйвер MySQL 8 на чистом Verum](/ru/docs/stdlib/database-mysql) — Реализация бинарного протокола MySQL 8 на чистом Verum — без libmysqlclient, без FFI-прослоек. Аффинные транзакции, подготовленные выражения COM_STMT_PREPARE/EXECUTE, аутентификация caching_sha2_password, изоляция по умолчанию REPEATABLE READ.
- [Money — денежное значение с учётом валюты](/ru/docs/stdlib/money) — Тип Currency с дробными единицами по ISO 4217, тип Money с корректной для валют арифметикой, справедливым делением (fair-split) и явными ошибками для несовместимых валют.
- [storage](/ru/docs/stdlib/storage) — Подсистема абстрактного объектного хранилища — протокол ObjectStore + конкретные адаптеры (S3-совместимое сегодня; GCS / Azure Blob / локальная файловая система в будущем).
- [cache](/ru/docs/stdlib/cache) — Подсистема абстрактного кэша — протокол CacheBackend + конкретные адаптеры (Redis, в будущем LRU/Memcached).
- [search](/ru/docs/stdlib/search) — Построение типизированных поисковых запросов, обработка результатов и подключение индекса к HTTP-адаптеру Meilisearch.
- [redis](/ru/docs/stdlib/redis) — Многоцелевая подсистема Redis — клиент RESP3 + команды + pub/sub + потоки (streams) + транзакции + скрипты.
- [archive](/ru/docs/stdlib/archive) — Создание tar-архивов, инспектирование заимствованных представлений записей и валидация полных ограниченных архивных потоков.
- [configuration](/ru/docs/stdlib/configuration) — Универсальная подсистема конфигурации — разбор / сериализация / валидация / преобразование / слияние / интерполяция между форматами (TOML / YAML / JSON / INI / env).
