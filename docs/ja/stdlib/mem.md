---
sidebar_position: 4
title: mem
description: "CBGR（ケイパビリティ付き世代参照） — Heap、Shared、アロケータ、生メモリ操作。"
status: partial
status_detail: "CBGR の ThinRef/FatRef レイアウト、ケイパビリティマスク、世代別アリーナ、ハザードポインタ、エポック回収、およびアロケータのサイズクラスは、core-tests/mem/* 全体でインタープリタおよびネイティブの partial カバレッジを持ちます。"
locale: "ja"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/ja/docs/stdlib/mem"
---

# `core.mem` — メモリ管理 {#core-mem-memory-management}

`core.mem` は **Ring 1（`platform`）** のメモリ管理レイヤであり、CBGR（ケイパビリティ付き世代参照）、3 ティア参照表現（`ThinRef`、`FatRef`）、ケイパビリティ減衰、エポックおよびハザードポインタによる回収、世代別バンプアリーナ、ならびに Mimalloc 風のアロケータスタック（`Segment`、73 サイズクラス、スレッドローカルな `LocalHeap`）を実装します。

- **マウントパス:** `mount core.mem.{...};`（ルート再エクスポート用）、または `core.mem.hazard`、`core.mem.capability`、`core.mem.allocator`、`core.mem.arena` などの明示的なサブモジュール。
- **`core.mem` と `core.base` の使い分け:** アプリケーションコードでは通常、[`core.base`](/ja/docs/stdlib/base)（`core.prelude` に含まれる）から提供される `Heap<T>`、`Shared<T>`、`Weak<T>`、`Cow<T>`、および型付き参照を通じてメモリを割り当てます。カスタムアロケータ、スコープ付きアリーナ、ロックフリーなハザード保護付きリーダー、ケイパビリティ減衰ロジック、またはランタイム診断を記述する場合に `core.mem` を使用してください。

## 割り当て戦略の選択 {#choosing-an-allocation-strategy}

| 用途 | 型 / モジュール | スコープとオーバーヘッド |
|---|---|---|
| 単一のヒープ所有値 | `Heap<T>`（`core.base` / プレリュード） | 単独の所有者、決定論的ドロップ、CBGR 追跡あり |
| タスク間での共有所有権 | `Shared<T>` / `Weak<T>`（`core.base` / プレリュード） | アトミック参照カウント＋循環参照を防ぐ弱参照 |
| まとめて解放される一括リクエスト／フレーム割り当て | `GenerationalArena`（`core.mem.arena`） | 高速なバンプ割り当て＋アリーナ全体の `reset()` |
| 遅延解放を伴うロックフリー並行読み取り | `HazardPointer` / `EpochManager`（`core.mem.{hazard, epoch}`） | グローバルロックなしの安全なロックフリー回収 |
| 生ポインタの読み取り／書き込み／委譲権限の減衰 | `CAP_*`、`delegate_capability`（`core.mem.capability`） | 明示的なケイパビリティビットマスク検査 |
| カスタムスラブ／サイズクラス割り当て | `LocalHeap`、`Segment`（`core.mem.allocator`） | ランタイム内部向けの 73 種類の Mimalloc 風サイズクラス |

## クイックスタート {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## モジュールステータス {#module-status}

各 `core.mem` ソースモジュールは、ソースコード内の `@arch_module(..., lifecycle: Lifecycle.Definition)` 宣言とともに `core-tests/mem/` 下の適合性カバレッジを持ちます。以下の表は、各サブモジュールの宣言済みライフサイクルと、Tier 0（`--interp`）および Tier 1（`--aot`）における現在のランタイム適合性カバレッジを記録しています。

| 軸 | 記号 | 意味 |
|---|---|---|
| **ティア** | `--interp` ✓ / `--aot` ✓ | 両方のティアでモジュールの公開サーフェスが検証されています。`--interp` は必須であり、`--aot` はネイティブパリティを追跡します。 |
| **テストカバレッジ** | full / partial / none | 「full」には `core-tests/<x>/<y>/` 配下のユニット・プロパティ・統合・回帰の各スイートが必要です。 |

### `core.mem` モジュール別ステータス {#core-mem-per-module-status}

この表は、各ソースファイルで宣言された `@arch_module` ライフサイクルと、`core-tests/mem/` のテストカバレッジ状態を反映しています。

| ファイル | ライフサイクル | ティア | テスト | 注記 |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/capability/` — ケイパビリティビット、マスク、および減衰則 |
| `header.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/header/` — 32 バイトの `AllocationHeader` レイアウトと世代・エポックアクセサ |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/size_class/` — サイズクラス検索、アライメント、およびページヘッダサイズ算出 |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/thin_ref/` — コンストラクタフィールドの往復変換、`.message()`、および `.eq()` がインタプリタでカバーされています |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/fat_ref/` — 32 バイトのファット参照レイアウトとメタデータアクセサ |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/hazard/` — ライブな `hazard_stats()`、`force_reclaim_all()`、`cleanup_thread_hazards()` はインタプリタ上で通過します |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/epoch/` — 読み取りおよび書き込みサーフェスがカバーされています。エポック進行は `current_epoch` およびリセットヘルパーと同一のスカラーセルとアトミック操作を共有します |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/allocator/` — 静的形状と `Heap<T>` / `Shared<T>` を介したライブな `cbgr_alloc` 往復。境界をまたぐ `realloc`、コンテキストアロケータ、および完全な AOT スイープは引き続き部分的です |
| `arena.vr` | Definition | partial | full | `core-tests/mem/arena/` — 定数、`ArenaConfig` コンストラクタ（`default`、`fixed`、`custom`）、`ArenaError` バリアントペイロード、およびライブなチャンク拡張・スナップショット／リストア・リセットのライフサイクル |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/segment/` — Mimalloc 風の 32 MiB チャンク |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/heap/` — スレッドローカル高速パス、ライブな `Heap.new`、`HeapError` バリアント、`HeapStats` フィールド、`From<SegmentError>` 変換、および OS エントロピーに基づくポインタ符号化鍵（`init_encoding_keys`、`encoding_keys_are_seeded`） |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/diagnostics/` — 読み取り専用の観測サーフェス |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/cap_audit/` — ケイパビリティ遷移イベント |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/cap_audit_ring/` — ロックフリー SPMC リング |
| `mem_raw.vr`（`core.intrinsics.runtime` 内） | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` および生ロード・ストアプリミティブ — `core-tests/intrinsics/` を参照してください |
| `mod.vr`（モジュールルート） | Definition | `--interp` ✓ · `--aot` 保留 | full | `core-tests/mem/mod/` — モジュールルート型（`UseAfterFreeError`、`RevocationError`、`CbgrTier`）、実行ティアアクセサ、および `mount core.mem.{Name}` によるアンブレラ再エクスポート（`init_encoding_keys` および `encoding_keys_are_seeded` を含む） |

ユニット・プロパティ・統合・回帰の各スイートが両方のティアで通過した時点で、モジュールは `--interp` ✓ · `--aot` ✓ に昇格します。

### カバレッジの境界 {#coverage-boundaries}

焦点が絞られたイテレータ制御は、インタプリタとネイティブで一致する結果を得られます:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

これはすべてのイテレータアダプタやコンストラクタ経路を証明するものではありません。参照ティア、`Heap<T>`、アリーナ、およびエポックの各サーフェスにはインタプリタの適合性スイートがあります。ネイティブのカバレッジは、使用する特定の API ごとに確立する必要があります。正確な範囲については、`core-tests/mem/` 配下の各モジュールの適合性スイートを参照してください。

## ファイル別 API サーフェス {#file-by-file-api-surface}

| ファイル | 内容 |
|---|---|
| `allocator.vr` | `Allocator` プロトコル、`cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`、`Layout`、`AllocError` |
| `header.vr` | `AllocationHeader`（32 バイト CBGR メタデータ）、`MemValidationError` / `ValidationError` エイリアス、`FLAG_*` ビット |
| `thin_ref.vr` | `ThinRef<T>`（16 バイト）、`ThinRefGuard<T>`、`deref_thin` |
| `fat_ref.vr` | `FatRef<T>`（32 バイト） |
| `hazard.vr` | `HazardGuard`、`HazardDomain`、`GLOBAL_HAZARD_DOMAIN`、`HazardStats`、`acquire_hazard`、`retire_hazard`、`retire_cbgr_raw`、`retire_cbgr_with_drop`、`force_reclaim_all`、`cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — エポック追跡および無効化コールバック |
| `capability.vr` | `MemCapability` + `CAP_*` ビット、包含／減衰／委譲／取り消し／検証ヘルパー、`pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`、`ArenaConfig`、`ArenaSnapshot`、`ArenaError` — チャンク固定拡張と O(1) 世代無効化を備えたバイトバンプアリーナ |
| `segment.vr` | `Segment` — mimalloc 風の 32 MiB 仮想リージョン |
| `size_class.vr` | 73 ビンのサイズクラステーブル（Mimalloc 風）; `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — スレッドローカル割り当て；フリーリストポインタ符号化鍵 `init_encoding_keys` / `encoding_keys_are_seeded` |
| `diagnostics.vr` | 読み取り専用 `MemHeaderView` 観測サーフェス; `live_allocations` |
| `cap_audit.vr` | `CapEvent` ケイパビリティ遷移イベント型 |
| `cap_audit_ring.vr` | `CapEvent` 用ロックフリー SPMC リングバッファ; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr`（`core.mem` ではなく `core.intrinsics.runtime` 内） | `memcpy_addr`、`memmove_addr`、`memset_addr`、`memcmp_addr`、`strlen`、`strcmp` — すべてアドレスを引数に取る |

