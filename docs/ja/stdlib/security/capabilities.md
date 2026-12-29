---
sidebar_position: 14
title: "capabilities — パーミッションゲーティングと境界"
description: "core.security.permission による実行時パーミッションゲーティング、値レベルのケイパビリティ制限、コンパイラの分類アノテーションの制限、および実行時ラベルとの分離。"
status: partial
status_detail: "Ring 5 (domain)。core-tests/security/permission はインタプリタ下で合格しています。値レベルのケイパビリティ制限およびコンパイラの分類アノテーションは別個のメカニズムとして動作し、ネイティブ AOT パリティは個別に追跡されています。"
locale: "ja"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/ja/docs/stdlib/security/capabilities"
---

# ケイパビリティ、パーミッションゲーティング、および分類境界 {#capabilities-permission-gating-and-classification-boundaries}

**Ring 5（`domain`） — `core.security.permission` 実行時ゲーティングおよび言語レベルのケイパビリティ境界**

Verum は、セキュリティレビューで混同されがちな 4 つのメカニズムを明確に分離しています。どのメカニズムが何を強制するのかを把握することで、未サポートのアノテーションに誤って依存することを防げます：

| メカニズム | モジュール / 構文 | 実際の動作 |
|---|---|---|
| **実行時パーミッションルータ** | `core.security.permission` | 明示的な実行時パーミッションチェック `(PermissionScope, target_id)` を、キャッシュされた判定およびテレメトリカウンタを備えたホスト／インタプリタの `PermissionRouter` 経由でルーティングします |
| **値レベルのケイパビリティ制限** | `T with [Read, Write]` | 型レベルで値に対して許可される操作を減衰させます（新たな権限を付与することは決してありません） |
| **実行時分類タグ** | `core.security.labels` | 実行時の `Label` 値および明示的な `flows_to` / `join` 比較を保持します |
| **コンパイラの分類アノテーション** | `@classification`, `@declassify` | 引き上げられた `mls_level` 下での静的な宣言およびコンテキスト境界チェック。実行時ラベルとは独立しています |

:::warning{title="core.security.capabilities モジュールや @cap(...) 契約は存在しません"}
`core.security.capabilities` は標準ライブラリモジュールでは**なく**、`@cap(...)` も組み込みの認可属性では**ありません**。未認識の属性はポリシーを一切強制することなく警告付きでコンパイルされる場合があります。認識される属性については[属性レジストリ](/ja/docs/reference/attribute-registry)を参照し、実行時のパーミッションチェックには `core.security.permission` を使用してください。
:::

---

## `core.security.permission` — 実行時パーミッションルータ {#core-security-permission-runtime-permission-router}

`core.security.permission` は実行時の `PermissionRouter` への標準ライブラリブリッジを公開します。ゲートされたシステム操作 — 生のシステムコール、ファイルシステムアクセス、ネットワークの bind/connect、プロセス制御、生メモリ操作、暗号学的ホスト RNG / HSM 呼び出し、および特権クロック — は実行前に `(scope, target_id)` ペアをこのルータ経由でルーティングします。`Deny` 判定は操作を短絡終了させ、構造化された `PermissionDenied` エラーを返します。

### クイックスタート — ファイルシステムおよびネットワーク操作のゲーティング {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

具体的な操作を `Result` を返すヘルパーの背後にラップする例：

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

スコープはターゲット識別子名前空間を分割し、ある名前空間での判定が別の名前空間と衝突したり汚染したりしないようにします（たとえば `(PermissionScope.Syscall, 99)` と `(PermissionScope.FileSystem, 99)` は異なるキャッシュキーを占めます）。

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| バリアント | ワイヤタグ | 典型的な `target_id` 規約 |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | プラットフォームのシステムコール番号 |
| `PermissionScope.FileSystem` | `1_u32` | 解決済みパスの安定ハッシュ（`stable_path_id`） |
| `PermissionScope.Network` | `2_u32` | `"host:port"` の安定ハッシュ（`stable_address_id`） |
| `PermissionScope.Process` | `3_u32` | プロセス／シグナル操作種別 |
| `PermissionScope.Memory` | `4_u32` | 生メモリリージョン種別またはサイズクラス |
| `PermissionScope.Cryptography` | `5_u32` | 暗号アルゴリズムまたはホスト RNG / HSM タグ |
| `PermissionScope.Time` | `6_u32` | 特権クロック識別子（例：`clock_settime`） |

`PermissionScope` のメソッド：

- `name(self) -> Text` — 安定したバリアント名（`"Syscall"`、`"FileSystem"`、…）を返します。
- `to_wire_tag(self) -> UInt32` — スコープを `0..=6` のワイヤタグに写像します。
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — 逆写像。未認識のタグに対しては `Maybe.None` を返します。

### `PermissionDecision` と `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` は `scope`、`target_id`、および `policy` フィールドを非公開に保持しています。呼び出し側は `.message(self) -> Text` を介して拒否内容を整形します。

| 型 | メソッド | シグネチャ | 動作 |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `Allow` で `true`、`Deny` で `false` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `Deny` で `true`、`Allow` で `false` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | `policy: Maybe.None` の拒否を構築 |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | 名前付きポリシールールを帰属させた拒否を構築 |
| `PermissionDenied` | `message` | `fn(self) -> Text` | `"permission denied: <Scope>(<target_id>)"`（存在する場合はルール帰属も付加）を整形 |

### チェックのルーティングとターゲット ID ヘルパー {#routing-checks-and-target-id-helpers}

