---
sidebar_position: 9
title: "random — secure と deterministic"
description: "1 つの名前の下に 2 種類の乱数を配置し、`mount` 行で意図的に一度だけ選択できるようにします。"
locale: "ja"
canonicalId: "stdlib/random"
canonicalSha256: "7129fac76f0ea2a4"
slug: "/ja/docs/stdlib/random"
---

# `core.random` — 保証内容で分割された乱数生成 {#core-random-randomness-split-by-the-guarantee-it-carries}

ここには 2 種類の乱数生成が存在し、選択を誤ると静かな、しかし完全な失敗につながります。どちらの出力もテストやデバッガ上では同じようにランダムに見えるためです。これらは 1 つの名前の下に並べて配置されており、`mount` 行で意図的に一度だけ選択できるようになっています。

| モジュール | 保証内容 | 用途 |
|---|---|---|
| `core.random.secure` | 過去の出力をどれほど観測した攻撃者に対しても予測不可能 | 秘密を伴うすべての生成：鍵、ノンス、IV、ソルト、セッショントークン、鍵共有ブラインディング、リセットトークン |
| `core.random.deterministic` | シードによりストリーム全体を厳密に再現可能 | モンテカルロ法、シミュレーション、プロパティテスト、シャッフル、テンソル初期化 |

## 選択ルール {#the-choice-rule}

攻撃者が値を予測できてはならない場合は、`secure` を使用してください。実行をシードから再現可能にする必要がある場合は、`deterministic` を使用してください。その両方を必要とするものは存在しません — 予測不可能でなければならない生成が再現可能であることはあり得ないためです。

速度は `deterministic` を選ぶ理由にはなりません。プラットフォームの CSPRNG はバッファに対して償却された 1 回のシステムコールしかコストがかからず、実際のプロトコルはすべて、ハッシュ計算する量よりもはるかに少ない乱数しか消費しません。

`deterministic`（PCG、XorShift128+、SplitMix64）の出力をいくつか観測するとその内部状態が判明します。これが秘密情報に一切使えない理由であり、同時に再現可能なシミュレーションに有用である理由でもあります。

## `core.random.secure` {#core-random-secure}

このライブラリ内で乱数を必要とするすべての暗号プリミティブは、ランタイム組み込み関数 `verum.rng.fill_secure` を呼び出します。これはプラットフォームごとに次のように束縛されています：

- **Linux / Android** → `getrandom(2)` システムコール。
- **macOS / iOS** → `arc4random_buf`（ChaCha20 ベースの CSPRNG）。
- **Windows** → `BCryptGenRandom(BCRYPT_USE_SYSTEM_PREFERRED_RNG)`。
- **BSD 系** → `getrandom(2)` または `arc4random_buf`。

これらはカーネル／OS の CSPRNG であり、ハードウェアエントロピー（x86 上の RDRAND、ARM 上の `arch_get_random_*`、PMU 乱数性、物理割り込み）から再シードされます。`NIST SP 800-90B` の乱数ビット生成器要件を満たしています。

### 乱数バイト列が必要なとき {#when-you-need-random-bytes}

ほとんどの場合、直接必要になることはありません — 高レベル API が内部で処理します：

- `X25519.generate_secret_key()` — CSPRNG を使用します。
- `ml_kem_keygen(variant)` — CSPRNG を使用します。
- `ml_dsa_sign(...)` — ヘッジ付き署名（hedged signing）に CSPRNG を使用します。

（ライブラリが直接サポートしていないプロトコル向けのノンス生成など）生の乱数バイト列が本当に必要な場合は次のようにします：

```verum
fn generate_nonce() -> [Byte; 12] {
    let filled = @intrinsic("verum.rng.fill_secure", 12);
    let mut nonce: [Byte; 12] = [0; 12];
    let mut i = 0;
    while i < 12 { nonce[i] = filled[i]; i = i + 1; }
    nonce
}
```

一般的なケース向けに、`core.random.secure` はこの組み込み関数上に構築された人間工学的なヘルパを公開しています：

```verum
mount core.random.secure.{fill_secure, fill_secure_array};
mount core.collections.{List};

let mut nonce: [Byte; 12] = [0 as Byte; 12];
fill_secure_array<12>(&mut nonce);   // 固定長形式

let mut buf: List<Byte> = List.from_elem(0 as Byte, 32);
fill_secure(&mut buf);               // 動的長形式
```

どちらも `core.random.secure` の自由関数です。長さ `n` のリストを構築するには `List.from_elem(value, n)` を使用してください。`fill_secure` が埋めるのはその長さ分です（`buf.len()` を読み取るため、`with_capacity` で作成した長さ 0 のリストは空のまま返ります）。

固定長の鍵やノンスには `fill_secure_array<N>` を使用し、宣言された長さを `N` として渡してください。リストには `fill_secure` を使用してください。OS エントロピーの取得に失敗した場合、どちらの関数も呼び出し元へ戻る前にプロセスを終了します。したがって鍵およびノンス生成器は、必要な取得がすべて成功した後にのみ結果を公開します。

### 使用してはならないもの {#what-not-to-use}

暗号目的で `core.random.deterministic` やその他のユーザーランド PRNG を**使用しないでください**。それらは決定論的で再現可能であり、速度のために最適化されています — シミュレーションやテストには最適ですが、暗号にとっては致命的です。

経験則として、**出力が鍵、ノンス、IV、ソルト、または署名乱数として使われる可能性がある場合は、必ず `verum.rng.fill_secure` から取得しなければなりません**。

### 失敗は黙殺されない {#failure-is-not-silent}

安全な乱数の要求は、成功するかプロセスが停止するかのどちらかです。意図的に PRNG フォールバックや「ベストエフォート」パスは用意されていません。呼び出し側が安全な乱数を要求するのは、鍵、ノンス、ソルト、セッショントークンがそれに依存しているからであり、推測可能な答えは答えがないよりも悪い結果（静かに失敗し、すべてのテストを通り抜け、我々ではなく攻撃者によって発見される事態）を招くためです。

## `core.random.deterministic` {#core-random-deterministic}

再現可能な生成器（PCG、XorShift128+、SplitMix64）と確率分布（一様、正規、指数）、さらにシャッフルおよび順列ユーティリティを提供します。pure Verum で書かれており、`RandomKey` によってストリームを関数的かつ並列化可能にします。

## 関連項目 {#see-also}

- [`core.subtle`](/ja/docs/stdlib/subtle) — 定数時間比較とゼロ化
- [`core.hash`](/ja/docs/stdlib/hash) — 保証内容ごとに分類されたダイジェスト
