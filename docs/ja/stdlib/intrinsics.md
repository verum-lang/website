---
sidebar_position: 5
title: "intrinsics（組み込み関数）"
description: "コンパイラ組み込み関数 — 算術、ビット演算、浮動小数点、メモリ、アトミック、テンソル、GPU、ランタイム、および低レベルハードウェア演算。"
status: partial
status_detail: "インタープリタおよびネイティブの適合性カバレッジは arithmetic、bitwise、conversion、float、memory、atomic、control、type_info、simd、tensor、および gpu 組み込み関数に及び、サブモジュールごとの Tier-1 AOT ギャップは INVENTORY.md に記録・追跡されています。"
locale: "ja"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/ja/docs/stdlib/intrinsics"
---

# `core.intrinsics` — コンパイラ組み込み関数 {#core-intrinsics-compiler-intrinsics}

Verum コードと CPU／ランタイム操作を結ぶ、コンパイラ提供のブリッジです。より高水準な標準ライブラリモジュールは、これらを安全な API でラップしています。このページでは、ランタイム開発者、ドライバ作成者、マイクロ最適化の専門家向けに生のインターフェースを列挙します。

## 高水準の標準ライブラリ API を優先する {#prefer-high-level-apis}

ほとんどのアプリケーションコードでは、`core.intrinsics.*` を直接呼び出すのではなく、安全な高水準ラッパーをマウントして使用してください。

| 組み込み関数の領域 | 代わりに使用する高水準モジュール |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | [`core.base`](./base) の `Int`、`Float`、`UInt*`、`Int*` の固有メソッド |
| `float`（初等三角関数、指数関数、平方根、丸め） | [`core.math`](./math) |
| `atomic`（ロード、ストア、CAS、フェンス） | [`core.sync`](./sync) の `AtomicInt`、`AtomicBool`、`AtomicPtr`、`MemoryOrdering` |
| `memory`（割り当て、コピー、未初期化） | [`core.base`](./base) および [`core.mem`](./mem) の `Heap<T>`、`Shared<T>`、`MaybeUninit<T>` |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd)、`core.math.tensor`、および [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) および [`core.runtime`](./runtime) |

## 組み込み関数グループの選択 {#choosing-an-intrinsic-group}

高水準な標準ライブラリラッパーでは表現できない低レベルなランタイム、アロケータ、またはカーネルプリミティブを実装する際は、この選択表を使用してください。

| 用途 | 組み込み関数サブモジュール | Ring | 注記 |
| --- | --- | --- | --- |
| チェック付き、ラップ、飽和、またはワイド整数算術 | `core.intrinsics.arithmetic` | Ring 0 | `Int`/`UInt*` 固有演算を支えるビット幅に厳密なプリミティブ |
| シフト、ローテート、ファネルシフト、`clz`/`ctz`/`popcnt`、バイトスワップ | `core.intrinsics.bitwise` | Ring 0 | Tier 0 と Tier 1 全体で決定論的 |
| IEEE 754 丸め、FMA/FMS、分類、ビット再解釈 | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | 移植性の高いスカラー数学には `core.math` を優先 |
| ロックフリーなロード、ストア、CAS、RMW 操作、メモリ／コンパイラフェンス | `core.intrinsics.atomic` | Ring 0 | `core.sync`（`AtomicInt`、`AtomicBool`、`AtomicPtr`）を優先 |
| 生ポインタコピー、`uninit`/`zeroed`、volatile ブロック、スライスの生操作 | `core.intrinsics.memory` | Ring 0 | レイアウトウィットネスを保持；`core.mem` の安全なラッパーを優先 |
| コンパイル時の型レイアウト（`size`、`alignment`、`stride`、`needs_drop`） | `core.intrinsics.type_info` | Ring 0 | 宣言が所有するレイアウトプロパティ |
| 分岐ヒント、トラップ、`catch_unwind`、ターゲットメタデータ、`spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | OS RNG およびアンワインド境界 |
| ベクトルレーン、不透明テンソル操作、および GPU デバイス／ストリームカーネル | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | `core.simd` および `core.math.tensor` を優先 |
| 直接的なランタイム ABI フック（非同期、CBGR、生メモリ、同期、TLS、スクリプティング） | `core.intrinsics.runtime.*` | Ring 0 | 内部ランタイム境界；`core.async`/`core.runtime`/`core.sys` を使用 |
| アーキテクチャ固有レジスタ、CPU 機能、カーネルおよび MMIO 操作 | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`、`aarch64`、および `kernel` は `@llvm_only`；`mmio` は両 Tier で実行可能 |

## クイックスタート {#quick-start}

チェック付き算術、ビット幅に厳密なビットカウント、および宣言が所有する型レイアウトプロパティを直接呼び出します。

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### リング階層: Ring 0 と Ring 1 {#ring-layering-ring-0-vs-ring-1}

| サブツリー | Ring | 理由 |
|---|---|---|
| `core.intrinsics`（`arithmetic`、`bitwise`、`float`、`atomic`、`memory`、`type_info`、`conversion`、`control`、`platform`、`simd`、`tensor`、`gpu`、`runtime.*`） | **Ring 0（`primitive`、cohesive）** | `core.base`（`Maybe`、`Result`）および `core.types` と相互依存する、コンパイラ認識コアプリミティブ群。 |
| `core.intrinsics.lowlevel`（`x86_64`、`aarch64`、`kernel`、`mmio`） | **Ring 1（`platform`、cohesive）** | ハードウェア機能プローブ（`lowlevel.aarch64`）が `core.sys.linux.auxv` を読み取り、`core.sys` がこれらの組み込み関数上に直接構築されているため。 |

