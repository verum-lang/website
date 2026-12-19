---
sidebar_position: 3
title: "VBC バイトコード"
description: "Verum ドキュメント: VBC バイトコード。"
locale: "ja"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "8813b61fba8d7d01"
slug: "/ja/docs/architecture/vbc-bytecode"
---

# VBC — Verum バイトコード {#vbc-verum-bytecode}

VBC（Verum バイトコード）は Verum の統一中間表現です。すべてのプログラムは VBC
へと降下（ローワリング）され、そこからインタプリタが直接実行（Tier 0）するか、AOT
バックエンドが LLVM IR へ降下（Tier 1）します。また、同じモジュールフォーマットは MLIR
を介して PTX / HSACO / SPIR-V / Metal へと降下される GPU カーネルも保持します。

## 設計目標 {#design-goals}

1. **単一 IR** — VBC
   はバイトコードであると同時にローワリング対象でもあり、メインパイプラインに別個の MIR
   は存在しません。
2. **型付き** — すべての値とレジスタには、検証器が検査可能な型が付与されます。
3. **CBGR 対応** — 世代 / エポック /
   ケイパビリティ検査が明示的なオペコード（`Ref`、`Deref`、`ChkRef`、`RefChecked`、`RefUnsafe`、`DropRef`）になっており、CBGR（ケイパビリティ付き世代参照）の
   Tier 決定がバックエンドまでそのまま保持されます。
4. **キュービカル対応** — パス型および輸送（transport）のオペコードを備えており、リリースビルドではコード生成がこれらを恒等操作へと消去します。
5. **ポータブル** — 配布用にシリアライズ可能です（コンパイル済み `.vbca` アーカイブは
   VBC + メタデータ + オプションの証明証明書を保持します）。

## オペコードマップ {#opcode-map}

VBC 命令セットは、約 350
個のプライマリオペコードに加え、算術演算、テンソル演算、キュービカルプリミティブ、および
CBGR Tier ローワリング用の複数の拡張オペコードテーブルで構成されています。

