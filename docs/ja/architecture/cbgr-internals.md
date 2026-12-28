---
sidebar_position: 5
title: CBGR 内部構造
description: "Verum ドキュメント: CBGR 内部構造。"
locale: "ja"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "f143a7102b3349dc"
slug: "/ja/docs/architecture/cbgr-internals"
---

# CBGR 内部構造 {#cbgr-internals}

このページでは、CBGR（ケイパビリティ付き世代参照）の背後にあるランタイムレイアウト、検証シーケンス、およびコンパイル時昇格解析について説明します。ユーザー向けのモデルについては、[言語 → CBGR](/ja/docs/language/cbgr) を参照してください。

## クイックスタート {#quick-start}

管理対象の共有借用（`&SlotCounter`）および可変借用（`&mut SlotCounter`）を関数境界をまたいで渡し、CBGR 参照セマンティクスを直接確認します：

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## データ構造 {#data-structures}

### AllocationHeader {#allocationheader}

CBGR で追跡されるすべてのヒープペイロードの直前に付加される 32 バイトのヘッダーで、32 バイト境界にアラインされています（x86_64 および aarch64 における **64 バイトキャッシュラインの半分**）。Tier 0 インタプリタと Tier 1 AOT ランタイムの両方がこの単一の正規レイアウトを共有しており、`core/mem/header.vr` で宣言され、`crates/verum_common/src/layout.rs` の `ALLOCATION_HEADER_*` オフセット定数によって固定されています。

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // オフセット  0 (4 B) — ペイロードのバイトサイズ（ヘッダーを除く）
    alignment: UInt16,       // オフセット  4 (2 B) — 要求されたユーザーアラインメント（≤ 4096 を検証済み）
    base_offset: UInt16,     // オフセット  6 (2 B) — ヘッダーアドレス − malloc ベース（前方スラック）
    generation: UInt32,      // オフセット  8 (4 B) — CBGR 世代カウンタ（アトミック）
    epoch_and_caps: UInt32,  // オフセット 12 (4 B) — パック値: エポック（下位 16 ビット）+ ケイパビリティ（上位 16 ビット）
    type_id: UInt32,         // オフセット 16 (4 B) — ランタイム型識別子
    flags: UInt32,           // オフセット 20 (4 B) — アロケーション状態フラグ
    ref_count: UInt32,       // オフセット 24 (4 B) — アトミック参照カウント（初期値 1）
    total: UInt32,           // オフセット 28 (4 B) — malloc の全範囲（前方スラック + 32 + ユーザーサイズ）
};
```

`generation`（オフセット 8）と `epoch_and_caps`（オフセット 12）は 8 バイト境界上で隣接しているため、`load_generation_epoch_combined()` はホットパス上で単一の 64 ビット `Acquire` アトミックロードによって両方を読み取ることができます。解放および失効時は `Release`/`AcqRel` オーダリングでヘッダーを更新するため、追加のフルフェンスなしにリーダーからの可視性が保証されます。

### ThinRef\<T\> {#thinref}

16 バイト（64 ビットレジスタ 2 つに収まります）。Tier 0（`&T`）および Tier 1（`&checked T`）におけるサイズ確定済み `T` に使用されます。Tier 2（`&unsafe T`）は 8 バイトの生ポインタにローワリングされます。

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // オフセット  0 (8 B) — ユーザーペイロードへのポインタ（ヘッダーは ptr - 32）
    generation: UInt32,      // オフセット  8 (4 B) — 期待される世代カウンタ
    epoch_and_caps: UInt32,  // オフセット 12 (4 B) — ケイパビリティ（ビット 0–15）+ エポック（ビット 16–31）
};
```

### FatRef\<T\> {#fatref}

32 バイト（64 バイトキャッシュラインの半分）。`T` がサイズ不定（スライス、`dyn` プロトコルオブジェクト）である場合、またはベースアロケーションからのバイトオフセットを保持するサブスライスビューに使用されます。

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // オフセット  0 (8 B) — ユーザーペイロードへのポインタ
    generation: UInt32,        // オフセット  8 (4 B) — 期待される世代カウンタ
    epoch_and_caps: UInt32,    // オフセット 12 (4 B) — ケイパビリティ（ビット 0–15）+ エポック（ビット 16–31）
    metadata: Int,             // オフセット 16 (8 B) — スライス長または dyn vtable ポインタ
    offset_from_base: UInt32,  // オフセット 24 (4 B) — ベースアロケーションからのバイトオフセット（サブスライス用）
    reserved: UInt32,          // オフセット 28 (4 B) — スライスストレージ形式（0 = 値スロット、1/2/4/8 = パック整数、0x84/0x88 = パック浮動小数点数）
};
```

## チェックシーケンス {#check-sequence}

ユーザーペイロードは `AllocationHeader`（`HEADER_SIZE = 32`）の 32 バイト後から始まり、`generation` はヘッダー内のオフセット `+8` に位置するため、`header.generation` は **`user_ptr - 24`**（`-32 + 8`）に配置されます。

```verum
// core/mem/header.vr に対応する概念的なファストパスチェック
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

