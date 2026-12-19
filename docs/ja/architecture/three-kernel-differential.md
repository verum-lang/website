---
sidebar_position: 12
title: "3カーネル差分検証"
description: "標準の 24 証明書テスト群に対する N ウェイ一致ゲート: スロット A（proof_checker 双方向型検査 + WHNF）、スロット B（proof_checker_nbe 評価による正規化）、スロット C（kernel_v0 マニフェスト駆動検証器）。2 つの項検査アルゴリズムと直接検査器のポリシーラッパーを証明書ごとに比較し、不一致があれば監査は失敗となります。"
locale: "ja"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "60e4adbfc1c0e050"
slug: "/ja/docs/architecture/three-kernel-differential"
---

# 3カーネル差分検証 {#three-kernel-differential}

> ステータス: 重要な CI ゲート。リリースごとに 24 件の標準証明書テスト群を登録済みの 3 つのインプロセス検証スロットに通して実行し、判定にペアワイズで不一致があれば監査は失敗となります。

## 1. このゲートが存在する理由 {#1-why-this-gate-exists}

カーネルスキーマ監査は 38 個の規則を棚卸しします。外部リプレイは、選択された各証明器によってエンコードされたサブセットを検査します。[外部証明器による検証](./external-prover-verification.md)を参照してください。

差分 Lean チェッカーゲートは、**言語を跨いで、ランタイムカーネルの判定を独立した Lean 再実装と照合**します（[differential-lean-checker](./differential-lean-checker.md)）。

これらはいずれも次の問いには答えません。

> *インプロセスで動作する複数のカーネル実装は、互いに整合しているか？*

信頼基盤（[`proof_checker.rs`](./trusted-kernel.md)）は、明示的代入と WHNF を用いた双方向型検査を行います。レジストリにはさらに 2 つの検証スロットが含まれます。

* **`proof_checker_nbe.rs`** — 評価による正規化（Normalisation by Evaluation）。クロージャベースの意味的評価とレベル添字付きクォート（level-indexed quote）を用います。アルゴリズムは異なりますが、入出力関係は同一です。
* **`kernel_v0` マニフェスト検証器** — 信頼基盤の構造的判定を基準として固定したうえで、**直交する**メタ健全性検査を実行します。すなわち、すべての `kernel_v0` 規則が監査上クリーンであること、メタ健全性のフットプリントが `ZFC + 2 strongly-inaccessibles` に収まること、および規則ごとの strict-intrinsic が標準レジストリを通じて正方向にディスパッチされることを検証します。

スロット B は評価アルゴリズムが異なるため、スロット A における項検査の欠陥を顕在化させることができます。スロット C はスロット A を呼び出してからポリシー検査を追加するため、その呼び出しによる項判定を共有します。したがって、3 つのスロット間での一致は、3 つの独立した導出を意味するものではありません。また、各項アルゴリズムは構文と宇宙レベル用のヘルパーも共有しています。

