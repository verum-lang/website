---
id: "page:/ko/docs/category/stdlib-data"
slug: "/ko/docs/category/stdlib-data"
title: "데이터베이스, 캐싱 및 스토리지"
description: "데이터베이스, 캐싱 및 스토리지 범주의 Verum 문서 페이지 색인입니다."
locale: "ko"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# 데이터베이스, 캐싱 및 스토리지 {#databases-caching-storage}

**데이터베이스, 캐싱 및 스토리지** 범주의 모든 가이드와 레퍼런스 페이지를 살펴보세요:

- [core.database — Spindle 데이터베이스 프레임워크 및 네이티브 SQLite("loom")](/ko/docs/stdlib/database) — Spindle — 벤더 중립적 프로토콜, 어파인(affine) 트랜잭션, 커넥션 풀링 및 순수 Verum 임베디드 SQLite 엔진("loom")을 갖춘 Verum의 통합 다중 백엔드 데이터베이스 프레임워크(SQLite, PostgreSQL, MySQL).
- [Loom — SQLite 엔진 심층 분석](/ko/docs/stdlib/database-sqlite-architecture) — core.database.sqlite.native의 계층별 아키텍처 — VFS부터 공개 API까지 모듈 수준 분석, 데이터 흐름, 불변식 및 명세 섹션 링크 포함.
- [core.database.postgres — 순수 Verum PostgreSQL 드라이버](/ko/docs/stdlib/database-postgres) — libpq나 FFI 심(shim) 없이 PostgreSQL v3 와이어 프로토콜을 순수 Verum으로 구현. 어파인 트랜잭션, 쿼리 취소, LISTEN/NOTIFY, COPY 스트리밍, SCRAM-SHA-256 인증, 준비된 문(prepared-statement) 캐시가 포함된 확장 프로토콜.
- [core.database.mysql — 순수 Verum MySQL 8 드라이버](/ko/docs/stdlib/database-mysql) — libmysqlclient나 FFI 심(shim) 없이 MySQL 8 바이너리 프로토콜을 순수 Verum으로 구현. 어파인 트랜잭션, COM_STMT_PREPARE/EXECUTE 준비된 문, caching_sha2_password 인증, REPEATABLE READ 기본 격리 수준.
- [redis](/ko/docs/stdlib/redis) — 다목적 Redis 서브시스템 — RESP3 클라이언트 + 명령어 + Pub/Sub + 스트림 + 트랜잭션 + 스크립팅.
- [cache](/ko/docs/stdlib/cache) — 추상 캐시 서브시스템 — CacheBackend 프로토콜 + 구체 어댑터(Redis, 향후 LRU/Memcached 지원 예정).
- [storage](/ko/docs/stdlib/storage) — 추상 오브젝트 스토어 서브시스템 — ObjectStore 프로토콜 + 구체 어댑터(현재 S3 호환 지원; 향후 GCS / Azure Blob / 로컬 파일시스템 지원 예정).
- [search](/ko/docs/stdlib/search) — 타입화된 검색 쿼리를 구성하고, 결과를 소비하며, 인덱스를 Meilisearch HTTP 어댑터에 연결합니다.
- [Money — 통화 인식 화폐 값](/ko/docs/stdlib/money) — ISO 4217 보조 통화 단위를 지원하는 Currency 타입, 통화 정합 산술 연산 및 균등 분할(fair-split), 호환되지 않는 통화에 대한 명시적 오류를 제공하는 Money 타입.
