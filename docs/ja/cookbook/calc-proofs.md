---
title: "`calc` を使った小規模な証明の記述"
description: 代数計算のようにステップごとに読める等式証明。
locale: "ja"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "8cdd6a1e121817b9"
slug: "/ja/docs/cookbook/calc-proofs"
---

# `calc` 証明 {#calc-proofs}

`calc` ブロックは、タクティクや補題によって正当化された一連の変形ステップを並べることで等式を証明します。代数の計算過程のように読むことができます。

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

各 `==` が 1 つのステップを表し、`{ by … }` がその書き換えを正当化します。

### 異なる関係記号の混在 {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by refinement_bound } 10 + 1
      == { by arithmetic }       11
    }
}
```

連鎖の中では `==`、`<=`、`<`、`>=`、`>` を（一方向の単調性を保つ範囲で）混在させることができます。最終的な関係は、連鎖の中で**最も緩い**関係になります。

### 名前付き補題の利用 {#with-a-named-lemma}

```verum
lemma reverse_reverse<T>(xs: List<T>): xs.reversed().reversed() == xs {
    proof by induction xs {
        case []            => qed
        case [head, ..tail] => {
            calc {
                [head, ..tail].reversed().reversed()
              == { by unfold reversed }        (tail.reversed().concat([head])).reversed()
              == { by reverse_append_lemma} [head].concat(tail.reversed().reversed())
              == { by ih }                  [head].concat(tail)
              == { by unfold concat }          [head, ..tail]
            };
            qed
        }
    }
}
```

`by ih` は帰納法の仮定（inductive hypothesis）を参照します。これは `induction` の内部でのみ利用できます。

### 最初の n 項の和の証明 {#sum-of-first-n-proof}

```verum
lemma sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum(0..=0)
              == { by unfold sum }    0
              == { by arithmetic } 0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum }    sum(0..=k) + (k+1)
              == { by ih }         k*(k+1)/2 + (k+1)
              == { by ring }       (k+1)*(k+2)/2
              == { by arithmetic } (k+1) * ((k+1) + 1) / 2
            }
        }
    }
}
```

### 名前付きタクティク {#named-tactics}

よく使われる `by` タクティクは次のとおりです。

| タクティク | 用途 |
|---|---|
| `by auto` | SMT およびその他すべての手段を試行する |
| `by omega` | 線形整数算術 |
| `by ring` | 環の公理による書き換え |
| `by simp [rules]` | 単純化規則による書き換え |
| `by arithmetic` | `omega + ring` のエイリアス |
| `by def NAME` | `NAME` の定義を展開する |
| `by distributivity`, `by commutativity`, `by associativity` | 代数法則 |
| `by ih` | 帰納法の仮定（`induction` 内部） |
| `by <lemma_name>` | 以前に証明済みの補題を参照する |

### なぜ `calc` を使うのか？ {#why-calc}

単一の `by auto` と比べたときの利点は次のとおりです。

- **可読性**: 各ステップに*なぜ*成り立つのかが明記されるため、コードレビューで有用です。
- **堅牢性**: いずれかのステップが失敗した場合、どこで失敗したかを正確に特定できます。
- **合成可能性**: 名前付きの補題が再利用可能な構成要素になります。
- **高速性**: SMT が各ステップを個別に解くため、1 つの巨大なゴールを解くよりも小さなステップに分けたほうが高速です。

### `calc` だけでは不十分な場合 {#when-calc-isn-t-enough}

- ケース分けが必要な証明 → 証明ブロック内で対象式に対して `match` を使用します。
- 帰納法が必要な場合 → `by induction x { case ... => calc { ... } }` で包みます。
- 関数の外延性を使う場合 → `by ext; calc { ... }` を使用します。
- 高階推論が必要な場合 → 明示的な証明項へフォールバックします。

### 関連項目 {#see-also}

- **[検証 → 証明](/ja/docs/verification/proofs)** — 完全なタクティク DSL。
- **[検証済みデータ構造チュートリアル](/ja/docs/tutorials/verified-data-structure)**
  — 実践におけるループ不変条件と SMT 検証。
