---
sidebar_position: 9
title: random — 暗号学的安全 vs 決定論的
description: 1 つの名前のもとに 2 種類の乱数生成器を用意し、mount 行で意図的に 1 度だけ選択できるようにします。
status: partial
locale: "ja"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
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

`core.random.secure` は、ランタイムの VBC 乱数操作（`@intrinsic("random_u64")` 経由で公開される `RandomU64`、および `RandomFloat`）を通じて OS の CSPRNG からエントロピーを取得します。Tier 0 インタプリタ実行と Tier 1 AOT の双方が、単一の検査済み OS CSPRNG 権限を通じてこれらの取得をローワリングします。

- **Linux** → `EINTR` 時に再試行する直接 `getrandom(2)` システムコール（libc 非依存）。
- **macOS** → `libSystem` 経由の `getentropy(3)`。
- **Windows** → `BCryptGenRandom`（Tier 0）/ `ProcessPrng`（Tier 1 AOT）。
- **その他のターゲット** → プロセス異常終了（クロックシードやユーザーランド PRNG へのフォールバックは行いません）。

浮動小数点の乱数取得では、暗号学的に生成された 64 ビット語の上位 53 ビットから `[0.0, 1.0)` の一様な IEEE 754 `Float` を抽出する（`(bits >> 11) * 2^-53`）ため、`[0.0, 1.0)` 内の表現可能なすべての二進有理数値が等確率となり、丸めによって `1.0` が生成されることはありません。範囲スケーリングされた `RandomFloat` 取得では、数値の `Float`/`Int` 境界が検証され（非数値オペランドは型不一致で拒否されます）、インタプリタとネイティブコード生成の双方で浮動小数点レジスタ型が保持されます。

失敗を返し得るバイトスライスへの取得を必要とする低レベルなランタイムやアロケータのコード（`core.mem.init_encoding_keys` におけるヒープポインタ符号化鍵のシード生成など）は、`core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>` を呼び出します。Linux では直接 `getrandom(2)` システムコールを発行し、Windows では `BCryptGenRandom` を呼び出し、macOS では `core.sys.darwin.libsystem.safe_getentropy(buf, len)` を使って 256 バイト単位で取得します。`safe_getentropy` は Tier 0 と Tier 1 AOT の双方で `@intrinsic("sys_getentropy", buf, len)` を経由してディスパッチされ、`0 <= len <= 256` および `len > 0` 時の非ヌル `buf` を検証します。Tier 1 AOT の `verum_sys_getentropy` はターゲットトリプルごとの OS エントロピー（Darwin の `getentropy` + `__error`、Linux の `-EINTR` を再試行する直接インライン `SYS_GETRANDOM` システムコールループ、Windows の `ProcessPrng`、未対応ターゲットでは `-ENOSYS`）を使用し、ゼロ埋めスタブや文書化された OS ABI 以外の libc を一切使いません。

これらの OS CSPRNG はハードウェアエントロピー（x86 の RDRAND、ARM の `arch_get_random_*`、PMU 乱数、物理割り込み）から再シードされ、`NIST SP 800-90B` の乱数ビット生成器要件を満たしています。

### ランダムなバイト列が必要な場合 {#when-you-need-random-bytes}

ほとんどの場合、直接生成する必要はありません。高レベル API が自動的に処理します。

- `X25519.generate_secret_key()` — CSPRNG を使用します。
- `ml_kem_keygen(variant)` — CSPRNG を使用します。
- `ml_dsa_sign(...)` — ヘッジ付き署名（hedged signing）のために CSPRNG を使用します。

カスタムプロトコル用のナンス生成など、生のランダムバイト列が直接必要な場合は、`core.random.secure` のヘルパーを使用してください。

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // 固定長形式
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // 可変長インプレース形式

let salt: List<Byte> = secure_random_bytes(16); // 新規割り当てを行う便利関数
```

これら 3 つはいずれも `core.random.secure` 内の自由関数です。長さ `n` のリストを構築するには `List.from_elem(value, n)` を使用してください。`fill_secure` が埋めるのはその長さ分です（`buf.len()` を読み取るため、`with_capacity` で作成した長さゼロのリストは空のまま返ってきます）。

固定長の鍵やナンスには `fill_secure_array<N>` を使用し、宣言された長さを `N` として渡します。既存のリストを埋めるには `fill_secure` を、安全なランダムバイト列を `n` バイト格納した新しい `List<Byte>` を確保するには `secure_random_bytes(n)` を使用します。OS エントロピーの取得に失敗した場合、いずれの関数も呼び出し元に制御を返す前にプロセスを終了させます。したがって、鍵やナンスの生成器は必要な取得がすべて成功した後にのみ結果を公開します。

### 使用してはならないもの {#what-not-to-use}

暗号目的で `core.random.deterministic` やその他のユーザーランド PRNG を**決して使用しないでください**。それらは決定論的で再現可能であり、速度のために最適化されています — シミュレーションやテストには最適ですが、暗号用途では致命的です。

経験則：**出力が鍵、ナンス、IV、ソルト、または署名用乱数として使われる可能性がある場合はすべて**、`core.random.secure`（または失敗を返し得る低レベルな OS エントロピー取得には `core.sys.common.random_bytes`）から取得しなければなりません。

### 失敗は黙殺されない {#failure-is-not-silent}

安全な乱数の要求は、成功するかプロセスを停止するかのどちらかです。PRNG へのフォールバックや「ベストエフォート」の経路は意図的に存在しません。呼び出し元が安全な乱数を要求するのは、鍵、ナンス、ソルト、またはセッショントークンがそれに依存しているからであり、推測可能な応答は無応答よりも悪い結果をもたらします — 静かに失敗してあらゆるテストを通過し、開発者ではなく攻撃者によって発見されてしまうからです。

### バイトコードのワイヤエンコーディングと検査付き符号なし演算 {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **`0xFF` エスケープ付きワイヤエンベロープ。** `RandomU64` および `RandomFloat` は長さプレフィックス付きの `0xFF` エスケープ拡張オペコードエンベロープ内にエンコードされ、デコーダはエンベロープ内の余剰オペランドバイトを拒否します。従来のエスケープされていない生 RNG オペコードは移行目的でのみデコード可能であり、再エンコードされるまで実行前に拒否されます。
- **検査付き符号なし除算および剰余。** VBC インタプリタとネイティブ AOT ローワリングの双方で、符号なし整数除算および剰余（`UDivI` および `UModI`）はインライン整数、ボックス化 64 ビット整数、128 ビット整数にわたってオペランド型を検査します。狭い 64 ビット符号なし整数と 128 ビットオペランドを混在させる場合、64 ビットのビットパターンはゼロ拡張され（符号拡張ではなくビット 63 を保持）、非整数オペランドは型不一致エラーを発生させ、ゼロ除算はクリーンにゼロ除算エラーを送出します。

## `core.random.deterministic` {#core-random-deterministic}

再現可能な生成器（PCG、XorShift128+、SplitMix64）および確率分布（一様分布、正規分布、指数分布）、さらにシャッフルと順列のユーティリティを提供します。純粋な Verum で書かれており、`RandomKey` によってストリームを関数的かつ並列化可能にします。

## 関連項目 {#see-also}

- [`core.subtle`](/ja/docs/stdlib/subtle) — 定数時間比較とゼロ化
- [`core.hash`](/ja/docs/stdlib/hash) — 保証内容ごとに分類されたダイジェスト
