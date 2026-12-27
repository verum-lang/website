---
sidebar_position: 14
title: インクリメンタル検証キャッシュ
description: "Verum ドキュメント：インクリメンタル検証キャッシュ。"
locale: "ja"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/ja/docs/tooling/incremental-cache"
---

# `verum cache-closure` — 定理単位のインクリメンタル検証キャッシュ {#verum-cache-closure-per-theorem-incremental-verification-cache}

数百の定理を含むコーパス（典型的な研究用コーパスは 30 から 1000 以上に及びます）では、保存のたびに全体を再チェックすることは現実的ではありません。Verum の**クロージャハッシュ・インクリメンタルキャッシュ**は定理ごとの `(fingerprint → verdict)` レコードをディスクに保存し、検証実行時に `Ok` 判定のフィンガープリントと一致した場合、カーネルおよび SMT の再チェックを完全にスキップします。

## クイックスタート {#quick-start}

`@const fn` を用いて決定的なコンパイル時フィンガープリント定数を計算し、
実行時にも同一の結果が得られることを確認します：

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## メンタルモデル {#mental-model}

すべての定理は型付きの**クロージャフィンガープリント**を持ちます。

```text
ClosureFingerprint = blake3(
    kernel_version       // Verum カーネルリリースごとに固定
    +  signature         // 定理シグネチャのペイロード
    +  body              // 証明本体のペイロード
    +  citations         // ソートおよび重複排除済みの @framework 引用
)
```

フィンガープリントは次の場合に変化します。

- 定理のシグネチャが変更された場合（名前の変更、`requires` 句の追加、戻り値型の変更など）。
- 証明本体が変更された場合（タクティックの追加、`apply` 対象の差し替えなど）。
- 推移的な `@framework(name, "citation")` 引用集合が変更された場合（ハッシュ化の前にソートと重複排除が適用されるため、順序は影響しません）。
- **カーネルバージョンが変更された場合。** カーネルルールに何らかの変更があると固定されたカーネルバージョンが変わり、信頼境界が移動したことになるため、すべてのキャッシュが無条件に無効化されます。

キャッシュルックアップは型付きの **決定（decision）** を返します。

| 決定 | 意味 |
|---|---|
| `Skip` | フィンガープリントが一致し、キャッシュされた判定が Ok であるため、カーネルの再チェックを完全にスキップします。 |
| `Recheck (no_cache_entry)` | この定理を初めて処理する場合です。 |
| `Recheck (fingerprint_mismatch)` | キャッシュ書き込み以降に定理が変更されました。 |
| `Recheck (kernel_version_changed)` | カーネルバージョンの変更により、キャッシュ全体が無効化されました。 |
| `Recheck (previous_verdict_failed)` | キャッシュされた判定が失敗であったため、再確認が必要です（カーネルが新しいルールを習得している可能性があります）。 |

すべての再チェックは**特定の原因まで追跡可能**であり、暗黙のフォールスルーはありません。これがコントラクトの中核です。

## 本番環境での配線 {#production-wiring}

キャッシュは `verum verify` の定理証明パイプラインに組み込まれています。2 つのフラグで制御します。

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — キャッシュを有効にします。デフォルトは無効です。
- `--closure-cache-root <PATH>` — キャッシュルートを上書きします。指定すると暗黙的に `--closure-cache` も有効になります。複数のエージェントがキャッシュ済み判定を再利用できるよう、共有 NFS パスを指定するのが標準的な CI の使い方です。

未指定の場合、キャッシュルートは次のデフォルト値になります。

```
<input.parent>/target/.verum_cache/closure-hashes/
```

これは Verum の `target/` ビルド出力レイアウトに合わせた配置です。

検証実行のサマリーにはキャッシュヒット率の行が含まれます。

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

クロージャキャッシュは CLI フラグ（`verum verify` の `--closure-cache` と `--closure-cache-root`、および `verum cache-closure` の `--root`）で設定します。`verum.toml` の `[verify]` セクションには `closure_cache_*` キーは**存在せず**、その `cache_dir`、`cache_max_size`、`cache_ttl`、`distributed_cache`、および `distributed_cache_trust` キーは別の汎用検証キャッシュを設定します（[リファレンス → verum.toml](/ja/docs/reference/verum-toml) を参照）。

## サブコマンドリファレンス {#subcommand-reference}

`verum cache-closure` サブコマンドは、キャッシュの検査および制御用インターフェースです。

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` はデフォルトのキャッシュ場所を上書きします（verify 側フラグと同じデフォルト値です）。すべてのサブコマンドは、ルートディレクトリが存在しない場合に自動作成します。

### `stat` {#stat}

サマリー統計を表示します。

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` と `misses` はプロセス内のキャッシュインスタンスが管理するライブカウンタです。`stat` サブコマンドは**ディスク上の状態**と保存されたカウンタを報告します（新しいハンドルでは 0 から始まります。これらは検証パイプラインの実行単位テレメトリ向けです）。

