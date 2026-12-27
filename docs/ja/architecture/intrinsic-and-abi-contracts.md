---
sidebar_position: 20
title: 組み込み関数・値コピー・ABI 契約
description: VBC（Verum バイトコード）の組み込みディスパッチ、返却参照、値コピー、FFI バイトバッファ、クロスターゲットローワリング、および有界スタック走査を規定するコンパイラとランタイムの不変条件。
locale: "ja"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/ja/docs/architecture/intrinsic-and-abi-contracts"
---

# 組み込み関数・値コピー・ABI 契約 {#intrinsic-value-copy-abi-contracts}

Verum はすべてのプログラムを単一の中間表現である [VBC（Verum バイトコード）](/ja/docs/architecture/vbc-bytecode) を通じて実行し、Tier 0 インタープリタと Tier 1 LLVM AOT バックエンドの双方がこれを消費します。両ティアは隠れたランタイムシムなしに同一のセマンティクスを観測する必要があるため、言語宣言、VBC オペコード、メモリレイアウト、および外部 ABI の境界は、次の 6 つの厳格なアーキテクチャ契約によって規定されています。

1. **VBC ファーストの組み込みディスパッチ** — 単一のレジストリがプリミティブの識別子を所有し、どのティアにもプロジェクト独自作成の C/C++ 中間層は存在しません。
2. **有界走査とスタック非拡張の法則** — コンパイラおよびランタイムパスは、通常の OS スレッドスタック上で明示的な有界ワークリストを使用します。
3. **返却参照契約（`&T`）** — 実際に選択されたネイティブプロデューサと呼び出し箇所のレシートが、レジスタがアドレスを保持するか事前ロード済みの値を保持するかを所有します。
4. **値コピー契約** — `CloneTyped` は、7 つの構文上のコピー境界において、解決済みの宣言に従って所有ストレージをコピーします。
5. **FFI バイトバッファ契約** — パック済み `[Byte; N]` バッファ、予約ストライド `FatRef<T>` スライス、およびターゲット対応の `sockaddr` レイアウトが C ABI をクリーンに横断します。
6. **クロスターゲットローワリング不変条件** — プラットフォームごとのコード生成の判断はすべて LLVM モジュールのターゲットトリプルを読み取り、コンパイラホストの OS やアーキテクチャは決して参照しません。

```mermaid
flowchart LR
    Src["Verum ソース (.vr)"] --> VBC["VBC バイトコード + TypeRef"]
    Reg["組み込み関数レジストリ<br/>(verum_vbc::intrinsics)"] -. "識別子とアリティ" .-> VBC
    VBC --> T0["Tier 0: VBC インタープリタ<br/>直接オペコードハンドラ"]
    VBC --> T1["Tier 1: LLVM AOT ローワリング<br/>target_triple.rs + ネイティブレシート"]
    T0 --> OS["文書化された OS ABI<br/>(システムコール / libSystem / Win32)"]
    T1 --> OS
```

---

## クイックスタート {#quick-start}