| 範囲 | ファミリ | 代表的なオペコード |
|------|----------|-------------------|
| 0x00 – 0x0F | ロード / 移動 / 変換 | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F | 整数演算 | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI` |
| 0x20 – 0x2F | 浮動小数点演算および拡張 | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F | ビット演算 + 汎用演算 | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F | 比較 | `EqI`/`NeI`/`Lt`/`Le`/`Gt`/`Ge` (整数 + 浮動小数点), `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F | 制御フロー | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F | オブジェクト / コレクション | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77** | **CBGR 参照** | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F | CBGR / テキスト拡張 | `CbgrExtended` (0x78), `TextExtended` (0x79) |
| 0x80 – 0x8F | ジェネリックディスパッチ | `CallG`, `CallV`, `CallC`, `SizeOfG`, `AlignOfG`, `Instantiate`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf` |
| 0x90 – 0x9F | パターンマッチおよび論理 | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not` |
| 0xA0 – 0xAF | 非同期 / 構造化並行性 | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error` |
| 0xB0 – 0xBF | コンテキスト / ケイパビリティ / メタ | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF | 反復 / テキスト / セット | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF | 例外 / コントラクト / キュービカル / チャネル | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF | システムコール / アトミック / 自動微分 | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xFF | テンソル / GPU / ML | `TensorNew`, `TensorBinop`, `TensorUnop`, `TensorMatmul`, `TensorReduce`, `TensorReshape`, `TensorTranspose`, `TensorSlice`, `GpuExtended` (0xF8), `GpuSync`, `GpuMemcpy`, `GpuAlloc`, `TensorExtended` (0xFC), `MlExtended` (0xFD), `TensorFull` (0xFE), `TensorFromSlice` (0xFF) |

### 拡張オペコードテーブル {#extended-opcode-tables}

いくつかのプライマリオペコードは、第 2 バイトテーブルへのプレフィックスとなっています。

- **`CubicalExtended` (0xDE)** — パス / 区間 / 一価性（univalence）。
  `PathRefl`、`PathLambda`、`PathApp`、`PathSym`、`PathTrans`、
  `PathAp`、`Transport`、`Hcomp`、`IntervalMeet`、`IntervalJoin`、
  `IntervalRev`、`Ua`、`UaInv`、`EquivFwd`、`EquivBwd`。
- **`SimdExtended` (0x2A)** — `VecSplat`、`VecLoad`、`VecAdd`、`VecFma`、`VecShuffle`、`VecReduce`、gather
  / scatter を含む 67 個の SIMD 演算。バリアント数は `SimdSubOpcode::ALL` 上の
  `simd_meta_count_pinned_at_sixty_seven` ドリフトテストによって固定されています。
- **`TensorExtended` (0xFC)** — Attention、Softmax、LayerNorm、BatchNorm、Einsum、Conv、Flash-Attention
  組み込み関数。
- **`GpuExtended` (0xF8)** — カーネル起動、同期、メモリコピー、ストリーム管理、デバイス割り当て。
- **`MathExtended` (0x29)**、**`LogExtended` (0xBE)**、
  **`FfiExtended` (0xBC)**、**`MemExtended` (0xBF)**、**`ArithExtended`
  (0xBD)**、**`CharExtended` (0x2B)**、**`TextExtended` (0x79)**、
  **`CmpExtended` (0x4F)**、**`MlExtended` (0xFD)** — ファミリごとの拡張。
- **`Extended` (0x1F)** —
  どのファミリ名前空間にも収まらないファーストクラス命令のための汎用拡張バイト。
  ワイヤフォーマットは `[0x1F] [sub_op:u8] [operands...]` です。サブオペコード `0x00`
  は前方互換アンカーとして予約されており、エンコーダは出力してはならず、デコーダは将来の拡張が古いインタプリタを壊さずにクリーンに追加できるよう
  no-op として受理します。オペコード空間監査の際に、以前は予約済みだったオペコードスロットから切り出されました。

#### 拡張オペランドの長さプレフィックス {#extended-operand-length-prefix}

長さプレフィックス付きのファミリには、算術演算、FFI、メモリ、CBGR、テンソル、および
GPU 演算が含まれます。そのワイヤレイアウトは次のとおりです。

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

バイト数により、構造デコーダはペイロードをコピーするだけでよい場合でも後続命令の位置を特定できます。汎用の
`Extended` オペコードは異なるフォーマットを使用します。そのサブオペコードが直接オペランドを決定します。

実行時には、各レジスタ、整数、および浮動小数点オペランドは現在の関数内に収まっていなければなりません。途中で途切れたオペランドは、モジュール内で直後に別の関数が続いている場合であっても、その開始プログラムカウンタで
`InvalidBytecode` を発生させます。

### スライスオペコード（`CbgrExtended` 0x00–0x0A） {#slice-opcodes-cbgrextended-0x00-0x0a}

VBC におけるスライスは `FatRef` 値であり、`reserved` フィールドに `(ptr, len, elem_size)`
メタデータを保持します（`0 = NaN ボックス化された Value`、`1/2/4/8 = 生の整数ストライド`）。対応するサブオペコードは次のとおりです。

| サブオペコード | コード | フォーマット | 備考 |
|---|---|---|---|
| `RefSlice` | 0x00 | `dst, src, start, len` | 配列/リストからの部分参照。元の ObjectHeader からストライドを推論する。 |
| `RefInterior` | 0x01 | `dst, base, field_offset:u32` | 構造体の内部参照。 |
| `RefArrayElement` | 0x02 | `dst, base, index` | 配列要素参照。 |
| `RefTrait` | 0x03 | `dst, src, vtable_id:u32` | トレイトオブジェクトのファットポインタ。 |
| `Unslice` | 0x04 | `dst, slice_ref` | 生ポインタを取り出す。 |
| `SliceLen` | 0x05 | `dst, slice_ref` | FatRef から `metadata` を読み取る。 |
| `SliceGet` | 0x06 | `dst, slice_ref, index` | ストライド対応（`reserved` を考慮する）。 |
| `SliceGetUnchecked` | 0x07 | `dst, slice_ref, index` | 同上（境界チェックなし）。 |
| `SliceSubslice` | 0x08 | `dst, src, start, end` | ストライド対応の部分スライス化。 |
| `SliceSplitAt` | 0x09 | `dst1, dst2, src, mid` | 2 つの FatRef `[0..mid)` / `[mid..len)`。 |
| `RefSliceRaw` | 0x0A | `dst, ptr, len, stride:u8` | 生ポインタ先頭から指定の要素ストライド（1、2、4、または 8 バイト）を持つ FatRef を構築する。 |

`TextSubOpcode::AsBytes`（`TextExtended` 0x79 配下の `0x34`）は、値が NaN
ボックス化された小文字列（small string）であるかヒープ割り当てされた Text
であるかにかかわらず、`text.as_bytes()` のディスパッチ先となります。`elem_size=1` のバイトスライス
FatRef を実体化し、返される参照が安定したアドレスを持てるよう、小文字列のインライン 6
バイトを新しいヒープバッファへコピーします。

プライマリテーブルと拡張テーブルを合計すると、250 個のプライマリオペコードと 20
個の拡張テーブルにわたる 863 個のサブオペコード、**計 1113 個**になります（`crates/verum_vbc/src/instruction.rs`
内の `pub enum Opcode` および 20 個の `*SubOpcode` 列挙型から集計）。

最大のテーブルは `Tensor` (149)、`Gpu` (97)、`Math` (84)、汎用 `Extended` テーブル (71)、`Simd`
(67)、`Arith` (63)、`Ml` (62)、および `Cbgr` (60) です。

## モジュールフォーマット {#module-format}

VBC モジュールは自己記述型のレイアウトを持ちます。

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        ビットフィールド
  module_name_offset: 文字列テーブルオフセット
string_table:   先頭オフセット 0 に空文字列を持つ一意な UTF-8 文字列群
type_table:     インターン化された型のリスト
const_table:    インターン化された定数のリスト
function_table: 関数定義のリスト
  each function:
    名前、シグネチャ、ローカル型、バイトコード、デバッグ情報
proof_certificates:  オプション — @verify(certified) 用
metadata:            モジュールレベルの属性
```

