---
sidebar_position: 3
title: VBC バイトコード
description: "Verum ドキュメント: VBC バイトコード。"
locale: "ja"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/ja/docs/architecture/vbc-bytecode"
---

# VBC — Verum バイトコード {#vbc-verum-bytecode}

VBC（Verum バイトコード）は Verum の統一中間表現です。
すべてのプログラムは VBC にローワリングされ、
そこからインタプリタが直接実行するか（Tier 0）、
AOT バックエンドが LLVM IR へローワリングします（Tier 1）。
同じモジュール形式は、MLIR 経由で PTX / HSACO / SPIR-V / Metal へローワリングされる
GPU カーネルも保持します。

## クイックスタート {#quick-start}

コンパクトなループおよび分岐カーネルを Tier 0（`verum run --interp`）で実行するか、`verum build --emit-vbc` でローワリング後のレジスタバイトコードを検査します：

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## 設計目標 {#design-goals}

1. **単一 IR** — VBC はバイトコードであると同時にローワリング対象でもあります。
   メインパイプラインに独立した MIR は存在しません。
2. **型付き** — すべての値とレジスタは、
   検証器（verifier）がチェック可能な型を持ちます。
3. **CBGR（ケイパビリティ付き世代参照）対応** — 世代（generation）／エポック（epoch）／ケイパビリティのチェックは
   明示的なオペコード（`Ref`、`Deref`、`ChkRef`、`RefChecked`、
   `RefUnsafe`、`DropRef`）になっており、
   ティアの決定がバックエンドまでそのまま保持されます。
4. **Cubical 対応** — パス型（path type）およびトランスポート（transport）には
   専用のオペコードがあり、リリースビルドのコード生成では恒等演算（identity）へと消去されます。
5. **ポータブル** — 配布のためにシリアライズ可能です（コンパイル済みの `.vbca` アーカイブは、
   VBC + メタデータ + オプションの証明証明書を格納します）。

## 実践での VBC の検査 {#inspecting-vbc}

| 目的 | コマンド | 備考 |
|---|---|---|
| Tier 0 VBC インタプリタ上で直接実行する | `verum run --interp src/main.vr` | LLVM コード生成をスキップし、1 秒未満の編集・実行サイクルを実現 |
| コンパイラの VBC 形式バージョンとアーカイブ互換性を確認する | `verum vbc-version <ARCHIVE>` | `.vbca` アーカイブの VBC スキーマ／形式バージョンを出力 |
| フェーズごとのコンパイル時間（VBC ローワリングを含む）を計測する | `verum build --timings` | パース、型チェック、VBC ローワリング、LLVM コード生成の内訳を表示 |
| CBGR 参照ティア昇格の判定を検査する | `verum analyze --escape` | どの `&T` 参照が `Ref` から `RefChecked` へ昇格するかを表示 |

## オペコードマップ {#opcode-map}

VBC には**主オペコードが 249 個**、**20 個の拡張テーブル**に**サブオペコードが 973 個**定義されています（`crates/verum_vbc/src/instruction.rs`）。
これらの数には予約済みの項目も含まれます。

主オペコードの `0x82` は予約済みです。キャッシュのスロットだけで呼び出し先の関数を指定することはできません。

| 範囲           | ファミリ                       | 主なオペコード |
|----------------|--------------------------------|----------------|
| 0x00 – 0x0F    | ロード / 移動 / 変換           | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | 整数算術および拡張             | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | 浮動小数点算術および拡張       | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | ビット演算 + 汎用算術          | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | 比較                           | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | 制御フロー                     | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | オブジェクト / コレクション    | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **CBGR 参照**                  | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / テキスト / 型付き参照   | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | ジェネリックディスパッチ       | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | パターンマッチおよび論理       | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | 非同期 / 構造化並行性          | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | コンテキスト / ケイパビリティ / メタ | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | 反復 / テキスト / 集合         | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | 例外 / 契約 / Cubical / チャネル | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | システムコール / アトミック / 自動微分 | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | システム / 時刻 / Mach / 同期  | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / テンソル / ML            | `GpuExtended` (0xF8), `GpuSync` (0xF9), `GpuMemcpy` (0xFA), `GpuAlloc` (0xFB), `TensorExtended` (0xFC), `MlExtended` (0xFD) |

オペコードスロット `0xF4–0xF7` および `0xFE–0xFF` は未割り当てです。
従来のトップレベルテンソルオペコードは `TensorExtended`（`0xFC`）に統合され、
`0xF0–0xF3` はプラットフォーム時刻、OS/ランタイム、Mach VM、
および同期拡張のために解放されました。

