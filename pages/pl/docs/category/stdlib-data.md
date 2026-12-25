---
id: "page:/pl/docs/category/stdlib-data"
slug: "/pl/docs/category/stdlib-data"
title: "Bazy danych, buforowanie i pamięć masowa"
description: "Indeks stron dokumentacji Verum w kategorii Bazy danych, buforowanie i pamięć masowa."
locale: "pl"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# Bazy danych, buforowanie i pamięć masowa {#databases-caching-storage}

Przejrzyj wszystkie przewodniki i strony referencyjne w kategorii **Bazy danych, buforowanie i pamięć masowa**:

- [core.database — szkielet bazodanowy Spindle i natywny SQLite („loom”)](/pl/docs/stdlib/database) — Spindle — zunifikowany, wielosilnikowy szkielet bazodanowy Verum (SQLite, PostgreSQL, MySQL) z protokołami niezależnymi od dostawcy, transakcjami afinicznymi, pulą połączeń oraz wbudowanym silnikiem SQLite napisanym w czystym Verum („loom”).
- [Loom — szczegółowa architektura silnika SQLite](/pl/docs/stdlib/database-sqlite-architecture) — Warstwowa architektura core.database.sqlite.native — od VFS po publiczne API, z podziałem na moduły, przepływem danych, niezmiennikami oraz odsyłaczami do sekcji specyfikacji.
- [core.database.postgres — sterownik PostgreSQL w czystym Verum](/pl/docs/stdlib/database-postgres) — Implementacja protokołu sieciowego PostgreSQL v3 w czystym Verum — bez libpq i bez nakładek FFI. Transakcje afiniczne, anulowanie zapytań, LISTEN/NOTIFY, strumieniowanie COPY, uwierzytelnianie SCRAM-SHA-256, protokół rozszerzony z pamięcią podręczną zapytań przygotowanych.
- [core.database.mysql — sterownik MySQL 8 w czystym Verum](/pl/docs/stdlib/database-mysql) — Implementacja protokołu binarnego MySQL 8 w czystym Verum — bez libmysqlclient i bez nakładek FFI. Transakcje afiniczne, zapytania przygotowane COM_STMT_PREPARE/EXECUTE, uwierzytelnianie caching_sha2_password, domyślny poziom izolacji REPEATABLE READ.
- [redis](/pl/docs/stdlib/redis) — Wielozadaniowy podsystem Redis — klient RESP3 + polecenia + pub/sub + strumienie + transakcje + skrypty.
- [cache](/pl/docs/stdlib/cache) — Abstrakcyjny podsystem pamięci podręcznej — protokół CacheBackend + konkretne adaptery (Redis, w przyszłości LRU/Memcached).
- [storage](/pl/docs/stdlib/storage) — Abstrakcyjny podsystem obiektowej pamięci masowej — protokół ObjectStore + konkretne adaptery (obecnie zgodny z S3; w przyszłości GCS / Azure Blob / lokalny system plików).
- [search](/pl/docs/stdlib/search) — Konstruowanie typowanych zapytań wyszukiwania, przetwarzanie wyników i podłączanie indeksu do adaptera HTTP Meilisearch.
- [Money — wartość pieniężna z obsługą waluty](/pl/docs/stdlib/money) — Typ Currency z jednostkami podrzędnymi ISO 4217, typ Money z arytmetyką uwzględniającą walutę, sprawiedliwym podziałem (fair-split) oraz jawnymi błędami dla niezgodnych walut.
