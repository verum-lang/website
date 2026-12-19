---
id: "page:/es/docs/category/stdlib-data"
slug: "/es/docs/category/stdlib-data"
title: "Bases de datos, caché y almacenamiento"
description: "Índice de páginas de la documentación de Verum en Bases de datos, caché y almacenamiento."
locale: "es"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# Bases de datos, caché y almacenamiento {#databases-caching-storage}

Explora todas las guías y páginas de referencia en **Bases de datos, caché y almacenamiento**:

- [core.database — marco de bases de datos Spindle y SQLite nativo («loom»)](/es/docs/stdlib/database) — Spindle: el marco unificado de bases de datos multibackend de Verum (SQLite, PostgreSQL, MySQL) con protocolos independientes del proveedor, transacciones afines, agrupamiento de conexiones (pooling) y el motor SQLite integrado en Verum puro («loom»).
- [Loom — análisis en profundidad del motor SQLite](/es/docs/stdlib/database-sqlite-architecture) — Arquitectura por capas de core.database.sqlite.native: desde el VFS hasta la API pública, con desglose por módulos, flujo de datos, invariantes y enlaces a las secciones de la especificación.
- [core.database.postgres — controlador PostgreSQL en Verum puro](/es/docs/stdlib/database-postgres) — Implementación en Verum puro del protocolo de red v3 de PostgreSQL: sin libpq ni capa intermedia FFI. Transacciones afines, cancelación de consultas, LISTEN/NOTIFY, transmisión COPY, autenticación SCRAM-SHA-256 y protocolo extendido con caché de sentencias preparadas.
- [core.database.mysql — controlador MySQL 8 en Verum puro](/es/docs/stdlib/database-mysql) — Implementación en Verum puro del protocolo binario de MySQL 8: sin libmysqlclient ni capa intermedia FFI. Transacciones afines, sentencias preparadas COM_STMT_PREPARE/EXECUTE, autenticación caching_sha2_password y aislamiento predeterminado REPEATABLE READ.
- [redis](/es/docs/stdlib/redis) — Subsistema Redis multipropósito: cliente RESP3 + comandos + pub/sub + flujos (streams) + transacciones + scripting.
- [cache](/es/docs/stdlib/cache) — Subsistema de caché abstracto: protocolo CacheBackend + adaptadores concretos (Redis; en el futuro LRU/Memcached).
- [storage](/es/docs/stdlib/storage) — Subsistema de almacenamiento de objetos abstracto: protocolo ObjectStore + adaptadores concretos (compatible con S3 actualmente; en el futuro GCS / Azure Blob / sistema de archivos local).
- [search](/es/docs/stdlib/search) — Construye consultas de búsqueda tipadas, consume resultados y conecta un índice con el adaptador HTTP de Meilisearch.
- [Money — valor monetario con conciencia de divisa](/es/docs/stdlib/money) — Tipo Currency con unidades menores ISO 4217, tipo Money con aritmética correcta por divisa, reparto equitativo (fair-split) y errores explícitos para divisas incompatibles.