x86_64 上では、世代チェックのファストパスは次のようにローワリングされます。

```asm
    mov    rax, [rdi]                 ; r.ptr をロード（ユーザーペイロード、AllocationHeader から 32 バイト先）
    mov    ecx, [rax - 24]            ; header.generation をロード（32 バイトヘッダー内のオフセット +8）
    cmp    ecx, [rdi + 8]             ; r.generation と比較
    jne    .uaf_handler
    ret
```

CBGR 検証のファストパスは、Tier 0 の参照外し 1 回あたり **`< 15 ns` の設計バジェット**（および AOT 実行時の Tier 1 `&checked T` と Tier 2 `&unsafe T` における `0 ns` のチェックオーバーヘッド）を目標としています。

## アロケータ {#allocator}

標準ライブラリのメモリ層（`core/mem/segment.vr`、`core/mem/size_class.vr`、`core/mem/allocator.vr`）は、Mimalloc スタイルのセグメント化ヒープ設計に従っています。

- **セグメント**（`MemSegment`）：64 KiB スライスに分割され、遅延コミットされる 32 MiB 仮想メモリ領域。
- **ページ**：セグメント内の 64 KiB スラブページ。各ページは単一のサイズクラスを提供します。
- **サイズクラス**（`core/mem/size_class.vr`）：8 バイトから 5 MiB まで約 12.5% 間隔で配置された 73 個のビン（`BIN_COUNT = 73`）。ビン 73 は巨大な直接アロケーションを処理します。
- **スレッドごとのローカルヒープ**（`AllocatorLocalHeap`）：ロックフリーのファストパスアロケーションおよびリモート解放のドレイン用スレッドローカルキャッシュ。

オブジェクトの解放手順：
1. `header.generation` をアトミックに失効させます（インクリメントし、ラップアラウンドはエポック進行により処理）。
2. `core/mem/hazard.vr` を通じてリタイアを協調させます。
   - `Heap<T>.drop` はファストパス述語 `hazard_domain_active()`（`TABLE != 0`）を確認します。どのスレッドもハザードポインタを公開していない場合は `@intrinsic("heap_slot_drop", self.ptr)` と `cbgr_dealloc` を直接実行し、ドメインが有効な場合は `retire_cbgr_with_drop(ptr, drop_fn)` へ委譲して世代を先に失効させ（`cbgr_invalidate`、`SeqCst`）、いずれかの有効な `HazardGuard` / `ThinRefGuard<T>` が `ptr` を保護している間はペイロードの破棄と物理的解放の双方を遅延させます。
   - `cbgr_dealloc` は `retire_cbgr_raw(ptr)` を経由し、ハザードドメインが非活性であれば `cbgr_deallocate` へ直接進み、そうでなければ世代を失効させて（`cbgr_invalidate`）`ptr` がハザード保護されている間は物理的解放を遅延させます。
   - `ptr` が保護されている間に OOM で `RetiredNode` の確保に失敗した場合、`retire_cbgr_raw` と `retire_cbgr_with_drop` のいずれも `Drop` からアンワインドしたり保護中のブロックを解放したりせず、アロケーションを失効・リーク状態に保ちます。

プロセス全体のハザードドメイン（`GLOBAL_HAZARD_DOMAIN` / `HazardDomain`）は、キャッシュライン境界にアラインされた最大 `MAX_THREADS = 256` 個のスレッド行（各行に `HAZARD_POINTERS_PER_THREAD = 8` 個のアトミックポインタスロット）と、`RETIRED_THRESHOLD = 64` ごと（または `force_reclaim_all()` や `cleanup_thread_hazards()` による明示要求時）にバッチスキャンされるロックフリーのリタイアリストを保持します。リーダーは `acquire_hazard` を通じて CBGR アロケーションを明示的に公開し、そのソースを再チェックして、最終アクセスまで `affine` 型の `HazardGuard`（`ptr`、`is_protecting`、`release`、`release_in_place`、`Drop`）を保持できます。共有公開からアロケーションを取り除く所有者はそれを `retire_hazard(ptr, size)` に渡します。ガード付きリーダーとリタイアを行う所有者の双方がこのプロトコルに参加する必要があります。

