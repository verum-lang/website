---
sidebar_position: 18
title: 属性
description: "Verum におけるコンパイル時 @name アノテーション：導出、メモリレイアウト、検証、FFI、最適化、テスト、条件付きコンパイル。"
locale: "ja"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/ja/docs/language/attributes"
---

# 属性 {#attributes}

属性（`@name` または `@name(args)` と記述します）は、直後に続く宣言、ブロック、フィールド、バリアント、`match` アーム、またはループに付与されるコンパイル時アノテーションです。属性は、プロトコルの導出、メモリレイアウト、検証戦略、FFI リンケージ、最適化ヒント、テスト、および条件付きコンパイルを制御します。

このページは利用ガイドです。属性ごとの完全な一覧表とバリデーションコードについては、**[属性レジストリ](/ja/docs/reference/attribute-registry)** を参照してください。

## クイックスタート {#quick-start}

`@derive(Clone, PartialEq, Eq)`、`@repr(C)`、および `@inline(always)` を 1 つの実行可能なファイル内の型とヘルパー関数に組み合わせて使用します:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## 構文 {#syntax}

```verum
@derive(Clone, PartialEq)                  // 型に対して
@verify(thorough)                          // 関数に対して
@cfg(feature = "gpu")                      // 任意の要素またはブロックに対して
@test                                      // 単体テストとしてマーク
public fn api_entry() { ... }
```

記述形式：

- `@name` — 引数なしの属性。
- `@name(arg1, arg2)` — 位置引数。
- `@name(key = value)` または `@name(key: value)` — 名前付き引数（新しいコードでは `=` が推奨されますが、文法上は `=` と `:` の両方が受理されます）。

属性は常に**直後に続く**要素に付与されます。モジュールレベルの属性（`@profile(systems)`、`@no_implicit_prelude`、`@cfg(...)` など）は、`module` ヘッダーのすぐ上に配置します。Verum は一貫して `@` プレフィックスを使用し、角括弧による属性構文はありません。

## 主な属性ファミリー {#common-attribute-families}

### 導出 — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

通常のソースコンパイルパスにおいて、コンパイラは以下を展開します：

- 名前付きレコード型および直和型に対する `Clone`（`Copy` フィールドに対するオプションの `@clone(copy)` を含む）、`PartialEq`、`Eq`、および `Hash`。
- 空でないプロジェクトレコードに対する `Ord` および `Default`（`PartialOrd` は、`Ord` に対する標準ライブラリのブランケット実装によって自動的に提供されます）。

`@derive(...)` で未サポートのプロトコルを指定すると警告 `W0507` が出力されます。その場合は `implement Proto for T { ... }` を使って明示的に実装してください。詳細は **[導出されるプロトコル実装](/ja/docs/language/meta/derives)** を参照してください。

### レイアウト — `@repr`、`@align`、`@packed`、`@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // C 互換レイアウト
@repr(transparent) type Wrapper is (Int);                   // 内部型と同一のレイアウト
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // 16 バイトアライメントを強制
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // フィールド間のパディングを除去

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` は**型に対してのみ**有効です（関数には使用できません）。`@bitfield` は `@repr` または `@packed` と併用できません。

### 検証 — `@verify` {#verification-verify}

```verum
@verify(runtime)           // 実行時アサーションのみ
@verify(static)            // 静的な型レベルおよび CBGR チェック
@verify(formal)            // 完全な SMT 検証（本番環境での推奨デフォルト）
@verify(fast)              // 短いタイムアウト（難解なゴールでは中断する場合があります）
@verify(proof)             // ユーザー提供のタクティク証明、証明カーネルによる再検証
@verify(thorough)          // 延長タイムアウト＋停止性チェック付きのポートフォリオ競合
@verify(reliable)          // thorough ＋ デュアルソルバによる全会一致合意
@verify(certified)         // reliable ＋ 証明カーネル再検証済みのエクスポート可能な証明証明書
@verify(synthesize)        // 仕様から項を合成
@verify(complexity_typed)  // 有界算術の多項式時間検証
@verify(coherent_static)   // 静的な運用コヒーレンス検査
@verify(coherent_runtime)  // coherent_static ＋ 実行時モニタの出力
@verify(coherent)          // 完全な双方向の静的＋実行時コヒーレンス検証
```

戦略は**どのような保証を望むか**を制御し、ソルバサブシステムはケイパビリティルータを通じて**どのバックエンド**が義務を証明するかを選択します。

**戦略のセマンティクス：**

| 戦略 | SMT | タイムアウト倍率 | 相互検証 | 証明書エクスポート | 使用場面 |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | n/a | — | — | 開発 / デバッグ時（実行時コストを許容） |
| `static` | — | n/a | — | — | 構造的 / CBGR のみのチェック |
| `formal` | ✓ | 1× | — | — | 篩の義務に対するデフォルト |
| `proof` | ✓ / タクティク | 1× | カーネル再検証 | — | ユーザー提供のタクティク証明 |
| `fast` | ✓ | 0.3× | — | — | IDE / 入力中の検証（部分的なカバレッジを許容） |
| `thorough` | ✓ | 2× | ポートフォリオ | — | リリースビルド、必須の不変条件と停止性 |
| `reliable` | ✓ | 2× | デュアルソルバ合意 | — | ソルバの合意を必要とする高保証コード |
| `certified` | ✓ | 3× | ポートフォリオ + カーネルリプレイ | ✓ | エクスポート可能な証明証明書の出荷時 |
| `synthesize` | ✓ | 5× | — | — | 仕様からの関数本体の導出 |
| `complexity_typed` | ✓ | 有界 | — | — | 有界算術の多項式時間フラグメント |
| `coherent_static` | ✓ | 1× | — | — | コンパイル時の運用コヒーレンス検査 |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` ＋ 実行時モニタの出力 |
| `coherent` | ✓ | 2× | 双方向 | — | 完全な静的＋実行時コヒーレンス検証 |

