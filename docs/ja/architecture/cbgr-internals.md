---
sidebar_position: 5
title: CBGR（ケイパビリティ付き世代参照）の内部構造
description: "Verum ドキュメント: CBGR（ケイパビリティ付き世代参照）の内部構造。"
locale: "ja"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "5e62cc1a4033cb89"
slug: "/ja/docs/architecture/cbgr-internals"
---

# CBGR（ケイパビリティ付き世代参照）の内部構造 {#cbgr-internals}

このページは、コンパイラ開発者および仕組みに関心のある方向けの解説です。ユーザー向けの説明については、[言語仕様 → CBGR](/ja/docs/language/cbgr) を参照してください。

## データ構造 {#data-structures}

### AllocationHeader {#allocationheader}

CBGR によって追跡されるすべてのアロケーションの先頭に付加される 32 バイトのヘッダで、32 バイト境界にアラインされます（x86_64 / aarch64 における 1 キャッシュライン分）。

```c
// stdlib/mem/header.vr, @repr(C, align(32))
type AllocationHeader is {
    uint32_t size;          //  4 B — ペイロードサイズ
    uint32_t alignment;     //  4 B — ペイロードのアライメント
    uint32_t generation;    //  4 B — CBGR カウンタ、解放時にインクリメント
    uint16_t epoch;         //  2 B — ラップアラウンド防止用カウンタ
    uint16_t capabilities;  //  2 B — 8 つのケイパビリティフラグ
    uint32_t type_id;       //  4 B — 実行時型情報
    uint32_t flags;         //  4 B — drop 実装、ピン留めなど
    uint32_t reserved[2];   //  8 B — 将来の拡張用予約領域
};
```

`generation` と `epoch` は単一の 64 ビットアトミック命令でロードできるように配置されており、`load_generation_epoch_combined()` がファストパス上で `Acquire` オーダリングによってそれを実行します。解放時は同じワードに対して `Release` を使用するため、フルフェンスなしでリーダーからの可視性が保証されます。

### ThinRef\<T\> {#thinref}

16 バイトです。サイズが静的に決まっている `T` に使用されます。

```c
type ThinRef is<T> {
    T*        ptr;
    uint32_t  generation;
    uint32_t  epoch_caps;  // 上位/下位 16 ビット epoch + 16 ビット capabilities
};
```

### FatRef\<T\> {#fatref}

32 バイトです。`T` が不定サイズ（スライス、`dyn`）である場合、または大きなアロケーション内部へのオフセットを必要とする内部参照に使用されます。

```c
type FatRef is<T> {
    T*        ptr;                  // 8 B
    uint32_t  generation;           // 4 B
    uint32_t  epoch_caps;           // 4 B — epoch:16 | caps:16
    uint64_t  metadata;             // 8 B — スライス長、dyn vtable など
    uint32_t  offset;               // 4 B — 内部参照時は非ゼロ
    uint32_t  reserved;             // 4 B — アライメントおよび拡張余地
};
```

## チェック手順 {#check-sequence}

```c
T* deref(ThinRef<T> r) {
    Header* h = (Header*)((uint8_t*)r.ptr - sizeof(Header));
    if (__builtin_expect(h->generation != r.generation, 0)) {
        handle_use_after_free(&r, h);
    }
    return r.ptr;
}
```

x86_64 では、これは次の命令列にコンパイルされます。

```
    mov    rax, [rdi]                 ; ポインタをロード
    mov    ecx, [rax - 16]            ; header.generation をロード
    cmp    ecx, [rdi + 8]             ; ref.generation と比較
    jne    .uaf_handler
    ret
```

実測値: 55 サイクル、M3 Max で約 13.8 ns。

## アロケータ {#allocator}

Mimalloc のセグメントアーキテクチャをベースにしています。

- **Segment**: 32 MiB の仮想領域で、遅延コミットされます。
- **Page**: セグメントの細分化単位。各ページは単一のサイズクラスを保持します。
- **Size class**: 8 バイトから 4 MiB まで、12.5% 間隔で 73 クラスが定義されています。
- **LocalHeap**: スレッドローカルキャッシュ。ロックフリーなファストパスを提供します。
- **Free list**: ページ単位で管理され、キャッシュ親和性を保つためにページが満杯になる際に LIFO 順を維持するよう反転されます。

