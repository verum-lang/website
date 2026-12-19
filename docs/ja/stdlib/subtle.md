---
sidebar_position: 8
title: "subtle — 定数時間演算・ゼロクリア"
description: "タイミングを漏らさない、消去を省略しないといった「機械がしてはならないこと」によって定義される演算。"
locale: "ja"
canonicalId: "stdlib/subtle"
canonicalSha256: "1dd77c3bb41a1630"
slug: "/ja/docs/stdlib/subtle"
---

# `core.subtle` — 「起きてはならないこと」によって定義される演算 {#core-subtle-operations-defined-by-what-must-not-happen}

通常のコードは、計算する値によって仕様が決まります。ここで扱う演算は、計算中に何が起きては**ならないか**によって定義されます。そのため、一見明快な書き換えでも、これらを静かに破壊してしまうことがあります。

* `constant_time` — 実行時間が秘密データに依存しない比較と選択。2 つのバイト列に対する `==` は最初の不一致で終了するため、その実行時間から一致したプレフィックス長が明らかになり、1 バイトずつ MAC タグを偽造するのに十分な情報となります。
* `zeroize` — 最適化に消されないメモリ消去。コンパイラは二度と読み取られないメモリへの書き込みを削除することがありますが、解放前に鍵を消去する処理はまさにこのパターンに該当します。

乱数生成は [`core.random`](/ja/docs/stdlib/random) に移行しました。そちらでは CSPRNG と再現可能な生成器を明示的に選択できます。

暗号プログラムに不可欠な 3 つのプリミティブを 1 つのモジュールにまとめています。いずれも小さな機能ですが不可欠であり、誤った代替手段（通常の `==`、デバッグ向けのクリア処理、ユーザーランド RNG）を使うことが、実際の暗号システム侵害の原因になります。

## なぜこの 2 つなのか {#why-these-two}