| 関数 | シグネチャ | 用途 |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | 慣用的な `?` 互換パーミッションゲート |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | `PermissionDenied` を構築せずに型付きの `Allow` / `Deny` 結果を返す |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | エラーコンテキストが不要な場合のブール値高速チェック |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | `0_u32`（Allow）または `1_u32`（Deny）を返す低水準 `@intrinsic("permission_check_wire")` |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | パス文字列の決定論的な非暗号学的 FNV-1a 64 ビットハッシュ |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | `"host:port"` の割り当てなし FNV-1a 64 ビットハッシュ |

### ルータの可観測性 — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` はメモリ割り当てなしでルータから 5 つの実行時カウンタを読み取り、テストや本番監査がキャッシュ動作を検証し、ホストポリシーが実際に発動したかを確認できるようにします。

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 ベーシスポイント
    stats.observed_active_policy()
}
```

`PermissionStats` は 5 つのカウンタフィールドを非公開に保持しています。外部の呼び出し側は `cache_hits()`、`cache_hit_rate_bps()`、`observed_active_policy()`、または生の `permission_stats_read_wire(0..=4)` を通じてそれらを検査します：

| 項目 | シグネチャ | 注記 |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | 5 つのルータカウンタ（`total`、`last_entry_hits`、`map_hits`、`policy_invocations`、および `denials`）を不透明な `PermissionStats` にスナップショット |
| `permission_clear_stats` | `fn()` | `(scope, target_id)` 判定キャッシュを保持したまま 5 つのカウンタをすべてゼロにリセット |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | `last_entry_hits + map_hits` を返す |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | ベーシスポイント単位のキャッシュヒット率（`0..=10000`；`total == 0` のときは `0`） |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `policy_invocations > 0` または `denials > 0` のときに `true` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | 低水準 `@intrinsic` カウンタセレクタ（`0..=4`；範囲外は `0`）およびリセット |

### セマンティクスと落とし穴 {#semantics-and-pitfalls}

- **デフォルトのルータは全許可（allow-all）です。** エンベッダやホストランタイムが明示的なポリシーをインストールしない限り、`check_permission` は `Result.Ok(())` を返します。ホストポリシーを設定せずに `check_permission` が操作を拒否すると想定しないでください。
- **ウォームパスキャッシング。** 同じ `(scope, target_id)` に対する繰り返しのチェックは、1 エントリ高速キャッシュまたはバッキングマップにヒットします。`permission_clear_stats()` の呼び出しはカウンタのみをリセットし、キャッシュされた判定はアクティブなまま残ります。
- **非暗号学的ターゲットハッシュ。** `stable_path_id` と `stable_address_id` は高速で決定論的なキャッシュキーのために 64 ビット FNV-1a を使用します。同値なパスが同じ `target_id` にマップされるよう、ハッシュ化前にパスを正規化（`.`、`..`、およびシンボリックリンクの解決）してください。

---

## 値に対するケイパビリティ制限 {#capability-restrictions-on-values}

この言語には、関数に権限を付与するのではなく既存の値に対する制限を記述する別のケイパビリティ制限型構文 `T with [Read, Write]` があります。[ケイパビリティの減衰](/ja/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)および[ケイパビリティ制限型](/ja/docs/language/types#capability-restricted-types)を参照してください。

値レベルのケイパビリティ制限はユーザー認証を行うものでも、実行時セキュリティラベルからパーミッションを導出するものでもありません。アプリケーションコードは特権操作を実行する前に資格情報を検証し、認可ポリシーを明示的に強制する必要があります。

## 実行時ラベルと機密解除 {#runtime-labels-and-declassification}

[`core.security.labels`](/ja/docs/stdlib/security/labels) は実行時の分類タグを提供します。`Labeled<T>` は型レベルのラベルパラメータではなく実行時の `Label` フィールドを保持し、`declassify` 抽出器や自動監査フックをエクスポートしません。その `combine` コールバックは生の値を受け取り、それらをログ出力したり外部へ出力したりすることを制約されないため、コールバックの副作用を直接レビューしてください。

## コンパイラの分類アノテーション {#compiler-classification-annotations}

`@classification` および `@declassify` のコンパイラ処理は、`core.security.permission` と実行時 `Labeled<T>` タグの両方から独立しています。分類ダウンフローウォーカーにおいて、関数上の `@declassify` はその関数の本体をスキップさせますが、`Labeled<T>` をアンラップしたり、実行時パーミッションチェックを要求したり、データの解放が安全であることを証明したりするものではありません。

通常のコンパイルパイプラインは、引き上げられた `mls_level` の下で宣言境界およびコンテキスト境界のチェックを強制します。呼び出し分類ウォーカーはそのパイプラインに統合されておらず、その分類サイドカーはレキシカル追跡やインポート済みシグネチャ追跡を提供しません。したがって、宣言チェックを通過したとしても非干渉性（noninterference）が確立されたり、プロシージャ間のあらゆる情報漏洩が防がれたりするわけではありません。

アノテーションリーダーおよびウォーカーは [`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs) および [`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs) に配置されています。セキュリティレビューでは、実行時パーミッションルーティング（`core.security.permission`）、値レベルのケイパビリティ型、実行時 `Label` 比較、およびコンパイラの分類アノテーションを別個のメカニズムとして扱ってください。

## 関連項目 {#see-also}

- [`core.security.labels`](/ja/docs/stdlib/security/labels) — 実行時分類タグ、`flows_to`、および `join`
- [`core.security.regions`](/ja/docs/stdlib/security/regions) — Tofte-Talpin リージョン計算モデル
- [セキュリティガイド](/ja/docs/guides/security) — アプリケーションセキュリティの実践
- [ケイパビリティ制限型](/ja/docs/language/types#capability-restricted-types) — 値レベルの `T with [...]` 型構文
- [属性レジストリ](/ja/docs/reference/attribute-registry) — 認識されるコンパイラ属性