オブジェクトの解放手順:
1. `header.generation` をアトミックにインクリメントします。
2. スロットをページのフリーリストにプッシュします。

リーダーは `acquire_hazard` を通じて CBGR アロケーションを明示的に公開し、そのソースを再確認して、最後のアクセスまでガードを保持できます。公開からアロケーションを取り除く所有者は、それを `retire_hazard` に渡します。プロセス全体のスキャンにより、いずれかのガードがそのアドレスを保護している間は、リタイアされたアロケーションが保持されます。ガード付きリーダーとリタイアを行う所有者の双方がこのプロトコルに参加する必要があります。

`ThinRef.try_deref` にローカルなガードは、メソッドが返った時点で終了します。返された借用に対する後続の並行アクセスは、所有者または別途保持されたガードによって保護されている必要があります。

## 世代のラップアラウンド {#generation-wraparound}

世代（generation）は 32 ビットであるため、オブジェクトあたり 42.9 億回の割り当てでラップアラウンドします。1 アロケーションあたり 1 ns とすると、オブジェクトあたり約 4.3 秒となり、割り当てと解放を高速に繰り返すタイトなループでは現実的な懸念となります。

**解決策**: エポック（epoch）です。各スレッドは 32 ビットのエポックカウンタを定期的に（1 ms ごと、またはシグナル時に）進めます。参照は生成時のエポックを保持します。アロケータが世代をロールオーバーする際、ページのエポックも進めるため、古いエポックを持つ参照はすべてチェックに失敗します。

スレッドごとに 1 kHz で進む 32 ビットエポックを用いれば、実用上のあらゆるワークロードにおいてラップアラウンドは事実上無限に発生しません。

## ケイパビリティビット {#capability-bits}

`capabilities` フィールドの下位 8 ビット（および `ThinRef.epoch_caps` にミラーリングされた 8 ビット）は、単調に減衰するケイパビリティ集合をエンコードします。

| ビット | 名前 | 意味 |
|--------|------|------|
| 0 | `CAP_READ` | 読み取り許可（生存している参照には常にセット） |
| 1 | `CAP_WRITE` | 書き込み許可 |
| 2 | `CAP_EXECUTE` | 対象が呼び出し可能（関数ポインタ） |
| 3 | `CAP_DELEGATE` | 別のコンテキストへ参照を引き渡し可能 |
| 4 | `CAP_REVOKE` | 保持者が発行済みのコピーを取り消し可能 |
| 5 | `CAP_BORROWED` | 所有者ではなく借用であることを示す |
| 6 | `CAP_MUTABLE` | `&mut` セマンティクス（排他的アクセス） |
| 7 | `CAP_NO_ESCAPE` | 最適化ヒント: 関数外へエスケープしない |

**単調減衰（Monotonic attenuation）**: 参照が受け渡される際、ケイパビリティは *削除* することしかできません。たとえば `Database.readonly()` 変換は `CAP_WRITE` を一度クリアし、その結果が再び書き込み権限を取り戻すことは決してありません。コンパイラはすべての変換ポイントでこれを強制します。

`Database.write(...)` のメソッドディスパッチでは、次のようなケイパビリティチェックが出力されます。

```c
assert((r.capabilities & CAP_WRITE) != 0);
```

このチェックは AND 命令 1 回と分岐 1 回のみであり、約 1 ns で完了し、分岐予測器の性能に支配されます。

## コンパイル時解析スイート {#compile-time-analysis-suite}

コンパイラが Tier 0 の `&T` の代わりに `&checked T` や `&unsafe T` を出力できるようにするティア決定は、`verum_cbgr` 内の一連の解析群によって導かれます。

| モジュール | 役割 |
|------------|------|
| `tier_analysis.rs`          | 統一 API — 以下の解析結果を参照単位のティア決定へと合成 |
| `escape_analysis.rs`        | 前向きデータフロー解析。4 状態: `NoEscape`、`MayEscape`、`Escapes`、`Unknown` |
| `escape_categories.rs`      | SBGL 判定のために来歴（provenance）データで `Escapes` を精緻化 |
| `ownership_analysis.rs`     | 参照ごとのムーブ／借用／消費を追跡 |
| `concurrency_analysis.rs`   | `Send`/`Sync` に基づくデータ競合検出 |
| `lifetime_analysis.rs`      | 古典的な借用チェック |
| `nll_analysis.rs`           | 非レキシカルライフタイム（細粒度の領域推論） |
| `polonius_analysis.rs`      | 難解なケース向けの Polonius 形式のオリジン追跡 |
| `dominance_analysis.rs`     | 支配関係（dominator）に基づく昇格 |
| `points_to_analysis.rs`     | Andersen 形式のポインツツーグラフ |
| `smt_alias_verification.rs` | 他の解析で結論が出ない場合の SMT によるエイリアス証明 |