### 拡張オペコードテーブル {#extended-opcode-tables}

プライマリプレフィックスオペコードは、2 バイト目のサブオペコードテーブルへディスパッチします。

- **`TimeExtended` (0xF0)** — モノトニック時刻、リアルタイム時刻、生モノトニック時刻、
  スレッド／プロセス CPU クロック、ナノ秒／ミリ秒スリープ、および
  `Rdtscp`（`TimeSubOpcode`、8 個の演算）。
- **`SysExtended` (0xF1)** — PID/TID、`Mmap`/`Munmap`/`Madvise`、
  エントロピーと RNG、Linux シグナル監視、実行ティアクエリ、バックトレースフレーム、
  環境変数／argv、コンテキストスロット操作、および I/O レディネス待機
  （`SysSubOpcode`、32 個の演算）。
- **`MachExtended` (0xF2)** — Darwin Mach VM（`VmAllocate`、
  `VmDeallocate`、`VmProtect`）、Mach セマフォ、エラー文字列、および
  `SleepUntil`（`MachSubOpcode`、9 個の演算）。
- **`SyncExtended` (0xF3)** — futex の待機／起床、スピンロック、park/unpark、
  waitgroup、アトミック RMW、スレッド／コンパイラフェンス、および TLS スロットアクセス
  （`SyncSubOpcode`、23 個の演算）。
- **`TensorExtended` (0xFC)** — `TensorSubOpcode`（152 個の演算：行列積、
  バッチ行列積、畳み込み、einsum、softmax、layer norm、batch norm、リダクション、
  インデクシング、正規表現／ジオメトリヘルパー）およびオーバーフローテーブル
  `TensorExtSubOpcode`（17 個の演算：`RmsNorm`、`FlashAttention`、`Fft`、
  `Scatter`、連続ビュー、パーミッションフック）によって支えられる統一テンソル命令名前空間。
- **`GpuExtended` (0xF8)** — カーネル起動、同期、memcpy、ストリームおよびイベント管理、
  デバイス割り当て（`GpuSubOpcode`、97 個の演算）。
- **`CubicalExtended` (0xDE)** — パス / 区間 / 一価性
  （`CubicalSubOpcode`、19 個の演算）：`PathRefl`、`PathLambda`、`PathApp`、
  `PathSym`、`PathTrans`、`PathAp`、`Transport`、`Hcomp`、
  `IntervalI0`、`IntervalI1`、`IntervalMeet`、`IntervalJoin`、
  `IntervalRev`、`Ua`、`UaInv`、`EquivFwd`、`EquivBwd`、`GlueEmpty`、`Unglue`。
- **`SimdExtended` (0x2A)** — `VecSplat`、`VecLoad`、`VecAdd`、`VecFma`、
  `VecShuffle`、`VecReduce`、gather / scatter を含む 67 個の SIMD 演算。
  バリアント数は、`SimdSubOpcode::ALL` に対するリグレッションテスト
  `simd_meta_count_pinned_at_sixty_seven` によって固定されています。
- **`MathExtended` (0x29)**、**`LogExtended` (0xBE)**、
  **`FfiExtended` (0xBC)**、**`MemExtended` (0xBF)**、**`ArithExtended` (0xBD)**、
  **`CharExtended` (0x2B)**、**`TextExtended` (0x79)**、
  **`CbgrExtended` (0x78)**、**`CmpExtended` (0x4F)**、
  **`MlExtended` (0xFD)** — 各ファミリ固有の拡張。
- **`Extended` (0x1F)** — 単一のファミリ名前空間に収まらない第一級命令のための
  汎用拡張バイト（`ExtendedSubOpcode`、109 個の演算）。ワイヤ形式は
  `[0x1F] [sub_op:u8] [operands...]` です。サブオペコード `0x00` は
  前方互換性のアンカーとして予約されており、エンコーダは出力せず、
  デコーダは no-op として受け入れます。

#### 拡張オペランド長プレフィックス {#extended-operand-length-prefix}

長さプレフィックス付きファミリには、算術、FFI、メモリ、CBGR、
テンソル、および GPU 演算が含まれます。そのワイヤレイアウトは次のとおりです。

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

このバイト数により、構造デコーダはペイロードをコピーするだけでよい場合でも、
後続の命令の位置を特定できます。汎用 `Extended` オペコードはこれとは異なる形式を使用し、
そのサブオペコードがオペランドを直接決定します。

