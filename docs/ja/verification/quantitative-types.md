---
sidebar_position: 22
title: 量的型（Atkey QTT）
description: "Verum ドキュメント: 量的型（Atkey QTT）。"
locale: "ja"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/ja/docs/verification/quantitative-types"
---

# 量的型 — Verum における Atkey QTT {#quantitative-types-atkey-qtt-in-verum}

> Verum のすべての束縛子は、本体が束縛変数を何回使用できるかを制御する**量（quantity）** `q ∈ {0, 1, ω}` を宣言できます。
> 3 つのレベル — *消去（erased）*（0）、*線形（linear）*（1）、*無制限（unrestricted）*（ω） — により、ファントム添字、ケイパビリティ追跡、ファイルハンドルの線形性、ゼロコストのゴースト状態を包含する単一の型システムが実現されます。


---

## クイックスタート {#quick-start}

値を消費して新しいレシートを返す関数へムーブすることで、単一消費のリソース所有権をモデル化します。

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. 3 つの量 {#1-the-three-quantities}

Atkey 2018 / McBride 2016 の量的型理論（Quantitative Type Theory）は、束縛子を 3 つの**リソースクラス**に分割します。

| 量 | 表層構文 | 使用回数 | 実行時の存在 | 用途 |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | 厳密に 0 回 | 消去 | ファントム添字、ゴースト状態、仕様専用パラメータ |
| `One` | `@quantity(1)` | 厳密に 1 回 | 実行時に存在 | ファイルハンドル、ミューテックス、ケイパビリティ、トランザクション |
| `Many` | `@quantity(omega)` | 任意（≥0 回） | 実行時に存在 | 標準的な関数型プログラミングのデフォルト |

Verum のカーネルにおけるデフォルトは `Many` です。明示的な量アノテーションがない束縛子は無制限となるため、既存のコードはすべてそのまま動作し続けます。量は*オプトイン*であり、線形性を必要としないユーザーは記述上の負担を一切負いません。

---

## 2. 表層形式 {#2-surface-forms}

### 2.1 `@quantity(...)` 型付き属性 {#2-1-quantity-typed-attribute}

正規の形式は、パラメータの前に付与される `@quantity(...)` 属性です。

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

`@quantity` 属性パーサーが受理する 3 つの表層形状は次のとおりです。

| 形式 | 例 | ローワリング |
|---|---|---|
| 整数リテラル | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| パス識別子 | `@quantity(omega)`、`@quantity(linear)`、`@quantity(erased)` | `Quantity.parse` で構文解析 |
| 文字列リテラル | `@quantity("omega")` | `Quantity.parse` で構文解析 |

`Quantity.parse` が認識する別名：

| 表記 | 解決先 |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

未知の表記（`@quantity(2)`、`@quantity(affine)`、`@quantity(infinity)`）は、`QuantityAttr::from_attribute` によって別の量へ暗黙的に変換されるのではなく**拒否**されます（`Maybe.None` を返します）。

### 2.2 拒否パス {#2-2-reject-paths}

| 入力 | 結果 |
|---|---|
| `@quantity(2)` | 拒否 — `2` は `{0, 1, omega}` に含まれない |
| `@quantity(affine)` | 拒否 — `affine` は*型レベル*の修飾子（§6 参照）であり、Atkey QTT の束縛子の量ではない |
| `@quantity`（引数なし） | 拒否 — 必須引数の欠落 |
| `@quantity(0, 1)` | 拒否 — 厳密に 1 つの引数が必要 |
| `@inline(0)` | 無効（inert） — 属性名が `quantity` ではないため `from_attribute` は `Maybe.None` を返す |

上記のすべての拒否パスは、コンパイラの属性処理テストスイート内のパーサーテストフィクスチャで網羅されているため、新しい別名を追加（または新しい形状を受理）するにはコードの変更と対になるテストの両方が必要です。

---

## 3. 実例 {#3-worked-examples}

### 3.1 ファイルハンドルの線形性 (q=1) {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f を厳密に 1 回使用 — 有効
    bytes
}

// QTT 使用量チェッカによって検出（`ViolationKind::OverUse`）:
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f が 2 回使用されている
    (a, b)
}