`ThinRef<T>.try_deref` および `deref_thin` による検証付き参照外しは、AOT を含むすべての実行ティアで完全な世代・エポック検証を実行する前に `SeqCst` ハザードポインタを公開し、スコープ付きの `affine` 型 `ThinRefGuard<T>`（`Deref<Target = T>`、`as_ref`、`as_ptr`、`release`、`Drop`）を返します。`ThinRefGuard<T>` のドロップ時に `HazardGuard.release_in_place()` が呼ばれ、ハザードスロットをクリア（`SeqCst`）したうえで `RETIRED_COUNT != 0` の場合に `force_reclaim_all()` を実行するため、最後の保護ガードが解放された時点で遅延されていたペイロード破棄と物理的解放が決定論的に回収され、派生した借用はガードのスコープへ静的に束縛されます。

## 世代のラップアラウンド {#generation-wraparound}

世代は 32 ビット（`GEN_INITIAL = 1` から `GEN_MAX = 0xFFFF_FFFE` まで。`0` は `GEN_UNALLOCATED` 用に予約）であり、同一スロットでの約 42.9 億回の割り当て後にラップアラウンドする可能性があります。

**解決策**：16 ビットエポック（`UInt16`）を `AllocationHeader.epoch_and_caps`（オフセット 12）の下位 16 ビットに格納し、`ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps` の上位 16 ビットにミラーリングします。`AllocationHeader.increment_generation` が `GEN_MAX` に到達すると、次の処理を行います。

1. `epoch_and_caps` 上の CAS ループによって 16 ビットエポックをアトミックにインクリメントします（上位 16 ビットのケイパビリティマスクは保持し、暗黙のラップアラウンドによる ABA エイリアシングの発生を防ぐため、`0xFFFF` での `UInt16` オーバーフロー時にはパニックします）。
2. CAS によって `generation` を `GEN_INITIAL` にリセットします。
3. グローバルエポックマネージャ（`core/mem/epoch.vr` の `core.mem.epoch.notify_generation_wraparound`）に通知します。

32 ビットの世代カウンタが再び同じ値に到達したとしても、前のエポックを保持している古い参照は、次回の参照外し時に検証に失敗します。

## ケイパビリティビット {#capability-bits}

16 ビット `capabilities` フィールド（`AllocationHeader.epoch_and_caps` の上位 16 ビット、`ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps` の下位 16 ビット）の下位 8 ビットは、単調に減衰するメモリケイパビリティ集合（`core/mem/capability.vr` の `MemCapability`）をエンコードします。

| ビット | 名前 | 意味 |
|-----|------|---------|
| 0 | `CAP_READ` | 読み取り許可（生存している参照では常にセットされる） |
| 1 | `CAP_WRITE` | 書き込み許可 |
| 2 | `CAP_EXECUTE` | 対象が呼び出し可能（関数ポインタ） |
| 3 | `CAP_DELEGATE` | 参照からサブ参照を作成可能 |
| 4 | `CAP_REVOKE` | 保持者が発行済みのコピーを失効させることが可能 |
| 5 | `CAP_BORROWED` | 所有者ではなく借用であることを示す |
| 6 | `CAP_MUTABLE` | `&mut` セマンティクス（排他的アクセス） |
| 7 | `CAP_NO_ESCAPE` | 最適化ヒント：関数外へエスケープ不可 |

**単調減衰（Monotonic attenuation）**：参照が引き渡されるにつれて、ケイパビリティは *削除* のみ可能です — `Database.readonly()` 変換は一度 `CAP_WRITE` をクリアし、その結果が再びそのビットを獲得することはありません。コンパイラはすべての変換ポイントでこれを強制し、ランタイムヘッダーの減衰（`AllocationHeader.attenuate_capabilities`）はアトミックな `fetch_and` マスクを適用するため、並行スレッドが削除されたビットを復元することはできません。

書き込みガード付きディスパッチは必要なビットをチェックします。

```verum
assert(has_capability(caps, CAP_WRITE));
```

このチェックは単一のビット単位 AND と条件分岐にローワリングされます。

## コンパイル時解析スイート {#compile-time-analysis-suite}

コンパイラがデフォルトの Tier 0 `&T` の代わりに `&checked T` を発行できるようにするティア決定は、`verum_cbgr` 内の一連の解析群から得られます。

