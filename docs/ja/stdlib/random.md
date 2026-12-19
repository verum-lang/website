---
sidebar_position: 9
title: random — 暗号学的安全 vs 決定論的
description: 1 つの名前のもとに 2 種類の乱数生成器を用意し、mount 行で意図的に 1 度だけ選択できるようにします。
status: partial
locale: "ja"
canonicalId: "stdlib/random"
canonicalSha256: "69746090962eba86"
slug: "/ja/docs/stdlib/random"
---

# `core.random` — 保証内容によって分離された乱数機能 {#core-random-randomness-split-by-the-guarantee-it-carries}

ここには 2 種類の乱数生成器が存在し、誤った方を選ぶと静かで完全な失敗につながります。テストでもデバッガでも、出力は同じようにランダムに見えるためです。これらは 1 つの名前のもとに並べて配置されており、`mount` 行で意図的に 1 度だけ選択するようになっています。

| モジュール | 保証 | 用途 |
|---|---|---|
| `core.random.secure` | 過去の出力をどれだけ見た攻撃者に対しても予測不可能 | 秘密に関わるあらゆる生成：鍵、ナンス、IV、ソルト、セッショントークン、鍵共有のブラインド値、リセットトークン |
| `core.random.deterministic` | 1 つのシードからストリーム全体を厳密に再現可能 | モンテカルロ法、シミュレーション、プロパティテスト、シャッフル、テンソル初期化 |

## 選択のルール {#the-choice-rule}

攻撃者に値を予測させてはならない場合は `secure` を使用してください。同じシードから実行を再現できなければならない場合は `deterministic` を使用してください。両方を必要とするものは存在しません — 予測不可能でなければならない乱数は、決して再現可能であってはならないからです。

速度は `deterministic` を選ぶ理由にはなりません。プラットフォームの CSPRNG は 1 回のシステムコールをバッファ全体に償却でき、実際のプロトコルが生成する乱数量はハッシュ計算量に比べてはるかに少ないためです。

`deterministic`（PCG、XorShift128+、SplitMix64）の出力をいくつか観測すると内部状態が明らかになります。これこそが秘密情報に一切使えない理由であり、同時に再現可能なシミュレーションに有用である理由そのものです。

## `core.random.secure` {#core-random-secure}

このライブラリ内で乱数を必要とするすべての暗号プリミティブは、ランタイム組み込み関数 `verum.rng.fill_secure` を呼び出します。これはプラットフォームごとに次のようにバインドされています。

- **Linux / Android** → `getrandom(2)` システムコール。
- **macOS / iOS** → `arc4random_buf`（ChaCha20 ベースの CSPRNG）。
- **Windows** → `BCryptGenRandom(BCRYPT_USE_SYSTEM_PREFERRED_RNG)`。
- **BSD 系** → `getrandom(2)` または `arc4random_buf`。

これらはカーネル/OS の CSPRNG であり、ハードウェアエントロピー（x86 の RDRAND、ARM の `arch_get_random_*`、PMU 乱数、物理割り込み）から再シードされます。`NIST SP 800-90B` の乱数ビット生成器要件を満たしています。

### ランダムなバイト列が必要な場合 {#when-you-need-random-bytes}

ほとんどの場合、直接生成する必要はありません。高レベル API が自動的に処理します。

- `X25519.generate_secret_key()` — CSPRNG を使用します。
- `ml_kem_keygen(variant)` — CSPRNG を使用します。
- `ml_dsa_sign(...)` — ヘッジ付き署名（hedged signing）のために CSPRNG を使用します。

どうしても生のランダムバイト列が必要な場合（たとえば、ライブラリが直接サポートしていないプロトコル用にナンスを生成する場合）は次のようにします。

```verum
fn generate_nonce() -> [Byte; 12] {
    let filled = @intrinsic("verum.rng.fill_secure", 12);
    let mut nonce: [Byte; 12] = [0; 12];
    let mut i = 0;
    while i < 12 { nonce[i] = filled[i]; i = i + 1; }
    nonce
}
```

一般的なケース向けに、`core.random.secure` は組み込み関数の上に構築された使いやすいヘルパーを公開しています。

```verum
mount core.random.secure.{fill_secure, fill_secure_array};
mount core.collections.{List};

let mut nonce: [Byte; 12] = [0 as Byte; 12];
fill_secure_array<12>(&mut nonce);   // 固定長形式

let mut buf: List<Byte> = List.from_elem(0 as Byte, 32);
fill_secure(&mut buf);               // 可変長形式
```

どちらも `core.random.secure` 内の自由関数です。長さ `n` のリストを構築するには `List.from_elem(value, n)` を使用してください。`fill_secure` が埋めるのはその長さ分です（`buf.len()` を読み取るため、`with_capacity` で作成した長さゼロのリストは空のまま返ってきます）。

固定長の鍵やナンスには `fill_secure_array<N>` を使用し、宣言された長さを `N` として渡します。リストには `fill_secure` を使用します。OS エントロピーの取得に失敗した場合、どちらの関数も呼び出し元に制御を返す前にプロセスを終了させます。したがって、鍵やナンスの生成器は必要な取得がすべて成功した後にのみ結果を公開します。

### 使用してはならないもの {#what-not-to-use}

暗号目的で `core.random.deterministic` やその他のユーザーランド PRNG を**決して使用しないでください**。それらは決定論的で再現可能であり、速度のために最適化されています — シミュレーションやテストには最適ですが、暗号用途では致命的です。

経験則：**出力が鍵、ナンス、IV、ソルト、または署名用乱数として使われる可能性がある場合はすべて**、`verum.rng.fill_secure` から取得しなければなりません。

### 失敗は黙殺されない {#failure-is-not-silent}

安全な乱数の要求は、成功するかプロセスを停止するかのどちらかです。PRNG へのフォールバックや「ベストエフォート」の経路は意図的に存在しません。呼び出し元が安全な乱数を要求するのは、鍵、ナンス、ソルト、またはセッショントークンがそれに依存しているからであり、推測可能な応答は無応答よりも悪い結果をもたらします — 静かに失敗してあらゆるテストを通過し、開発者ではなく攻撃者によって発見されてしまうからです。

## `core.random.deterministic` {#core-random-deterministic}

再現可能な生成器（PCG、XorShift128+、SplitMix64）および確率分布（一様分布、正規分布、指数分布）、さらにシャッフルと順列のユーティリティを提供します。純粋な Verum で書かれており、`RandomKey` によってストリームを関数的かつ並列化可能にします。

## 関連項目 {#see-also}

- [`core.subtle`](/ja/docs/stdlib/subtle) — 定数時間比較とゼロ化
- [`core.hash`](/ja/docs/stdlib/hash) — 保証内容ごとに分類されたダイジェスト
