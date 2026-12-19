---
sidebar_position: 18
title: 属性
description: "Verum ドキュメント: 属性。"
locale: "ja"
canonicalId: "language/attributes"
canonicalSha256: "021c9356efed2a3c"
slug: "/ja/docs/language/attributes"
---

# 属性 {#attributes}

属性（`@name` または `@name(args)` と記述）は、コンパイル時に処理されるアノテーションです。導出（derive）、FFI、検証、最適化ヒント、テスト、条件付きコンパイル、およびカスタムマクロを網羅します。

このページは概要です。網羅的な一覧は **[属性レジストリ](/ja/docs/reference/attribute-registry)** を参照してください。

## 構文 {#syntax}

```verum
@derive(Clone)                             // 型に対する指定
@verify(thorough)                         // 関数に対する指定
@cfg(feature = "gpu")                      // 任意の要素に対する指定
@test                                      // テストをマーク
pub fn api_entry() { ... }
```

形式:
- `@name` — 引数なし。
- `@name(args)` — 引数付き。
- `@name[tokens]` — トークンツリー形式。
- `@name{block}` — 波括弧区切り形式。

属性は**直後**の要素に付与されます。内部属性（囲む要素自体に付与するもの）には `#!` を使用しますが、Verum では稀です。

## 主な属性ファミリー {#common-attribute-families}

### 導出 — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, Debug, Eq, Hash, Serialize, Deserialize)
type Config is { ... }
```

各 derive は `core.derives` 配下の手続きマクロです。

### レイアウト — `@repr` {#layout-repr}

```verum
@repr(C)           type CStruct   is { ... };   // C 互換レイアウト
@repr(transparent) type Wrapper   is (Inner);   // 単一フィールドの透過ラッパー
@repr(align(16))   type Aligned   is { ... };   // アライメントの強制
@repr(packed)      type Packed    is { ... };   // パディングなし
```

### 検証 — `@verify` {#verification-verify}

```verum
@verify(runtime)      // アサーションのみ
@verify(static)       // データフロー + CBGR（デフォルト）
@verify(formal)       // 形式検証（推奨）
@verify(fast)         // 短いタイムアウト。難しいゴールは諦めることがある
@verify(thorough)     // 複数の戦略を並列で競わせる
@verify(certified)    // 相互検証 + エクスポート可能な証明証明書
@verify(synthesize)   // 仕様から項を合成する
```

戦略は**どのような保証を求めるか**を制御します。ソルバサブシステムは、ケイパビリティルータを通じて、義務を解消する**バックエンド**（単一アダプタまたはポートフォリオ）を選択します。

**戦略のセマンティクス:**

| 戦略 | SMT? | タイムアウト倍率 | 相互検証 | 証明書出力 | 使用場面 |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | 該当なし | — | — | 開発 / デバッグ時、実行時コストを許容する場合。 |
| `static` | — | 該当なし | — | — | 構造的検査 / CBGR（ケイパビリティ付き世代参照）検査のみ。 |
| `formal` | ✓ | 1× | — | — | 篩義務（refinement obligation）のデフォルト。 |
| `fast` | ✓ | 0.3× | — | — | IDE / 入力中チェック、部分的カバレッジを許容する場合。 |
| `thorough` | ✓ | 2× | ポートフォリオ | — | リリースビルド、時間的制約がない場合。 |
| `certified` | ✓ | 3× | ポートフォリオ + カーネルリプレイ | ✓ | 証明を成果物として出荷する場合。 |
| `synthesize` | ✓ | 5× | — | — | 仕様から関数本体を導出する場合。 |

ソルバ側の調整項目（タイムアウト、メモリ上限、量化子戦略、キャッシュなど）はマニフェストの `[verify.solver]` セクション、および運用マニュアルの **[検証 → ソルバチューニング](/ja/docs/verification/solver-tuning)** に記載されています。

ケイパビリティルータ（理論クラス → バックエンド）については **[検証 → SMT ルーティング](/ja/docs/verification/smt-routing)** で解説しています。

**優先順位**（複数の指定元が検証ポリシーを設定している場合、高い方から低い方へ）:

1. CLI フラグ（`verum verify --strategy thorough`）。
2. `--verify-profile <name>` が設定されている場合、`[verify.profiles.<name>]`。
3. そのモジュールサブツリー内の関数に対する `[verify.modules."<path>"]`。
4. 関数に付与された `@verify(<strategy>)` 属性。
5. トップレベルの `[verify].default_strategy`。
6. 組み込みデフォルト（`formal`）。

**関数ごとの上書き:**

```verum
@verify(certified)
@verify(timeout = 60_000)         // 戦略ごとのタイムアウト倍率を上書き
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... 形式証明の本体 ...
}
```

フェーズレベルの `VerificationConfig.mode`（`[verify]` で設定）は、**未注釈**の関数に対するフォールバックとして機能します。

| `[verify].mode` | `@verify` なしの `fn` への効果 |
|---|---|
| `runtime` | SMT を完全にスキップ（`@verify(runtime)` と同等） |
| `auto` | SMT を実行（デフォルトの `formal` 相当） |
| `proof` | （予約済み — 将来のカーネルリプレイ・ルーティング向け） |

### 決定性 — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // 非決定的呼び出し先に対して警告（デフォルト）
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // 非決定的呼び出し先に対してエラー
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` は**極めて重要な FP 決定性契約**です。これは関数を、すべての適合実装にわたってビット単位で再現可能な浮動小数点セマンティクスに固定します。

