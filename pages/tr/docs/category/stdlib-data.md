---
id: "page:/tr/docs/category/stdlib-data"
slug: "/tr/docs/category/stdlib-data"
title: "Veritabanları, Önbellekleme ve Depolama"
description: "Veritabanları, Önbellekleme ve Depolama altındaki Verum dokümantasyon sayfaları dizini."
locale: "tr"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# Veritabanları, Önbellekleme ve Depolama {#databases-caching-storage}

**Veritabanları, Önbellekleme ve Depolama** bölümündeki tüm kılavuzlara ve başvuru sayfalarına göz atın:

- [core.database — Spindle veritabanı çatısı ve yerel SQLite ("loom")](/tr/docs/stdlib/database) — Spindle — sağlayıcıdan bağımsız protokoller, afin işlemler (affine transactions), bağlantı havuzlama ve saf Verum gömülü SQLite motoru ("loom") ile Verum'un birleşik çoklu arka uç veritabanı çatısı (SQLite, PostgreSQL, MySQL).
- [Loom — SQLite motoru derinlemesine incelemesi](/tr/docs/stdlib/database-sqlite-architecture) — core.database.sqlite.native için katman bazlı mimari — modül düzeyinde döküm, veri akışı, değişmezler ve belirtim bölümlerine bağlantılarla VFS'ten genel API'ye kadar.
- [core.database.postgres — saf Verum PostgreSQL sürücüsü](/tr/docs/stdlib/database-postgres) — PostgreSQL v3 tel protokolünün saf Verum gerçeklemesi — libpq yok, FFI ara katmanı yok. Afin işlemler, sorgu iptali, LISTEN/NOTIFY, COPY akışı, SCRAM-SHA-256 kimlik doğrulaması, hazırlanmış deyim (prepared-statement) önbellekli genişletilmiş protokol.
- [core.database.mysql — saf Verum MySQL 8 sürücüsü](/tr/docs/stdlib/database-mysql) — MySQL 8 ikili protokolünün saf Verum gerçeklemesi — libmysqlclient yok, FFI ara katmanı yok. Afin işlemler, COM_STMT_PREPARE/EXECUTE hazırlanmış deyimleri, caching_sha2_password kimlik doğrulaması, varsayılan REPEATABLE READ yalıtımı.
- [redis](/tr/docs/stdlib/redis) — Çok amaçlı Redis alt sistemi — RESP3 istemcisi + komutlar + pub/sub + akışlar (streams) + işlemler + betik çalıştırma.
- [cache](/tr/docs/stdlib/cache) — Soyut önbellek alt sistemi — CacheBackend protokolü + somut bağdaştırıcılar (Redis; ileride LRU/Memcached).
- [storage](/tr/docs/stdlib/storage) — Soyut nesne deposu alt sistemi — ObjectStore protokolü + somut bağdaştırıcılar (bugün S3 uyumlu; ileride GCS / Azure Blob / yerel dosya sistemi).
- [search](/tr/docs/stdlib/search) — Tiplenmiş arama sorguları oluşturun, sonuçları tüketin ve bir dizini Meilisearch HTTP bağdaştırıcısına bağlayın.
- [Money — para birimi duyarlı parasal değer](/tr/docs/stdlib/money) — ISO 4217 alt birimlerine sahip Currency türü, para birimi bakımından doğru aritmetik, adil bölüştürme (fair-split) ve uyumsuz para birimleri için açık hatalar sunan Money türü.