| カテゴリ | モジュール / ファイル | 役割 |
|---|---|---|
| [算術](#arithmetic) | `arithmetic.vr` | チェック付き、ラップ、飽和、オーバーフロー検出、およびワイド整数・数値算術 |
| [ビット演算](#bitwise) | `bitwise.vr` | ビット操作、シフト、ローテート、ファネルシフト、ポピュレーション・ゼロカウント、バイト・ビットスワップ |
| [浮動小数点](#float) | `float.vr` | 初等数学、丸め、FMA/FMS、IEEE 754 分類およびビット再解釈 |
| [アトミック](#atomic) | `atomic.vr` | ジェネリックおよびビット幅型付きのアトミックロード、ストア、CAS、RMW 操作、メモリ・コンパイラフェンス |
| [メモリ](#memory) | `memory.vr` | 一括・型付きコピー、生ポインタ、スライス、`uninit`/`zeroed`、`list_storage_move`、volatile ブロック |
| [型情報](#type-info) | `type_info.vr` | コンパイル時レイアウトプロパティ（`size`、`alignment`、`stride`、`bits`、`id`、`name`）、`needs_drop`、`min_align` |
| [変換](#conversion) | `conversion.vr` | 数値キャスト、`bitcast`、エンディアンバイト変換、IEEE 754 ビットコーデック |
| [制御](#control) | `control.vr` | 分岐ヒント（`likely`/`unlikely`/`expect`）、`trap`/`abort`/`panic`、`catch_unwind`、OS RNG |
| [プラットフォーム](#platform) | `platform.vr` | ターゲットクエリ（`is_debug`、`target_os`/`arch`、`target_has_atomic`/`feature`）、`rdtsc`/`rdtscp`、`spin_hint` |
| [SIMD](#simd) | `simd.vr` | レーンレベルのベクトルスプラット、抽出・挿入、シャッフル、算術、リダクション、マスク |
| [テンソル](#tensor) | `tensor.vr` | 不透明ハンドルテンソル生成、形状、線形代数、リダクション、畳み込み、正規化 |
| [GPU](#gpu) | `gpu.vr` | デバイス管理、割り当て、転送、ストリーム、イベント、グラフキャプチャ、カーネル起動 |
| [ランタイム](#runtime) | `runtime/*.vr` | 非同期操作、CBGR、I/O エンジン、生メモリ、OS システムコール、スクリプティング、同期、テキスト、Tier、時刻、TLS 向けのランタイム ABI |
| [低レベル](#low-level) | `lowlevel/*.vr` | Ring 1 アーキテクチャ固有ハードウェア組み込み関数（`x86_64`、`aarch64`、`kernel`、`mmio`） |

組み込み関数宣言でよく目にするアノテーション:
- `@intrinsic("…")` — 宣言を登録済みの VBC 組み込み関数キーにバインドします。
- `@llvm_only` — LLVM へローワリングされる場合にのみ利用可能です（VBC インタープリタでは利用不可）。
- `@inline(always)` — コンパイラが常にインライン展開します。
- `@target_feature(enable = "…")` — 特定のターゲット CPU 機能を必要とします。

---

## 未登録の組み込み関数キー {#unimplemented-intrinsic-keys}

未登録の `@intrinsic` キーで宣言された関数はフェイルクローズで動作します。ユーザーコードのコンパイル時には未知のキーについて警告が出力され、実行時に呼び出されるとプレースホルダ値を返すのではなく、欠落しているキー名を示すランタイムトラップが発生します。

`core/` 内で宣言されている `verum.*` 名前空間の組み込み関数キー（`verum.io.write_stderr`、`verum.process.exit`、`verum.x25519.scalar_mult`）はすべて VBC レジストリに登録済みであり、標準ライブラリに未実装の `verum.*` キーは 0 件です。暗号プリミティブ（SHA-2、SHA-3/SHAKE、BLAKE3、Ed25519、NIST P-256、および耐量子方式）、TLS 1.3、QUIC、HTTP/3、決定論的 IEEE 754 浮動小数点演算（`core.math.ieee754_deterministic`）、SPIFFE アイデンティティ、Kubernetes、およびシークレットストアクライアント（`core.security.secrets`）は、未実装のホスト組み込み関数ではなく、登録済み VBC プリミティブ上の純粋な Verum で実装されています。

言語および標準ライブラリのプリミティブは、プロジェクト独自の C/C++ シムを一切用いずに、インタープリタとネイティブ LLVM バックエンドによって直接ローワリングされる登録済み VBC 組み込み関数として実装されています。ターゲット選択および実行 Tier による制約が適用されます（例えば、`@llvm_only` ハードウェア組み込み関数は VBC インタプリタでは利用できません）。選択したターゲットに固有の組み込み関数診断については、[CLI ツール](/ja/docs/tooling/cli) を参照してください。

## サブモジュール別の適合性ステータス {#conformance-status-by-submodule}

ステータスは [ステータス規約](./status-convention.md) に従い、適合性スイートは `core-tests/intrinsics/<module>/` に配置されています。

| サブモジュール | ステータス | 適合性スイートと注記 |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — ジェネリックな checked および saturating 整数演算は宣言されたオペランド幅を尊重します。その他の操作ファミリには個別の検証が必要です。 |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — コアのシフト、ローテート、ビットカウント、スワップはカバーされています。一部の回帰テストは引き続き追跡中です。 |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — 初等関数、丸め（`RoundEvenF64` 経由の `roundeven`/`rint`/`nearbyint`）、極値（`minimum`/`maximum`）、および分類ヘルパーは両 Tier でカバーされています。多相浮動小数点符号反転（`fneg`/`fms`）は AOT ローワリングにおいて引き続き制限があります。 |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — 値レベル操作および生ポインタブリッジ；`uninit<T>()` と `zeroed<T>()` は両 Tier でジェネリック実体化をまたいで宣言済み格納レイアウトメタデータ（`InitMemory`）を保持します。 |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — インタプリタスイートは load/store/RMW/CAS/フェンスを検証します。AOT の compare-and-swap `(observed, succeeded)` タプル処理および `List` バッキングの生ポインタによるアトミック格納は引き続き部分的です。 |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — 型プロパティは両 Tier で宣言ウィットネスを保持します。`needs_drop<T>()` は宣言された破棄計画を読み取り、不完全なウィットネスを拒否します。 |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — [バイト変換の制限](#byte-conversion-limitations) を参照してください。Float32 のビット再解釈にも AOT の制限があります。 |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — 分岐ヒント、ノーオペレーション、および OS 乱数ヘルパーはインタプリタ下でパスします。`catch_unwind` によるパニックペイロード回復および算術演算下でのジェネリック `expect<T>` アンボックス化は引き続き制限があります。 |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — ターゲットメタデータ、アトミック機能、CPU 機能クエリ、`rdtsc`/`rdtscp`、`spin_hint`。 |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — インタプリタは完全な CPU カーネルを実行します。AOT はコアグループをローワリングし、未対応操作では明示的にトラップします。 |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` は現在単一レーンスカラーフォールバックにローワリングされます。`gpu` には完全なバックエンド適合性が不足しています。 |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` は両 Tier で動作します。`x86_64`、`aarch64`、および `kernel` は特権命令／`@llvm_only` であり、インタプリタでは利用できません。 |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — Tier クエリ、クロック、生メモリ、CBGR、futex/スピンロック/フェンス/WaitGroup、および TLS スロットをカバーするランタイムブリッジスイートがインタプリタ下でパスします。 |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — 低レベル UTF-8 およびテキストエンコーディングのランタイムブリッジはインタプリタ下でユニット／プロパティスイートをパスします。一部の統合パスは引き続き部分的です。 |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — 低レベル I/O エンジンおよび OS システムコールの組み込み関数ブリッジは未検証のままです。 |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — インタプリタは結果分類、`last_error_kind`、グローバル変数、サンドボックス燃料、および `List` マーシャリングをカバーします。コンパイラフックのない AOT はエラー種別 `4` を報告します。 |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — 生 ABI 宣言。`core.async` および `core.sys` の型付きラッパーを優先してください。 |
| `mod` アンブレラ | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — ワイルドカードの中括弧マウントよりも明示的な再エクスポートリストを優先してください。 |

未解決の横断的な制限事項: Tier-0 チェック下での生ポインタ参照外し、アンブレラの中括弧ワイルドカードマウントの非決定的な解決、算術スイート以外の一部プリコンパイル済みジェネリック組み込み関数本体、プリコンパイル済み自由関数の `USize`/`ISize` パラメータに対する裸の `Int` リテラルの型変換、`const` アイテム上での `@cfg` フォールバック分岐選択、および高並列インタプリタテスト実行時のテスト間状態分離。

---

## 算術 {#arithmetic}

制約なしの `<T>` または `<T: Integer>` に対するジェネリック算術です。checked / wrapping / saturating / overflowing の各セマンティクスを複数の形式で提供します。

同じ型の整数引数に対して、`checked_add`、`checked_sub`、`checked_mul` は正確な結果がその型の範囲外になる場合に `None` を返します。対応する `saturating_add`、`saturating_sub`、`saturating_mul` は結果を最も近い境界値にクランプします。例えば、`UInt8` として 250 と 10 を加算すると、checked 加算では `None`、saturating 加算では 255 になります。`Int64` オペランドでは、同じ呼び出しが `Some(260)` と 260 を返します。

```verum
// 基本演算
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Checked — Maybe<T> を返す; オーバーフロー時は None
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// オーバーフロー報告 — (result, overflowed: Bool) を返す
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// Wrapping — 剰余算術、オーバーフローなし
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// Saturating — T.MIN / T.MAX でクランプ
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// 比較
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// ワイド算術
widening_mul<T: Integer>(a, b) -> (T, T)          // 下位, 上位
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// ユーティリティ
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` は、宣言された整数幅における符号なし積の下位半分と上位半分を返します。`widening_mul_signed` は両方のオペランドをその幅の符号付き 2 の補数値として解釈します。`carrying_add` と `borrowing_sub` は、引数が符号付き型であっても、同じ幅で符号なしのキャリーまたはボローを返します。例えば、2 つの `255_u8` 値を乗算すると `(1_u8, 254_u8)` が生成されます。ワード演算は、`core.base.protocols.Integer` を通じてプリミティブ整数およびその透過エイリアスを受け入れます。`T: Integer` のとき、`as T` による `UInt128` 値の変換は変換先の幅と符号有無を使用します。例えば、`254_u128` は `Int8` では `-2_i8`、`UInt8` では `254_u8` になります。ユーザー定義レコードは、`Mul` などの演算子プロトコルを用いて算術演算を提供できます。

ホットパスでのジェネリック展開を避けるため、幅固有のバリアント（例: `wrapping_add_u32`、`saturating_mul_u8`）も提供されています。

### トラップする形式におけるパニック条件 {#panic-conditions-on-the-trapping-forms}

`checked` / `wrapping` / `saturating` ではない演算は、以下の入力に対してパニックします。パニックせずに回復するには `checked_*` ファミリを使用してください。

| 演算 | パニック条件（符号付き整数 T） | 浮動小数点の挙動 |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | オーバーフロー / アンダーフロー | IEEE 754 — `±inf` に飽和 |
| `div` | `b == 0`、**および** `T.MIN / -1`（数学的結果が表現不能） | `x / 0.0 = ±inf`、`0.0 / 0.0 = NaN` |
| `rem` | `b == 0`、`T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN`（数学的結果 `\|T.MIN\|` が表現不能） | 符号反転 / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0`（`T.MIN / -1` の組はパニックせずラップする） | 該当なし |

`signum` は全域関数であり、整数に対して `-1` / `0` / `1` を返します。浮動小数点の NaN に対しては NaN を返します。符号なし T に対する `add` / `sub` / `mul` は各ビット幅における通常のモジュラ算術であり、オーバーフローでパニックすることはありません。

### 適合性ステータス — arithmetic（一部対応） {#conformance-status-arithmetic-partial}

スイート: `core-tests/intrinsics/arithmetic/`。

**`--interp` 下でのカバー範囲:** `add`、`sub`、`mul`、`div`、`rem`、`neg`、`abs`、`abs_signed`、`signum`、`checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`（および `_u64`）、`add_overflow`、`sub_overflow`、`mul_overflow` および `overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`、`wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`（`Int`）および幅固有の `wrapping_*_u8`/`_i8`/`_u32`、`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` および `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`、`widening_mul`、`widening_mul_signed`、`carrying_add`、`borrowing_sub`、比較ラッパー（`eq`/`ne`/`lt`/`le`/`gt`/`ge`）、ならびに整数ユーティリティ（`leading_sign_bits`、`ilog2`、`ilog10`、`is_power_of_two`、`checked_next_power_of_two`、`wrapping_next_power_of_two`）。専用の VBC オペコードを持たない演算（`checked_rem`、`checked_shl`/`shr`、`overflowing_neg`/`shl`/`shr`、`saturating_div`、`widening_mul[_signed]`、`carrying_add`、`borrowing_sub`、`leading_sign_bits`、`ilog10`、`is_power_of_two`、`checked_next_power_of_two`、`wrapping_next_power_of_two`）は、`core/intrinsics/arithmetic.vr` 内で純粋な Verum 本体として直接実装されています。明示的な `mount X.{name}` 宣言は、未マウントのオーバーロードと衝突することなくマウントされた組み込み関数名を直接束縛します。ジェネリック自由関数 `min`、`max`、`clamp` は、整数型と浮動小数点型全体で正確な順序付けを行うためにジェネリック比較組み込み関数（`le` / `ge`）を通じてローワリングされます（`x.min(y)`、`x.max(y)`、`x.clamp(lo, hi)` と一致）。

**既知の制限:**

- **ネスト呼び出しのディスパッチ:** `mul(a, add(b, c))` のようなネストしたジェネリック組み込み関数呼び出しでは、外側の呼び出しが誤ってディスパッチされる場合があります。ネストしたジェネリック式では演算子形式（`==`、`<`、`+`、`*` …）および幅固有の組み込み関数（`saturating_add_u32` …）を優先して使用してください。

---

## ビット演算 {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // ファネルシフト

clz<T>(a) -> Int            // 先頭ゼロビット数
ctz<T>(a) -> Int            // 末尾ゼロビット数
popcnt<T>(a) -> Int         // 立っているビット数 (ポピュレーションカウント)
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

サイズ付きバリアント: `clz_u32`、`ctz_u64`、`popcnt_u64` など。

すべてのジェネリック形式は **64 ビット幅** で動作します（実行時の VBC 整数値は i64 であり、[算術](#arithmetic) と同じモデルです）。`_u32` のカウントバリアントは幅を正確に扱います。`clz_u32` は 32 ビットキャリアの余剰分を差し引き（`clz64(x) - 32`）、`ctz_u32` はガードビットを設定する（`ctz64(x | 1<<32)`）ことで、すべてゼロのワードでも `64` ではなく `32` を返します。

`byte_swap_bits` は各バイト*内*のビット順を反転させます（バイト位置は変わりません）— すなわち恒等式 `byte_swap_bits = bswap ∘ bitreverse` です。`ashr` は符号拡張を行い、`lshr` はゼロ埋めを行います。修飾なしの `shr` は算術シフトです。

### 適合性ステータス — bitwise（一部対応） {#conformance-status-bitwise-complete}

スイート: `core-tests/intrinsics/bitwise/`。`verum test --interp` と `verum test --aot` の両方が、ブール代数の法則（交換律、結合律、ド・モルガンの法則、分配律、べき等律）、ビット操作の不変条件（対合性、popcnt 保存性、ローテート逆元）、幅正確な `clz_u32`/`ctz_u32`、論理および算術右シフト（`lshr`/`ashr`）、および `byte_swap_bits` を含む公開 bitwise サーフェスを検証しています。一部の回帰テストは適合性インベントリで引き続き追跡中です。

通常の AOT ビルドモードでは、標準ライブラリの `core` cog は埋め込み済みのプリコンパイル済みアーカイブから提供されるため、ネイティブコード生成は到達可能な関数のみをコンパイルします。

---

## 浮動小数点 {#float}

```verum
// 初等関数
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// 丸め
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// 融合積和演算
fma<T>(a, b, c) -> T       // 単一丸めの a*b+c
fms<T>(a, b, c) -> T       // a*b-c

// 符号 / 絶対値
copysign<T>(mag, sign) -> T
minnum / maxnum            // NaN を扱う IEEE 754
minimum / maximum          // 符号付きゼロを考慮
fmod / remquo              fabs / fneg

// 三角関数
sin / cos / tan / asin / acos / atan / atan2 / sincos

// 双曲線関数
sinh / cosh / tanh / asinh / acosh / atanh

// 分類
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

`Float32` と `Float64` に対して、`exp10(x)` は 10 の `x` 乗を計算します。どちらの符号のゼロでも 1 を返します。負の無限大は正のゼロを、正の無限大は正の無限大を返します。

`remquo(x, y)` は IEEE 剰余と `Int` を返します。商は最も近い整数に丸められ、中間の場合は偶数に丸められます。整数結果には商の絶対値の下位 7 ビットと商の符号が保持されます。剰余がゼロの場合は `x` の符号が保持されます。NaN 入力、無限大の被除数、またはゼロの除数の場合は `(NaN, 0)` を返します。有限の被除数と無限大の除数の場合は `(x, 0)` になります。

### IEEE 754 ビット操作 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

実行時モデル: VBC の浮動小数点数は IEEE **f64** です（実行時に Float32 は f64 に拡張されます）。ジェネリック形式は自然に f64 ベースであり、`_f32`/`_f64` はそれぞれの幅を保持します。ほとんどの関数は `MathExtended` オペコード経由でディスパッチされます（約 2 ns）。

### 適合性ステータス — float（一部対応） {#conformance-status-float-partial}

スイート: `core-tests/intrinsics/float/`。両 Tier で初等数学、最近接偶数丸め（`MathSubOpcode::RoundEvenF64` 経由の `roundeven`、`rint`、`nearbyint`）、`trunc`（`trunc_f64` 経由）、極値（`minimum`、`maximum`）、分類述語（`is_subnormal`、`is_sign_negative`、`is_sign_positive`）、`expm1`、`log1p`、`hypot`、`cbrt`、`powi`、および IEEE-754 定数（`epsilon`、`min_positive`、`max_float`）が登録・ローワリングされています。

**既知の制限 — AOT のみ（インタプリタはパス）:** 多相浮動小数点符号反転（`fneg`/`fms`）は AOT ローワリングで浮動小数点数の符号を反転しません。

---

## アトミック {#atomic}

`MemoryOrder` には `Relaxed`、`Acquire`、`Release`、`AcqRel`、`SeqCst` の 5 つのバリアントがあります。すべての操作が明示的な順序指定を取ります。

| 操作 | ジェネリック境界 | 格納領域と結果 |
|---|---|---|
| `atomic_load` | `T: Atomic` | `&T` を読み取り、`T` を返す |
| `atomic_store` | `T: Atomic` | `&mut T` に値を書き込む |
| `atomic_xchg` | `T: Atomic` | `&mut T` を介して交換し、古い値を返す |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | `&mut T` を介して比較交換し、`(T, Bool)` を返す |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | `&mut T` を介して更新し、古い値を返す |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | 符号付き比較を用いて古い値を返す |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | 符号なし比較を用いて古い値を返す |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | ビット演算更新を行い、古い値を返す |

比較交換（compare-and-exchange）は、成功時と失敗時の順序指定を別々に取ります。weak バリアントはスプリアスに（擬似的に）失敗することがあります。`atomic_fence(order)` および `compiler_fence(order)` は格納先オペランドを持たないフェンスを提供します。

`Atomic` と `Integer` は独立したケイパビリティです。整数算術には 128 ビット値が含まれますが、標準的なアトミック実装がカバーするのは最大 64 ビットまでのスカラー幅です。`target_has_atomic<T>()` は選択されたターゲットに対するサポートを確認します。プロトコル実装があるだけでは、ターゲットサポートやロックフリー性は保証されません。

11 個のジェネリック RMW 操作（`atomic_xchg`、`atomic_add`、`atomic_sub`、`atomic_and`、`atomic_nand`、`atomic_or`、`atomic_xor`、`atomic_max`、`atomic_min`、`atomic_umax`、`atomic_umin`）には幅を保持する直接のレジストリエントリ（`DeclaredAtomicRmw`）がありますが、`atomic_load`、`atomic_store`、`atomic_cmpxchg`、および `atomic_cmpxchg_weak` は依然として 64 ビット VBC 操作へエイリアスされるため、より狭い格納領域には明示的な幅指定プリミティブを使用してください。また、チェッカが格納参照のプロヴェナンス（来歴）を確定する過程で、ジェネリックな転送関数が `E312` で拒否される場合もあります。これらの制限は、ターゲットケイパビリティクエリとは独立に、ジェネリックラッパーのパスに存在します。[組み込み関数ディスパッチ実装](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs) を参照してください。

### VBC 直接のビット幅固有プリミティブ {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Int サイズ（プラットフォームポインタ幅） {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

すべての `atomic_cas_*` 組み込み関数は `(T, Bool)` — `(observed_value, succeeded)` を返します。成功時は `observed == expected` であり `desired` が格納されます（`succeeded == true`）。失敗時は `observed` が現在のセル値でありセルは変更されません（`succeeded == false`）。`ORDERING_*` 定数は、幅型付き組み込み関数が消費する `UInt8` の強度ラダー（`Relaxed` = `0` … `SeqCst` = `4`）です。`MemoryOrder` ADT はそれらを覆う型付きサーフェスです。

### 適合性ステータス — atomic（一部対応） {#conformance-status-atomic-partial}

スイート: `core-tests/intrinsics/atomic/`。シングルスレッドの適合性テストは、インタープリタ上で `load`/`store`、`fetch_add`/`sub`/`and`/`or`/`xor`、`exchange`、compare-and-swap、およびフェンスの値セマンティクス（Read-Modify-Write の結果と返される直前の値）を検証します。アトミックなロード、ストア、コンペア・アンド・エクスチェンジ、および RMW 演算は、Tier 0 と Tier 1 の双方で呼び出し境界をまたいで露出したローカルスカラーレジスタとレコードフィールドのどちらに対しても一貫して動作し、互換性のないキャリア（マネージドヒープオブジェクトヘッダ、一致しないスカラー幅、回収済みの露出レジスタアドレス、非整数オペランド、読み取り専用借用を通じた書き込み）はメモリアクセス前に確実に拒否されます。

**既知の制限 — AOT のみ:** `List.as_mut_ptr()` から取得した生ポインタ経由でアトミック演算を実行する操作テストは、アトミック命令自体ではなく AOT の `List` バッキング生ポインタ格納パスに起因して AOT で失敗します（通常の `store` や `load` も含む）。`MemoryOrder` 型、`ORDERING_*` 定数、およびフェンスは両 Tier でパスします。スレッド間順序付けセマンティクスは並行性スイートの範囲です（ここでは対象外）。

---

## メモリ {#memory}

```verum
// 一括操作
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// 型付き操作
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // 重複時は未定義動作 (UB)
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // リークさせ、ドロップしない
transmute<S, D>(value: S) -> D                    // ビットを再解釈

// ポインタ操作
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// スライス (unsafe)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// 生の初期化
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// core.intrinsics.lowlevel.mmio の単一レジスタ操作
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// core.intrinsics.memory の unsafe ブロックおよびリスト格納領域操作
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// 兄弟ヘルパー: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// 参照変換
ptr_to_ref<T>(p: *const T) -> &T                   // null の場合は未定義動作 (UB)
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

`*const Byte` 上の生スライスは、指定されたアドレスから始まる連続したバイト列を読み取ります。バイト列をその場で書き込むには、`*mut Byte` を `slice_from_raw_parts_mut` に渡します。長さは要素数を数えます。所有者が `List<Byte>` である場合は、ビューがリストの格納レイアウトを保持できるよう、`as_slice()` または `as_mut_slice()` メソッドを使用してください。

`list_storage_move` は、排他的に借用された 1 つのリスト内で `count` 個の要素スロットを移動し、`()` を返します。どちらの範囲もリストの容量内に収まる必要があり、重複していても構いません。この操作は長さを変更せず、要素のクローンやドロップも行いません。呼び出し側は、どのスロットが初期化済みとして残っているかを追跡し、生存している各値がちょうど 1 回だけドロップされることを保証する必要があります。スロット間で参照を移動しても、元のライフタイムは保持されます。

直接の `@intrinsic("replace", slot, replacement)` 呼び出しは `core.base.memory.replace` と同じ検証済みスロット書き込み契約に従います。型チェッカーは引数個数を検証し、排他的可変スロット参照を要求し、置換値の型付けを確認し、呼び出し借用およびアフィン消費規則を強制し、検査付き参照のエスケープを拒否し、戻り値の旧ペイロード出所追跡を維持し、格納先スロットに対する格納済み借用の書き込み出所を保持します。

### 初期化の追跡 {#tracking-initialization}

スロットが値を保持しているかどうかを確認する必要がある場合は `Maybe<T>` を使用します。`is_some()` は生ストレージを読み取ることなくバリアントを確認します。`replace(value)` は `Some(value)` を格納して以前のオプション値を返します。`take()` は現在のオプション値を返し、`None` を残します。ゼロも有効なペイロードです。

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

`core.intrinsics.memory` において、unsafe 関数 `uninit<T>()` と `zeroed<T>()` は `T` を直接返し、両方の実行 Tier でジェネリック実体化をまたいで `T` の宣言済み格納レイアウト（`InitMemory`）を保持します。`uninit<T>()` から得た格納領域は、読み取りやドロップの前に初期化してください。`zeroed<T>()` の結果を値として使用できるのは、全ビットゼロのパターンが `T` にとって有効な場合のみです。

手動初期化には、`core.base.memory.MaybeUninit<T>` が初期化タグなしで単一の `T` をラップします。`as_mut_ptr()` を通じた書き込みを含め、成功した書き込みを自身で追跡してください。そのスロットに有効な `T` が含まれていることを確定した後にのみ、`assume_init()`、`assume_init_ref()`、`assume_init_mut()` を呼び出してください。生参照だけではその事実は確立できません。

このラッパーの `write(value)` は古いペイロードをドロップせずにスロットを上書きします。ラッパーをドロップしてもペイロードのデストラクタはスキップされます。格納領域を再利用または解放する前に、生存している値をムーブアウトするか、ちょうど 1 回だけドロップしてください。

### 生メモリとアライメント {#raw-memory-and-alignment}

`ptr_is_aligned<T>` を使用してアドレスを `T.alignment` に対してチェックします。このチェックは値を読み取ったりアドレスが生存していることを確立したりはしません。`T` の自然なアライメントを欠いている可能性があるアドレスの値には、`ptr_read_unaligned<T>` または `ptr_write_unaligned<T>` を使用してください。呼び出し側には、値全体をカバーする生存した読み取り可能または書き込み可能な領域が必要です。格納領域から読み取られた値は、宣言された型に対して有効な表現を持っていなければなりません。`volatile_copy` と `volatile_set` は `unsafe` ブロック内で呼び出してください。count は要素単位です。8、16、32、または 64 ビット幅の具象整数、`Float32`、`Float64`、`Bool`、あるいは `Char` を指定してください。開いた型パラメータや同じサイズのレコードでは要素型を確立できません。

ゼロ以外の count に対しては、アライメントされたポインタと、宛先に十分な書き込み可能領域を用意してください。コピーには初期化済みの読み取り可能なコピー元要素も必要です。重複する範囲も許可されます。自己コピーでも各 volatile 読み取りと書き込みが実行されます。count がゼロの場合はヌルポインタが許可されます。volatile アクセスはアトミック性や同期を提供しません。

生書き込みはその引数の所有権を移転し、以前の内容のデストラクタをスキップします。以前の所有者は先に解放してください。アフィン値を読み戻した後は、その所有者を 1 回消費し、古いバイト列を未初期化として扱ってください。複数フィールドを持つレコードは完全な Verum 値スロットを占有します。外部のワイヤフォーマットに対しては、個々のスカラーフィールドを読み取り、バイトオーダーを明示的に処理してください。

---

## 型情報 {#type-info}

格納レイアウトと識別には型プロパティを使用します。これらはジェネリック呼び出しや保存されたバイトコードを通じて正確な型引数を保持します。

| プロパティ | 結果 | 意味 |
|----------|--------|---------|
| `T.size` | `Int` | 宣言された格納サイズ（バイト単位） |
| `T.alignment` | `Int` | 要求される格納アライメント |
| `T.stride` | `Int` | アライメントされた配列要素ストライド |
| `T.bits` | `Int` | 宣言された格納サイズ（ビット単位） |
| `T.id` | `UInt64` | 1 つのリンク済みプログラム内で検査された識別子 |
| `T.name` | `Text` | 完全な型の診断用名称 |

サイズはエイリアスやジェネリック引数を含め、解決された宣言から導出されます。型の表記だけではそのレイアウトは決まりません。レイアウトメタデータの欠落はエラーとなり、デフォルトのマシンワードサイズにはなりません。

`T.id` は 1 つのリンク済みプログラム内で解決済みの完全な型を識別します。エイリアスはターゲットと識別子を共有し、ノミナル宣言とジェネリック引数は区別されたままになります。実装はコンパクトな識別子を受け入れる前に完全なキーを検証します。ウィットネスの欠落や衝突はエラーを発生させます。これらの数値は永続スキーマやビルドをまたぐ識別子ではありません。[型プロパティ](/ja/docs/language/type-properties#names-and-identifiers) を参照してください。

`T.name` はエイリアスを解決し、ノミナルな所有者とジェネリック引数を含みます。これは診断用テキストであり、一意なキーや値をキャストする権限ではありません。完全な計算コントラクトを VBC（Verum バイトコード）で利用できない呼び出し可能型や、未解決の射影は、消去された名前を割り当てられるのではなく拒否されます。

`core.intrinsics.type_info` はさらに 2 つのクエリをエクスポートしています:

- `needs_drop<T>() -> Bool` は、宣言が所有する実際の破棄計画がクリーンアップを実行するかどうかを報告します。フィールドまたはデストラクタの証拠が欠落している場合はエラーとなります。所有されるレコードは、フィールドがスカラーのみであってもクリーンアップを必要とします。
- `min_align() -> USize` は、宣言されたバイトレイアウトから最小プリミティブアライメントを取得します。


---

## 変換 {#conversion}

```verum
// 整数 ↔ 浮動小数点
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// 精度変換
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// ビットレベルの再解釈
unsafe fn bitcast<S, D>(x: S) -> D   // 等幅の数値スカラー

// バイトレイアウト
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// 幅固有: Int 入出力、2・4・8 バイト配列
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// エンディアン変換
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// ユーティリティ
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

整数または IEEE 浮動小数点値のビットを再解釈するには、`unsafe` ブロック内で `bitcast` を使用します。どちらの型引数も、等しいビット幅を持つ数値スカラーに解決されなければなりません。参照、レコード、ハンドルは、格納サイズが同じであるというだけでは数値スカラーとして機能しません。

固定の IEEE ペアには `f32_to_bits`、`f32_from_bits`、`f64_to_bits`、`f64_from_bits` を使用してください。インタープリタは自身の値タグと競合する binary64 NaN パターンを拒否します。リトルエンディアンターゲット上では、`to_le` と `from_le` がバイト順を保持し、`to_be` と `from_be` がバイト順を反転します。

### 適合性ステータス — conversion（一部対応） {#conformance-status-conversion-partial}

スイート: `core-tests/intrinsics/conversion/`。

バイト変換のサポートは、選択された数値宣言と実行バックエンドに依存します。[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr) 内の宣言が結果の形状を指定し、選択されたプロデューサがその格納方法も決定します。

### バイト変換の制限 {#byte-conversion-limitations}

macOS arm64 上の通常のインタープリタチェックでは、以下の形式についてすべての出力バイトが検証されています:

| 呼び出しと結果の束縛 | インタープリタ |
|---|---|
| `UInt64.to_be_bytes()`、推論された結果型 | ループ内でのインデックス読み取りを含め、期待されるバイト列がパスします。 |
| `UInt64.to_be_bytes()` または `UInt64.to_le_bytes()`、明示的な `[Byte; 8]` 結果 | 期待されるバイト列がパスします。 |
| 型付き `[Byte; 8]` リテラル | 期待されるバイト列がパスします。 |
| `[Byte; 2]` での `UInt16.to_be_bytes()`、または `[Byte; 4]` での `UInt32.to_be_bytes()` | 期待されるバイト列がパスします。 |

AOT の検証は別途残っています。焦点を絞った LLVM/JIT コントロールは選択された数値本体と配列呼び出し結果の格納をカバーしていますが、完全な AOT プログラム、逆変換、または任意の関数境界での使用までは確立していません。格納先が証明されていないネイティブコンシューマには、[文書化されたコンパイル拒否](/ja/docs/architecture/codegen#storage-of-array-call-results) が適用されたままです。

固定長バイト配列には単一の普遍的な格納レイアウトがありません。同一の配列シグネチャを持つ選択された関数が、パック済みまたはリスト裏付けの値を返すことがあります。結果を `[Byte; N]` に束縛すること自体は、それを連続したバイトバッファにコピーしません。宣言された戻り値型も、要素チェックの通過も、FFI にとって安全な生バイトポインタを確立するものではありません。ターゲットバックエンド上の実際のプロデューサおよびコンシューマについては、[バイトバッファ契約](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md) に従ってください。

[`Sha256.digest`](/ja/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests) も、内部のビッグエンディアン長変換を含め、通常のインタープリタ経由で既知解答入力に対して期待されるダイジェストを返します。その他のハッシュやネイティブでのダイジェスト実行には、それぞれ個別の検証が必要です。

Float32 のビット再解釈には別の AOT 制限があります。`f32_to_bits` と `f32_from_bits` が期待されるビットパターンではなく `0` を返すことがあります。

---

## 制御 {#control}

```verum
trap() -> !                         // アボート — 「実行されてはならない」
unsafe fn unreachable() -> !         // 未定義動作 (UB) ヒント
debugtrap()                          // ブレークポイント
nop()                                 // ノーオペレーションプレースホルダ
unsafe fn assume(cond: Bool)          // 最適化ヒント
likely(cond: Bool) -> Bool            // 分岐予測ヒント
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // 即時終了; アンワインドなし
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // OS 乱数生成器 (RNG)
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` は同期コールバックを実行し、その値を `Result.Ok` で返します。パニックを捕捉した場合、エラーは `IntrinsicPanicInfo` になります。`message()` を呼び出してそのテキストを借用し、`location()` を呼び出してオプションの借用された `IntrinsicSourceLocation` を取得します。発生箇所は `file()`、`line()`、`column()`、`offset()` で読み取ります。`panic_impl` エントリはファイル、行、列を供給し、オフセット 0 を記録します。[パニックペイロードテスト](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### 適合性ステータス — control（未検証） {#conformance-status-control-value-surface-both-tiers}

スイート: `core-tests/intrinsics/control/`（`verum test --interp` および `--aot`）。

**分岐ヒント**組み込み関数は意味的に透過です。オプティマイザを誘導しつつ、主オペランドをそのまま返します。`likely(c)` / `unlikely(c)` は `c` を返し、`expect<T>(v, hint)` は `v` を返します（ヒントは助言にすぎません）。

`likely`、`unlikely`、および `expect` は登録済みの `expect` 組み込み関数へローワリングされ、両方の実行 Tier で第 1 引数をそのまま返し、ヒントオペランドは助言情報としてのみ扱います。

カバー対象の操作には、分岐ヒントの恒等性（`Int` / `Bool` / `Text`）、`nop()` / `assume(true)` / `debug_assert(true)`、`random_float()` ∈ `[0.0, 1.0)`、`random_u64()`、および制御フローに埋め込まれたヒントが含まれます。

**既知の制限:** ジェネリックな `expect<T>` はボックス化表現で値を返すことがあり、その結果に対する算術演算（`acc + expect(i * i, 0)`）が誤った結果を生む場合があります。非ジェネリックな `likely` と `unlikely` ヒントは影響を受けません。

パニックペイロードテストは、シリアライズされたバイトコードからの実行を含め、インタープリタでの通常のコールバック完了と位置付きパニックの回復をカバーしています。発散およびプリフェッチ操作のカバレッジは引き続き部分的です。

---

## プラットフォーム {#platform}

ターゲット定数とビルドモード定数は、選択されたコンパイル構成を使用します。`is_debug()` はそのデバッグアサーションフラグに従い、`is_release()` はその補集合です。これらのクエリはコンパイラを実行しているマシンではなく、ターゲットを記述します。

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // コンパクトエンコーディング、platform.vr を参照
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // pause / yield 命令
```

x86_64 上では、`rdtscp()` がタイムスタンプカウンタと `IA32_TSC_AUX` を同時に読み取ります。補助値はオペレーティングシステムが選択するため、プロセッサ ID とは異なる意味を持つ場合があります。実行には CPUID の使用およびカウンタの読み取り権限が必要であり、RDTSCP を備えない CPU では失敗します。この操作はコア間の完全なメモリフェンスや同期を提供するものではありません。

`target_has_atomic<T>()` は、エイリアスを含む、宣言された整数型、ブール型、またはポインタ型に対するアトミック格納サポートを報告します。これは選択されたバックエンドのアトミック幅上限と VBC（Verum バイトコード）が実装する幅を組み合わせます。サイズが同じであってもレコードはアトミックにならず、未解決の型引数は拒否されます。ジェネリックバイトコードは型ウィットネスを保持し、実行ターゲットに対してそれを評価します。

`target_has_feature(feature: Text)` は、選択された CPU 機能カタログを完全一致の名前で照会します。無効化された名前や不明な名前は `false` を返し、ターゲットメタデータが利用できない場合はエラーとなります。CPU および機能オプションは、クエリとネイティブコード生成の双方を制御します。無効な CPU 名や機能トグルは拒否されます。

アトミック格納サポートはターゲットの実行モデルに従うものであり、共有メモリスレッディングを約束するものではありません。例えば、WebAssembly は `atomics` CPU 機能を持たないシングルスレッドモデルでアトミック格納操作をサポートできます。この区別が重要な場合は機能クエリを使用してください。これらの関数はサポート対象の `@cfg` 述語を拡張するものではありません。スタンドアロンの VBC 埋め込み環境はターゲットケイパビリティを明示的に供給する必要があり、欠落したケイパビリティから推測で回答を返すことは決してありません。

---

## SIMD {#simd}

レーンレベルのプリミティブ（`core/intrinsics/simd.vr`）です。より高水準な API は [`simd`](/ja/docs/stdlib/simd) にあります。

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// 水平リダクション
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// 要素ごとの算術演算
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// 比較およびマスク付き選択
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// ビット演算およびシフト演算
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## テンソル {#tensor}

**不透明ハンドル**（サーフェス上は `Int`）に対するランタイムテンソル計算です。`math.tensor` および自動微分スタックの基盤となります。インタープリタは CPU カーネル（`crates/verum_vbc/src/interpreter/tensor.rs`、SVD/QR/eig/einsum/conv2d を含む）を実行し、Tier 1 は C/C++ シムなしで LLVM IR へ直接ローワリングします。

**ワイヤ契約およびサブオペコード符号化。** すべてのテンソル組み込み関数は `[dst][mode?][arg-registers…]` のオペランドを持つ `Opcode::TensorExtended`（`0xFC`）を出力します。すべての値はインライン即値としてではなくレジスタで渡され、命令ストリームを進めるのは（各アームの読み取りではなく）オペランドバイトエンベロープです。これがエミッタ、インタープリタアーム、および AOT ローワリングによって共有される単一の権威仕様です。`TensorSubOpcode` 内では次のように定義されています。

- `TensorSubOpcode::BatchNorm` にはサブオペコード **`0xB9`** が割り当てられています。
- サブオペコードバイト **`0xFF`** は、拡張 `TensorExtSubOpcode` エスケープエンベロープ（`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`）用の `TENSOR_EXT_ESCAPE_SUB_OP` として恒久的に予約されています。`TensorSubOpcode::from_byte(0xFF)` は常に `None` を返し、`BatchNorm` のオペランドがエスケープエンベロープと衝突しないことを保証します。

### 要素のデータ型（`DTYPE_*` 定数） {#element-dtypes-dtype-constants}

これらを `tensor_new` / `tensor_fill` / `tensor_from_slice` / `tensor_cast` に渡します — これらはランタイムの `DType` バイトエンコーディングに対応しています:

| 定数 | ID | | 定数 | ID |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

読み取り（`tensor_get_scalar → Float`）および書き込み（`tensor_set_scalar`、fill、`from_slice` コピー）は、F32 および整数テンソルを含め、双方向で**データ型変換**を行います。ネイティブのテンソル確保、スライス初期化、および解放（`verum_tensor_free`）は、テンソルヘッダに格納された `u8` の `dtype` からバッキングバッファのバイトサイズ（`DTYPE_COMPLEX128` は要素あたり `16` バイト、スカラー dtype は要素あたり `8` バイト）を算出するため、確保幅と解放幅が常に一致します。

### オペコード表 {#op-code-tables}

| `tensor_unop` op | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod · 6 min · 7 max。
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge（Bool テンソル）。
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** · 5 var（axis &lt; 0 で全要素をリダクション）。
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min。

バイト値は VBC 命令定義内の `TensorUnaryOp`、`TensorBinaryOp`、`TensorReduceOp`、`CompareOp` によって定義されています。

### グループ別サーフェス {#surface-by-group}

```verum
// 生成                            // ファクトリ
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// 形状                            // インデキシング
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // ハンドルの List
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // ハンドルの List
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// 要素ごと                        // 線形代数
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// リダクション                    // 正規化
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // レーンごと
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // 安定な LSE
tensor_argmax(t, axis)  // → I64 インデックス TENSOR（axis<0 ⇒ フラット全体）
tensor_topk(t, k, axis) // → 降順ソートされた VALUES テンソル
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// 畳み込み（valid パディング、ストライド 1）
tensor_conv(input, kernel)     // 1 次元オペランドは自動的に NCHW へラップ
tensor_conv2d(input, kernel)   // NCHW 入力、OIHW カーネル

// 高度操作
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### 単一出力コントラクト {#single-output-contracts}

`.vr` サーフェスは 1 つのハンドルを返すため、各分解関数は文書化された**主因子**を返します: `tensor_qr → Q`、`tensor_svd → 特異値`、`tensor_lu → U`、`tensor_eig`/`tensor_eigh → 固有値`、`tensor_topk → 値`、`tensor_split → handle`（分割リストへのハンドルを返します）。複数因子の戻り値タプルはこの生ハンドルサーフェスでは公開されていません。すべての因子が必要な場合は `core.math.linalg` の分解関数を使用してください。

### Tier コントラクト {#tier-contract}

* **インタープリタ（Tier 0）** — 全サーフェス、CPU カーネル。適合性テスト: `core-tests/intrinsics/tensor`。
* **AOT（Tier 1）** — コアグループ（`new`/`fill`/`from_slice`/要素アクセス/`binop`/`unop`/`matmul`/`reduce`/`reshape`/`transpose`/`softmax`/`clone`）はネイティブ IR 本体へローワリングされます。その他のすべての操作は、未定義の extern ではなく未対応の操作名を示すランタイムトラップへローワリングされるため、未対応の操作はリンク時ではなく呼び出し箇所で失敗します。axis を考慮する reduce や softmax は、Tier-1 ローワリングが存在しない操作に含まれます。

### 既知の制限 {#open-defects}

| 制限事項 | ユーザーへの影響 |
|---|---|
| 行タイルと行列に対するブロードキャストが何も返さない | 操作の前にオペランドを明示的に拡張してください。 |
| `det` と `trace` が誤った値チャネル経由で応答する | 結果は使用できません。代わりに因数分解から計算してください。 |
| 事前コンパイル（AOT）時にリダクションとソフトマックスが `axis` を無視する | 全体に対してリダクションを行います。インタープリタ下では `axis` が尊重されます。 |
| テンソルに自動回収と `Display` フォーマットが未実装 | ネイティブテンソルは確保と `verum_tensor_free` のために内部の `dtype`/形状ヘッダメタデータを保持しますが、長時間ループでの自動回収は行われず、f-string 内では生ハンドルとして表示されます。 |
| 要素アクセスがビューのストライドを無視する | ビュー経由ではなく元の基底テンソル経由で読み取ってください。 |

---

## GPU {#gpu}

`math.gpu` および `@kernel` によって使用される低レベルオーケストレーション組み込み関数（`core/intrinsics/gpu.vr`）です。この生レイヤーのすべての関数は非ジェネリックであり、不透明な `Int` ハンドル／ステータスコードをやり取りします：

```verum
// デバイス管理
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// メモリ割り当て
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// 転送
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// ストリームとイベント
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// カーネル起動（6 引数: kernel_id, grid, block, shared_mem, stream, args）
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// グラフ API（キャプチャ + リプレイ）
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// デバイス列挙
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// プロファイリング
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## ランタイム {#runtime}

アクティブなランタイム機能を支える `core/intrinsics/runtime/` 配下のランタイム層組み込み関数です。構成済みのフレーバーについては [`runtime`](/ja/docs/stdlib/runtime) を参照してください。

### 非同期（`runtime/async_ops.vr`） {#async-runtime-asyncops-vr}

このモジュールは生のランタイム ABI を宣言しています。その不透明ハンドルは `Future` を実装しておらず、宣言があるだけではバックエンドのサポートは保証されません。

型付きのワンショットポーリング関数は `core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>` です。これは呼び出し元の `&mut Context` を用いて選択された `Future.poll` 実装を 1 回呼び出し、`Poll.Ready(value)` に対しては `Some(value)`、`Poll.Pending` に対しては `None` を返します。pending 状態の Future は後続の通知のために供給された Waker をクローンでき、ready 値は Future または Context から供給された参照のライフタイムを保持します。エグゼキュータは駆動しません。

生の `@intrinsic("future_poll_sync")` および `@intrinsic("exec_with_recovery")` 操作には実装がありません。これらの宣言への呼び出しは VM によって拒否され、AOT ローワリングも到達可能な未対応宣言を拒否します。これらの生操作から pending 結果や回復の成功を推論することはできません。ポーリングには型付き Future インターフェースを使用し、回復 API には独自の実装と検証が必要です。

`core.intrinsics` から再エクスポートされるその他の生宣言には、`spawn_with_env`、`executor_spawn`、`executor_block_on`、`default_executor`、`default_io_driver`、`global_allocator`、`middleware_chain_empty`、`single_thread_block_on`、`async_sleep_ms`、`async_sleep_ns`、`spawn_supervised`、`supervisor_log_escalation`、および `supervisor_set_parent` に加え、`RecoveryError`（`RawRecoveryError` から再エクスポート）と不透明ハンドルラッパー `RawJoinHandleOpaque`、`RawExecutorHandle`、`RawFutureHandle`、`RawSupervisorHandleOpaque`、`RawChildSpecOpaque`、`RawExecutionEnvOpaque`、`RawRecoveryContextOpaque`、`RawCircuitBreakerOpaque`、`RawIODriverHandle`、`RawMiddlewareChainOpaque`、`RawSingleThreadExecutorOpaque` があります。型付き API とその制限については [async](/ja/docs/stdlib/async) および [runtime](/ja/docs/stdlib/runtime) を参照してください。

### TLS（`runtime/tls.vr`） {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### システムコール（`runtime/syscall.vr`） {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### 時刻（`runtime/time.vr`） {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` は実行時に実行ホストへ問い合わせます。AOT ローワリングは Linux と macOS 向けの実装を提供しており、未対応のターゲットは拒否されます。オペレーティングシステムへの問い合わせ失敗は、捏造されたプロセッサ数ではなくエラーとして報告されます。

### 生メモリ（`runtime/mem_raw.vr`） {#raw-memory-runtime-memraw-vr}

生アドレス（`Int` ポインタ）のメモリ操作です — `core/intrinsics/memory.vr` の型付きポインタの下位にあるバイト粒度層です。アドレスは単なる整数（`cbgr_allocate` または FFI から取得）であり、すべてのオフセットはバイト単位です。

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // 非重複 (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // 重複安全 (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // value % 256 で埋める (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // memset_addr(dst, 0, n) 上のラッパー
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // 最初の NUL まで
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

`memcpy_addr`、`memmove_addr`、`memset_addr`、および `memcmp_addr` の `_addr` 接尾辞は、これらの `Int` アドレス関数を `core.intrinsics.memory` 内の型付きポインタ版 `memcpy`、`memmove`、`memset`、および `memcmp` 宣言と区別するためのものです。

### OS システムコール（`runtime/os.vr`） {#os-syscalls-runtime-os-vr}

`core.sys`、`core.io`、`core.net`、および `core.base.panic` を支える集中型のカーネル境界組み込み関数群です。宣言は `__*_raw` 命名規則を維持しており、Tier 0 は VBC ランタイムハンドラ経由でディスパッチし、Tier 1 はターゲットトリプルに基づく LLVM IR（Linux では `syscall`/`svc #0`、macOS では `libSystem`、Windows では `kernel32`/`ntdll`）を出力します。

| グループ | 関数 |
|---|---|
| **ファイル I/O** | `__file_open_raw(path, flags, mode)`、`__file_close_raw(fd)`、`__file_read_raw(fd, buf, len)`、`__file_write_raw(fd, buf, len)`、`__file_seek_raw(fd, offset, whence)`、`__file_size_raw(fd)`、`__file_delete_raw(path)`、`__mkdir_raw(path, mode)`、`__file_read_to_string_raw(path)`、`__file_write_string_raw(path, content)`、`__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`、`__tcp_listen_raw`、`__tcp_listen_v2_raw(host, port, backlog, flags)`（`TCP_LISTEN_FLAG_REUSEPORT = 1`）、`__tcp_local_port_raw`、`__tcp_accept_raw`、`__tcp_send_raw`、`__tcp_recv_raw`、`__tcp_close_raw`、`__udp_bind_raw`、`__udp_send_raw`、`__udp_recv_raw`、`__udp_close_raw` |
| **リアクタータイムアウト I/O** | `__io_wait_readable_raw(fd, timeout_ms)`、`__io_wait_writable_raw(fd, timeout_ms)`、`__tcp_accept_timeout_raw`、`__tcp_send_timeout_raw`、`__tcp_recv_timeout_raw`、`__tcp_connect_timeout_raw`、`__udp_recv_timeout_raw`（ステータス: `>0` 進捗、`0` 空/なし、`-1` EOF、`-2` タイムアウト、`-3` リアクターエラー、`-4` I/O エラー） |
| **時刻と生アロケーション** | `__time_monotonic_nanos_raw`、`__time_sleep_nanos_raw`、`__time_now_ms_raw`、`__alloc_raw(size, align)`、`__alloc_zeroed_raw(size, align)`、`__dealloc_raw(ptr, size, align)` |
| **プロセスと環境** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`、`__process_wait_raw(pid)`、`__fd_read_all_raw(fd)`、`__fd_close_raw(fd)`、`__ptr_read_i64(ptr, index)`、`__ptr_free(ptr)`、`__args_count_raw()`、`__arg_bytes_raw(index) -> &[Byte]`、`__environment_bytes_raw() -> List<Byte>` |
| **コンテキスト、defer、同期** | `__ctx_get_raw`、`__ctx_provide_raw`、`__ctx_end_raw`、`__defer_push_raw`、`__defer_pop_raw`、`__defer_run_to_raw`、`__defer_depth_raw`、`__mutex_{new,lock,unlock,trylock}_raw`、`__cond_{new,wait,timedwait,signal,broadcast}_raw`、`__gen_close_raw` |
| **Stderr と終了** | `write_stderr(s: &Text)`（`@intrinsic("verum.io.write_stderr")`）、`exit_process(code: Int) -> !`（`@intrinsic("verum.process.exit")`） |

### I/O エンジンとソケット（`runtime/io.vr`） {#i-o-engine-and-sockets-runtime-io-vr}

`core.io.engine`（Linux では `epoll`、macOS では `kqueue`、Windows では IOCP + WinSock）を支える低レベルレディネスマルチプレクサおよびソケットオプション組み込み関数群です：

```verum
// レディネスマルチプレクサ
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// ソケットオプション
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// エンジン仲介型非同期ソケット I/O
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### 組み込みスクリプティング（`runtime/scripting.vr`） {#embedded-scripting-runtime-scripting-vr}

人間工学に基づいた [`core.script`](/ja/docs/stdlib/script) API の下位にあるホスト対スクリプト VBC インタープリタバインディングです。アプリケーションコードでは `core.script` を優先して使用し、これらの組み込み関数はカスタムホストバインディングを構築する場合にのみ使用してください。ソースのコンパイルにはインストール済みのコンパイラフック（CLI および REPL で利用可能）が必要です。コンパイラフックを持たないストリップ済み AOT バイナリではエラー種別 `4`（`compiler-unavailable`）が報告されます。

| グループ | 型 / 関数 |
|---|---|
| **不透明ハンドル** | `RawScriptEngine`（`(Int)`）、`RawScriptOutcome`（`(*const Byte)`）、`RawScriptSession`（`(*const Byte)`）、`RawScriptWorld`（`(*const Byte)`） |
| **エンジンとサンドボックス** | `script_engine_new()`、`script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`、`script_engine_free(engine)` |
| **評価とリンク済みセッション** | `script_engine_eval(engine, source)`、`script_engine_call(engine, source, fn_name)`、`script_engine_call_args<T>(engine, source, fn_name, args)`、`script_engine_link2(engine, a, b)`、`script_engine_link(engine, sources)`、`script_session_call(session, fn_name)`、`script_session_free(session)`、`script_engine_stdout`、`script_engine_last_error`、`script_engine_last_error_kind`（`0` なし、`1` コンパイル、`2` 実行時、`3` エントリ未検出、`4` コンパイラ利用不可、`5` 内部エラー） |
| **結果検査** | `script_outcome_is_ok`、`script_outcome_kind`（`0` Nil、`1` Bool、`2` Int、`3` Float、`4` Text、`5` List、`6` Map、`7` 不透明）、`script_outcome_as_{int,float,bool,text}`、`script_outcome_error`、`script_outcome_stdout`、`script_outcome_free` |
| **コレクションマーシャリング** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`、`script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **グローバル変数とコールバック** | ホスト側: `script_engine_set_global_{int,text,bool,float,value}`、`script_engine_register(engine, name, f: fn(Int) -> Int)`。スクリプト側: `script_global_{kind,int,text,bool,float,list,map}`、`script_host_call_int(name, arg)` |
| **共有ワールド** | `script_world_new()`、`script_world_eval(world, source)`、`script_world_free(world)`、`script_set_{int,text,bool,float,list,map}` |

### 同期（`runtime/sync.vr`） {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// 生の WaitGroup プリミティブ:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR（ケイパビリティ付き世代参照）（`runtime/cbgr.vr`） {#cbgr-runtime-cbgr-vr}

```verum
// 検証 — トラップなし（判定結果を返す; ChkRef スタイルのトラップは
// 参照外し箇所のチェックであり、この API ではない）
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// 公開アロケーションブリッジ — 32 バイト AllocationHeader モデル
// （size@0, align@4, generation@8, epoch@12, flags@20）上のユーザーポインタ API。
// 両 Tier が同じレイアウトを共有: AOT は verum_cbgr_* ランタイム経由、
// インタープリタはビット同一の実装経由。
// アライメントは最大 32 まで尊重される（2 のべき乗）; 0 = 失敗。
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // 0 に対しては no-op
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // min(old,new) を保持

// 追加のランタイムライフサイクルおよびチェックプリミティブ:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### テキスト（`runtime/text.vr`） {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

コピーは自身の UTF-8 バイト列を所有し、埋め込まれた NUL 文字も保持します。長さはバイト数を数えます。どちらの操作も、実行時に生成された値を含む借用されたテキストを受け取ります。

| 操作 | 結果 |
| --- | --- |
| `text_capacity(&Text)` | バイト単位の使用可能な格納容量 |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | 生バイトビューおよび所有ストレージのライフサイクルヘルパー |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` および `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | 所有権付き `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | バイトスライスに対する `Char` および `(Char, Int)` |
| `char_encode_utf8(ch, buf)` | 可変バイトスライスへ書き込まれた UTF-8 バイト数 |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Unicode 文字分類述語（`Char -> Bool`） |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | 大文字・小文字変換、デバッグエスケープ、および Unicode 一般カテゴリ参照 |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | テキストメッセージのランタイムパニックおよびデバッグアサーションフック |


### 実行 Tier（`runtime/tier.vr`） {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // VBC インタープリタ（Tier 0）では true、AOT では false
get_tier() -> UInt8             // 0 = VBC インタープリタ、3 = LLVM AOT
tier_promote(func_id: UInt32)   // Tier 昇格ヒント
```

`get_tier()` は VBC/AOT の実行 Tier（`0` は VBC インタープリタ、`3` は LLVM AOT）を報告します。Verum は JIT を持たず、VBC インタープリタまたはネイティブ AOT へコンパイルします。CBGR（ケイパビリティ付き世代参照）の参照安全性 Tier（`ExecutionTier`）は、`core.runtime.env` で定義された別の型です。

---

## 低レベル（Ring 1、`@llvm_only`） {#low-level}

`core.intrinsics.lowlevel` は、`core.sys` とハードウェア検出がやり取りするため（たとえば `lowlevel.aarch64` が `core.sys.linux.auxv` を参照するため）、Ring 0 ではなく **Ring 1（`platform`）** に配置されています。`x86_64`、`aarch64`、および `kernel` 内のアーキテクチャ固有組み込み関数は `@llvm_only` であり、VBC インタープリタでは利用できません。`lowlevel.mmio` 内の volatile レジスタプリミティブは両方の Tier でサポートされています。

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| 項目 | シグネチャ / 型 | 説明 |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | ポータブルなターゲット CPU ケイパビリティスナップショット。 |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | ターゲットの最大 SIMD レジスタ幅（ビット単位）。 |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | ターゲットの推奨 SIMD レジスタ幅（ビット単位）。 |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

ベアメタルドライバ（`core.sys.mmio`）と低レベル同期の間で共有される、volatile なメモリマップド I/O レジスタアクセスおよびメモリバリアです。インタープリタとネイティブ AOT の双方がレジスタ幅の volatile アクセスを生成します（ポインタは生存しており自然にアライメントされた格納領域を指す必要があります）。

```verum
// volatile レジスタのロードとストア
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// メモリバリア（BarrierKind は core.sys.mmio により再エクスポートされる）
public type BarrierKind is
    | Compiler    // コンパイラの並べ替えのみを防止
    | Acquire     // ロードバリア
    | Release     // ストアバリア
    | AcqRel      // Acquire + release
    | SeqCst;     // 完全な逐次一貫性

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // データ同期バリア

@intrinsic("isb")
public fn isb();   // 命令同期バリア
```

ホストターゲット（インタープリタおよび AOT）では、`volatile_load_acquire` / `volatile_store_release` およびアトミック組み込み関数が明示的な順序付けセマンティクスを持つのに対し、`barrier(kind)` は現在ノーオペレーションのラッパーです。カーネルおよび組み込みビルドでは `volatile_*` と `dsb()` および `isb()` を組み合わせて使用します。


### `lowlevel/x86_64.vr`（x86_64 専用） {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// ビット操作
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// 暗号
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// 特権命令およびカーネル制御
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// タイミング / シリアライズ
rdtsc / rdtscp / mfence / lfence / sfence / pause

// ポート I/O
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr`（aarch64 専用） {#lowlevel-aarch64-vr-aarch64-only}

```verum
// すべてのケイパビリティフィールドには `has_` プレフィックスが付きます（これまでここで
// 省略されていたものを含む）。`sve_width` のみが UInt32 です。
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // ポータブルなエイリアス
cpu_features() -> Aarch64CpuFeatures

// NEON 浮動小数点
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON 整数
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// 内積（累算: acc + dot(a, b)）
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// 暗号
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// LSE アトミック
ldadd_i64 / swp_i64 / cas_i64

// システムレジスタおよび例外
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// メモリバリア
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// キャッシュおよび TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// ヒント
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// スタートアップエントリ
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// 割り込みプロローグ / エピローグおよび割り込み制御
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## 相互参照 {#cross-references}

- **[simd](/ja/docs/stdlib/simd)** — SIMD 組み込み関数を覆う高水準ラッパー。
- **[math](/ja/docs/stdlib/math)** — これらの組み込み関数上に構築された libm、テンソル、GPU レイヤー。
- **[mem](/ja/docs/stdlib/mem)** — CBGR（ケイパビリティ付き世代参照）はアトミックおよびメモリ組み込み関数を使用します。
- **[sys](/ja/docs/stdlib/sys)** — システムコール組み込み関数がプラットフォーム操作を駆動します。
- **[言語 → 属性](/ja/docs/language/attributes)** — `@llvm_only`、`@intrinsic`、`@target_feature`。
