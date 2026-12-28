---
sidebar_position: 7
title: "cache（キャッシュ）"
description: "バックエンド非依存のキャッシュサブシステム — CacheBackend プロトコル、CacheValue および CacheTtl モデル、型付き非同期ヘルパー、MemoryCache インメモリ LRU/TTL アダプタ、および core.redis 上の RedisCacheAdapter。"
status: partial
status_detail: "core-tests/cache/types は CacheValue、CacheTtl、および CacheError をカバーし、core-tests/cache/memory はインタプリタ上で MemoryCache（8 つの CacheBackend プリミティブすべて、LRU 追い出し、単調増加クロックによる TTL 失効、および型付き非同期ヘルパー）を実行検証しています。RedisCacheAdapter のライブネットワーク往復処理には外部 Redis サーバーが必要です。"
locale: "ja"
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/ja/docs/stdlib/cache"
---

# `core.cache` — 抽象キャッシュサブシステム {#core-cache-abstract-cache-subsystem}

`core.cache` は 2 つのリングに cleanly に分割されたバックエンド非依存のキャッシュインターフェースを定義します。

- **`core.cache` および `core.cache.types`** は **Ring 3（runtime）** に位置し、具体的なネットワークストアに一切依存せずに `CacheBackend` プロトコル、`CacheValue`、`CacheTtl`、`CacheError`、および汎用非同期ヘルパーを提供します。
- **`core.cache.adapters`** は **Ring 5（domain）** に位置し、`CacheBackend` を具体的なストレージバックエンドに結び付けます：[`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory)（スレッドセーフなインメモリ LRU + 単調増加クロック TTL キャッシュ。`core.cache` からも再エクスポートされます）および [`core.redis`](/ja/docs/stdlib/redis) 上の `RedisCacheAdapter`。

アプリケーションコードは `C: CacheBackend` に対して記述し、起動時に具体的なアダプタを選択します。アダプタはワイヤフレーミングやコネクションプーリングを再実装せず、基盤となるサブシステムへ直接委譲します。

## クイックスタート {#quick-start}

### 純粋な値および TTL ヘルパー（サーバーなしで実行可能） {#pure-value-and-ttl-helpers}

```verum
mount core.cache.{CacheTtl, CacheValue, cache_value_kind, ttl_to_millis, ttl_to_seconds};

fn main() {
    let ttl = CacheTtl.Seconds(300);
    assert_eq(ttl_to_seconds(&ttl), Maybe.Some(300));
    assert_eq(ttl_to_millis(&ttl), Maybe.Some(300_000));

    let val = CacheValue.TextValue("active");
    let kind = cache_value_kind(&val);
    assert_eq(kind, "TextValue");
    print(f"kind={kind}, ttl_s=300\n");
}
```

### `CacheBackend` 上の汎用キャッシュアサイドヘルパー {#generic-cache-aside-helper-over-cachebackend}

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, get_text, set_text,
};

async fn cached_profile<C: CacheBackend>(
    cache: &C,
    user_id: &Text,
) -> Result<Text, CacheError> {
    let key = f"profile:{user_id}";
    if let Maybe.Some(hit) = get_text(cache, &key).await? {
        return Result.Ok(hit);
    }

    // プライマリストレージから計算または取得し、5 分間キャッシュする。
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### `MemoryCache` によるインメモリキャッシュ（サーバーなしで実行可能） {#in-memory-cache-quick-start}

```verum
mount core.cache.{
    CacheBackend, CacheTtl, CacheValue, MemoryCache,
    get_text, set_text,
};

async fn demo_memory_cache() {
    let cache = MemoryCache.with_capacity(256);
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await.unwrap();
    let state = get_text(&cache, &"session:42").await.unwrap();
    assert_eq(state, Maybe.Some("active"));

    let hits = cache.incr_by(&"session:42:hits", 1).await.unwrap();
    assert_eq(hits, 1);
    assert_eq(cache.len(), 2);
}
```

### `RedisCacheAdapter` の接続と `core.redis` への降下 {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text は UTF-8 バイト列を書き込み、get_text は TextValue と UTF-8 Bytes の双方をデコードする。
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // CacheBackend 経由のアトミックカウンタインクリメント。
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // SADD など Redis 固有コマンドのために背後の RedisClient を借用する。
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## キャッシュパターンの選択 {#choosing-a-caching-pattern}

| 用途 | API | 備考 |
|---|---|---|
| UTF-8 文字列や JSON ペイロードをキャッシュする | `get_text` / `set_text`（`CacheTtl` を併用） | 読み込み時は `TextValue` と UTF-8 `Bytes` の双方を受理 |
| 生のバイナリデータをキャッシュする | `get_bytes` / `set_bytes` | UTF-8 検証のオーバーヘッドを回避 |
| アトミックなレート制限やヒットカウンタ | `cache.incr_by(&key, delta)` | 更新後の符号付き `Int` カウンタを返却 |
| 1 回限りの読み取りと削除（consume-and-evict） | `get_and_delete` | ワンタイムトークンやノンスキャッシュに有用 |
| バックエンド固有の Redis コマンド（`SADD`、ストリーム、pub/sub） | `cache.client()` + `core.redis.commands` | コネクション管理をバイパスせずにクリーンに降下可能 |

## モジュール構成 {#module-layout}

| モジュール | Ring | エクスポート |
| --- | --- | --- |
| `core.cache` | 3 | `CacheBackend`、`CacheError`、`CacheValue`、`CacheTtl`、`MemoryCache`、`get_text`、`get_bytes`、`set_text`、`set_bytes`、`get_and_delete`、`cache_value_kind`、`ttl_to_seconds`、`ttl_to_millis` のルート再エクスポート。 |
| `core.cache.types` | 3 | プロトコル、値／TTL／エラー定義、およびジェネリック非同期ヘルパー関数。 |
| `core.cache.adapters` | 5 | `MemoryCache`、`RedisCacheAdapter`、`from_client`、`connect_url` の再エクスポート。 |
| `core.cache.adapters.memory` | 5 | スレッドセーフなインメモリ LRU + 単調増加クロック TTL の `CacheBackend` 実装である `MemoryCache`。 |
| `core.cache.adapters.redis` | 5 | `core.redis.RedisClient` 上で `CacheBackend` を実装する `RedisCacheAdapter`。 |

## 値と TTL モデル {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` は `Eq`、`Clone`、および `Debug` を導出します。

| バリアント | ペイロード | 典型的な用途 |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | 生のバイナリペイロード、またはバイト指向ストアから返されるワイヤレベルのバイト列。 |
| `TextValue` | `(Text)` | UTF-8 テキスト（例：シリアライズされた JSON）。 |
| `Counter` | `(Int)` | アトミック `incr_by` と対になる符号付き整数カウンタ。 |
| `StringSet` | `(List<Text>)` | タグ付けまたは無効化グループのメンバー。 |

`cache_value_kind(v: &CacheValue) -> Text` は `"Bytes"`、`"TextValue"`、`"Counter"`、または `"StringSet"` を返します。

### `CacheTtl` {#cachettl}

`CacheTtl` は `Eq` および `Debug` を導出し、`Clone` を実装します。篩型整数ペイロードにより非正の有効期限は拒否されます。

| バリアント | ペイロード | 意味 |
| --- | --- | --- |
| `Persistent` | *(なし)* | 有効期限なし。上書きまたは追い出しまで永続します。 |
| `Seconds` | `(Int { >= 1 })` | 少なくとも 1 秒後に失効します。 |
| `Millis` | `(Int { >= 1 })` | 少なくとも 1 ミリ秒後に失効します。 |

| ヘルパー | シグネチャ | 振る舞い |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Persistent` に対して `Maybe.None`、`Millis(ms)` を `(ms + 999) / 1000` で切り上げます。 |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Persistent` に対して `Maybe.None`、`Seconds(s)` を `1000` 倍します。 |

## エラー分類体系 {#error-taxonomy}

`CacheError` は `Display`、`Debug`、`Clone`、`PartialEq`、および `Eq` を実装します（バリアントとペイロードにわたる構造的等価性）：

| バリアント | フィールド / ペイロード | 意味 |
| --- | --- | --- |
| `NotFound` | `(Text)` | キーが存在しないか有効期限切れ。 |
| `Network` | `(Text)` | バックエンド到達不能またはトランスポート障害。 |
| `Encoding` | `(Text)` | バックエンド向けに値をエンコードできないか、キャッシュされたバイト列が有効な UTF-8 ではない。 |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | 保存されている値種別が、要求された型付きヘルパーまたは Redis キー型と一致しない。 |
| `TooLarge` | `{ public size: Int, public limit: Int }` | 値がバックエンドのサイズ上限を超過した。 |
| `InvalidKey` | `(Text)` | キーがバックエンドの命名制約に違反した。 |
| `Backend` | `(Text)` | 汎用または未マッピングのバックエンドエラー（認証失敗、不正応答、リダイレクトループ）。 |

## `CacheBackend` プロトコル {#cachebackend-protocol}

すべての具象バックエンドは 8 つの `async` プリミティブを実装します。

```verum
public type CacheBackend is protocol {
    async fn get(&self, key: &Text) -> Result<Maybe<CacheValue>, CacheError>;
    async fn set(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<(), CacheError>;
    async fn set_if_absent(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn delete(&self, key: &Text) -> Result<Int, CacheError>;
    async fn mget(&self, keys: &List<Text>) -> Result<List<Maybe<CacheValue>>, CacheError>;
    async fn incr_by(&self, key: &Text, delta: Int) -> Result<Int, CacheError>;
    async fn expire(&self, key: &Text, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn ping(&self) -> Result<(), CacheError>;
};
```

| プリミティブ | 成功時の戻り値 | セマンティクス |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | キーが存在しないか有効期限切れのとき `Maybe.None`。 |
| `set` | `()` | `ttl` を指定してエントリを保存または上書きします。 |
| `set_if_absent` | `Bool` | キーが存在しない場合のみ保存します。新規保存されたときに限り `true`。 |
| `delete` | `Int` | 削除されたキーの数（`0` または `1`）。 |
| `mget` | `List<Maybe<CacheValue>>` | 要求されたキーごとに入力順で 1 エントリ。 |
| `incr_by` | `Int` | `delta` をアトミックに加算し（存在しないキーは `0` で初期化）、新しいカウントを返します。 |
| `expire` | `Bool` | TTL を更新します（`Persistent` は有効期限を削除）。キーが存在しない場合は `false`。 |
| `ping` | `()` | バックエンドのヘルスチェックラウンドトリップ。 |

## 型付き非同期ヘルパー関数 {#typed-async-helper-functions}

`core.cache` は `CacheBackend` 上に構築された 5 つのジェネリック独立 `async` 関数をエクスポートします。

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | `CacheValue.TextValue` と有効な UTF-8 `CacheValue.Bytes` の双方を受け付けます（これにより `RedisCacheAdapter` 経由で保存された値がそのまま往復します）。不正な UTF-8 では `CacheError.Encoding` を、`Counter` または `StringSet` では `CacheError.TypeMismatch` を返します。 |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | `CacheValue.Bytes` ペイロードを返し、他のバリアントに対しては `CacheError.TypeMismatch` を返します。 |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | `value` を `CacheValue.TextValue` にラップして `c.set` へ委譲します。 |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | `value` を `CacheValue.Bytes` にラップして `c.set` へ委譲します。 |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | `c.get(key).await?` に続き、存在した場合は `c.delete(key).await?` を呼び出します（サーバー側のアトミックな `GETDEL` ではなく 2 回の操作です）。 |

## インメモリアダプタ（`core.cache.adapters.memory`） {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache`（`core.cache` からも直接再エクスポートされます）は、`Mutex` によって保護され、単調増加クロック（`Instant`）に基づく TTL 有効期限およびオプションの容量制限付き LRU 追い出しを備えた、ネットワーク不要でスレッドセーフ（`Send` + `Sync`）な `CacheBackend` を提供します。

| 項目 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | 容量無制限のインメモリキャッシュを作成します（`Default` はここに委譲します）。 |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | 有効エントリ数の上限を `max_entries` に設定します（`< 1` の場合はパニック）。最初に期限切れエントリをパージし、その後最も長くアクセスされていないエントリを追い出します。 |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | 期限切れエントリを回収し、現在の有効エントリ数を返します。 |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | 容量制限ありの場合は `Maybe.Some(cap)`、無制限の場合は `Maybe.None` を返します。 |
| `purge_expired` | `fn purge_expired(&self) -> Int` | 期限切れエントリをすべて即座に削除し、回収された数を返します。 |
| `clear` | `fn clear(&self)` | 保存されているすべてのエントリを削除します。 |

`MemoryCache` は厳密な `CacheValue` バリアント（`Bytes`、`TextValue`、`Counter`、`StringSet`）を保持します。有効な非 `Counter` エントリに対して `incr_by` を呼び出すと `CacheError.TypeMismatch { expected: "Counter", found }` を返し、期限切れキーに対して `set_if_absent` を呼び出すと不在として扱われ成功します。

## Redis アダプタ（`core.cache.adapters.redis`） {#redis-adapter-core-cache-adapters-redis}

| 項目 | シグネチャ | 説明 |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(非公開 `inner: RedisClient`)* | `core.redis.commands` へ委譲する `CacheBackend` 実装。 |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | 接続済みの `RedisClient` をラップします。 |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | `core.redis.connect_url(url).await` で接続し、`RedisCacheAdapter` でラップします。 |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | `CacheBackend` 以外のコマンド（セット、ハッシュ、ソート済みセット、ストリーム、pub/sub、Lua スクリプト）のために背後の `RedisClient` を借用します。 |

### Redis 値の忠実性と注意点 {#redis-value-fidelity-and-caveats}

- **値エンコーディング:** `set` と `set_if_absent` は `Bytes`、`TextValue`（UTF-8）、および `Counter`（10 進テキスト）を Redis 文字列値として保存します。`get` と `mget` は常に `CacheValue.Bytes` を返すため、UTF-8 文字列を透過的にデコードするには `get_text` を使用してください。
- **`StringSet` の拒否:** `CacheValue.StringSet` を `RedisCacheAdapter.set` または `set_if_absent` に渡すと `CacheError.Encoding` が返ります。ネイティブ Redis セットには `adapter.client()` と `core.redis.commands.sadd` / `smembers` を使用してください。
- **`set_if_absent` における非アトミック TTL:** `RedisCacheAdapter.set_if_absent` は、`ttl` が有限のとき `SET ... NX` に続いて `PEXPIRE` を発行します（単一のアトミックな `SET ... NX PX` ではなく 2 つの Redis コマンドです）。コマンド間で接続が切れると、キーが TTL なしで永続する可能性があります。
- **エラーマッピング:** `RedisError.NotFound`、`Network`、および `TypeMismatch { expected, found }` は 1 対 1 でマッピングされ、`Auth`、`InvalidReply`、`RedirectLoop`、および `Backend` は `CacheError.Backend` にマッピングされます。

### 分散リース取得とバッチ参照 {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` と `mget` は、任意の `CacheBackend` に対してシンプルなリース取得とバッチ読み取りをサポートします。

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, CacheValue,
};

