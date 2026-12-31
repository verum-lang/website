---
sidebar_position: 3
title: core.diagnostics
description: "読み取り専用のランタイムイントロスペクション統合モジュール — PanicReport、CBGR（ケイパビリティ付き世代参照）割り当てビュー、ケイパビリティ監査リング、コールフレーム、および非同期タスクスナップショット。"
status: partial
status_detail: "core-tests/diagnostics は PanicReport、Location の合成、およびパニックコンテキストのフォーマットに対する部分的なインタプリタカバレッジを持ちます。非同期の TaskInfo および MemHeaderView ランタイムビルダーは引き続き追跡対象です。"
locale: "ja"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/ja/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` は、ユーザー向けの Verum 可観測性統合モジュール（Ring 4、`language-services`、`core/diagnostics.vr` で定義）です。3 つの下位レイヤーが提供する読み取り専用イントロスペクション機能を 1 つの安定したインポートターゲットへと統合し、さらに複数レイヤーのパニックダンプを組み立てるための `PanicReport` を追加します。

| ソースモジュール | リング | `core.diagnostics` による再エクスポート対象 |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, `record_*` ヘルパー、リングのコミット／クエリ／切り替え関数 |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

内部レイアウトの変更からアプリケーションおよびパニックフックのコードを保護するため、各レイヤーのローカルモジュールに直接アクセスせず `core.diagnostics` からマウントしてください。

## 設計上の保証 {#design-guarantees}

- **読み取り専用のスナップショット。** すべての診断型は値渡しのメタデータスナップショットです。可変のランタイム状態、生のタスク継続、Future、あるいは CBGR（ケイパビリティ付き世代参照）や非同期キャンセルを迂回しうる `&unsafe T` ペイロードポインタはいずれも公開しません。
- **スレッド間での安全性。** スナップショット値にはパニック発生時のスタックや稼働中のエグゼキュータフレームへの借用参照が含まれないため、レポートをスレッド境界を越えて受け渡し、安全にログへシリアライズできます。
- **オプトイン方式のランタイムコスト。** 参照されない場合、再エクスポートによるコストはゼロです。また、ケイパビリティ監査リングはアトミックゲート（`enable_cap_audit` / `disable_cap_audit`）の背後で無効状態で開始されるため、CBGR ホットパスは 15 ns 未満の検証バジェットを維持します。

## 診断プリミティブの選択 {#choosing-a-diagnostic-primitive}

| 用途 | プリミティブ | 注記 |
| --- | --- | --- |
| スレッド、タスク、および CBGR コンテキストを組み合わせたパニック発生箇所ダンプの組み立て | `PanicReport`（`PanicReport.from_info`、`format_panic_context`） | OOM 経路にはコンパクトな 1 行の `Display`、クラッシュログには複数セクションのダンプを使用 |
| CBGR 割り当てヘッダや生存割り当て数の検査 | `MemHeaderView`、`header_view_of`、`live_allocations`、`live_allocation_count` | `&unsafe` ペイロードポインタを公開しない読み取り専用の値渡しスナップショット |
| CBGR ケイパビリティ検証のオンデマンド監査 | `CapEvent`、`CapEventKind`、`enable_cap_audit` / `disable_cap_audit` | 15 ns 未満のホットパスに影響しないよう、アトミックゲートの背後でデフォルト無効 |
| 最内フレームからのコールフレームの取得 | `CallFrame`、`current_call_stack(skip)` | パニックフックのフレームをスキップするには `1`、キャプチャ地点から開始するには `0` を渡す |
| 非同期エグゼキュータのタスクメタデータのスナップショット取得 | `TaskInfo`、`TaskLifecycleState` | 稼働中の継続を借用しないスレッド間で安全なメタデータスナップショット |
| 継続的な本番カウンタ、ヒストグラム、または分散スパン | [`core.metrics`](/ja/docs/stdlib/metrics) / [`core.tracing`](/ja/docs/stdlib/tracing) | クラッシュ時の診断スナップショットではなく、運用テレメトリモジュールを使用 |

## クイックスタート {#quick-start}

`PanicInfo` から `PanicReport` を構築し、利用可能なスレッド、タスク、CBGR、またはコールスタックのコンテキストを重ねて、コンパクトな 1 行ログエントリ（`Display`）または複数セクションのダンプ（`format_panic_context`）としてフォーマットします。

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Display による 1 行サマリー:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // インデント付き複数セクションダンプ:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` は、パニック発生箇所のダンプを構成する統合モジュールの合成レコードです。必須フィールドは `info` のみであり、その他の各フィールドはパニック発生箇所で存在する場合としない場合があるコンテキスト（同期コード、エグゼキュータタスク、CBGR ポインタ違反など）を反映します。

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| フィールド | 意味 |
| --- | --- |
| `info` | 常に存在します。パニックメッセージおよび任意のソース位置 `Location`。 |
| `task` | タスク診断が利用可能なエグゼキュータ駆動タスク内でパニックが発生した場合の非同期タスクスナップショット。 |
| `header` | ポインタ操作（解放後使用やケイパビリティ違反）がパニックを引き起こし、`AllocationHeader` へアクセスできた場合の CBGR 割り当てスナップショット。 |
| `call_stack` | 最内フレームからの順序（`current_call_stack` と一致）のコールフレーム列。フレーム走査が利用不可またはスキップされた場合は空になります。 |
| `thread_name` | 設定されている場合の OS スレッドラベル。空の `Text` は無名として扱われます。 |

