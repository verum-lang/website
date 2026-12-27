---
title: "SMT 検証失敗のデバッグ"
description: "ソルバが検証義務を証明できないときの診断プレイブック。"
locale: "ja"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/ja/docs/cookbook/smt-debug"
---

# SMT 検証失敗のデバッグ {#debugging-smt-failures}

関数に `@verify(formal)` を付けたところ、コンパイラからソルバが事後条件を証明できないと報告され、原因が分からないとします。このページはそのためのプレイブックです。

## クイックスタート {#quick-start}

失敗する反例と、SMT によって問題なく証明される修正後の `@verify(formal)` 事後条件（`result >= 0`）を比較します：

```verum
@verify(formal)
fn safe_abs(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { -x } else { x }
}

fn main() {
    assert_eq(safe_abs(-17), 17);
    assert_eq(safe_abs(0), 0);
    assert_eq(safe_abs(9), 9);
    print(f"smt-debug ok: {safe_abs(-17)}");
}
```

### 4 つの状態 {#the-four-states}

| ソルバの応答 | 意味 | 対処法 |
|---|---|---|
| `unsat` | 検証義務が真である | 対応不要 — コンパイルが続行されます |
| `sat` + 反例 | **偽** — 検証義務に反するケースが存在する | コードを修正するか、契約を弱めます |
| `unknown` | 時間内に判定できない / 難しすぎる | 検証義務を簡略化します |
| timeout | `solver_timeout_ms` 以内に完了しなかった | 簡略化するか、時間バジェットを増やします |

### 反例の読み方 {#read-the-counter-example}

`verum verify` はソース位置にアンカーされた診断ではなく、関数単位のレポートを出力します。たとえば、`fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }` を検証すると次のように出力されます：

```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

ソース行やキャレットは表示されません。反例は `Counterexample:` の下に束縛のフラットなリストとして出力され、ソルバが関数をシンボリックに検査して見つけた *最も弱い* 違反入力であり、必ずしも特定の呼び出し箇所に紐づく値ではありません。`push` 形式の検証義務であれば、`result`/`x` の代わりに `self` のフィールドとプッシュされた値が同じ形式で並びます。

多くの場合、反例は考慮漏れしていたエッジケース（オーバーフロー、空のコレクション、NaN など）を明らかにします。

### 診断フラグ {#diagnostic-flags}

証明器に実行内容を出力させます。

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

各行にはタクティク、直面したゴール、および結果が出力されます。`apply` ではさらに補題がどのようにインスタンス化されたか、そして失敗時にはユニフィケーションの両辺も報告されます。これにより、外見上は同じに見える 2 種類の失敗、すなわちゴールが **難しい** 場合と、述語がリフレクションされなかったためにゴールが **無制約（unconstrained）** になっている場合とを見分けられます。

生成された SMT-LIB クエリをオフライン検査用に保存するには `verum verify --dump-smt <DIR>` を、単一クエリを再実行するには `--check-smt-formula <FILE>` を使用してください。

各検証義務の所要時間を計測します。

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← slow
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problem
```

### プレイブック — 「ソルバが真であるはずの義務を証明できない」 {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. それは本当に真ですか？ {#1-is-it-actually-true}

当たり前ですが不可欠な確認です。手でトレースし、プロパティテストを書いてみてください。

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

プロパティテストで反例が見つかったなら、その主張は実際に偽です。

#### 2. 不変条件の欠如 {#2-missing-invariant}

ループの場合、`invariant` 句は終了条件と組み合わせたときに事後条件を含意できなければなりません。よくある記載漏れは次のとおりです。

- ループ変数の境界（`0 <= i && i <= n`）。
- アキュムレータの不変条件（`sum == i * (i+1) / 2`）。
- 構造的不変条件（`xs.iter().take(i).all(|x| pred(x))`）。

ループ後の状態を連言（conjunction）として書き出し、それぞれの連言肢が不変条件によって明示的に支えられている必要があります。

#### 3. `decreases` の欠如 {#3-missing-decreases}

複雑なループでは停止性が自動的には証明されません。明示的に `decreases measure;` 句を指定してください。

#### 4. 量化子の問題 {#4-quantifier-trouble}

`forall x: Int. P(x)` のように非有界だと、ソルバはインスタンス化を合成しなければならなくなります。次のように境界を付けてください。

```verum
forall i in 0..n. P(i)               // 境界あり
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. 非線形算術 {#5-nonlinear-arithmetic}

ソルバアダプタごとに非線形算術の得意・不得意が異なります。ケイパビリティルータはすでに非線形ゴールを最も強力な利用可能アダプタへルーティングしていますが、それでも不十分な場合は戦略をエスカレートしてください。

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)` は形式 SMT ポートフォリオの上にさらに深い不変条件合成を追加し、`@verify(reliable)` は複数のアダプタ間でソルバの判定を交差チェックします。あるいは、推論を線形化する補題を与えてください。

