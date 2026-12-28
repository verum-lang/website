---
sidebar_position: 6
title: セキュリティ
description: 安全な Verum プログラムの構築と、注意すべきポイント。
locale: "ja"
canonicalId: "guides/security"
canonicalSha256: "d41fbed87df95440"
slug: "/ja/docs/guides/security"
---

# セキュリティ {#security}

Verum の型システムと検証パイプラインは、脆弱性のクラス全体を根絶します。このガイドでは、そのツール群と残存リスクを概観します。

:::caution{title="このガイドが推奨することと、現在のビルドで動作すること"}

以下の表は、各プリミティブで利用可能な実行ティアの一覧です。

| 本ガイドでの推奨 | 現在のビルドでの状態 |
|---|---|
| ML-DSA 署名、ML-KEM-768 鍵交換 | `core.security.pq` の純粋 Verum による FIPS 203 / 204 / 205 実装（アルゴリズムごとにターゲット実行ティアを検証してください）。 |
| X25519 鍵交換 | 公開鍵導出および共有秘密計算はインタプリタで動作します。これらの公開呼び出しのネイティブコンパイルは、固定長配列のローワリング中に停止することがあります。 |
| HKDF、HMAC、SHA-2 | 純粋 Verum。インタプリタで検証済み。ネイティブ AOT 実行には固定長配列ローワリングの制限があります。 |
| AES-128 / AES-256 ブロック暗号 | Tier 0 および Tier 1 AOT の両方で FIPS-197 テストベクタに対して検証済み。 |
| ChaCha20、Poly1305、各種 AEAD | 純粋 Verum。インタプリタで検証済み。ネイティブ AOT 実行には固定長配列ローワリングの制限があります。 |

そのため AEAD に関する推奨は設計上の方針であり、現時点では `verum run` 配下でのみ動作します。この表のいずれかの行を前提に計画を立てる前に [`security/overview`](/ja/docs/stdlib/security/overview) を確認してください。同ページにプリミティブごとの計測結果が掲載されており、不具合の解消に伴って更新されます。

:::

## Verum が構造上防ぐもの {#what-verum-prevents-by-construction}

| 分類 | 仕組み |
|---|---|
| Use-after-free（解放後使用） | [CBGR（ケイパビリティ付き世代参照）](/ja/docs/language/cbgr) の世代チェック |
| 二重解放（Double-free） | CBGR が現在の世代を追跡 |
| Null 参照外し | `null` が存在せず、`Maybe<T>` が処理を強制 |
| バッファオーバーフロー | 境界チェック付きインデックス参照、範囲内を証明する篩型 |
| 整数オーバーフロー | 明示的な `checked_*` / `saturating_*` / `wrapping_*` API |
| 未初期化メモリの読み取り | `MaybeUninit<T>` + エスケープ検査 |
| 型混同（Type confusion） | 公称型（Nominal types）、明示的な型変換 |
| データ競合（Data races） | コンパイル時に `Send` / `Sync` がスレッド安全性を強制 |
| シェルコマンドインジェクション | `sh#"..."` が補間された引数を自動エスケープし、`Command.new(...).arg(...)` がシェル解釈を回避 |
| SQL / HTML インジェクション | パラメータ化クエリ API（`core.database`）および明示的な HTML エンコーダ（デフォルトの CLI パイプラインで構文解析時チェックを行うのは `json#` と `sh#` のみ） |
| デシリアライズ不整合 | 明示的な `Deserialize` 実装と篩型の組み合わせ |
| 未検証のユーザー入力 | 篩型により境界でのバリデーションを強制 |

## 依然として規律が求められる領域 {#what-still-requires-discipline}