モジュールバイトコードは LZ4 および Zstd
圧縮をサポートしています。ロード時にはデコードされたテーブルとバイトコードが構築されます。このフォーマットはゼロコピーデシリアライズを約束するものではありません。

### アーカイブの互換性とフィールドの可視性 {#archive-compatibility-and-field-visibility}

現在の VBC モジュールフォーマットは **2.64** です。2.25 以降、フィールド記述子は cog
またはモジュールスコープへの制限を含む、宣言された完全な可視性を保持できるようになりました。これは内側のモジュールフォーマットであり、外側の
`.vbca` アーカイブコンテナには独自のバージョン **1.0** があります。

文字列オフセット 0 は常に空文字列を識別します。空でない名前はそれぞれ異なるオフセットを持ち、モジュールヘッダは
`module_name_offset` を通じて自身の名前を識別します。文字列エントリは一意かつ連続したバイトオフセットを持ちます。ロード処理は、オフセットがどの宣言を指す意図だったかを推測するのではなく、空文字列エントリの欠落、重複した文字列、または不整合なオフセットを含むテーブルを拒否します。影響を受けるアーカイブは現在のツールチェーンを用いてソースから再ビルドしてください。バージョンヘッダを書き換えても、曖昧な識別子を修復することはできません。

VBC 2.25 より前のモジュールは、この宣言ポリシーなしでデコードされます。欠落しているポリシーは不明（unknown）のままとなり、古い粗粒度の可視性フラグからそれを再構築することはできません。したがって、フォーマット互換性チェックを通過しても、コンパイラが必要とするフィールドアクセスポリシーが確立されるわけではありません。