---

## 参照 — 3 ティアモデル {#references-three-tiers}

### `ThinRef<T>` — 16 バイト {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // ビット 0-15: ケイパビリティフラグ; ビット 16-31: エポック
};
```

`T: Sized` の場合の `&T` に使用されます。`generation` と `epoch_and_caps` は参照の作成時に固定されます。CBGR チェックは検証時にこれらを割り当ての `AllocationHeader` と比較します。ネイティブ検証は、非ゼロの世代、エポック、およびスナップショットのケイパビリティと現在のケイパビリティの積集合を読み取る前に、割り当てレジストリのバケットロック下で生存中の割り当てメンバーシップを確認するため、アロケータが OS ページを解放した後でもフォルトを防止します。`ThinRef<T>.try_deref(&self)` または `deref_thin` による検証付き参照外しは、ドロップされるまですべての読み取りにわたって公開済みハザードスロットを保持するスコープ付き `affine` 型の `ThinRefGuard<T>` を返します。

参照は**下位にケイパビリティ、上位にエポック**をパックします: `pack_epoch_caps`（`capability.vr`）は `((epoch as UInt32) << 16) | (caps as UInt32)` です。手動でビットシフトするのではなく、`unpack_epoch` / `unpack_caps`、または参照上の `.epoch()` / `.capabilities()` アクセサを使用して読み取ってください。

### `FatRef<T>` — 32 バイト {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // Byte に型消去; 要素型は `T` に残る
    generation: UInt32,
    epoch_and_caps: UInt32,   // ビット 0-15: ケイパビリティ; ビット 16-31: エポック
    metadata: Int,            // スライス長、dyn-protocol vtable ポインタなど
    offset_from_base: UInt32, // 内部参照の場合は非ゼロ
    reserved: UInt32,         // スライス格納形式
};
```

スライススナップショットは、要素数と元の割り当てからのバイトオフセットを保持します。その格納形式は、メモリ内で要素がどれだけ離れて配置されているかを記録します。0 は 8 バイト値スロット、1、2、4、8 はパックされた整数、`0x84` と `0x88` はパックされた浮動小数点数を表します。プロトコルオブジェクトのメタデータには vtable ポインタが保持されます。スライス操作は `FatRef<[T]>` を受け取ります。

生存している CBGR 割り当てに対して、unsafe な `fat_ref_from_heap` コンストラクタは割り当てヘッダから世代、エポック、および現在の権限を読み取ります。初期化済みの要素数、要求する権限、および実際の格納形式を指定してください。`slice_view` と `split_at` はその同一性を保持し、ネストされたスライスを含めてバイト単位でオフセットを計算します。

要素にアクセスする際は、元の型付きバッキングを渡してください。`read_element` は型が `Copy` を実装している値をコピーします。2 つのビジタは単一要素のスライスを受け取ります。`with_element` は共有スライス、`with_element_mut` は排他的スライスを受け取ります。次の例では、書き込みは元のバッキングのインデックス 3 に到達します。

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

取り消し（revocation）も元のバッキングを借用します。revoke 権限があれば、`snapshot.revoke(backing)` はその世代のすべてのコピーとサブスライスを無効化します。重複した取り消しはエラーを返します。

物理キャリアは上に示したレイアウトを持ちます。`FatRef<[Int]>.size` のようなバイトコードクエリには、この C 表現に対するターゲットレイアウトの根拠が必要です。その根拠を持たないイメージは `unresolved declared type layout` を報告します。

