---
id: "page:/es/docs/category/stdlib-data"
slug: "/es/docs/category/stdlib-data"
title: "Datos"
description: "Índice de páginas de documentación de Verum bajo Datos."
locale: "es"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "fa343c8a6b3848a5"
---

# Datos {#data}

Explora todas las guías y páginas de referencia en **Datos**:

- [core.database — SQLite nativo (nombre en clave «loom»)](/es/docs/stdlib/database) — Reimplementación en Verum puro de SQLite 3.x: una pila de almacenamiento de 8 capas (L0 VFS hasta L7 API) con paginador basado en actores, caché de páginas en arena CBGR, WAL y diario de reversión, e invariantes de árbol B y WAL verificados mediante SMT.
- [Loom — análisis detallado del motor SQLite](/es/docs/stdlib/database-sqlite-architecture) — Arquitectura por capas de core.database.sqlite.native: desde VFS hasta la API pública, con desglose por módulos, flujo de datos, invariantes y enlaces a las secciones de la especificación.
- [core.database.postgres — controlador PostgreSQL en Verum puro](/es/docs/stdlib/database-postgres) — Implementación en Verum puro del protocolo de red PostgreSQL v3: sin libpq, sin capa intermedia FFI. Transacciones afines, cancelación de consultas, LISTEN/NOTIFY, transmisión COPY, autenticación SCRAM-SHA-256 y protocolo extendido con caché de sentencias preparadas.
- [core.database.mysql — controlador MySQL 8 en Verum puro](/es/docs/stdlib/database-mysql) — Implementación en Verum puro del protocolo binario de MySQL 8: sin libmysqlclient, sin capa intermedia FFI. Transacciones afines, sentencias preparadas COM_STMT_PREPARE/EXECUTE, autenticación caching_sha2_password y nivel de aislamiento predeterminado REPEATABLE READ.
- [Money — valor monetario con conciencia de divisa](/es/docs/stdlib/money) — Tipo Currency con unidades menores ISO 4217, tipo Money con aritmética correcta por divisa, reparto equitativo y errores explícitos para divisas incompatibles.
- [storage](/es/docs/stdlib/storage) — Subsistema abstracto de almacenamiento de objetos: protocolo ObjectStore más adaptadores concretos (compatible con S3 actualmente; GCS, Azure Blob y sistema de archivos local en el futuro).
- [cache](/es/docs/stdlib/cache) — Subsistema abstracto de caché: protocolo CacheBackend más adaptadores concretos (Redis y futuros LRU/Memcached).
- [search](/es/docs/stdlib/search) — Construye consultas de búsqueda tipadas, consume resultados y conecta un índice al adaptador HTTP de Meilisearch.
- [redis](/es/docs/stdlib/redis) — Subsistema Redis multipropósito: cliente RESP3, comandos, pub/sub, streams, transacciones y scripting.
- [archive](/es/docs/stdlib/archive) — Crea archivos tar, inspecciona vistas de entradas prestadas y valida flujos completos de archivo acotados.
- [configuration](/es/docs/stdlib/configuration) — Subsistema universal de configuración: analizar, serializar, validar, convertir, fusionar e interpolar entre formatos (TOML / YAML / JSON / INI / env).
