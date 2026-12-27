---
sidebar_position: 5
title: パフォーマンス
description: Verum のパフォーマンスを計測し、理解し、改善するためのガイド。
locale: "ja"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/ja/docs/guides/performance"
---

# パフォーマンス {#performance}

Verum のコードは最初から高速（LLVM AOT、CBGR エスケープ解析）であり、的を絞った工夫によってさらなる高速化が可能です。このガイドでは、計測の方法と労力を注ぐべきポイントを解説します。

## クイックスタート {#quick-start}

ホットな内側ループのスライスや固定長配列パラメータを Tier 1 の `&checked` 参照へ明示的に昇格させ、エスケープ解析によって CBGR チェックのオーバーヘッドがゼロになることを保証します。

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## Verum の速度 {#the-speed-of-verum}

初期状態で期待できる水準は次のとおりです。

| ワークロード | 対 C 基準 |
|---|---|
| タイトな数値計算ループ | 1× — 同等 |
| ポインタ多用構造 | 1× — 同等（ティア解析により CBGR チェックを除去） |
| 非同期 / I/O バウンドなサーバー | Rust tokio と同等 |
| 数学 / テンソル演算 | SIMD により 1× 以上 |
| アロケータ負荷の高いワークロード | Mimalloc 級 |

C との同等性はあらゆるワークロード種別における合格基準であり、1× を下回るベンチマークは公開目標として受け入れるのではなく、解消すべき不具合として扱います。プログラム全体最適化（フュージョン、仮想呼び出しの脱仮想化、境界チェック除去）によって C コンパイラ以上に多くの情報を見通せる領域では、C を上回る結果を目指しています。

この範囲内でのばらつきは、お使いのコードで CBGR（ケイパビリティ付き世代参照）のエスケープ解析がどの程度参照を昇格できるかに連動します。

## まず計測する {#measure-first}

```bash
verum bench                              # すべての @bench 関数を実行
verum profile --cpu [file.vr]            # コンパイラの経過時間
verum profile --memory [file.vr]         # コンパイラの参照ティアと静的コストモデル
verum profile --compilation [file.vr]    # フェーズ別のコンパイル時間
verum analyze --escape                   # 参照ティア昇格レポート
verum analyze --refinement               # 篩型のカバレッジ
verum build --timings                    # フェーズごとのビルド時間
```

ベンチマークは引数を取らない `@bench` 関数として記述します（`verum bench` が `benches/`、`tests/`、`src/` 配下から自動検出します）。

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench` は引数を取らない各 `@bench` 関数をウォームアップフェーズおよび計測フェーズにわたって呼び出し、中央値と信頼区間を算出します（`verum bench` 以外のコード内計測ハーネスをプログラムから利用する場合は、`core.runtime.Bencher` が `Bencher.new()` と `.iter(...)` を提供しています）。

プロファイリングする前にマイクロ最適化を行わないでください。特に次の点を押さえておきましょう。

- **CBGR のオーバーヘッドは多くの場合ゼロです**（`&checked T` へ昇格されます）。
- **`[optimization] level = 3`（リリースビルド）では LLVM が積極的にインライン展開します。**
- **`Iterator.fold` は概して手書きのループと同等の速度になります。**

## 効果の大きいトップ 5 の改善策 {#the-top-5-wins}

### 1. リリースモードを有効にする {#1-turn-on-release-mode}

```bash
verum build --release
```

デフォルトのデバッグビルドは 2〜20 倍遅くなります。これが単一で最大の改善効果をもたらすため、計測は必ずリリースビルドで行ってください。

### 2. リリースプロファイルで LTO を有効にする {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # 翻訳単位を減らし、より良好なインライン展開を得る

[lto]
enabled = true
mode = "thin"          # あるいは、コンパイルコスト増を許容してさらに数％削るなら "full"
```

`thin` LTO は LTO なしの約 2 倍のコンパイル時間でメリットの大半を得られます。`full` LTO はコンパイル時間が 5〜10 倍になる代わりに数パーセントの追加改善をもたらします。

