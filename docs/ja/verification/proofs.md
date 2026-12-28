---
sidebar_position: 5
title: 証明
description: "Verum ドキュメント: 証明。"
locale: "ja"
canonicalId: "verification/proofs"
canonicalSha256: "128bea48336a40f6"
slug: "/ja/docs/verification/proofs"
---

# 証明 {#proofs}

理論が決定不能である、量化子構造が難しい、あるいは不変条件に帰納法が必要であるといった理由で SMT が証明義務を解消できない場合、**証明項（proof term）** を記述します。

Verum の証明 DSL は Coq のタクティクと Lean の項モード証明に着想を得ていますが、言語に直接統合されています。

## クイックスタート {#quick-start}

実行可能な `fn main()` と同じファイル内で、`theorem` を宣言して `proof by auto` で証明します。

```verum
theorem zero_left(n: Int): 0 + n == n {
    proof by auto
}

fn main() {
    let n = 42;
    assert_eq(0 + n, n);
    print(f"proofs ok: {0 + n}");
}
```

## 定理・補題・公理 {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — さらなる検証で使用される名前付きの証明。
- **`lemma`** — ローカルな補助証明（`theorem` と同じだが、可視性が低い）。
- **`axiom`** — 未検査の表明。必要最小限に抑えて使用します。
- **`corollary`** — 「X から従う」ことを表す糖衣構文。

## タクティクの選択 {#choosing-a-tactic}

| ゴールの形状 | 推奨タクティク | 使用例 |
|---|---|---|
| 線形整数算術・不等式 | `omega` | `a <= b => 2 * a <= 2 * b`、配列境界 |
| 環・多項式の等式 | `ring` | `a * (b + c) == a * b + a * c` |
| 代数的・定義的簡約 | `simp` / `unfold` | 純粋なヘルパー定義の展開 |
| リスト、木、自然数に対する構造的帰納法 | `induction x { ... }` | `reverse_reverse`、長さの保存 |
| 段階的な等式推論 | `calc { a == { by ... } b }` | 可読性の高い多段階の代数的導出 |
| 一般的な一階述語論理・混合理論 | `auto` / `smt` | 不等式、配列、補題の組み合わせ |
| 到達不能な分岐の反駁 | `contradiction` | 到達不能な `match` アームの解消 |

## タクティク {#tactics}

文法の `tactic_name` 生成規則には以下の名前が列挙されています。

### 決定手続き {#decision-procedures}

| タクティク | 役割 |
|---|---|
| `auto`    | SMT と一般的な決定手続きを試行する |
| `smt`     | ケイパビリティルーターに直接ディスパッチする |
| `simp`    | 簡約書換えを行う |
| `ring`    | 環公理による書換え（算術向け） |
| `field`   | 体公理による書換え |
| `omega`   | 線形整数・有理数算術 |
| `blast`   | 積極的な合同閉包と書換え |
| `trivial` | 反射律または即座の判定によって解消する |

### 証明構造 {#proof-structure}

| タクティク | 役割 |
|---|---|
| `assumption`    | スコープ内の仮説からゴールを閉じる |
| `contradiction` | 仮説集合から偽を導く |
| `induction x`   | `x` に対する構造的帰納法 |
| `cases x`       | `x` に対する場合分け |
| `rewrite lemma` / `rewrite < lemma` | 補題を用いて書き換える（任意の `<` で方向を反転；任意の `at h` で特定の仮定を対象化；`rw` は省略形） |
| `unfold name`   | 定義を展開する |
| `apply lemma`   | 名前付き補題を適用する |
| `exact term`    | 指定した項でゴールを閉じる |
| `intro` / `intros` | 仮説を導入する |

### Cubical / HoTT 固有 {#cubical-hott-specific}

| タクティク | 役割 |
|---|---|
| `cubical`         | cubical 正規化器へルーティングする |
| `category_simp`   | 圏論的書換えを行う |
| `category_law`    | ゴールに対して圏の法則を自動的に適用する（`category_law<C>()`、法則名引数なし） |
| `descent_check`   | 降下（descent）型の性質を検証する |

### コンビネータ {#combinators}

```
try { T } [else { T' }]      // T を試行し、失敗時は T' にフォールバックする
repeat { T }                 // T を不動点まで適用する（回数制限付きの repeat(n) は EBNF で予約済み）
first { T1; T2; ... }        // 候補を順に試行し、最初に成功した時点で停止する
all_goals { T }              // 残りのすべてのゴールに T を適用する
focus { T }                  // フォーカスされたゴールに T を適用する（focus(n) は EBNF で予約済み）
```

### 構造化証明キーワード {#structured-proof-keywords}

```
have   h : T by ...          // 証明付きでローカルな仮定を導入する
show   goal                  // 証明対象を明示する
suffices T by ...            // T を示すことに帰着させる
obtain (a, b) from ex        // 存在量化を分解する
qed                          // 現在のゴールを閉じる（終端）
```

ユーザー定義タクティクは `tactic` 宣言キーワードを通じてこのセットを拡張できます（下記の**タクティクの拡張性**を参照）。

## `calc` — 等式推論 {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## 機械検査 {#machine-checking}