実行時において、各レジスタ、整数、および浮動小数点オペランドは現在の関数内に収まらなければなりません。
切り詰められたオペランドは、モジュール内で別の関数が直後に続いていたとしても、
開始プログラムカウンタで `InvalidBytecode` を発生させます。

### スライスオペコード（`CbgrExtended` 0x00–0x0A） {#slice-opcodes-cbgrextended-0x00-0x0a}

VBC におけるスライスは、`reserved` フィールド（`0 = NaN ボックス化された Value`、
`1/2/4/8 = 生の整数ストライド`、`0x84/0x88 = パック済み浮動小数点数`）に
`(ptr, len, elem_size)` メタデータを保持する `FatRef` 値です。
対応するサブオペコードは次のとおりです。

| サブオペコード      | コード | 形式                                     | 備考 |
|---------------------|--------|------------------------------------------|------|
| `RefSlice`          | 0x00   | `dst, src, start, len`                   | 配列／リストからの部分参照。ソースの ObjectHeader からストライドを推論します。 |
| `RefInterior`       | 0x01   | `dst, base, field_offset:u32`            | 構造体内部参照。 |
| `RefArrayElement`   | 0x02   | `dst, base, index`                       | 配列要素参照。 |
| `RefTrait`          | 0x03   | `dst, src, vtable_id:u32`                | トレイトオブジェクトのファットポインタ。 |
| `Unslice`           | 0x04   | `dst, slice_ref`                         | 生ポインタを抽出します。 |
| `SliceLen`          | 0x05   | `dst, slice_ref`                         | FatRef から `metadata` を読み取ります。 |
| `SliceGet`          | 0x06   | `dst, slice_ref, index`                  | ストライド対応（`reserved` を参照）。 |
| `SliceGetUnchecked` | 0x07   | `dst, slice_ref, index`                  | 同上（境界チェックなし）。 |
| `SliceSubslice`     | 0x08   | `dst, src, start, end`                   | ストライド対応の部分スライス取得。 |
| `SliceSplitAt`      | 0x09   | `dst1, dst2, src, mid`                   | 2 つの FatRef `[0..mid)` / `[mid..len)` を生成します。 |
| `RefSliceRaw`       | 0x0A   | `dst, ptr, len, stride:u8`               | 指定された要素ストライド（1、2、4、または 8 バイト）で生ポインタから始まる FatRef を構築します。 |

`TextSubOpcode::AsBytes`（`0x34`、`TextExtended` 0x79 配下）は、
値が NaN ボックス化された短文字列（small string）であるかヒープ割り当てされた `Text` であるかにかかわらず、
`text.as_bytes()` のディスパッチ先となります。`elem_size = 1` のバイトスライス `FatRef` を実体化し、
返される参照が安定したアドレスを持つように、短文字列のインライン 6 バイトを
新しいヒープバッファへコピーします。

最大のテーブルは、`TensorSubOpcode`（152）、`ExtendedSubOpcode`（109）、
`GpuSubOpcode`（97）、`MathSubOpcode`（84）、`MlSubOpcode`（70）、
`MemSubOpcode`（67）、`SimdSubOpcode`（67）、`ArithSubOpcode`（64）、および
`CbgrSubOpcode`（60）です。

## モジュール形式 {#module-format}

VBC モジュールは自己記述型のレイアウトを持ちます。

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        ビットフィールド
  module_name_offset: 文字列テーブルオフセット
string_table:   一意の UTF-8 文字列（オフセット 0 は空文字列）
type_table:     インターン化された型のリスト
const_table:    インターン化された定数のリスト
function_table: 関数定義のリスト
  各関数:
    名前、シグネチャ、ローカル型、バイトコード、デバッグ情報