パイプラインは各参照を各解析に通し、`RefId` ごとの決定と、最適化器のティア分布レポートで使用される統計情報とを含む `TierAnalysisResult` を生成します。

### 昇格ルール {#promotion-rule}

`NoEscape` と分類された参照のみが SBGL（stack-backed generation-less、スタック裏付けの世代チェックなし）への昇格対象となります。`MayEscape` および `Escapes` は Tier 0 に留まります。純粋に構文的な解析で結論が出ない場合、`smt_alias_verification.rs` が SMT ソルバに対して 2 つの参照がエイリアスし得るかを問い合わせ、「いいえ」と証明できなかったものも同様に Tier 0 へフォールバックします。

慣用的なコードにおける典型的な昇格率は、`&T` の出現箇所の 60–95% が Tier 1 に到達します。

## パフォーマンス数値（M3 Max） {#performance-numbers-m3-max}

| 操作 | サイクル数 | ナノ秒 |
|------|------------|--------|
| チェックなしデリファレンス | 2 | 0.5 |
| `&checked T` デリファレンス | 2 | 0.5 |
| `&T` デリファレンス（ホットヘッダ） | 55 | 13.8 |
| `&T` デリファレンス（コールドヘッダ） | 220 | 55 |
| アロケーション（キャッシュ済みサイズクラス） | 40 | 10 |
| 解放 + 世代インクリメント | 80 | 20 |
| Realloc（インプレース） | 60 | 15 |
| Realloc（移動あり） | 状況による | – |

## VBC ティアオペコード {#vbc-tier-opcodes}

各ティアは個別の VBC 命令として表現されるため、ティア決定はバイトコードのレベルまで透過的に引き継がれ、インタプリタと AOT ローワリングパイプラインの双方が同じオペコードを読み取ります。

| オペコード | ニーモニック | 意味 |
|------------|--------------|------|
| 0x70 | `Ref`         | Tier 0 不変借用 |
| 0x71 | `RefMut`      | Tier 0 可変借用 |
| 0x72 | `Deref`       | CBGR 検証付きデリファレンス |
| 0x73 | `DerefMut`    | 検証付き可変デリファレンス |
| 0x74 | `ChkRef`      | 明示的な検証チェック（ガード） |
| 0x75 | `RefChecked`  | Tier 1 — コンパイラにより安全性証明済み、0 ns デリファレンス |
| 0x76 | `RefUnsafe`   | Tier 2 — unsafe、0 ns デリファレンス |
| 0x77 | `DropRef`     | 参照のドロップ（管理処理のみ） |

### 実行モードごとのティアの振る舞い {#tier-behaviour-across-execution-modes}

| モード                | Tier 0 デリファレンス | Tier 1 デリファレンス | Tier 2 デリファレンス |
|-----------------------|-----------------------|-----------------------|-----------------------|
| インタプリタ          | フルチェック  | フルチェック（安全性最優先） | フルチェック（安全性最優先） |
| AOT (LLVM, debug)     | フルチェック  | 直接ロード | 直接ロード |
| AOT (LLVM, release)   | フルチェック、エスケープ解析で安全性が証明された箇所は省略 | 直接ロード | 直接ロード |

インタプリタはティアにかかわらず意図的に *すべての* デリファレンスを検証します。これはデフォルトで安全な実行エンジンであるためです。Tier 1 と Tier 2 は、チェックが静的に証明によって除去される AOT 下で 0 ns の恩恵をもたらします。Verum には JIT ティアは存在しません。AOT パイプラインは VBC を LLVM（CPU 向け）および MLIR（GPU 向け）を通じてローワリングし、非 AOT の実行パスはすべてインタプリタが処理します。投機的なベースライン／JIT ティアも評価されましたが、インタプリタがすでに高速であり、AOT パイプラインがティア別チェックを効果的に除去できるため、見合う価値がないと判断されて削除されました。