手書きされたもの、タクティクが生成したもの、あるいは SMT 証明書から生成されたものの別を問わず、すべての証明項は LCF スタイルの信頼カーネルである **`verum_kernel`** に到達します。カーネルは各 `CoreTerm` コンストラクタ — Var / Universe / Pi / Lam / App / Sigma / Pair / Fst / Snd / PathTy / Refl / PathOver / HComp / Transport / Glue / Refine / Quotient / QuotIntro / QuotElim / Inductive / Elim / Axiom に加え、Diakrisis の ε/α + 様相 + 密着（∫ ⊣ ♭ ⊣ ♯）演算子 — に対応する型付け規則を用いて、宣言された型に対して証明項を再検査します。完全な規則分類では 38 個の名前付きカーネル規則（`proof_tree.rs::full_list()` 内の `KernelRule`）が列挙されています。完全な一覧と正確な強制境界は[信頼カーネル](/ja/docs/architecture/trusted-kernel)を参照してください（名前付き `HComp` と `Glue` は現在 `UnsupportedCubical` を返し、`replay_smt_cert` は検証済みの規則単位再構築が利用可能になるまで証明書エンベロープと義務ハッシュを検証したうえで `Err(KernelError.UnsupportedSmtCertificate)` を返します — SMT 証明書はカーネル内で信頼もリプレイもされません）。ポータブルな閉証明リプレイ（`verum-native/1` およびオプトインの `verum-native-funext/1`）は `verum_proof` の代入＋NbE 二重チェッカで実行され、厳密なトップレベル定理（`law(j)` で具体化されるメタ専用ランク 2 依存法則仮定 `fn<i: meta X>() -> E(...)` を含む）は `verum_source_proof` を通じてエラボレートされます。

これが、タクティクが Verum の信頼計算基盤（TCB）の*外側*に位置する理由です。バグのあるタクティクは、証明項の構築に失敗するか、カーネルが拒否する不正な型付きの項を構築するかのいずれかであり、偽の定理をゲートに通すことはできません。

`@verify(certified)` はさらに、直交する検証手法による交差検証（`verum_smt::portfolio_executor` 内の `solve_cross_validate` 経由）とカーネル形成チェックを実行します。閉じたネイティブ証明証明書は `verum check-proof` で再検査される `.vproof` / `verum-native/1` 形式を使用します。なお、`verum export` は `typed-ir` と `owl2-fs` をサポートしており、外部証明支援系形式（Lean、Coq、Agda、Dedukti、Metamath）はファイルを書き出す前に終了コード `106` で拒否します — [証明のエクスポート](./proof-export.md)を参照してください。完全な規則セットについては **[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel)** を、仮定された結果がコーパス全体でどのように監査されるかについては **[フレームワーク公理](/ja/docs/verification/framework-axioms)** を参照してください。

## 証明付きバイトコード {#proof-carrying-bytecode}

Verum の VBC（Verum バイトコード）形式では、必要に応じてバイトコードと並べて証明証明書を埋め込むことができます（`verum_smt::proof_carrying_code` 経由）。モジュールの利用者は次のことができます。

- （コンパイラを再実行せずに）独立して証明を検証する。
- 証明書を信頼して検証をスキップする。
- 証明書が無効な場合はモジュールを拒否する。

これにより、利用者がオフラインで証明を監査できる検証済みライブラリの配布が可能になります。

## ボトムアップでの証明構築 {#building-a-proof-bottom-up}

1. `by auto` から始めて、SMT でどこまで解けるかを確認します。
2. 失敗した場合は反例を調べます。
3. 問題を分解する補題（`have h: T by ...`）を導入します。
4. 必要に応じて帰納法を適用します。
5. `qed` に到達します。

熟練ユーザーの典型的なワークフローでは、証明義務の 60% は `by auto`、30% は `by induction X; auto`、残りの 10% で本格的な作業が必要になります。

## 頻出パターン {#common-patterns}

### リストに対する構造的帰納法 {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### 直和型に対する場合分け {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### 背理法 {#contradiction}

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... len() の定義から矛盾を導く
        qed
    }
}
```

## タクティクの拡張性 {#tactic-extensibility}

ユーザーは `tactic` 宣言キーワード（`grammar/verum.ebnf` の `tactic_decl`）を用いて、再利用可能なカスタムタクティクを定義できます。なお、`proof by custom_tactic()` からカスタムの名前付きタクティクへの直接的な証明探索ディスパッチは、まだ `verum verify` に接続されていません（[タクティク DSL](./tactic-dsl.md) を参照）：

```verum
tactic ring_then_smt() {
    first {
        ring;
        simp;
        smt
    }
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_then_smt()
}
```

パラメータ化タクティク、コンビネータ代数、メタプログラミングプリミティブ、および標準タクティクライブラリ（`core.proof.tactics`）については、**[タクティク DSL](./tactic-dsl.md)** を参照してください。

## 関連項目 {#see-also}

- **[段階的検証](/ja/docs/verification/gradual-verification)**
  — いつ証明を用いるべきか。2 層の戦略ディスパッチ。
- **[Cubical & HoTT](/ja/docs/verification/cubical-hott)** — パス型のための証明技法。
- **[フレームワーク公理](/ja/docs/verification/framework-axioms)** —
  明示的な出典を伴って外部の結果（Lurie HTT、Connes、Petz など）を公理として仮定し、証明本体内で `apply` によって利用する方法。
- **[アーキテクチャ → SMT 統合](/ja/docs/architecture/smt-integration)**
  — タクティクがソルバーを呼び出す仕組み。
- **[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel)**
  — タクティクが出力したすべての証明項を再検証する LCF チェックループ。カーネルの検査が唯一のゲートであるため、22 個の文法タクティクはすべて TCB の外側に位置します。
