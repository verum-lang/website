---
title: "calc を使った小規模な証明の記述"
description: 代数計算のようにステップごとに読める等式証明。
locale: "ja"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/ja/docs/cookbook/calc-proofs"
---

# `calc` 証明 {#calc-proofs}

`calc` ブロックは、タクティクや補題によって正当化された一連の変形ステップを並べることで、等式や順序関係を証明します。代数の計算過程のように読むことができます。

## クイックスタート {#quick-start}

`calc` 定理ブロックで二項展開をステップごとに証明し、`fn main()` 内で具体的な整数に対して恒等式を検証します：

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a * a + 2 * a * b + b * b {
    calc {
        (a + b) * (a + b)
      == { by distributivity } (a + b) * a + (a + b) * b
      == { by distributivity } a * a + b * a + a * b + b * b
      == { by commutativity }  a * a + a * b + a * b + b * b
      == { by arithmetic }     a * a + 2 * a * b + b * b
    }
}

fn main() {
    let a = 3;
    let b = 5;
    assert_eq((a + b) * (a + b), a * a + 2 * a * b + b * b);
    print(f"calc ok: {(a + b) * (a + b)}");
}
```

### 最も単純な連鎖 {#the-simplest-chain}

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a*a + 2*a*b + b*b {
    calc {
        (a + b) * (a + b)
      == { by distributivity }   (a + b) * a + (a + b) * b
      == { by distributivity }   a*a + b*a + a*b + b*b
      == { by commutativity }    a*a + a*b + a*b + b*b
      == { by arithmetic }       a*a + 2*a*b + b*b
    }
}
```

各 `==` が 1 つのステップを表します。`{ by ... }` ブロックがその書き換えを正当化します（後置形式の `== target by justification` も記述できます）。

### 異なる関係記号の混在 {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

連鎖の中では `==`、`<=`、`<`、`>=`、`>` を（一方向の単調性を保つ範囲で）混在させることができます。連鎖によって確立される最終的な関係は、使用された中で**最も緩い**関係になります。

### 名前付き補題の利用 {#with-a-named-lemma}

```verum
pure fn rev<T>(xs: List<T>) -> List<T> {
    match xs {
        [] => [],
        [head, ..tail] => rev(tail).concat([head]),
    }
}

lemma rev_involutive<T>(xs: List<T>): rev(rev(xs)) == xs {
    proof by induction xs {
        case [] => qed
        case [head, ..tail] => {
            calc {
                rev(rev([head, ..tail]))
              == { by unfold rev }           rev(rev(tail).concat([head]))
              == { by reverse_append_lemma } [head].concat(rev(rev(tail)))
              == { by IH }                   [head].concat(tail)
              == { by unfold concat }        [head, ..tail]
            };
            qed
        }
    }
}
```

`by IH`（または `by induction_hypothesis`）は、`induction` 証明の内部で帰納法の仮定（inductive hypothesis）を参照します。

### 最初の n 項の和の証明 {#sum-of-first-n-proof}

```verum
pure fn sum_to(n: Int { self >= 0 }) -> Int {
    if n == 0 { 0 } else { sum_to(n - 1) + n }
}

lemma sum_first_n(n: Int { self >= 0 }): sum_to(n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum_to(0)
              == { by unfold sum_to } 0
              == { by arithmetic }    0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum_to(k + 1)
              == { by unfold sum_to } sum_to(k) + (k + 1)
              == { by IH }            k * (k + 1) / 2 + (k + 1)
              == { by ring }          (k + 1) * (k + 2) / 2
              == { by arithmetic }    (k + 1) * ((k + 1) + 1) / 2
            }
        }
    }
}
```

### 名前付きタクティク {#named-tactics}

`calc` ステップでよく使われる `by` による正当化は次のとおりです。

| タクティク | 用途 |
|---|---|
| `by auto` | 自動検証ラダー全体を実行する（自明・構造的・形式検証による解消） |
| `by omega` | 線形整数算術 |
| `by ring` | 環の公理による書き換え |
| `by field` | 体の公理による書き換え |
| `by simp [rules]` | 任意の補題リストを用いた単純化による書き換え |
| `by arithmetic` | 自動証明器による整数算術の解消 |
| `by unfold NAME` | `NAME` の定義を展開する（引数なしの `by definition` / `by def` も可） |
| `by distributivity`, `by commutativity`, `by associativity` | 代数法則 |
| `by precondition`, `by assumption` | スコープ内の事前条件または仮定からステップを閉じる |
| `by IH` | 帰納法の仮定（`induction` 内部；エイリアス：`by induction_hypothesis`） |
| `by <lemma_name>` | 以前に証明済みの補題を参照する（`by apply <lemma_name>` の短縮形） |

### なぜ `calc` を使うのか？ {#why-calc}

単一の `by auto` と比べたときの利点は次のとおりです。

- **可読性**: 各ステップに*なぜ*成り立つのかが明記されるため、コードレビューで有用です。
- **堅牢性**: いずれかのステップが失敗した場合、どのステップで失敗したかを正確に特定できます。
- **合成可能性**: 名前付きの補題が再利用可能な構成要素になります。
- **高速性**: 形式検証エンジンが各ステップを個別に解消するため、1 つの巨大なゴールを検証するよりも小さな局所ステップに分けたほうが高速です。

### `calc` だけでは不十分な場合 {#when-calc-isn-t-enough}

- ケース分けが必要な証明 → `proof by cases x { case ... => ... }` を使用します。
- 帰納法が必要な場合 → `proof by induction x { case ... => calc { ... } }` で包みます。
- 中間の事実が必要な場合 → `calc` ブロックの前に `have h: P by ...;` で導入します。
- パス等式や高階推論が必要な場合 → `by cubical`、構造化証明ステップ、または明示的な証明項（`proof = ...`）を組み合わせます。

### 関連項目 {#see-also}

- **[検証 → 証明](/ja/docs/verification/proofs)** — 完全なタクティク DSL。
- **[検証済みデータ構造チュートリアル](/ja/docs/tutorials/verified-data-structure)**
  — 実践におけるループ不変条件と形式検証。
