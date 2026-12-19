---
sidebar_position: 5
title: "intrinsics（組み込み関数）"
description: "700以上のコンパイラ組み込み関数 — 算術、ビット演算、浮動小数点、メモリ、アトミック、テンソル、GPU、ランタイム、低レベル演算。"
status: partial
locale: "ja"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "8e42afac8db60021"
slug: "/ja/docs/stdlib/intrinsics"
---

# `core.intrinsics` — コンパイラ組み込み関数 {#core-intrinsics-compiler-intrinsics}

Verum コードと CPU／ランタイム操作を結ぶ、コンパイラ提供のブリッジです。より高水準な標準ライブラリモジュールは、これらを安全な API でラップしています。このページでは、ランタイム開発者、ドライバ作成者、マイクロ最適化の専門家向けに生のインターフェースを列挙します。

26 ファイルにわたる **約 700 の公開組み込み関数** がカテゴリ別に整理されています。

| カテゴリ | ファイル | おおよその数 |
|---|---|---|
| [算術](#arithmetic) | `arithmetic.vr` | 100+ |
| [ビット演算](#bitwise) | `bitwise.vr` | 40+ |
| [浮動小数点](#float) | `float.vr` | 100+ |
| [アトミック](#atomic) | `atomic.vr` | 80+ |
| [メモリ](#memory) | `memory.vr` | 50+ |
| [型情報](#type-info) | `type_info.vr` | 10 |
| [変換](#conversion) | `conversion.vr` | 40+ |
| [制御](#control) | `control.vr` | 20 |
| [プラットフォーム](#platform) | `platform.vr` | 10 |
| [SIMD](#simd) | `simd.vr` | 10 |
| [テンソル](#tensor) | `tensor.vr` | 70+ |
| [GPU](#gpu) | `gpu.vr` | 50+ |
| [ランタイム](#runtime) | `runtime/*.vr` | 80+ |
| [低レベル](#low-level) | `lowlevel/*.vr` | 90+ |

よく目にするアノテーション:
- `@vbc_direct_lowering` — VBC（Verum バイトコード）に専用のオペコードが存在します。
- `@llvm_only` — LLVM へローワリングされる場合にのみ利用可能です（VBC インタープリタでは利用不可）。
- `@requires_runtime` — 特定のランタイム機能（スレッドなど）を必要とします。
- `@inline(always)` — コンパイラが常にインライン展開します。
- `@target_feature("…")` — 特定の CPU 機能を必要とします。

---

## 未実装の組み込み関数キー {#unimplemented-intrinsic-keys}

未登録の `@intrinsic` キーで宣言された関数は、呼び出されるとトラップします。例えば、Ed25519 公開鍵の導出には `verum.ed25519.keygen` が必要です。診断メッセージには欠落しているキーの名前が表示されます。X25519 スカラー倍算には登録済みの VBC 命令が存在します。

以下のファミリには、登録済みの実装を持たない操作がまだ残っています。件数はソースツリー内の重複しないキー数を表します。ターゲット選択によって特定のビルドから宣言が除外される場合があります。

| ファミリ | キー数 | 影響を受けるコード |
|---|---|---|
| `verum.crypto.*` | 54 | 高速化されたダイジェストおよび暗号バックエンド |
| `verum.libm_deterministic.*` | 34 | 再現可能な浮動小数点演算 |
| `verum.quic.*` | 17 | QUIC トランスポート |
| `verum.tls.*` | 17 | TLS レコード層 |
| `verum.k8s.*` | 12 | Kubernetes クライアント |
| `verum.p256.*` | 10 | NIST P-256 |
| `verum.bpf.*` | 11 | eBPF プログラムのロード |
| `verum.spiffe.*` | 11 | SPIFFE アイデンティティ |
| `verum.h3.*` | 10 | HTTP/3 クライアントおよびサーバ |
| `verum.pq.*` | 9 | 耐量子署名および鍵カプセル化 |
| `verum.vault.*` | 9 | Vault シークレット |

[プリコンパイラレポート](/ja/docs/tooling/cli) により、特定のビルドで影響を受けるモジュールと操作を特定できます。宣言された API であっても、呼び出し時に失敗する可能性があります。

## サブモジュール別の適合性ステータス {#conformance-status-by-submodule}

ステータスは [ステータス規約](./status-convention.md) に従います。モジュールごとの詳細な調査結果は `core-tests/intrinsics/<module>/audit.md` にあります。「両 Tier」とは、テストスイートが `verum test --interp` と `--aot` の両方でパスすることを意味します。

| サブモジュール | ステータス | 状態 |
|---|---|---|
| `arithmetic` | ⚠️ 一部対応 | 整数の加算、減算、乗算では、ジェネリックな checked 関数および saturating 関数がオペランドの宣言された範囲を使用します。その他の操作ファミリには個別の検証が必要です。 |
| `bitwise` | ✅ 完全対応 | 両 Tier ともグリーン（127/127）。 |
| `float` | ⚠️ 一部対応 | Interp は 85 件稼働。7 件がピン留め（`roundeven/rint/nearbyint`、`minimum/maximum`、`is_subnormal`/符号分類にオペコードが必要）。AOT libm クラスタは未解決（`fneg`/`fms`、`hypot`/`cbrt`/`expm1`/`log1p`/`powi`）。 |
| `memory` | ⚠️ 一部対応 | 値レベル操作および生ポインタブリッジがカバーされています。`memcpy`、`memmove`、`memset`、`memcmp`、`secure_zero` は整数アドレスまたはポインタのいずれも受け取り、`ptr_is_aligned_to` も利用可能です。 |
| `atomic` | ⚠️ 一部対応 | Interp 30/30、AOT 25/30（AOT での compare-and-swap `(observed, succeeded)` タプル — ATOMIC-CAS-AOT）。 |
| `type_info` | 一部対応 | 型プロパティは両方の実行 Tier で宣言ウィットネスを保持します。`needs_drop<T>()` は宣言された破棄計画を読み取ります。不完全なウィットネスは拒否されます。 |
| `conversion` | ⚠️ 一部対応 | エンディアンバイト変換の結果は、インタープリタおよび AOT の両方で表現上の不具合があります。[バイト変換の制限](#byte-conversion-limitations) を参照してください。Float32 のビット再解釈にも AOT の制限があります。 |
| `control` | ⚠️ 一部対応 | 両 Tier 36/36。1 件ピン留め（算術演算下におけるジェネリック `expect<T>` 結果のタグ誤り）。 |
| `platform` | ✅ 完全対応 | 両 Tier ともグリーン。 |
| `tensor` | ⚠️ 一部対応 | 全サーフェスが実際の CPU カーネルを用いてインタープリタ上で動作し、適合性スイートはスキップなしでパスします。すべてのテンソル組み込み関数が使用するワイヤフォーマット `[dst][mode?][arg-registers]` は、現在エミッタとインタープリタで共有される単一の権威仕様となっています。以前の監査では約 70 操作のうちおよそ 30 個がそこから乖離していたため、このページの演算表は手作業で保守するのではなく列挙型に対して検証されています。**事前コンパイル（AOT）:** コア操作（`new`、`fill`、`from_slice`、要素アクセス、`binop`、`unop`、`matmul`、`reduce`、`reshape`、`transpose`、`softmax`、`clone`）は実際のコードへコンパイルされます。それ以外のすべての操作は、リンク時に失敗するのではなく、自身の名前を示す実行時エラーを発生させます。 |
| `simd` / `gpu` | ❔ 未文書化 | いずれのサーフェスもまだ文書化されていません。`simd` は組み込み関数ルックアップを非決定的にする名前解決の不具合修正と、splat および reduce 操作の実装待ちです。`gpu` はオペランド形状の修正と最初の適合性スイート待ちです。どちらも未テストではなく利用不可として扱ってください。 |
| `lowlevel/*` | ⚠️ 一部対応 | アーキテクチャ別ファイル（x86_64/aarch64/kernel/mmio）は監査のみ（特権命令／`@llvm_only`）。アンブレラのクロスプラットフォーム面（`CpuCapabilities`、`detect_capabilities()`、SIMD 幅定数）はスイートでカバーされています。**CFG-CONST-SELECT-1** がピン留めされています（const アイテム上の `@cfg` がフォールバック分岐を取るため、aarch64 上で `MAX_SIMD_WIDTH` = 128 になる）。 |
| `runtime/tier,time,text,mem_raw,cbgr` | ⚠️ 一部対応 | 完全なスイートがあり、interp はグリーンです。モジュール別の AOT 残課題は監査ドキュメントを参照してください。 |
| `runtime/sync` | ⚠️ 一部対応 | インタープリタのコントロールテストおよび `--exact` 下のターゲットを絞った AOT チェックにより、宣言された参照 Tier と可変性シグネチャがカバーされています。 |
| `runtime/os` | ⚠️ 一部対応 | 単体テスト＋結合テスト＋**プロパティ則**（UTF-8 ドメイン上の往復恒等性、シーク代数、削除ライフサイクル）— interp で 9/9。 |
| `runtime/io` | ⚠️ 一部対応 | 単体テスト＋**エンジン代数プロパティ則**（fd を伴わないドリフト検証プローブ）— interp で 6/6。登録サーフェスは net スイートに属します。 |
| `runtime/tls` | ⚠️ 一部対応 | スロット代数と不在スロットの挙動には回帰コントロールがあります。不在スロットの読み取りはヌルポインタを返します。 |
| `runtime/scripting` | ⚠️ 一部対応 | インタープリタのコントロールテストは結果分類、スティッキーな `last_error_kind`、グローバル変数、サンドボックス燃料、List マーシャリングをカバーしています。AOT はコンパイラフックスがないため失敗結果種別 4 を報告します。 |
| `runtime/async_ops` / `runtime/syscall` | ❔ 未文書化 | 意図的な監査のみの例外です。非同期サーフェスは `core-tests/async/intrinsics/` で適合性テストされており、生システムコールは移植性の地雷（プラットフォーム固有の番号）です。 |
| `mod` アンブレラ | ⚠️ 一部対応 | 明示的な再エクスポートリストはグリーンとしてピン留めされています。**UMBRELLA-REEXPORT-RESOLVE-1**: アンブレラの中括弧マウント経由のワイルドカード再エクスポートは実行ごとに非決定的に解決されます（マップ走査の名前インデックス）。受け入れブロックがスイートにコミット済みです。 |

未解決の横断的な問題クラス: MEM-PTR-DEREF-TIER0-1、UMBRELLA-REEXPORT-RESOLVE-1、ARCHIVE-GENERIC-BODY-NIL-1（ベイク済みジェネリック本体とローカル対の差異 — 算術バッテリに対しては SERIALIZE-STUB-IDENTITY-1/v20 で修正済み、より広範なスイープは保留中）、LITERAL-SIZED-ALIAS-COERCE-1（裸の `Int` リテラル対ベイク済み自由関数の `USize`/`ISize` パラメータ）、CFG-CONST-SELECT-1、INTERP-SWEEP-ISOLATION-1（threads=16 でのテスト間汚染）。

---

## 算術 {#arithmetic}

`T: Numeric` に対するジェネリック算術です。checked / wrapping / saturating / overflowing の各セマンティクスを複数の形式で提供します。

同じ型の整数引数に対して、`checked_add`、`checked_sub`、`checked_mul` は正確な結果がその型の範囲外になる場合に `None` を返します。対応する `saturating_add`、`saturating_sub`、`saturating_mul` は結果を最も近い境界値にクランプします。例えば、`UInt8` として 250 と 10 を加算すると、checked 加算では `None`、saturating 加算では 255 になります。`Int64` オペランドでは、同じ呼び出しが `Some(260)` と 260 を返します。

```verum
// 基本演算
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Checked — Maybe<T> を返す; オーバーフロー時は None
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_shl / checked_shr

// オーバーフロー報告 — (result, overflowed: Bool) を返す
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr

// Wrapping — 剰余算術、オーバーフローなし
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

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

### 適合性ステータス — arithmetic ⚠️ 一部対応 {#conformance-status-arithmetic-partial}

スイート: `core-tests/intrinsics/arithmetic/`
（単体テスト＋プロパティテスト＋結合テスト＋回帰テスト＋`audit.md`）。
**`--interp` 下で 106 件のライブテストがグリーン、42 件が `@ignore` ピン留め。**

**検証済み（interp）:** `add` `sub` `mul` `div` `rem` `neg` `abs`
`abs_signed` `signum`; `checked_add/sub/mul/div` (+ `_u64`);
`add_overflow` `sub_overflow` `mul_overflow` **および `overflowing_add/sub/mul` エイリアス**; `wrapping_add/sub/mul/neg/shl/shr`
(Int) および幅固有の `wrapping_*_u8/_i8/_u32`;
`saturating_mul/neg/abs` および `saturating_*_u8/_u16/_u32/_i32`;
`ilog2`。arithmetic スイートは小整数に対する `min`、`max`、`clamp` も検証しています。これらのジェネリック自由関数は、ソース定義内で浮動小数点の `minnum` と `maxnum` を使用しています。正確な整数順序付けには、レシーバメソッド `x.min(y)`、`x.max(y)`、`x.clamp(lo, hi)` を使用してください。

**算術のローワリング:**

- **比較ラッパー `eq/ne/lt/le/gt/ge`** — `emit_intrinsic_direct_opcode` に `EqI/NeI/LtI/LeI/GtI/GeI` の DirectOpcode 用アームがなかったため、これら Bool を返すラッパーが `LoadNil` フォールバック（nil スタブ）にフォールスルーしていました。現在は `CmpI` を出力します。グリーン。
- **`overflowing_add/sub/mul`** — 欠落していたレジストリエイリアスを追加しました（以前はエントリがなく暗黙に `nil` へローワリングされていました）。グリーン。
- **`checked_neg` / `checked_abs` の幅** — ジェネリック形式が、インタープリタの `CheckedNeg`/`CheckedAbs` ハンドラが読み取る `width=64, signed=1` バイトを出力するようになりました（AOT + 直接 `@intrinsic` + 新規ユーザーラッパーで正常）。標準ライブラリラッパー下では以下の名前衝突により引き続き制約されています。

**マウント名解決:**

- **`checked_neg`/`checked_abs` + `saturating_add/sub/neg/abs` — 裸の名前衝突を修正。** 解決処理が引数の型で候補を順位付けし、型付き `Int` 引数（`Int.MAX`）が具象 `Int64` シグネチャに一致したため、明示的にマウントされた intrinsics 版ではなく、未マウントの `core.math.checked.*` オーバーロード（`CheckedResult`/`nil` を返す）へ解決されていました。現在は明示的な `mount X.{name}` が裸の名前を所有します。`SaturatingNeg`/`SaturatingAbs` の幅バイト出力も修正されました（名前衝突がそれを隠さなくなったことで顕在化）。

**未解決の不具合（`@ignore` ピン留め）:**

- **(B) レジストリエントリ欠落 — `is_power_of_two`、`checked_rem`。** `lookup_intrinsic` エントリがないため、アーカイブされた本体が `LoadNil` スタブになっています。
- **(D) ネスト呼び出しのディスパッチ — `mul(a, add(b,c))`。** 外側の組み込み関数が内側のものとして誤計算されます（`a·(b+c)` ではなく `a + b + c`）。
- **`ARITH-MISSING-INTRINSICS-1`。** `overflowing_neg/shl/shr`、`wrapping_div/rem/abs`、`wrapping_next_power_of_two`、`widening_mul[_signed]`、`carrying_add`、`borrowing_sub`、`checked_shl/shr`、`checked_next_power_of_two`、`ilog10`、`leading_sign_bits`、`saturating_div` にはまだレジストリ／ディスパッチ実装がありません。

(A)–(D) が修正されるまでは、ジェネリック自由関数ではなく演算子形式（`==`、`<`、`+`、`*` …）および幅固有の組み込み関数（`saturating_add_u32` …）を優先して使用してください。

---

## ビット演算 {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: Int) -> T      shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n) -> T          rotr<T>(a, n) -> T
fshl<T>(a, b, n) -> T       fshr<T>(a, b, n) -> T       // ファネルシフト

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

### 適合性ステータス — bitwise ✅ 完全対応 {#conformance-status-bitwise-complete}

スイート: `core-tests/intrinsics/bitwise/`
（単体テスト＋プロパティテスト＋結合テスト＋回帰テスト＋`audit.md`）。
**`verum test` 経由で両 Tier グリーン: interp 127/127、AOT 127/127、`@ignore` は 0 件。**
すべての公開関数がテストされており、ブール代数の法則（交換律、結合律、ド・モルガンの法則、分配律、べき等律）およびビット操作の不変条件（対合性、popcnt 保存性、ローテート逆元）がプロパティスイートで検証・固定されています。

**ビット演算のローワリング**（レジストリ、コード生成、インタープリタ、LLVM）:

- **`bitnot` / `lshr` / `ashr` が `nil` を返していた。** レジストリには意味的な*ラッパー*名（`bitand` …）しか登録されておらず、権威ある `@intrinsic` 本体名（`and`/`or`/`xor`/`not`）と論理／算術右シフトが未登録でした。現在は `and`/`or`/`xor`/`not` → `Band`/`Bor`/`Bxor`/`Bnot`、`lshr` → `Ushr`、`ashr` → `Shr` となり、欠落していた `Ushr` 出力アームも追加されました。
- **`clz_u32`/`ctz_u32` が幅を無視していた**（`clz_u32(1)` が `31` ではなく `63` になっていた）。新しい幅対応のインラインシーケンスになりました。
- **`byte_swap_bits` が未登録だった。** 新しい `bswap ∘ bitreverse` インラインシーケンスを追加しました。

**Tier 1（AOT）:** bitwise スイートは **`verum test --aot` 下で 127/127 パス**します。これにはシステム的なコンパイラ修正（`SYSTEMIC-AOT-EAGER-CORE-1`）が必要でした。テストハーネスがマージ済みファイルを `core` cog 内に書き出していたところ、`load_project_modules` が `core` クレート*全体*をプロジェクトとして先行ロードし、到達不能な標準ライブラリモジュールをネイティブコード生成に引き込んで未定義のリーフ関数でアボートしていました。`Normal` ビルドモードでは、標準ライブラリの `core` cog は埋め込み済みのプリコンパイル済みアーカイブからのみ提供され、プロジェクトとして先行コンパイルされることはなくなり、これにより**すべて**の `core-tests` スイートの AOT 実行のブロックが解除されました。

---

## 浮動小数点 {#float}

```verum
// 初等関数
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int) -> T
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

infinity<T>() -> T        nan<T>() -> T         epsilon<T>() -> T
min_positive<T>() -> T    max_float<T>() -> T
```

実行時モデル: VBC の浮動小数点数は IEEE **f64** です（実行時に Float32 は f64 に拡張されます）。ジェネリック形式は自然に f64 ベースであり、`_f32`/`_f64` はそれぞれの幅を保持します。ほとんどの関数は `MathExtended` オペコード経由でディスパッチされます（約 2 ns）。

### 適合性ステータス — float ⚠️ 一部対応 {#conformance-status-float-partial}

スイート: `core-tests/intrinsics/float/`
（単体テスト＋プロパティテスト＋結合テスト＋回帰テスト＋`audit.md`）。
**インタープリタではグリーン（数件の `@ignore` ピン留めあり）。AOT パスには末尾の失敗が残っています。**

**修正済み:**

- **`trunc` が入力をそのまま返していた** — 浮動小数点の `trunc<T>` が整数の `conversion.itrunc`（i64/f64 幅では何もしない `Mov`）と裸の `@intrinsic("trunc")` 名を共有していました。浮動小数点の `trunc` を専用の `trunc_f64`（ゼロ方向への丸め）へルーティングしました。
- **`fneg` → `nil`（および `fms` の不正値）** — `fneg` にレジストリエントリがありませんでした。多相の `neg`（浮動小数点対応の `PolyNeg`）へエイリアスしました。これにより `fneg` と `fms` の両方が解決します。
- **`epsilon`/`min_positive`/`max_float` → `nil`** — 未登録の `@intrinsic` 名を使用していました。現在は通常の IEEE-754 リテラルになっています。

**未解決 — interp（新しいオペコードが必要）:**

- `FLOAT-ROUNDMODES-1` — `roundeven`/`rint`/`nearbyint`（最近接偶数丸め）。
- `FLOAT-MINMAX-1` — `minimum`/`maximum`（IEEE 754-2019、NaN 伝播）。
- `FLOAT-CLASSIFY-1` — `is_subnormal`/`is_sign_negative`/`is_sign_positive`。

**未解決 — AOT のみ（`FLOAT-AOT-LIBM-1`、interp はグリーン）:** `fneg`/`fms`（`PolyNeg` の AOT パスが浮動小数点数を反転しない）および libm 依存の `hypot`/`cbrt`/`expm1`/`log1p`/`powi`（AOT ローワリング）。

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

ジェネリックラッパーは実行時利用に向けて完全には整備されていません。現在の VBC エイリアスはより狭い型に対しても 64 ビット演算を選択するため、そのような格納領域には明示的な幅指定プリミティブを使用してください。また、チェッカが格納参照のプロヴェナンス（来歴）を確定する過程で、ジェネリックな転送関数が `E312` で拒否される場合もあります。これらの制限は、ターゲットケイパビリティクエリとは独立に、ジェネリックラッパーのパスに存在します。[組み込み関数ディスパッチ実装](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs) を参照してください。

### VBC 直接のビット幅固有プリミティブ {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/ptr(ptr, order)
atomic_store_u8/u16/u32/u64/i32/ptr(ptr, value, order)
atomic_cas_u32/u64/i32/ptr(ptr, old, new, s, f) -> Result<T, T>
atomic_fetch_add_u32/u64/u16(ptr, delta, order) -> T
atomic_fetch_sub_u32/u64
atomic_fetch_and_u32/u64/u16         atomic_fetch_or_u64      atomic_fetch_xor_u64
atomic_exchange_u32/u64/i32(ptr, new, order) -> T
```

### Int サイズ（プラットフォームポインタ幅） {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

`atomic_cas_*` は `(observed_value, succeeded)` のペアを返します。成功時は `observed == expected` であり新しい値が格納されます。失敗時は `observed` が現在の値でありセルは変更されません。`ORDERING_*` 定数は、幅型付き組み込み関数が消費する `UInt8` の強度ラダー（`Relaxed`=0 … `SeqCst`=4）です。`MemoryOrder` ADT はそれらを覆う型付きサーフェスです。

### 適合性ステータス — atomic ⚠️ 一部対応 {#conformance-status-atomic-partial}

スイート: `core-tests/intrinsics/atomic/`
（単体テスト＋プロパティテスト＋結合テスト＋回帰テスト＋`audit.md`）。
**インタープリタではグリーン。AOT ではスイートのおよそ半分が失敗します。**

シングルスレッドの適合性テストは、スレッド間の順序付けではなく、生きたアトミックセルに対する各操作の**値セマンティクス**（Read-Modify-Write の結果＋返される直前の値）を検証します。**アトミック組み込み関数自体の修正は不要でした** — 操作サーフェス全体（load/store、`fetch_add/sub/and/or/xor`、exchange、compare-and-swap、fence）は interp 下で正常に動作します。

**未解決 — AOT のみ（`ATOMIC-AOT-RAWPTR-1`）:** 14 件の操作テストは `List.as_mut_ptr()` の生ポインタ経由でアトミック演算を駆動しますが、その AOT 生ポインタ／`List` バッキングのパスが（`store`/`load` でさえ）失敗します。したがってこれはアトミック演算ではなく、バイト配列の AOT 不具合と同じ系列の問題です。`MemoryOrder` ADT ＋ ORDERING 定数＋フェンスは両 Tier でパスします。スレッド間順序付けセマンティクスは並行性スイートの範囲です（ここでは対象外）。

---

## メモリ {#memory}

```verum
// 一括操作
memmove(dst: *mut Byte, src: *const Byte, n: Int)
memcpy(dst, src, n)
memset(dst, byte: Byte, n)
memcmp(a, b, n) -> Int

// 型付き操作
copy<T>(dst: *mut T, src: *const T, count: Int)
copy_nonoverlapping<T>(dst, src, count)           // 重複時は未定義動作 (UB)
swap<T>(a: *mut T, b: *mut T)
replace<T>(ptr: *mut T, value: T) -> T
forget<T>(value: T)                                // リークさせ、ドロップしない
transmute<S, D>(value: S) -> D                    // ビットを再解釈

// ポインタ操作
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: Int)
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
slice_get_unchecked<T>(s: &[T], i: Int) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: Int) -> &mut T
slice_subslice<T>(s: &[T], start, end) -> &[T]
slice_split_at<T>(s: &[T], at: Int) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: Int) -> (&mut [T], &mut [T])

// 生の初期化
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// core.intrinsics.lowlevel.mmio の単一レジスタ操作
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// core.intrinsics.memory の unsafe ブロック操作
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// 参照変換
ptr_to_ref<T>(p: *const T) -> &T                   // null の場合は未定義動作 (UB)
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

`*const Byte` 上の生スライスは、指定されたアドレスから始まる連続したバイト列を読み取ります。バイト列をその場で書き込むには、`*mut Byte` を `slice_from_raw_parts_mut` に渡します。長さは要素数を数えます。所有者が `List<Byte>` である場合は、ビューがリストの格納レイアウトを保持できるよう、`as_slice()` または `as_mut_slice()` メソッドを使用してください。

`list_storage_move` は、排他的に借用された 1 つのリスト内で `count` 個の要素スロットを移動し、`()` を返します。どちらの範囲もリストの容量内に収まる必要があり、重複していても構いません。この操作は長さを変更せず、要素のクローンやドロップも行いません。呼び出し側は、どのスロットが初期化済みとして残っているかを追跡し、生存している各値がちょうど 1 回だけドロップされることを保証する必要があります。スロット間で参照を移動しても、元のライフタイムは保持されます。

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

`core.intrinsics.memory` において、unsafe 関数 `uninit<T>()` と `zeroed<T>()` は `T` を直接返します。`uninit<T>()` から得た格納領域は、読み取りやドロップの前に初期化してください。`zeroed<T>()` の結果を値として使用できるのは、全ビットゼロのパターンが `T` にとって有効な場合のみです。

手動初期化には、`core.base.memory.MaybeUninit<T>` が初期化タグなしで単一の `T` をラップします。`as_mut_ptr()` を通じた書き込みを含め、成功した書き込みを自身で追跡してください。そのスロットに有効な `T` が含まれていることを確定した後にのみ、`assume_init()`、`assume_init_ref()`、`assume_init_mut()` を呼び出してください。生参照だけではその事実は確立できません。

このラッパーの `write(value)` は古いペイロードをドロップせずにスロットを上書きします。ラッパーをドロップしてもペイロードのデストラクタはスキップされます。格納領域を再利用または解放する前に、生存している値をムーブアウトするか、ちょうど 1 回だけドロップしてください。

### 生メモリとアライメント {#raw-memory-and-alignment}

`ptr_is_aligned<T>` を使用してアドレスを `T.alignment` に対してチェックします。このチェックは値を読み取ったりアドレスが生存していることを確立したりはしません。`T` の自然なアライメントを欠いている可能性があるアドレスの値には、`ptr_read_unaligned<T>` または `ptr_write_unaligned<T>` を使用してください。それでも呼び出し側には、値全体をカバーする生存した読み取り可能または書き込み可能な領域が必要です。格納領域から読み取られた値は、宣言された型に対して有効な表現を持っていなければなりません。`volatile_copy` と `volatile_set` は `unsafe` ブロック内で呼び出してください。count は要素単位です。8、16、32、または 64 ビット幅の具象整数、`Float32`、`Float64`、`Bool`、あるいは `Char` を指定してください。開いた型パラメータや同じサイズのレコードでは要素型を確立できません。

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

### 適合性ステータス — conversion ⚠️ 一部対応 {#conformance-status-conversion-partial}

スイート: `core-tests/intrinsics/conversion/`
（単体テスト＋プロパティテスト＋結合テスト＋回帰テスト＋`audit.md`）。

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
unreachable() -> !                   // 未定義動作 (UB) ヒント
debugtrap()                          // ブレークポイント
nop()                                 // ノーオペレーションプレースホルダ
assume(cond: Bool)                    // 最適化ヒント
likely(cond: Bool) -> Bool            // 分岐予測ヒント
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T)
prefetch_write<T>(p: *mut T)

panic(msg: Text) -> !
abort() -> !                          // 即時終了; アンワインドなし
debug_assert(cond, msg)
unreachable_unchecked(msg) -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> Never

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // OS 乱数生成器 (RNG)
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` は同期コールバックを実行し、その値を `Result.Ok` で返します。パニックを捕捉した場合、エラーは `IntrinsicPanicInfo` になります。`message()` を呼び出してそのテキストを借用し、`location()` を呼び出してオプションの借用された `IntrinsicSourceLocation` を取得します。発生箇所は `file()`、`line()`、`column()`、`offset()` で読み取ります。`panic_impl` エントリはファイル、行、列を供給し、オフセット 0 を記録します。[パニックペイロードテスト](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### 適合性ステータス — control ✅ 値サーフェス（両 Tier） {#conformance-status-control-value-surface-both-tiers}

`core-tests/intrinsics/control/`（`verum test`）経由で、**インタープリタと AOT の両方でグリーン**（`@ignore` ピン留め 1 件）。

**分岐ヒント**組み込み関数は意味的に透過です。オプティマイザを誘導しますが、主オペランドをそのまま返す必要があります。`likely(c)` / `unlikely(c)` は `c` を返し、`expect<T>(v, hint)` は `v` を返します（ヒントは助言にすぎません）。

**修正済み（`CONTROL-EXPECT-NIL`）:** `likely` / `unlikely` / `expect` はすべて `@intrinsic("expect", value, hint)` へローワリングされますが、これには**レジストリエントリがありませんでした**。そのため名前が `LoadNil` に解決され、すべての分岐ヒント呼び出しが `nil` を返していました。第 1 引数の恒等 `Mov` インラインシーケンス（値を返しヒントオペランドを無視する）として `expect` を登録し、両 Tier で修正されました。

グリーン検証済み: 分岐ヒントの恒等性（Int / Bool / Text）、呼び出し可能なノーオペレーション `nop()` / `assume(true)` / `debug_assert(true)`、`random_float()` ∈ `[0.0, 1.0)`、非定数の `random_u64()`、および現実的な制御フロー（`likely` なホットループ、`unlikely` な希少分岐）に埋め込まれたヒントがヒントなし形式と同一の結果を計算すること。

**既知の残課題（`@ignore` 済み）:** ジェネリックな `expect<T>` は誤ったタグ付き（ボックス化）表現で値を返します。比較・出力・代入では正常ですが、**結果に対する算術演算がゴミ値を生みます**（`acc + expect(i*i, 0)`）。非ジェネリックな `likely` / `unlikely` は影響を受けません。

パニックペイロードテストは、シリアライズされたバイトコードからの実行を含め、インタープリタでの通常のコールバック完了と位置付きパニックの回復をカバーしています。発散およびプリフェッチ操作の残りのカバレッジは control 適合性スイートに記載されています。[Control 適合性監査](https://github.com/verum-lang/verum/blob/main/core-tests/intrinsics/control/audit.md)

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

レーンレベルのプリミティブです。より高水準な API は [`simd`](/ja/docs/stdlib/simd) にあります。

```verum
simd_extract<V, T>(v: V, lane: Int) -> T
simd_insert<V, T>(v: V, lane: Int, value: T) -> V
simd_shuffle<V, const MASK: [UInt32]>(a: V, b: V) -> V

simd_reduce_add<V, T>(v: V) -> T
simd_reduce_mul<V, T>(v: V) -> T
simd_reduce_min<V, T>(v: V) -> T
simd_reduce_max<V, T>(v: V) -> T

simd_reduce_and<V, T>(v: V) -> T
simd_reduce_or<V, T>(v: V) -> T
simd_reduce_xor<V, T>(v: V) -> T
```

---

## テンソル {#tensor}

**不透明ハンドル**（専用のハンドル型が導入されるまではサーフェス上 `Int`）に対するランタイムテンソル計算です。`math.tensor` および自動微分スタックの基盤となります。インタープリタは実際の CPU カーネル（`interpreter/tensor.rs`、SVD/QR/eig/einsum/conv2d を含む）を実行し、Tier 1 は `verum_tensor_*` IR 本体へローワリングします。

**ワイヤ契約。** すべてのテンソル組み込み関数は `[dst][mode?][arg-registers…]` のオペランドを持つ `TensorExtended` を出力します。すべての値はインライン即値としてではなくレジスタで渡され、命令ストリームを進めるのは（各アームの読み取りではなく）オペランドバイトエンベロープです。これがエミッタ、インタープリタアーム、および AOT ローワリングによって共有される単一の権威仕様です。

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

読み取り（`tensor_get_scalar → Float`）および書き込み（`tensor_set_scalar`、fill、`from_slice` コピー）は、F32 および整数テンソルを含め、双方向で**データ型変換**を行います。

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
`tensor_cumulative`: 0 sum · 1 prod。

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
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float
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

### 単一出力コントラクト（複数出力サーフェス実装まで） {#single-output-contracts-until-the-multi-output-surface-lands}

`.vr` サーフェスは 1 つのハンドルを返すため、各分解関数は文書化された**主因子**を返します: `tensor_qr → Q`、`tensor_svd → 特異値`、`tensor_lu → U`、`tensor_eig`/`tensor_eigh → 固有値`、`tensor_topk → 値`、`tensor_split`/`split_at → ハンドルの List`。完全な複数因子サーフェスは現在整備中です。

### Tier コントラクト {#tier-contract}

* **インタープリタ（Tier 0）** — 全サーフェス、実際のカーネル。適合性テスト: `core-tests/intrinsics/tensor`。
* **AOT（Tier 1）** — コアグループ（`new`/`fill`/`from_slice`/要素アクセス/`binop`/`unop`/`matmul`/`reduce`/`reshape`/`transpose`/`softmax`/`clone`）には実際の IR 本体があります。その他のすべての操作は現在、宣言されたが未定義の extern ではなく、操作名を示す**明示的なランタイムパニック**（`"<op>: no Tier-1 lowering yet"`）へローワリングされるため、未対応の操作はリンク時ではなく呼び出した箇所で失敗します。axis を考慮する reduce や softmax などはまだローワリングされていません。

### 未解決の不具合 {#open-defects}

| 制限事項 | ユーザーへの影響 |
|---|---|
| 行タイルと行列に対するブロードキャストが何も返さない | 操作の前にオペランドを明示的に拡張してください。 |
| `det` と `trace` が誤った値チャネル経由で応答する | 結果は使用できません。代わりに因数分解から計算してください。 |
| 事前コンパイル（AOT）時にリダクションとソフトマックスが `axis` を無視する | 全体に対してリダクションを行います。インタープリタ下では `axis` が尊重されます。 |
| テンソルハンドルがヘッダを持たない | f-string 内ではノイズとして表示され、テンソルは回収されないため、長時間実行するループではメモリが増大します。 |
| 要素アクセスがビューのストライドを無視する | ビュー経由ではなく元の基底テンソル経由で読み取ってください。 |

---

## GPU {#gpu}

`math.gpu` および `@kernel` によって使用されるオーケストレーション組み込み関数です。

```verum
// デバイス管理
gpu_get_device() -> GpuDevice
gpu_set_device(id: Int)
gpu_device_reset()
gpu_mem_info() -> (free: Int, total: Int)
gpu_can_peer(a, b) -> Bool
gpu_enable_peer(a, b) / gpu_disable_peer(a, b)

// メモリ割り当て
gpu_malloc<T>(count: Int) -> GpuBuffer<T>
gpu_malloc_managed<T>(count: Int) -> GpuBuffer<T>
gpu_free(buf)
gpu_pin_memory<T>(host: *mut T, count) / gpu_unpin_memory
gpu_prefetch(buf, device_id)

// 転送
gpu_memcpy(dst, src, bytes, kind: TransferKind)
gpu_memcpy_async(dst, src, bytes, kind, stream)
gpu_memcpy_h2d / d2h / d2d
gpu_memset / gpu_memset_async

// ストリームとイベント
gpu_stream_create()                          gpu_stream_create_prio(priority)
gpu_stream_destroy(stream)                   gpu_stream_query(stream) -> Bool
gpu_stream_wait_event(stream, event)
gpu_sync(stream) / gpu_sync_all()

gpu_event_create()                           gpu_event_create_f()
gpu_event_destroy(event)                     gpu_event_record(event, stream)
gpu_event_sync(event)                        gpu_event_query(event) -> Bool
gpu_event_elapsed(start, stop) -> Float

// カーネル起動
gpu_launch(grid, block, kernel, args)
gpu_launch_coop(grid, block, kernel, args)

// グラフ API（キャプチャ + リプレイ）
gpu_graph_create() / gpu_graph_destroy
gpu_graph_begin(stream) / gpu_graph_end(stream)
gpu_graph_inst(graph) -> GpuExecutable
gpu_graph_launch(exec, stream)

// デバイス列挙
gpu_enumerate_cuda() -> List<GpuDevice>
gpu_enumerate_metal() -> List<GpuDevice>
gpu_enumerate_rocm() / vulkan()

// プロファイリング
gpu_marker_push(name: Text)
gpu_marker_pop()
```

---

## ランタイム {#runtime}

`@requires_runtime` アノテーションが付与された組み込み関数です。構成済みのフレーバーについては [`runtime`](/ja/docs/stdlib/runtime) を参照してください。

### 非同期（`runtime/async_ops.vr`） {#async-runtime-asyncops-vr}

このモジュールは生のランタイム ABI を宣言しています。その不透明ハンドルは `Future` を実装しておらず、宣言があるだけではバックエンドのサポートは保証されません。

型付きのワンショットポーリング関数は `core.async.intrinsics.future_poll_sync<F: Future>(&mut F) -> Maybe<F.Output>` です。これは選択された `Future.poll` 実装を no-op Waker で 1 回呼び出し、`Poll.Ready(value)` に対しては `Some(value)`、`Poll.Pending` に対しては `None` を返します。エグゼキュータを駆動したり、後続のウェイクアップを手配したりはしません。

生の `@intrinsic("future_poll_sync")` および `@intrinsic("exec_with_recovery")` 操作には実装がありません。これらの宣言への呼び出しは VM によって拒否され、AOT ローワリングも到達可能な未対応宣言を拒否します。これらの生操作から pending 結果や回復の成功を推論することはできません。ポーリングには型付き Future インターフェースを使用し、回復 API には独自の実装と検証が必要です。

その他の生宣言には、`spawn_with_env`、`executor_spawn`、`executor_block_on`、`default_executor`、`spawn_supervised`、`supervisor_set_parent` があります。これらのコントラクトはモジュール内で宣言された `Raw*` ハンドル型を使用します。型付き API とその制限については [async](/ja/docs/stdlib/async) および [runtime](/ja/docs/stdlib/runtime) を参照してください。

### TLS（`runtime/tls.vr`） {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() / tls_frame_pop()

tls_read_ptr<T>(slot) -> *const T        tls_write_ptr<T>(slot, ptr)
tls_read_i32(slot) / tls_write_i32(slot, v)
tls_read_usize(slot) / tls_write_usize(slot, v)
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
memcpy(dst: Int, src: Int, n: Int) -> Int      // 非重複
memmove(dst: Int, src: Int, n: Int) -> Int     // 重複安全
memset(dst: Int, value: Int, n: Int) -> Int    // value % 256 で埋める
memzero(dst: Int, n: Int) -> Int
memcmp(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0

strlen(s: Int) -> Int                          // 最初の NUL まで
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

適合性テスト: `core-tests/intrinsics/runtime/mem_raw/`（双方向の重複則、最初の NUL までの strlen、バイト粒度アドレッシング、プラットフォームエンディアンネスのクロスチェック）が、両 Tier 上の生きた `cbgr_allocate` ブロックに対して実行されます。

### 同期（`runtime/sync.vr`） {#sync-runtime-sync-vr}

```verum
futex_wait(uaddr: *mut Int32, expected, timeout) -> Int
futex_wake(uaddr, n) -> Int                futex_wake_one(uaddr) / futex_wake_all(uaddr)

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)
```

### CBGR（ケイパビリティ付き世代参照）（`runtime/cbgr.vr`） {#cbgr-runtime-cbgr-vr}

```verum
// 検証 — トラップなし（判定結果を返す; ChkRef スタイルのトラップは
// 参照外し箇所のチェックであり、この API ではない）
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
cbgr_get_generation(ptr: *const Byte) -> UInt32

// 公開アロケーションブリッジ — 32 バイト AllocationHeader モデル
// （size@0, align@4, generation@8, epoch@12, flags@20）上のユーザーポインタ API。
// 両 Tier が同じレイアウトを共有: AOT は verum_cbgr_* ランタイム経由、
// インタープリタはビット同一の実装経由。
// アライメントは最大 32 まで尊重される（2 のべき乗）; 0 = 失敗。
cbgr_allocate(size: Int, align: Int) -> Int
cbgr_deallocate(user_ptr: Int)            // 0 に対しては no-op
cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // min(old,new) を保持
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
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` および `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | 所有権付き `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | バイトスライスに対する `Char` および `(Char, Int)` |
| `char_encode_utf8(ch, buf)` | 可変バイトスライスへ書き込まれた UTF-8 バイト数 |


### 実行モード（`runtime/mode.vr`） {#execution-mode-runtime-mode-vr}

```verum
is_interpreted() -> Bool       // VBC インタープリタ下で実行中のとき true
current_mode() -> ExecutionMode  // Interpreter | Aot
get_tier() -> ExecutionTier      // Tier0_Full | Tier1_Epoch |
                                 //   Tier2_Gen | Tier3_Unchecked
```

`ExecutionTier` はプロセスの実行モードではなく、*現在の参照*の CBGR（ケイパビリティ付き世代参照）安全性 Tier です。実行モードは常に 2 つの値のいずれかです — Verum には JIT がありません。

---

## 低レベル（`@llvm_only`） {#low-level}

直接的なハードウェア組み込み関数です。VBC（Verum バイトコード）インタープリタでは利用**できません**。

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| | |
|---|---|
| `detect_capabilities() -> CpuCapabilities` |  |
| `const MAX_SIMD_WIDTH: Int` |  |
| `const PREFERRED_SIMD_WIDTH: Int` |  |


### `lowlevel/x86_64.vr`（x86_64 専用） {#lowlevel-x8664-vr-x8664-only}

```verum
type CpuFeatures is { has_sse3, ssse3, sse41, sse42, avx, avx2, avx512f,
                      avx512dq, avx512bw, avx512vl, fma, bmi1, bmi2,
                      popcnt, lzcnt, aes, pclmulqdq, sha, cx16 : Bool };
cpu_features() -> CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<const MASK: UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(a, b, mask)      fmadd_ps_512_mask(a, b, c, mask)
compress_ps_512(a, mask) / expand_ps_512(a, mask)
conflict_d_512(a)

// ビット操作
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// 暗号
aesenc / aesenclast / aesdec
pclmulqdq<const IMM>(a, b)
sha256msg1 / sha256rnds2

// 特権命令
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr3 / write_cr3 / invlpg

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

// 内積
vdotq_s32(a, b) / vdotq_u32(a, b)

// 暗号
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// LSE アトミック
ldadd_i64 / swp_i64 / cas_i64

// システムレジスタ
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0

// メモリバリア
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// キャッシュ
dc_cvac / dc_civac / ic_ivau

// ヒント
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// スタートアップエントリ
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// 割り込みプロローグ / エピローグ
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
```

---

## 相互参照 {#cross-references}

- **[simd](/ja/docs/stdlib/simd)** — SIMD 組み込み関数を覆う高水準ラッパー。
- **[math](/ja/docs/stdlib/math)** — これらの組み込み関数上に構築された libm、テンソル、GPU レイヤー。
- **[mem](/ja/docs/stdlib/mem)** — CBGR（ケイパビリティ付き世代参照）はアトミックおよびメモリ組み込み関数を使用します。
- **[sys](/ja/docs/stdlib/sys)** — システムコール組み込み関数がプラットフォーム操作を駆動します。
- **[言語 → 属性](/ja/docs/language/attributes)** — `@llvm_only`、`@requires_runtime`、`@target_feature`。