### 3. ターゲット固有の CPU を指定する {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # デプロイ先のマシン向けにビルドする場合
# または特定の ISA ベースラインを指定する場合:
target_cpu = "x86_64-v3"
```

`native` を指定すると、ターゲットが備える AVX2 / AVX-512 / BMI / FMA などの命令セットが解放されます。異種混在のハードウェアへ配布するリリースバイナリでは、ホットな関数に `@multiversion` を使ってください（後述）。

### 4. CBGR ティア昇格 {#4-cbgr-tier-promotion}

`verum analyze --escape` でホットな関数の昇格率が低い場合は、コンパイラがローカルスコープを証明できるように書き換えてください。エスケープの主な原因は次のとおりです。

- スコープより長生きするレコードに参照を格納している（所有するには `Heap<T>`、共有するには `Shared<T>` を使用してください）。
- 不透明な関数へ参照を渡している（コンパイラがその先で参照に何が起きるか見通せません）。
- 引数がすべて所有値である関数から参照を返している（借用元となる対象が存在しません）。

書き換え後に明示的に `&checked T` を要求すると、昇格が可能であったことをコンパイラが確認してくれます。

### 5. 適切なデータ構造を選ぶ {#5-choose-the-right-data-structure}

- **要素数 $n$ が小さい場合の線形探索**: ハッシュ計算のコストを償却できる規模になるまでは `List<T>` が `Set<T>` に勝ちます。経験則として 16 要素未満なら `List` を優先してください。
- **順序付きイテレーション + ルックアップ**: `Map` より `BTreeMap` を使います。Rust と同じく $O(\log n)$ 対 $O(1)$ のトレードオフになります。
- **プロデューサー / コンシューマー**: `Mutex<List<T>>` + `Condvar` より `channel`（MPSC）を優先してください。

## 狙いを絞った最適化 {#targeted-optimisations}

### `core.simd` による明示的な SIMD {#explicit-simd-via-core-simd}

明示的な SIMD には既知のデプロイターゲットが必要です。プラットフォームの CPU 機能クエリには実行可能な実装がないため、`@cfg(target_has_feature("avx2"))` はターゲットが AVX2 をサポートしていることを確立できません。デプロイ先のターゲットが保証する命令のみを選択してください。

詳細は [`simd`](/ja/docs/stdlib/simd) を参照してください。

### `@multiversion` による実行時 CPU ディスパッチ {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="単一バージョンコンパイル"}

`@multiversion` には少なくとも 1 つの名前付き `variant = "features"` エントリが必要です。バリアントはフロントエンドで記録されますが、コンパイラは実行時 CPUID ディスパッチを行わず単一のコンパイル済み本体のみを出力します。実行されるのはその単一バージョンのみであるため、デフォルト実装単体で完全かつ正しく動作するように記述してください。

:::

### `@inline(always)` と `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

控えめに使用してください — LLVM 自身のヒューリスティクスは非常に優秀です。これらはプロファイリングによって効果が確認された箇所に限定してください。

### ループ展開とベクトル化のヒント {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // 位置引数としての展開回数 N、または @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // または位置引数として @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### プロファイルガイド最適化（PGO） {#profile-guided-optimisation}

