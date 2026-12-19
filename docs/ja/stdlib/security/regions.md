---
sidebar_position: 13
title: "regions — Tofte-Talpin リージョン計算"
description: "Verum のリージョン計算解析に対するユーザー向けサーフェス — リージョン型付きの値、ライフタイム環境、エスケープチェックのモデル化と推論を行います。"
locale: "ja"
canonicalId: "stdlib/security/regions"
canonicalSha256: "0bb3e12e80012899"
slug: "/ja/docs/stdlib/security/regions"
---

# `core.security.regions` — リージョン計算 {#core-security-regions-region-calculus}

## このモジュールの実態は何か？ {#what-is-this-module-really}

このモジュールは実行時リージョンアロケーターではありません。**Verum のリージョン計算解析に対するユーザー向けサーフェス**であり、コンパイラが内部で使用するライフタイム、リージョン集合、およびエスケープ健全性ゲートを*モデル化*するための型と関数の小さなツールキットです。

実際の実行時アロケーター（バンプポインター、世代別アリーナ）は **[`core.mem.arena`](/ja/docs/stdlib/mem)** にあり、Weft のリクエストごとのアリーナプールは [`core.net.weft.arena_pool`](/ja/docs/stdlib/net/weft/overview) にあります。このファイルはそれらと並んで存在するリージョン理論の形式化であり、解析、テスト、およびカスタム検証パスがプログラムからリージョンについて記述できるようにするためのものです。

### 「リージョン」と呼ばれる 2 つのもの {#two-things-that-both-get-called-regions}