### MLIR ローワリング {#mlir-lowering}

`verum.cbgr` ダイアレクトは VBC オペコードをそのまま反映します。

```
verum.cbgr.borrow        / verum.cbgr.borrow_mut
verum.cbgr.deref         / verum.cbgr.deref_mut
verum.cbgr.store
verum.cbgr.drop
```

ローワリング戦略は次のいずれかになります。

- `CbgrValidated` — Tier 0。`stdlib/mem` の検証関数への呼び出しを出力します。
- `DirectLoad` — Tier 1。`llvm.load` に直接ローワリングします。
- `UncheckedLoad` — Tier 2。メタデータ装飾なしの `llvm.load` にローワリングします。

## スレッドと並行性 {#threads-and-concurrency}

CBGR はファストパス上でロックフリーになるよう設計されています。

- スレッドごとのローカルヒープにより競合を回避します。
- 世代はアトミックロードです（x86_64 TSO ではフェンス不要）。
- より細粒度の安全性を得るため、エポックベースのリクラメーションに代えてハザードポインタを採用しています。

弱順序アーキテクチャ（aarch64）では、デリファレンス時の acquire フェンスと解放時の release フェンスが必要なメモリオーダリングを提供します。

## 解析設定ノブ {#analysis-configuration-knobs}

CBGR は、すべての静的解析パスにわたって統一された設定サーフェスを提供します。**以下に示す各ゲートはすべて利用者コードによって尊重され**、対応するアナライザモジュール内のユニットテストによって固定されています。ユーザー向けの契約は「フィールドを設定すれば、その違いが観測できる」ことです。

各設定は統一された構造を共有しています。

* 各 `*Config` はプロダクション環境に適したデフォルト値を持ちます。
* 同じ設定に複数のスタンス（アグレッシブ vs 保守的 vs 無効）がある場合、ファクトリコンストラクタがそれらを公開します。
* 結果構造体が存在する場合、診断ビルダーがアナライザの内部状態を再読み込みせずに済むよう、`*()` アクセサを通じて設定の真偽値をミラーリングします。
* `min_confidence` 系のしきい値フィールドは、すべての警告クラスを一様にフィルタリングします（検出器ごとに 1 回のフィルタパスを中央で適用）。
* デフォルトが `0` の `max_*` 上限フィールドは「無制限」を意味します。正の値を指定すると、切り捨てられた末尾の項目を見逃す可能性がある代わりに解析コストに上限を設けます（アナライザのソース内にインラインで文書化されています）。

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| フィールド             | デフォルト | 制御対象                                               |
|------------------------|------------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`     | フェーズ 1（参照ごとのライフタイム生成）。`false` の場合、アナライザはフェーズ 1 を完全にスキップし、後段のフェーズには空の `ref_lifetimes` マップが渡されます。上流 IR からライフタイム ID をインポートする組み込み利用者向け。 |
| `check_outlives`       | `true`     | フェーズ 4（制約解消）。`false` の場合でも制約ベクタは公開されますが（独自のソルバを駆動する呼び出し元が消費可能）、`violations` は空のままで `stats.constraints_solved == 0` となります。 |
| `detailed_diagnostics` | `true`     | `LifetimeAnalysisResult.detailed_diagnostics()` 経由で公開されます。診断ビルダーはこれを参照し、詳細な出力（スパン／領域／チェーンの詳細）と簡潔な出力（1 行サマリ）を切り替えます。 |
| `max_iterations`       | `1000`     | 生存性（liveness）不動点ループの上限。病的な CFG で解析時間が無制限に増大するのを防ぎます。 |

### `NllConfig` {#nllconfig}

| フィールド             | デフォルト | 制御対象                                               |
|------------------------|------------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`     | `NllAnalysisResult.two_phase_borrows_enabled()` 経由で公開されます。診断ビルダーが単一フェーズ借用の拒否を説明する際に参照し、`false` の場合は修正案として two-phase の有効化を提案でき、`true` の場合は拒否が構造的な問題であることを示せます。 |
| `polonius_mode`        | `false`    | `NllAnalysisResult.polonius_mode()` 経由で公開されます。後段の Polonius オリジン追跡処理向けに結果へタグ付けします。 |
| `max_iterations`       | `1000`     | 生存性ループおよび制約ソルバの不動点ループ双方の上限。 |
| `detailed_diagnostics` | `true`     | 詳細出力と簡潔出力の切り替えのため `NllAnalysisResult.detailed_diagnostics()` 経由で公開されます。 |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| フィールド           | デフォルト      | 制御対象                                            |
|----------------------|-----------------|-----------------------------------------------------|
| `track_stack`        | `false`         | `false` の場合、`AllocationKind::Stack` アロケーションは解析から除外されます（スタックのライフタイムは構造的であり、ヒープ型ではないため）。 |
| `track_temporaries`  | `false`         | `AllocationKind::Temporary`（式結果の一時アロケーション）に対する `track_stack` と同様の制御。追跡が必要な組み込み利用者がオプトインします。 |
| `detect_leaks`       | `true`          | リーク検出パス。`false` の場合、解析状態にかかわらずリーク警告リストは空になります。 |
| `min_confidence`     | `0.5`           | `confidence` がしきい値未満のすべての警告クラス（二重解放、解放後使用、リーク）を除外します。 |
| `max_blocks`         | `0`（無制限）   | `extract_allocation_sites` における CFG ブロック走査の上限。トレードオフ: 切り捨てられた末尾のアロケーションを見逃す可能性がある代わりに解析コストを抑えます。 |

