---
sidebar_position: 11
title: Lean 差分チェッカー
description: "Verum の信頼ベースカーネルと独立した Lean 実行ファイル（verum_replay_checker）との間の証明書単位の一致ゲート。24 件の正規バッテリーを双方で実行し、各証明書の判定が一致する必要があります。三者証明器リプレイが健全性エクスポートのメタ理論形状を検証するのに対し、このゲートは運用上のカーネルを検証し、再実装と同一の受理/拒否判定を確認します。"
locale: "ja"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/ja/docs/architecture/differential-lean-checker"
---

# Lean 差分チェッカー {#differential-lean-checker}

> ステータス：中核的な CI ゲート。24 件の正規バッテリーはリリースごとに信頼ベースカーネルと Lean ReferenceChecker の双方で実行され、証明書単位で判定が一致しない場合、監査は失敗します。

## クイックスタート {#quick-start}

独立した証明チェッカーが同一に検証する有界な結合法則と、その実行時チェックを合わせて実行します。

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. このゲートが存在する理由 {#1-why-this-gate-exists}

スキーマ監査は宣言されたルール一覧を検査し、抽象型付け判断をエクスポートします。Lean と Coq はサポートされるルールスキーマをリプレイできます。Isabelle は構造的フラグメントを検査します。Agda は一覧を記録します。[外部証明器による検証](./external-prover-verification.md)

差分チェッカーは、ネイティブチェッカーと対応する Lean 実装が同じ証明書を受理または拒否するかどうかを検証します。

メタ理論の形状不一致として表れないいずれかのカーネルのバグ（誤った de Bruijn シフト、見落とされた eta ケース、不正確な代入、宇宙演算における 1 つずれエラーなど）こそ、メタ理論チェッカーが捕捉できない種類のバグです。中核的な対策は、**双方の実装で同じ証明書を実行して判定を比較すること**です。

それが `--differential-lean-checker` です。この設計パターンが浮き彫りにする代表的なバグクラスについては、[§5](#5-bug-class-this-gate-is-designed-to-catch) を参照してください。

## 2. 2 つのカーネル {#2-the-two-kernels}

| カーネル | 実装 |
|--------|----------------|
| **信頼ベース** | de Bruijn `Term` 計算体系上のカーネル双方向型チェッカー。判定の権威。 |
| **Lean リファレンス** | 構造的に同一な `Term` ADT 上の Lean 4 による独立再実装（`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`）。強化された 4 つのカーネル不変条件（η 完全性、宇宙オーバーフローガード、WHNF フューエル上限、主張型の検証）をミラーリングします。 |

2 つの実装は同一の型付け規則仕様（`crates/verum_kernel/src/proof_tree.rs` および `crates/verum_proof/src/proof_checker.rs`）に基づいて個別に作成されており、いずれかにバグがある場合にのみ不一致が生じるよう設計されています。

## 3. 24 件の正規バッテリー {#3-the-24-cert-canonical-battery}

バッテリー（`crates/verum_kernel/src/canonical_battery.rs` の `canonical_battery()`）は、すべての主要なカーネル経路を実行するよう手作業で構築されており、信頼できる単一の情報源としてカーネルクレート内に存在します。同じ 24 件の証明書がこのゲート（Rust↔Lean 言語間）**および**プロセス内 N カーネルゲート（[三者カーネル差分](./three-kernel-differential.md)）の双方を通過します。バッテリーの編集は 1 か所で行われ、双方のゲートが新しいカバレッジを自動的に取り込みます。

### 受理パス証明書（15 件 — 双方のカーネルで受理必須） {#accept-path-certificates-15-certs-both-kernels-must-accept}

| 証明書 ID | 項 | 主張型 | 検証されるカーネル規則 |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | 最低宇宙レベルにおける T-Univ |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | 中間タワーにおける T-Univ |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | `U(0)` における T-Lam-Intro + T-Var |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | `U(3)` における T-Lam-Intro + T-Var |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | 多相恒等関数（深さ 2） |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form（定義域/値域の `max`） |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | 宇宙タワー最上端境界 |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + 外側束縛変数参照 |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | 高次宇宙における T-Pi-Form |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | `U(0)` における恒等射 |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | 深い束縛変数参照（深さ 3） |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | β/η 簡約を経由した T-Conv |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | 入れ子 T-Pi-Form（深さ 2） |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | 入れ子 T-Lam-Intro（深さ 2） |

### 拒否パス証明書（9 件 — 双方のカーネルで拒否必須） {#reject-path-certificates-9-certs-both-kernels-must-reject}

| 証明書 ID | 項 | 主張型 | 拒否理由 |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | T-Univ 違反（宇宙レベルをスキップ） |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | 空コンテキストにおける T-Var 未束縛変数 |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | T-Conv 不一致（関数を `U(0)` と主張） |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | T-App-Elim 定義域不一致（`U(5)` 対 `U(0)`） |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | 非関数への T-App-Elim 適用 |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | 厳密な宇宙後続値は `0` にラップアラウンドしてはならない |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | `claimed_type` 検証：それ自体が型でなければならない |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | 入れ子 T-App-Elim 定義域不一致 |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | T-Conv 不一致（関数を `U(1)` と主張） |

合計：24 件の証明書（受理 15 件 + 拒否 9 件）。バッテリーは回帰に対して閉じています — カーネルに対して新しい欠陥が発見されると、`canonical_battery()` に回帰エントリが追加されます。

## 4. プロトコル {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 件の CanonicalCert エントリ │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ 信頼ベースカーネル   │           │ バッテリーをシリアライズ │
  │                    │           │ → JSON ファイル     │
  │ Certificate::      │           └─────────┬──────────┘
  │ verify(cert)       │                     │
  │ を各証明書に実行     │                     ▼
  │                    │           ┌────────────────────┐
  │ → Vec<Verdict>     │           │ lake build         │
  └─────────┬──────────┘           │ verum_replay_      │
            │                      │ checker (Lean exe) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Lean 実行ファイルを実行 │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → JSON 判定結果     │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ クロスチェック         │
                 │ 証明書単位の ok       │
                 │ フィールド一致検証     │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ 合計: 24, 一致: 24,       │
               │ 不一致: 0                │
               └──────────────────────────┘
```

Lean 実行ファイル（`verum_replay_checker`）は `verification/external/lean/lakefile.toml` で定義された Lake ターゲットです。Rust 監査ハーネス（`crates/verum_cli/src/commands/audit.rs` の `load_differential_battery()`）は必要に応じてオンデマンドでこれをビルドし（初回ビルド後はキャッシュされます）、第 1 コマンドライン引数にバッテリー JSON パスを渡して呼び出します。出力は標準出力から読み取られ、構文解析されて Rust の判定結果と相互比較されます。

判定結果は `ok : Bool` フィールドのみで比較されます — エラータグは診断読み取り用に保存されますが、実装間での一致は**必須ではありません**（エラーカテゴリの違いは実装上の選択であり、正しさの主張ではありません）。

## 5. このゲートが捕捉するよう設計されたバグクラス {#5-bug-class-this-gate-is-designed-to-catch}

差分パターンは、2 つの構造的に異なるカーネルが同じ入力に対して意見が食い違った場合にのみ顕在化するアルゴリズム上の乖離を捕捉します。回帰バッテリーにおける代表例が宇宙タワー最上端の境界です。カーネルの証明書検証器が `claimed_type` のカインドを推論する際、`Universe(u32::MAX)` はその上で `claimed_type` が宇宙タワーの最上端における有効な型である*にもかかわらず*、後続値で `UniverseOverflow` を引き起こします。Lean の `Nat` は非有界であるため、素朴な Lean 実装はこの証明書を受理する一方で、信頼ベースカーネルは誤って拒否してしまいます。

Verum の解決策：証明書検証では、カインド検査ステップから返される `UniverseOverflow` を「`claimed_type` は宇宙タワーの最上端に存在し、依然として型である」として扱います。後続の推論型と主張型との定義的同値性チェックが、下流で真の型不一致を捕捉します。境界証明書（`defect-2-univ-max-minus-one-ok`）は回帰バッテリーに恒久的に組み込まれています。

## 一般トレース証明書 {#general-trace-certificates}

移植可能チェッカーは、完全な一階データ型宣言、所有コンストラクタ、依存コンストラクタフィールド、添字付き族、依存帰納法、および検査済み局所定義をサポートしています。添字定義域は依存テレスコープを形成し、コンストラクタ結果添字および再帰フィールド添字はそれに対して検査されなければなりません。`verification/certificates/check_indexed_induction.py` は一般的な添字付きベクトル長定理を証明リプレイし、変更された添字や帰納的証拠を拒否します。独立した Lean リファレンスチェッカーは同一のシリアライズ済み証明書を消費し、定理名やメタデータから証明規則を選択することはありません。

`verification/certificates/generate_conservative_refinement.py` は、有限実行および観測保存の閉じた一般証明を構築します。これらは状態型・アクション型、遷移関数、状態依存のアクション持ち上げおよび射影について全称量化します。実行されるすべての許容アクションにおいてステップ可換性が要求されます。結論は、訪問された状態、および終了ペイロードと拒否ペイロードを含む明確な続行・停止・拒否の結果を保存します。観測保存ではさらに点ごとの観測可換性が要求されます。

Verum リポジトリルートから受け入れ検査を実行します：

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

このランナーは実際の有界ネイティブプロセスおよび独立した Lean 証明リプレイを使用します。コントロールは元の形式ステートメントを保持したまま、継続状態、結果分類、ペイロード、再帰的許容性、および観測証拠を改変します。拒否は証明検査段階に到達しなければならず、デコードエラーやリソース予算の枯渇は成功したネガティブコントロールとしてカウントされません。

これらの証明は条件付き実行法則です。これらは学習、探索や選択の品質、初期持ち上げ状態の普遍的利用可能性、あるいは特定のランタイムにおける遷移および配送前提の実装を確立するものではありません。また、独立したリファレンスチェッカーとの一致も、Rust チェッカーの実装の正しさを証明するものではありません。

## 6. ローカルでの実行 {#6-running-locally}

Verum リポジトリルートからコマンドを実行してください。`verification/external/lean/lean-toolchain` が厳密な Lean バージョンを指定しているため、別のバージョンを維持するのではなく、ローカルチェックおよび CI でそのピン留めされたバージョンを使用してください。

```bash
# デフォルト — 信頼ベースカーネル + Lean 実行ファイルを実行し、証明書単位の判定を報告します。
verum audit --differential-lean-checker

# 機械処理用の JSON 出力。バッテリー + Rust の判定結果は
# target/audit-reports/differential-lean/battery.json に保存され、
# Lean の判定結果と最終判定は標準出力に出力されます。
verum audit --differential-lean-checker --format json
```

前提条件：
- elan 経由の Lean 4：<https://leanprover.github.io/get_started/>
- Lake ビルドステップはインクリメンタルです：初回ビルドで `verum_replay_checker` をコンパイルし、以降の実行ではキャッシュされたバイナリを再利用します。

## 7. CI への組み込み {#7-wiring-in-ci}

このゲートは `verum audit --bundle`（包括的監査）の一部です。三者証明器リプレイと並べて GitHub Actions マトリックスに追加します：

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake（双方のゲートで必須）
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

CI 失敗時の挙動：いずれかの証明書で判定が一致しない場合、ハーネスは非ゼロで終了し、不一致となった証明書 ID と双方の判定結果を出力します。デバッグ調査パターンは次のとおりです：

1. バッテリー JSON から証明書の `term` と `claimed_type` を読み取ります。
2. 双方の実装をステップ実行します（ネイティブチェッカーは `cargo test -p verum_proof` および `cargo test -p verum_kernel canonical_battery -- --nocapture`、Lean は `ReferenceChecker.lean` に対して `lake env lean` を使用）。
3. `crates/verum_kernel/src/proof_tree.rs` および `crates/verum_proof/src/proof_checker.rs` の型付け規則に従って*誤った*判定を出しているカーネルがバグを抱えています。

## 8. メンテナンス {#8-maintenance}

バッテリーに**新しい証明書を追加する**場合：

1. `crates/verum_kernel/src/canonical_battery.rs` の `canonical_battery()` に `CanonicalCert::accept(...)` または `CanonicalCert::reject(...)` エントリを追記します。将来の回帰参照のために安定したケバブケース ID を使用してください。`crates/verum_cli/src/commands/audit.rs` の `load_differential_battery()` はこの単一の情報源から直接投影されます。
2. `verum audit --differential-lean-checker` および `verum audit --differential-kernel` を実行します。更新されたバッテリーはマージ前に全会一致に到達する必要があります。

**カーネルの不一致を発見した**（すなわちゲートが失敗した）場合：

1. 最小限の失敗回帰証明書を `canonical_battery()` に追加します。
2. 誤動作しているカーネルを修正し、正規バッテリーのコメントおよびカーネル単体テストに欠陥クラスを文書化します。
3. すべてのチェッカーでその証明書が全会一致に転じたことを確認します。

## 9. 相互参照 {#9-cross-references}

- 生成されたルールスキーマの範囲と前提については、[外部証明器による検証](./external-prover-verification.md) で説明されています。
- [信頼カーネル](./trusted-kernel.md) — このゲートがその差分セカンドオピニオンの 1 層をなす TCB。
- [`verum audit` CLI サーフェス](../tooling/cli.md#kernel-soundness-band-13-gates) — 完全な監査フラグ一覧表。
