---
id: "page:/fr/docs/category/stdlib-data"
slug: "/fr/docs/category/stdlib-data"
title: "Données"
description: "Index des pages de documentation Verum sous Données."
locale: "fr"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "fa343c8a6b3848a5"
---

# Données {#data}

Parcourez tous les guides et pages de référence dans **Données** :

- [core.database — SQLite natif (nom de code « loom »)](/fr/docs/stdlib/database) — Réimplémentation en pur Verum de SQLite 3.x — une pile de stockage à 8 couches (L0 VFS jusqu'à L7 API) avec gestionnaire de pages basé sur les acteurs, cache de pages en arène CBGR, WAL + journal de rollback, et invariants d'arbre B et de WAL vérifiés par SMT.
- [Loom — plongée dans le moteur SQLite](/fr/docs/stdlib/database-sqlite-architecture) — Architecture couche par couche de core.database.sqlite.native — du VFS jusqu'à l'API publique, avec découpage par module, flux de données, invariants et liens vers les sections de la spécification.
- [core.database.postgres — pilote PostgreSQL en pur Verum](/fr/docs/stdlib/database-postgres) — Implémentation en pur Verum du protocole filaire PostgreSQL v3 — sans libpq, sans couche intermédiaire FFI. Transactions affines, annulation de requêtes, LISTEN/NOTIFY, flux COPY, authentification SCRAM-SHA-256, protocole étendu avec cache de requêtes préparées.
- [core.database.mysql — pilote MySQL 8 en pur Verum](/fr/docs/stdlib/database-mysql) — Implémentation en pur Verum du protocole binaire MySQL 8 — sans libmysqlclient, sans couche intermédiaire FFI. Transactions affines, requêtes préparées COM_STMT_PREPARE/EXECUTE, authentification caching_sha2_password, isolation par défaut REPEATABLE READ.
- [Money — valeur monétaire sensible à la devise](/fr/docs/stdlib/money) — Type Currency avec sous-unités ISO 4217, type Money avec arithmétique cohérente par devise, partage équitable et erreurs explicites pour les devises incompatibles.
- [storage](/fr/docs/stdlib/storage) — Sous-système abstrait de stockage objet — protocole ObjectStore + adaptateurs concrets (compatible S3 aujourd'hui ; GCS / Azure Blob / système de fichiers local à venir).
- [cache](/fr/docs/stdlib/cache) — Sous-système abstrait de cache — protocole CacheBackend + adaptateurs concrets (Redis, futur LRU/Memcached).
- [search](/fr/docs/stdlib/search) — Construire des requêtes de recherche typées, consommer des résultats et connecter un index à l'adaptateur HTTP Meilisearch.
- [redis](/fr/docs/stdlib/redis) — Sous-système Redis polyvalent — client RESP3 + commandes + pub/sub + streams + transactions + scripting.
- [archive](/fr/docs/stdlib/archive) — Créer des archives tar, inspecter des vues d'entrées empruntées et valider des flux d'archives complets bornés.
- [configuration](/fr/docs/stdlib/configuration) — Sous-système de configuration universel — analyser / sérialiser / valider / convertir / fusionner / interpoler entre formats (TOML / YAML / JSON / INI / env).