ソルバ側の設定項目（タイムアウト、メモリ上限、量化子戦略、キャッシュ）は `verum.toml` の `[verify.solver]` に記述します — **[検証 → ソルバチューニング](/ja/docs/verification/solver-tuning)** および **[検証 → SMT ルーティング](/ja/docs/verification/smt-routing)** を参照してください。

**優先順位**（高 → 低）：

1. CLI フラグ（`verum verify --mode thorough` または `-m thorough`）。
2. `--verify-profile <name>` が指定されている場合は `[verify.profiles.<name>]`。
3. 要素に付与された `@verify(<strategy>)` 属性。
4. トップレベルの `[verify].default_strategy`。
5. 組み込みデフォルト（`formal`）。

:::note{title="モジュール単位のマニフェスト上書き"}
`[verify.modules."<path>"]` は `verum.toml` マニフェストパーサによって将来向けの予約済みセクションとして受理されますが、モジュール単位のディスパッチはまだ検証パイプラインに組み込まれていません。現在有効な上書きには、要素レベルの `@verify(...)` 属性、または `--verify-profile` と併用する名前付き `[verify.profiles.<name>]` プロファイルを使用してください。
:::

`@verify` は重複不可です（1 つの要素に 2 回重ねると `W0403` が発生します）。単一の属性内でフォールバック戦略を連鎖させることができます（`@verify([proof, static, runtime])`）：

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... 形式証明の本体 ...
}
```

プロジェクト全体のフォールバック検証は、`verum.toml` の `[verify].default_strategy`（検証パイプライン用）および `[profile.<name>].verification`（ビルドプロファイル用）を通じて設定します：

```toml
[verify]
default_strategy = "formal"       # 文法上の 13 戦略のいずれか

[profile.release]
verification = "certified"        # 任意の戦略または "none"（小文字、アンダースコアなし）
```

| 設定 | デフォルト | 指定可能な値 |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | 文法上の 13 戦略のいずれか（`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、`synthesize`、`complexity_typed`、`coherent_static`、`coherent_runtime`、`coherent`）。 |
| `[profile.<name>].verification` | `"runtime"` | `"none"` または小文字でシリアライズされた任意の検証レベル（`runtime`、`static`、`fast`、`formal`、`proof`、`thorough`、`reliable`、`certified`、`synthesize`、`complexitytyped`、`coherentstatic`、`coherentruntime`、`coherent`）。 |

### 決定性 — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // 非決定的な呼び出し先に対して警告（デフォルト）
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // 非決定的な呼び出し先に対してエラー
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` は、関数をビット単位で再現可能な浮動小数点セマンティクスに固定する、**重要な FP 決定性コントラクト**です：

1. **丸めモード** — 最近接偶数丸め（round-to-nearest-even）に固定され、本体内で `with_rounding(...)` スコープを開くことはできません。
2. **FMA 縮約の禁止** — ネイティブ FMA を備えたハードウェア上でも、コード生成は個別の `mul` + `add` 命令を出力します。
3. **数値演算ライブラリの制限** — 超越関数の呼び出しは、標準の [`core.math.ieee754_deterministic`](/ja/docs/stdlib/math) サブセットに制限されます。プラットフォームの `libm` 関数への呼び出しはフラグが立てられます。

この特性は伝播します。FP 決定性のない呼び出し先を呼び出すと、`@deterministic_fp` の下では警告が、`@deterministic_fp(strict)` の下ではハードエラーが発生します。

#### なぜ `pure fn` とは別なのか {#why-this-is-separate-from-pure-fn}

`pure fn`（およびそのエイリアス `@pure`）は、コンパイル時の `Pure` 計算特性（副作用なし、実行時コストゼロ）を宣言します。FP 決定性はこれとは独立した軸です。純粋でありながらハードウェア依存（FMA やプラットフォームの `libm` を使用）である関数もあれば、不純でありながら FP 決定的（浮動小数点演算を決定性サブセットに制限しつつログを出力する）な関数もあります。

| パス | 推奨設定 |
|---|---|
| コンセンサスブロックハッシュ / ステートルート計算 | `@deterministic_fp(strict)` |
| ホロン密度行列上の CPTP / Lindbladian ステップ | `@deterministic_fp(strict)` |
| STARK / Halo2 トレース多項式生成 | `@deterministic_fp(strict)` |
| 再現可能ビルド向け数値カーネル | `@deterministic_fp(strict)` |
| 性能重視の UI レンダリング、シミュレーションのホットループ | 注釈なし（FMA とネイティブ演算を許可） |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### 最適化 — `@inline`、`@cold`、`@hot`、`@vectorize`、`@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` は、ループまたは関数に対して `@vectorize`、`@vectorize(force)`、または `@vectorize(width: N)` を受け付けます。
- `@unroll(N)` および `@unroll(full)` は**ループ**に適用されます（`@no_unroll` は展開を無効にします）。
- 競合するペア（`@cold` + `@hot`、`@cold` + `@inline`、`@likely` + `@unlikely`、`@vectorize` + `@no_vectorize`、`@unroll` + `@no_unroll`）は `W0402` を出力します。

### テスト — `@test`、`@property`、`@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### 条件付きコンパイル — `@cfg` {#conditional-compilation-cfg}