### `AllocationHeader` — 32 バイト、キャッシュ整列 {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // オフセット  0 — ペイロードバイト数、ヘッダを除く
    alignment:      UInt16,   // オフセット  4 — 要求されたアライメント（<= 4096 を検証済み）
    base_offset:    UInt16,   // オフセット  6 — ヘッダアドレス - malloc ベース
    generation:     UInt32,   // オフセット  8 — アトミック; 解放時にインクリメント (HOT)
    epoch_and_caps: UInt32,   // オフセット 12 — アトミック; 下位がエポック、上位がケイパビリティ
    type_id:        UInt32,   // オフセット 16
    flags:          UInt32,   // オフセット 20
    ref_count:      UInt32,   // オフセット 24 — アトミック; 割り当ては 1 から開始
    total:          UInt32,   // オフセット 28 — 前方スラック + ヘッダ + ペイロード
};
```

厳密に 32 バイト、32 バイト整列であり、フィールドの並びがそのままバイト順です — リトルエンディアンターゲットでは、`ALLOCATION_HEADER_EPOCH_OFFSET`（12）および `_CAPABILITIES_OFFSET`（14）がヘッダの `epoch_and_caps` 内に直接インデックスします。この割り当てヘッダ表現は参照スナップショットとは異なります。ヘッダフィールドは `load_epoch()` と `load_capabilities()` を通じて読み取ってください。参照の pack/unpack ヘルパーは ThinRef と FatRef のスナップショットにのみ適用されます。

CBGR で追跡されるすべての割り当ての先頭に付加されます。ヘッダはオブジェクトと同じキャッシュライン（または隣接領域）に配置されるため、CBGR チェックは通常ホットな L1 ヒットになります。

### 参照の検証 {#reference-validation}

安全なアクセスには、検証および後続のメモリアクセスの間ずっと割り当てメタデータが生存している必要があります。生存中の割り当てに対して、チェックは参照の非ゼロの世代とエポックを割り当てヘッダと比較し、次に参照のケイパビリティと所有者の現在のケイパビリティの積集合を取ります。読み取りには Read が必要であり、変更にはさらに Write が必要です。取り消されたケイパビリティは、古いスナップショットからフィールド参照を作成しても回復できません。

Tier 1 ネイティブ AOT では、CBGR の検証（`verum_cbgr_validate_ref`、`verum_cbgr_check`、`verum_cbgr_check_write`、`verum_cbgr_check_fat`）および失効（`verum_cbgr_invalidate`）が、世代・エポック・ケイパビリティの各フィールドを読み取る前に割り当てレジストリのバケットロック下で生存中の割り当てメンバーシップを確認します。ロック下でメンバーシップを確認することで、未マップまたは解放済みの割り当て（OS に返却された大きなページを含む）に対するフォルトを防ぎ、シグナルマスキングや検証後の未チェックなヘッダ読み取りなしで並行回収時の TOCTOU 競合を排除します。インタプリタも同様に、ブリッジ割り当てヘッダを読み取る前に割り当てレジストリをチェックします。

ランタイム設計は CBGR チェックを 15 ns 未満にすることを目標としています。これはパフォーマンス目標（バジェット）であり、すべてのバックエンドに対する保証やメモリ安全性の証明ではありません。

---

## `Heap<T>` — 一意所有の割り当て {#heap-unique-owned-allocation}

`Heap<T>` と `Shared<T>` は `core.mem` ではなく `core.base.memory` で宣言されています — `core.base` からマウントしてください（`mount core.base.{Heap, Shared};`）。これらをここで解説しているのは、レイアウトが CBGR トリプル（`ptr`、`generation`、`epoch`）であり、それらに対するすべての操作が `core.mem` のアロケータを経由するためです。

```verum
Heap.new(value) -> Heap<T>                      // OOM 時にパニック
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // unsafe
```

### 所有権 {#ownership}

`Heap<T>` はアフィンな所有者を持ちます。値渡しの引数はその所有権を移動します。`&Heap<T>` または `&mut Heap<T>` による借用では、所有権は呼び出し側に留まります。`let item = Heap.new(value)` のような型推論された束縛も、明示的に型指定された束縛と同じ所有権契約を持ちます。

`into_raw` は割り当てを呼び出し側へ移譲します。これを回収するには、その同じポインタを元の要素型でちょうど 1 回だけ `Heap.from_raw` に渡してください。

ヒープは関数やクロージャを所有できます。格納されたシグネチャには、パラメータ型、戻り値型、必要なコンテキスト、および関数が中断（suspend）可能かどうかが含まれます。異なるシグネチャを期待する操作は、格納されたコールバックが解放される前に失敗します。クロージャは、最後の所有者が解放するまでキャプチャした値を生存させ続けます。

`List<Heap<T>>` は自身に挿入された各割り当てを所有します。名前付きヒープ値を `push` に渡すと、リストが読み取られる前に呼び出し元関数がリターンする場合を含め、その割り当てを解放する責任がリストに移ります。

### イントロスペクション {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // リークさせ、静的ライフタイムの可変参照を返す
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // 参照のものではなくヘッダのエポック
```

### 実装プロトコル {#implements}

`Deref`、`DerefMut`、`Drop`、`Clone`（`T: Clone` の場合）、`Debug`、`Display`（いずれも `T` が実装している場合）、`Eq`、`Ord`、`Hash`、`Default`（`T: Default` の場合）。