実行可能なスニペットで、レコード境界を越えた借用フィールドの読み取りと明示的な値コピーを検証します。

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. VBC ファーストの組み込みディスパッチ契約 {#vbc-intrinsic-dispatch}

### メンタルモデル {#mental-model}

言語および標準ライブラリのプリミティブは **VBC 組み込み関数（VBC intrinsics）** です。組み込み関数レジストリ（`crates/verum_vbc/src/intrinsics/`）が各操作の正規の識別子とアリティを所有します。Tier 0 インタープリタは VBC 命令を直接実行し、Tier 1 バックエンドは同じ VBC 命令をターゲットマシン命令または LLVM IR へとローワリングします。

:::caution{title="手書き C/C++ 中間層の禁止"}
いずれの実行ティアも、プロジェクト独自作成の C または C++ コードの呼び出し、C シムをビットコードや静的アーカイブへコンパイルすること、あるいは不透明なホスト側 Rust のショートカットで置き換えることによって Verum プリミティブを実装してはなりません。LLVM、LLD、および TableGen へのコンパイラホストバインディング、ならびにプラットフォーム境界における文書化された OS ABI（[libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture) を参照）は、Verum 操作のローワリングとは明確に区別されます。
:::

標準ライブラリでは、組み込み関数を次の 2 つの正当な形式で宣言します。

```verum
// 形式 1: @intrinsic(...) 呼び出し形式を用いた本体付きラッパー
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// 形式 2: LLVM 正規組み込み関数名を持つ本体なし宣言
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### 本体の `@intrinsic` とテーブル権限 {#body-intrinsic-vs-table-authority}

本体が単一の `@intrinsic("...", args)` 呼び出しで構成されるすべての公開標準ライブラリ関数は、`register_stdlib_intrinsics`（`crates/verum_vbc/src/codegen/mod.rs`）にも事前登録**してはなりません**。

- ソース本体内の `@intrinsic(...)` 呼び出しが唯一のディスパッチ権限となります。
- 事前登録テーブルは、対応する Verum 本体を持たない本体なしメソッドエイリアス（`Duration`、`Instant`、`Stopwatch`、`PerfCounter`、`DeadlineTimer` のランタイムメソッドなど）専用に予約されています。
- 呼び出し可能な識別子は `intrinsic_name` から得られ、実行可能なソースの所有権は `has_source_body` から得られます。直接呼び出しとファーストクラス関数値を通じた呼び出しは、同一の識別子、アリティ、およびケイパビリティ検査を保持します。
- ネイティブ実装は正規のレジストリ識別子と検査済み ABI を通じてのみ厳格にバインドされます。シンボル名が一致するだけでは組み込みバインディングは付与されず、未サポートの組み込み宣言はデフォルトの `Unit` 値を捏造するのではなく明示的に失敗します。

### LLVM 正規エイリアス要件 {#llvm-canonical-alias-requirement}

`core/` 内のすべての本体なし `@intrinsic("llvm.<name>.<width>")` 宣言には、`crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic` 内に一致するエイリアスが必要です。このマッピングがなければ、呼び出しローワリングはその宣言を捕捉できず、`Unit` を返す空の本体なし呼び出しへとフォールスルーしてしまいます。

| LLVM 正規属性 | 正規レジストリエントリ |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### 呼び出し箇所のアリティ規律 {#call-site-arity-discipline}

すべての `@intrinsic("...", args)` 呼び出し箇所は、レジストリエントリの `param_count` と等しい数の引数を渡す必要があります。たとえば、2 オペランドのローテーション（`rotl`、`rotr`）は `@intrinsic("rotate_left", x, n)` と `@intrinsic("rotate_right", x, n)` にディスパッチし、3 オペランドのファネルシフト（`fshl`、`fshr`）は 3 つすべてのオペランド（`@intrinsic("fshl", a, b, c)`）を渡します。暗黙のゼロレジスタパディングやオペランドの切り捨ては禁止されています。

### `static mut` バッキングセル・アーキテクチャ {#static-mut-backing-cell-architecture}

通常の `static` 宣言はプログラムの存続期間を通じて 1 つの安定したバッキングセルを所有し、`@thread_local static` はネイティブ OS スレッドごとに 1 つの安定したバッキングセルを所有します。名前付き静的変数の生アドレスを取得する場合、レジスタエンコードされた参照ビットパターンを生成するのではなく、セルアドレス・オペコードへと直接ローワリングされます。

- `MemSubOpcode::StaticMutAddr`（`0x40`） — 宛先レジスタと 16 ビットの再配置済み宣言スロットをエンコードします。
- `MemSubOpcode::StaticMutAddrSized`（`0x41`） — より広いフラット割り当て向けにインラインバイト幅を追加します。

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // 安定したバッキングセルを指す StaticMutAddr (0x40) にローワリングされます。
    &mut AUDIT_FLAGS as *mut UInt8
}
```

両方の実行ティアは同一のストレージ不変条件を遵守します。

- マネージドロード、代入、借用参照（`StaticSlotRef`）、および生ポインタキャストは、宣言された幅でまったく同じアライメント済みバッキングセルを観測し、狭い符号付き整数、`Bool` バイトエンコーディング、および IEEE `Float32`/`Float64` ビットパターンを保持します。
- プログラム起動時には、ランタイム初期化後に宣言順で静的コンストラクタを実行し、各ネイティブスレッドは初回エントリ時に自身の `@thread_local` 初期化子を遅延実行します。完了した初期化子は再エントリ時に値を保持し、失敗した初期化子は巻き戻し後に再試行できます。
- 別々のインタープリタインスタンスは、それぞれ独立した静的セルを所有します。

### CBGR 参照タグ付けと 3 ティアディスパッチ {#cbgr-reference-tagging-three-tier-dispatch}

Verum の [3 ティア参照モデル](/ja/docs/architecture/cbgr-internals)（CBGR（ケイパビリティ付き世代参照））は、エスケープ解析と安全性証明の保証に従って借用をローワリングします。

| ティア | 構文 | 目標オーバーヘッド | 強制手段 |
|---|---|---|---|
| Tier 0 | `&T`, `&mut T` | `< 15 ns` | 実行時の世代 + エポック + ケイパビリティ検査 |
| Tier 1 | `&checked T`, `&checked mut T` | `0 ns` | コンパイラが証明したエスケープ安全性 |
| Tier 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | 明示的な `unsafe` 証明義務 |

Tier 0 では、インタープリタは参照を 3 つの異なるランタイム形状（および取り消し可能なヒープスロット射影 `RefField`、`RefFieldNamed`、`RefListElement`）で表現します。

1. **識別付き CBGR レジスタ参照（`Value::cbgr_regref`）** — フレームレジスタの借用（`&x`）に対して出力されます。`TAG_UNIT`（`0x3`）の内部にパックされ、ペイロードのビット 47 を識別マーカー、ビット 46 を可変性、ビット 24–45 を 22 ビットの世代カウンタ、ビット 0–23 を 24 ビットの絶対レジスタインデックスとして使用します（`crates/verum_vbc/src/value.rs`）。ビット 47 がセットされた `TAG_UNIT` は `TAG_INTEGER` と `Value::unit()`（ペイロード 0）の双方と完全に素であるため、符号や大きさにかかわらず、いかなるユーザー整数もレジスタ参照と衝突したりそれを偽造したりすることはできません。すべてのルックアップは、生存レジスタフレーム境界（`registers.is_live_slot`）と世代一致の双方を検証します（`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`）。
2. **ヒープ内部ポインタ / スロット射影** — レコードフィールドまたはコンテナ要素の借用（`&record.field`、`&xs[i]`）時に出力されます。マネージドフィールド射影は、正確な所有者、フィールド範囲、世代、エポック、およびケイパビリティを記録する取り消し可能なヒープチケットを発行し、所有者を解放すると未処理のすべてのチケットが即座に取り消されます。
3. **`ThinRef<T>`** — 16 バイトのヒープ / CBGR 構造体（`ptr`、`generation`、`epoch_and_caps`）です。

借用されたスカラー、借用されたフィールド、および借用されたスライス要素が同一に振る舞うよう、インタープリタのすべてのアンラップ箇所（`resolve_arg_value`、メソッドディスパッチ、インデックス参照）はすべての参照形状を対称的に処理しなければなりません。

### 正規スライスキーと表現の対称性 {#canonical-slice-keys-representation-symmetry}

2 つの補完的なディスパッチ不変条件が、ティア間の乖離を防ぎます。

- **正規スライスディスパッチキー（`Slice`）**: `core/collections/slice.vr` 内の `implement<T> [T]` は、すべてのスライスメソッドをプレフィックス `Slice` の下に登録します（`Slice.len`、`Slice.is_empty`、`Slice.iter` など）。すべてのメソッド解決レイヤー（VBC コード生成、Tier 0 ディスパッチ、および Tier 1 `lower_call_method`）は、固定配列 `[T; N]` を区別したまま、`[T]`、`&[T]`、`&mut [T]`、`&checked [T]`、および `&unsafe [T]` を `Slice` へと正規化します。スライスが `New`/`NewG` ではなく `RefSlice` によって生成される場合でも、到達可能性解析は同様に `Slice.*` メソッドを保持します。
- **コンストラクタとメソッドのレイアウト所有権**: 標準ライブラリ型のカスタムヒープレイアウトを代替するすべてのランタイムインターセプトは、単一の述語（`WellKnownType::has_builtin_constructor_intercept`）の下で構築とメソッド読み取りの**両方**を所有するか、あるいはどちらも所有してはなりません。すべての操作を網羅する統一されたレイアウトインターセプトが存在しない場合、`Channel<T>` や `Once` のような型は、宣言された標準ライブラリ本体をエンドツーエンドで実行します。

---

## 2. 有界走査とスタック非拡張の法則 {#bounded-traversal}

再帰的な AST、ネストされたジェネリックのインスタンス化、循環型定義、および深い値グラフは、決してホストのコールスタックオーバーフローの脅威となってはなりません。

:::warning{title="スタック拡張による回避策の禁止"}
`stacker`、動的スタック切り替え、セグメント化スタック、および OS スレッドスタックサイズの引き上げは、コンパイラ、プリコンパイラ、およびランタイム全体で禁止されています。再帰的なホストスタックの増幅は、明示的なヒープバックのワークキューと構造的に有界な操作で置き換える必要があります。
:::

すべての再帰ドメインは次の 3 つのルールに従います。

1. **明示的な反復ワークリスト**: 型単一化、値コピー計画（`copy_plan`）、CFG データフロー解析、およびシリアライゼーションは、ネイティブのコールスタック上で再帰するのではなく、明示的な有界スタックまたはキューを走査します。
2. **有限のリソース予算**: すべての有界パスは明示的な上限を定義し、それを枯渇させた場合は未定義動作やスタック障害ではなく、クリーンな診断メッセージまたは保守的なフォールバックを生成します。
3. **通常スタックでの検証**: 深くネストされた有効な入力とリソース上限拒否パスの双方が、デフォルトの OS スレッドスタック（スタンドアロンの `verum_stdlib_precompiler` ワーカースレッドを含む）上でテストされます。

| サブシステム | 有界構造 | 明示的上限 | 枯渇時の挙動 |
|---|---|---|---|
| 型付き値コピー（`verum_vbc::copy_plan`） | 明示的ワークスタック + トランザクション台帳 | `CopyLimits`: `max_work = 1 << 20`、`max_allocation_bytes = 64 MiB`（ペイロード/バッキング） | 決定的な `CopyFailure::WorkLimit` または `AllocationLimit` + 完全ロールバック |
| ネイティブ出力レシート（`verum_codegen`） | コンパイル単位ごとのコンパクトな箇所/本体テーブル | `131,072` 箇所、`524,288` 引数ワード、`1,024` 引数/箇所、`262,144` 命令/本体 | 証拠をクリーンに破棄し、保守的にフォールバック |
| ネイティブ射影解析（`verum_codegen`） | 順序付き CFG ワークリスト + 事前割り当て済みシンボリック木 | `512` シンボリックノード（深さ `16`）、`4,096` 生存ファクトノード、`256` レジスタ、`64` 新規オブジェクト、`64` 保留 CFG 状態、`16,384` 命令/本体、`32` アクティブ再帰本体、`2,000,000` 総命令数 | `Unknown` を生成（投機的ロードを出力しない） |

---

## 3. 返却参照契約（`&T`） {#returned-reference-contract}

### メンタルモデル {#mental-model-1}

レシーバが所有するストレージへの参照を返す標準的なアクセサを考えてみましょう。

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

実行時、表層の型 `&Text` のみからは、呼び出し元の宛先レジスタにどの物理的な 64 ビットワードが格納されているかを Tier 1 ネイティブバックエンドが判別することはできません。

- **スロット ADDRESS 規約**: レジスタは `Text` ハンドルを格納するストレージスロットのアドレスを保持します。フィールドリーダーまたはメソッドコンシューマはレイアウトを適用する前に 1 回のロードを実行する必要があり、一方で `*r` や `r` をそのまま返却する場合はアドレスを直接消費します。
- **事前ロード済み VALUE 規約**: レジスタはすでにロードされた要素値（`InteriorReference::LoadedElement` としてタグ付け）を保持します。フィールドリーダーはその値から直接読み取り、余分なロードを行うとユーザーデータをポインタとして参照外ししてしまいます。

### 4 種類のネイティブプロデューサ {#the-four-native-producers}

構文のみでは借用に対して出力される VBC オペコードが一意に定まらないため、この契約では参照プロデューサを VBC 命令によって分類します。

| ソース形式 | VBC 命令 | Tier 0 レジスタ表現 | Tier 1 ネイティブ表現 |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | 取り消し可能なヒープスロットチケット | スロット **ADDRESS** |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | マネージドスロットまたは外部 ABI バイト **ADDRESS** | フィールド **ADDRESS** |
| `&self.items[i]` (共有) | `CbgrExtended::RefListElement` (`0x0B`, access `1`) | 検査済み・取り消し可能な要素参照 | 事前ロード済み要素 **VALUE** (`LoadedElement`) |
| `&mut self.items[i]` (書き込み可) | `CbgrExtended::RefListElement` (`0x0B`, access `2`) | 検査済み・書き込み可能な要素参照 | ストレージ **ADDRESS** + 物理要素幅 |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | 事前ロード済み要素 **VALUE** | ストレージ **ADDRESS** |

:::note{title="DerefValue がティア間で異なる理由"}
`DerefValue`（`0x1E`）は、不変生ポインタが単一の Verum `Value` スロット（インラインの C レイアウトレコード配列ではない）を指していることを示します。Tier 0 では、汎用 `Deref` が整数タグ付きアドレスと整数値を区別できないため、`DerefValue` がプロデューサ側でロードを実行します。Tier 1 では、`Deref` がすでに生アドレスを通じてロードするため、`DerefValue` はアドレスを保持して二重の参照外しを回避します。可変借用（`&mut *p`）は、書き込みがバッキングストレージに届くよう、両ティアで常にアドレスを保持します。
:::

### 宣言された `&T` のみでは権限にならない理由 {#why-declared-t-alone-is-not-authority}

ネイティブローワリングは、ロードを出力するかどうかを決定する際に、宣言された `&T` シグネチャ（あるいは単独で読み取った VBC 本体でさえ）に依存することはできません。

1. **同じ綴り、異なるキャリア**: `SliceIter.next`（`RefListElement`）と生ポインタイテレータ（`RefRawAddr` / `0x0D`）はどちらも `-> Maybe<&T>` と宣言されていますが、正反対のペイロードワードを運ぶことがあります。
2. **ラップされた参照（`Maybe<&T>`）**: 参照が直和ペイロード（`GetVariantData` / `GetVariantDataRef`）の内部で返却境界を横断する場合、抽出権限は正確な直和の所有者、バリアントタグ、およびフィールドに限定されなければなりません。`Result<&T, E>` に対して無条件にアンラップを行うと（同じくフィールド 0 を占める）`Err` が破壊され、`Maybe<&mut T>` をアンラップすると書き込み透過（write-through）ストレージが失われます。
3. **ランタイム置換による VBC 本体前提の無効化**: ネイティブローワリングが呼び出しをソース VBC 本体ではなく組み込み関数やランタイムヘルパーへリダイレクトした場合、未実行の VBC 本体を読み取ると、スカラー結果に対してスロットアドレスと誤推論してしまいます。

### 共有ネイティブ呼び出しレシート（`Call`、`CallG`、`CallM`） {#shared-native-call-receipts-call-callg-callm}

静的に解決されたメソッドは `Call { func_id }` に、ジェネリック呼び出しは `CallG` に、動的/プロトコルメソッド呼び出しは `CallM` にローワリングされます。これら 3 つの出力パスはすべて、実際に出力された呼び出しを表す 1 つの共有**ネイティブ出力レシート（native emission receipt）**を記録します。

```mermaid
flowchart TD
    Emit["Call / CallG / CallM の出力"] --> Receipt["ネイティブ出力レシート<br/>• 確定済み LLVM 呼び出し先本体<br/>• 適合後の引数位置<br/>• 正規化された結果キャリア"]
    Receipt --> Check{"本体の確定と<br/>プロデューサの証明済み？"}
    Check -- "いいえ（置換 / 不透明 / 循環 / 予算超過）" --> Noop["Unknown → 投機的ロードを出力しない"]
    Check -- "SlotAddress + 呼び出し元が内容を要求" --> Load["呼び出し箇所で単一ロードを出力"]
    Check -- "SlotAddress + 呼び出し元が参照外し / 書き込み / 返却" --> Pass["スロットアドレスを保持"]
    Check -- "LoadedElement" --> Mark["InteriorReference::LoadedElement を記録"]
```

- **非対称な走査の厳格さ**: 呼び出し先側の `Ret` からの後方走査は**健全（sound）**でなければなりません。読み取り不能な命令、不透明な置換、または混在した返却はすべて `Unknown` を返すバリアとして機能します（偽陽性は非ポインタを参照外ししてしまうためです）。呼び出し元側の前方運命走査は、相互排他的な制御フロー分岐をまたいで**非破壊的（non-killing）**であり、返却された可変借用（`MapEntry.or_insert_with` など）がローカルな内容読み取りと誤認されることはありません。
- **引数として渡されるフィールド参照**: ネイティブ `RefField` ローワリングは、ローカルリーダー向けにロード済みフィールド値を保持しつつ、元のフィールドアドレスを保持するエイリアスごとのランタイムサイドカーを維持できます（上書き時にクリアされ、`Mov` で伝播されます）。スカラー参照、安全でない参照（unsafe-reference）、および書き込み専用可変パラメータは元のフィールドアドレスを受け取るため、インプレース置換（`swap`、`replace`）は所有レコードフィールドを直接更新します。
- **ジェネリックアダプタと狭いストライド**: `EnumerateIter.next` や `SkipIter.next` のような単一の多相アダプタは、異種の内部イテレータ（8 バイトスロットの `List<Int>` 対 1 バイトストライドの `&[Byte]`）に対して動的にディスパッチします。任意のアダプタ深さをまたいで消去された狭いストライドを静的な呼び出し箇所のルールで復元することはできないため、狭要素の参照転送には呼び出し箇所の推測ではなくキャリアレベルの幅メタデータが必要です。

---

## 4. 値コピー契約 {#value-copy-contract}

### メンタルモデル {#mental-model-2}

Verum では、値のコピーはコピー元を保持しつつ、所有されるすべてのコンポーネントの独立した所有権をコピー先に付与します。所有権の境界は、**解決済みの型宣言**（`CloneTyped` が `verum_vbc::copy_plan` へ渡す `TypeRef`）によってのみ決定され、短い型名、ヒープヘッダ、または生ポインタの形状から推論されることは決してありません。

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // プレイスコピー -> CloneTyped:
                                            //   title と tags は深くコピーされ、
                                            //   owner は同一の Shared<Text> 割り当てを保持する。
    let fresh = Document {                  // 新規の一時値 -> 直接ムーブされ、余分なコピーはない。
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Shared<Text> のプレイスコピー -> アトミックな保持 (+1)。
    };
    (independent, fresh)
}
```

### コアコピールール {#core-copy-rules}

1. **プレイスはコピーされ、一時値は転送される**: 名前付き束縛（`self` を含む）および明示的な参照外し（`*r`）は、その型がコピーを許可する場合にコピーされます。新規の一時値は宛先へ直接ムーブされます。アフィンおよび線形所有者は、`CloneTyped` を呼び出す代わりにその義務を転送します。
2. **所有コンポーネントは宣言型に従ってコピーされる**: レコード、タプル、アクティブな直和ペイロード、固定配列、`Text`、`List<T>`、`Deque<T>`、および `Map<K, V>` は独立した所有ストレージを割り当て、`copy_plan` を通じて各所有子を構造的かつ再帰的にコピーします。
3. **共有所有権は共有のまま維持される**: `Shared<T>` をコピーすると、`RetainCopy`（1 ずつのアトミックインクリメント）によって既存の割り当てが保持されます。`Weak<T>` をコピーするとオブザーバが 1 つ追加されます（ペイロード破棄時に使用される強グループの下位クレームビットを保持するため、2 ずつのアトミックインクリメント）。最後の強ハンドルがドロップされた後でも `Weak<T>` をコピーすることは可能であり、アップグレードすると常に `Maybe.None` になります。
4. **参照は参照のまま維持される**: `&T`、`&checked T`、または `&unsafe T` をコピーすると、参照先の複製やライフタイム延長を行うことなく、参照記述子とその修飾子がコピーされます。
5. **許可がコピーに先行する**: アフィンまたは線形リソース、可変参照、未解決の型宣言、あるいは非所有のキャプチャ環境を持つクロージャが、そのランタイム表現からコピー許可を得ることは決してありません。通常の値コピーがユーザー定義の任意の `Clone` メソッドを呼び出すことはありません。

### 7 つの構文上のコピー位置 {#the-seven-syntactic-copy-positions}

VBC コード生成は、7 つの構文上の境界（およびユーザーメソッドによるオーバーライドが適用されない場合の検査済み構造的 `.clone()` 呼び出し）において、宣言を伴う `CloneTyped` を出力します。

| # | コピー位置 | Verum の例 | セマンティクス |
|---|---|---|---|
| 1 | ローカル束縛 | `let b = a;` | プレイス `a` をコピーし、新規の一時値は転送します |
| 2 | 代入 | `b = a;` | プレイス `a` をターゲットスロット `b` にコピーします |
| 3 | レコードフィールド / 省略記法 | `Holder { value }` | 名前付きプレイスを所有フィールドストレージにコピーします |
| 4 | 直和ペイロード / バリアントフィールド | `Choice.Value(value)` | ペイロードをアクティブなバリアントストレージにコピーします |
| 5 | 値渡しによる先行評価の呼び出し引数 | `fn consume(v: Holder)` / `async fn` / `CallM` | 呼び出し境界でコピー可能なプレイスをコピーし、呼び出し先が値パラメータを管理・クリーンアップします |
| 6 | 射影されたパラメータ結果 | `fn take_item(h: Holder) -> Item { h.item }` | 外側のパラメータのクリーンアップが実行される前に、射影されたフィールド/要素をコピーします |
| 7 | ジェネリック所有受け渡しと配列反復 | `[seed; count]` (`count > 1`) またはジェネリックな `T` プレイス | 具体的な型ウィットネスの下で各スロットをコピーします（単一要素の反復は直接ムーブします） |

ブロック末尾の受け渡しは `ResultDemand` によって制御されます。外側の式がブロックの末尾値を消費し、かつその末尾がローカル束縛を指している場合、早期のレキシカルな `DropRef` を発生させることなくその束縛が結果レジスタへ転送されます。ブロックの値が破棄される場合（式文やループ本体など）、そのローカル変数は通常のスコープクリーンアップを保持します。

### ストレージ操作とトランザクション保証 {#storage-operations-transactional-guarantees}

| 宣言された形状 | `CloneTyped` ストレージ操作 |
|---|---|
| スカラーまたは即値 `Text` コーデック | ヒープ割り当てなしでキャリア値を保持します |
| ヒープ `Text` レコード | 初期化済みプレフィックス用の独立したレコードとバイトバッファを割り当てます（余剰容量は省略）。プロデューサのストレージレシートにより検証されます |
| 参照（`&T`, `&checked T`, `&unsafe T`） | 参照先を走査せず、参照と修飾子を保持します |
| 呼び出し可能オブジェクト（`fn(...) -> ...`） | キャリアを保持する前に正確な空環境プロデューサと意味的シグネチャを検証し、非所有キャプチャを拒否します |
| レコードまたはタプル | 独立したストレージを割り当て、所有されるすべてのフィールドをコピーします |
| 直和型 | アクティブな宣言済みバリアントペイロードを独立したストレージにコピーします |
| 固定配列 `[T; N]` | 要素宣言に従って正確に `N` 個の要素をコピーします（読み取り許可、生存範囲、形式、および正確な長さを検査します） |
| 登録済み `List<T>` または `Deque<T>` | 独立したバッキングストレージを割り当て、初期化済み要素をコピーします |
| 登録済み `Map<K, V>` | 独立したテーブルを割り当て、占有されているキーと値をコピーします |
| 登録済み `Shared<T>` / `Weak<T>` | 浅いハンドルラッパーを割り当て、`RetainCopy` を介してカウンタをアトミックに保持します（ネイティブローワリング全体でスロット書き込み権限を保持） |

すべての `CloneTyped` の実行は**トランザクショナル**です。

- 共有ハンドルの保持インクリメントが実行される**前に**、ストレージ検証とすべての新規ペイロード割り当てが完了します。
- すべての保持が成功した後にのみ結果が公開されます。何らかの失敗が発生した場合、新しく割り当てられたストレージは解放され、現在のトランザクションによる保持インクリメントのみがロールバックされます。
- 重複する所有子は独立してコピーされます。所有ストレージを通じた循環は拒否されます（`CopyFailure::OwnedCycle`）が、`Shared<T>` や参照を通じた循環は走査されません。
- 失敗コード（`InvalidStorage`、`OwnedCycle`、`WorkLimit`、`AllocationLimit`、`AllocationFailure`、`RetainRefused`、`RollbackFailure`）が発生しても、浅いエイリアシングへフォールバックすることは決してありません。
- 固定幅の生メモリストア（`store_byte`、`store_i32`、`store_i64` および生の `*ptr = v`）はアドレッシングされたスロットの状態を追跡し、Tier 0 に加えて Tier 1 AOT でもローカルな読み取り専用借用権限をネイティブに強制して、不変借用から導出されたポインタ経由の書き込みを拒否します。

---

## 5. FFI バイトバッファ契約 {#ffi-byte-buffer-contract}

### メンタルモデル {#mental-model-3}

外部の C および OS API は連続した生バイト列（`void*`、`const uint8_t*`）を期待するのに対し、汎用的な Verum コンテナは NaN ボックス化された 8 バイトの `Value` スロットを格納します。FFI 境界を安全に越えるには、**パック済みバイト配列**、**予約ストライドスライス**、および**スライスを受け取るラッパーシグネチャ**が必要です。

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// ルール: FFI ラッパーは &[Byte] / &mut [Byte] を受け取り、内部で生ポインタを抽出します。
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // ルール: パック済み TypeId::U8 ストレージを割り当てるために [Byte; N] を明示的に注釈します。
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### パック済み `[Byte; N]` と NaN ボックス化 `List<Byte>` の比較 {#packed-byte-n-vs-nan-boxed-list}

| 形式 | バッキング表現 | 要素ストライド | C `void*` に対して安全か |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | パック済み `NewByteArray` (`0x30`, `TypeId::U8`) | `1 バイト`連続 | **はい** |
| `let mut b = [0_u8; N];`（注釈なし） | 汎用 `List` (`TypeId::LIST`) | `8 バイト`（NaN ボックス化 `Value` スロット） | **いいえ**（AOT が破綻し、マーシャリングが必要） |

また、Tier 0 と Tier 1 では、パック済み配列の周囲に割り当てメタデータを配置する方法も異なります。

- **Tier 0 インタープリタ**: `heap.alloc` は先頭に `ObjectHeader` を付与します。オブジェクト参照はヘッダベースを指し、連続するバイトペイロードは `base + OBJECT_HEADER_SIZE` から始まります。
- **Tier 1 LLVM AOT**: `verum_cbgr_allocate` は 32 バイトの `AllocationHeader` を返却されるユーザーポインタの**直前**（`user_ptr - 32`）に配置します。ユーザーポインタからの順方向オフセットはペイロードバイトを直接読み取り、`[T; N]` のコンパイル時長 `N` は `.len()`、`is_empty()`、`len(x)`、`&a[..]`、`a[..]`、および `&a` においてフロントエンドによって定数畳み込みされます。

### 予約ストライド `FatRef<T>` レイアウト {#reserved-stride-fatref-layout}

サイズ不定スライスは、32 バイトの `FatRef<T>` 記述子（`core/mem/fat_ref.vr`、`@repr(C, size(32), align(8))`）として VBC を横断します。

```text
オフセット サイズ フィールド         意味
---------  ------ ----------         ----
0x00       8 B    ptr                連続データポインタ（ベース + ヘッダ、またはバッキングデータ）
0x08       4 B    generation         期待される CBGR 割り当て世代
0x0C       4 B    epoch_and_caps     ビット 0..15: ケイパビリティ | ビット 16..31: エポック
0x10       8 B    metadata           要素数（スライス）または vtable ポインタ（dyn）
0x18       4 B    offset_from_base   割り当てベースからのバイトオフセット（サブスライス）
0x1C       4 B    reserved           ストレージ形式: 0 = Value スロット、1/2/4/8 = パック済み整数、
                                     0x84/0x88 = パック済み Float32/Float64