| モジュール | 役割 |
|--------|------|
| `tier_analysis.rs`          | 統合 API — 以下の結果を合成して参照ごとのティア決定を行う |
| `escape_analysis.rs`        | 前方向データフロー解析。4 つの状態：`NoEscape`、`MayEscape`、`Escapes`、`Unknown` |
| `escape_categories.rs`      | SBGL 決定のために来歴データで `Escapes` を精緻化する |
| `ownership_analysis.rs`     | 参照ごとのムーブ／借用／消費を追跡する |
| `concurrency_analysis.rs`   | `Send`/`Sync` に駆動されるデータ競合検出 |
| `lifetime_analysis.rs`      | 古典的な借用チェック |
| `nll_analysis.rs`           | 非レキシカルライフタイム（きめ細かなリージョン推論） |
| `polonius_analysis.rs`      | 困難なケース向けの Polonius スタイルのオリジン追跡 |
| `dominance_analysis.rs`     | 支配木ベースの昇格 |
| `points_to_analysis.rs`     | Andersen スタイルのポインツツーグラフ |
| `smt_alias_verification.rs` | 他の解析で結論が出ない場合の SMT バックエンドによるエイリアス証明 |

パイプラインは各解析を通じて参照を走査し、`RefId` ごとの決定とオプティマイザのティア分布レポートに使用される統計情報を記録した `TierAnalysisResult` を生成します。

### 昇格ルール {#promotion-rule}

`NoEscape` と分類された参照のみが SBGL（スタックベースの世代なし）昇格の対象となります。`MayEscape` および `Escapes` は Tier 0 に留まります。純粋に構文的な解析で結論が出ない場合、`smt_alias_verification.rs` は 2 つの参照がエイリアスになり得るかを SMT ソルバに問い合わせ、非エイリアス証明が得られない限りすべて Tier 0 にフォールバックします。

## レイテンシバジェット {#latency-budgets}

CBGR は、厳格なユーザー向けレイテンシおよびメモリバジェットを軸に設計されています。

| 操作 | 設計バジェット | 備考 |
|-----------|---------------|-------|
| Tier 0 `&T` 参照外しチェック | `< 15 ns` | `[ptr - 24]` の `header.generation` に対する単一のロード・比較・分岐（または `generation` + `epoch_and_caps` の統合 64 ビットロード）。 |
| Tier 1 `&checked T` 参照外し | `0 ns` チェックオーバーヘッド | コンパイル時のエスケープ／支配解析による昇格後の直接ロード。 |
| Tier 2 `&unsafe T` 参照外し | `0 ns` チェックオーバーヘッド | `unsafe` 内の生 8 バイトポインタロード。 |
| メモリオーバーヘッド | `< 5%` 目標 | 32 バイト `AllocationHeader`（キャッシュラインの半分）+ 16 バイト `ThinRef<T>`。 |
| 割り当て／解放ファストパス | スレッドごとにロックフリー | 解放時のアトミックな `generation` インクリメントを伴う `AllocatorLocalHeap` 64 KiB ページから提供。 |

## VBC ティアオペコード {#vbc-tier-opcodes}

各ティアは個別の VBC（Verum バイトコード）命令であるため、ティアの決定はバイトコードのレベルまで一貫して可視化されます — Tier 0 インタプリタと Tier 1 AOT ローワリングパイプラインの両方が同じオペコードを読み取ります。

| オペコード | ニーモニック | 意味 |
|--------|----------|---------|
| 0x70 | `Ref`           | Tier 0 不変借用 |
| 0x71 | `RefMut`        | Tier 0 可変借用 |
| 0x72 | `Deref`         | CBGR 検証付きの参照外し |
| 0x73 | `DerefMut`      | 検証付きの可変参照外し |
| 0x74 | `ChkRef`        | 明示的な検証チェック（ガード） |
| 0x75 | `RefChecked`    | Tier 1 — コンパイラにより安全性証明済み、AOT ではチェックオーバーヘッド 0 ns |
| 0x76 | `RefUnsafe`     | Tier 2 — unsafe、AOT ではチェックオーバーヘッド 0 ns |
| 0x77 | `DropRef`       | 参照のドロップ（管理処理のみ） |
| 0x7A | `RefLocal`      | 型付きスタックローカルスカラー参照（AOT では alloca アドレス） |
| 0x7B | `RefObj`        | 型付きヒープオブジェクト参照（AOT ではポインタパススルー） |
| 0x7C | `RefCheckedMut` | Tier 1 可変参照 |
| 0x7D | `RefUnsafeMut`  | Tier 2 可変参照 |

### 実行モードごとのティアの振る舞い {#tier-behaviour-across-execution-modes}