宣言された `Heap<T>.clone()` 実装は、`T.clone()` の結果を格納する新しい `Heap` を割り当てます。新しい割り当ては、その結果を再帰的に独立させるわけではありません。ネストされた参照や `Shared` ハンドルは、それぞれのクローン契約で定められた共有を保持します。[コピーの深さ](/ja/docs/language/memory-model#copy-depth)を参照してください。`T: Clone` だけでは、深く分離されたスナップショットや、すべてのバックエンドでのサポートを約束するものではありません。

インタプリタは、ネイティブ CBGR 割り当てに対する明示的な `Heap.clone()` をキャリアレイアウト診断エラーで拒否します。インタプリタでは、ネイティブ CBGR 割り当ては `Heap.clone()` をサポートしていません。
[インタプリタのキャリアチェック](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs)。

---

## `Shared<T>` — アトミック参照カウント {#shared-atomically-ref-counted}

`Shared.new(value)` の呼び出しが成功するたびに、個別の割り当てが作成されます。ハンドルをクローンすると、同じ割り当てに対する強参照所有者が 1 つ増えます。`s` が単独の所有者として開始した場合、`let copy = s.clone();` に対して `s.ptr_eq(&copy)` は `true` を返します。強参照カウントは 1 から 2 に増え、`copy` がスコープを抜けると 1 に戻ります。

独自の `Shared<T>` を宣言するモジュールは、`mount core.base.memory.Shared as SharedAllocation;` を使って標準型をインポートできます。そのモジュール内では、`SharedAllocation.new(37)` が標準コンストラクタを呼び出し、`Shared.new(36)` がローカルに宣言されたコンストラクタを呼び出します。

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // 参照カウントを増加
s.downgrade() -> Weak<T>            // 強参照カウントは増加させない
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; weak については何も語らない
s.get_mut() -> Maybe<&mut T>        // strong == 1 かつ weak == 0 のとき Some
s.make_unique() -> &mut T           // コピーオンライト; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // 一意のとき Ok
s.ptr_eq(&other) -> Bool            // 同じ値ではなく同じ割り当て
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

この 2 つの条件は異なります。1 回の `downgrade()` の後、`is_unique()` は `true` のまま（強参照カウントは依然として 1）ですが、弱参照オブザーバが存在するため `get_mut()` は `Maybe.None` を返します。

`Weak<T>` は同じトリプルを保持し、値を生存させ続けません:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // ターゲットが生存している間は Some
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

弱参照ハンドルをコピーすると `weak_count()` が 1 増加します。そのコピーをドロップすると、オブザーバが 1 つ解放されます。最後の強参照所有者がドロップされた後も割り当ては他のオブザーバから利用可能なままであり、その場合 `upgrade()` は `Maybe.None` を返します。

---

## Allocator プロトコル {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

このシグネチャについて重要な点が 2 つあります:

* このプロトコルは `Layout` ではなく、**`size` と `align` を別々に**受け取ります — `Layout` はコンテナコードが使用するヘルパー型であり、このプロトコルの一部ではありません。
* `alloc` は生のポインタではなく**トリプル** `(ptr, generation, epoch)` を返します。これらは、ヘッダを読み戻す代わりにアロケータ自身の応答から検証済み `ThinRef` を直接構築するために必要なポインタ、世代、およびエポックの各要素です。

`GlobalAllocator` がデフォルトの実装であり、下記の `cbgr_alloc` および関連関数へ転送します。

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // バイト数
    public align_: Int,   // バイト数（2 のべき乗）
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // 不正な入力でパニック
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // 失敗可能
    fn from_size(size: Int) -> Layout                       // 自然アライメント
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // [T; N] のレイアウト
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // 連続レイアウト
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` は不正なアライメント（非正または 2 のべき乗でない値）や負のサイズでパニックします — 信頼境界（FFI、デシリアライズされた入力）では `try_from_size_align` を使用してください。

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // 人間が読める形式
```

`Display`（`.message()` 経由で出力）、`Debug`、および `Eq`（バリアントごと; ペイロードを持つバリアントはペイロードを比較）を実装します。

### デフォルトアロケータ — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

生の解放およびリサイズには unsafe スコープが必要です。呼び出し側は生存中のブロックを排他的に所有し、リサイズ時には元のサイズを指定し、成功時には古いアドレスのすべての使用を終了します。リサイズに失敗した場合は元の割り当てが利用可能なまま残ります。`cbgr_dealloc` は割り当てヘッダからサイズを読み取ります。

### コンテキストスコープのアロケータ {#context-scoped-allocator}

関数は `using [AllocationContext]` を宣言して呼び出し側のアロケータを使用します。インスタンスは `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);` で束縛します。ネストされたスコープは独自のインスタンスを提供できます。そのスコープを抜けると、囲むプロバイダが復元されます。

`alloc`、`alloc_zeroed`、および `realloc` は、書き込み可能な生ポインタ、割り当て世代、およびエポックを返します。ポインタは同じアロケータに返却してください。`MemStackAllocator` の場合、`reset()` は予約済みバイトを再利用可能にし、`shutdown()` はバッキングブロックを解放します。未処理のポインタの使用をすべて先に終了してください。アリーナの所有者は 1 つです。ドロップするとバッキングブロックが解放されます。

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

固定幅の生ストア（`store_byte`、`store_i32`、`store_i64` および生の `*ptr = value`）は、Tier 0 と同様に Tier 1 AOT でもローカルスロットの書き込み権限をネイティブに追跡し、読み取り専用借用から派生したポインタ経由の書き込みを拒否しつつ、`retain_copy` をまたいで保持された割り当ての書き込み権限を維持します。

### スラブヒープ統計 {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` は明示的なヒープを作成します（`TieredAllocator`、`SimpleAllocator`、`MemStackAllocator` と並びます）。その `stats() -> AllocStats` スナップショットは、成功した割り当て数、解放数、直接の大規模マッピング数、累積要求バイト数、および現在マップされているスラブページ数をカウントします。プロセス全体の `mapped_slab_pages()` は、これらのヒープ全体にわたるスラブマッピングをカウントします。空のページは再利用のためにマップされたまま残ることがあります。返却されたスロットを回収して空のページをアンマップするには、所有者に対して `release_empty_pages()` を呼び出してください。成功時の結果は解放されたページ数を返します。

`cbgr_alloc` または `cbgr_realloc` から直接取得した生存ブロックについては、unsafe な `get_header_from_ptr` がそのインライン CBGR ヘッダを読み取ります。

---

## アライメント {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

`is_aligned(value, align)` は存在しません — `align_down(value, align) == value` として判定してください。ポインタレベルの述語は `core.intrinsics.memory` にあります（`ptr_is_aligned`、`ptr_is_aligned_to`）。

---

## ハザードポインタ {#hazard-pointers}

リーダーは `acquire_hazard(ptr)` を呼び出し、ポインタを供給した共有ソースを再確認し、アクセス全体を通じて返された `HazardGuard` を生存させておきます。各スレッドは最大 8 個のガードを保持できます。ガードをドロップすると、そのスロットは順序に関係なく即座に再利用可能になります。消費メソッド `guard.release()` は保護を明示的に終了し、`guard.release_in_place()` は公開状態を冪等にクリアします（`ThinRefGuard<T>` などのラッパーのドロップ時に使用されます）。

所有スレッドは `unsafe { retire_hazard(ptr, size); }` をちょうど 1 回呼び出す前に、共有公開状態からその割り当てを取り除きます。`core.mem.allocator.cbgr_alloc` または低水準組み込み関数 `core.intrinsics.runtime.cbgr.cbgr_allocate` から取得したブロックとその元の正のサイズを渡してください。スキャンは、そのアドレスを保護している最後のガードがドロップされた後に、基礎となる CBGR ストレージを解放します。`force_reclaim_all()` は全スレッドから保留中のリタイアをスキャンします。`cleanup_thread_hazards()` は呼び出し元スレッドの登録を解除します。生存しているガードは、引き続きそれぞれの割り当てを保護します。

`ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` または `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` による検証付き参照外しは、スコープ付きの `affine` 型 `ThinRefGuard<T>`（`Deref<Target = T>`、`as_ref`、`as_ptr`、`release`、`Drop` を実装）を返します。`try_deref` はヌルポインタと読み取りケイパビリティ欠如を拒否した後、AOT を含むすべての実行ティアで完全な世代・エポック検証（ヌルのみチェックの迂回なし）を行う前に `SeqCst` 順序でハザードポインタを公開し、ガードがドロップされるまですべての読み取りの間 `ThinRefGuard<T>` 内に公開済みハザードスロットを保持し続けます。`*guard` や `guard.as_ref()` から派生した借用はガードのスコープに静的に束縛されます（スコープ外へ脱出する借用は `E312` で拒否されます）。`Heap<T>.drop` と `cbgr_dealloc` は `core.mem.hazard` を通じてリタイアを協調させます。世代は即座に失効する一方、ペイロードの破棄と物理的な解放はすべてのアクティブなハザードガードが解放されるまで遅延され、最後の保護ガードがドロップされた時点で決定論的に回収されます。

### ハザードドメイン、ガード、および CBGR リタイア API {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`、`HazardStats`、`acquire_hazard`、`retire_hazard`、`hazard_stats`、および `force_reclaim_all` は `core.mem` で再エクスポートされています。`HazardDomain`、`GLOBAL_HAZARD_DOMAIN`、`hazard_domain_active`、`retire_cbgr_raw`、`retire_cbgr_with_drop`、`cleanup_thread_hazards`、およびチューニング用定数は `core.mem.hazard` から直接マウントしてください。

```verum
// プロセス全体のハザードドメインハンドル（core.mem.hazard からマウント）
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // AcqRel fetch-add; 直前のエポックを返す
    public fn current_epoch(&self) -> Int;   // Acquire ロード
}

// 高速パスチェック: いずれかのスレッドがハザードポインタを公開した後は true
public fn hazard_domain_active() -> Bool;

// アフィン単一スロット公開ガード
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // 冪等; 保留中のリタイアがあれば回収を起動
}

// 取得、リタイア、回収、およびスレッド終了処理
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| 関数 | 動作 |
|---|---|
| `retire_hazard(ptr, size)` | CBGR 世代を無効化し、`ptr`（`cbgr_alloc` または `core.intrinsics.runtime.cbgr.cbgr_allocate` から取得）を遅延 `cbgr_deallocate` 用にエンキューします。`RETIRED_THRESHOLD` に達すると `force_reclaim_all()` を起動します。`ptr` が null または `size <= 0` の場合はパニックします。 |
| `retire_cbgr_raw(ptr)` | `cbgr_dealloc` が使用します。アクティブなハザードドメインがない場合は `cbgr_deallocate` への高速パスを通ります。それ以外の場合は世代を取り消したうえで（`SeqCst`）、保護されていなければ即座に解放し、生存中の `HazardGuard` が `ptr` をピン留めしていればエンキューします。 |
| `retire_cbgr_with_drop(ptr, drop_fn)` | `Heap<T>.drop` が使用します。まず世代を取り消し（`SeqCst`）、保護されていなければ即座に `drop_fn(ptr)` と `cbgr_deallocate` を実行します。保護されている場合は、最後の保護ガードがドロップされるまでペイロードの破棄と解放の両方を遅延します。 |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | ハザードドメインのエポックカウンタをアトミックに進める、または読み取ります（`AcqRel` / `Acquire`）。 |

### 可観測性 — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // 全スレッドで保護されている重複なしの非 null アドレス数
    retired_count:   Int,    // 全スレッドで保留中のリタイア数
    thread_count:    Int,    // 登録済みスレッド数
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### 定数 {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // スレッドあたりのスロット数
const RETIRED_THRESHOLD:          Int = 64;     // スキャンコストを償却
const MAX_THREADS:                Int = 256;    // グローバル上限
```

---

## エポックマネージャ {#epoch-manager}

`global()` コンストラクタではなく、`GLOBAL_EPOCH` 静的変数を通じてアクセスされる単一のグローバルマネージャです:

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// 同じ静的変数に対するモジュールレベルのラッパー — こちらを推奨します。
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

グローバルエポックとラップアラウンドカウンタは、世代変更を記録するのと同じマネージャから読み取られます。進行時には、登録済みコールバックを呼び出す前にカウンタが更新されます。マネージャはロック下でコールバックリストのスナップショットを取得し、コールバックを呼び出す前にロックを解放します。コールバックを削除すると、それ以降のスナップショットに含まれなくなります。

`MemHeaderView.from_header(&header)` はスナップショットの作成時に割り当てフラグをキャプチャします。後でヘッダが変更された後でも、そのスナップショット上で `flags()` を呼び出すとキャプチャされた値が返されます。

エポックの照合はスナップショット検証の独立した一部です。インタプリタブリッジアロケータおよびネイティブ CBGR アロケータは有界な世代発行器を使用します。割り当てはラップアラウンドする代わりに枯渇を拒否し、割り当てをリタイアすると世代が 0 に設定されます。明示的な世代リクエストも同じ発行器を使用し、枯渇時にはランタイム失敗を発生させます。これは既存の割り当てを取り消すものではありません。これらのルールは、解放済みメタデータへのアクセスを安全にするものではありません。

標準ライブラリのエポックマネージャについて:

* カウンタは **`UInt64`** ですが、参照に到達するのは下位 16 ビットのみです — これが `epoch_and_caps` の `EPOCH_MAX: UInt16 = 0xFFFF` の半分にあたります。
* タイマーではなく、`increment_epoch()` が呼び出されたときに進みます。`DEFAULT_SYNC_INTERVAL = 1000` はスレッドごとの `EpochCache` における再読み込み間の**チェック回数**であり、ミリ秒ではありません。

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// 決定的なテスト専用エポック制御
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## ケイパビリティ {#capabilities}

`core.mem.capability`（`core.mem` で全体をそのまま再エクスポート）は、すべての `ThinRef` および `FatRef` の下位 16 ビットに格納される単調なケイパビリティ束を定義します。ケイパビリティは減衰（狭小化）のみが可能であり、一度取り除かれた権限は、より高い権限を持つ所有者から新しい参照を作成しない限り復元できません。

```verum
// 生のビットフラグ（ケイパビリティごとに 1 つ）
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // ビット 8..15 は未割り当て

// 上記のビットで定義された名前付き組み合わせ
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// 8 つのメモリケイパビリティビットに対する型安全ラッパー
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### ケイパビリティヘルパー（`core.mem.capability`） {#capability-helpers-core-mem-capability}

以下のヘルパー関数はすべて `core.mem` から再エクスポートされています:

| カテゴリ | 関数 | セマンティクス |
|---|---|---|
| **包含** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `(flags & cap) != 0` のとき `true`。 |
| **包含** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `required` のすべてのビットが `flags` に含まれているとき `true`。 |
| **減衰** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | `flags & mask` に含まれるビットのみを保持します（単調狭小化）。 |
| **減衰** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | 指定されたビットをクリアします（`flags & !to_remove`）。 |
| **述語** | `can_delegate(flags: UInt16) -> Bool` | `CAP_DELEGATE` を検査します。 |
| **述語** | `can_revoke(flags: UInt16) -> Bool` | `CAP_REVOKE` を検査します。 |
| **述語** | `is_borrowed(flags: UInt16) -> Bool` | `CAP_BORROWED` を検査します。 |
| **述語** | `can_mutate(flags: UInt16) -> Bool` | `CAP_MUTABLE` と `CAP_WRITE` の**両方**を要求します。 |
| **述語** | `can_execute(flags: UInt16) -> Bool` | `CAP_EXECUTE` を検査します。 |
| **委譲** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | `can_delegate(parent_caps)` かつ `has_all_capabilities(parent_caps, requested)` の場合に限り `Maybe.Some(requested)` を返し、それ以外は `Maybe.None` を返します。 |
| **取り消し** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | `can_revoke(caps)` の場合に限り `Maybe.Some(caps & !to_revoke)` を返し、それ以外は `Maybe.None` を返します。 |
| **プリセット** | `owned_capabilities() -> UInt16` | `CAP_OWNED` を返します。 |
| **プリセット** | `shared_borrow_capabilities() -> UInt16` | `CAP_BORROW_SHARED` を返します。 |
| **プリセット** | `mutable_borrow_capabilities() -> UInt16` | `CAP_BORROW_MUT` を返します。 |
| **検証** | `validate_read(flags: UInt16) -> Bool` | `CAP_READ` を要求します。 |
| **検証** | `validate_write(flags: UInt16) -> Bool` | `CAP_WRITE` と `CAP_MUTABLE` の両方を要求します。 |
| **検証** | `validate_execute(flags: UInt16) -> Bool` | `CAP_EXECUTE` を要求します。 |
| **パック** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | ビット 16..31 にエポック、ビット 0..15 にケイパビリティをパックします。 |
| **パック** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | 参照ワードから上位 16 ビットのエポックを取り出します。 |
| **パック** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | 参照ワードから下位 16 ビットのケイパビリティを取り出します。 |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // CAP_DELEGATE がない

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

参照の `epoch_and_caps` フィールドの**下位** 16 ビットに埋め込まれます — `unpack_caps` は `(epoch_and_caps & 0xFFFF) as UInt16` です。`Database with [Read]` は `CAP_READ` のみが設定された参照にコンパイルされ、書き込みメソッドを呼び出そうとすると、そのメソッドの要求ケイパビリティ集合に対するコンパイル時チェックに引っかかります。

---

## `GenerationalArena` {#generationalarena}

スロットマップではなく**バイト列上のバンプアリーナ**です。ジェネリックではなく、型付きハンドルの代わりに生アドレス（`Int`）を返し、`ArenaHandle`、`insert`、`get`、`remove` はありません。個別に解放されるものはなく、`reset()` がリタイア済みチャンクを解放し、アクティブバッファを再利用し、単一の共有世代カウンタをインクリメントして、アリーナへのすべての未処理参照を一度に無効化します。

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // アドレス; 失敗時は 0
a.alloc_aligned(size: Int, alignment: Int) -> Int // この経路では自動拡張しない
a.reset()                     // リタイア済みチャンクを解放、アクティブバッファを再利用、世代をインクリメント
a.destroy()                   // 全チャンクを解放し、アリーナを破棄済みとしてマーク

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// 1 つの世代内でチャンクをまたいでバンプ位置を保存・ロールバックする
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // 古いスナップショットや reset() 介入時は false
```

### チャンク固定拡張 {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` は `ArenaConfig.fixed(capacity)` を通じて固定サイズのアリーナを作成します。拡張可能な `ArenaConfig`（`ArenaConfig.default()` や `ArenaConfig.custom(initial, max, growth)` など）で構築した場合、`alloc(size)` は**チャンク固定拡張**（chunked pinning growth）を使用します。アクティブチャンクが要求を満たせないとき、アリーナは既存のメモリを移動・解放するのではなく、ゼロ初期化された新しいチャンクを割り当てて直前のチャンクをその場に固定（pin）します。そのため、既存の生ポインタおよび内部 `ArenaRegion` ハンドルは、`restore()` で巻き戻されるか、`reset()` で無効化されるか、`destroy()` で解放されるまで、正確なアドレスで有効なまま保たれます。

- `alloc(size)` は生存中の全チャンク合計で `config.max_capacity` まで拡張します。`ArenaConfig.custom` で `max_capacity == 0` を指定すると**無制限拡張**になります（OS のメモリ割り当てと整数境界のみによって制限されます）。
- `alloc_aligned(size, alignment)` は自動拡張を**行いません** — アライメント済み割り当てがアクティブチャンクの容量を超える場合（または `alignment` が非正または 2 のべき乗でない場合）は `0` を返します。`ARENA_ALIGNMENT` を超えるアライメントが必要な割り当てを行う場合は、初期容量を事前に十分大きく確保してください。
- `used()` と `capacity()` は**生存中の全チャンク**（アクティブチャンクおよびリタイア済み固定チャンク）の合計値を報告します。
- `remaining()` は拡張前の**アクティブチャンク**の残余バイト数（`active_capacity - active_used`）を報告します。
- `contains_ptr(ptr)` はアクティブチャンクとすべてのリタイア済み固定チャンクの両方にわたってアドレス包含を確認します（アドレス確認のみであり、世代は検証しません）。

### スナップショット、リセット、および破棄 {#snapshots-reset-and-teardown}

`snapshot()` はチャンクをまたいだアリーナの位置（総使用バイト数、アクティブチャンクのインデックス、アクティブチャンク内オフセット、割り当て回数、世代、および巻き戻しリビジョン）を記録します。スナップショット取得後にアリーナが拡張していた場合、`restore(snap)` はチャンク境界をまたいで巻き戻します。すなわち、アクティブチャンクとそれ以降の新しいリタイア済みチャンクを解放し、スナップショット元のチャンクを再びアクティブにしたうえで、バンプポインタと `alloc_count` を復元します。スナップショットが古い場合（別のアリーナ、途中の `reset()` または `destroy()`、あるいは破棄済みの巻き戻し分岐からのスナップショット）、`restore` は `false` を返します。

`restore` は世代をインクリメント**せずに**巻き戻すため、ロールバックされた範囲への生参照は、CBGR の世代チェックに失敗することなくアドレス無効（解放されたチャンクはアンマップ済み）になります。内部の `ArenaRegion` ハンドルも巻き戻しリビジョンを記録しているため、破棄された割り当てが復活することはありません。CBGR が古い参照を検出できるように世代を進める操作が `reset()` です。`reset()` はすべてのリタイア済みチャンクを解放し、リタイア済み分の集計をゼロにし、アクティブバッファを再利用のためマップしたままバンプポインタと `alloc_count` を `0` にリセットし、`generation` と `reset_count` をインクリメントします。

`GenerationalArena` には `Drop` 実装がありません。リタイア済みチャンクとアクティブバッファの両方を解放してアリーナを破棄済み（`is_destroyed() == true`）にするには、`destroy()` を明示的に呼び出してください。

`GenerationalArena` は `Allocator` を**実装していません** — スコープ用のバンプアロケータを設定するには、`MemStackAllocator` を使用してください（[コンテキストスコープのアロケータ](#context-scoped-allocator)を参照）。

アリーナは以下の用途における慣用的な選択肢です:
- AST ツリー（パーサのライフタイム）
- ゲームエンジンオブジェクト（フレームスコープ）
- リクエストスコープのデータ（Web サーバータスク）

### 設定 — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // バイト数
    max_capacity:     Int,    // バイト数; 0 = 無制限拡張
    growth_factor:    Int,    // パーセンテージ; 200 = 拡張時に 2 倍
};
```

| コンストラクタ | 初期値 / 上限 / 拡張率 |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100%（拡張なし） |
| `ArenaConfig.custom(initial, max, growth)` | 明示的なバイト数; `max == 0` で無制限拡張を許可 |

### エラー — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // 人間が読める形式のフォーマッタ
```

`Display`（`.message()` 経由で出力）、`Debug`（バリアントとペイロード波括弧を描画）、`PartialEq`、および `Eq` を実装します。

### 定数 {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = 2 倍
const ARENA_ALIGNMENT:        Int = 8;            // 64 ビットワード
const ARENA_GEN_INITIAL:      Int = 1;            // CBGR GEN_INITIAL に一致
```

---

## セグメントアロケータ（内部） {#segment-allocator-internal}

```verum
// パーティション定数
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// スライス状態バイト
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// セグメント種別
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // エイリアス
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // スライスごとの SliceInfo と並ぶ
```

割り当ては約 12.5% 間隔で区切られた `BIN_COUNT`（73）個のサイズクラスにグループ化されます（`size_class.vr` 内の `SIZE_CLASSES`、`BIN_HUGE`、`BIN_FULL`、`QUEUE_COUNT`、`SMALL_SIZE_MAX`、`MEDIUM_SIZE_MAX`、`LARGE_SIZE_MAX`、`HUGE_SIZE_THRESHOLD`、`PageKind`、`SizeClassStats`、およびヘルパー `size_to_bin`、`bin_to_size`、`slices_for_bin`、`page_size_for_bin`、`blocks_per_page`、`aligned_size`、`is_small_size`、`is_medium_size`、`is_large_size`、`is_huge_size`、`page_kind_for_bin`、`optimal_bin`、`fragmentation_percent`）。小さなオブジェクトは `segment_alloc` を通じてスレッドローカルセグメントから取得され、中規模・大規模の割り当ては別途管理されます。

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// ライフサイクル
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// フリーリストポインタ符号化鍵（`core.mem` から再エクスポート）
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// 割り当て（Tier 0: 直接ではなく CBGR `cbgr_alloc` を経由）
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// 可観測性
get_heap_stats() -> HeapStats
```

`heap_alloc` は `(ptr, generation, epoch)` を返します。スラブ割り当ての場合、世代はページのベース世代にスロットカウンタを加えた値です。専用の巨大割り当て（huge allocation）では、両方の値をセグメントヘッダから取得します。保存した世代とエポックを `heap_free_validated` に渡してください。各ヒープ操作は呼び出しの間、現在のスレッドのヒープを借用します。`get_heap` で可変参照を取得した呼び出し側は、次のヒープ操作やシャットダウンの前にそれを解放しなければなりません。最初の割り当て時に OS から現在のスレッド ID を取得します。ID が利用できない場合は `ThreadIdUnavailable` を生成します。統計の読み取りでは、未初期化のヒープには触れません。

`init_encoding_keys()` は、`core.sys.common.random_bytes` を通じて OS エントロピー源からプロセスヒープのポインタ符号化鍵（`ENCODE_KEY`）をシードします。非ゼロ鍵を得るために最大 2 回の有界リトライを行い、アトミックな compare-and-swap（`AcqRel`/`Acquire`）で鍵をインストールします。この呼び出しは冪等であり、初期化済みの各スラブページが選択した鍵を所有するため、エントロピー源の再試行によって既存のフリーリストリンクが無効化されることはありません。`encoding_keys_are_seeded() -> Bool` は、鍵ビットを一切開示せずにプロセスヒープのポインタ符号化鍵がシード済みかどうかを報告する 1 ビット状態述語です。両関数は `core.mem` から再エクスポートされています。

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // すべてのフィールドが 0 — ブートストラップ初期化子
```

### エラー — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | 人間が読める形式 |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | `From` 実装 |

`Display`（`.message()` 経由で出力）、`Debug`、および `Eq`（バリアントごと; ペイロードを持つバリアントはペイロードを比較）を実装します。

### 定数 {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128（ロックフリー高速パス）
const PAGE_HEADER_SIZE:          Int    = 128;   // size_class.vr で宣言されており、
                                                 // blocks_per_page がこれを使用する

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

各スレッドは自身のヒープを所有します。スレッドをまたいだ解放では、返却されたブロックが所有ページのアトミックリストに追加されます。

各スラブページは `HeapPageHeader` 用に 128 バイト（`PAGE_HEADER_SIZE`）を予約します。その連続したブロックストレージの後には、ブロックごとに 1 バイトの世代領域が続きます。`blocks_per_page(bin)` は両方の領域を考慮します。64 KiB のページには 7,267 個の 8 バイトブロックが収まります。

`PageQueue.peek()` は先頭ページのマップ済みアドレスを返します。unsafe メソッド `push_front`、`push_back`、および `remove` には排他的に所有されたキューが必要です。リンクされたページは、削除されるまで同じアドレスにマップされ続けなければなりません。別のキューに属するページを削除しようとすると `false` を返し、両方のキューをそのまま保持します。

---

## CBGR エラー型 {#cbgr-error-types}

参照検証サーフェスは 2 つのエラー型、`UseAfterFreeError` レコード型と 4 バリアントの `RevocationError` 直和型を返します:

### `UseAfterFreeError` — レコード型 {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` は参照に格納された世代とエポックを返します。`actual_snapshot()` はチェックが両方の値を観測したときに `Maybe.Some((generation, epoch))` を返します。null 参照、ケイパビリティ拒否、所有者の不一致、またはブール値のみを返した割り当てチェックは `Maybe.None` を保持します。`type_name()` は値型を識別します。`message()` は拒否理由を説明します。`Display`、`Debug`、`PartialEq`、および `Eq` を実装します。

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

観測された両方の値が利用可能な場合は `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)` を使用してください。`null_pointer(type_name)` および `capability_violation(capability, type_name)` は対応する診断を構築します。`Display` と `Debug` にはメッセージが含まれます。

### `RevocationError` — 4 バリアント直和型 {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

`Display`、`Debug`、`PartialEq`、および `Eq` を実装します。

---

## ケイパビリティ監査リング {#capability-audit-ring}

CBGR システムはすべてのケイパビリティ状態遷移を `CapEvent` として記録し、ロックフリーの単一生産者 / 複数消費者（SPMC）リング（`cap_audit_ring.vr`）へコミットします。オブザーバ（パニック事後ハンドラ、ランタイムモニタ、デバッガ UI）は `recent(n)` を通じて最近のイベントを読み取ります。

### `CapEventKind` — 6 バリアントタグ {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // ケイパビリティ取り消し（例: write→read）
    | Attenuate      // ケイパビリティ縮小（部分集合を保持）
    | RefIncr        // 参照カウントのインクリメント
    | RefDecr        // 参照カウントのデクリメント
    | GenBump        // 世代フィールドのインクリメント（解放パス）
    | EpochAdvance   // ラップアラウンド安全エポックのインクリメント
    ;
```

### `CapEvent` — 8 フィールドレコード {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // コミット時にリングが割り当てる; 0 = 未コミット
    ptr_id:              UInt64,    // 安定 ID としての CBGR ユーザーポインタアドレス
    generation_before:   UInt32,
    generation_after:    UInt32,    // イベントが世代を増やさない場合は同じ値
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // イベントがケイパビリティに触れない場合は同じ値
    timestamp_ns:        UInt64,    // 単調増加クロック; 非対応時は 0
};
```

最後のフィールドはエポックではなく**タイムスタンプ**です — リングはいつ遷移が発生したかを記録しており、エポックはイベントの一部ではありません。

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | `seq=0` を返す |
| `event.bumped_generation() -> Bool` | `Revoke` + `GenBump` で true |


`bumped_generation()` は差分駆動ではなく**種別駆動**です: 前後の世代値がたまたま異なるかどうかにかかわらず、種別が `Revoke` または `GenBump` である場合に限り `true` を返します。この意図ベースの意味論はドキュメントコメントの契約と一致しており、監査スイートで固定されています。

### リング API {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // 効率的な剰余計算のための 2 のべき乗

is_enabled() -> Bool
enable()                                         // べき等
disable()
count() -> UInt64                                // リセット以降に予約された最後のシーケンス
recent(n: Int) -> List<CapEvent>                 // min(n, リング充填数) で上限

// 各ライターは自身の種別が変更し得るフィールドのみを受け取り、
// コミットシーケンスを返す（リングが無効なときは 0）。
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // グローバル; ptr_id = 0

commit(event: CapEvent) -> UInt64                // ライター共通の末尾処理
```

`count()` は最後に予約されたシーケンスを返します。カウンタが読み取られた時点で、ライターがそのイベントをまだ公開中である可能性があります。記録を無効化しても、カウンタおよび既存のエントリは保持されます。

`recent(n)` は最大 256 スロットを検査し、シーケンス昇順でイベントを返します。非正の要求では空のリストを返します。リーダーはペイロードをコピーしながらスロットを取得し、占有中または上書きされたスロットをスキップします。返された各イベントは独立したスナップショットであるため、その後のコミットやテストリセットによっても既に返された内容は保持されます。

アンブレラルート `core.mem` では、プレフィックスなしのリングヘルパーが `commit_cap_event`、`recent_cap_events`、`cap_event_count`、`enable_cap_audit`、`disable_cap_audit`、および `cap_audit_is_enabled` として再エクスポートされます。

---

## 読み取り専用診断 {#read-only-diagnostics}

`core.mem.diagnostics` はイントロスペクション用のサーフェスであり、状態を変更する操作はありません。パニック事後ハンドラ、ランタイムモニタ、およびデバッガ統合によって使用されます。

### `MemHeaderView` — 割り当てヘッダのスナップショット {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // ヘッダの epoch_and_caps の下位 16 ビット
    capabilities: UInt16,   // 同じワードの上位 16 ビット
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — スタックトレースエントリ {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // シンボル解決に失敗した場合は空
    file:                Text,   // ソースマップにない場合は空
    line:                Int,    // 1 始まり; 0 = 不明
    column:              Int,    // 1 始まり; 0 = 不明
    instruction_pointer: UInt64, // 0 は「フレームなし」のセンチネル
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // シンボル未解決のフレーム
}
```

### 関数 {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

生産者側の配線（各 `cbgr_alloc` ごとにアロケータから `MemHeaderView` スナップショットを書き込むこと、VBC（Verum バイトコード）デバッグ情報からコールスタックを埋めること）は CBGR アロケータおよびインタプリタデバッガが担当します — これらは別途テストされています。

---

## 生メモリ操作 {#raw-memory-operations}

2 つのファミリーがあり、互いに互換性はありません。

`core.intrinsics.memory` — 参照を受け取り、同名の LLVM 組み込み関数へローワリングされます:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // 重複安全
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — **アドレス**を受け取り、参照ではなく生アドレスを保持するコード向けに Verum で書かれたインタプリタフォールバックを備えています:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // 重複安全
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // NUL 終端
fn strcmp(a: Int, b: Int) -> Int
```

どちらも CBGR をバイパスします。アロケータの実装、FFI 境界、または他の手段で安全性を証明できる場合にのみ使用してください。

8 バイトの生ワード操作（`ptr_read`、`ptr_write`）が `List<Int>.as_ptr()` / `as_mut_ptr()` や `Deque<Int>` の Value スロットヒープ領域からエクスポートされたポインタにアクセスする場合、ランタイムは Tier 0 と Tier 1 の両方でエクスポート済み範囲を追跡し（Verum の Value スロット表現を一貫してデコード・エンコードし、解放前に射影を取り消す）、生の `cbgr_alloc` メモリ、パックされた `List<Byte>`、または外部バッファに対する通常のマシンワード意味論は変更しません。

`core.base.memory.zero(&mut first, count)` には unsafe スコープが必要です。呼び出し側は `count` 個の連続する値を覆う排他的に書き込み可能な割り当てを提供し、ゼロバイト列が各値の有効な表現になることを保証する必要があります。`count` は非負でなければならず、合計バイト数は `Int` に収まらなければなりません。この操作はデストラクタを実行せずに以前の値を上書きします。

---

## 定数 {#constants-3}

```verum
// AllocationHeader のレイアウトとフラグ（core.mem.header）
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// AllocationFlags のビット定数
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // エポックキャッシュ再同期周期

const SSO_CAPACITY:    Int = 23;              // core.text — インライン容量
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB、
                                              // すなわち 4 KiB の OS ページ 16 枚分
```

ここでの `PAGE_SIZE` は**アロケータの**ページであり、OS のページではありません。4096 バイトのものは `core.sys.common.PAGE_SIZE`（`USize`）です。

---

## エラー {#errors}

3 つのエラー型は上でそれぞれ 1 回ずつ宣言されています: `UseAfterFreeError` と `RevocationError` は [CBGR エラー型](#cbgr-error-types)、`AllocError` は [Allocator プロトコル](#allocerror) を参照してください。

CBGR 違反が発生すると、ランタイムは次を実行します:
1. 完全な診断コンテキストを持つ `UseAfterFreeError` を構築します。
2. インストールされているパニックハンドラを呼び出します（デフォルト: スタックトレース付きでアボート）。

---

## CBGR 実行ティア {#cbgr-execution-tiers}

`core.mem` 自身のセレクタは `CbgrTier` です — 2 つではなく 4 つのバリアントがあり、`ExecutionMode` や `current_mode()` は存在しません:

```verum
type CbgrTier is
    | Interpreter    // 完全検証
    | BaselineJit
    | OptimizingJit
    | Aot            // 最小限の検証
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

ランタイムプローブは `core.intrinsics.runtime.tier` にあります:

```verum
fn is_interpreted() -> Bool    // VBC インタプリタ上でのみ true
fn get_tier() -> UInt8         // 0 = VBC、1 = JIT ベースライン、
                               // 2 = JIT 最適化、3 = AOT
```

AOT では、どちらもコンパイル時定数です。ティアが影響を与えるのは CBGR チェックの生成方法であり、実行するかどうかではありません:

- **インタプリタ**: VBC の `Deref` / `DerefMut` オペコードを介し、すべての参照外しでソフトウェアチェックを実行します — インタプリタは参照の静的な CBGR ティアにかかわらずすべての参照を検証するため、デフォルトで安全なパスとなります。
- **AOT**: 各 CBGR ティアは LLVM IR 内の異なるコードシーケンスにローワリングされます。Tier 0 参照はロード・比較・分岐パターンを出力し、エスケープ解析によって安全が証明された Tier 1 参照は直接ロード（0 ns）へと省略され、Tier 2 の `&unsafe T` 参照はチェックなしの直接ロードにコンパイルされます。

その中間に JIT ティアは存在しません。Verum プログラムはインタプリタで実行されるか、AOT コンパイルされたネイティブコードとして実行されるかのいずれかです。`CbgrTier.BaselineJit`、`CbgrTier.OptimizingJit`、および `get_tier` の `1` / `2` は選択も返却もされない予約名です — 非ゼロのティアは「JIT コンパイル済み」ではなく「コンパイル済み」として扱ってください。

---

## 関連項目 {#cross-references}

- **[Language → メモリモデル](/ja/docs/language/memory-model)** — ユーザーレベルの説明。
- **[Language → 参照](/ja/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`。
- **[Language → CBGR](/ja/docs/language/cbgr)** — 概念モデル。
- **[Architecture → CBGR 内部構造](/ja/docs/architecture/cbgr-internals)** — データ構造とアルゴリズム。
- **[intrinsics](/ja/docs/stdlib/intrinsics)** — `ptr_read`、`ptr_write`、`volatile_load/store`。
- **[sys](/ja/docs/stdlib/sys)** — セグメントアロケータ配下の OS レベルの `os_alloc` / `os_free`。
