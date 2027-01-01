---
sidebar_position: 13
title: "regions — Tofte-Talpin リージョン計算"
description: "Tofte-Talpin リージョン、ライフタイム環境、およびリージョン集合をモデル化するための代数的データ型とエスケープチェック関数。"
status: partial
status_detail: "Ring 5 (domain)。core-tests/security/regions はインタプリタ下で合格しています。実行時世代別アリーナは core.mem.arena にあり、ネイティブ AOT パリティは個別に追跡されています。"
locale: "ja"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/ja/docs/stdlib/security/regions"
---

# `core.security.regions` — リージョン計算 {#core-security-regions-region-calculus}

**Ring 5 (`domain`) — 代数的 Tofte-Talpin リージョン計算モデル**

## このモジュールの実態は何か？ {#what-is-this-module-really}

このモジュールは実行時リージョンアロケーターでは**なく**、自動コンパイラパスでも**ありません**。Tofte-Talpin のライフタイム、リージョン集合、ライフタイム環境、およびエスケープ健全性チェックをプログラムから*モデル化*できる、通常の Verum データ型と純粋関数による独立した**代数ツールキット**です。

実際の実行時バンプポインターアロケーターは **[`core.mem.arena`](/ja/docs/stdlib/mem)**（`GenerationalArena`）にあり、Weft のリクエストごとのアリーナプールは [`core.net.weft.arena_pool`](/ja/docs/stdlib/net/weft/overview)（`ArenaPool`）にあります。`core.security.regions` はそれらに対応する代数モデルであり、リージョン集合を明示的な値として推論する解析、テスト、DSL、およびカスタム検証ツールに役立ちます。

### 「リージョン」と呼ばれる 2 つのもの {#two-things-that-both-get-called-regions}

| 概念 | 場所 | 内容 |
|---|---|---|
| **実行時世代別アリーナ** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | 世代インクリメントによる O(1) の一括無効化を備えたライブのバンプポインターアロケーター。実行時に使用されます。 |
| **リージョン計算モデル** | `core.security.regions`（このモジュール） | 通常の実行時データ型としての Tofte-Talpin 代数：`Lifetime`、`LifetimeSet`、`LifetimeEnv`、`LifetimeType`、`EscapeVerdict`、および `check_no_escape`。 |

通常のアプリケーションコードを書いていてアリーナ割り当てされたスコープが必要な場合は、[`core.mem.arena`](/ja/docs/stdlib/mem) または [Weft の `arena_pool`](/ja/docs/stdlib/net/weft/overview) にある実行時アロケーターを使用してください。

リージョン型付きの値をモデル化し、エスケープ条件を明示的にチェックする静的解析ツール、DSL、またはテストハーネスを構築している場合、このモジュールがそれらのデータ構造を提供します。

