---
id: "page:/de/docs/category/stdlib-data"
slug: "/de/docs/category/stdlib-data"
title: "Datenbanken, Caching & Speicher"
description: "Verzeichnis der Verum-Dokumentationsseiten unter Datenbanken, Caching & Speicher."
locale: "de"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# Datenbanken, Caching & Speicher {#databases-caching-storage}

Durchstöbern Sie alle Leitfäden und Referenzseiten unter **Datenbanken, Caching & Speicher**:

- [core.database — Spindle-Datenbankframework & natives SQLite („loom“)](/de/docs/stdlib/database) — Spindle — Verums einheitliches Multi-Backend-Datenbankframework (SQLite, PostgreSQL, MySQL) mit herstellerunabhängigen Protokollen, affinen Transaktionen, Connection-Pooling und der rein in Verum geschriebenen eingebetteten SQLite-Engine („loom“).
- [Loom — SQLite-Engine im Detail](/de/docs/stdlib/database-sqlite-architecture) — Schichtenweise Architektur von core.database.sqlite.native — vom VFS bis zur öffentlichen API, mit Modulaufschlüsselung, Datenfluss, Invarianten und Verweisen auf Spezifikationsabschnitte.
- [core.database.postgres — PostgreSQL-Treiber in reinem Verum](/de/docs/stdlib/database-postgres) — Reine Verum-Implementierung des PostgreSQL-v3-Wire-Protokolls — ohne libpq, ohne FFI-Shim. Affine Transaktionen, Abfrageabbruch, LISTEN/NOTIFY, COPY-Streaming, SCRAM-SHA-256-Authentifizierung, erweitertes Protokoll mit Prepared-Statement-Cache.
- [core.database.mysql — MySQL-8-Treiber in reinem Verum](/de/docs/stdlib/database-mysql) — Reine Verum-Implementierung des MySQL-8-Binärprotokolls — ohne libmysqlclient, ohne FFI-Shim. Affine Transaktionen, COM_STMT_PREPARE/EXECUTE Prepared Statements, caching_sha2_password-Authentifizierung, Standard-Isolationsstufe REPEATABLE READ.
- [redis](/de/docs/stdlib/redis) — Vielseitiges Redis-Subsystem — RESP3-Client + Befehle + Pub/Sub + Streams + Transaktionen + Scripting.
- [cache](/de/docs/stdlib/cache) — Abstraktes Cache-Subsystem — CacheBackend-Protokoll + konkrete Adapter (Redis, künftig LRU/Memcached).
- [storage](/de/docs/stdlib/storage) — Abstraktes Objektspeicher-Subsystem — ObjectStore-Protokoll + konkrete Adapter (heute S3-kompatibel; künftig GCS / Azure Blob / lokales Dateisystem).
- [search](/de/docs/stdlib/search) — Typisierte Suchanfragen erstellen, Ergebnisse verarbeiten und einen Index mit dem Meilisearch-HTTP-Adapter verbinden.
- [Money — währungsbewusster Geldbetrag](/de/docs/stdlib/money) — Currency-Typ mit Untereinheiten nach ISO 4217, Money-Typ mit währungskorrekter Arithmetik, fairer Aufteilung (Fair-Split) und expliziten Fehlern bei inkompatiblen Währungen.