```

`RefSlice` およびスライスコンシューマ（`Unslice`、`SliceLen`、`Subslice`、`SplitAt`、`SliceGet`）の双方は、正規の 24 バイトスライスセル（`{data@0, len@8, elem@16}`）、刻印済み `BYTE_SLICE` パック（`Text.as_bytes()` によって生成）、および `List` オブジェクトを網羅する単一の統一コンテナ分類器（`emit_container_view`）を参照しつつ、配列型が静的に既知である場合は常にフロントエンドが出力した静的要素ストライドを尊重します。

### ポインタ抽出、非サイズ化、およびレコード借用 {#pointer-extraction-unsizing-and-record-borrowing}

- **サブスライス強制変換**: 任意の `[T; N]` に対する素の `&arr` / `&mut arr` は、`RefSlice` を介して `&arr[..]` / `&mut arr[..]` とまったく同じストライドタグ付き `FatRef` へ非サイズ化されます。FFI 境界においては `&buf[..]` / `&mut buf[..]` と記述するのが依然として最も明快な記法です。
- **`.as_ptr()` / `.as_mut_ptr()`**: `&[Byte]` / `&mut [Byte]` サブスライスおよびパック済み `[Byte; N]` 配列の双方において、連続する先頭要素データポインタを返します。
- **スライスを絶対に `transmute` しない**: `transmute(slice)` は `slice.ptr` を抽出するのではなく 32 バイトの `FatRef` 記述子ビットを再解釈するため、C 側の書き込みがバッファではなく記述子を破壊する原因になります。
- **安全なラッパーでは生ポインタではなくスライスを受け取る**: 安全な FFI ヘルパーは `&[Byte]` / `&mut [Byte]` を受け取り、ラッパー内部で `.as_ptr()` / `.as_mut_ptr()` を呼び出します。
- **スカラーとレコードは型なしバイトバッファではない**: 生の `void*` ペイロードのために `&scalar as &unsafe Byte` や `&record as &unsafe Byte` へキャストしてはなりません。型なしバイト列はパック済み `[Byte; N]` にシリアライズしてください。型付き C 構造体には `@repr(C)` を宣言します。ポインタフィールドアクセス `(*p).field` はターゲット ABI のバイトオフセットを使用し、論理値および整数フィールドから成る具象的な `@repr(C)` レコードを借用する固定シグネチャの外部呼び出しでは、その Verum ワードスロットをアライメント済み C 一時領域にパックし、復帰時に可変フィールドを書き戻します。
- **生ポインタエイリアス用の可変出力パラメータ**: 生ポインタエイリアス型（`type Handle is *mut Byte;` や `PthreadT` など）の可変ローカル変数またはパラメータに対して `&mut handle as *mut Handle` を取得すると、格納されたポインタ値ではなく束縛のスタックスロットがアドレッシングされ、`&ptr` に対する不変借用検査を維持したまま両ティアで C の出力パラメータ（`*mut Handle`）がハンドルを安全に書き戻せます。

### プラットフォームごとの `sockaddr` レイアウト {#per-platform-sockaddr-layout}

ソケットアドレスのシリアライズ（`core/net/udp.vr` および `core/net/tcp.vr` の `serialize_socket_addr` と `deserialize_socket_addr`）は、ターゲットカーネルのバイトレイアウトと一致していなければなりません。

| オフセット | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len`（IPv4 は `16`、IPv6 は `28`） | `sin_family` 下位バイト（`AF_INET` / `AF_INET6`） |
| `1` | `sin_family`（`AF_INET` / `AF_INET6`） | `sin_family` 上位バイト（`0`） |
| `2..3` | `sin_port`（ビッグエンディアン） | `sin_port`（ビッグエンディアン） |
| `4..7` | `sin_addr`（4 個の IPv4 オクテット） | `sin_addr`（4 個の IPv4 オクテット） |
| `8..15` | `sin_zero`（8 個のゼロバイト） | `sin_zero`（8 個のゼロバイト） |

