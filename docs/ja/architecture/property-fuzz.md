---
sidebar_position: 13
title: プロパティファジング
description: "カノニカルバッテリーのシード名簿に対するミューテーションベース＋生成型プロパティファジング。各反復でシードを 1 つ選び、長さ 1〜3 のミューテーション連鎖をサンプリングして適用し、デフォルトのカーネルレジストリ（Slot A / B / C）でミュータントを実行します。不一致は最小の失敗ケースへと自動縮小（シュリンク）され、ミューテーションごと・シードごと・連鎖長分布のカバレッジ計測を通じてサンプリングバイアスを観測できます。"
locale: "ja"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "3a512a5c00f4e72e"
slug: "/ja/docs/architecture/property-fuzz"
---

# プロパティファジング {#property-fuzz}

> ステータス: 基盤となる CI ゲート。リリースごとに 500 回のファズ反復を実行します。
> 不一致はトリアージ用に最小の失敗ケースへと自動縮小され、ゲート通過時には
> カバレッジ計測によってサンプリングバイアスを可視化します。

## 1. このゲートが存在する理由 {#1-why-this-gate-exists}

カノニカルな 24 証明書のバッテリーは、キュレーションされた領域（カーネル作成者がテストしようと考えた形状）を検証します。しかし、あるカーネルがキュレーション済みのすべての証明書で一致していても、キュレータが想定しなかったコーナーケースで分岐する可能性があります。アルゴリズム的に異なる 2 つのカーネルが同じ高速リジェクトパスを共有しているケースは典型的な盲点です。両者は同じ種類の不正な項に対して早期にリジェクトするため一見同じに見えますが、わずかに型付けが崩れた形状に対して微妙に異なる振る舞いをすることがあります。

**プロパティファジング**はロングテールを補完する手法です。受理パスのカノニカル証明書を**シード**として受け取り、構造的なミューテーション（反復ごとに 1〜3 個）を適用し、登録されたすべてのカーネルで各ミュータントを実行します。ここでのプロパティ不変条件は次のとおりです。

> *すべてのミュータントについて、登録されたすべてのカーネルが同一の判定（受理またはリジェクト）に到達すること。*

不一致は監査失敗のシグナルであり、カーネル実装のバグそのものを示します。500 回の反復は約 50ms で完了するため、CI コストが低く、バグ検出力の高いゲートです。

このゲートは、[`--differential-kernel`](./three-kernel-differential.md)（同じレジストリに対して*キュレーション済み*のカノニカルバッテリーを実行する）および [`--differential-lean-checker`](./differential-lean-checker.md)（言語を跨いで Rust↔Lean 間でキュレーション済みバッテリーを実行する）を補完します。

## 2. アーキテクチャ {#2-architecture}

```
        seed_certificates() (受理パスのカノニカル証明書 16 件 +
                             手書きのより深い K コンビネータシード 1 件)
                       ↓
     [反復 N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 11 種類の文法から選んだ 1〜3 個のミューテーション
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Unanimous|UnanimousReject|Disagreement }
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
     FuzzCampaignReport (判定結果 + シュリンクレポート + カバレッジ)
```

## 3. シード名簿 {#3-seed-roster}

シードセットは**カノニカルバッテリーの受理パス証明書**（登録されたすべてのカーネルが受理する 15 件の証明書）から供給されます。これにより `--differential-kernel` とシード名簿が共有されるため、どちらのゲートでのリグレッションも同一の項サーフェスを検証することになります。

これに加えて、手書きのシードが 1 件追加されています。**K コンビネータ**（型 `ΠA. ΠB. Πa. Π_. A` に対する `λA. λB. λa. λ_. a`）であり、4 重の束縛子ネストを持つため、カノニカルバッテリー内のどの証明書よりも深い構造を持ちます。これにより、浅いカノニカルシードだけでは生成できない新しい形状へミューテーション連鎖が到達する余地が生まれます。

合計は 16 個のシードです。カノニカルバッテリーに新しい受理パス証明書を追加すると、ファズのシード名簿にも自動的に追加されます。