プロファイル誘導最適化（`--pgo`）は `verum build` ではサポートされていません。リリースビルドには、代わりにリンク時最適化（LTO）とビルドプロファイルを使用してください:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` は `--release`、`--profile <NAME>`、`--lto thin|full`、および `--emit-*` 検査フラグ（`--emit-llvm`、`--emit-asm`、`--emit-bc`、`--emit-vbc`）を公開しています。`--pgo` および `--opt-level` はいずれもコマンドラインでは受け付けられません。

## メモリ / 割り当て {#memory-allocation}

### `Shared<T>` / `Heap<T>` を意図的に使う {#use-shared-heap-deliberately}

`Heap.new` や `Shared.new` の呼び出しはすべてメモリ割り当てを伴います。短命なヒープ値を大量に生成するホットパスでは、次の選択肢を検討してください。

1. **ローカルバッファ** を反復間で再利用する。
2. **アリーナ**（`core.mem.arena.GenerationalArena`）— チャンク単位のピン留め拡張と $O(1)$ 一括リセットを備えた、非ジェネリックなバイトバンプアリーナです。

### 引数では `List<T>` より `&[T]` を優先する {#prefer-t-over-list-in-parameters}

`&List<T>` を受け取ると、呼び出し側が具体的な `List` を持っている必要が生じます。`&[T]` を受け取る方が汎用的であり、呼び出し側はスライス、配列、または `List` の部分範囲を渡せるようになります。

### サイズが既知なら事前割り当てを行う {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

対して、次の書き方もあります。

```verum
let out: List<_> = iter.map(transform).collect();   // size_hint() によって同様に適切なサイズを確保
```

イテレータが正確なサイズヒントを提供できる場合、後者の形式も同等になり得ます。両方をプロファイリングしてください。

## 非同期パフォーマンス {#async-performance}

### `Mutex` ガード内で `await` しない {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` は同期型であり OS スレッドをブロックします。`.await` ポイントを跨いでその `MutexGuard` を保持すると、ワーカースレッドがブロックされ他のタスクが直列化されてしまいます。必要な作業データを集めてガードを解放してから `await` してください。

```verum
// 非推奨
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // .await を跨いでワーカースレッドをブロックする
guard.commit(data);

// 推奨
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### CPU バウンドな処理には `spawn_blocking` を使う {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

スレッドプールのスレッドを予約するため、非同期エグゼキュータは他のタスクの処理を継続できます。

### 適切なエグゼキュータを選ぶ {#pick-the-right-executor}

`verum.toml` の `[runtime].async_scheduler` で非同期スケジューラを設定します。デフォルトは `work_stealing` です（`multi_threaded` も利用可能です）。レイテンシに敏感なシングルスレッドのワークロード（ゲーム、GUI、組み込み）では `single_threaded` を選択してください — タスク起床ごとのスレッド間同期オーバーヘッドが取り除かれます。

## 検証パフォーマンス {#verification-performance}

### SMT 証明をキャッシュする {#cache-smt-proofs}

デフォルトで有効になっており、結果は証明義務の SMT-LIB フィンガープリントをキーとしてキャッシュされます。ビルドを跨いだキャッシュヒット率は通常約 85% です。確認コマンドは次のとおりです。

```bash
verum smt-stats
```

### 非有界な量化子を避ける {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` はソルバにトリガー合成を強います。可能な限り `forall x in 0..n. P(x)` のように量化子を有界にしてください。

### 共通の述語をリフレクト（reflect）する {#reflect-common-predicates}

10 行の述語を 50 箇所の異なる篩型へインライン展開する代わりに、リフレクトされた関数へ抽出してください。ソルバが証明義務を跨いでその公理を再利用できるようになります。

## コンパイル時間のパフォーマンス {#compile-time-performance}

クリーンビルドで `verum build` が遅い場合は次のように設定します。

```toml
[profile.dev]
codegen_units = 256      # 並列度を上げる
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` で時間の内訳を確認できます。典型的なホットスポットは次のとおりです。

- ジェネリクスを多用するコードにおける意味解析および CBGR エスケープ解析。
- 多数の `@verify(formal)` 関数が大きな証明義務を持つ場合の形式検証。
- LTO が `full` の場合のネイティブ AOT ローワリング（VBC から LLVM へ）。

## 関連項目 {#see-also}

- **[intrinsics](/ja/docs/stdlib/intrinsics)** — 低レベルなパフォーマンスプリミティブ。
- **[simd](/ja/docs/stdlib/simd)** — ポータブルなベクトル化。
- **[トラブルシューティング](/ja/docs/guides/troubleshooting)** — パフォーマンスが極端に悪いときの対処法。
- **[アーキテクチャ → ランタイムティア](/ja/docs/architecture/runtime-tiers)** — インタプリタ / AOT 実行モデル、CBGR 安全ティア、および 5 つのランタイムプロファイル。
