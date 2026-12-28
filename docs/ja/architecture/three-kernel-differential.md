---
sidebar_position: 12
title: "3 カーネル差分検証"
description: "正規 24 証明書バッテリーに対する N ウェイ一致ゲート：スロット A（proof_checker 双方向型検査 + WHNF）、スロット B（proof_checker_nbe 正規化による評価）、スロット C（kernel_v0 マニフェスト駆動型検証器）。2 つの項検査アルゴリズムと直接チェッカのポリシーラッパーを証明書ごとに比較し、不一致があれば監査を失敗させます。"
locale: "ja"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "a1dd892da0c354b9"
slug: "/ja/docs/architecture/three-kernel-differential"
---

# 3 カーネル差分検証 {#three-kernel-differential}

> ステータス: 重要な役割を担う CI ゲート。24 件の証明書からなる正規バッテリーは、リリースごとに登録された 3 つのインプロセス検証スロットすべてで実行され、ペアごとの判定に不一致があると監査に失敗します。

## クイックスタート {#quick-start}

3 つの差分カーネルすべてが統一的に検査する、簡潔な分配的算術恒等式を検証します。

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. このゲートが存在する理由 {#1-why-this-gate-exists}

カーネルスキーマ監査は 38 個の規則を棚卸しします。外部リプレイは、選択された各証明器によってエンコードされたサブセットを検査します（[外部証明器による検証](./external-prover-verification.md)）。

差分 Lean チェッカゲートは、**言語をまたいで独立した Lean 再実装に対してランタイムカーネルの判定を検査します**（[差分 Lean チェッカ](./differential-lean-checker.md)）。

しかし、これらのいずれも次の問いには答えません。

> *複数のインプロセスカーネル実装は互いに一貫しているか？*

信頼基盤（`crates/verum_proof/src/proof_checker.rs`、および `verum_kernel` による再エクスポート。[カーネル信頼境界](./trusted-kernel.md)を参照）は、明示的代入 + WHNF を用いた双方向型検査を行います。レジストリにはさらに 2 つの検証スロットが含まれています。

* **`proof_checker_nbe.rs`**（`crates/verum_proof/src/proof_checker_nbe.rs`）— 正規化による評価（NbE）。クロージャベースの意味的評価とレベルインデックス付きクォートを使用します。異なるアルゴリズムでありながら、同じ入出力関係を持ちます。
* **`kernel_v0` マニフェスト検証器** — 信頼基盤の構造的判定にアンカーを置き、その上で**直交する**メタ健全性チェックを実行します。すなわち、すべての `kernel_v0` 規則が監査クリーンであること、メタ健全性フットプリントが `ZFC + 2 strongly-inaccessibles` に収まること、およびすべての規則ごとの厳格組み込み関数が正規レジストリを通じて正にディスパッチされることを検査します。

スロット B は評価アルゴリズムが異なるため、スロット A における項検査の欠陥を露呈させることができます。スロット C はスロット A を呼び出した後にポリシーチェックを追加するため、その呼び出しによる項判定を共有します。したがって、3 つのスロット全体での一致は 3 つの独立した導出を意味するものではありません。また、項アルゴリズムは構文および宇宙レベルのヘルパーも共有しています。

この設計が表面化させる代表的なバグのクラスについては、[§4](#4-bug-class-this-gate-is-designed-to-catch) を参照してください。

## 2. 3 つのカーネル {#2-the-three-kernels}

| スロット | アルゴリズム |
|---|---|
| **A** | 明示的代入 + WHNF を用いた双方向型検査（`proof_checker.rs`）。信頼基盤。 |
| **B** | クロージャ + レベルインデックス付きクォートを用いた正規化による評価（`proof_checker_nbe.rs`）。スロット A とは構造的に異なる。 |
| **C** | マニフェスト駆動型メタ健全性検証器（`kernel_v0`）。スロット A の構造的判定にアンカーを置き、ブートストラップ規則レジストリを走査して、監査のクリーンさ + メタ健全性フットプリント + 厳格組み込みディスパッチを表明する。 |

デフォルトの `KernelRegistry` にはこれら 3 つすべてが登録されます。新しいスロットが意味のある形で比較に加わるには、その計算体系、信頼依存関係、および完了動作を明示しなければなりません。

## 3. 正規バッテリー {#3-the-canonical-battery}

単一の 24 証明書ライブラリ（正規バッテリーレジストリ）が、**すべての**カーネル差分監査の信頼できる唯一の情報源となります。このゲートと `--differential-lean-checker` の両方がこれを利用し、前者はスロット A / B / C を通じて、後者は Rust カーネル + Lean ReferenceChecker 実行可能ファイルを通じて実行します。1 つのバッテリー、2 つのゲート、そして相補的なカバレッジという構成です。

バッテリーは以下の範囲をカバーしています。

| セクション | 証明書 ID | 検証されるカーネル規則 |
|---|---|---|
| 宇宙形成 | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + 宇宙タワー上限境界 |
| 変数ルックアップ | `var0-empty-ctx-fails` | T-Var（負例） |
| 恒等関数 | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| 多相恒等関数 | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var（深さ 2） |
| Pi 形成 | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| 関数適用 | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| 宇宙オーバーフロー境界 | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX)` の拒否 + タワー上限のエスケープハッチ |
| 主張型の妥当性検証 | `defect-4-claimed-is-value` | `claimed_type` 自体が型でなければならない |
| 定数関数 | `const-fn` | T-Lam-Intro 深さ 2 |
| 深い束縛変数 | `deep-var` | T-Var 深さ 3 |
| η-簡約基 | `eta-via-id-application` | η 経由の T-Conv |
| 型の不一致 | `id-claimed-as-universe` | T-Conv（負例） |

合計: 24 件の証明書。新しいエントリを追加すると、すべてのカーネルに対する回帰テストが固定されます。証明書はスロット A / B / C および Lean ReferenceChecker を自動的に通過します。

## 4. このゲートが捕捉するよう設計されたバグのクラス {#4-bug-class-this-gate-is-designed-to-catch}

差分検証パターンは、構造的に異なる 2 つのカーネルが同じ入力に対して異なる判定を下す場合にのみ可視化されるアルゴリズム上のバグを捕捉します。このゲートが捕捉した代表的な 2 つの事例を挙げます。

1. **タワー最上部での宇宙オーバーフロー。** NbE カーネル（スロット B）は、`Term::Universe(n)` の分岐で素朴な `n + 1` 算術を使用していたため、リリースビルドで 0 にラップアラウンドし、`Universe(u32::MAX) : Universe(0)` を受理してしまいました（一方、双方向カーネル（スロット A）は正しく拒否しました）。現在では両カーネルとも `Level::checked_succ` を経由し、具象キャリアが `u32::MAX` に達すると `None`（→ `UniverseOverflow`）を返します。シンボリックキャリア（`Var`/`Succ`/`Max`）は非有界であるため、構造上オーバーフローは起こり得ません。

2. **非関数ヘッドへの適用。** NbE カーネルは、`apply_value` のフォールバックが適用を暗黙的に破棄していたため、`App(Universe(MAX-1), x) ≡ Universe(MAX-1)` を受理していました。スロット A は `NotAFunction` で拒否しましたが、スロット B の暗黙的な縮約が誤受理を引き起こしていました。この問題は `Neutral::NStuck(Arc<Value>)` を導入することで修正され、非関数ヘッドは `NApp(NStuck(f), x)` としてラップされるようになり、`def_eq` が適用を構造的に認識して `App(stuck, x)` と裸の `stuck` を決して同一視しないようになりました。現在では、非正規スクルーティニー上の `Fst`/`Snd` および `J(_, _, scrutinee)` にも同じゲートが適用されています。

いずれのケースでも、このバグは NbE のリリースビルドに静かに出荷されていたはずです。差分検証ゲートは正規バッテリーに対する初回実行時にこれらを捕捉し、両方のエッジケースは現在、回帰テストとプロパティファジング不変条件として固定されています。

## 5. ローカルでの実行 {#5-running-locally}

```bash
# デフォルト — 3 つのカーネルすべてを実行し、証明書ごとの判定マトリクスを出力します。
verum audit --differential-kernel

# 機械処理用の JSON 出力。レポートは target/audit-reports/differential-kernel.json に書き込まれます。
verum audit --differential-kernel --format json
```

外部依存関係はありません。3 つのカーネルはすべて Rust 内でインプロセス実行されます。

## 6. CI への組み込み {#6-wiring-in-ci}

`verum audit --bundle`（アンブレラ監査）の一部として組み込まれています。

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

CI の失敗モード: レポートには、どのカーネルが受理し、どのカーネルが拒否したかとともに、不一致を起こした各証明書が列挙されます。デバッグ調査の手順は次のとおりです。

1. `crates/verum_kernel/src/canonical_battery.rs` から、該当証明書の `term` と `claimed_type` を読み取ります。
2. 不一致を起こしているカーネルを個別にステップ実行します。各カーネルには独自の `verify` エントリポイントがあるため、失敗した簡約ステップを特定します。
3. `crates/verum_kernel/src/proof_tree.rs` および `crates/verum_proof/src/proof_checker.rs` の型付け規則に従って*誤った*判定を出しているカーネルがバグです。

## 7. 保守 {#7-maintenance}

正規バッテリーに**証明書を追加する**場合の手順は次のとおりです。

1. `crates/verum_kernel/src/canonical_battery.rs` の `canonical_battery()` に `CanonicalCert::accept(id, term, claimed_type)`（または `::reject(...)`）を追記します。各証明書は `expected_outcome: ReplayOutcome` フィールド（`ReplayOutcome::Accepted`、`ReplayOutcome::Rejected` など）を通じて期待される結果を保持しているため、並行して同期を保つべき別個の判定テーブルはありません。
2. マージ前に `verum audit --differential-kernel` と `verum audit --differential-lean-checker` を実行します。両方のゲートが全員一致に到達し、カーネルごとのサニティテストが `cert.expected_outcome` と一致しなければなりません。

**カーネル間の不一致を発見した**場合の手順は次のとおりです。

1. レポートを監査し、*どの*スロットが不一致を起こしているかを確認します。
2. スロット A の判定を型付け規則と照合します。スロット A は信頼基盤であるため、型付け規則自体が変更されていない限り、スロット A が正しいはずです。
3. 誤動作しているスロットを修正し、その欠陥クラスを正規バッテリーのコメントおよびカーネルの単体テストに文書化します。
4. 不一致が全員一致に転じることを確認します。

## 8. 相互参照 {#8-cross-references}

- [信頼カーネル](./trusted-kernel.md) — スロット A。
- [差分 Lean チェッカ](./differential-lean-checker.md) — 言語をまたいだ補完（同じ正規バッテリーに対する信頼基盤カーネル ↔ Lean ReferenceChecker）。
- エクスポートされた規則スキーマのバックエンド別カバレッジについては、[外部証明器による検証](./external-prover-verification.md) を参照してください。
- [`verum audit` CLI サーフェス](../tooling/cli.md#kernel-soundness-band-13-gates) — 完全な監査フラグ一覧表。