proof_certificates:  オプション — @verify(certified) 用
metadata:            モジュールレベルの属性
```

モジュールバイトコードは LZ4 および Zstd 圧縮をサポートしています。
ロード時にはデコードされたテーブルとバイトコードが構築されます。
この形式はゼロコピーデシリアライズを保証するものではありません。

### アーカイブ互換性とフィールド可視性 {#archive-compatibility-and-field-visibility}

現在の VBC バイナリモジュール形式は **`2.157`**（`crates/verum_vbc/src/format.rs` の
`VERSION_MAJOR = 2`、`VERSION_MINOR = 157`）です。外側の `.vbca` アーカイブコンテナは
独自のバージョン **`1.2`**（`crates/verum_vbc/src/archive.rs` の
`ARCHIVE_VERSION_MAJOR = 1`、`ARCHIVE_VERSION_MINOR = 2`）を保持しており、
アーカイブ内のモジュールが同一バイトを再保存せずに共通のテーブルプレフィックスを再利用できるよう、
可逆バイト予測子デルタランを備えた圧縮共有定数／型バイト範囲ページ
（`ArchiveFlags::SHARED_BASE`、`crates/verum_vbc/src/archive/compact.rs` 経由でデコード）を
追加しています。

コンパイラのメタデータサイドカーは、シャーディングされたオンデマンドロード形式の
**`VRMETA2`**（`b"VRMETA2\0"`、スキーマ **v51**、`crates/verum_types/src/core_metadata.rs` および
`core_metadata_index.rs` の `CORE_METADATA_VERSION = 51`）を使用します。
64 バイトのヘッダが O(1) の BLAKE3 コンテンツハッシュを公開し、
その後に zstd 圧縮されたメタデータディレクトリとモジュールごとの zstd シャードが続きます。
各シャードはシャード単位の BLAKE3 ダイジェストに対して検証され、初回アクセス時に遅延デコードされます。
使用するコンパイラとスキーマバージョンが一致しないメタデータキャッシュは拒否され、
ソースから再生成する必要があります。

文字列オフセット 0 は常に空文字列を識別します。空でない名前はそれぞれ異なるオフセットを持ち、
モジュールヘッダは `module_name_offset` を通じて自身の名前を識別します。
文字列エントリは一意で連続したバイトオフセットを持ちます。ロード時には、
どの宣言をオフセットが指そうとしていたかを推測するのではなく、
空文字列エントリが欠落しているテーブル、重複文字列、または不整合なオフセットを含むテーブルを拒否します。
影響を受けるアーカイブは現在のツールチェーンを使ってソースから再ビルドしてください。
バージョンヘッダを変更しても曖昧な識別子は修復できません。

VBC 2.25 以降、フィールドディスクリプタは cog またはモジュールスコープへの制限を含む、
宣言された完全な可視性を保持します。VBC 2.25 より前のモジュールはこの宣言ポリシーなしでデコードされます。
古い粗粒度の可視性フラグからは再構成できないため、欠落したポリシーは不明のままとなります。
したがって、形式互換性チェックを通過しても、コンパイラが必要とするフィールドアクセスポリシーが確立されるわけではありません。

コンパイラが不明なアーカイブ済み可視性または宣言可視性を報告し、
宣言元の cog の再ビルドを求めた場合は、現在のツールチェーンを用いて
[`verum cog precompile`](/ja/docs/reference/cli-commands#verum-cog-precompile) で
その cog をソースから再ビルドしてください。
再ビルドにより新しいアーカイブ内にソース宣言のポリシーが保持されます。
アーカイブのバージョンヘッダを変更しても、欠落したメタデータは補われません。

### 呼び出し可能宣言と環境 {#callable-declarations-and-environments}

ソースメタデータは、呼び出し可能要件 `F: fn(A) -> B` と厳密な型等式
`where F = fn(A) -> B` を区別します。呼び出し可能要件は、
引数が宣言された呼び出し契約を満たすかどうかをチェックするものであり、
その引数の同一性をシグネチャで置き換えるものではありません。
VBC は、保持された関数、型、および実装宣言においてこの区別を保存します
（VBC 2.64 で導入され、2.155 でも引き継がれています）。
この区別を確立できない古いキャリアは拒否されますが、
無関係で曖昧さのない宣言にはこの新しいソース表現は必要ありません。

クロージャの生成は、宣言されたキャプチャ型、レキシカル型引数、
および明示的な環境所有権契約（VBC 2.63 で追加）を伴います。
関数シグネチャだけでは、誰がそのキャプチャを所有するかは定まりません。
インタプリタは共有の型付きコピートランザクションを通じて不変キャプチャをコピーし、
呼び出し可能オブジェクトのコピーをまたいで結果の環境を保持します。
最後の所有者がそのキャプチャを破棄します。証拠の欠落、不整合、または未サポートは拒否されます。
ネイティブ境界および可変キャプチャの境界については、
[クロージャ](/ja/docs/language/functions#closures)を参照してください。

### スコープ付き多相関数型 {#scoped-polymorphic-function-types}

ランク 2 型パラメータは明示的なレキシカルスコープを持ちます。
`N` 個のパラメータを導入する束縛子（binder）の下では、`N` 未満の ID はローカルパラメータを参照し、
ID `N + k` は外側のスコープのパラメータ `k` を参照します。
ネストされた束縛子も同じ規則を適用します。代入（substitution）はローカルに量化されたパラメータを保持し、
束縛子をまたぐ際に自由パラメータをシフトするため、外側の型がローカルな型をキャプチャすることはありません。

VBC 2.35 以降、型タグ `0x0C` がモジュールシグネチャと命令オペランドの両方でこの表現をエンコードします。
以前のランク 2 タグであるモジュールテーブルの `0x09` および命令の `0x08` は、
これらのスコープを区別できなかったため拒否されます。
ヘッダを変更しても欠落した区別は修復できません。
一致するコンパイラを用いて cog と標準ライブラリのアーティファクトをソースから再ビルドしてください。
その他のサポートされているレガシー型エンコーディングは、その意味を保持します。

JSON 型キャリアは `ScopedRank2Function` を使用し、古い `Rank2Function` 名は拒否されます。
バージョン管理されていないバイナリ serde エンコーディングは 2 つの意味を区別できないため、
ランク 2 型に対しては拒否されます。バイナリツールはバージョン管理された VBC コーデックを使用する必要があります。
ソース使用シグネチャシールもこの正規の型エンコーディングと専用のハッシュドメインを使用するため、
以前のシールは変更されたスコープセマンティクスを認可できません。

### ソース本体の存在 {#source-body-presence}

VBC 2.24 以降、関数ディスクリプタはフラグビット 3 を使用して、
ソース宣言が本体を持つかどうかを記録します。空のブロックは本体として数えられますが、
前方宣言は本体を持ちません。合成ディスクリプタや古い形式バージョンのモジュールではこの事実は確立されません。
前方宣言にも生成された return 命令が含まれ得るため、リーダーは空でないバイトコードからこれを推論しません。

アーカイブのロードでは、数値メソッド選択のためにこの情報が保持されます。
これは宣言されたソース本体を識別するものであり、その戻り値の格納方式、
所有権の振る舞い、または正当性を確立するものではありません。
[数値メソッドディスパッチ](/ja/docs/stdlib/base#method-dispatch-surface)を参照してください。

## モジュールロード時の信頼境界 {#module-load-trust-boundary}

`.vbc` モジュールのロードは信頼境界をまたぎます。バイト列は、
このプロセス自身のコンパイラから来たもの（信頼済み）である場合もあれば、
ディスク、ネットワーク、または共有 cog アーカイブから来たもの（非信頼）である場合もあります。
各呼び出し元が自身の信頼前提を明示的に宣言できるよう、ランタイムは
**2 つのロードティア**を公開しています。

### 寛容ロード（信頼済みソース） {#lenient-load-trusted-source}

寛容ティア（lenient tier）は構造デコードと V-LLSI の
「解釈可能か（interpretable?）」フラグチェックのみを行い、それ以外のチェックは行いません。
バイトコードが現在実行中のコンパイラから直接生成された場合（たとえば、
`verum run` がプロセス内でプログラムをビルドし、生成直後のバイトコードを
そのままインタプリタに渡す場合）に使用します。来歴がすでに信頼されているバイトコードに対して
検証器を実行するのは無駄な処理になります。

### 検証付きロード（非信頼ソース） {#validated-load-untrusted-source}

検証付きティア（validated tier）は、モジュールの実行を許可する前に 4 つのパスを実行します。

1. **構造デコード** — 寛容ティアと同じです。
2. **コンテンツハッシュ検証。** ヘッダには、ヘッダ以降のバイト列に対する BLAKE3
   フィンガープリントが格納されています。ロード時にランタイムはフィンガープリントを再計算し、
   不一致があれば拒否します。これにより、ディスク上のアーティファクトに対する 1 ビットの改ざんも
   検出できます。ハッシュは展開前のワイヤ上の生バイト列を対象としているため、チェックは
   **展開前に**実行され、展開コストを払うことなく改ざんを検出できます。
3. **依存関係ハッシュ検証。** cog 配布の依存関係グラフに対する独立したフィンガープリント
   （連結された依存関係ハッシュに対する BLAKE3）です。ビルドキャッシュ、
   再現性チェッカ、または cog リゾルバが、完全な依存関係テーブルを走査せずに
   `O(1)` で 2 つのモジュールの依存関係ツリーを比較できるようにします。
4. **命令単位のバイトコード検証。** すべての関数のバイトコードを走査し、以下を拒否します。
   - `Call` / `TailCall` / `CallG` / `NewClosure` における範囲外の関数参照。
   - **呼び出しアリティの不一致** — すべての呼び出し箇所の引数数は、
     呼び出し先の宣言されたパラメータ数と一致しなければなりません。
   - 関数の宣言されたレジスタファイルサイズを超えるレジスタ参照。
   - 関数のバイトコード領域外を指す、または別の命令のオペランドストリームの途中に着地する
     分岐オフセット（`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`）。
   - 範囲外の定数プール、文字列テーブル、または型テーブルへの参照。
   - ストリーム途中でのデコーダ失敗（関数のバイトコードバイト数が、
     エンコードされた命令列に対して小さすぎる場合）。

検証器が複数の欠陥を検出した場合、診断メッセージは件数のみのサマリではなく、
完全なフォレンジック詳細を示す番号付きリストとしてレンダリングされます。

バイトコードがこのプロセス内のコンパイラ以外の場所（ディスクからロードされたアーカイブ、
cog レジストリから取得したモジュール、コマンドラインで渡されたファイル、
ネットワーク経由でロードされたバイトコード、または IPC で共有されたモジュール）から来た場合は、
常に検証付きティアを使用してください。コストは総バイト数に対して `O(N)`（ハッシュ）+ 命令数に対して
`O(M)` であり、ロード時に 1 回だけ支払われます。実行時には、各オペランドがアクティブな関数に対してチェックされます。

### エンコーディング層の防御 {#encoding-layer-defenses}

上記の 4 パスの検証付きロードは、すでにデコードされたバイト列に対して動作します。
さらなる防御は 1 つ下の層、つまりバイトデコーダおよびアーカイブリーダ自体に存在します。

#### フル幅可変長整数 {#full-width-variable-length-integers}

符号なし VBC 整数は最大 10 バイトを使用します。最初の 9 バイトはそれぞれ
7 ビットのペイロードに寄与します。10 バイト目が存在する場合、その正当な値は
`0x00` と `0x01` のみです。それより大きいペイロードは 64 ビットを超え、
継続ビットがあると 11 バイト目が必要になるためです。9 個の `0xff` バイトに続いて
`0x01` が並ぶと `u64::MAX` をエンコードします。命令が ZigZag 符号付き整数を要求する場合、
同じバイト列が `i64::MIN` をエンコードします。

アーカイブおよびインタプリタはこの幅規則を強制します。短い値でもより長いエンコーディングを持つことは可能です
（たとえば、`00` と `80 00` はどちらも 0 にデコードされます）。一意なバイト表現を必要とするシステムでは、
エンコーダの最短形式を使用する必要があります。

#### 悪意あるサイズによる割り当てガード {#hostile-size-allocation-guards}

バイトコードオペランドから割り当て `Layout` を構築するインタプリタのディスパッチハンドラ
（`ffi_extended.rs` の `CbgrAlloc`、`gpu.rs` の `GpuAlloc`、
`MallocManaged`、`GpuMemAlloc`、`Free`）は、パニックしたりより小さなレイアウトへ
暗黙にダウングレードしたりすることなく、`isize::MAX` 付近の悪意あるサイズを処理します。

- **割り当てパス**は、レイアウト構築に失敗するとヌルポインタを返します
  （標準の割り当て失敗契約）。
- **解放パス**は、不一致なレイアウトで `dealloc` を呼び出すことを拒否し、
  レイアウトの再構築に失敗した場合でも安全にフォールバックします。

#### アーカイブのメモリ増幅上限 {#archive-memory-amplification-bounds}

ディスク上のコンパイル済み `.vbca` アーカイブはモジュールエントリのディレクトリです。
ヘッダには `module_count` が格納され、各インデックスエントリには `name_len`、`dep_count`、
および `data_size` が宣言されています。上限がなければ、攻撃者が制御するサイズによって、
ペイロードが読み込まれる前に 32 バイトの悪意あるヘッダが数テラバイトの割り当て要求へと増幅されてしまう可能性があります。

[`verum cog precompile`](/ja/docs/reference/cli-commands#verum-cog-precompile) は
コンパイル済み `.vbca` アーカイブを生成します。
[`verum package publish`](/ja/docs/tooling/cog-packages#source-archive) は
別の公開形式を用いて圧縮されたソース tarball を送信します。

デシリアライザは**あらゆる割り当ての前に**アーキテクチャ上の上限を強制します
（`crates/verum_vbc/src/archive.rs`）。

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — `u32::MAX` を主張するヘッダを含め、
  このモジュール数を超えるアーカイブはヘッダゲートで拒否されます。
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — モジュール名はドット区切りのパスです。
  16 KB でおよそ 1,000 セグメントを保持できます。
- **`MAX_DEPS_PER_MODULE     = 4 096`** — モジュールあたりの非現実的な依存関係数を拒否します。
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — 1 GB を超える単一モジュールのバイトコードは拒否されます。

各拒否エラーは、即座にトリアージできるよう違反したフィールド名を明示します。

#### モジュールテーブルのメモリ増幅上限 {#module-table-memory-amplification-bounds}

モジュール単位のデシリアライザは、1 つ下の層で同種の防御を強制します
（`crates/verum_vbc/src/deserialize.rs`）。モジュールヘッダは 4 つの `*_count` フィールド
（`type_table_count`、`function_table_count`、`constant_pool_count`、
および `specialization_table_count`）を宣言しており、テーブルバッファが割り当てられる前にそれぞれ
**`1 048 576`**（`MAX_*_ENTRIES = 1 << 20`）に制限されます。違反すると、
型付きエラー `TableTooLarge { field, count, max }` が返されます。

#### ディスクリプタレベルのメモリ増幅上限 {#descriptor-level-memory-amplification-bounds}

各型、関数、および特殊化ディスクリプタは、ディスクリプタ単位のコレクションが割り当てられる前に
上限チェックされる varint エンコードされたカウントを保持します。

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — フロントエンドの再帰上限と一致します。
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

ネストされたパラメータ単位、バリアント単位、および型参照単位のカウントには、
より厳しい上限が設定されています。

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — 型パラメータ上のプロトコル境界
  （`fn f<T: P + Q>`）。
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — バリアント単位の構造体フィールド
  （`Some { a, b, c }`）。
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — ジェネリックインスタンス化のアリティ
  （`MyType<Int, Text, …>`）。
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — 関数型シグネチャのパラメータ数。
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — 関数型のコンテキストリスト
  （`using [Logger, Database, …]`）。

#### バイトコードセクションの上限 {#bytecode-section-bounds}

圧縮されたバイトコードセクションは、展開用の割り当て前に `uncompressed_size` を制限します。

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — 展開バッファを確保する前に、
  水増しされた長さヘッダを拒否します。

サイズ 0 のバイトコードセクションは入り口で拒否され、
セクションオフセットの算術演算全体でチェック付き加算（checked addition）が使用されます。

### 実装サーフェス（Rust） {#implementation-surface-rust}

信頼境界は、`verum_vbc` クレート上で寛容／検証付きのペア
（`deserialize_module` / `deserialize_module_validated` および
`Interpreter::try_new` / `try_new_validated`）として公開されており、
一方で `VbcArchive::load_module` は無条件に
`deserialize_archive_member_validated` を呼び出します。検証の失敗は
`InterpreterError::ValidationFailed { module_name, reason }` として表面化し、
`reason` にレンダリングされた欠陥リストが格納されます。

### コード生成時の検証 {#codegen-time-validation}

ロード時の検証に加えて、コード生成パイプラインは、新しく構築されたすべてのモジュールを
呼び出し元に返す前に同じ構造検証器を実行します。ゲートは `CodegenConfig.validate` であり、
本番ビルドで常に安全網が得られるようデフォルトで `true` になっています。

| フィールド | デフォルト | 動作 |
|------------|------------|------|
| `validate` | `true` | `build_module()` が蓄積されたコード生成状態から最終的な `VbcModule` を構築した後、`finalize_module` は `validate::validate_module(&module)`（厳格モード）を呼び出します。検証器の失敗は、モジュール名と元の診断メッセージを埋め込んだ `CodegenError::internal` として返されます。 |

`config.validate = false` でオフにするのは、呼び出し元がすでに上流で検証済みである場合
（たとえば、以前に検証済みのモジュールを再利用するインクリメンタル再ビルドなど）のみにしてください。
検証器は `O(module-size)` で動作します。

## インタプリタ {#interpreter}

バイトコードインタプリタ（`verum_vbc::interpreter`）は、
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` 配下の
**89 個のハンドラファイル**（`mod.rs` を含む 75 個のトップレベルファイルと、
`arith_extended/`、`extended/`、`memory_collections/`、`scalar_leaf/`、
および `scalar_run/` にネストされた 14 個のファイル）に分割されたテーブル経由でディスパッチし、ファミリごとにグループ化されています。

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / ティアチェックおよび
  `CbgrExtended`（`0x78`）。
