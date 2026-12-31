---
sidebar_position: 9
title: "random — 暗号学的安全 vs 決定論的"
description: "暗号学的に安全な OS エントロピー（core.random.secure）と、再現可能な関数的・状態付き PRNG および確率分布（core.random.deterministic）をマウントパスで明確に分離します。"
status: partial
status_detail: "OS CSPRNG ヘルパー（core.random.secure）および決定論的 PRNG、確率分布、順列、シャッフル（core.random.deterministic）は core-tests/random/{secure,deterministic} および core-tests/math/random にわたりインタプリタ上でカバーされています。ネイティブ AOT のクロスプラットフォームパリティは引き続き追跡対象です。"
locale: "ja"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/ja/docs/stdlib/random"
---

# `core.random` — 暗号学的乱数と決定論的乱数 {#core-random-cryptographic-and-deterministic-randomness}

`core.random` は **Ring 1.5（byte-primitive）** に位置し、意図的に**ルート再エクスポートを持たない** 2 つのサブモジュールへ乱数機能を分割しています。これにより、すべての呼び出し元が `mount` 行で安全性保証を明示的に宣言することが強制されます。

## 乱数モジュールの選択 {#choosing-a-randomness-module}

| モジュール | 保証 | シード指定 / 再現性 | 失敗モード | 用途 |
| --- | --- | --- | --- | --- |
| `core.random.secure` | 過去の出力を任意の数だけ観測した攻撃者に対しても予測不可能（OS CSPRNG）。 | 不可 | フェイルクローズ：OS エントロピー取得に失敗するとプロセスを終了（PRNG へのフォールバックは決して行わない）。 | 鍵、ナンス、IV、ソルト、セッショントークン、鍵共有ブラインド値、パスワードリセットトークン。 |
| `core.random.deterministic` | 明示的な `UInt64` シードからの厳密なストリーム再現。並列タスク向けの関数的分割可能鍵。 | 可 | 純粋計算（無効な分布パラメータに対するアサーション）。 | モンテカルロシミュレーション、プロパティテスト、ゲーム、シャッフル、再現可能な数値サンプリング。 |

:::warning{title="選択のルール"}
攻撃者に予測されてはならない出力には `core.random.secure` を使用してください。シードから実行を再現できなければならない場合は `core.random.deterministic` を使用してください。`XorShift128` や `PCG` の出力を数個観測するだけで内部状態が露出するため、鍵、ナンス、ソルト、またはトークンに `core.random.deterministic` を決して使用しないでください。
:::

## クイックスタート {#quick-start}