## クイックスタート {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // 呼び出し元の環境はリージョン ρ と σ で始まり、次に内側のリージョン τ に入る。
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // 複合値は ρ と τ の両方に依存する。
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // inner_env 内では安全（τ はまだ生存している）だが、outer_env への戻り値としては拒否される。
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Tofte-Talpin 計算 — 30 秒で振り返る {#tofte-talpin-calculus-30-second-refresher}

リージョン計算では、すべての割り当てに*リージョン*名のタグが付けられ、参照はその対象を所有するリージョンより長く生存できません。もともと Tofte & Talpin（1997）によって ML 向けに導入された古典的な計算体系は、3 つの概念を中心としています。

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // リージョン ρ はここで解放される
```

1. **ライフタイム** — リージョンの記号名（`ρ`、`σ`、…）。
2. **リージョン集合** — 型が依存するリージョン群。
3. **エスケープチェック** — リージョン `ρ` に依存する型を持つ戻り値は、呼び出し元の環境に `ρ` が含まれている場合にのみ有効です。

`core.security.regions` は、これらの各概念を通常の Verum の型として表現します。Verum 自体は `letregion` 構文やコンパイラ強制の `@lifetime` リージョンパスを**公開していません**。`check_no_escape` の呼び出しは、解析コードから行う明示的なライブラリ呼び出しです。

---

## API {#api}

4 つのレコード型（`Lifetime`、`LifetimeSet`、`LifetimeEnv`、および `LifetimeType`）と `EscapeVerdict.Escape` はすべてフィールドを `public` として公開しており、あわせて下記のコンストラクタおよび集合演算ヘルパーも提供しています。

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
public type Lifetime is { public name: Text };

/// 名前からライフタイムを構築します。
public fn region(name: Text) -> Lifetime;

/// List<Lifetime> をバックエンドとするリージョン集合。
/// `region_set_union` と `region_env_push` は挿入順を保持し、名前で重複を排除します。
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### ライフタイム環境 — 「今どのリージョンがスコープ内にあるか」 {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// 新しいリージョンをスコープにプッシュします — リージョンスコープへの進入をモデル化します。
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### ライフタイム型付きの値 {#lifetime-typed-values}

```verum
/// 依存するリージョン集合とペアにされた型。
/// `payload` は印字可能な表現（"List<Int>", "Tree"）であり、
/// モデルが解析対象の型システムに依存しないよう Text として保持されます。
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### エスケープチェック — 健全性ゲート {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// 型が依存するすべてのリージョンが呼び出し元の環境に含まれている場合に限り Ok を返します。
/// Escape は、違反しているリージョンと、それをスコープ外に持ち出してしまう型を報告します。
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

`region_env_push` と `region_set_union` を組み合わせて（[クイックスタート](#quick-start)を参照）、ネストしたスコープへの出入りをモデル化したり、直積型のリージョン集合を各コンポーネントのリージョン集合の和集合として計算したりできます。

---

## これを直接使うのはどのようなときか？ {#when-do-i-use-this-directly}

アプリケーションコードが `core.security.regions` を直接呼び出すことはほとんどありません。正当な直接使用例は次のとおりです。

- **リージョンエスケープをモデル化する解析ツールや検証ツールの作成** — `LifetimeType` の値を計算し、`check_no_escape` に問い合わせます。
- **DSL の実装** — ユーザー空間で抽象的なリージョンスコープを追跡します。
- **教育または形式手法の作業** — Verum で Tofte-Talpin のエスケープ述語を実験します。

日常的なアリーナ支援のスコープ付き割り当てには、[`core.mem.arena`](/ja/docs/stdlib/mem)（`GenerationalArena`）または [`core.net.weft.arena_pool`](/ja/docs/stdlib/net/weft/overview)（`ArenaPool`）を使用してください。

---

## CBGR およびメモリアリーナとの関係 {#relationship-to-cbgr-and-memory-arenas}

Verum の実際のメモリ安全規律は CBGR の 3 つの参照ティアと実行時世代別アリーナであり、この代数モジュールとは別個です。

| メカニズム | 参照外しあたりのコスト | 保証 |
|---|---|---|
| デフォルトの [CBGR](/ja/docs/language/cbgr)（`&T`） | 設計上のバジェット 15 ns 未満（通常 1–2 ns） | 任意のライフタイムにわたる実行時の世代＋エポック安全性 |
| 昇格された `&checked T` | 0 ns | エスケープ解析によって証明されたコンパイル時の非エスケープ |
| 生の `&unsafe T` | 0 ns | 呼び出し元が誓約する安全性；明示的なエスケープハッチ |
| `core.mem.arena.GenerationalArena` | O(1) の一括リセット | 実行時の世代チェック付きバンプポインターアリーナ |
| `core.security.regions`（このモジュール） | 明示的な呼び出し | ライブラリレベルの Tofte-Talpin データモデル；コンパイラによる暗黙の強制はなし |

`'a` のようなライフタイムトークンは可読性や移行のために関数シグネチャで構文解析されますが、コンパイラによって破棄され、リージョンチェックは起動されません。ダングリング参照を防ぐためにライフタイム構文や `core.security.regions` の型だけに依存しないでください。代わりに `&T`、`&checked T`、および世代別アリーナを使用してください。

---

## セキュリティの観点 — リージョンが `core.security` に配置されている理由 {#security-angle-why-regions-live-in-core-security}

スコープ付きアリーナとエスケープ推論は、メモリ再利用に伴う漏洩という繰り返し発生する問題に対処します。

1. **スコープローカルなクリア。** リクエストごとの `GenerationalArena` をリセットするとその世代が進むため、古いハンドルは別のリクエストのメモリを読み取るのではなく世代チェックに失敗します。
2. **明示的なエスケープモデル化。** `core.security.regions` 上に構築されたツールは、リクエストスコープのリージョンがタグ付けされた値が、より長寿命の環境へ越境しないかをフロー許可前に確認できます。
3. **明確な関心事の分離。** 実行時アリーナは割り当てと無効化を担い、`core.security.regions` は [`core.security.labels`](/ja/docs/stdlib/security/labels) と並んで抽象的なエスケープ述語を提供します。

---

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/security/regions.vr` | Tofte-Talpin 代数モデル（`Lifetime`、`LifetimeSet`、`LifetimeEnv`、`LifetimeType`、`EscapeVerdict`、`check_no_escape`） |

## 関連モジュール {#related-modules}

- [`core.mem.arena`](/ja/docs/stdlib/mem) — 実行時バンプポインターアロケーター（`GenerationalArena`）。
- [`core.net.weft.arena_pool`](/ja/docs/stdlib/net/weft/overview) — `GenerationalArena` 上に構築されたリクエストごとのアリーナプール。
- [`labels`](/ja/docs/stdlib/security/labels) — メモリリージョンとは別の、実行時分類タグと明示的なフロー比較。
- [`language/cbgr`](/ja/docs/language/cbgr) — 3 ティア参照安全モデル。

## 参考文献 {#references}

- Tofte & Talpin, "Region-based memory management" (1997) — 原論文。
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based memory management in Cyclone" (2002) — Cyclone のリージョンシステム。
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on region-based memory management" (2004).
