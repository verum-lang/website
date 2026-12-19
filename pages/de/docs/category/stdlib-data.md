---
id: "page:/de/docs/category/stdlib-data"
slug: "/de/docs/category/stdlib-data"
title: "Daten"
description: "Verzeichnis der Verum-Dokumentationsseiten unter Daten."
locale: "de"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "fa343c8a6b3848a5"
---

# Daten {#data}

Alle Leitfäden und Referenzseiten unter **Daten** durchsuchen:

- [core.database — natives SQLite (Codename „loom“)](/de/docs/stdlib/database) — Neuimplementierung von SQLite 3.x in reinem Verum – ein 8-Schichten-Speicherstack (L0 VFS bis L7 API) mit aktorbasiertem Pager, CBGR-Arena-Seitencache, WAL + Rollback-Journal und SMT-verifizierten B-Tree- und WAL-Invarianten.
- [Loom — SQLite-Engine im Detail](/de/docs/stdlib/database-sqlite-architecture) — Schichtenweise Architektur von core.database.sqlite.native – vom VFS bis zur öffentlichen API, mit Modulaufschlüsselung, Datenfluss, Invarianten und Verweisen auf Spezifikationsabschnitte.
- [core.database.postgres — PostgreSQL-Treiber in reinem Verum](/de/docs/stdlib/database-postgres) — Implementierung des PostgreSQL-v3-Wire-Protokolls in reinem Verum – ohne libpq, ohne FFI-Shim. Affine Transaktionen, Abfrageabbruch, LISTEN/NOTIFY, COPY-Streaming, SCRAM-SHA-256-Authentifizierung, Extended Protocol mit Prepared-Statement-Cache.
- [core.database.mysql — MySQL-8-Treiber in reinem Verum](/de/docs/stdlib/database-mysql) — Implementierung des MySQL-8-Binärprotokolls in reinem Verum – ohne libmysqlclient, ohne FFI-Shim. Affine Transaktionen, Prepared Statements über COM_STMT_PREPARE/EXECUTE, caching_sha2_password-Authentifizierung, Standard-Isolationsstufe REPEATABLE READ.
- [Money — währungsbewusster Geldbetrag](/de/docs/stdlib/money) — Currency-Typ mit ISO-4217-Untereinheiten, Money-Typ mit währungskorrekter Arithmetik, fairer Aufteilung und expliziten Fehlern bei inkompatiblen Währungen.
- [storage](/de/docs/stdlib/storage) — Abstraktes Objektspeicher-Subsystem – ObjectStore-Protokoll + konkrete Adapter (heute S3-kompatibel; künftig GCS / Azure Blob / lokales Dateisystem).
- [cache](/de/docs/stdlib/cache) — Abstraktes Cache-Subsystem – CacheBackend-Protokoll + konkrete Adapter (Redis, künftig LRU/Memcached).
- [search](/de/docs/stdlib/search) — Typisierte Suchanfragen erstellen, Ergebnisse verarbeiten und einen Index mit dem Meilisearch-HTTP-Adapter verbinden.
- [redis](/de/docs/stdlib/redis) — Vielseitiges Redis-Subsystem – RESP3-Client + Befehle + Pub/Sub + Streams + Transaktionen + Scripting.
- [archive](/de/docs/stdlib/archive) — Tar-Archive erstellen, entliehene Eintragsansichten inspizieren und vollständige beschränkte Archiv-Streams validieren.
- [configuration](/de/docs/stdlib/configuration) — Universelles Konfigurations-Subsystem – Parsen / Serialisieren / Validieren / Konvertieren / Zusammenführen / Interpolieren über Formate hinweg (TOML / YAML / JSON / INI / env).