## 4. ミューテーション文法 {#4-mutation-grammar}

11 種類のミューテーションがカーネルの重要な境界をカバーします。

| ミューテーション | 動作 | 典型的な効果 |
|----------|--------------|----------------|
| `LiftAllUniverses { delta }` | 項と型の双方に含まれるすべての `Universe(level)` に対し、`Level::Succ`/`Max` の `Concrete` 被加数を辿りながら `delta` を加算する | 通常は型付け可能性を維持する（累積性テスト） |
| `LiftTermUniversesOnly` | 項側の宇宙レベルのみを持ち上げる | 通常は破綻する — 両カーネルが同一にリジェクトしなければならない |
| `LiftClaimedTypeUniversesOnly` | 型側の宇宙レベルのみを持ち上げる | 通常は破綻する — 同上 |
| `ReplaceTermWithUniverseZero` | 項を `Universe(Concrete(0))` に置換する | 通常は破綻する |
| `ReplaceClaimedTypeWithUniverseZero` | 型を `Universe(Concrete(0))` に置換する | 通常は破綻する |
| `ReplaceTermWithFreeVariable { idx }` | 項を `Var(idx)`（空コンテキストで自由変数）に置換する | `UnboundVariable` としてリジェクトされなければならない |
| `AppToNonFunction` | 項を `App(term, Universe(0))` で包む | リジェクトされなければならない（非関数への適用） |
| `WrapTermInExtraLam { domain }` | 項を追加のラムダ抽象レイヤで包む | 通常は破綻する（項の型が変化する） |
| `SwapTermAndType` | `term` フィールドと `claimed_type` フィールドを入れ替える | 通常は破綻する |
| `PiDomainToUniverseZero` | 最上位 Pi 束縛子のドメインを `Universe(0)` に置換する | 本体の整合性が崩れることが多い |
| `LamDomainToUniverseZero` | 最上位 Lam 束縛子のドメインを `Universe(0)` に置換する | 破綻することが多い |

**ミューテーション連鎖**は、1〜3 個のミューテーションを順に適用したものです。連鎖が 3 を超えると飽和し（新しい形状を生み出さなくなり）、CI の予算を浪費します。`MAX_MUTATION_CHAIN_LEN = 3` がその定数です。

## 5. 決定性と再現性 {#5-determinism-reproducibility}

擬似乱数生成器（PRNG）は、キャンペーンの `base_seed` 定数（`0xA174_F022_5EE7_DEAD`）でシードされた xorshift64* です。カーネルの依存面を最小限に保つため、`rand` クレートには依存していません。

**同じシード → 同じミュータント列。** CI で見つかった不一致は、記録されたシードを指定してローカルで再実行することで二分探索できます。監査レポート内の `(iteration, seed_index, chain_tags)` の 3 つ組によって、失敗したミュータントが一意に特定されます。

## 6. シュリンク（最小化） {#6-shrinking}

不一致が見つかると、ハーネスは連鎖を最小の失敗ケースへと**自動的にシュリンク**します。

アルゴリズムは、不動点に達するまで繰り返す貪欲な 1 要素削除法です。各ステップで、連鎖から 1 つのミューテーションを取り除き（すべての位置を試行）、レジストリを通して再実行します。不一致を*維持する*最初の削除結果が新しい連鎖となり、これを繰り返します。どの 1 要素を削除しても不一致が維持されなくなった時点で終了します。

`MAX_MUTATION_CHAIN_LEN = 3` の場合、シュリンクあたり最大 6 回のレジストリ呼び出しで済むため、CI の実行時間予算に対するコストは無視できるほど小さくなります。

空の連鎖までシュリンクされたケースは最優先のバグクラスです。シード単体で不一致が起きているため、*ミューテーションなしの*キュレーション済み領域自体にカーネル実装の乖離が存在することを意味します。これは監査出力で明確に区別して報告されます。

## 7. カバレッジ計測 {#7-coverage-instrumentation}

すべてのキャンペーンで 3 つのカバレッジ軸が記録されます。

