---
id: "page:/it/docs/category/stdlib-data"
slug: "/it/docs/category/stdlib-data"
title: "Database, caching e archiviazione"
description: "Indice delle pagine di documentazione di Verum in Database, caching e archiviazione."
locale: "it"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# Database, caching e archiviazione {#databases-caching-storage}

Sfoglia tutte le guide e le pagine di riferimento in **Database, caching e archiviazione**:

- [core.database — framework database Spindle e SQLite nativo ("loom")](/it/docs/stdlib/database) — Spindle — il framework database multi-backend unificato di Verum (SQLite, PostgreSQL, MySQL) con protocolli indipendenti dal vendor, transazioni affini, pooling e il motore SQLite integrato in puro Verum ("loom").
- [Loom — analisi approfondita del motore SQLite](/it/docs/stdlib/database-sqlite-architecture) — Architettura per livelli di core.database.sqlite.native — dal VFS all'API pubblica, con suddivisione per modulo, flusso dei dati, invarianti e collegamenti alle sezioni della specifica.
- [core.database.postgres — driver PostgreSQL in puro Verum](/it/docs/stdlib/database-postgres) — Implementazione in puro Verum del protocollo wire PostgreSQL v3 — senza libpq, senza shim FFI. Transazioni affini, annullamento delle query, LISTEN/NOTIFY, streaming COPY, autenticazione SCRAM-SHA-256, protocollo esteso con cache degli statement preparati.
- [core.database.mysql — driver MySQL 8 in puro Verum](/it/docs/stdlib/database-mysql) — Implementazione in puro Verum del protocollo binario MySQL 8 — senza libmysqlclient, senza shim FFI. Transazioni affini, statement preparati COM_STMT_PREPARE/EXECUTE, autenticazione caching_sha2_password, isolamento predefinito REPEATABLE READ.
- [redis](/it/docs/stdlib/redis) — Sottosistema Redis multi-scopo — client RESP3 + comandi + pub/sub + stream + transazioni + scripting.
- [cache](/it/docs/stdlib/cache) — Sottosistema di cache astratto — protocollo CacheBackend + adattatori concreti (Redis, futuri LRU/Memcached).
- [storage](/it/docs/stdlib/storage) — Sottosistema object-store astratto — protocollo ObjectStore + adattatori concreti (oggi compatibile con S3; in futuro GCS / Azure Blob / filesystem locale).
- [search](/it/docs/stdlib/search) — Costruisci query di ricerca tipizzate, consuma i risultati e collega un indice all'adattatore HTTP Meilisearch.
- [Money — valore monetario consapevole della valuta](/it/docs/stdlib/money) — Tipo Currency con suddivisioni minime ISO 4217, tipo Money con aritmetica corretta per valuta, ripartizione equa ed errori espliciti per valute incompatibili.