### コンストラクタ、ビルダー、および述語 {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)` は、`task` と `header` が `Maybe.None`、`call_stack` が空、`thread_name` が空の最小レポートを作成します（`has_*()` はすべて `false` を返します）。
- `with_thread_name("")` を指定した場合、`has_thread_name()` は引き続き `false` を返します。
- `with_call_stack(current_call_stack(1))` はパニックフック自身のフレームをスキップします。キャプチャ呼び出し地点から開始するには `0` を渡してください。

### フォーマットプロトコル {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** は `PanicReport at panic site:` で始まる複数セクションのダンプを描画し、`panic`、`at`（`info.location()` が `Some` の場合）、`thread`、`task`（`TaskInfo.format_panic_context` 経由）、`header`（`MemHeaderView.format_panic_context` 経由）、`call stack`（`#0`、`#1`、…）の順に 2 スペースインデントで出力します。所有権を持つ `Text` を構築するため、OOM 経路のパニックハンドラでは `Display` または個別のコンポーネントフォーマッタを優先してください。
- **`Display`** はログに適した 1 行形式 `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]` を出力し、存在しない任意セグメントは省略します。
- **`Debug`** は存在する各コンポーネントの `Debug` 実装に委譲して、複数行の構造化ダンプを出力します。

## パニック識別情報（`PanicInfo` および `Location`） {#panic-identity-panicinfo-and-location}

`core.base.panic` からの再エクスポートです。

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| 型 / メソッド | シグネチャ / 動作 |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | `file:line:column` 形式でフォーマットします。 |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | `PanicInfo { message: ..., at file:line:column }` 形式でフォーマットします（`location` が `Maybe.None` の場合、`at` は省略されます）。 |

## CBGR 割り当てイントロスペクション（`MemHeaderView`） {#cbgr-allocation-introspection-memheaderview}