async fn try_acquire_and_inspect<C: CacheBackend>(
    cache: &C,
    owner: &Text,
) -> Result<Bool, CacheError> {
    let lock_val = CacheValue.TextValue(owner.clone());
    let acquired = cache
        .set_if_absent(&"lock:billing-sweep", &lock_val, &CacheTtl.Millis(5000))
        .await?;

    if acquired {
        let keys: List<Text> = ["job:last_run", "job:cursor"];
        let _snapshots = cache.mget(&keys).await?;
    }
    Result.Ok(acquired)
}
```

## 並行性とメモリセマンティクス {#concurrency-and-memory-semantics}

- **共有アクセス:** `RedisCacheAdapter` は `RedisClient` へ委譲し、`RedisClient` はアイドル状態の TCP コネクションプールを `RwLock` で保護し、同時実行中のリクエスト数を `Semaphore` で制限します。すべての `CacheBackend` メソッドは `&self` を取るため、非同期タスク間での共有・並行利用が可能です。
- **借用入力:** キー（`&Text`）、値（`&CacheValue`）、および有効期限（`&CacheTtl`）は CBGR チェック付き参照で渡されるため、失敗した呼び出しや読み取り専用参照では不要な所有権移転を避けられます。

## ステータス {#status}

| ファイル | ステータス | 備考 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | ルート再エクスポートのみ。 |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — `CacheValue`、`CacheTtl`、`CacheError`、および `Display` のカバレッジ。 |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — 8 つの `CacheBackend` メソッドすべて、LRU 追い出し、TTL 有効期限、型付き非同期ヘルパー、`Send`/`Sync`、および `CacheError: Clone` のインタプリタカバレッジ。 |
| `adapters/redis.vr` | **undocumented** | `core.redis` へ委譲する薄いアダプタ。 |

## 新規バックエンド向けアダプタコントラクト {#adapter-contract-for-new-backends}

1. `core/cache/adapters/<name>.vr` を追加し、`CacheBackend` を実装します。
2. アダプタ内でトランスポートロジックを重複させるのではなく、ワイヤプロトコル、プーリング、およびリトライを背後のストアモジュールへ委譲します。
3. `TypeMismatch` のフィールド名を失ったり失敗を握りつぶしたりすることなく、ストアエラーを `CacheError` へマッピングします。
4. バックエンドスタブに対して 8 つのプロトコルメソッドすべてをテストするリグレッションスイートを `core-tests/cache/<name>/` 配下に追加します。

## 関連項目 {#see-also}

- [`core.redis`](/ja/docs/stdlib/redis) — 完全な Redis クライアント、型付きコマンド、ストリーム、トランザクション、および Lua スクリプト。
- [`core.storage`](/ja/docs/stdlib/storage) — 抽象オブジェクトストレージプロトコル。
- [`core.search`](/ja/docs/stdlib/search) — 抽象検索インデックスプロトコル。
- [`core.async`](/ja/docs/stdlib/async) — `CacheBackend` が使用する非同期実行モデル。
