---
sidebar_position: 7
title: "cache（キャッシュ）"
description: "抽象キャッシュサブシステム — CacheBackend プロトコル、値とエラーのモデル、型付きヘルパー、および Redis アダプタ。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/cache"
canonicalSha256: "e0dadf8c3aa8f95e"
slug: "/ja/docs/stdlib/cache"
---

# `core.cache` — 抽象キャッシュサブシステム {#core-cache-abstract-cache-subsystem}

`core.cache` はバックエンド非依存のキャッシュインターフェースを提供します。利用者は `CacheBackend` プロトコルに対してプログラムを記述し、構築時に具体的なアダプタ（現在は `core.redis` 上の `RedisCacheAdapter`）を選択します。

これにより、*何を* キャッシュするか（プロトコルサーフェス）と *どこに* 保存するか（バックエンド実装）が分離され、呼び出し側のコードを特定のストアから独立した状態に保てます。

## モジュール構成 {#layout}

| ファイル | 内容 |
|---|---|
| `mod.vr` | 公開再エクスポート（`CacheBackend`、`CacheError`、`CacheValue`、`CacheTtl`、型付きヘルパー） |
| `types.vr` | `CacheBackend` プロトコル、値／TTL／エラーモデル、およびジェネリックヘルパー関数 |
| `adapters/mod.vr` | アダプタモジュールのアンブレラ |
| `adapters/redis.vr` | `core.redis` 上の `RedisCacheAdapter` |

コンポジションの規律：アダプタはプロトコルレベルの関心事を再実装しません。背後の汎用サブシステム（Redis なら `core.redis`）へ委譲し、`CacheBackend` の形に沿ったサーフェスのみを公開します。追加のバックエンドは呼び出し元の変更を必要とせず、`core/cache/adapters/<name>.vr` 配下に配置します。

## 値モデル {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // 生バイトペイロード
    | TextValue(Text)                // UTF-8 文字列（通常は JSON）
    | Counter(Int)                   // 単調カウンタ — アトミックな INCR/DECR
    | StringSet(List<Text>);         // 文字列集合（タグ付け／無効化グループ）

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // 有効期限なし
    | Seconds(Int { >= 1 })          // N 秒後に期限切れ
    | Millis(Int { >= 1 });          // 秒未満の精度

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` は値と TTL を検査する 3 つのヘルパーもエクスポートします。

- `cache_value_kind(&CacheValue) -> Text` — `"Bytes"`、`"TextValue"`、`"Counter"`、または `"StringSet"` を返します。
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — `Persistent` に対しては `Maybe.None` を返し、`Millis` は `(ms + 999) / 1000` により秒単位へ切り上げます。
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — `Persistent` に対しては `Maybe.None`、それ以外はミリ秒単位の期間を返します。

バックエンド忠実度に関する注意：`RedisCacheAdapter` では、`set` は `Bytes`、`TextValue`（UTF-8）、および `Counter`（10 進テキスト）を Redis の文字列値にエンコードし、`get` / `mget` は格納された値を `CacheValue.Bytes` として返します。`CacheValue.StringSet` を `RedisCacheAdapter.set` または `set_if_absent` に渡すと `CacheError.Encoding` が返されます。Redis のセット型には `core.redis.commands.sadd` を直接使用してください。

## エラーモデル {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // キーが存在しないか期限切れ
    | Network(Text)                                          // バックエンドへの到達性
    | Encoding(Text)                                         // シリアライズ／デシリアライズ
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // 値がバックエンドの上限を超過
    | InvalidKey(Text)                                       // キーがバックエンドの制約に違反
    | Backend(Text);                                         // 汎用的なバックエンド固有エラー
```

バックエンドは、要求された型と格納されていた型を `CacheError.TypeMismatch` の公開フィールド `expected` と `found` で報告します。`RedisCacheAdapter` は両フィールドを保持したまま `RedisError.TypeMismatch` を変換し、`NotFound` と `Network` を直接マッピングし、`Auth`、`InvalidReply`、`RedirectLoop`、`Backend` の各エラーを `CacheError.Backend` でラップします。

`Display` と `Debug` はログ出力向けに各バリアントを整形します。

## CacheBackend プロトコル {#cachebackend-protocol}

すべての具象バックエンドは、次の 8 つの `async` プリミティブを実装します。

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

| プリミティブ | 目的 |
|---|---|
| `get(&self, key)` | キーで値を取得；未存在または期限切れなら `Maybe.None` |
| `set(&self, key, value, ttl)` | TTL 付きで値を格納；既存エントリを上書き |
| `set_if_absent(&self, key, value, ttl)` | キーが存在しない場合のみ格納；格納されたら `true` を返す |
| `delete(&self, key)` | キーを削除；削除されたキー数（`0` または `1`）を返す |
| `mget(&self, keys)` | 複数キーを取得；リクエスト順でキーごとに 1 エントリを返す |
| `incr_by(&self, key, delta)` | アトミックなカウンタ加算；未存在時は `0` から作成 |
| `expire(&self, key, ttl)` | TTL を更新（`Persistent` は期限を解除）；キー未存在なら `false` |
| `ping(&self)` | ヘルスチェックのラウンドトリップ |

高レベルの操作は、プロトコルのデフォルトメソッドではなく、`core.cache` 内の独立したジェネリック `async` 関数として提供されます。

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>`（値が存在する場合、`get` に続けて `delete` を実行）

`RedisCacheAdapter`（`core.cache.adapters.redis`）は `from_client(client: RedisClient)` または `connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError> using [Logger]` で構築します。なお、`RedisCacheAdapter.set_if_absent` は有限の TTL が指定された場合、単一の `SET ... NX PX` ではなく `set_nx` に続けて `pexpire` を呼び出します（2 つの Redis コマンドを発行します）。

## 実装状況 {#status}

| ファイル | ステータス | 備考 |
|---|---|---|
| `mod.vr` | **undocumented** | 再エクスポートのみ |
| `types.vr` | **regression-only** | プロトコル、値／エラーモデル、ヘルパー — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **undocumented** | `core.redis` へ委譲 |

## 新規バックエンド向けアダプタ契約 {#adapter-contract-for-new-backends}

バックエンド `XYZ` を追加する手順は以下のとおりです。

1. `core/cache/adapters/xyz.vr` を追加する。
2. `XyzAdapter` に対して `CacheBackend` を実装する。
3. コネクションプーリング、リトライ、機密情報のマスキングといったプロトコルレベルの関心事は、汎用サブシステムである `core.xyz` へ委譲する。
4. `CacheBackend` の形に沿ったメソッドのみを公開する。
5. バックエンドスタブに対して全プリミティブを検証する回帰テストを `core-tests/cache/xyz/` 配下に追加する。

`CacheBackend` プロトコルが境界として機能することで、呼び出し元は選択されたアダプタから疎結合のまま保たれ、各アダプタは `CacheBackend` の呼び出しを背後のクライアントへ変換する責務に専念できます。