macOS でバイト `0` を読み取ると、`AF_INET` ではなく `sin_len`（`16`）が返ります。プラットフォームごとにゲートされた `@cfg(target_os = ...)` アームにより、シリアライズとデシリアライズの双方がカーネルと一致することが保証されます。

---

## 6. クロスターゲットローワリング不変条件（`target_triple.rs`） {#cross-target-lowering}

LLVM IR 出力におけるプラットフォームごとのすべての決定（システムコール番号、`sockaddr` レイアウト、ソケットオプション定数、`errno` アクセサ、futex プリミティブ、およびポインタ妥当性ヒープ下限）は、ホスト側 Rust の `#[cfg(target_os = "...")]` や `#[cfg(target_arch = "...")]` ゲートではなく、**必ず LLVM モジュールのターゲットトリプルを検査しなければなりません**。

:::warning{title="ホスト側の #[cfg] ゲートはクロスコンパイルを破壊する"}
ホスト側の `#[cfg(target_os = "...")]` はユーザープログラムのローワリング時ではなく、`verum_codegen` 自身のコンパイル時に束縛されます。Linux aarch64 をターゲットとする macOS コンパイラは、Linux の `svc #0` システムコール（aarch64 では `SYS_clock_gettime = 113`、x86_64 では `228`）ではなく Darwin の `libSystem` 呼び出しと Darwin の `CLOCK_MONOTONIC` 定数を出力してしまい、逆に Darwin をターゲットとする Linux コンパイラは Mach-O バイナリ内に生の Linux カーネルトラップを出力してしまいます。
:::