#### 6. ヘルパーがリフレクションされていない {#6-the-helper-never-reflected}

述語がヘルパーを呼び出す場合、そのヘルパーはリフレクションの条件（純粋、単一式、パラメータ化）を満たしている必要があります。そうでなければソルバは展開できない未解釈関数として扱い、ゴールは難しいのではなく無制約になってしまいます。リフレクション警告には失敗したリーフの名前が表示されます。

[論理関数](/ja/docs/cookbook/logic-functions)を参照してください。

#### 7. 1 つの関数に義務が多すぎる {#7-too-many-obligations-in-one-function}

関数を分割してください。各検証義務は独立して解かれるため、ゴールが小さいほど証明が容易になります。

### プレイブック — 「ソルバがタイムアウトする」 {#playbook-solver-times-out}

1. **バジェットを増やす**（ハードリミットの問題かどうかを切り分けるために一時的に設定します）：

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **本体を簡略化する**。中間計算を独自の契約を持つヘルパー関数として抽出し、連言形式の事後条件を分割します。

3. **戦略をエスカレートする**：

   ```verum
   @verify(thorough)    // 形式 SMT ポートフォリオ + 完全な不変条件検査
   @verify(reliable)    // 複数のアダプタ間でのクロスソルバ合意
   @verify(certified)   // 証明カーネルによって再検証される証明証明書
   ```

   ケイパビリティルータはすでに非線形・文字列・有限モデル探索のゴールを最も強力なアダプタへ、LIA・ビットベクタ・配列のゴールを最も低コストなアダプタへ振り分けているため、バックエンドを固定する必要はありません。適切な調整手段は戦略のエスカレーションです。

4. **帰納的なヒントを与える**：

   ```verum
   // 補題を個別に証明し、主証明の中で利用する。
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **`assume` は最終手段の `unsafe` な前提としてのみ使う**（可能な限り証明済みの `lemma` または検査済みの `assert(...)` を優先してください — 偽の `assume` は実行時の未定義動作になります）：

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: 呼び出し側の不変条件がここで `condition_that_holds` を保証します。
   unsafe { assume(condition_that_holds); }
   // ... 関数の残りの処理 ...
   ```

### プレイブック — 「反例が奇妙に見える」 {#playbook-counter-example-is-weird}

「奇妙」に見える原因は通常、次のいずれかです。

- **整数オーバーフロー**：`Int` は 64 ビットであるため、反例に `Int.MAX` 付近の値が含まれることがあります。明示的な境界を追加してください。
- **NaN / 無限大**：浮動小数点数はあらゆる値と等しくならない（≠）NaN を許容します。`is_finite()` ガードを使用してください。
- **空のコレクション**：サイズ 0 は多くの不変条件を破ります。`self.len() > 0` の篩を追加するか、空のケースを処理してください。
- **ゴーストフィールド**：値が制約されていないフィールドです。観測可能な状態と結び付ける不変条件を追加してください。

### プレイブック — 「ソルバの不一致」 {#playbook-solver-disagreement}

`@verify(reliable)` では複数のソルバアダプタが同じ検証義務を検査し、一致する必要があります。2 つのアダプタが矛盾する判定を返した場合、それはコードの欠陥ではなくソルバのバグである可能性があります。対処手順は次のとおりです。

1. `verum verify --dump-smt <DIR>` および `verum verify --solver-protocol` で**生のクエリとプロトコルトレースを検査する**。
2. **タイムアウトを確認する** — リソース制限下の `unknown` がアダプタによって異なる形で表れることがあります。
3. **バグを報告する** — 最小の再現コード（reproducer）を添えて、Verum と上流ソルバのメンテナの双方に報告してください。

### 一般的なヒント {#general-tips}

- **小さく始める**：プロジェクト全体に `@verify(formal)` を付ける前に、短い関数を 1 つ完全に検証してください。
- **段階的な証明**：部分主張を名前付きの `lemma` として証明し、主定理から `apply` できるようにします。
- **キャッシュへの配慮**：関数本体だけを編集したのにソルバが突然エラーを出すようになった場合は、`verum smt-stats --reset` を試してください。
- **デバッグ情報の出力**：タクティク探索のトレースには `VERUM_TRACE_PROOFS=1 verum verify <file>` を、すべてのソルバコマンドと応答（`[→]` / `[←]`）を stderr に記録するには `verum verify --solver-protocol <file>` を、1 つの関数上の各契約節を計測するには `verum verify --profile-obligation --function <name> <file>` を実行してください。

### 関連項目 {#see-also}

- **[検証 → SMT ルーティング](/ja/docs/verification/smt-routing)** — どのソルバが何を扱うか。
- **[検証 → 証明](/ja/docs/verification/proofs)** — SMT だけでは足りないときの証明の書き方。
- **[アーキテクチャ → 検証パイプライン](/ja/docs/architecture/verification-pipeline)** — SMT 検証サブシステムの内部アーキテクチャ。
