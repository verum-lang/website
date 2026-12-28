---
title: "既存関数への @verify(formal) の追加"
description: 通常の関数を検証ラダーの上位段階へ引き上げる手順を解説します。
locale: "ja"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/ja/docs/cookbook/adding-verification"
---

# `@verify(formal)` の追加 {#adding-verify-formal}

既存のコードには、すでに `@verify(static)`（データフロー解析 + CBGR（ケイパビリティ付き世代参照）+ 基本的な篩型検査）が適用されています。ここでは、1 つの関数を SMT 検証の段階へ引き上げる方法を説明します。

## クイックスタート {#quick-start}

`clamp` ヘルパー関数に引数の篩型（`hi: Int { self >= lo }`）と事後条件節（`where ensures ...`）を追加し、`@verify(formal)` へ引き上げます：

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## 検証レベルとループ節 {#verification-levels-summary}

| アノテーション / 節 | 検査内容 | 典型的なコスト | 使いどころ |
|---|---|---|---|
| `@verify(runtime)` | 実行時アサーションのみを出力（SMT 呼び出しなし） | コンパイル 0 ms | 初期プロトタイピングと動的境界 |
| `@verify(static)` | データフロー、CBGR、構造的型チェック | &lt; 1 ms | 日常的な関数（デフォルトの高速パス） |
| `@verify(fast)` | 短いタイムアウト付きのケイパビリティルーティング SMT（unknown はブロックしない） | 約 1–10 ms | フィードバックを得ながらの高速な反復編集 |
| `@verify(formal)` | `requires`、`ensures`、および篩型の完全な SMT 証明 | 約 5–100 ms | 本番環境の不変条件とビジネスロジック |
| `@verify(thorough)` / `reliable` / `certified` | ポートフォリオ競合、クロスソルバー合意、およびカーネル検査済み証明書 | 50 ms – 数秒 | セキュリティ上重要なパーサー、暗号処理、アロケータ |
| `invariant <pred>` / `decreases <expr>` | ループの帰納的不変条件 + 厳密な停止性尺度 | `@verify(formal)` 以上と併せて証明 | 形式検証された関数内のすべてのループ |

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

ビルドと検証を実行します。

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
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

### thorough およびクロスソルバー検証への引き上げ {#graduating-to-thorough-and-cross-solver-verification}

コードの中で特に重要な 1% の部分には、`@verify(formal)` からさらに段階を引き上げます。

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** は完全な SMT 検証に、より深いループおよび型不変条件の検査を組み合わせます。
- **`@verify(reliable)`** は複数のソルバアダプターにわたって証明義務を検査し、一致することを要求します。不一致の場合は診断情報とともに検証が失敗します。

### SMT が失敗した場合 {#when-smt-fails}

よくある失敗パターンと対処法は次のとおりです。

**"Timeout after 10000ms (limit 10000ms)"**（デフォルトのタイムアウトは `10_000` ms）: 非有界な限量子、強い非線形性、またはソルバが分解できない述語が原因です。

- 中間アサーション `assert(helper_lemma());` を追加して、証明を分割します。
- 複雑な述語を名前付きの反映（reflected）関数に切り出し、ソルバが再利用できるようにします。
- `@verify(thorough)`（形式検証 + 完全な不変条件検査）または `@verify(reliable)`（クロスソルバー合意）に引き上げるか、`@verify(proof)` を介して明示的な `lemma` ヒントとタクティク証明を与えます。
- 限量子に境界を設けます: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`。

**"Counter-example: …"**: ソルバが契約に違反する入力を発見しました。

- 反例を注意深く確認してください — コードではなく契約のほうが誤っている場合もあります。
- あるいは、想定していなかったケースでコードが誤っている可能性もあります。

**"Cannot prove termination"**: `decreases` が欠けているか、指定が誤っています。

- 整礎な測度（well-founded measure）であれば何でも使えます: `n - i`、`xs.len()`、またはカンマ区切りの辞書式順序の測度（`decreases xs.len(), ys.len()`）。
- 特殊な再帰には、`decreases measure_fn(&inputs)` を指定してください。

### ワークフローのヒント {#workflow-tip}

最初は厳格に始め、必要に応じて緩めます。

```
@verify(runtime)      →   プロトタイプ向け。実行時アサーションのみ
@verify(static)       →   デフォルト。保守的なデータフロー解析
@verify(fast)         →   有界 SMT
@verify(formal)       →   完全な SMT ポートフォリオ
@verify(proof)        →   ユーザーによるタクティク証明
@verify(thorough)     →   formal + 完全な不変条件
@verify(reliable)     →   クロスソルバー合意
@verify(certified)    →   カーネルによって再検査される証明証明書
```

コードが成熟するにつれて、リストの下位レベルへと段階的に移行してください。

### 関連項目 {#see-also}

- **[段階的検証](/ja/docs/verification/gradual-verification)**
- **[SMT ルーティング](/ja/docs/verification/smt-routing)** — ソルバアダプターの選択方法。
- **[検証済みデータ構造チュートリアル](/ja/docs/tutorials/verified-data-structure)**
  — ループ不変条件を用いた実践的なウォークスルー。