1 つの宣言に重ねられた条件は、すべてが成立しなければなりません。直和型のケース（バリアント）に付けられた条件は、そのケースが存在するかどうかを制御します。名前付きペイロードフィールドに付けられた条件は、コンストラクタとパターンで利用可能なフィールドを制御します。

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

macOS では `Data` はフィールドを 1 つ持ち、`Darwin` が利用可能です。Windows では `Data` は `extra` も持ち、AArch64 上では `ArmWindows` が利用可能になります。

`@cfg` は宣言に限定されません。**文のブロック**や **`implement` ブロック内のメソッド**もゲート制御でき、**`Bool` 値**として読み取ることもできます：

```verum
fn tune() {
    // 文ブロック：除外されたブロックはコンパイルも型チェックも行われないため、
    // プラットフォーム固有の名前を参照できます。
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // 値の位置：述語自体の真理値。
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

ゲート制御されたブロックは**文**であり値を生成しないため、`@cfg` ブロックの並びを関数の末尾式（tail expression）にすることはできません：

```verum
// 誤り — 本体が 2 つの文で構成されているため、`pick` は Unit を返します：
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

明示的な `return` 文（および列挙外のプラットフォーム向けのフォールバック末尾式）を使用するか、各分岐が値である場合は述語を `if` 式に引き上げてください：

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

`implement` ブロック内では、プラットフォームごとのメソッド定義を直接ゲート制御します：

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

除外された本体は型チェックの前に破棄されるため、そのターゲット固有のインポートや組込み関数を使用できます。ゲート制御されたブロックでのみ必要となるインポートには、対応する `@cfg(...)` を付与してください。

### シリアライズ支援 {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### バリデーション {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### ドキュメント {#documentation}

`///` コメントは `@doc("...")` に脱糖されます。ドキュメントをプログラムで生成する場合は、`@doc("...")` を明示的に付与してください。

### プログラム抽出 {#program-extraction}

```verum
// 構成的証明を実行可能なコードとして抽出（デフォルトの Verum ターゲット）。
@extract
public fn double(n: Int) -> Int { n + n }

// Lean 4 へ抽出。
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 証明検査済みの表層シグネチャを保ったまま、
// 検証済み仕様を実行時組込み関数にバインド。
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

**[検証 → プログラム抽出](/ja/docs/verification/program-extraction)** および **[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry#program-extraction)** を参照してください。

## 属性の対象 {#attribute-targets}

登録されているすべての属性には、注釈可能な AST 対象（関数、型、フィールド、バリアント、`implement` ブロック、プロトコル、モジュール、ループ、文、式、パラメータ、または static）が定められています。

コンパイラは対象ルールを直接強制します：

- 関数に `@repr(...)` を適用すると、`verum check`、`verum verify`、および `verum run` のすべてで**無条件に拒否**されます：

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- その他の対象不一致では `W0401`（`@name is not valid on <target>`）が出力され、未知の属性名では `W0400`（厳格なバリデーションモードでは `W0402`）、競合では `W0402`、重複不可の属性の重複では `W0403` が出力されます。

各属性で許可されている対象については、**[属性レジストリ](/ja/docs/reference/attribute-registry)** を参照してください。

## カスタム属性 {#custom-attributes}

コンパイル時ハンドラは、標準のメタコンテキスト（`AstAccess`、`TypeInfo`、`CompileDiag`、`Hygiene`）を使用して `meta fn` 宣言として記述し、`@derive_macro("Name")`、`@tagged_literal("tag")`、または `@interpolation_handler("name")` で登録します。助言的属性は `core.meta.attribute.Attribute` を通じて直接参照することもできます。

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // コンパイル時に `content` を検証し、`quote { ... }` 経由でトークンを出力します。
    quote { Bytes.from_hex($content) }
}
```

登録モデルと展開モデルの全体については、**[メタプログラミング](/ja/docs/language/meta/overview)** および **[4 種類のマクロ](/ja/docs/language/meta/macro-kinds)** を参照してください。

## スタッキング {#stacking}

複数の属性は、1 つの宣言に対して上から順に積み重ねることができます：

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

コンパイラはスタック内のすべての属性を対象要素に対して検証し、競合や重複不可の重複がないかチェックします。