- `cubical.rs` — `0xDE` サブオペコード（AOT コード生成時には消去され、
  インタプリタ / REPL では直接実行されます）。
- `time_extended.rs`、`sys_extended.rs`、`mach_extended.rs`、
  `sync_extended.rs` — `0xF0–0xF3` の時刻、OS/ランタイム、Mach VM、および
  同期サブオペコード。
- `tensor_extended.rs` — `0xFC` 統一テンソルサブオペコード
  （`TensorSubOpcode` および `TensorExtSubOpcode`）。
- `ml_extended.rs` — `0xFD` ML サブオペコード。
- `gpu.rs` — `0xF8–0xFB` GPU ディスパッチ（インタプリタ内では CPU
  シミュレータを通じて実行されます）。
- `method_dispatch.rs` + `object_dispatch.rs` — プロトコルおよびオブジェクトの
  メソッド解決。
- `async_nursery.rs` + `async_runtime.rs` — `0xA0–0xAF` 構造化並行性。
- `context.rs` + `ctx_runtime.rs` — `0xB0–0xB7` ケイパビリティおよびコンテキストスタック。
- `meta.rs` — `0xB8–0xBB` コンパイル時リフレクションおよびクォート。
- 残りのファミリ別ハンドラは、整数／浮動小数点数／汎用算術、ビット演算、比較、
  制御フロー、呼び出し、型付きコピー／保持、コレクション（`list_storage.rs`、
  `deque_storage.rs`、`text_storage.rs`）、イテレータ、ジェネレータ、例外、
  ファイル／ネットワーク／プロセス／stdio／env／path ランタイムブリッジ、および SIMD をカバーします。