* **`per_mutation_hits`** — ミューテーションタグごとのヒット数。500 回の反復でヒット数が 0 のミューテーションがあれば不審です（`sample_mutation` のバグまたはタグ名変更の可能性が高い）。
* **`per_seed_hits`** — シードインデックスごとのヒット数。16 個のシードに対する 500 回の反復キャンペーンでは、各シードが約 31 回ヒットするはずです（ラウンドロビンスケジューリング）。
* **`chain_length_distribution`** — 観測された連鎖長のヒストグラム。インデックス `i` は連鎖長 `i+1` であった反復の回数を保持します。分布は `1..=MAX_MUTATION_CHAIN_LEN` にわたって概ね一様であるべきです。

この情報はゲートが**パスしたとき**にプレーン形式の出力へ表示され、サンプリングバイアスがカーネルのバグを隠してしまう前に検知できるようにします。

## 8. このゲートが捕捉するよう設計された欠陥 {#8-defects-this-gate-is-designed-to-catch}

`--differential-kernel`（キュレーション済みバッテリー）では捕捉できないものの、このゲートが捕捉するバグのクラスは次のとおりです。

* **一方のカーネルにおける誤った de Bruijn シフト** — 自己完結的には整合していても、クロージャベースのカーネルとは一致しないシフト。宇宙レベルを深く持ち上げるミューテーション連鎖がシフトのカスケードを検証します。
* **宇宙算術における 1 ずれ（Off-by-one）** — `LiftAllUniverses` を先頭に含むすべての連鎖が宇宙階層（universe ladder）を検査します。
* **η 同値性の乖離** — `WrapTermInExtraLam` は η-リデックス形状を生成します。η 同値性を欠くカーネルはここで分岐します。
* **シャドウイングされた束縛子での代入による変数捕捉** — 連鎖的なドメイン書き換え（`PiDomainToUniverseZero` の後に `WrapTermInExtraLam`）がシャドウイングパターンを構築します。

## 9. ローカルでの実行 {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# JSON 出力（詳細な不一致情報＋カバレッジマトリックス）。
verum audit --differential-kernel-fuzz --format json
```

出力（抜粋 — ゲート通過時）:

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

`verum audit --bundle` の一部です。外部依存はなく、完全に Rust のインプロセスで動作します。

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. メンテナンス {#11-maintenance}

**シードの追加**: カノニカルバッテリーに受理パス証明書を追記します。ファズのシード名簿が自動的に取り込みます。

**ミューテーションの追加**:

1. differential-fuzz モジュールの `Mutation` 列挙型にバリアントを追加する。
2. その `apply_mutation` アームを実装する。
3. そのバリアントの安定した診断タグを拡張する。
4. そのバリアントを抽選するように `sample_mutation` を拡張する。
5. `verum audit --differential-kernel-fuzz` を実行し、新しいタグがカバレッジマトリックスに非ゼロのヒット数で現れることを確認する。

**不一致のトリアージ**:

1. 監査レポートから不一致の詳細とシュリンクされた最小連鎖を読み取る。
2. 最小連鎖を `seed_certificates()[seed_index]` に適用してミュータントを再構成する。
3. 不一致を起こしたカーネルを個別にステップ実行する — 型付け規則（`docs/research/proof-tree-formalization.md`）に従って誤った判定を出しているカーネル側にバグがある。
4. バグが再び静かに再発しないよう、最小ミュータントを再現したリグレッション証明書をカノニカルバッテリーに追加する。

## 12. 相互参照 {#12-cross-references}

- [信頼カーネル](./trusted-kernel.md) — Slot A。
- [3 カーネル差分検証](./three-kernel-differential.md) — キュレーション済みバッテリーを用いる姉妹ゲート（同一レジストリ、異なる入力分布）。
- [Lean チェッカー差分検証](./differential-lean-checker.md) — 言語横断の補完ゲート。
- [`verum audit` CLI サーフェス](../tooling/cli.md#kernel-soundness-band-13-gates) — 監査フラグの全一覧表。
