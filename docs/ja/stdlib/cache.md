---
sidebar_position: 7
title: "cache（抽象キャッシュ）"
description: "抽象キャッシュサブシステム — CacheBackend プロトコル + 具象アダプタ（Redis、および将来の LRU / Memcached）。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/cache"
canonicalSha256: "f38d7c00767db2f2"
slug: "/ja/docs/stdlib/cache"
---

# `core.cache` — 抽象キャッシュサブシステム {#core-cache-abstract-cache-subsystem}

`core.cache` はバックエンドに依存しないキャッシュインタフェースを提供します。利用者は `CacheBackend` プロトコルに対してプログラミングを行い、構築時に具象アダプタ（現在は Redis、今後はインメモリ LRU や Memcached などが順次追加予定）を選択します。

これにより、*何を*キャッシュするか（プロトコルサーフェス）と、それが*どこに*置かれるか（バックエンド実装）が分離されます。同じ呼び出し元コードがバックエンド間で変更なしに動作します。

## レイアウト {#layout}

| ファイル | 内容 |
|---|---|
| `mod.vr` | 再エクスポート |
| `types.vr` | `CacheBackend` プロトコル + 値 / エラーモデル |
| `adapters/redis.vr` | `core.redis` 上のアダプタ |

合成規律：アダプタはプロトコルレベルの関心事を決して再実装しません。基盤となる汎用サブシステム（例：Redis であれば `core.redis`）に委譲し、CacheBackend 形式のサーフェスのみを公開します。新しいバックエンドは上流のコード変更を必要とせず `core/cache/adapters/<name>.vr` として追加できます。

## 値モデル {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // 生のバイトペイロード
    | TextValue(Text)                // UTF-8 文字列（通常は JSON）
    | Counter(Int)                   // 単調カウンタ — アトミックな INCR/DECR
    | StringSet(List<Text>);         // 文字列集合（タグ付け / 無効化グループ）

@derive(Eq, Clone, Debug)
public type CacheTtl is
    | Persistent                     // 有効期限なし
    | Seconds(Int { >= 1 })          // N 秒後に失効
    | Millis(Int { >= 1 });          // サブ秒精度
```

バリアントの識別が契約となります。`Counter` を格納するバックエンドはアトミックな INCR/DECR を公開し、`StringSet` を格納するバックエンドは集合所属演算を公開します。バックエンドはバリアントタグをラウンドトリップで保持しなければなりません（MUST）。

## エラーモデル {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // キーが存在しないか期限切れ
    | Network(Text)                                          // バックエンドの到達可能性
    | Encoding(Text)                                         // シリアライズ / デシリアライズ
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // 値がバックエンド制限を超過
    | InvalidKey(Text)                                       // キーがバックエンド制約に違反
    | Backend(Text);                                         // 汎用のバックエンド固有の失敗
```

バックエンドは、要求された型と格納されていた型を `CacheError.TypeMismatch` の公開フィールド `expected` および `found` に報告します。Redis キャッシュアダプタは `RedisError.TypeMismatch` を変換する際、両方の名前を保持します。

`Display` と `Debug` はログ出力のために各バリアントをフォーマットします。

## CacheBackend プロトコル {#cachebackend-protocol}

すべての具象バックエンドはこれらのプリミティブを実装します。より高レベルなヘルパー（型付き get/set、JSON ラウンドトリップ、スコープ付き名前空間）は、これらのプリミティブに対して合成されるデフォルトメソッドとして提供されます。

| プリミティブ | 目的 |
|---|---|
| `async get(&self, key)` | キーで値を取得；不在または期限切れの場合は `None` |
| `async set(&self, key, value, ttl)` | TTL 付きで値を格納；既存値を置換 |
| `async set_if_absent(&self, key, value, ttl)` | アトミックな set-if-absent；格納時に `true` |
| `async delete(&self, key)` | 削除；削除されたキー数（0 または 1）を返す |
| `async mget(&self, keys)` | アトミックな複数取得；要求されたキーごとに順序通り 1 エントリ |
| `async incr_by(&self, key, delta)` | アトミックなカウンタ増分；不在時は 0 から作成 |
| `async expire(&self, key, ttl)` | 既存キーに TTL を設定；不在の場合は `false` |
| `async ping(&self)` | ヘルスチェックのラウンドトリップ |

すべての操作は `async fn` であり、バックエンドディスパッチはノンブロッキングです。エラーは `Result<T, CacheError>` を通じて返されるため、呼び出し元は失敗モードに対してパターンマッチできます。

## ステータス {#status}

| ファイル | ステータス | 備考 |
|---|---|---|
| `mod.vr` | **undocumented** | 再エクスポートのみ — 適合性スイートはまだありません |
| `types.vr` | **regression-only** | プロトコル + 値 / エラーモデル — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **undocumented** | `core.redis` 上に構築；そのモジュールの安定性に依存 — 適合性スイートはまだありません |

## 新規バックエンド向けアダプタ契約 {#adapter-contract-for-new-backends}

バックエンド `XYZ` を追加する手順は以下の通りです。

1. `core/cache/adapters/xyz.vr` を追加する。
2. `XyzAdapter` に対して `CacheBackend` を実装する。
3. コネクションプーリング、リトライ、マスキングといったプロトコルレベルの関心事は `core.xyz`（汎用サブシステム）に委譲する。
4. CacheBackend 形式のメソッドのみを公開する。
5. バックエンドスタブに対してプリミティブ一式を行使するリグレッションテストを `core-tests/cache/xyz/` 配下に追加する。

CacheBackend プロトコルはファイアウォールとして機能します。呼び出し元はどのアダプタがロードされているかを気にする必要がなく、`XyzAdapter` はどの呼び出し元がそれを利用するかを気にする必要がありません。これが stdlib サブシステム合成の規範的パターンです。
