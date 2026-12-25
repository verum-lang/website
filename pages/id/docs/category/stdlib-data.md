---
id: "page:/id/docs/category/stdlib-data"
slug: "/id/docs/category/stdlib-data"
title: "Basis Data, Caching & Penyimpanan"
description: "Indeks halaman dokumentasi Verum di bawah Basis Data, Caching & Penyimpanan."
locale: "id"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# Basis Data, Caching & Penyimpanan {#databases-caching-storage}

Telusuri semua panduan dan halaman referensi di **Basis Data, Caching & Penyimpanan**:

- [core.database — kerangka kerja basis data Spindle & SQLite native ("loom")](/id/docs/stdlib/database) — Spindle — kerangka kerja basis data multi-backend terpadu Verum (SQLite, PostgreSQL, MySQL) dengan protokol netral-vendor, transaksi afin, pooling, dan mesin SQLite tertanam Verum murni ("loom").
- [Loom — pendalaman mesin SQLite](/id/docs/stdlib/database-sqlite-architecture) — Arsitektur per lapisan dari core.database.sqlite.native — mulai dari VFS hingga API publik, dengan rincian tingkat modul, aliran data, invarian, dan tautan ke bagian spesifikasi.
- [core.database.postgres — driver PostgreSQL Verum murni](/id/docs/stdlib/database-postgres) — Implementasi Verum murni dari protokol kabel PostgreSQL v3 — tanpa libpq, tanpa shim FFI. Transaksi afin, pembatalan kueri, LISTEN/NOTIFY, streaming COPY, autentikasi SCRAM-SHA-256, protokol lanjutan dengan cache pernyataan siap pakai.
- [core.database.mysql — driver MySQL 8 Verum murni](/id/docs/stdlib/database-mysql) — Implementasi Verum murni dari protokol biner MySQL 8 — tanpa libmysqlclient, tanpa shim FFI. Transaksi afin, pernyataan siap pakai COM_STMT_PREPARE/EXECUTE, autentikasi caching_sha2_password, isolasi default REPEATABLE READ.
- [redis](/id/docs/stdlib/redis) — Subsistem Redis serbaguna — klien RESP3 + perintah + pub/sub + stream + transaksi + skrip.
- [cache](/id/docs/stdlib/cache) — Subsistem cache abstrak — protokol CacheBackend + adaptor konkret (Redis, serta LRU/Memcached di masa mendatang).
- [storage](/id/docs/stdlib/storage) — Subsistem penyimpanan objek abstrak — protokol ObjectStore + adaptor konkret (kompatibel S3 saat ini; GCS / Azure Blob / sistem berkas lokal di masa mendatang).
- [search](/id/docs/stdlib/search) — Menyusun kueri pencarian bertipe, mengonsumsi hasil, dan menghubungkan indeks ke adaptor HTTP Meilisearch.
- [Money — nilai moneter sadar mata uang](/id/docs/stdlib/money) — Tipe Currency dengan unit minor ISO 4217, tipe Money dengan aritmetika yang tepat terhadap mata uang, pembagian adil, dan galat eksplisit untuk mata uang yang tidak kompatibel.