| モード                | Tier 0 参照外し | Tier 1 参照外し | Tier 2 参照外し |
|---------------------|--------------|--------------|--------------|
| Tier 0 インタプリタ  | フルチェック  | フルチェック（安全性優先） | フルチェック（安全性優先） |
| Tier 1 AOT (LLVM, debug)   | フルチェック  | 直接ロード | 直接ロード |
| Tier 1 AOT (LLVM, release) | フルチェック（エスケープ解析により安全と証明された箇所では省略） | 直接ロード | 直接ロード |

インタプリタはデフォルトで安全性を保証する実行系であるため、ティアに関わらず *すべて* の参照外しを意図的に検証します。Tier 1 および Tier 2 は、チェックが静的に証明されて除去される Tier 1 LLVM AOT において 0 ns のチェック省略の恩恵をもたらします。本番実行ではこれら 2 つのティア（Tier 0 VBC インタプリタと Tier 1 LLVM AOT、さらに GPU カーネル向けの MLIR AOT）を使用します。`verum_compiler` および `verum_codegen::mlir::jit` に存在する実験的な JIT エントリポイントは、本番ティアとしてではなくインタラクティブな開発用として位置づけられています。

### MLIR ローワリング {#mlir-lowering}

`verum` MLIR ダイアレクトは VBC CBGR 操作（`crates/verum_codegen/src/mlir/dialect/cbgr.rs`）を反映しています：

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

LLVM ローワリング（`crates/verum_codegen/src/llvm/vbc_lowering.rs`）では、各 `verum_vbc::types::CbgrTier` が対応する `RefTier` へマップされます：

- `CbgrTier::Tier0`（`RefTier::Tier0`）— 管理対象参照。`core/mem` ヘッダー契約に対する完全な検証を発行します。
- `CbgrTier::Tier1`（`RefTier::Tier1`）— コンパイラにより証明された `&checked T`。世代チェックなしの直接ロードへローワリングします。
- `CbgrTier::Tier2`（`RefTier::Tier2`）— プログラマにより証明された `&unsafe T`。チェックなしの生ロードへローワリングします。

## スレッドと並行性 {#threads-and-concurrency}

CBGR はファストパス上でロックフリーとなるように設計されています。

- スレッドごとのローカルヒープにより競合を回避します。
- 世代はアトミックロードです（x86_64 TSO 上ではフェンス不要）。
- ハザードポインタ（`core/mem/hazard.vr`）により、並行リーダーを時期尚早な回収から保護します。

弱順序アーキテクチャ（aarch64）では、参照外し時の `Acquire` オーダリングと、解放および失効時の `Release`/`AcqRel` オーダリングによって、スレッド間の必要な可視性を提供します。

## 解析設定ノブ {#analysis-configuration-knobs}

CBGR はすべての静的解析パスにわたって統一された設定サーフェスを提供します。**以下に挙げるすべてのゲートはコンシューマコードによって尊重され**、対応するアナライザモジュール内のユニットテストによって固定されています — ユーザー向けの契約は「フィールドを設定すれば、その違いを観測できる」というものです。

各設定は統一された構造を共有しています。