### `PoloniusConfig` {#poloniusconfig}

| フィールド           | デフォルト | 制御対象                                               |
|----------------------|------------|--------------------------------------------------------|
| `max_iterations`     | `1000`     | `compute_output_facts` の Datalog スタイル不動点ループの上限。 |
| `location_sensitive` | `true`     | `PoloniusAnalysisResult.is_location_sensitive()` 経由で公開されます。診断ビルダーがローン拒否を説明する際に参照し、`false` の場合は修正案として位置感度付き解析の有効化を提案でき、`true` の場合は構造的な拒否となります。 |
| `check_moves`        | `true`     | `PoloniusAnalysisResult.check_moves_enabled()` 経由で公開されます。`MoveTracker` 統合でアナライザをラップする後段のコンシューマはトラッカーを参照する前にこのフラグを確認し、`false` の場合は診断サーフェスからムーブエラークラスを抑制します。 |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| フィールド               | デフォルト | 制御対象                                               |
|--------------------------|------------|--------------------------------------------------------|
| `enable_interprocedural` | `true`     | 関数横断エスケープ解析。無効にすると関数単位の保守的な結果にフォールバックします。 |
| `max_iterations`         | `100`      | プロシージャ間不動点ループの上限。 |

### `AbstractionConfig`（パス感度付き述語抽象化） {#abstractionconfig-path-sensitive-predicate-abstraction}

| フィールド              | デフォルト | 制御対象                                               |
|-------------------------|------------|--------------------------------------------------------|
| `max_abstraction_level` | `4`        | `abstract_predicate` が要求する抽象化レベルの上限。高いほどアグレッシブ（精度低下）。 |
| `path_threshold`        | `50`       | パス数がこの値未満の場合、`merge_similar_paths` は処理をスキップします。 |
| `use_smt_equivalence`   | `true`     | `check_equivalence_smt` を制御します。`false` の場合、SMT レイヤを呼び出さずに保守的な「等価であることが証明できない」という回答を返します（統計カウンタは引き続き増加）。`smt_equivalence_enabled()` 経由で公開されます。 |
| `use_subsumption`       | `true`     | `check_subsumption_smt` を対称的に制御します。`subsumption_enabled()` 経由で公開されます。 |
| `use_widening`          | `true`     | `abstract_level3` に対するマスタースイッチ。`false` の場合、レベル 3 はレベル 2（widening なし）へフォールバックし、深いネストループでの収束が遅くなる代わりに精度を保ちます。`widening_enabled()` 経由で公開されます。 |
| `widening_threshold`    | `3`        | widening が有効な場合、同一の述語ハッシュに対してこの反復回数後に widening を行います。 |
| `max_cache_size`        | `10000`    | 長時間実行時のメモリ増加を抑えるため、抽象化／等価性／包摂（subsumption）キャッシュの上限を設定します。 |
| `incremental_merging`   | `true`     | `incremental_merging_enabled()` 経由で公開されます。パスリストを生成する外部エニュメレータはこれを参照し、生成と同時にパスをマージャへ畳み込む（インクリメンタル）か、全リストを蓄積して最後に一括マージするかを決定します。 |