### `list` {#list}

現在キャッシュされているすべての定理名を 1 行に 1 つずつ出力します。

### `get <theorem>` {#get}

単一のレコード（フィンガープリント + 判定）を出力します。プレーンテキスト形式は次のとおりです。

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

存在しない定理名を指定すると非ゼロの終了コードを返します。

### `clear` {#clear}

すべてのエントリを削除します。べき等であり、空のキャッシュをクリアした場合は `cleared: 0` を出力して終了コード 0 で終了します。

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

キャッシュを問い合わせ、カーネルを起動せずに指定されたフィンガープリントに対する Skip / Recheck を報告します。シグネチャ / 本体 / 引用のペイロードは blake3 でハッシュ化されてフィンガープリントが生成されます。エラボレーション済み定理の安定したシリアライズであれば何でも機能します（検証パイプラインはこれを自動で行います）。CLI からアドホックに使用する場合は、正規化した文字列を渡してください。

`--kernel-version` のデフォルトは実行中のカーネルバージョンです。

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## 検証コントラクト {#validation-contract}

<!-- Deliberately not attributed to one command: the rules below
     span several subcommands of this family, so the CLI-flag gate
     cannot read them as one command's option table. -->

| ルール | エラー |
|---|---|
| `--format` が `plain`/`json` でない | `--format must be 'plain' or 'json'` |
| `decide --signature` が空 | `--signature must be non-empty` |
| `decide --body` が空 | `--body must be non-empty` |
| `get <theorem>` が存在しない | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` は失敗しません（空のキャッシュルートでも自動作成して終了コード 0 を返します）。

## ストレージレイアウト {#storage-layout}

キャッシュはキャッシュルート配下に定理ごとに 1 つの JSON ファイルを配置します。

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

ファイル名は `<sanitized_name>-<short_blake3>.json` です。名前はサニタイズされ（英数字 / `.` / `-` / `_` はそのまま保持し、それ以外は `_` に置換されます）、サニタイズ後の語幹が衝突しても異なる名前が異なるファイルにマッピングされるよう、32 ビットの blake3 サフィックスが付与されます。

JSON ファイルの構造は次のとおりです。

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

破損しているファイルや読み取れないファイルは暗黙的に「エントリなし」として扱われます。パース失敗は実行を汚染するのではなく、再チェックへとグレースフルにフォールバックします。

## 分散キャッシュ（CI） {#distributed-cache-ci}

キャッシュを共有する CI エージェントでは、`--closure-cache-root` にマウントされた NFS パスを指定します（または `rsync` / オブジェクトストレージ経由で同期します）。

```bash
# CI エージェント A、09:00 に実行：
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# CI エージェント B、同じブランチに対して 09:05 に実行：
#   theorem 137 → SKIP（エージェント A の実行によるキャッシュヒット）
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

この共有ルートパターンは、POSIX ディレクトリを公開するあらゆるストレージバックエンド（ローカルディスク、NFS、ZFS、EFS）で動作します。オブジェクトストレージや Redis ベースの検証キャッシュには、別の `verum verify --distributed-cache URL`（`[verify].distributed_cache`）キャッシュレイヤーを使用してください。

## キャッシュ無効化ポリシー {#cache-invalidation-policies}

キャッシュはエントリを自動的に無効化するため、手動での「古いエントリ」検出手順は不要です。無効化をトリガーする 4 つの条件は次のとおりです。

1. **カーネルバージョンの変化** — 保存されている `kernel_version` が実行中のカーネルと異なるすべてのエントリは `Recheck` として扱われます。カーネルルールの編集によってバージョンが上がるため、ユーザーはツールチェーンのアップグレード時に自動的に再検証を行います。
2. **フィンガープリントの不一致** — 定理のシグネチャ、証明本体、または引用集合に対するあらゆる変更は新しいフィンガープリントを生成します。
3. **前回の失敗** — キャッシュされた `Failed` 判定はチェックのたびに再実行されます。これは意図的な設計です。以前は未解決（Open）だった義務を閉じる新しいルールをカーネルが習得している可能性があり、ツールチェーンが進化したのに失敗結果を信じ続けるべきではないためです。
4. **手動での `clear`** — `verum cache-closure clear` はすべてのエントリを削除します。クリーンなビルドでベンチマークを取る前に便利です。

## 相互参照 {#cross-references}

- **[検証 → CLI ワークフロー](/ja/docs/verification/cli-workflow)** — `--closure-cache` 統合を含む、`verum verify` コマンドの完全なフラグ一覧です。
- **[アーキテクチャ → インクリメンタルコンパイル](/ja/docs/architecture/incremental-compilation)** — より広範なインクリメンタルコンパイルパイプライン（ビルドキャッシュ、VBC キャッシュ、証明キャッシュ）について説明します。
- **[自動論文ジェネレーター](/ja/docs/tooling/auto-paper)** — レンダリングされるすべての定理は、再現性エンベロープのために同じクロージャハッシュを保持します。
