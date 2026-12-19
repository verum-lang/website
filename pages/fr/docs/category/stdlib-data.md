---
id: "page:/fr/docs/category/stdlib-data"
slug: "/fr/docs/category/stdlib-data"
title: "Bases de données, cache et stockage"
description: "Index des pages de documentation Verum dans Bases de données, cache et stockage."
locale: "fr"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# Bases de données, cache et stockage {#databases-caching-storage}

Parcourez tous les guides et pages de référence de la section **Bases de données, cache et stockage** :

- [core.database — framework de base de données Spindle et SQLite natif (« loom »)](/fr/docs/stdlib/database) — Spindle — le framework de base de données multi-moteurs unifié de Verum (SQLite, PostgreSQL, MySQL) doté de protocoles indépendants du fournisseur, de transactions affines, de pools de connexions et du moteur SQLite embarqué en pur Verum (« loom »).
- [Loom — analyse approfondie du moteur SQLite](/fr/docs/stdlib/database-sqlite-architecture) — Architecture couche par couche de core.database.sqlite.native — du VFS jusqu'à l'API publique, avec détail par module, flux de données, invariants et liens vers les sections de spécification.
- [core.database.postgres — pilote PostgreSQL en pur Verum](/fr/docs/stdlib/database-postgres) — Implémentation en pur Verum du protocole filaire PostgreSQL v3 — sans libpq ni couche intermédiaire FFI. Transactions affines, annulation de requêtes, LISTEN/NOTIFY, flux COPY, authentification SCRAM-SHA-256 et protocole étendu avec cache de requêtes préparées.
- [core.database.mysql — pilote MySQL 8 en pur Verum](/fr/docs/stdlib/database-mysql) — Implémentation en pur Verum du protocole binaire MySQL 8 — sans libmysqlclient ni couche intermédiaire FFI. Transactions affines, requêtes préparées COM_STMT_PREPARE/EXECUTE, authentification caching_sha2_password et isolation REPEATABLE READ par défaut.
- [redis](/fr/docs/stdlib/redis) — Sous-système Redis polyvalent : client RESP3, commandes, pub/sub, streams, transactions et scripts.
- [cache](/fr/docs/stdlib/cache) — Sous-système de cache abstrait : protocole CacheBackend et adaptateurs concrets (Redis, et prochainement LRU/Memcached).
- [storage](/fr/docs/stdlib/storage) — Sous-système de stockage objet abstrait : protocole ObjectStore et adaptateurs concrets (compatible S3 aujourd'hui ; GCS, Azure Blob et système de fichiers local à venir).
- [search](/fr/docs/stdlib/search) — Construire des requêtes de recherche typées, consommer des résultats et connecter un index à l'adaptateur HTTP Meilisearch.
- [Money — valeur monétaire associée à une devise](/fr/docs/stdlib/money) — Type Currency avec unités mineures ISO 4217, type Money avec arithmétique respectant la devise, répartition équitable et erreurs explicites pour les devises incompatibles.