- **暗号の正確性** — 認証付き暗号には [`core.security`](/ja/docs/stdlib/security/overview) 配下の精査された標準ライブラリプリミティブを使用してください（認証付き暗号には [`aead`](/ja/docs/stdlib/security/aead)、X25519 には [`ecc`](/ja/docs/stdlib/security/ecc)、ML-KEM / ML-DSA には [`pq`](/ja/docs/stdlib/security/pq)、HKDF には [`kdf`](/ja/docs/stdlib/security/kdf)）。独自の暗号プリミティブを自作してはなりません。モード選択の誤りやタグの切り詰めはセキュリティを壊滅的に弱体化させます。
- **定数時間コード** — コンパイラはデフォルトではサイドチャネル耐性を保証しません。標準ライブラリの暗号プリミティブは設計上定数時間であり、秘密バイト列の比較には [`core.subtle.constant_time.constant_time_eq`](/ja/docs/stdlib/subtle) の使用が必須です。自身のコード内で秘密バイトに基づく分岐を行わないでください。
- **サプライチェーンの信頼** — cog の署名とセキュリティアドバイザリについては [トラストモデル](/ja/docs/tooling/cog-packages#trust-model) を参照してください。
- **リソース枯渇** — メモリ、オープン中の FD、タスクキューを通じた DoS。有界チャネル、セマフォ、`nursery` の上限を活用してください。
- **ビジネスロジックのバグ** — 検証が証明するのは*あなたが記述した仕様*です。仕様そのものが間違っていれば証明は助けになりません。検証済みコードと良質なテストを組み合わせてください。

## 実践チェックリスト {#practical-checklist}

### 入力 {#inputs}

- 外部入力はすべて篩型を伴う明示的な `Deserialize` 実装でパースするか、任意の JSON 形状であれば `Data` + 明示的なバリデーションで処理する。
- 正規表現は `core.text.regex` 経由で明示的に検証する（デフォルトの CLI パイプラインは `rx#` の検証を自動的には実行しない）。
- 信頼できないテキストを SQL 文字列へ補間するのではなく、`core.database` を通じたパラメータ化クエリを使用する。
- シェルコマンドは `Command.new(...).arg(...)` または `sh#"..."` タグ付きリテラル（補間値を自動エスケープする）経由で実行し、決して文字列連結しない。
- HTML をレンダリングする前に、信頼できないテキストを明示的にエスケープする。

### 定数時間チェックとシークレット消去の例 {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### 認証 / 認可 {#authentication-authorisation}

- 機密性の高い操作には `using [Auth]` を要求し、グローバルな認証状態を持たない。
- 書き込みを行ってはならないビューには、`Database with [Read]` のようなケイパビリティ制限付き型を使う。
- [`security.labels`](/ja/docs/stdlib/security/labels) は実行時の機密分類タグと明示的な比較を提供します。ラベル比較の結果はアプリケーションのポリシー内で適用してください。値を `Labeled<T>` でラップしただけでは、その流出先が自動的に制限されるわけではありません。

- ワークロードアイデンティティ（K8s / マルチクラスタ / マルチクラウド）には、[`security.spiffe`](/ja/docs/stdlib/security/spiffe) による自動ローテーション付きの SPIFFE-ID ベース mTLS を利用できます。

### シークレット {#secrets}

- ログや公開レスポンスにシークレットを含めないでください。実行時の `Labeled<T>` タグによってロガーが機密データの出力を拒否するわけではありません。
- 鍵素材を保持する型には `Drop` を実装し、[`core.subtle.zeroize`](/ja/docs/stdlib/subtle)（バイトスライスには `secure_zero`、`Text` には `secure_zero_text`）を用いて解放前にバッファをゼロクリアしてください。
- シークレットは環境変数ではなく専用のストアから取得してください（[`security.secrets`](/ja/docs/stdlib/security/secrets) 経由で HashiCorp Vault、AWS Secrets Manager、または GCP Secret Manager を利用）。
- ストアを利用できない場合は、ディスク上の平文ファイルよりも環境変数を、環境変数よりもコンテナシークレットを優先してください。

### 暗号 {#crypto}

- **認証付き暗号** — AEAD レイヤ（[AES-128/256-GCM または ChaCha20-Poly1305](/ja/docs/stdlib/security/aead)）を使用してください。生の AES や生の ChaCha20 は認証を欠くため決して使用しないでください。
- **署名** — 耐量子署名には [ML-DSA（耐量子）](/ja/docs/stdlib/security/pq)、古典暗号およびレガシー相互運用には純粋 Verum の [Ed25519 および ECDSA-P256](/ja/docs/stdlib/security/ecc) を使用します。
- **鍵交換** — 耐量子ハイブリッド向けの [ML-KEM-768](/ja/docs/stdlib/security/pq) と組み合わせた [X25519](/ja/docs/stdlib/security/ecc) が TLS 1.3 / QUIC のデフォルトです。
- **KDF** — 高エントロピーな IKM からの鍵導出には [HKDF-SHA-256 / -SHA-384 / -SHA-512](/ja/docs/stdlib/security/kdf) を使用します。[Argon2id インターフェース](/ja/docs/stdlib/security/auth-primitives#argon2id-support) はプロファイルを検証しますが、導出関数は `PasswordHashError.UnsupportedBackend` を返します。
- **MAC** — クッキー署名やトークン MAC には [HMAC-SHA-256](/ja/docs/stdlib/mac) が適切なデフォルトです。タグの検証には必ず `==` ではなく `constant_time_eq` を使ってください。
- ゼロクリアを先に行うことなく、`[Byte; N]` と他の型の間で `unsafe` キャストを行っては**なりません**。

### ネットワーク {#network}

- **TLS 1.3 専用。** [`core.net.tls13`](/ja/docs/stdlib/net/tls/) にある純粋 Verum 製 TLS スタックは設計上 1.3 専用であり、`tls12_fallback` フラグは存在しません。クライアントは `ServerHello.random` 内の RFC 8446 §4.1.3 ダウングレード番兵値（`"DOWNGRD\x01"` / `"DOWNGRD\x00"`）を検出し、`ProtocolVersion` で中断します。
- システムトラストストアを明示的に読み込みます: `ClientOptions.with_system_trust()`（H3）または `QuicClientOptions.with_system_trust()` — いずれも `TrustStore.system()` をラップしており、macOS / Windows バックエンドが失敗した場合は決定的に空のストアへフォールバックします。
- 証明書ピニング: ピニング対象の DER チェーンから `TrustStore.from_der(&[...])` で `TrustStore` を構築し、TLS 1.3 ハンドシェイクの `ClientConfig` に設定します（現在の `ClientOptions` および `QuicClientOptions` では `trust` と `verify_hostname` フィールドが非公開であり、公開トラストビルダーとして `with_system_trust()` を公開している点に注意してください）。
- ホスト名検証 — `ClientOptions` / `QuicClientOptions` 内部でデフォルト有効（`verify_hostname: true`）となっており、RFC 6125 §6.4 の SAN マッチングを行います。CN フォールバックは**非対応**（廃止）です。
- [QUIC](/ja/docs/stdlib/net/quic/) はパス検証が完了するまで受信バイト数の 3 倍までに増幅を制限（§21.1）します。設定は不要であり、制限は `path.vr` で直接強制されます。
- インバウンドのレート制限: 同時接続数には `Semaphore`、IP ごとのスループットにはリーキーバケットを使用してください。

### 並行性 {#concurrency}

- タスクツリーを制限するため、`on_error: cancel_all` 付きの `nursery` を使用する。
- キュー深度を制限するため、有界チャネル（`bounded(N)`）を使用する。
- 可変な共有状態を避け、メッセージパッシングを優先する。
- `@verify(static)` がコンパイル時に `Send` / `Sync` 違反を捕捉する。

### FFI {#ffi}

- すべての `extern "C"` ブロックに境界契約（`requires`、`ensures`、`memory_effects`、`thread_safe`、`errors_via`、`@ownership`）を付与する。
- 入力ポインタ: 非 null であることと長さの境界を検証する。
- 出力ポインタ: エラーで戻る場合は返却前にゼロクリアする。
- 境界を越える文字列: `Text.from_utf8` を使用する — `Result<Text, Utf8Error>` を返すため、不正な入力を値として処理できる。

### 検証 {#verification}

- 安全性が極めて重要なコード: `@verify(thorough)`。
- セキュリティ上重要な補題: 証明項を伴う `@verify(certified)`。
- 暗号、認証、または生メモリを扱う任意のモジュールに対して CI で `@verify(certified)` を実行する。

## 監査 {#auditing}

```bash
verum audit                      # アドバイザリ DB に対して依存関係をスキャン
verum analyze --context          # 関数ごとのケイパビリティコンテキスト面を出力
verum analyze --escape           # 参照ティアの分布を出力
verum analyze --refinement       # 篩型 / 検証カバレッジを出力
verum analyze --all              # 1 パスですべてを解析
verum smt-stats                  # 前回ビルドのソルバルーティング統計を表示
```

## 脆弱性の報告 {#reporting-vulnerabilities}

Verum 自体に関するセキュリティ上の問題は、PoC を添えて `security@verum-lang.org` 宛にメールでお知らせください。開発チームは 90 日間の協調的脆弱性開示ポリシーに従っています。

## 関連項目 {#see-also}

- **[security 標準ライブラリ](/ja/docs/stdlib/security)** — ラベル、リージョン。
- **[ツールチェイン → cog パッケージ → 信頼](/ja/docs/tooling/cog-packages#trust-model)** — サプライチェーンの信頼。
- **[検証 → thorough 戦略](/ja/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — ソルバのクロス検証。
- **[FFI](/ja/docs/language/ffi)** — 境界契約。