* 各 `*Config` は本番環境に適したデフォルト値を持ちます。
* 同じ設定に複数のスタンス（積極的 vs 保守的 vs 無効）がある場合、ファクトリコンストラクタがそれらを公開します。
* 結果構造体が存在する場合、診断ビルダーがアナライザの内部状態を再読み込みしなくて済むよう、`*()` アクセサを通じて設定のブール値をミラーリングします。
* `min_confidence` 形式のしきい値フィールドは、すべての警告クラスを一律にフィルタリングします（検出器ごとに 1 つのフィルタパスを一元適用）。
* デフォルト値が `0` の `max_*` 上限フィールドは「無制限」を意味します。正の値を指定すると、切り捨てられた末尾のエントリを見逃す可能性と引き換えに解析コストに上限を設けます（アナライザのソース内にインラインで文書化されています）。

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| フィールド                  | デフォルト | 制御対象                                          |
|------------------------|---------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`  | フェーズ 1（参照ごとのライフタイム生成）。`false` の場合、アナライザはフェーズ 1 を完全にスキップし、後続フェーズには空の `ref_lifetimes` マップが渡されます。上流 IR からライフタイム ID をインポートする組み込み側で使用されます。 |
| `check_outlives`       | `true`  | フェーズ 4（制約解消）。`false` の場合でも制約ベクタは出力されますが（独自のソルバを駆動する呼び出し元がそれを消費します）、`violations` は空のままとなり、`stats.constraints_solved == 0` となります。 |
| `detailed_diagnostics` | `true`  | `LifetimeAnalysisResult.detailed_diagnostics()` 経由で公開されます。診断ビルダーはこれを参照し、詳細な出力（スパン／リージョン／チェーン詳細）と簡潔な出力（1 行サマリ）のいずれかをレンダリングします。 |
| `max_iterations`       | `1000`  | 生存性（liveness）不動点ループの上限。病的な CFG により解析時間が無制限に増大するのを防ぎます。 |

### `NllConfig` {#nllconfig}

| フィールド                  | デフォルト | 制御対象                                          |
|------------------------|---------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`  | `NllAnalysisResult.two_phase_borrows_enabled()` 経由で公開されます。診断ビルダーが単一フェーズ借用の拒否を説明する際にこれを参照します — `false` の場合は修正案として二相借用の有効化を提案でき、`true` の場合はその拒否が構造的なものであることを示します。 |
| `polonius_mode`        | `false` | `NllAnalysisResult.polonius_mode()` 経由で公開されます。下流の Polonius オリジン追跡処理向けに結果へタグ付けします。 |
| `max_iterations`       | `1000`  | 生存性不動点ループと制約ソルバ不動点ループの双方に対する上限。 |
| `detailed_diagnostics` | `true`  | 詳細 vs 簡潔なレンダリングのために `NllAnalysisResult.detailed_diagnostics()` 経由で公開されます。 |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| フィールド                | デフォルト         | 制御対象                                       |
|----------------------|-----------------|-----------------------------------------------------|
| `track_stack`        | `false`         | `false` の場合、`AllocationKind::Stack` アロケーションは解析から除外されます（スタックのライフタイムは構造的であり、ヒープ型ではないため）。 |
| `track_temporaries`  | `false`         | `AllocationKind::Temporary`（式の結果アロケーション）に対する `track_stack` と同様の制御。追跡が必要な組み込み側がオプトインします。 |
| `detect_leaks`       | `true`          | リーク検出パス。`false` の場合、解析状態に関わらずリーク警告リストは空になります。 |
| `min_confidence`     | `0.5`           | `confidence` がこのしきい値を下回るすべての警告クラス（二重解放、use-after-free、リーク）をフィルタリングします。 |
| `max_blocks`         | `0`（無制限） | `extract_allocation_sites` における CFG ブロック走査に上限を設けます。トレードオフ：切り捨てられた末尾のアロケーションを見逃す可能性と引き換えに解析コストを制限します。 |

### `PoloniusConfig` {#poloniusconfig}

| フィールド                  | デフォルト | 制御対象                                          |
|------------------------|---------|--------------------------------------------------------|
| `max_iterations`       | `1000`  | `compute_output_facts` における Datalog スタイル不動点ループの上限。 |
| `location_sensitive`   | `true`  | `PoloniusAnalysisResult.is_location_sensitive()` 経由で公開されます。診断ビルダーが借用拒否を説明する際にこれを参照します — `false` の場合は修正案として位置感応解析の有効化を提案でき、`true` の場合はその拒否が構造的なものであることを示します。 |
| `check_moves`          | `true`  | `PoloniusAnalysisResult.check_moves_enabled()` 経由で公開されます。アナライザを `MoveTracker` 統合でラップする下流コンシューマは、トラッカーを参照する前にこのフラグを確認します — `false` の場合、ムーブエラークラスが診断サーフェスから抑制されます。 |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| フィールド                    | デフォルト | 制御対象                                          |
|--------------------------|---------|--------------------------------------------------------|
| `enable_interprocedural` | `true`  | 関数間エスケープ解析。無効にすると関数ごとの保守的な結果にフォールバックします。 |
| `max_iterations`         | `100`   | 手続き間不動点ループの上限。 |

### `AbstractionConfig`（パス感応述語抽象化） {#abstractionconfig-path-sensitive-predicate-abstraction}

| フィールド                  | デフォルト | 制御対象                                          |
|------------------------|---------|--------------------------------------------------------|
| `max_abstraction_level`| `4`     | `abstract_predicate` によって要求される抽象化レベルに上限を設けます。高いほどより積極的（精度は低い）になります。 |
| `path_threshold`       | `50`    | パス数がこの値を下回る場合、`merge_similar_paths` は処理をスキップします。 |
| `use_z3_equivalence`    | `true`  | `check_equivalence_z3` を制御します。`false` の場合、このメソッドは SMT レイヤーを呼び出さずに保守的な「等価性が証明できない」という回答を返します（統計カウンタは引き続きインクリメントされます）。`z3_equivalence_enabled()` 経由で公開されます。 |
| `use_subsumption`      | `true`  | `check_subsumption_z3` を対称的に制御します。`subsumption_enabled()` 経由で公開されます。 |
| `use_widening`         | `true`  | `abstract_level3` のマスタースイッチ。`false` の場合、レベル 3 はレベル 2（ワイドニングなし）にフォールバックし、深くネストされたループでの収束が遅くなる代わりに精度を維持します。`widening_enabled()` 経由で公開されます。 |
| `widening_threshold`   | `3`     | ワイドニング有効時：同一の述語ハッシュに対するこの回数の反復後にワイドニングを行います。 |
| `max_cache_size`       | `10000` | 長時間実行時のメモリ増大を制限するため、抽象化／等価性／包摂キャッシュに上限を設けます。 |
| `incremental_merging`  | `true`  | `incremental_merging_enabled()` 経由で公開されます。パスリストを生成する外部列挙器はこれを参照し、パスが生成されるたびにマージャへ畳み込む（インクリメンタル）か、全リストを蓄積して最後に一度にマージするかを決定します。 |