1. **丸めモード** — 最近接偶数丸め（round-to-nearest-even）。本体内で `with_rounding(...)` スコープを開くことはできません。
2. **FMA 縮約の禁止** — ハードウェアにネイティブ FMA があっても、コード生成は別々の `mul + add` を出力します。丸めは 1 回ではなく 2 回行われます。
3. **libm の制限** — ランタイム libm の呼び出しは正規の [`core.math.ieee754_deterministic`](/ja/docs/stdlib/math) サブセット（CORE-MATH 由来の正しく丸められた超越関数）に制限されます。システムの libm（glibc と macOS-libm で `sin/cos/exp/log` の最下位ビットが異なるもの）は診断メッセージで警告されます。

この性質は*伝播*します。`@deterministic_fp` 本体が非決定的 FP 関数を呼び出すと、呼び出し箇所で診断メッセージが出力されます。デフォルトの厳格さでは**警告**（段階的な導入を容易にするため）、`(strict)` の下では**ハードエラー**（コンセンサス / カーネルパス向け）となります。

#### なぜ `@pure` ではなくこれが必要なのか {#why-this-exists-not-pure}

`@pure`（および第一級の `pure fn` キーワード形式）は副作用がないことを表明するものであり、`verum_types::computational_properties` 集合における直交した Pure 特性です。FP 決定性はこれとは*別の*特性です。関数は「純粋（Pure）だが非決定的」（FMA や glibc `sin` を使用）であることも、「非純粋（non-Pure）だが決定的」（ログ出力はするが、決定的な libm サブセットのみを使用）であることもあります。2 つの属性、2 つの軸です。

#### 使用すべき場面 {#when-to-use-it}

| パス | 推奨 |
|---|---|
| コンセンサスのブロックハッシュ / ステートルート計算 | `@deterministic_fp(strict)` |
| ホロン密度行列上の CPTP / Lindblad ステップ | `@deterministic_fp(strict)` |
| STARK / Halo2 トレース多項式生成 | `@deterministic_fp(strict)` |
| 再現可能ビルドの数値計算カーネル | `@deterministic_fp(strict)` |
| パフォーマンス重視の UI レンダリング、シミュレーションのホットループ | 未注釈のまま（システム libm + FMA を活用） |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(...) -> ...;
```

### 最適化 — `@inline`、`@cold`、`@hot`、`@vectorize`、`@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { ... }

@cold
fn error_path() { ... }

@vectorize(lanes = 8)
fn sum(xs: &[Float]) -> Float { ... }

@unroll(factor = 4)
fn process(xs: &[Int]) { for x in xs { ... } }
```

### テスト — `@test`、`@bench` {#testing-test-bench}

```verum
@test
fn foo_works() { ... }

@test(property)
fn sort_is_idempotent(xs: List<Int>) { ... }

