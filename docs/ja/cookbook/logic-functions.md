---
title: "リフレクション対応の述語"
description: "ソルバーが展開できる純粋関数の書き方と、述語が対象フラグメントから外れた場合の対処法。"
locale: "ja"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "0743450df7c47cf5"
slug: "/ja/docs/cookbook/logic-functions"
---

# リフレクション対応の述語 {#reflection-friendly-predicates}

篩型や定理のゴールは、プログラム内で既に定義している述語を呼び出せるとより有用になります。それが機能するのは、述語が**リフレクション**（ソルバーが展開できる SMT 定義へと変換）されたときです。リフレクションは自動で行われ、属性を記述する必要はありません。開発者が制御するのは、関数がその*適格要件を満たすか*どうかです。

その仕組み、変換される正確なフラグメント、および出力される SMT-LIB については
**[検証 → 篩リフレクション](/ja/docs/verification/refinement-reflection)** で説明しています。このページでは、その要件を満たすコードの書き方を扱います。

## 適格となる形状 {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

機械的に検査される 4 つの要件があります：

- **純粋（Pure）** — `using [...]` コンテキストを持たないこと。注入された状態に結果が依存し得る関数には、公理化できる固定の意味が存在しません。
- **単一の式** — 本体が一つの式、または末尾式のみを含むブロックであること。複数の文からなる本体はリフレクションされません。
- **パラメータ化されている** — 引数なしの関数は定数であり、展開に値する定義ではありません。
- **フラグメント内であること** — 算術演算、比較、ブール結合子、`if`/`else`、他のリフレクションされた関数の呼び出し、引数なしバリアントに対する `match`、フィールドアクセス、およびプロトコルメソッド呼び出し。

これらのいずれかを満たさない関数もエラーとして拒否されるわけではありません。単に未解釈シンボルとして残り、それに言及するゴールが制約されない状態になります。注意すべきなのは、その「沈黙」です。

## レコードに対する述語 {#predicates-over-records}

フィールドアクセスはリフレクションされるため、証人レコードの述語は通常の関数として書けます：

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

どちらもリフレクションされます。1 つ目はフィールド射影を通じて、2 つ目はその射影と 1 つ目の関数呼び出しを通じてリフレクションされます。

## プロトコルレシーバに対する述語 {#predicates-over-protocol-receivers}

メソッド呼び出しもチェーンを含めてリフレクションされます。外側の呼び出しのレシーバ型は、内側の呼び出しの戻り値型です：

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## 合成 {#composing}

自由に合成してください。リフレクションされた各関数は独立した定義であり、ソルバーの視点では合成は単なる関数呼び出しに過ぎません。

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

リーフは小さく保ってください。フラグメント外に落ちたリーフは、その呼び出し元も道連れにします（下記参照）。

## リーフが失敗すると集約側が報告される {#when-a-leaf-fails-the-aggregate-is-reported}

リフレクションレジストリはコールグラフに対して閉じています。リーフがリフレクション不可能であれば、それを呼び出す関数もすべて除外されます。未宣言のシンボルを参照するブロックがあると、ソルバーがそのブロック全体を拒否してしまうためです。警告ではその**リーフ**が名指しされます：

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

これは `chain_predicate` に対する判定ではなく、`helper` へのポインタとして読み取ってください。リーフが要件を満たすようにすれば、集約側もそれに追従します。

## 再帰 {#recursion}

現在、再帰述語はリフレクション**されません**。`decreases` で検証された再帰エンコーディングが存在しないため、自身を呼び出す関数は未解釈のままになります。そのため、再帰データに対する構造的特性（コンスリストのソート済み性、木のバランスなど）はプロトコルメソッドやレコードフィールドとして表現し、それらの射影を通じて推論します。

再帰的な定式化が必要な場合は、関数をリフレクション対象外のままにし、その関数が保証する内容を、利用側の定理に明示的な `requires` / `ensures` として記述してください。これにより、実際には起きない展開に依存するのではなく、証明義務が読み手に見える場所へと明確に移されます。

## ゴールが閉じないとき {#when-a-goal-will-not-close}

プローバーが何を行ったかを確認します：

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

トレースには、各タクティクス、直面したゴール、補題がどのようにインスタンス化されたか、そして失敗した単一化（unification）の両辺が出力されます。外見上は似て見えても内部的には正反対の 2 つの失敗があります。述語がリフレクションされなかったケース（ゴールが無制約）と、前提が仮説の中に本当に存在しないケースです。

## 落とし穴 {#pitfalls}

- **実行時関数と定義は同一のものです。**
  リフレクションは自動であり、記述した本体そのものを読み取るため、両者が乖離することはありません。しかし、これは `pure fn` を編集することが公理を編集することを意味する点にも注意が必要です。このような変更は証明に影響を与えるものとして扱ってください。
- **高階述語。** リフレクションされる関数は関数引数を取れません。特殊化してください。
- **否定位置における非有界存在量化子。** `!exists x: Int. P(x)` は、ソルバーにすべての整数にわたって不在を証明することを要求します。探索範囲を有界にするか、証明を明示的に与えてください。
- **量化子配下の非線形算術。** 戦略を段階的に引き上げてください。
  段階と各段のコストについては **[段階的検証](/ja/docs/verification/gradual-verification)** を参照してください。

## 関連項目 {#see-also}

- **[検証 → 篩リフレクション](/ja/docs/verification/refinement-reflection)**
  — フラグメント、ソート、出力される SMT-LIB、クロージャゲート。
- **[証明の誠実性](/ja/docs/verification/proof-honesty)** — 判定が何を主張でき、その根拠をどのように示さなければならないか。
- **[proof](/ja/docs/stdlib/proof#refinement-reflection-reflection-vr)** —
  内部データ型。