### `PromotionConfig` {#promotionconfig}

| フィールド                  | デフォルト | 制御対象                                          |
|------------------------|---------|--------------------------------------------------------|
| `enable_promotion`     | `true`  | マスタースイッチ。`false` の場合、解析結果に関わらずすべての参照が `KeepManagedConservative` にフォールバックします。 |
| `extra_conservative`   | `false` | async/await 境界越え＋例外パスの安全性チェックを昇格判定に追加します。`aggressive()` でクリアされ、`conservative()` でセットされます。 |
| `allow_heap_promotion` | `false` | `false`（デフォルト）の場合、`is_stack_allocated == false` の参照は、支配解析＋エスケープ解析が承認しても `KeepManagedConservative` にフォールバックします。安全なデフォルトです — ヒープをルートとする昇格には、アナライザがその参照に対して生成していない追加の生存性解析が必要です。`PromotionConfig::aggressive()` はこれを `true` に切り替えます。 |
| `confidence_threshold` | `0.95`  | 昇格設定に記録される情報提供用の信頼度しきい値。 |

簡易コンストラクタ：

| コンストラクタ      | 効果 |
|------------------|--------|
| `default()`      | 安全なヒープデフォルト（ヒープ昇格なし）で有効化。 |
| `aggressive()`   | 有効化、ヒープ昇格を許可、信頼度しきい値を緩和（0.80）。 |
| `conservative()` | `extra_conservative` をセットし、厳格な信頼度しきい値（0.99）で有効化。 |
| `disabled()`     | マスタースイッチオフ — すべての参照が管理対象のままとどまる。 |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| フィールド                | デフォルト         | 制御対象                                         |
|----------------------|-----------------|-------------------------------------------------------|
| `detect_data_races`  | `true`          | 競合検出パス。`false` の場合、空のデータ競合警告リストを返します。 |
| `detect_deadlocks`   | `true`          | ロックサイクル検出。`false` の場合、空のデッドロック警告リストを返します。 |
| `check_thread_safety`| `true`          | Send/Sync サーフェススキャン。 |
| `min_confidence`     | `0.5`           | `confidence` がしきい値を下回るすべての警告をフィルタリングします。 |
| `max_accesses`       | `0`（無制限） | アナライザのメモリアクセスリストに上限を設けます。上限に達すると `extract_accesses` は早期リターンします。 |

### `EnhancedContextConfig`（コンテキスト感応解析） {#enhancedcontextconfig-context-sensitive-analysis}

| フィールド             | デフォルト | 制御対象                                       |
|-------------------|---------|-----------------------------------------------------|
| `flow_sensitive`  | `false` | `ContextSensitiveAnalyzer.flow_sensitive_enabled()` 経由で公開されます。フローごとの状態を維持する下流解析は、フロー状態マップを組み込むかスキップするかを決定するためにこれを参照します。 |
| `adaptive_depth`  | `false` | `true` の場合、`with_config` は `AdaptiveDepthPolicy::new(default_depth, max_depth)` を組み込み、依存スロットが機能するようにします。`adaptive_depth_enabled()` 経由で公開されます。 |
| `compression`     | `false` | `true` の場合、カスタムコンプレッサが設定されていなければ `with_config` は新しい `ContextCompressor` を組み込みます。既存のカスタムコンプレッサは保持されます。`compression_enabled()` 経由で公開されます。 |
| `default_depth`   | `3`     | `adaptive_depth == false` のときに使用されるデフォルトの解析深度。`default_depth()` 経由で公開されます。 |
| `max_depth`       | `10`    | コンテキスト深度の厳密な上限（安全性チェック）。`max_depth()` 経由で公開されます。 |