| 用途 | 失敗する素朴な代替手段 | 使用すべき機能 |
|---|---|---|
| 秘密のバイトスライスとユーザー入力を比較する | `==` | [`constant_time_eq`](#constant-time-equality) |
| ドロップ前に秘密バイト列をメモリから消去する | `= 0` / `memset` | `verum.mem.zeroise` 組込み関数 — [Zeroise](#zeroise-clearing-secrets-from-memory) を参照 |
| 暗号学的に安全な乱数バイト列を生成する | `rand.random`, `Math.random()` | `verum.rng.fill_secure` 組込み関数 |

共通する本質は、いずれの代替手段も見た目は正しく、テストも通過するものの、本番環境で現実的な攻撃にさらされると秘密を漏洩してしまうという点です。

---

## 定数時間等価比較 {#constant-time-equality}

### 問題 {#the-problem}

リクエストに添付された HMAC タグを検証する場面を考えます。素朴なチェックは次のようになります。

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

現代の CPU では、バイトスライスに対する `==` は最初の不一致で短絡終了します。この関数にかかる時間は、一致するプレフィックスの長さに比例します。

- 0 バイト一致 → 約 1 ns
- 1 バイト一致 → 約 2 ns
- 2 バイト一致 → 約 3 ns
- ...

多数のプローブで応答時間を計測する攻撃者は、先頭バイトから順に 1 バイトずつタグを特定できます。32 バイトの MAC（256 ビットの安全性）は、リモートサーバーへの約 32 × 256 = 8192 回のプローブで破られてしまい、実環境でも実行可能です。

この攻撃は机上の空論ではありません。[Xbox 360 の署名鍵復元](https://www.youtube.com/watch?v=9Jrht_UwA7o)、[Lucky 13 TLS 攻撃](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack)、[OpenSSL ECDSA に対するタイミング攻撃](https://eprint.iacr.org/2018/367)は、いずれもこの種類のタイミングサイドチャネルを利用しています。

### 解決策 {#the-fix}

`constant_time_eq(a, b)` は、最初の不一致がどこにあるかにかかわらず同じ時間で実行されます。実装は次のとおりです。

```verum
pub fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

主な特性は次のとおりです。

1. **短絡終了しない。** ループは条件にかかわらず必ず `a.len()` 回反復します。
2. **`diff` への XOR 累積。** すべてのバイトが一致した場合に限り `diff` は `0` になります。最後に `diff == 0` を評価する箇所だけが、結果が定数時間ドメインを出る唯一の地点です。
3. **長さチェックは秘密ではない。** 攻撃者は自分で送信したプローブの長さをすでに知っているため、長さ不一致での早期リターンは未知の情報を漏らしません。

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// 2 つのスライスの長さが等しく、かつすべてのバイトが一致する場合に限り true を返す。
/// 入力内容にかかわらず実行時間は O(n)。
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// 定数時間の 3 値比較（strcmp と同様の -1 / 0 / +1）。
/// 多倍長整数暗号プリミティブにおける MPI 比較で使用される。
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

`@verify(constant_time)` 属性は、データ依存の分岐やメモリアクセスを再導入するような最適化をコード生成バックエンドが**拒否**するよう要求するものです。このアノテーション付きのリリースビルドでは、コンパイル時に制約が強制されます。

### 使用すべき場面 — 秘密を比較するあらゆる箇所 {#when-to-use-every-time-you-compare-secrets}

次の場面では必ず（`==` ではなく）`constant_time_eq` を使用してください。

- HMAC / Poly1305 / HKDF 出力タグを検証するとき。
- AEAD タグと計算値を比較するとき（AEAD 自体の `decrypt` は内部でこれを行っていますが、独自の複合暗号を組む場合は同様に呼び出す必要があります）。
- ECDSA / Ed25519 / ML-DSA 署名の「整数コンポーネント」を期待パターンと照合するとき。
- パスワードを検証するとき（ただしパスワードには HMAC よりも Argon2 などの*パスワードハッシュ*の方が適切です）。
- 証明書のフィンガープリントを確認するとき。
- そのほか暗号上の秘密（セッション鍵、ベアラートークンなど）を比較するとき。

### 使用すべきでない場面 {#when-not-to-use}

- **秘密ではないデータ** — ファイルパス、URL、ヘッダー名、プロトコル識別子。これらには `==` で十分であり高速です。
- **長さ自体が秘密**である、長さプレフィックス検証済みの不透明ブロブ — この場合は先に入力を共通サイズにパディングしてから比較してください。

### 簡単な例 — Cookie の署名検証 {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ `expected == *tag` にしてはいけない
}
```

### 例 — AEAD タグの検証（組み込み済み） {#example-verifying-an-aead-tag-done-for-you}

高水準 AEAD API（`Aes128Gcm.decrypt`、`ChaCha20Poly1305.decrypt`）はすでに内部で `constant_time_eq` を使用しています。呼び出しが必要になるのは、AEAD レイヤーより下位で作業する場合のみです。

### アルゴリズム — `diff == 0` が安全な理由 {#algorithm-why-diff-0-is-safe}

末尾の `diff == 0` チェックは 32 ビット整数から `Bool` を生成します。多くの CPU アーキテクチャでは、`CMP` + `SETE` により単一の非分岐命令列にコンパイルされます。コンパイラが条件ジャンプを挿入する可能性があるアーキテクチャでは、`@verify(constant_time)` 属性によってコード生成がビット演算（`diff |= (diff >> 16); diff |= (diff >> 8); …`）へローワリングされ、分岐なしが維持されます。

---

## Zeroise — メモリからの秘密消去 {#zeroise-clearing-secrets-from-memory}

### 問題 {#the-problem-1}

秘密を保持する値（秘密鍵、セッション鍵、パスワード）がスコープを抜けても、別の何かで上書きされるまでバイト列はメモリ上に残ります。ページングされたメモリはスワップ経由でディスクに書き出される可能性があり、コアダンプに含まれることもあり、押収デバイスに対する事後解析（フォレンジック分析）によって攻撃者に回収されるおそれがあります。

素朴な `buf = [0; 32]` では対策になりません。賢い最適化コンパイラは `buf` が以後読まれないことを見抜き、「デッドストア削除（DSE）」として消去処理ごと削除してしまいます。この問題はあらゆる言語の暗号コードで発生してきたため、OpenSSL は `OPENSSL_cleanse` を導入し、libsodium は `sodium_memzero` を、Rust は `zeroize` クレートを備えています。

### 解決策 {#the-fix-1}

`zeroise` 関数は次の性質を持ちます。

1. メモリにゼロを書き込む。
2. コンパイラから観測可能な副作用を持ち、DSE を防ぐ。
3. 利用可能な場合はプラットフォーム固有のシステムコール（`explicit_bzero`、`memset_s`、`SecureZeroMemory`）を理想的には使用する。

### 現在のパターン — 組込み関数 {#today-s-pattern-the-intrinsic}

コンパイラ組込み関数 `verum.mem.zeroise` は「省略禁止（don't elide）」ヒントを持ち、DSE を生き延びて、対応プラットフォームでは `explicit_bzero` / `memset_s` / `SecureZeroMemory` にローワリングされます。

```verum
fn wipe(buf: &mut [Byte; 32]) {
    @intrinsic("verum.mem.zeroise", buf);
}
```

安定したラッパーモジュール（`core.subtle.zeroize`）は本モジュールへの追加予定リストの上位にあります。実装されれば呼び出しは `zeroise(buf)` に集約されます。それまでは、この組込み関数が秘密消去の正規の方法です。

### ベストプラクティス — 多層防御 {#best-practices-defence-in-depth}

- **秘密の生存期間を短くする。** 鍵をスコープに留める時間を可能な限り短くしてください。使用直前に鍵ストアから読み込み、使用後すぐにゼロクリアします。
- **デバッグ出力しない。** 秘密型に対して `Debug` フォーマットを実装しないでください。将来の `@opaque_debug` 属性によってこれを静的に強制する予定です。
- **ハードウェア鍵ストアを使う。** 長期鍵の理想的な保管場所はプロセスメモリ外です。HSM（ハードウェアセキュリティモジュール）、プラットフォーム KMS、または使用時のみ復号される TPM 封印済みブロブを活用してください。
- **パニック時ドロップの落とし穴を避ける。** ドロップ時のパニックによりゼロクリアが実行されないことがあります。スコープ終了時に必ずゼロクリアを行う [`ScopeGuard`](https://docs.verum-lang.org/docs/stdlib/runtime) パターンの利用を推奨します。

---

## 他モジュールとの関係 {#relationship-to-other-modules}

- [`mac/hmac`](/ja/docs/stdlib/mac) — HMAC-SHA-2 ファミリー。タグの検証には常に `constant_time_eq` を使用してください。
- [`aead`](/ja/docs/stdlib/security/aead) — AEAD の復号はすでに内部で `constant_time_eq` を使用しています。
- [`ecc/x25519`](/ja/docs/stdlib/security/ecc) — スカラー生成に `verum.rng.fill_secure` を利用しています。
- [`pq/ml_kem`](/ja/docs/stdlib/security/pq) — 鍵生成に同じく `verum.rng.fill_secure` を利用しています。

---

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/subtle/constant_time.vr` | タイミング安全な比較 + 3 値比較 |
| `core/random/secure.vr` | `verum.rng.fill_secure` 組込み関数に基づく乱数ヘルパー |

## 参考文献 {#references}

- [NIST SP 800-90A](https://csrc.nist.gov/publications/detail/sp/800-90a/rev-1/final) — Random Bit Generator 推奨仕様
- [RFC 4086](https://datatracker.ietf.org/doc/html/rfc4086) — セキュリティのための乱数要件
- [Bernstein のタイミング攻撃論文](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — AES に対する代表的なキャッシュタイミング攻撃
- [`libsodium` 設計原則](https://libsodium.gitbook.io/doc/)
- [Rust `subtle` クレート](https://docs.rs/subtle/) — Rust エコシステム向けの同等の定数時間プリミティブ
