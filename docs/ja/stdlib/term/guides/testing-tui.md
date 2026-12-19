---
sidebar_position: 5
title: "TUI アプリケーションのテスト"
description: "`update` の単体テスト、`view` のスナップショットテスト、および仮想ターミナルを用いた結合テスト。"
locale: "ja"
canonicalId: "stdlib/term/guides/testing-tui"
canonicalSha256: "1ca0ea433fcdc824"
slug: "/ja/docs/stdlib/term/guides/testing-tui"
---

# TUI アプリケーションのテスト {#testing-tui-applications}

Elm アーキテクチャではすべての副作用が `Command` 値として具象化され、`view` は純粋関数であるため、Verum の TUI アプリは極めてテストしやすい設計になっています。次の 3 つのテスト層によってスタック全体をカバーできます。

## 1. `update` の単体テスト {#1-unit-test-update}

以下の 2 つのモデルはライブラリのものではなく、ユーザー側で定義するものです。TUI モデルは、`update` が実装されている任意のレコードです。`CounterModel` はモデル解説ページで紹介されており、`DataModel` はこのファイルで使用する 2 つ目のモデルで、このコードブロックだけで完結するように以下に明示しています。

```verum
type DataModel is { rows: List<Text>, loading: Bool };

implement DataModel {
    public fn default() -> DataModel {
        DataModel { rows: [], loading: false }
    }
}

@test
fn increment_bumps_counter() {
    let mut m = CounterModel { count: 0 };
    let cmd = m.update(Msg.Increment);
    assert_eq(m.count, 1);
    assert(cmd.is_noop());
}

@test
fn load_dispatches_async_fetch() {
    let mut m = DataModel.default();
    let cmd = m.update(Msg.Load);
    match cmd {
        Command.Async(_) => {}       // 正常 — タスクを要求しました
        _ => panic("expected Async"),
    }
}
```

`update` は純粋関数であるため、`Msg` のリストを使ってユーザー操作のシーケンス全体を駆動し、最終的なモデル状態をアサートできます。モックは一切不要です。

## 2. `view` のスナップショットテスト {#2-snapshot-test-view}

固定サイズのバッファに描画し、その文字列表現を比較します。

`Frame` には公開コンストラクタがないため、テスト内で直接構築することはできません。そのため、スナップショットテストでは 1 つ下の層、つまりウィジェットの描画先である `Buffer` を対象とします。`Widget.render(area, buf)` がその境界となります。

```verum
@test
fn counter_renders_expected_frame() {
    let m = CounterModel { count: 7 };
    let mut buf = Buffer.new(30, 5);
    m.widget().render(Rect.new(0, 0, 30, 5), &mut buf);

    let lines = buf.to_lines();
    assert_eq(lines[0], "╭─ Counter: 7 ──────────────╮");
    assert_eq(lines[2], "│ ↑ increment · ↓ decrement │");
}
```

`Buffer` には `from_rect`、`get`、`set_string`、`set_style`、`fill`、`merge`、および `reset` も備わっています。

:::caution{title="スナップショットヘルパーはありません"}
`snapshot_assert` および `core.test.snapshot` は存在しません（`core/test/` ディレクトリ自体が存在しません）。上記のようにリテラルと直接比較するか、ファイル書き出しを自前で実装してください。ライブラリ側でファイル書き出しと差分比較を行う機能は提供されていません。
:::

## 3. 仮想ターミナルを用いた結合テスト {#3-integration-tests-with-a-virtual-terminal}

:::caution{title="未提供"}
このセクションの機能はいずれも実装されていません。`VirtualTerminal`、`ManualRuntime`、`type_keys`、`expect_row`、`run_one_frame`、および `block_on_with_fake_clock` は `core/` に存在しません。この提案段階のテストサーフェスに対するソース検索結果は次のとおりです。

```
grep -rlE 'VirtualTerminal|ManualRuntime|type_keys|expect_row|\
run_one_frame|block_on_with_fake_clock' core/ --include='*.vr' | wc -l   # 0
```

以下のコードはそうしたテストハーネスの想定インターフェースを示すものです。現時点では第 1 層と第 2 層がすべてですが、`update` が純粋であり、`view` が自前で所有する `Buffer` に描画するため、見た目以上に広い範囲をカバーできます。
:::

イベント → Msg → 描画という実際の往復処理をテストするには、モックターミナルを駆動します。

```verum
// イメージのみ — これらの名前はいずれも存在しません。上記の警告を参照してください。
let mut vt = VirtualTerminal.new(80, 24);
let mut app = MyModel.new();

vt.type_keys("hello\n");
vt.run_one_frame(&mut app);
vt.expect_row(0).contains("Hello, hello!");

vt.paste("pasted text");
vt.run_one_frame(&mut app);
vt.expect_row(1).contains("pasted text");
```

このような `VirtualTerminal` は、インメモリの `EscapeWriter`、フェイクの `EventStream`、および `Buffer` を所有し、イベントを供給してティックを実行することで実際のターミナルループを決定論的に再現する**想定**です。現在、`core.term.testing` モジュールは存在しません。`core/term` の全体構成は `app`、`event`、`layout`、`raw`、`render`、`style`、および `widget` のみです。

### 決定論的非同期処理 {#deterministic-async}

`Command.Async` をテストするには、ランタイムのエグゼキュータを手動のエグゼキュータに置き換えます。

```verum
// イメージのみ — `ManualRuntime` と `block_on_with_fake_clock` も
// 存在しません。
let mut rt = ManualRuntime.new();
let (done_rx, result) = rt.block_on_with_fake_clock(
    run_async(my_model),
    |events| {
        events.push(Msg.Tick(Instant.from_nanos(0)));
        events.push(Msg.Tick(Instant.from_nanos(0) + Duration.from_secs(1)));
    },
);
```

このような `ManualRuntime` は実際のタイマーを一切スケジュールせず、`sleep(d)` はシミュレートされたクロックを `d` だけ進めて即座に返る**想定**です。時制が重要であり、現在の `core/` にはこれを実現する機能はありません。

## テストすべき項目、スキップすべき項目 {#what-to-test-what-to-skip}

テストすべき項目:

* `update` におけるすべての `Msg` → 状態遷移（正常系とエッジケース）。
* モデルの主要な各状態（空、読み込み中、エラー、データあり）に対する `view`。
* コマンドのルーティング: 適切な `Msg` に対して適切な入力で `Command.task` が返されることの確認。
* キーディスパッチャ: キーの組み合わせから `Msg` へのマッピング。

テストしなくてよい項目:

* ランタイムのイベントループ自体（フレームワークの動作を信頼します）。
* エスケープシーケンスの厳密なバイト出力（差分アルゴリズムは変更される可能性があるため）。
* 実際のクロックを用いたタイミング依存の振る舞い。使用できるフェイククロックは存在せず、`ManualRuntime` は上記で示した構想に過ぎない型であり、コード上で指定できる型ではありません。したがって、`update` が**返す** `Command`（`Command.Async`、`Command.Tick`）をアサートし、待機処理はランタイムに委ねてください。この検証は純粋であり、誤った状態遷移を的確に検出できます。実際にスリープするテストを書いても、それ以上の検証にはなりません。

## CI スナップショット {#ci-snapshots}

バッファのスナップショットは git にコミットしてください。意図的に描画を変更した場合は、保存されているバッファを手動で再生成します（現在、スナップショット更新用のフラグはありません）。これにより PR の差分で行単位の変更レビューが可能になります。