この設計が表面化させる代表的なバグのクラスについては、[§4](#4-bug-class-this-gate-is-designed-to-catch) を参照してください。

## 2. 3 つのカーネル {#2-the-three-kernels}

| スロット | アルゴリズム |
|---------|-------------|
| **A** | 明示的代入 + WHNF を用いた双方向型検査（`proof_checker.rs`）。信頼基盤。 |
| **B** | クロージャ + レベル添字付きクォートによる評価による正規化（`proof_checker_nbe.rs`）。スロット A と構造的に異なる。 |
| **C** | マニフェスト駆動メタ健全性検証器（`kernel_v0`）。スロット A の構造的判定を基準とし、ブートストラップ規則レジストリを走査して、監査上のクリーンさ + メタ健全性フットプリント + strict-intrinsic ディスパッチを表明する。 |

デフォルトの `KernelRegistry` はこれら 3 つすべてを登録します。新しいスロットが比較に意味のある形で参加するには、その計算体系、信頼依存関係、および完了時の振る舞いを明記する必要があります。

## 3. 標準テスト群 {#3-the-canonical-battery}

単一の 24 証明書ライブラリ（標準テスト群レジストリ）が、**すべての**カーネル差分監査における信頼できる唯一の情報源（source of truth）となります。このゲートと `--differential-lean-checker` の双方がこれを消費し、前者はスロット A / B / C を通して、後者は Rust カーネル + Lean ReferenceChecker 実行ファイルを通して実行します。1 つのテスト群、2 つのゲートによる相補的なカバレッジです。

テスト群が対象とする項目は次のとおりです。

| セクション | 証明書 ID | 検証されるカーネル規則 |
|-----------|----------|------------------------|
| 宇宙形成 | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + 宇宙階層上限の境界 |
| 変数参照 | `var0-empty-ctx-fails` | T-Var（負例） |
| 恒等関数 | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| 多相恒等関数 | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var（深さ 2） |
| Pi 形成 | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| 関数適用 | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| 宇宙オーバーフロー境界 | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX)` の拒否 + 階層上限のエスケープハッチ |
| 主張型の妥当性検査 | `defect-4-claimed-is-value` | `claimed_type` 自体が型でなければならない |
| 定数関数 | `const-fn` | T-Lam-Intro 深さ 2 |
| 深い束縛変数 | `deep-var` | T-Var 深さ 3 |
| η-簡約基 | `eta-via-id-application` | η を介した T-Conv |
| 型の不一致 | `id-claimed-as-universe` | T-Conv（負例） |

合計 24 件の証明書です。新しいエントリを追加すると、すべてのカーネルに対するリグレッションが固定されます。証明書はスロット A / B / C および Lean ReferenceChecker を自動的に通過します。

## 4. このゲートが捕捉するよう設計されたバグのクラス {#4-bug-class-this-gate-is-designed-to-catch}

差分パターンは、構造的に異なる 2 つのカーネルが同一入力に対して異なる判定を下したときに初めて可視化されるアルゴリズム上のバグを捕捉します。このゲートが捕捉した代表的な 2 つの事例は次のとおりです。

1. **宇宙階層の上限におけるオーバーフロー。** NbE カーネル（スロット B）は、`Term::Universe(n)` の分岐で素朴な `n + 1` 演算を使用していたため、リリースビルドで 0 にラップアラウンドしてしまい、`Universe(u32::MAX) : Universe(0)` を受理していました。一方、双方向カーネル（スロット A）は正しく拒否していました。現在では両カーネルとも `Level::checked_succ` を経由し、具象キャリアが `u32::MAX` に達すると `None`（→ `UniverseOverflow`）を返します。記号キャリア（`Var`/`Succ`/`Max`）は非有界であるため、構造上オーバーフローは不可能です。

2. **非関数ヘッドへの関数適用。** NbE カーネルは、`apply_value` のフォールバックが適用を暗黙に破棄していたため、`App(Universe(MAX-1), x) ≡ Universe(MAX-1)` を受理していました。スロット A は `NotAFunction` で拒否したため、スロット B の暗黙の縮退が偽陽性（誤受理）を生んでいました。この問題は `Neutral::NStuck(Box<Value>)` を導入して修正されました。非関数ヘッドは `NApp(NStuck(f), x)` としてラップされるため、`def_eq` が適用を構造的に認識し、`App(stuck, x)` を素の `stuck` と同一視することはなくなります。現在では同じゲートが、非正規スクルーティニに対する `Fst`/`Snd` および `J(_, _, scrutinee)` もラップしています。

どちらの事例でも、このバグは NbE のリリースビルドに気付かれないまま出荷されるところでした。差分ゲートは標準テスト群に対する初回実行でこれらを捕捉し、現在では双方のエッジケースがリグレッションテストおよびプロパティファズ不変条件として固定されています。

## 5. ローカルでの実行 {#5-running-locally}

```bash
# デフォルト — 3 つのカーネルすべてを実行し、証明書ごとの判定マトリクスを出力します。
verum audit --differential-kernel

# 機械可読な JSON 出力。レポートは target/audit-reports/differential-kernel.json に
# 書き出されます。
verum audit --differential-kernel --format json
```

外部依存関係はなく、3 つのカーネルはすべてインプロセスの Rust 実装です。標準テスト群での実行時間は約 5ms です。

## 6. CI への組み込み {#6-wiring-in-ci}

`verum audit --bundle`（統合監査）の一部として組み込まれています。

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

CI 失敗時の挙動: レポートには、不一致が発生した各証明書について、どのカーネルが受理しどのカーネルが拒否したかが列挙されます。デバッグ調査の手順は次のとおりです。

1. カーネル側のテスト群（標準テスト群レジストリ）から、該当証明書の `term` と `claimed_type` を読み取ります。
2. 不一致を起こしたカーネルを個別にステップ実行します。各カーネルには独自の `verify` エントリポイントがあるため、失敗した簡約ステップを特定します。
3. 型規則（`docs/research/proof-tree-formalization.md`）に照らして*誤った*判定を下しているカーネルにバグがあります。

## 7. 保守 {#7-maintenance}

標準テスト群に**証明書を追加する**場合:

1. 標準テスト群レジストリに `CanonicalCert::accept(id, term, claimed_type)`（または `::reject(...)`）を追記します。各証明書は `expected_outcome: bool` フィールドに期待結果を保持しているため、並行して同期を保つべき判定テーブルは存在しません。
2. マージ前に `verum audit --differential-kernel` と `verum audit --differential-lean-checker` を実行します。両ゲートが全員一致に達し、**かつ**カーネルごとのサニティテストが `cert.expected_outcome` と一致する必要があります。

**カーネル間の不一致を発見した**場合:

1. レポートを精査し、*どの*スロットが不一致を起こしているかを確認します。
2. スロット A の判定を型規則と照合します。スロット A は信頼基盤であるため、型規則自体が変更されていない限りスロット A が正しいはずです。
3. 誤動作しているスロットを修正します。欠陥内容を監査台帳（`docs/architecture/verum-kernel-audit.md` — 未作成）に記録します。
4. 不一致が解消され全員一致に転じたことを確認します。

## 8. 相互参照 {#8-cross-references}

- [信頼カーネル](./trusted-kernel.md) — スロット A。
- [差分 Lean チェッカー](./differential-lean-checker.md) — 同一の標準テスト群に対する言語横断の補完ゲート（信頼基盤カーネル ↔ Lean ReferenceChecker）。
- エクスポートされた規則スキーマのバックエンドごとのカバレッジについては、[外部証明器による検証](./external-prover-verification.md)を参照してください。
- [`verum audit` CLI サーフェス](../tooling/cli.md#kernel-soundness-band-13-gates) — 監査フラグの全一覧表。