`core.mem.diagnostics` から再エクスポートされる `MemHeaderView` は、ユーザーデータへの生ポインタを公開することなく、32 バイトの CBGR `AllocationHeader` の一貫した Acquire 順序スナップショットを取得します。

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| 項目 | シグネチャ / 動作 |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — Acquire 高速パスで `generation`/`epoch` を読み込み、ケイパビリティ、レイアウトフィールド、フラグ、参照カウントのスナップショットを取得します。 |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — CBGR 管理下のユーザーポインタから `HEADER_SIZE`（32 バイト）分だけ手前へ戻ります。 |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — ヌルポインタに対しては `Maybe.None` を返し、それ以外の場合は `ptr` を支えるヘッダをスナップショット化します。パニックフックでの推奨エントリポイントです。 |
| `generation(&self)` / `flags(&self)` | `UInt32` を返すアクセサです。 |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | ケイパビリティビット述語（`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`）です。 |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int`（ヘッダとペイロードの合計バイト数）を返します。 |
| `format_panic_context(&self)` | パニックダンプ用の 2 スペースインデントされた CBGR ヘッダブロックを返します。 |
| `Display` / `Debug` | 1 行形式 `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]`（`Display`）および複数行のフィールド内訳（`Debug`）を出力します。 |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — フォーマットが安定した列挙境界です。 |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — フォーマットが安定した生存割り当て数カウント境界です。 |

## コールスタック（`CallFrame` および `current_call_stack`） {#call-stacks-callframe-and-currentcallstack}

`core.mem.diagnostics` から再エクスポートされる `CallFrame` は、最内フレームからのコールスタック内の 1 つの値渡しフレームを表します。

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| 項目 | シグネチャ / 動作 |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — 生のリターンアドレスまたは VBC（Verum バイトコード）命令オフセットから非シンボル化フレームを構築します（`0` はフレームなしの番兵値として予約されています）。 |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — シンボル化済みフレームを構築します。 |
| `is_symbolicated(&self)` | `function` が空でない場合に `true` を返します。 |
| `Display` / `Debug` | `Display` はシンボル化済みの場合 `function (file:line:column)`、そうでない場合は `<unsymbolicated 0xIP>` としてフォーマットします。 |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — 最内フレームから順にフレームを取得し、先頭 `skip` 個のフレームをスキップします。 |

:::note{title="ランタイムプロデューサー待機中の境界関数"}
`live_allocations()`、`live_allocation_count()`、および `current_call_stack(skip)` は、フォーマットが安定した API 境界ですが、プロデューサー側のランタイムフックはまだ接続されていません。グローバル割り当てインデックスサイドカーおよび Tier 0 VBC / Tier 1 DWARF フレームウォーカーが実装されるまで、`live_allocations()` と `current_call_stack(_)` は空の `List` を返し、`live_allocation_count()` は `0` を返します。したがって、空の結果は割り当てやフレームがゼロであることではなく、プロデューサーが非アクティブであることを意味します。
:::

## CBGR ケイパビリティ監査リング（`CapEvent` および `CapEventKind`） {#cbgr-capability-audit-ring-capevent-and-capeventkind}

`MemHeaderView` が割り当ての現在の状態をスナップショット化するのに対し、ケイパビリティ監査リングは、解放後使用（use-after-free）、二重失効（double-revoke）、ケイパビリティ縮小、および参照カウントのバグに関するフォレンジックデバッグのために、コミットされた CBGR 状態遷移の有界履歴を記録します。

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

`Display`（スネークケース名: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`）、`Debug`、`PartialEq`、および `Eq` を実装します。

| バリアント | 記録される遷移 |
| --- | --- |
| `Revoke` | 成功した `try_revoke` CAS（世代が増加；競合失敗時は何も記録されません）。 |
| `Attenuate` | `attenuate_capabilities` による単調なケイパビリティ縮小。 |
| `RefIncr` | 低速パスでの参照カウント増加（`&checked` 借用は `ref_count` を変更しません）。 |
| `RefDecr` | 参照カウント減少。 |
| `GenBump` | セグメント再利用時の明示的な `increment_generation`。 |
| `EpochAdvance` | 世代ラップアラウンド時のグローバルエポック進行（`ptr_id == 0`；エポック差分は `capabilities_before` / `capabilities_after` フィールドに格納されます）。 |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| メソッド | シグネチャ / 動作 |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — 未コミットイベント（`seq == 0`）を構築します。 |
| `sequence(&self)` | リングによって割り当てられた単調増加シーケンス番号を返します（コミット前は `0`）。 |
| `is_committed(&self)` | `self.seq != 0` を返します。 |
| `bumped_generation(&self)` | `CapEventKind.Revoke` および `CapEventKind.GenBump` の場合に `true` を返します。 |
| `modified_capabilities(&self)` | `CapEventKind.Revoke` および `CapEventKind.Attenuate` の場合に `true` を返します。 |
| `cleared_capabilities(&self)` | `self.capabilities_before & !self.capabilities_after` を返します。 |
| `format_panic_context(&self)` | パニックダンプ用の 2 スペースインデントされた監査イベントブロックを返します。 |
| `Display` / `Debug` | 1 行形式 `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]`（`Display`）および複数行ダンプ（`Debug`）を出力します。 |

### リングバッファの制御、レコーダー、およびリーダー {#ring-buffer-controls-recorders-and-readers}

`core.mem.cap_audit_ring` から安定した名前で再エクスポートされます。