### `PromotionConfig` {#promotionconfig}

| フィールド             | デフォルト | 制御対象                                               |
|------------------------|------------|--------------------------------------------------------|
| `enable_promotion`     | `true`     | マスタースイッチ。`false` の場合、解析結果にかかわらずすべての参照が `KeepManagedConservative` になります。 |
| `extra_conservative`   | `false`    | 昇格判定に async/await 横断チェックおよび例外パス安全性チェックを追加します。`aggressive()` でクリアされ、`conservative()` でセットされます。 |
| `allow_heap_promotion` | `false`    | `false`（デフォルト）の場合、支配関係およびエスケープ解析が承認しても `is_stack_allocated == false` の参照は `KeepManagedConservative` へフォールバックします。ヒープ基点の昇格には、アナライザがその参照に対して生成していない追加の生存性解析が必要であるため、これが安全なデフォルトです。`PromotionConfig::aggressive()` で `true` に反転します。 |
| `confidence_threshold` | `0.95`     | 将来の信頼度タグ付き決定パス向けの予約済みフィールド。現在は情報提供のみ。 |

利便性コンストラクタ:

| コンストラクタ   | 効果 |
|------------------|------|
| `default()`      | 安全なヒープデフォルト（ヒープ昇格なし）で有効化。 |
| `aggressive()`   | 有効化、ヒープ昇格を許可、信頼度しきい値を引き下げ（0.80）。 |
| `conservative()` | `extra_conservative` を設定し、厳しい信頼度しきい値（0.99）で有効化。 |
| `disabled()`     | マスタースイッチオフ — すべての参照を管理対象のまま維持。 |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| フィールド            | デフォルト      | 制御対象                                              |
|-----------------------|-----------------|-------------------------------------------------------|
| `detect_data_races`   | `true`          | 競合検出パス。`false` は空のデータ競合警告リストを返します。 |
| `detect_deadlocks`    | `true`          | ロック循環検出。`false` は空のデッドロック警告リストを返します。 |
| `check_thread_safety` | `true`          | Send/Sync サーフェススキャン。 |
| `min_confidence`      | `0.5`           | `confidence` がしきい値未満のすべての警告を除外します。 |
| `max_accesses`        | `0`（無制限）   | アナライザのメモリアクセスリストの上限。上限に達すると `extract_accesses` は早期リターンします。 |

### `EnhancedContextConfig`（コンテキスト感度付き解析） {#enhancedcontextconfig-context-sensitive-analysis}

| フィールド       | デフォルト | 制御対象                                            |
|------------------|------------|-----------------------------------------------------|
| `flow_sensitive` | `false`    | `ContextSensitiveAnalyzer.flow_sensitive_enabled()` 経由で公開されます。フローごとの状態を保持する後段の解析はこれを参照し、フロー状態マップを組み込むかスキップするかを決定します。 |
| `adaptive_depth` | `false`    | `true` の場合、`with_config` は依存スロットが機能するように `AdaptiveDepthPolicy::new(default_depth, max_depth)` を組み込みます。`adaptive_depth_enabled()` 経由で公開されます。 |
| `compression`    | `false`    | `true` の場合、未設定であれば `with_config` が新しい `ContextCompressor` を組み込みます。既存のカスタムコンプレッサは保持されます。`compression_enabled()` 経由で公開されます。 |
| `default_depth`  | `3`        | `adaptive_depth == false` のときに使用されるデフォルトの解析深度。`default_depth()` 経由で公開されます。 |
| `max_depth`      | `10`       | コンテキスト深度の厳密な上限（安全チェック）。`max_depth()` 経由で公開されます。 |

利便性コンストラクタ `EnhancedContextConfig::all_enabled()` は 3 つの真偽値を `true` に反転させ、深度のデフォルト（`3` / `10`）を維持します。新しい `ContextSensitiveAnalyzer::new()` に対して `with_config(EnhancedContextConfig::all_enabled())` を呼び出すと、専用の `with_all_enhancements()` コンストラクタと実質的に同じ構成（`depth_policy` と `compressor` の自動組み込み）が生成されます。