実行状態は `interpreter::state` に保持されます — レジスタファイル、
コールスタック、CBGR ヒープ、およびコンテキストスタックです。

## AOT ローワリング {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` は VBC を走査し、同等の LLVM IR を出力します。
ティア対応の CBGR ローワリングは、参照のオペコード（`Ref` 対 `RefChecked` 対 `RefUnsafe`）に
基づいて `verum_vbc::types::CbgrTier`（`Tier0` / `Tier1` / `Tier2`）を
`RefTier`（`Tier0` / `Tier1` / `Tier2`）へマッピングします。
Cubical オペコードは恒等／パススルーへローワリングされます（証明消去）。

配列呼び出しバインディングは、物理ストレージが確定するまで汎用要素アクセスを保持します。
LLVM ローワリングはそのストレージを、宣言された配列形状やソース本体フラグではなく、
選択された実行可能なプロデューサから導出します。その境界付き解析はリスト結果とパック済み結果を区別し、
サポートされていないパラメータや制御フローのケースを拒否します。
[配列呼び出し結果の格納](/ja/docs/architecture/codegen#storage-of-array-call-results)を参照してください。

## GPU ローワリング {#gpu-lowering}

`@device(gpu)` 関数は LLVM ではなく `verum_codegen::mlir` を経由します —
`BatchMatmul`、`Conv`、`FlashAttention` などの `TensorExtended`（`0xFC`）演算は、
`verum.tensor` → `linalg` → `gpu` ダイアレクト → PTX / HSACO / SPIR-V / Metal
へとローワリングされます。**[コード生成 → MLIR バックエンド](/ja/docs/architecture/codegen#mlir-backend)**を参照してください。

## 証明付きコード（Proof-carrying code） {#proof-carrying-code}

`@verify(certified)` が設定されている場合、VBC には証明証明書が含まれます。

```
certificate:
  obligation:   SMT オブリゲーションハッシュ
  proof_term:   シリアライズされた証明（サイズは可変）
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    ビルド識別子
```

下流のコンシューマは、証明書を信頼して検証をスキップすることも、
`verum_proof` 経由でオフラインで証明を再チェックすることも、あるいは新しいソルバ実行で
再検証することもできます。

## インスペクション {#inspection}

ビルドの一部として人間が読める形式の VBC ダンプを生成します。

```bash
verum build --emit-vbc
```

ダンプは入力ファイルの隣に `<input>.vbc.txt`（`input.with_extension("vbc.txt")`）として書き出されます。
フェーズごとの内訳を確認するには、`--timings` を追加してください。

## 関連項目 {#see-also}

- **[コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)**
  — VBC はフェーズ 5 で出力されます。
- **[コード生成](/ja/docs/architecture/codegen)** — VBC → LLVM / MLIR。
- **[ランタイムティア](/ja/docs/architecture/runtime-tiers)** — Tier 0
  インタプリタ実行と Tier 1 AOT。
- **[CBGR 内部構造](/ja/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — 0x70–0x77（および型付き参照 0x7A–0x7D）オペコードの詳細。
