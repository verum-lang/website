---
sidebar_position: 13
title: "プロパティファジング"
description: "正規バッテリーのシードロスターを対象とした変異ベース + 生成型プロパティファジング。各反復でシードを選択し、1〜3 要素の変異チェーンをサンプリングして適用し、得られたミュータントをデフォルトのカーネルレジストリ（Slot A / B / C）で実行します。判定の不一致は最小の失敗ケースへと自動的に縮小（シュリンク）され、サンプリングバイアスは変異別・シード別・チェーン長分布のカバレッジ計装によって観測可能です。"
locale: "ja"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/ja/docs/architecture/property-fuzz"
---

# プロパティファジング {#property-fuzz}

> ステータス: 重要な CI ゲートです。リリースのたびに 500 回のファジング反復を実行します。判定の不一致はトリアージ用に最小の失敗ケースへと自動縮小され、ゲート通過時にはカバレッジ計装によってサンプリングバイアスを可視化します。

## クイックスタート {#quick-start}

Verum のプロパティテストおよびファジングの不変条件を代表する、決定論的な代数的対合プロパティ（`reverse(reverse(xs)) == xs`）を実行します。

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. このゲートが存在する理由 {#1-why-this-gate-exists}

24 個の証明書からなる正規バッテリーは、厳選されたサーフェス — カーネル作成者がテストを想定した形状 — を検証します。しかしカーネルは、厳選されたすべての証明書で一致しながらも、キュレータが想定しなかったコーナーケースで分岐することがあります。異なるアルゴリズムを持つ 2 つのカーネルが高速拒否パスを共有しているケースは典型的な盲点です。両者とも同じ種類の不正な項に対して早期に拒否するため一見同一に見えますが、ほぼ正しく型付けされた形状（near-well-typed shapes）においては微妙に異なる挙動を示すことがあります。

**プロパティファジング**はロングテールを補完する手法です。受理パスを通る正規証明書を**シード**として受け取り、構造的変異（1 反復あたり 1〜3 回）を適用し、各ミュータントを登録済みのすべてのカーネルで実行します。プロパティ不変条件は次のとおりです。

> *すべてのミュータントについて、登録されているすべてのカーネルが同じ判定（受理または拒否）に到達すること。*

判定の不一致（Disagreement）は監査失敗のシグナルであり、カーネル実装のバグはまさにそのようなケースとして現れます。500 回の反復はすべて外部依存なしの純粋なインプロセスで実行されるため、CI 上で軽量に動作します。

このゲートは、[`--differential-kernel`](./three-kernel-differential.md)（同じレジストリに対して*厳選された*正規バッテリーを実行する）および [`--differential-lean-checker`](./differential-lean-checker.md)（厳選されたバッテリーを Rust↔Lean の言語間で実行する）を補完します。

## 2. アーキテクチャ {#2-architecture}

```
        seed_certificates() (15 個の受理パス正規証明書 +
                             1 個の手作り K コンビネータ深層シード = 計 16 シード)
                       ↓
     [反復 N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 11 種の文法から 1〜3 個の変異を選択
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (verdicts + shrink reports + coverage)
```

## 3. シードロスター {#3-seed-roster}

シード集合は**正規バッテリーの受理パス証明書** — 登録済みのすべてのカーネルが受理する 15 個の証明書 — から取得されます。これによりシードロスターは `--differential-kernel` と共有され、どちらのゲートにおける回帰も同一の項サーフェスを検証することになります。

さらに 1 つの手作りシード — **K コンビネータ**（型 `ΠA. ΠB. Πa. Π_. A` を持つ `λA. λB. λa. λ_. a`） — が追加されています。これは正規バッテリー内のどの証明書よりも深い 4 重の束縛子ネストを持ちます。これにより、浅い正規シードだけでは生成できない新しい形状へと変異チェーンが到達する余地が生まれます。

合計は 16 シードです。正規バッテリーに新しい受理パス証明書を追加すると、ファジングのシードロスターにも自動的に追加されます。

## 4. 変異文法 {#4-mutation-grammar}

11 種類の変異がカーネルの重要な境界を網羅します。

| 変異 | 動作内容 | 典型的な効果 |
|------|----------|--------------|
| `LiftAllUniverses { delta }` | 項と型の**両方**にあるすべての `Universe(level)` に `delta` を加算する（`Level::Succ`/`Max` の `Concrete` 加数も走査） | 通常は型付け可能性を維持する（累積性テスト） |
| `LiftTermUniversesOnly { delta }` | 項側の宇宙レベルのみを持ち上げる | 通常は破綻する — 両カーネルとも同一に拒否しなければならない |
| `LiftClaimedTypeUniversesOnly { delta }` | 型側の宇宙レベルのみを持ち上げる | 通常は破綻する — 同上 |
| `ReplaceTermWithUniverseZero` | 項を `Universe(Concrete(0))` に置換する | 通常は破綻する |
| `ReplaceClaimedTypeWithUniverseZero` | 型を `Universe(Concrete(0))` に置換する | 通常は破綻する |
| `ReplaceTermWithFreeVariable { idx }` | 項を `Var(idx)`（空コンテキストで自由変数）に置換する | `UnboundVariable` として拒否しなければならない |
| `AppToNonFunction` | 項を `App(term, Universe(0))` でラップする | 拒否しなければならない（非関数への適用） |
| `WrapTermInExtraLam { domain }` | 項を追加のラムダ抽象層でラップする | 通常は破綻する（項の型が変化する） |
| `SwapTermAndType` | `term` フィールドと `claimed_type` フィールドを入れ替える | 通常は破綻する |
| `PiDomainToUniverseZero` | 最上位 Pi 束縛子の定義域を `Universe(0)` に置換する | 本体の整合性を破ることが多い |
| `LamDomainToUniverseZero` | 最上位 Lam 束縛子の定義域を `Universe(0)` に置換する | 破綻することが多い |

**変異チェーン**は 1〜3 個の変異を順番に適用したものです。長さが 3 を超えるチェーンは飽和し（変異が新しい形状を生み出さなくなり）、CI の実行予算を浪費します。`MAX_MUTATION_CHAIN_LEN = 3` がこの定数です。

## 5. 決定性と再現性 {#5-determinism-reproducibility}

擬似乱数生成器（PRNG）にはキャンペーンの `base_seed` 定数（`0xA174_F022_5EE7_DEAD`）でシードされた xorshift64* を使用しています。`rand` クレートへの依存はなく、カーネルの依存表面を最小限に保っています。

**同じシードからは常に同じミュータント列が生成されます。** CI で見つかった不一致は、記録されたシードを使ってローカルで再実行することで二分探索（バイセクト）でき、監査レポート内の `(iteration, seed_index, chain_tags)` の 3 つ組が失敗したミュータントを一意に特定します。

## 6. シュリンク（縮小） {#6-shrinking}

不一致が見つかった場合、ハーネスは変異チェーンを最小の失敗ケースへと**自動的に縮小**します。

アルゴリズムは貪欲な 1 要素削除を不動点に達するまで繰り返す方式です。各ステップでチェーンから 1 つの変異を削除し（全位置を試行）、レジストリを通して再実行します。不一致を*維持する*最初の削除を新たなチェーンとして採用し、これを反復します。単一要素を削除しても不一致が維持されなくなった時点で終了します。

`MAX_MUTATION_CHAIN_LEN = 3` の場合、1 回のシュリンクにかかるレジストリ呼び出しは最大 6 回であり、CI 実行時間の予算に対して無視できるコストです。

空チェーンにまでシュリンクされた場合は最優先度のバグクラスです。シード単体で不一致が起きていることを意味し、*変異を加えていない*厳選サーフェス上にカーネル実装の乖離が存在することを示します。これは監査出力で明確に区別して報告されます。

## 7. カバレッジ計装 {#7-coverage-instrumentation}

すべてのキャンペーンで 3 つのカバレッジ軸が記録されます。

* **`per_mutation_hits`** — 変異タグごとのヒット数。500 回の反復でヒット数がゼロの変異は異常の兆候です（`sample_mutation` のバグまたはタグ名の変更が疑われます）。
* **`per_seed_hits`** — シードインデックスごとのヒット数。16 シードに対する 500 回の反復キャンペーンでは、各シードが約 31 回ヒットするはずです（ラウンドロビン・スケジューリング）。
* **`chain_length_distribution`** — 観測されたチェーン長のヒストグラム。インデックス `i` は長さ `i+1` のチェーンを持った反復回数を保持します。分布は `1..=MAX_MUTATION_CHAIN_LEN` にわたっておおむね一様になるはずです。

これらはゲートが**通過**した際にプレーン形式の出力へ表示され、サンプリングバイアスがカーネルのバグを隠してしまう前に検知できるようにします。

## 8. このゲートが検出するよう設計された欠陥 {#8-defects-this-gate-is-designed-to-catch}

`--differential-kernel`（厳選バッテリー）では検出できず、このゲートが捕捉するバグのクラスは次のとおりです。

* **一方のカーネルにおける de Bruijn シフトの誤り** — 自己整合的ではあるがクロージャベースのカーネルとは食い違うシフト。宇宙レベルを深く持ち上げる変異チェーンがシフトの連鎖を検査します。
* **宇宙算術の 1 ズレ（off-by-one）** — `LiftAllUniverses` を先頭とするすべてのチェーンが宇宙階層の境界を探ります。
* **η 同値の乖離** — `WrapTermInExtraLam` は η 基（η-redex）の形状を生成するため、η 同値を欠くカーネルはここで分岐します。
* **シャドウイングされた束縛子に対する代入キャプチャ** — 定義域書き換えの連鎖（`PiDomainToUniverseZero` の後に `WrapTermInExtraLam`）がシャドウイングのパターンを構築します。

## 9. ローカルでの実行 {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# JSON 出力（不一致の詳細とカバレッジマトリクス全体を含む）
verum audit --differential-kernel-fuzz --format json
```

出力例（ゲート通過時の抜粋）：

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. CI への組み込み {#10-wiring-in-ci}

`verum audit --bundle` の一部として組み込まれています。外部依存はなく、完全にインプロセス Rust で完結します。

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. メンテナンス {#11-maintenance}

**シードの追加:** 正規バッテリーに受理パス証明書を追記します。ファジングのシードロスターが自動的に取り込みます。

**変異の追加:**

1. differential-fuzz モジュール内の `Mutation` enum にバリアントを追加します。
2. 対応する `apply_mutation` アームを実装します。
3. そのバリアントの安定な診断タグを拡張します。
4. `sample_mutation` を拡張してその変異が選ばれるようにします。
5. `verum audit --differential-kernel-fuzz` を実行し、新しいタグがカバレッジマトリクスに非ゼロのヒット数で現れることを確認します。

**不一致のトリアージ:**

1. 監査レポートから不一致の詳細と縮小された最小チェーンを読み取ります。
2. `seed_certificates()[seed_index]` に最小チェーンを適用してミュータントを再構成します。
3. 不一致となったカーネルを個別にステップ実行します — `crates/verum_kernel/src/proof_tree.rs` および `crates/verum_proof/src/proof_checker.rs` の型付け規則に照らして誤った判定を出しているカーネルがバグの原因です。
4. バグが静かに再発しないよう、最小ミュータントを再現した回帰証明書を正規バッテリーに追加します。

## 12. 相互参照 {#12-cross-references}

- [信頼カーネル](./trusted-kernel.md) — Slot A。
- [3 カーネル差分検査](./three-kernel-differential.md) — 厳選バッテリー側の姉妹ゲート（同じレジストリ、異なる入力分布）。
- [Lean 差分チェッカ](./differential-lean-checker.md) — 言語間（cross-language）の補完ゲート。
- [`verum audit` CLI サーフェス](../tooling/cli.md#kernel-soundness-band-13-gates) — 監査フラグの全一覧表。