`crates/verum_codegen/src/llvm/target_triple.rs` が唯一の正規検査 API です。

| ヘルパー API | スコープ | 選択対象 |
|---|---|---|
| `target_is_linux(module)` | LLVM `Module` | 直接 `syscall` / `svc #0` による libc 非依存ローワリング |
| `target_is_darwin(module)` | LLVM `Module` | Apple `libSystem.B.dylib` ABI（`macos`, `ios`, `tvos`, `watchos`） |
| `target_is_windows(module)` | LLVM `Module` | `kernel32.dll` + `ntdll.dll` ABI |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | LLVM `Module` | BSD ABI ファミリ（`freebsd`, `openbsd`, `netbsd`, `dragonfly`） |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | LLVM `Module` | アーキテクチャ固有のシステムコールテーブルと命令ローワリング |
| `target_supports_native_futex(module)` | LLVM `Module` | Darwin `__ulock_wait`/`__ulock_wake` または Linux x86_64/aarch64 `SYS_futex` |
| `heap_floor(module)` | LLVM `Module` | ポインタ妥当性下限（Darwin では `0x1_0000_0000`、その他では `0x1_0000`） |
| `triple_str_is_*` / `triple_str_os_family(triple)` | 生トリプル文字列 | モジュール前リンカフラグおよびランタイム選択 |

---

## 関連項目 {#see-also}

- [VBC バイトコード](/ja/docs/architecture/vbc-bytecode) — 命令エンコーディング、拡張オペコードテーブル、およびバイトコードのワイヤフォーマット。
- [CBGR 内部構造](/ja/docs/architecture/cbgr-internals) — `AllocationHeader`、`ThinRef<T>`、`FatRef<T>`、および世代検査のメカニズム。
- [コード生成](/ja/docs/architecture/codegen) — Tier 1 の VBC から LLVM へのローワリングパイプライン。
- [libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture) — 生成プログラムの厳格な OS 境界と検証ワークフロー。
- [標準ライブラリ・リングアーキテクチャ](/ja/docs/architecture/stdlib-ring-architecture) — `core/` の 9 層リング構成と `.vbca` プリコンパイル。