// QTT 使用量チェッカによって検出（`ViolationKind::UnderUse`）:
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — f が一度も参照されていない
}
```

### 3.2 ファントム幅 (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width はコンパイル時の `meta` パラメータ（自動的に Quantity::Zero）—
    // 型内で使用され、生成されるコードからは完全に消去される。
    sha256_of(buf)
}

// QTT 使用量チェッカによって検出（`ViolationKind::ErasedUsedAtRuntime`）:
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width は q=0 であり、
                                   // 値レベル（計算上）の位置には出現できない。
}
```

### 3.3 デフォルト (q=ω) {#3-3-default-q-ω}

```verum
// 無制限 — アノテーションを一切付けない場合と等価。
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// デフォルト（アノテーションなし）も q=ω。既存の関数はそのまま合法:
public fn id<T>(x: T) -> T { x }    // x は暗黙的に q=ω
```

### 3.4 混合された量 {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // 消去
    @quantity(1) capability:      Capability, // 線形
    @quantity(omega) message:     Message,    // 無制限
) -> NewState {
    consume(capability);                       // 線形: 1 回使用
    log(message);                              // ω: 任意の回数
    log(message);                              // （これも合法）
    next(message)                              // （さらに使用しても合法）
}
```

---

## 4. 強制とフロントエンドの挙動 {#4-enforcement-current-behavior-and-design}

:::warning{title="フロントエンドでの登録と助言的な使用量チェック"}

`@quantity` はパーサーの既知属性テーブル（`crates/verum_fast_parser/src/attr_validation.rs`）に登録されているため、`@quantity(...)` が未知の属性警告（`W0400`）を発生させることはありません。強制の境界は次のとおりです。

- **`attr_validation.rs` での配置対象は制限されていません。** パラメータ以外の項目に `@quantity(...)` を配置しても、属性検証では拒否されません。
- **認識されない引数は `Quantity::Omega` にフォールバックします。** `QuantityAttr::from_attribute`（`crates/verum_ast/src/attr/typed.rs`）は未知の表記や引数の個数誤りに対して `Maybe::None` を返します。型推論が `extract_quantity_from_attrs`（`crates/verum_types/src/infer/helpers.rs`）を呼び出す際、有効に構文解析された `@quantity(...)` を持たないパラメータは、コンパイルを中断することなく既定で無制限（`Quantity::Omega`）になります。
- **裸の数値形式は構文解析されません。** `@0` および `@1` はパーサーで `error<E013>: invalid attribute: missing attribute name after @` として失敗します。`@quantity(...)` 属性形式を使用してください。
- **本体の使用量チェックは助言的な警告を出力します。** 関数本体の型推論後（`crates/verum_types/src/infer/modules/function_scope.rs`）、コンパイラは `meta` ジェネリックパラメータを `Quantity::Zero` として、通常のパラメータを `@quantity(...)` に基づいて登録し、文および末尾式を走査して（`walk_stmt_for_qtt_usage` および `qtt_walker::walk_expr`）、`verum_types::qtt_usage::check_usage` で使用量を検証します。違反（`OverUse`、`UnderUse`、`BranchDisagreement`、`ErasedUsedAtRuntime`）はハードなコンパイルエラーではなく、助言的なトレーシング警告として出力されます。
:::

内部的には、`verum_types::ty::Quantity` が `Type::Quantified { inner, quantity }` とともに `Zero`、`One`、`Omega`、`AtMost(n)`、および `Graded(n)` を表現します。`crates/verum_types/src/qtt_usage.rs` 内の独立した使用量トラッカは McBride 2016 に従い、逐次合成では観測された実行時回数を合算し、分岐合成（`if` / `match`）ではアーム間の最悪ケース最大値を取り、`assert_branches_agree` によって線形（`One`）束縛子がすべての分岐で同じ回数消費されることを検査します。

---

## 5. 他の型システム機能との相互作用 {#5-interaction-with-other-type-system-features}

### 5.1 篩部分型 {#5-1-refinement-subtypes}

量は篩部分型と直交して合成されます — 量は*使用回数*を追跡し、篩型は*値の述語*を追跡します。両方で同じ束縛子を修飾できます。

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

篩チェック（`verum_kernel` 内の `K-Refine`）と QTT 使用量ウォーク（`verum_types::qtt_usage`）は、相互作用することなく同じ AST ノード上で動作します。

### 5.2 線形ケイパビリティの篩型 {#5-2-refinement-of-the-linear-capability}

篩型を備えた `q=1` ケイパビリティは、使用箇所をさらに絞り込みます。

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

線形規律はトランザクションが*厳密に 1 回*消費されること（二重使用の防止）を保証し、篩型は入口で状態が `TxState.Open` であり出口で `TxState.Closed` であることを保証します。Verum の組み合わせは、F\* と Liquid Haskell がそれぞれ別々に実現していることを 1 つで提供します。

### 5.3 CBGR（ケイパビリティ付き世代参照）によるメモリ安全性 {#5-3-cbgr-memory-safety}

量的型は異なるレイヤーで CBGR を補完します。CBGR は*時間的*メモリ安全性（解放後使用の防止）を強制し、量は*リソース*規律（厳密に 1 回の使用）を強制します。関数は CBGR 参照と線形値の両方を同時に受け取ることができます。

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 コンテキストシステム {#5-4-context-system}

量は `using [...]` コンテキストシステムとは**独立**しています。線形束縛子はコンテキストに束縛された関数呼び出しから得ることもできます。

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

実行時コンテキストグラフは、束縛子の線形性グラフとは完全に別個です。

---

## 6. `affine` / `linear` 型レベル修飾子との違い {#6-difference-from-affine-linear-type-level-modifiers}

Verum には線形性に関連する*2 つ*の表層があり、混同しやすいため注意が必要です。

| 表層 | レイヤー | 粒度 | 追跡対象 |
|---|---|---|---|
| `type affine Foo is { ... };`（または `type linear`） | 型宣言 | 型単位 | 型 `Foo` の値が最大 1 回 / 厳密に 1 回消費可能であること |
| `fn f(@quantity(1) x: T)` | 束縛子単位 | パラメータ単位 | この特定の `x` の束縛が厳密に 1 回消費されること |

型レベル修飾子（`type affine Foo` または `type linear Foo`）は、*型の破棄契約*を制約します — affine 型のすべての値は、そのライフタイム全体にわたって同じ「最大 1 回」の規則を持ちます。

本ページで扱う束縛子レベルの量（`@quantity(N)`）は、*この特定の使用箇所*を制約します — 同じ関数の異なるパラメータは、型が同一であっても異なる量を持つことができます。

2 つの表層は**直交**しています — 関数は affine 型の引数を `q=ω` で受け取ることも（関数はその値を自由に使用しますが、*呼び出し元*は依然として大域的な最大 1 回規則を満たさなければなりません）、非 affine 型を `q=1` で受け取ることもできます（この関数におけるこの特定の出現は線形ですが、その型の値の他の呼び出し箇所は制約されません）。

---

## 7. CLI ワークフロー {#7-cli-workflow}

```bash
verum check                          # @quantity(...) を構文解析し、推論後に QTT 使用量ウォークを実行
verum verify                         # プロジェクト内のコントラクトと篩型に対して形式検証を実行
verum verify src/main.vr             # 単一の .vr ファイルを検証
verum audit --epsilon                # @enact (Actic) は量とは独立
```

`verum audit --kernel-rules` は `verum_kernel` が実装する 38 個の推論規則を列挙します。量の使用量チェックは独立したカーネル推論規則ではなく、型チェッカパスとして `verum_types::qtt_usage` に配置されています。

---

## 8. 参考文献 {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — Verum の表層構文が従う QTT 計算体系。
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — 本体レベルの線形性強制で使用される `q ∈ {0, 1, ω}` の操作的扱いおよびパターン束縛規則。
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — 依存型との相互作用。
- Mai, Y. 2017. *On Strict Linearity.* — Verum がデフォルトで採用している線形性規律（厳密に q=1 とし、affine へ緩和しない）。

---

## 9. Verum の関連ドキュメント {#9-further-verum-reading}

- [信頼カーネル](trusted-kernel.md) — 本体レベルの量検査と統合されるカーネルレベルの不変条件レイヤー。
- [篩リフレクション](refinement-reflection.md) — 篩部分型は量と直交して組み合わされる。
- [CBGR](../language/cbgr.md) — 実行時メモリ安全性。異なるレイヤーで量を補完する。
