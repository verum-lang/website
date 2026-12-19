---
id: "page:/docs/category/stdlib-data"
slug: "/docs/category/stdlib-data"
title: "Data"
description: "Index of Verum documentation pages under Data."
---

# Data

Browse all guides and reference pages in **Data**:

- [core.database — native SQLite (codename "loom")](/docs/stdlib/database) — Pure-Verum reimplementation of SQLite 3.x — an 8-layer storage stack (L0 VFS through L7 API) with actor-based pager, CBGR arena page cache, WAL + rollback journal, and SMT-verified B-tree and WAL invariants.
- [Loom — SQLite engine deep-dive](/docs/stdlib/database-sqlite-architecture) — Per-layer architecture of core.database.sqlite.native — VFS through public API, with module-level breakdown, data flow, invariants, and links to spec sections.
- [core.database.postgres — pure-Verum PostgreSQL driver](/docs/stdlib/database-postgres) — Pure-Verum implementation of the PostgreSQL v3 wire protocol — no libpq, no FFI shim. Affine transactions, query cancellation, LISTEN/NOTIFY, COPY streaming, SCRAM-SHA-256 auth, extended protocol with prepared-statement cache.
- [core.database.mysql — pure-Verum MySQL 8 driver](/docs/stdlib/database-mysql) — Pure-Verum implementation of the MySQL 8 binary protocol — no libmysqlclient, no FFI shim. Affine transactions, COM_STMT_PREPARE/EXECUTE prepared statements, caching_sha2_password authentication, REPEATABLE READ default isolation.
- [Money — currency-aware monetary value](/docs/stdlib/money) — Currency type with ISO 4217 minor units, Money type with currency-correct arithmetic, fair-split, and explicit errors for incompatible currencies.
- [storage](/docs/stdlib/storage) — Abstract object-store subsystem — ObjectStore protocol + concrete adapters (S3-compatible today; GCS / Azure Blob / local-filesystem future).
- [cache](/docs/stdlib/cache) — Abstract cache subsystem — CacheBackend protocol + concrete adapters (Redis, future LRU/Memcached).
- [search](/docs/stdlib/search) — Construct typed search queries, consume results and connect an index to the Meilisearch HTTP adapter.
- [redis](/docs/stdlib/redis) — Multi-purpose Redis subsystem — RESP3 client + commands + pub/sub + streams + transactions + scripting.
- [archive](/docs/stdlib/archive) — Create tar archives, inspect borrowed entry views, and validate complete bounded archive streams.
- [configuration](/docs/stdlib/configuration) — Universal configuration subsystem — parse / serialise / validate / convert / merge / interpolate across formats (TOML / YAML / JSON / INI / env).