コンパイラがアーカイブまたは宣言の可視性が不明であると報告し、宣言元の cog を再ビルドするよう求めた場合は、[`verum cog precompile`](/ja/docs/reference/cli-commands#verum-cog-precompile)
を使用して現在のツールチェーンでその cog
をソースから再ビルドしてください。再ビルドにより、新しいアーカイブ内にソース宣言のポリシーが保存されます。アーカイブのバージョンヘッダを変更しても、欠落したメタデータは補われません。

### 呼び出し可能宣言と環境 {#callable-declarations-and-environments}

ソースメタデータは、呼び出し可能要件 `F: fn(A) -> B` と厳密な型等式 `where F = fn(A) -> B`
を区別します。呼び出し可能要件は、引数が宣言された呼び出し契約を満たすかどうかを検査するものであり、その引数の同一性をシグネチャで置き換えるものではありません。VBC
2.64 は、保持された関数、型、および実装宣言においてこの区別を保持します。この区別を確立できない古いキャリアは拒否されますが、無関係で曖昧さのない宣言にはこの新しいソース表現は必要ありません。コンパイラのメタデータキャッシュはスキーマ
11 を使用しており、消費側のコンパイラとスキーマが一致しない場合は再生成する必要があります。

クロージャ生成は、宣言されたキャプチャ型、レキシカル型引数、および明示的な環境所有権契約を保持します。VBC
2.63 では、その所有権契約が証拠付きの生成命令に追加されました。関数シグネチャだけでは、誰がキャプチャを所有しているかは確立されません。インタプリタは共有の型付きコピートランザクションを通じてイミュータブルなキャプチャをコピーし、その結果の環境を呼び出し可能オブジェクトのコピー間で保持し、最後の所有者がそのキャプチャを破棄します。証拠の欠落、不整合、または未サポートは拒否となります。ネイティブおよびミュータブルキャプチャの境界については、[クロージャ](/ja/docs/language/functions#closures)を参照してください。

### スコープ付き多相関数型 {#scoped-polymorphic-function-types}

ランク 2 型パラメータは明示的なレキシカルスコープを持ちます。`N` 個のパラメータを導入する束縛子の配下では、`N`
未満の ID はローカルパラメータを参照し、ID `N + k` は外側スコープのパラメータ `k`
を参照します。ネストされた束縛子にも同じ規則が適用されます。代入は局所的に量化されたパラメータを保持し、束縛子を跨ぐ際に自由パラメータをシフトするため、外側の型がローカルな型を捕捉することはありません。

VBC 2.35 では、モジュールシグネチャと命令オペランドの双方でこの表現に型タグ `0x0C` を使用します。以前のランク 2
タグであるモジュールテーブル内の `0x09` および命令内の `0x08`
は、これらのスコープを区別できなかったため拒否されます。ヘッダを変更しても欠落した区別は修復できないため、対応するコンパイラを用いて
cog および標準ライブラリアーティファクトをソースから再ビルドしてください。他のサポートされているレガシー型エンコーディングはその意味を保持します。

JSON 型キャリアは `ScopedRank2Function` を使用します。古い `Rank2Function`
名は拒否されます。バージョン管理されていないバイナリ serde エンコーディングはこの 2
つの意味を区別できないため、ランク 2 型に対しては拒否されます。バイナリツールはバージョン管理された VBC
コーデックを使用する必要があります。ソース利用シグネチャシール（signature seals）もこの標準型エンコーディングと新しいハッシュドメインを使用するため、以前のシールで変更後のスコープ意味論を認可することはできません。

### ソース本体の有無 {#source-body-presence}

VBC 2.24 の関数記述子は、フラグビット 3
を使用してソース宣言が本体を持つかどうかを記録します。空ブロックは本体とみなされ、前方宣言は本体とはみなされません。合成記述子および古いフォーマットバージョンのモジュールは、この事実を確立しません。リーダーは空でないバイトコードからそれを推論しません。前方宣言にも生成された
return 命令が含まれ得るためです。

アーカイブのロード処理は、数値メソッド選択のためにこの情報を保持します。これは宣言されたソース本体を識別するものであり、その戻り値ストレージ、所有権の振る舞い、または正当性を確立するものではありません。[数値メソッドディスパッチ](/ja/docs/stdlib/base#method-dispatch-surface)を参照してください。

## モジュールロード時の信頼境界 {#module-load-trust-boundary}

`.vbc` モジュールのロードは信頼境界を跨ぎます。バイト列は自プロセス自身のコンパイラから来た場合（信頼できる）もあれば、ディスク、ネットワーク、または共有
cog アーカイブから来た場合（信頼できない）もあります。ランタイムは、各呼び出し箇所が信頼の前提を明示的に宣言できるよう、**2
つのロード Tier** を公開しています。

### 寛容ロード（信頼できるソース） {#lenient-load-trusted-source}

寛容 Tier は構造デコードと V-LLSI
の「解釈可能か？」フラグ検査のみを行い、それ以外は何も行いません。バイトコードが現在実行中のコンパイラから来ている場合に使用します。たとえば、`verum run`
がインプロセスでプログラムをビルドし、生成されたばかりのバイトコードをそのままインタプリタに渡す場合などです。出所がすでに信頼されているバイトコードに対して検証器を実行しても、無駄な処理にしかなりません。

### 検証済みロード（信頼できないソース） {#validated-load-untrusted-source}

検証済み Tier は、モジュールに実行を許可する前に 4 つのパスを実行します。

1. **構造デコード** — 寛容 Tier と同じです。
2. **コンテンツハッシュ検証。** ヘッダはヘッダ以降のバイト列に対する blake3
   フィンガープリントを保持します。ロード時にランタイムがフィンガープリントを再計算し、不一致があれば拒否します。これにより、ディスク上のアーティファクトに対する
   1 ビットの改ざん（誰かが `.vbc`
   ファイルを直接編集してハッシュを再刻印し忘れた場合など）を捕捉します。ハッシュは生のワイヤ上バイト列に対して計算されているため、この検査は**展開前**に実行されます。圧縮されたモジュールの場合、それはシリアライザがハッシュ化した圧縮ペイロードそのものであるため、最初に展開コストを払うことなく改ざんを捕捉できます。
3. **依存関係ハッシュ検証。** cog 配布依存関係グラフの独立したフィンガープリント（連結された依存関係ハッシュに対する
   blake3）です。これにより、ビルドキャッシュ、再現性チェッカー、または cog
   リゾルバは、完全な依存関係テーブルを走査することなく `O(8)` で 2 つのモジュールの依存ツリーを比較できます。
4. **命令単位のバイトコード検証。** すべての関数のバイトコードを走査し、以下を拒否します。
   - `Call` / `TailCall` / `CallG` / `NewClosure` における範囲外の関数参照。
   - **呼び出しアリティの不一致** —
     すべての呼び出し箇所の引数個数は、ターゲットの宣言されたパラメータ数と一致しなければなりません。
   - 関数の宣言されたレジスタファイルサイズを超えるレジスタ参照。
   - 関数のバイトコード領域外を指す、**あるいは**別の命令のオペランドストリームの途中に着地する分岐オフセット（`Jmp`
     / `JmpIf` / `JmpNot` / `JmpCmp` / `Switch` / `TryBegin`）。
   - 範囲外の定数プール、文字列テーブル、または型テーブルへの参照。
   - ストリーム途中でのデコーダ失敗（関数のバイトコードバイト数が、エンコードされた命令列に対して小さすぎる場合）。

検証器が複数の欠陥を検出した場合、診断は件数のみのサマリではなく、完全なフォレンジック詳細を伴う番号付きリストとしてレンダリングされます。

バイトコードが自プロセス内のコンパイラ以外のどこから来た場合でも、検証済み Tier を使用してください（ディスクからロードされたアーカイブ、cog
レジストリから取得されたモジュール、コマンドラインで渡されたファイル、ネットワーク経由でロードされたバイトコード、IPC
共有モジュールなど）。コストは合計バイト数に対して `O(N)`（ハッシュ）+ 命令数に対して `O(M)` であり、ロード時に 1
回だけ支払われます。実行時には各オペランドをアクティブな関数に対して検査します。

### なぜこのアーキテクチャが重要か {#why-the-architecture-matters}

バイトコード検証器、コンテンツハッシュ、および依存関係ハッシュという 3
つの箇所に、同じアーキテクチャ上のアンチパターンが存在していました。いずれも、公開フィールドまたは関数として実装されていたものの**本番の呼び出し元がゼロ**であり、ロード時の配線がそれに作用するまで休眠状態にあるセキュリティ上重要な防御でした。ここからの教訓は明確です。セキュリティ上重要な値を保持する公開フィールドであっても、その値に対して**実際に作用する**コードパスが存在しなければ、フィールド名やドキュメントがどう書かれていようと、それは未実装の
TODO に過ぎないということです。

### エンコーディング層の防御 {#encoding-layer-defenses}

上記の 4 パスからなる検証済みロードは、すでにデコードされたバイト列に対して動作します。さらに 2
つの防御がその 1 層下、すなわちバイトデコーダ自体に組み込まれています。

#### 全幅可変長整数 {#full-width-variable-length-integers}

符号なし VBC 整数は最大 10 バイトを使用します。最初の 9 バイトはそれぞれ 7 ビットのペイロードに寄与します。10
バイト目が存在する場合、その合法な値は `0x00` と `0x01` のみです。これより大きいペイロードは 64
ビットを超え、継続ビットがあると 11 バイト目が必要になるためです。9 個の `0xff` バイトの後に `0x01` が続くと `u64::MAX`
をエンコードします。命令が ZigZag 符号付き整数を要求する場合、同じバイト列が `i64::MIN` をエンコードします。

アーカイブとインタプリタはこの幅規則を強制します。短い値であっても、より長いエンコーディングを持つことは依然として可能です。たとえば、`00`
と `80 00` はどちらも 0 にデコードされます。一意なバイト表現を必要とするシステムでは、エンコーダの最短形式を使用してください。

#### 悪意あるサイズ割り当てに対するガード {#hostile-size-allocation-guards}

いくつかの VBC インタプリタディスパッチハンドラ（`ffi_extended.rs` の `CbgrAlloc`、`gpu.rs` の
`GpuAlloc`、`MallocManaged`、`GpuMemAlloc`、`Free`）は、バイトコードで運ばれるオペランドサイズから割り当て
`Layout` を構築します。敵対的なバイトコードは `isize::MAX` 付近のサイズを要求することがあります。`Layout::from_size_align`
はそのようなサイズに対して正しくエラーを返しますが、周辺のコードは以前、次のいずれかの動作をしていました。

- 連鎖したフォールバック上で `.unwrap()` を呼び出してインタプリタを**パニック**させます（DoS サーフェス）、または
- `Layout::new::<u8>()` の 1 バイトレイアウトへ**暗黙にダウングレード**します。その一方で呼び出し側は `size`
  バイトを得たと信じているため、バイト 0 を超えた最初の書き込みで即座にヒープオーバーフローが発生し、解放パスでは `N`
  バイトの割り当てに対して `dealloc(ptr, 1-byte-layout)` が呼ばれて `std::alloc` の未定義動作（UB）となります。

根本的な修正は次のとおりです。

- **割り当てパス**はレイアウト失敗時にヌルポインタを返します（標準の malloc 失敗契約であり、呼び出し側の `Err(e) => ...`
  分岐が発火します）。
- **解放パス**は、誤ったレイアウトで `dealloc`
  を呼び出すのではなく、レイアウト失敗時にバッファを*リーク*させます。アーキテクチャ上の不変条件（`allocated_buffers`
  には割り当てレイアウトの構築に成功したサイズのみが含まれる）により、実際にはこの失敗分岐に到達することはありません。リークは、起こり得ないケースに対するデフォルトで安全なフォールバックです。

この種のバグからの教訓: 信頼境界のハンドラにおいて、デフォルト値が要求されたリソースよりも機能的に小さい場合、`unwrap_or(default)`
は**特に**危険です。呼び出し側に対してリソース量を偽ることになり、本来のエラーケースよりも深刻な障害モードを引き起こします。

#### アーカイブのメモリ増幅境界 {#archive-memory-amplification-bounds}

ディスク上のコンパイル済み `.vbca` アーカイブはモジュールエントリのディレクトリです。ヘッダには `module_count`
が含まれ、各インデックスエントリには `name_len`、`dep_count`、および `data_size`
が宣言されています。境界がなければ、攻撃者が制御するこれらのサイズによって、32
バイトの敵対的ヘッダがテラバイト級の割り当て要求に化け、ファイルの実際の内容を読み取る前にローダを落とすメモリ増幅サービス拒否（DoS）を引き起こします。

[`verum cog precompile`](/ja/docs/reference/cli-commands#verum-cog-precompile)
はコンパイル済み `.vbca` アーカイブを生成します。
[`verum package publish`](/ja/docs/tooling/cog-packages#source-archive)
は別の公開フォーマットを使用して圧縮済みソース tarball を送信します。

デシリアライザは**あらゆる割り当ての前に**アーキテクチャ上の上限を強制します。

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — `u32::MAX`
  を主張するヘッダを含め、このモジュール数を超えるアーカイブはヘッダゲートで拒否されます。
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — モジュール名はドット区切りのパスであり、16 KB はおよそ 1,000
  セグメントに相当します。
- **`MAX_DEPS_PER_MODULE     = 4 096`** — 単一のモジュールが 4K
  を超える他モジュールに依存することは現実的ではありません。
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — 1 GB
  を超える単一モジュールバイトコードは構造的に不審であり拒否されます。

各拒否エラーメッセージには違反したフィールド名が明記されるため、トリアージが即座に行えます。

#### モジュールテーブルのメモリ増幅境界 {#module-table-memory-amplification-bounds}

モジュール単位のデシリアライザは、その 1
層下で同種の防御を備えています。アーカイブを介さず直接ロードされた敵対的モジュールヘッダは、4 つの `*_count`
フィールド（`type_table_count`、`function_table_count`、`constant_pool_count`、`specialization_table_count`）を宣言します。各フィールドは
u32 であり、デシリアライザがエントリを 1 つ読み取る**前に** `Vec::with_capacity(count as usize)`
割り当てを駆動するために使われます。

64 バイトの敵対的モジュールヘッダは、4 つのテーブル全体で 500 GB〜2 TB を要求し得ます。デシリアライザはテーブルごとに
`MAX_*_ENTRIES = 1 048 576`
を強制し、いかなる割り当てよりも前に拒否します。実際のモジュールがこれらのテーブルのいずれかに保持するエントリ数はせいぜい数千件であり、1M
はラップアラウンドの崖をはるかに下回りつつ、現実的なあらゆるモジュールを十分に上回る値です。

型付きの `TableTooLarge { field, count, max }`
エラーは、トリアージのために違反したフィールド名を示します。

#### 記述子レベルのメモリ増幅境界 {#descriptor-level-memory-amplification-bounds}

さらに 1 層下では、各型 / 関数 / 特殊化記述子が記述子単位の割り当てを駆動する varint
エンコードされたカウント（`type_params_count`、`fields_count`、`variants_count`、`protocols_count`、`methods_count`
など）を保持しています。varint は `u64::MAX` をエンコードでき、64 ビットプラットフォームでは `usize::MAX`
へキャストされます。`with_capacity(usize::MAX)` はほとんどの Rust アロケータでプロセスをアボートさせます。

厳密なアーキテクチャ境界（組み込み標準ライブラリで見られる実際の記述子サーフェスに基づく）は次のとおりです。

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR   = 64`** — すでにフロントエンドをゲートしている
  `ast_to_type` 再帰上限と一致しているため、フロントエンドが受理した型は常に収まります。
- **`MAX_FIELDS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR      = 4 096`**
- **`MAX_PROTOCOLS_PER_DESCRIPTOR     = 256`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL    = 4 096`**

同じ再帰は型パラメータ単位 / バリアント単位 /
型参照単位のカウントにも降下し、それぞれにさらに厳しい境界が設定されています。

- **`MAX_BOUNDS_PER_TYPE_PARAM      = 64`** — 型パラメータ上のプロトコル境界（`fn f<T: P + Q>`）。
- **`MAX_FIELDS_PER_VARIANT         = 1 024`** — バリアントごとの構造体フィールド（`Some { a, b, c }`）。
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — ジェネリックインスタンス化のアリティ（`List<Int, String, …>`）。
- **`MAX_FN_TYPE_REF_PARAMS         = 256`** — 関数型シグネチャのパラメータ数。
- **`MAX_FN_TYPE_REF_CONTEXTS       = 32`** — 関数型のコンテキストリスト（`using [Logger, Database, …]`）。

外側の記述子境界と合わせて、これらは VBC デシリアライザにおけるすべての varint 駆動の `Vec` / `SmallVec`
割り当てを封じ込めます。

#### バイトコードセクションの境界 {#bytecode-section-bounds}

バイトコードセクションの圧縮分岐は、ワイヤ上のヘッダから `uncompressed_size: u32`
を読み取り、デコンプレッサに渡します。デコンプレッサは圧縮入力を読み取る前に、そのバイト数で `Vec::with_capacity`
割り当てを行います。`u32::MAX` を主張する敵対的セクションは、約 4 GB の割り当てを引き起こしていました。境界は次のとおりです。

- **`MAX_DECOMPRESSED_BYTECODE_BYTES  = 1 GB`** — 実際の Verum
  モジュールは数キロバイト規模であり、組み込み標準ライブラリ（すべての `core/*.vr` をコンパイルしたもの）の合計は約 14 MB です。

別の信頼性修正として、`section_size == 0` の入力で `usize::MAX`
にラップアラウンドして数 EB（エクサバイト）規模のスライス試行を引き起こしていた算術アンダーフロー（`section_size as usize - 1`）を除去しました。現在、バイトコードリーダーはエントリ時点でゼロサイズのセクションを拒否し、全体を通じて
`checked_add` を使用しています。

### 実装サーフェス（Rust） {#implementation-surface-rust}

コンパイラ / ランタイム開発者向け: 信頼境界は、`verum_vbc` クレート上に 2
つの並行なコンストラクタファミリ（寛容 → 検証済み）として公開されています。すなわち、`deserialize_module` /
`deserialize_module_validated`、`VbcArchive::load_module` / `load_module_validated`、および
`Interpreter::try_new` / `try_new_validated` です。検証の失敗は
`InterpreterError::ValidationFailed { module_name, reason }` として表面化し、`reason`
にレンダリングされた欠陥リストが保持されます。

### コード生成時の検証 {#codegen-time-validation}

ロード時検証に加えて、コード生成パイプラインは、新しく構築されたすべてのモジュールを呼び出し元に返す前に同じ構造検証器を実行します。このゲートは
`CodegenConfig.validate` であり、本番ビルドが常にこの安全網を得られるようデフォルトで `true` になっています。

| フィールド | デフォルト | 動作 |
|-----------|-----------|------|
| `validate` | `true` | `build_module()` が蓄積されたコード生成状態から最終的な `VbcModule` を構築した後、`finalize_module` が `validate::validate_module(&module)`（厳格モード）を呼び出します。検証器の失敗は、モジュール名と背後の診断メッセージを埋め込んだ `CodegenError::internal` として表面化します。この検査はデシリアライザのロード時防御に対応するコード生成側の防御であり、コード生成にバグがあった場合、何層か後のインタプリタのパニックやシリアライザのエラーとしてではなく、コード生成の呼び出し箇所で即座に失敗が表面化します。 |

呼び出し元がすでに上流で検証を済ませている場合（たとえば、以前検証された状態を再利用するホットパスでのインクリメンタル再ビルドなど）にのみ、`config.validate = false`
で無効化します。検証器は `O(module-size)` で動作し、典型的なモジュールにおけるコード生成バジェット内に十分収まります。

## インタプリタ {#interpreter}

バイトコードインタプリタ（`verum_vbc::interpreter`）は、`interpreter/dispatch_table/handlers/` 内の **37
個のハンドラファイル**に分割されたテーブルを介してディスパッチし、ファミリごとにグループ化されています。

- `cbgr.rs` + `cbgr_helpers.rs` — Ref / Deref / Tier 検査。
- `cubical.rs` — 0xDE サブオペコード（AOT コード生成時には消去され、REPL / インタプリタ向けに実装）。
- `tensor.rs` + `tensor_extended.rs` — テンソルオペコード（0xF0–0xF7、0xFC、0xFE、0xFF）。
- `method_dispatch.rs` — プロトコルメソッド解決。
- `async_nursery.rs` — 0xA0–0xAF 構造化並行性。
- `context.rs` — 0xB0–0xB7 ケイパビリティ / コンテキストスタック。
- `meta.rs` — 0xB8–0xBB リフレクション / クォート。
- `gpu.rs` — 0xF8–0xFB GPU ディスパッチ（インタプリタ内では CPU シミュレータへ送られます）。
- …および算術演算、制御フロー、コレクション、文字列、イテレータ、自動微分、例外などに対応するその他 29 個のファミリ別ハンドラ。

実行状態は `interpreter::state` に保持され、レジスタファイル、スタック、CBGR ヒープ、およびコンテキストスタックで構成されます。

## AOT ローワリング {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` は VBC を走査し、等価な LLVM IR を出力します。Tier 対応の CBGR
ローワリングは、参照のオペコード（`Ref` か `RefChecked` か `RefUnsafe` か）に基づいて
`CbgrValidated`、`DirectLoad`、および `UncheckedLoad`
の戦略を選択します。キュービカルオペコードは恒等操作 / パススルーへと降下されます（証明消去）。

配列呼び出しの束縛は、物理ストレージが確立されるまでジェネリックな要素アクセスを保持します。LLVM
ローワリングは、宣言された配列シェイプやソース本体フラグからではなく、選択された実行可能プロデューサからそのストレージを導出します。その有界な解析はリスト結果とパック済み結果を区別し、未サポートのパラメータや制御フローのケースを拒否します。[配列呼び出し結果のストレージ](/ja/docs/architecture/codegen#storage-of-array-call-results)を参照してください。

## GPU ローワリング {#gpu-lowering}

`@device(GPU)` 関数は LLVM ではなく `verum_codegen::mlir` を経由し、`TensorMatmul` や
`TensorExtended::Attention` などが `verum.tensor` → `linalg` → `gpu` ダイアレクト → PTX / HSACO /
SPIR-V / Metal へと降下されます。**[コード生成 → MLIR バックエンド](/ja/docs/architecture/codegen#mlir-backend)**
を参照してください。

## 証明付きコード {#proof-carrying-code}

`@verify(certified)` が設定されている場合、VBC には証明証明書が含まれます。

```
certificate:
  obligation:   SMT 義務ハッシュ
  proof_term:   シリアライズされた証明（サイズは可変）
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    ビルド識別子
```

下流の消費側は、証明書を信頼して検証をスキップすることも、オフラインで証明を再検査することも、あるいは新しいソルバー実行で再検証することもできます。

## 検査 {#inspection}

ビルドの一部として人間可読な VBC ダンプを生成します。

```bash
verum build --emit-vbc
```

ダンプは通常のアーティファクトと並んで `target/{debug,release}/<name>.vbc.txt`
に出力されます。フェーズごとの内訳を確認するには、`--timings` を追加してください。

## 関連項目 {#see-also}

- **[コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)**
  — VBC はフェーズ 5 で出力されます。
- **[コード生成](/ja/docs/architecture/codegen)** — VBC → LLVM / MLIR。
- **[ランタイム Tier](/ja/docs/architecture/runtime-tiers)** — Tier 0
  インタプリタ実行 vs Tier 1 AOT。
- **[CBGR 内部構造](/ja/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — 0x70–0x77 オペコードの詳細。