`core.random.secure` を介して OS CSPRNG から予測不可能な整数を抽出し、`core.random.deterministic` を介して再現可能なシード付きストリームや独立した PCG サブストリームを構築します。

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — OS CSPRNG {#core-random-secure-operating-system-csprng}

`core.random.secure` は `@intrinsic("random_u64")`（およびランタイムの `RandomU64` / `RandomFloat` VBC 命令）を介してプラットフォームの CSPRNG からバイトバッファを直接埋めます。

- **Linux:** `EINTR` をリトライする直接 `getrandom(2)` システムコール（libc 不使用）。
- **macOS:** `libSystem` 経由の `getentropy(3)`。
- **Windows:** `BCryptGenRandom`（インタープリタ）/ `ProcessPrng`（ネイティブ AOT）。
- **未サポートターゲット:** 即座にプロセスをアボート（時刻シードやユーザー空間フォールバックは一切行わない）。

失敗し得るバイトスライス抽出を必要とする低レベルランタイムコードでは `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>` を使用します。

### セキュア API リファレンス {#secure-api-reference}

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | `buf.len()` バイトすべてを新しい OS CSPRNG バイト列でインプレース上書きします。長さゼロのリストは何もしません（`List.with_capacity(n)` だけではなく `List.from_elem(0_u8, n)` を使用してください）。 |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | スタック確保された固定長バイト配列を `buf.len()` バイトの CSPRNG バイト列で上書きします。 |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | 任意の可変バイトスライス（または部分スライス）を新しい OS CSPRNG バイト列でインプレース上書きします。 |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | `n` バイトの新しい CSPRNG バイト列を格納した `List<Byte>` を確保して返します（`n <= 0` の場合は空の `List` を返します）。 |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | OS CSPRNG から暗号学的に安全な符号なし整数を 1 つ抽出します。 |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | 棄却サンプリングにより `[0, bound)` 上の一様で偏りのない暗号学的に安全な整数を抽出します（`bound <= 1_u64` の場合は `0_u64` を返します）。 |

高レベル暗号 API（`X25519.generate_secret_key()`、`ml_kem_keygen`、`ml_dsa_sign`）は内部で CSPRNG から取得します。独自のナンス、ソルト、またはトークンを構築する際は `core.random.secure` を直接呼び出してください。

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### ランタイム、ハードウェアエントロピー、およびワイヤエンコーディング保証 {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **ハードウェア支援 OS CSPRNG:** プラットフォームの CSPRNG はハードウェアエントロピー源（x86 の RDRAND、ARM エントロピー命令、および OS 割り込みプール）から再シードされ、NIST SP 800-90B 要件を満たします。
- **IEEE 754 一様浮動小数点数抽出:** ランタイムの `RandomFloat` 抽出は 53 個の暗号学的ビットから `(bits >> 11) * 2^-53` を計算するため、`[0.0, 1.0)` 内のすべての表現可能な二進小数値が一様に出現し、丸めによって `1.0` が生成されることはありません。範囲スケーリングされた抽出は、インタープリタとネイティブ AOT ローワリングの双方で数値境界を検証します。
- **フェイルクローズコントラクト:** OS エントロピーを取得できない場合、ランタイムは部分的または脆弱なバイト列を返すのではなく終了します。
- **`0xFF` エスケープ VBC ワイヤエンベロープ:** `RandomU64` および `RandomFloat` は長さプレフィックス付き `0xFF` エスケープ拡張オペコードエンベロープ内にエンコードされ、実行前に末尾オペランドバイトやレガシーの非エスケープオペコードを拒否します。

## `core.random.deterministic` — 再現可能な PRNG と確率分布 {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` は純粋 Verum で実装されており、2 つのスタイルをサポートします。

1. **関数的分割可能鍵（`RandomKey`）** — 共有可変状態なしで決定論的並列サンプリングを行うために独立したサブ鍵へ分割する JAX スタイルの 128 ビット鍵。
2. **命令型状態付き生成器（`XorShift128`、`PCG`、`Rng`）** — 逐次ループ向けの可変生成器。

*(内部的に、`RandomKey` と `XorShift128` はシード展開と鍵分割のために非公開の SplitMix64 ミキシング関数を使用します。SplitMix64 は内部ヘルパーであり公開型ではありません。)*

### 生成器と鍵 {#generators-and-keys}

#### `RandomKey`（関数的 128 ビット鍵） {#randomkey-functional-128-bit-key}

| メソッド | シグネチャ | 説明 |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | 64 ビットシードを 128 ビット `RandomKey` に展開します。 |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | 2 つの独立したサブ鍵に分割します。サンプリング前に必ず分割し、2 回の抽出に同じ鍵を渡さないでください。 |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | `n` 個の独立したサブ鍵を生成します（並列ワーカーやベクトル化サンプル用）。 |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | ステップインデックスまたはワーカー ID を決定論的に新しいサブ鍵へ混合します。 |

#### `XorShift128`（状態付き XorShift128+、周期 $2^{128} - 1$） {#xorshift128-stateful-xorshift128-period-2-128-1}

| メソッド | シグネチャ | 説明 |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | 64 ビットシードから状態を初期化します。 |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 次の 64 ビット符号なしワード。 |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `[0.0, 1.0)` 上の一様 `Float`（53 ビット）。 |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | `[0.0, 1.0)` 上の一様 `Float32`（24 ビット）。 |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | 棄却サンプリングによる `[0, bound)` 上の偏りのない整数（`bound == 0` のときは `0`）。 |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | 最上位ビットからの一様 `Bool`。 |

#### `PCG`（独立ストリーム付き PCG-XSH-RR 32/64） {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| メソッド | シグネチャ | 説明 |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | PCG ストリームを初期化します（`inc = (stream << 1) \| 1`）。異なる `stream` ID は同じ `seed` でも統計的に独立した列を生成します。 |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | 次の 32 ビット置換出力。 |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | 2 回の `next_u32()` 抽出から組み立てられた 64 ビットワード。 |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `[0.0, 1.0)` 上の一様 `Float`。 |

#### `Rng`（`RandomKey` 上の命令型ラッパー） {#rng-imperative-wrapper-over-randomkey}

`Rng` は `RandomKey` をラップし、抽出ごとに自動的に分割します。

- コンストラクタ：`Rng.new(seed: UInt64) -> Self`、`Rng.from_key(key: RandomKey) -> Self`、`next_key(&mut self) -> RandomKey`。
- サンプリングメソッド：`uniform_01(&mut self) -> Float`、`uniform(&mut self, low: Float, high: Float) -> Float`、`normal_01(&mut self) -> Float`、`normal(&mut self, mean: Float, std: Float) -> Float`、`exponential(&mut self, rate: Float) -> Float`、`bernoulli(&mut self, p: Float) -> Bool`、`uniform_int(&mut self, bound: UInt64) -> UInt64`、`permutation(&mut self, n: USize) -> List<USize>`、`shuffle<T: Copy>(&mut self, v: &mut List<T>)`。

### 確率分布 {#probability-distributions}

17 個の関数的分布サンプラーはすべて `RandomKey` を消費します。

| 関数 | シグネチャ | 分布と備考 |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | `[0.0, 1.0)` 上の連続一様分布。 |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | `[low, high)` 上の連続一様分布。 |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | 棄却サンプリングによる `[0, bound)` 上の離散一様分布。 |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | `[low, high)` 上の離散一様分布。 |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Box-Muller 変換による標準正規分布 $\mathcal{N}(0, 1)$。 |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | 正規分布 $\mathcal{N}(\text{mean}, \text{std}^2)$。 |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | `[low, high]` 上の棄却サンプリング正規分布。`max_attempts` 後は最後の抽出値をクランプ。 |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | レート $\lambda$（平均 $1/\lambda$）の指数分布。 |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | 確率 `p` で `true` を返す単一試行。 |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` 回の独立ベルヌーイ試行。 |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | 最初の成功までの失敗回数。`0.0 < p && p <= 1.0` をアサート（`p == 1.0` のときは `0` を返します）。 |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poisson($\lambda$)。$\lambda < 30$ では Knuth アルゴリズム、$\lambda \ge 30$ では正規棄却法。`lambda >= 0.0` をアサート。 |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Ahrens-Dieter ($\alpha < 1$) および Marsaglia-Tsang ($\alpha \ge 1$) による Gamma($\alpha, \beta$)。`shape > 0.0 && rate > 0.0` をアサート。`core.math.special.gamma` との衝突を避けるため `gamma_sample` と命名。 |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | 2 つの独立なガンマ標本からの `[0, 1]` 上の Beta($\alpha, \beta$)。 |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | `gamma_sample(key, k / 2.0, 0.5)` による $\chi^2(k)$。 |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | 自由度 $\nu$ のスチューデントの $t$ 分布。 |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | 逆 CDF による Cauchy($x_0, \gamma$)。 |

### シャッフル、順列、およびサンプリング {#shuffling-permutations-and-sampling}

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | `0..n` の一様 Fisher-Yates 順列。 |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | インプレース Fisher-Yates シャッフル。 |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | `v` からの単一の一様要素抽出。 |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | 重複ありで `n` 個の独立標本を抽出。 |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `permutation` を介した重複なしの `n` 個の標本抽出。`n <= v.len()` をアサート。 |

### 再現可能なモンテカルロ法の例 {#reproducible-monte-carlo-example}

`RandomKey.fold_in` を使用すると、実行順序や並列性に関わらず各試行に独立したサブ鍵が与えられます。

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // 実行間でビット単位で同一

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="RandomKey を決して再利用しないこと"}
`RandomKey` 値は可変カーソルではなく決定論的シードです。2 回の抽出に同じ鍵を渡す（`uniform_01(key)` と `uniform_01(key)`）と同一の数値が生成されます。常に `split()`、`split_n(n)`、または `fold_in(tag)` で新しいサブ鍵を導出してください。
:::

### 命令型マルチストリーム `PCG` と `Rng` シャッフル {#imperative-multi-stream-pcg-and-rng-shuffling}

逐次ループや独立したワーカーストリームを記述する場合は、異なる `stream` ID を持つ `PCG` を使用するか、鍵分割を自動的に管理する `Rng` を使用してください。

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // 同じシードから 2 つの独立した PCG ストリームを作成。
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // 状態付き Rng は抽出ごとに内部の RandomKey を自動的に分割する。
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## ステータス {#status}

| ファイル | ステータス | 備考 |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — インタプリタ下で `fill_secure`、`fill_secure_array`、`fill_secure_slice`、`secure_random_bytes`、`secure_u64`、`secure_u32`、および偏りのない `secure_range` をカバー。 |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) および [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — インタプリタ下で `RandomKey`、`XorShift128`、マルチストリーム `PCG`、`Rng`、すべての分布サンプラー、順列、シャッフル、およびサンプリングをカバー。 |

## 関連項目 {#see-also}

- [`core.id`](/ja/docs/stdlib/id) — UUID、ULID、NanoID、および Snowflake 識別子生成器。
- [`core.subtle`](/ja/docs/stdlib/subtle) — 定数時間比較およびシークレットのゼロ化。
- [`core.hash`](/ja/docs/stdlib/hash) — 暗号学的および非暗号学的ダイジェスト。
- [`core.math`](/ja/docs/stdlib/math) — 初等関数、定数、およびテンソルサンプリング。