| 概念 | 場所 | 内容 |
|---|---|---|
| **リージョン型付きアリーナ** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool` | $O(1)$ の一括無効化を備えたライブのバンプポインターアロケーター。実行時に使用されます。 |
| **リージョン計算** | `core.security.regions`（このファイル） | Tofte-Talpin 代数：`Lifetime`、`LifetimeSet`、`LifetimeEnv`、エスケープチェック。型システム、検証パス、メタプログラミングによって使用されます。 |

通常のアプリケーションコードを書いていてアリーナ割り当てされたスコープが欲しい場合は、最初のものが必要です。[`mem`](/ja/docs/stdlib/mem) および [Weft arena_pool](/ja/docs/stdlib/net/weft/overview) のドキュメントをお読みください。

リージョン型付きの値について推論する必要があるコンパイラ拡張、静的解析ツール、または検証パスを構築している場合は、このモジュールがツールボックスとなります。

## Tofte-Talpin 計算 — 30 秒で振り返る {#tofte-talpin-calculus-30-second-refresher}

リージョン計算は、すべての割り当てに*名前*（リージョン）を与え、参照がそのリージョンより長く生存しないことを保証します。もともと Tofte & Talpin（1997）によって ML 向けに導入されたものであり、Verum のライフタイム追跡の背後にある理論的基盤です。

```
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // リージョン ρ はここで解放される
```

型システムには 3 つの概念が必要です。

1. **ライフタイム** — リージョンの記号名（`ρ`、`σ`、…）。
2. **リージョン集合** — 型が依存するリージョン群。
3. **エスケープチェック** — リージョン `ρ` を持つ値を返す関数は、そのスコープに `ρ` を含む呼び出し元から呼び出されなければなりません。

このモジュールは、これらのそれぞれを Verum のデータ型として提供します。

---

## API {#api}

### ライフタイムとリージョン集合 {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// 抽象リージョン — 名前付きライフタイム。
public type Lifetime is { name: Text };

/// 名前からライフタイムを構築します。
public fn region(name: Text) -> Lifetime;

/// リージョンの集合 — 決定論的な順序付けによりハッシュ化や比較が
/// 予測可能になります。
public type LifetimeSet is { regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### ライフタイム環境 — 「今どのリージョンがスコープ内にあるか」 {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// 新しいリージョンをスコープにプッシュします — `letregion` への進入をモデル化します。
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### ライフタイム型付きの値 {#lifetime-typed-values}

```verum
/// 依存するリージョン集合とペアにされた型。
/// `payload` は印字可能な表現（"List<Int>", "Tree"）であり、
/// このモジュールは解析対象の特定の型システムに依存しないため
/// Text として保持されます。
public type LifetimeType is {
    payload: Text,
    regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### エスケープチェック — 健全性ゲート {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { region: Lifetime, returned_type: Text };

/// 型が依存するすべてのリージョンが呼び出し元の環境に含まれている場合に限り Ok を返します。
/// Escape は、違反しているリージョンと、それをスコープ外に持ち出してしまう型を報告します。
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

## クイック例 — `letregion` エスケープチェックのモデル化 {#quick-example-modelling-a-letregion-escape-check}

```verum
mount core.security.regions.{
    region, region_set, region_env, region_type,
    check_no_escape, EscapeVerdict,
};

// 呼び出し元の環境にはリージョン ρ と σ が含まれています。
let env = region_env([
    region("ρ".into()),
    region("σ".into()),
]);

// 返される値はリージョン τ に依存しています — これは
// 呼び出し元の環境には含まれていません。
let returned = region_type(
    "List<Int>".into(),
    region_set([region("τ".into())]),
);

match check_no_escape(returned, env) {
    EscapeVerdict.Ok =>
        print("safe: no escape"),
    EscapeVerdict.Escape { region: r, returned_type: t } =>
        print(f"ERROR: {t} would carry region {r.name} out of scope"),
}
// → ERROR: List<Int> would carry region τ out of scope
```

`region_env_push` と `region_set_union` を組み合わせて、`letregion` スコープへの出入りや、直積型のリージョン集合（各コンポーネントのリージョンの和集合）などをモデル化できます。

---

## これを直接使うのはどのようなときか？ {#when-do-i-use-this-directly}

**めったに使いません。** アプリケーションコードはこのモジュールに触れません。言語レベルの `letregion` / `@lifetime` 構文を通じてリージョンを使用し、コンパイラが裏側で `check_no_escape` を呼び出します。

正当な直接使用例は次のとおりです。

- **検証パスの記述** — リージョンエスケープについて推論するパスを作成する際、`LifetimeType` を計算して `check_no_escape` に問い合わせます。
- **DSL の実装** — カスタム型コンストラクタにリージョン追跡を組み込む場合。
- **学術研究** — Tofte-Talpin の健全性証明を Verum で再現する場合。

日常的なアリーナ支援のスコープ付き割り当てには、[`core.mem.arena`](/ja/docs/stdlib/mem)（実際のバンプポインターアロケーター）または [`core.net.weft.arena_pool`](/ja/docs/stdlib/net/weft/overview)（リクエストごとのアリーナプール）を使用してください。

---

## CBGR および `@lifetime` との関係 {#relationship-to-cbgr-and-lifetime}

Verum には、相互に補完し合う 3 つのメモリ規律があります。

| 規律 | 参照外しあたりのコスト | 保証 |
|---|---|---|
| デフォルトの [CBGR（ケイパビリティ付き世代参照）](/ja/docs/language/cbgr) | 1.2–1.7 ns（≤ 15 ns 設計目標） | 世代参照の安全性；異種ライフタイムを処理 |
| `@lifetime('r)` + リージョン（この計算体系） | 0 ns | コンパイル時の非エスケープ；同種ライフタイム |
| 生の `&unsafe T` | 0 ns | 呼び出し元が誓約する安全性；エスケープハッチ |

ランタイムがリージョンを目にすることはありません。エスケープチェックの実行後、コード生成が計算体系を消去します。データのライフタイムが 1 つのスコープに収まる限り、リージョンは**コンパイル時安全性**を保ったまま生ポインターのパフォーマンスを提供します。

実際には、Weft のリクエストごとのパスではリージョンを使用し、長寿命のビジネスオブジェクトには CBGR を使用します。両者は相互運用可能です。

---

## セキュリティの観点 — リージョンが `core.security` に配置されている理由 {#security-angle-why-regions-live-in-core-security}

この計算体系は、機密データが*メモリ再利用を通じて*漏洩しないというコンパイル時保証を支えています。

1. **スコープローカルなクリア。** Weft のリクエストアリーナはリクエスト完了時にリセットされます。リージョン計算は、そのアリーナへの参照がリクエストを超えて生存しないことを証明します。
2. **分離。** リージョン型付きの参照は*型レベルで転送不可能*です。ハンドラーが `&'req Token` をバックグラウンドタスクに渡すことはできません。
3. **監査。** 関数シグネチャ内のすべてのリージョン型付きパラメータは、その関数がどのメモリ境界を尊重するかについてのコンパイル時契約となります。

リージョン計算は「リクエストスコープの型付き顕現」と考えてください。実行時アリーナがスコープを*実装*し、計算体系がそれらを*記述*します。

---

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/security/regions.vr` | Tofte-Talpin 計算サーフェス |

## 関連モジュール {#related-modules}

- [`core.mem.arena`](/ja/docs/stdlib/mem) — メモリ上でリージョンを実装する実行時バンプポインターアロケーター。
- [`core.net.weft.arena_pool`](/ja/docs/stdlib/net/weft/overview) — `GenerationalArena` 上に構築されたリクエストごとのアリーナプール。
- [`labels`](/ja/docs/stdlib/security/labels) — メモリリージョンとは別の、実行時分類タグと明示的なフロー比較。
- [`language/cbgr`](/ja/docs/language/cbgr) — リージョンが補完するデフォルトのメモリモデル。

## 参考文献 {#references}

- Tofte & Talpin, "Region-based memory management" (1997) — 原論文。
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based memory management in Cyclone" (2002) — Verum の設計に強い影響を与えた Cyclone のリージョンシステム。
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on region-based memory management" (2004) — 30 年の教訓。
