---
title: "既存関数への `@verify(formal)` の追加"
description: 通常の関数を検証ラダーの上位段階へ引き上げる手順を解説します。
locale: "ja"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "5294c8969cfbc4c4"
slug: "/ja/docs/cookbook/adding-verification"
---

# `@verify(formal)` の追加 {#adding-verify-formal}

既存のコードには、すでに `@verify(static)`（データフロー解析 + CBGR（ケイパビリティ付き世代参照）+ 基本的な篩型検査）が適用されています。ここでは、1 つの関数を SMT 検証の段階へ引き上げる方法を説明します。

### 出発点 {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### ステップ 1 — 引数間の不変条件を明示する {#step-1-state-the-cross-parameter-invariant}

`clamp` が意味を持つためには `hi >= lo` が必要です。これを型で表現します。

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

これにより、`hi >= lo` を証明できない呼び出し元はコンパイルエラーになります。

### ステップ 2 — 事後条件を追加する {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### ステップ 3 — SMT を有効にする {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

ビルドを実行します。

```
[verify] clamp   ✓ (formal/smt-backend, 6 ms)
```

これで完了です。ケイパビリティルーターが SMT レイヤーへディスパッチし、すべての分岐にわたって事後条件が証明されました。

### ループを上位段階へ引き上げる — ループ不変条件の追加 {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

必要な要素は次の 3 つです。

- **`invariant`** は、ループ開始時および各反復の終了後に成り立ちます。
- **`decreases`** は各反復で厳密に減少し、停止性を証明します。
- 不変条件とループ終了条件 `!(i < n)` の組み合わせから事後条件が導かれます。

### ポートフォリオ検証への引き上げ {#graduating-to-portfolio}

コードの中で特に重要な 1% の部分には次のように指定します。

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

複数のソルバアダプターを並列実行し、結果が一致することを確認します。この関数単体でのコンパイルコストは約 2 倍になります。結果が不一致の場合は、詳細な診断情報とともに CI が失敗します。

### SMT が失敗した場合 {#when-smt-fails}

よくある失敗パターンと対処法は次のとおりです。

**"Timed out after 5000 ms"**: 非有界な限量子、強い非線形性、またはソルバが分解できない述語が原因です。

- 中間アサーション `assert(helper_lemma());` を追加して、証明を分割します。
- 複雑な述語を名前付きの反映（reflected）関数に切り出し、ソルバが再利用できるようにします。
- `@verify(thorough)` に引き上げます — 利用可能なソルバアダプターとタクティクベースの証明探索を並列で競合実行します。非線形算術や文字列など得意分野がアダプターごとに異なるため、競合実行によって難解なゴールが解けることがよくあります。
- 限量子に境界を設けます: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`。

**"Counter-example: …"**: ソルバが契約に違反する入力を発見しました。

- 反例を注意深く確認してください — コードではなく契約のほうが誤っている場合もあります。
- あるいは、想定していなかったケースでコードが誤っている可能性もあります。

**"Cannot prove termination"**: `decreases` が欠けているか、指定が誤っています。

- 整礎な測度（well-founded measure）であれば何でも使えます: `n - i`、`xs.len()`、辞書式順序のペア `(xs.len(), ys.len())` など。
- 特殊な再帰には、`decreases measure_fn(&inputs)` を指定してください。

### ワークフローのヒント {#workflow-tip}

最初は厳格に始め、必要に応じて緩めます。

```
@verify(runtime)      →   プロトタイプ向け。アサーションのみ
@verify(static)       →   デフォルト。追加コストなし
@verify(formal)          →   不変条件を注釈し、SMT レイヤーで証明
@verify(thorough)    →   安全性が極めて重要な箇所向け。複数アダプター
@verify(certified)    →   カーネル級。証明項が必須
```

コードが成熟するにつれて、リストの下位レベルへと段階的に移行してください。

### 関連項目 {#see-also}

- **[段階的検証](/ja/docs/verification/gradual-verification)**
- **[SMT ルーティング](/ja/docs/verification/smt-routing)** — ソルバアダプターの選択方法。
- **[検証済みデータ構造チュートリアル](/ja/docs/tutorials/verified-data-structure)**
  — ループ不変条件を用いた実践的なウォークスルー。