簡易コンストラクタ `EnhancedContextConfig::all_enabled()` は 3 つのブール値を `true` に切り替え、深度のデフォルト（`3` / `10`）を保持します。新規の `ContextSensitiveAnalyzer::new()` に対して `with_config(EnhancedContextConfig::all_enabled())` を呼び出すと、`with_all_enhancements()` コンストラクタと実質的に同じ構成（`depth_policy` ＋ コンプレッサが自動組み込み）が生成されます。

### `ParallelConfig`（コンテキスト感応並列解析） {#parallelconfig-context-sensitive-parallel-analysis}

| フィールド            | デフォルト | 制御対象                                          |
|------------------|---------|--------------------------------------------------------|
| `threshold`      | `10`    | `should_parallelize` は入力サイズがこの値に達したときのみ `true` を返します。しきい値未満では、`analyze_parallel` は逐次実行されます。 |
| `max_threads`    | `0` (rayon デフォルト) | `> 0` の場合、`analyze_parallel` はその呼び出しの間だけワーカー数をその値に制限した専用の `rayon::ThreadPool` を組み込みます。プール構築に失敗した場合はグローバルプールにフォールバックします。 |
| `work_stealing`  | `true`  | 文書化されたスタンス。Rayon の基盤スケジューラは常にワークスティーリングであり、宣言されたスタンスを公開する診断向けにアクセサ `work_stealing_enabled()` が存在します。 |

### `ValueTrackingConfig`（エスケープ精緻化のための具体値追跡） {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| フィールド                          | デフォルト | 制御対象                                      |
|--------------------------------|---------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`  | `propagate_constant` での具体値書き込み、`propagate_binop` 内の定数ファストパス、および `propagate_phi` 内の具体値へのマージパス。`false` の場合、具体状態は記録されず、下流の定数畳み込みには何も渡されません。 |
| `enable_range_analysis`        | `true`  | `propagate_binop` 内の範囲精緻化分岐。`false` の場合、範囲計算は完全にスキップされます。 |
| `enable_symbolic_execution`    | `true`  | `propagate_constant`、`propagate_binop`、および `propagate_phi` におけるシンボリックミラー書き込み。`false` の場合、`SymbolicValue` は構築されません。 |
| `max_iterations`               | `100`   | `track_concrete_values_with_config` におけるワークリスト反復上限。病的な CFG での解析コストを制限し、超過するとその時点で記録されているブロック状態のまま伝播を停止します（ベストエフォートの部分結果）。 |

3 つのドメインゲートは独立しています — 定数追跡をオプトアウトしてもシンボリック追跡と範囲追跡はアクティブなまま維持される（逆も同様）ため、呼び出し元は解析ごとの正確なコスト／精度プロファイルを構築できます。この設定は `ValuePropagator` を構築する際、または拡張エスケープアナライザを駆動する際に渡され、両者とも同じ `ValueTrackingConfig` 構造を尊重し、ワークリスト全体にゲートを一様に伝播させます。

### `DiagnosticsConfig` {#diagnosticsconfig}

| フィールド                  | デフォルト     | 制御対象                                       |
|------------------------|-------------|-----------------------------------------------------|
| `file_name`            | `<source>`  | レンダリングされる診断で使用されるスパンのソースファイル名。 |
| `include_tier_reasons` | `true`      | Tier 0 となった理由（エスケープ種別、支配状態など）を注記として添付します。 |
| `confidence_threshold` | `0.7`       | 信頼度がしきい値を下回る警告を抑制します。 |
| `include_help`         | `true`      | 正規の修正候補（fix-it）サジェストを添付します。 |
| `include_doc_urls`     | `true`      | `verum-lang.org/errors/<code>` の URL を添付します。 |

### 結合テスト（有効性の証明） {#wire-up-tests-proof-of-effect}

上記のすべてのゲートには、そのフィールドの文書化された効果を検証する対応ユニットテストがアナライザモジュール内に存在します。

| モジュール                 | 結合テスト                                                    |
|------------------------|------------------------------------------------------------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result`（3 つのブール値に関する 8 セルの真理値表） |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result`（2 つのブール値に関する 4 セルの真理値表） |
| `predicate_abstraction`| `config_accessors_mirror_construction_values`（4 つのブール値に関する 16 セルの真理値表、`tests/predicate_abstraction_integration_tests.rs` 内） |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive`                     |

インベントリをローカルで実行するには次を使用します。

```bash
cargo test -p verum_cbgr --lib analysis
```

## 関連項目 {#see-also}

- **[標準ライブラリ → mem](/ja/docs/stdlib/mem)** — ユーザー向け API。
- **[言語 → CBGR](/ja/docs/language/cbgr)** — プログラマ向けモデル。
- **[ランタイムティア](/ja/docs/architecture/runtime-tiers)** — インタプリタ／AOT における CBGR。