@bench
fn throughput_bench(c: &mut Criterion) { ... }
```

### 条件付きコンパイル — `@cfg` {#conditional-compilation-cfg}

宣言に重ねて付けられた条件は、すべてが成り立つ必要があります。直和型のケースに付けられた条件は、そのケースが存在するかどうかを制御します。名前付きペイロードフィールドに付けられた条件は、コンストラクタおよびパターンで利用可能なフィールドを制御します。

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

macOS では、`Data` は 1 つのフィールドを持ち、`Darwin` が利用可能です。Windows では `Data` に `extra` も加わり、さらに AArch64 であれば `ArmWindows` が利用可能になります。

`@cfg` は宣言だけに限定されません。**文ブロック**や **`implement` ブロック内のメソッド**をゲートすることもでき、また **`Bool` 値**として読み取ることもできます。

```verum
fn tune() {
    // 文ブロック: 除外されたブロックはコンパイルも型チェックも行われないため、
    // プラットフォーム固有の名前を参照することができる。
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // 値の位置: 述語自身の真偽値。
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

ゲートされたブロックは**文**であり、ここがこの 2 つの役割を混同しやすい唯一の箇所です。文は値を生成しないため、`@cfg` ブロックの連鎖を関数の結果にすることはできません。関数は末尾まで抜けて `Unit` を返してしまいます。

```verum
// 誤り — 本体は 2 つの文であるため、`pick` は Unit を返し、
// 宣言された型が満たされない。診断メッセージはブロックではなく
// シグネチャに出力される。
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

プラットフォームごとの構造をそのまま保つには、`return` を用いて記述します。

```verum
fn pick() -> Text {
    @cfg(target_os = "windows")      { return ";"; }
    @cfg(not(target_os = "windows")) { return ":"; }
}
```

あるいは、プラットフォーム間で異なるのが値だけである場合は、述語を式へ引き上げて出口を 1 つに保ちます。

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}
```

分岐が値である場合は後者の形式を、手続きである場合は前者の形式を選んでください。`@asm` やシステムコール文の本体はすでに文ブロックであるため、それをゲートするのに他の工夫は不要です。

`return` 形式には、それが引き起こす疑問 — 「どのアームにも名前が挙がっていないターゲットでは何が起きるのか」 — に対する答えも含まれています。アームの網羅性を強制する仕組みはないため、関数に通常の末尾式を一般ケースとして置き、ゲートされたアームを例外として扱うようにします。

```verum
fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }

    // その他のすべてのターゲット — いずれのアームも実行されない場合の関数値。
    4096
}
```

このように書かれた関数は構造上全域（total）になります。末尾の式が常にあるため、4 つ目のプラットフォームを追加しても静かに `Unit` を返すスタブになってしまうことはありません。妥当なデフォルト値が存在する場合は常にこの形式を使ってください。また、妥当なデフォルトが存在しない場合には、最後のアームの後で静かに関数が終わってしまうのではなく、欠落が明確にエラーとなるようにすべきです。

```verum
implement UnixStream {
    // 単一の名前に対してプラットフォームごとに 1 つの本体 — これは回避策ではなく
    // イディオムです。特定のターゲットに対してちょうど 1 つだけが残ります。
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

除外された本体は実行時に単にスキップされるのではなく**取り除かれます（dropped）**。型チェックも一切行われないため、そのターゲットにしか存在しないインポートや組み込み関数（intrinsic）を使用できます。これが、プラットフォーム別メソッドのイディオムを実用的にしている理由です。逆に、ブロックが必要とする名前は、そのブロックと同じ方法でゲートされている必要があります。あるプラットフォーム向けにゲートされたインポートを、他のプラットフォームでガードなしに使用するとエラーになります。

### シリアライズヘルパ {#serialisation-helpers}

```verum
@derive(Serialize, Deserialize)
type Message is {
    @serialize(rename = "user_id", skip_if_null)
    id: Maybe<Int>,
    payload: Bytes,
};
```

### バリデーション {#validation}

```verum
type User is {
    @validate(min = 1, max = 120)
    age: Int,
    @validate(matches = rx#"^[a-z0-9]+$")
    username: Text,
};
```

### ドキュメント {#documentation}

`///` コメントは `@doc("...")` の糖衣構文です。プログラムからドキュメントを生成する場合は、`@doc("...")` を明示的に付与します。

### プログラム抽出 {#program-extraction}

```verum
// 構成的証明を実行可能なコードとして抽出する（デフォルトの Verum ターゲット）。
@extract
public fn double(n: Int) -> Int { n + n }

// Lean 4 へ抽出する。
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 証明検査済みの表層シグネチャを失わずに、検証済み仕様を
// ランタイム組み込み関数へバインドする。
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

完全なガイドは **[検証 → プログラム抽出](/ja/docs/verification/program-extraction)** を、属性ごとの一覧表は **[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry#program-extraction)** を参照してください。

## 属性ターゲット {#attribute-targets}

各属性はどの構文位置に出現できるかを宣言しています — それが設計上の意図ですが、テストされた範囲では現在そのとおりに動作していません。関数に直接適用された `@repr(C)`（`@repr(C) fn f() {}`）を `verum check` と `verum verify` の両方で確認したところ、どちらも拒否せず、どちらも関数が証明済み／クリーンであると報告しました。**ここに以前記載されていた実行ログは、修正するのではなく削除しました** — 関数上の `@repr(C)` に対する属性ターゲット検証は現在それを拒否しないため、「コンパイルエラー」のログを載せると実際の挙動と食い違うためです。誤って適用された他の属性に対してこの検証が強制されるかどうかは未テストです。

ターゲットとセマンティクスの完全な一覧については **[属性レジストリ](/ja/docs/reference/attribute-registry)** を参照してください。

## カスタム属性 {#custom-attributes}

ユーザー定義属性は手続きマクロです（**[メタプログラミング](/ja/docs/language/meta/overview)** を参照）。

```verum
@meta_macro
meta fn benchmark(f: quote) -> quote {
    quote {
        ${f}
        @test
        fn ${f.name}_bench() {
            let start = Time.now();
            ${f.name}();
            print(f"${f.name} took {start.elapsed()}");
        }
    }
}

@benchmark
fn hot_path() { ... }
```

## スタッキング {#stacking}

複数の属性は上から下へと積み重ねることができます。

```verum
@cfg(feature = "gpu")
@derive(Debug, Clone)
@verify(thorough)
pub fn gpu_entry() { ... }
```

コンパイラはこれらを宣言された順に適用します。