| 項目 | シグネチャ | 役割 |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | グローバル監査リングの固定 2 べきスロット容量。 |
| `enable_cap_audit` | `fn enable_cap_audit()` | ランタイム記録フラグを Release ストアで有効にします（べき等）。 |
| `disable_cap_audit` | `fn disable_cap_audit()` | 新規コミットを無効化します；すでにコミットされたイベントは引き続き読み取り可能です。 |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | 記録が有効かどうかを調べる Relaxed ホットパスチェックです。 |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | 無効時は `0` を返します；それ以外の場合は単調シーケンス番号を予約し、ロックフリーのスロットリングに公開して割り当てられたシーケンス番号を返します。 |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | 最大 `n` 件（`CAP_AUDIT_RING_CAPACITY` でクランプ）の最新コミット済みイベントを `seq` 昇順でスナップショット化します。現在ビジー状態または上書き済みのスロットはスキップされます。 |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | プロセス開始以降に予約された最大のシーケンス番号を返します。 |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | `CapEventKind.Revoke` 遷移を記録します。 |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | `CapEventKind.Attenuate` 遷移を記録します。 |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | `CapEventKind.RefIncr` 遷移を記録します。 |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | `CapEventKind.RefDecr` 遷移を記録します。 |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | `CapEventKind.GenBump` 遷移を記録します。 |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | グローバルな `CapEventKind.EpochAdvance` 遷移を記録します。 |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## 非同期タスクイントロスペクション（`TaskInfo` および `TaskLifecycleState`） {#async-task-introspection-taskinfo-and-tasklifecyclestate}

`core.async.diagnostics` から再エクスポートされるこれらの型は、異種タスクテーブルおよびパニックレポートに適した、型消去されたエグゼキュータタスク状態の射影を提供します。

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

`Display`（小文字: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`）、`Debug`、`PartialEq`、および `Eq` を実装します。`Completed`、`Cancelled`、および `Failed` は終端状態です。

### `TaskInfo` {#taskinfo}

`TaskInfo` の 5 つのフィールドはすべて非公開です。`TaskInfo.new` を介して値を構築し、下記の公開ゲッターを通じてフィールドを読み取ってください。

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| メソッド | シグネチャ / 動作 |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | `&TaskId` を返します（数値のタスク識別子を取得するには `.as_int()` を呼び出します）。 |
| `state(&self)` | `&TaskLifecycleState` を返します — タスクの現在のライフサイクル状態です。 |
| `name(&self)` | `&Text` を返します — タスクの診断名です（無名の場合は空）。 |
| `poll_count(&self)` | `Int` を返します — これまでにタスクが完了したポーリング総数です。 |
| `last_error(&self)` | `&Text` を返します — 最後に記録された失敗の説明です（ない場合は空）。 |
| `is_terminal(&self)` | `Completed`、`Cancelled`、または `Failed` の場合は `true`、`Pending`、`Running`、または `Parked` の場合は `false` を返します。 |
| `format_panic_context(&self)` | 2 スペースインデントされた非同期タスクブロック（`last_error` が空でない場合はそれを含みます）。 |
| `Display` / `Debug` | 1 行形式 `task[id=...,state=...,polls=...,name=...]`（`Display`）および複数行の構造化ダンプ（`Debug`）。 |

## 適合性ステータス {#conformance-status}

| モジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — インタプリタ上で `PanicReport.from_info`、`with_thread_name`、`has_*` 述語、`format_panic_context`、`Display`/`Debug`、および `Location` の合成を網羅しています。`with_task`、`with_header`、実際の `with_call_stack` 統合パス、ケイパビリティ監査統合モジュールテスト、およびネイティブ AOT パリティは未完了のままです。 |

ラベルの定義については[ステータス規約](/ja/docs/stdlib/status-convention)を参照してください。

## 関連ドキュメント {#related-documentation}

- [`core.mem`](/ja/docs/stdlib/mem) — CBGR アロケータ、`AllocationHeader`、およびケイパビリティマスク。
- [`core.async`](/ja/docs/stdlib/async) — タスク、エグゼキュータ、ナーサリー、およびキャンセル処理。
- [`core.tracing`](/ja/docs/stdlib/tracing) — OpenTelemetry 互換の分散トレーシング。
- [`core.metrics`](/ja/docs/stdlib/metrics) — Prometheus 互換のカウンタ、ゲージ、およびヒストグラム。
- [クラッシュ診断](/ja/docs/tooling/diagnostics) — ツールチェーンレベルのクラッシュレポートおよび `verum diagnose`。