### `ParallelConfig`（コンテキスト感度付き並列解析） {#parallelconfig-context-sensitive-parallel-analysis}

| フィールド       | デフォルト | 制御対象                                               |
|------------------|------------|--------------------------------------------------------|
| `threshold`      | `10`       | 入力サイズがこの値に達したときのみ `should_parallelize` が `true` を返します。しきい値未満では `analyze_parallel` は逐次実行されます。 |
| `max_threads`    | `0`（rayon デフォルト） | `> 0` の場合、`analyze_parallel` は呼び出し期間中そのワーカー数に上限設定された専用の `rayon::ThreadPool` を組み込みます。プールの構築に失敗した場合はグローバルプールへフォールバックします。 |
| `work_stealing`  | `true`     | 文書化されたスタンス。Rayon の基盤スケジューラは常にワークスティーリングであり、宣言されたスタンスを診断出力に表すため `work_stealing_enabled()` アクセサが存在します。 |

### `ValueTrackingConfig`（エスケープ精緻化のための具体値追跡） {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| フィールド                     | デフォルト | 制御対象                                           |
|--------------------------------|------------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`     | `propagate_constant` における具体値書き込み、`propagate_binop` 内の定数ファストパス、および `propagate_phi` の具体値マージパス。`false` の場合、具体状態は記録されず、後段の定数畳み込みには何も渡りません。 |
| `enable_range_analysis`        | `true`     | `propagate_binop` 内の範囲精緻化分岐。`false` の場合、範囲計算は完全にスキップされます。 |
| `enable_symbolic_execution`    | `true`     | `propagate_constant`、`propagate_binop`、`propagate_phi` におけるシンボリックミラー書き込み。`false` の場合、`SymbolicValue` は構築されません。 |
| `max_iterations`               | `100`      | `track_concrete_values_with_config` におけるワークリスト反復上限。病的な CFG 上での解析コストを制限し、超過するとその時点までに記録されたブロック状態で伝播を停止します（ベストエフォートの部分結果）。 |

3 つのドメインゲートは独立しており、定数追跡をオプトアウトしてもシンボリック追跡と範囲追跡は有効なまま維持される（逆も同様）ため、呼び出し元は解析ごとの正確なコスト／精度プロファイルを構築できます。この設定は `ValuePropagator` の構築時または拡張エスケープアナライザの駆動時に渡され、双方とも同じ `ValueTrackingConfig` 形式を尊重し、ワークリストを通じてゲートを一様に伝播します。

### `DiagnosticsConfig` {#diagnosticsconfig}

| フィールド             | デフォルト  | 制御対象                                            |
|------------------------|-------------|-----------------------------------------------------|
| `file_name`            | `<source>`  | レンダリングされる診断情報で使用されるスパンのソースファイル名。 |
| `include_tier_reasons` | `true`      | Tier 0 となった理由（エスケープ種別、支配関係の状態など）をノートとして添付。 |
| `confidence_threshold` | `0.7`       | 信頼度がしきい値未満の警告を抑制。 |
| `include_help`         | `true`      | 標準の修正候補（fix-it）を添付。 |
| `include_doc_urls`     | `true`      | `verum-lang.org/errors/<code>` の URL を添付。 |

### 結線テスト（効果の証明） {#wire-up-tests-proof-of-effect}

上記に挙げたすべてのゲートには、文書化されたフィールドの効果を検証する対応ユニットテストが各アナライザモジュール内に用意されています。

| モジュール             | 結線テスト                                                       |
|------------------------|------------------------------------------------------------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result`（3 つの真偽値に対する 8 セルの真理値表） |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result`（2 つの真偽値に対する 4 セルの真理値表） |
| `predicate_abstraction`| `config_accessors_mirror_construction_values`（4 つの真偽値に対する 16 セルの真理値表、`tests/predicate_abstraction_integration_tests.rs` 内） |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive`                     |

インベントリをローカルで実行するには次のようにします。

```bash
cargo test -p verum_cbgr --lib analysis
```

## 関連項目 {#see-also}

- **[標準ライブラリ → mem](/ja/docs/stdlib/mem)** — ユーザー向け API。
- **[言語仕様 → CBGR](/ja/docs/language/cbgr)** — プログラマ向けモデル。
- **[ランタイムティア](/ja/docs/architecture/runtime-tiers)** — インタプリタ／AOT における CBGR。
