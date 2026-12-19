---
sidebar_position: 8
title: "subtle — 定数時間演算・ゼロ化"
description: "機械が「してはならないこと」— タイミングの漏洩や消去の省略 — によって定義される演算。"
status: partial
locale: "ja"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/ja/docs/stdlib/subtle"
---

# `core.subtle` — 起こってはならないことによって定義される演算 {#core-subtle-operations-defined-by-what-must-not-happen}

通常のコードは、それが計算する値によって仕様が決まります。ここにある演算は、計算中に**起こってはならないこと**によって仕様が決まります — そのため、一見すると明白に見える書き換えによって静かに破壊されてしまいます。

* `constant_time` — タイミングが秘密データに依存しない比較および選択。2 つのバイト列に対する `==` は最初の不一致で終了するため、その実行時間から正しいプレフィックスの長さが漏洩し、MAC タグを 1 バイトずつ偽造するのに十分な情報となってしまいます。
* `zeroize` — 最適化を生き延びるメモリ消去。コンパイラは二度と読み取られないメモリへの書き込みを削除することがありますが、これは解放前に鍵を消去する処理とまさに同じ形をしています。

乱数は [`core.random`](/ja/docs/stdlib/random) に配置されており、CSPRNG（`core.random.secure`）と再現可能な生成器（`core.random.deterministic`）の選択は `mount` 行で明示的に行われます。

すべての暗号プログラムが必要とする 2 つの小さなプリミティブがここに配置されています — 素朴な代替手段（通常の `==` や、デッドストア除去によって削除されてしまう単なるクリア処理）を使用すると、通常のテストには合格する一方で、本番環境ではシークレットを漏洩してしまいます。

## なぜこの 2 つなのか？ {#why-these-two}

| 目的 | 失敗する素朴な代替手段 | 使用すべきもの |
|---|---|---|
| 秘密のバイトスライスとユーザー提供のバイトスライスを比較する | `==` | [`constant_time_eq`](#constant-time-equality) |
| ドロップ前にメモリから秘密バイト列や `Text` を消去する | `= 0` / 通常の `memset` | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

共通する主題は、どちらの代替手段も見た目は正しく、テストでも動作するものの、本番環境で実用的な攻撃を受けるとシークレットを漏洩してしまうという点です。

---

## 定数時間等価性 {#constant-time-equality}

### 問題 {#the-problem}

リクエストに添付された HMAC タグを検証している状況を考えてみてください。素朴なチェックは次のとおりです。

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

現代の CPU では、バイトスライスに対する `==` は最初の不一致で短絡評価（ショートサーキット）を行います。この関数にかかる時間は、一致するプレフィックスの長さに比例します。

- 一致するバイトが 0 個 → 約 1 ns。
- 一致するバイトが 1 個 → 約 2 ns。
- 一致するバイトが 2 個 → 約 3 ns。
- ...

多数のプローブにわたって応答時間を計測する攻撃者は、最初のバイトから順にタグを 1 バイトずつ特定していきます。32 バイトの MAC（256 ビットの安全性）は、リモートサーバーに対する約 32 × 256 = 8192 回のプローブで破られてしまい、これは現実的に実行可能です。

この攻撃は机上の空論ではありません。[Xbox 360 の署名鍵復元](https://www.youtube.com/watch?v=9Jrht_UwA7o)、[Lucky-13 TLS 攻撃](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack)、[OpenSSL ECDSA に対するタイミング攻撃](https://eprint.iacr.org/2018/367) — これらはいずれも同じクラスのタイミングサイドチャネルを利用しています。

### 修正方法 {#the-fix}

`constant_time_eq(a, b)` は、最初の不一致がどこにあるかに関わらず同じ時間だけ実行されます。実装は以下のとおりです。

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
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

重要な性質は次のとおりです。

1. **短絡しない。** ループは何があっても `a.len()` 回反復します。
2. **`diff` への XOR 累積。** すべてのバイトが一致したときのみ `diff` が `0` になります。最後に `diff == 0` を読み取る箇所が、結果が定数時間ドメインを出る唯一の地点です。
3. **長さチェックは秘密ではない。** 攻撃者は自分のプローブの長さをすでに知っている（自分で送信したため）ので、長さの不一致で早期リターンしても、攻撃者がまだ持っていない情報が漏洩することはありません。

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// 2 つのスライスの長さが等しく、かつすべてのバイトが一致する場合のみ true を返します。
/// 実行時間は入力内容に関わらず O(n) です。
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// 定数時間の 3 値比較（strcmp と同様の -1 / 0 / +1）。
/// 多倍長整数暗号プリミティブにおける MPI 比較で使用されます。
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

`@verify(constant_time)` 属性は、データ依存の分岐やメモリアクセスを再導入するようなあらゆる最適化を**拒否**するようコード生成バックエンドへ要求するものです。このアノテーションを伴う本番ビルドでは、コンパイル時にこの制約が強制されます。

### 使用すべき場面 — シークレットを比較するときは常に {#when-to-use-every-time-you-compare-secrets}

以下の場合は常に（`==` ではなく）`constant_time_eq` を使用してください。

- HMAC / Poly1305 / HKDF の出力タグを検証するとき。
- AEAD タグを計算値と比較するとき（AEAD 自身の `decrypt` はこれを内部で行いますが、独自の複合暗号を記述した場合は自身で行う必要があります）。
- ECDSA / Ed25519 / ML-DSA 署名の「整数コンポーネント」を期待されるパターンと照合するとき。
- パスワードを検証するとき（ただし、パスワードには HMAC よりも Argon2 のような*パスワードハッシュ化*の方が適しています）。
- 証明書フィンガープリントを確認するとき。
- その他あらゆる暗号シークレット（セッションキー、ベアラートークンなど）を比較するとき。

### 使用すべきでない場面 {#when-not-to-use}

- **非秘密データ** — ファイルパス、URL、ヘッダ名、プロトコル識別子など。これらには `==` で問題なく、より高速です。
- 長さ自体が秘密であるような**長さプレフィックス検証済み**の不透明ブロブ — その場合は先に入力を共通のサイズにパディングしてから比較してください。

### クイック例 — クッキーの署名検証 {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ `expected == *tag` ではない
}
```

### 例 — AEAD タグの検証（内部で処理済み） {#example-verifying-an-aead-tag-done-for-you}

高水準 AEAD API（`Aes128Gcm.decrypt`、`ChaCha20Poly1305.decrypt`）はすでに内部で `constant_time_eq` を使用しています。この関数を呼び出す必要があるのは、AEAD レイヤーより下位で作業する場合のみです。

### アルゴリズム — なぜ `diff == 0` が安全なのか {#algorithm-why-diff-0-is-safe}

末尾の `diff == 0` チェックは 32 ビット整数から `Bool` を生成します。ほとんどの CPU アーキテクチャでは、`CMP` + `SETE` によって単一の非分岐命令へコンパイルされます。コンパイラが条件付きジャンプを挿入する可能性があるアーキテクチャでは、`@verify(constant_time)` 属性によってコード生成がビット操作（`diff |= (diff >> 16); diff |= (diff >> 8); …`）へローワーリングされ、分岐なしの状態が保たれます。

---

## ゼロ化 — メモリからのシークレットの消去 {#zeroise-clearing-secrets-from-memory}

### 問題 {#the-problem-1}

シークレットを保持する値（秘密鍵、セッションキー、パスワード）がスコープを抜けると、他のデータで上書きされるまでそのバイト列はメモリ上に残ります。ページングされたメモリはスワップ経由でディスクに到達する可能性があり、コアダンプがそれを記録する可能性もあり、事後の攻撃者（押収したデバイスのフォレンジック解析）が復元する可能性があります。

素朴な `buf = [0; 32]` では対策になりません — 賢い最適化コンパイラは `buf` が二度と読み取られないことを見抜き、「デッドストア除去（dead store elimination）」としてクリア処理を丸ごと削除してしまいます。この問題はあらゆる言語の暗号コードを悩ませてきました — OpenSSL は `OPENSSL_cleanse` を導入せざるを得ず、libsodium には `sodium_memzero`、Rust には `zeroize` クレートが存在します。

### 修正方法 {#the-fix-1}

以下の条件を満たす `zeroise` 関数を使用します。

1. メモリにゼロを書き込む。
2. DSE（デッドストア除去）を防ぐ、コンパイラから可視な副作用を持つ。
3. 利用可能な場合はプラットフォーム固有のシステムコール（`explicit_bzero`、`memset_s`、`SecureZeroMemory`）を使用するのが理想的。

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize` は `secure_zero` コンパイラ組み込み関数（intrinsic）を経由し、volatile LLVM `memset`（`llvm.memset.p0.i64(..., i1 true)`）にローワーリングされます。書き込みが volatile であるため、デッドストア除去や `MemCpyOpt` を含む最適化パスは `-O0` から `-O3` および LTO にわたってこの処理を保持します。

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// volatile memset を介してバイトスライスをゼロクリアします。空スライスは何もしません。
public fn secure_zero(slice: &mut [Byte]);

/// バイト長を保持したまま、`text` 内のすべてのバイトを NUL に置換します。
/// 所有ストレージは volatile 書き込みで消去され、リテラル裏付けまたは共有ストレージは
/// 新しいゼロ埋めバッファに置き換えられます。
public fn secure_zero_text(text: &mut Text);

/// volatile memset を介して `ptr` から `n` バイトをゼロクリアします。
/// 安全性: `ptr` は非ヌルであり、少なくとも `n` バイトの書き込み可能かつ排他的にアクセスされる
/// 領域を指していなければなりません。
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### クイック例 — 一時鍵バッファの消去 {#quick-example-wiping-a-temporary-key-buffer}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

重要な不変条件と注意点:

- **ストレージを解放しない。** `secure_zero` はインプレースでバイトを上書きするものであり、コンテナの解放は行いません。消去後に値をドロップまたは解放してください。
- **渡されたバッファのみを対象とする。** `secure_zero` または `secure_zero_text` を呼び出す前に作成されたコピーには、元のバイト列が残ります。
- **定数時間での上書き。** スライスのすべてのバイトはデータ依存の分岐なしに書き込まれます。

### ベストプラクティス — 多層防御 {#best-practices-defence-in-depth}

- **短命なシークレット。** 鍵をスコープ内に保持する時間は可能な限り短くしてください。使用直前にキーストアから読み込み、使用後にゼロ化します。
- **デバッグ出力の禁止。** シークレット型に対する `Debug` フォーマットを拒否してください。将来の `@opaque_debug` 属性により、これを静的に強制できるようになる予定です。
- **ハードウェアキーストア。** 長期鍵にとって理想的な場所は、そもそもプロセスメモリ上に置かないことです — ハードウェアセキュリティモジュール（HSM）、プラットフォーム KMS、または使用時のみ復号される TPM シール済みブロブを使用してください。
- **ドロップ時のパニックによる落とし穴を避ける。** ドロップ時のパニックによりゼロ化が実行されなくなる可能性があります。スコープ脱出時に必ずゼロ化を行う [`ScopeGuard`](/ja/docs/stdlib/runtime) パターンを優先してください。

---

## 他モジュールとの関係 {#relationship-to-other-modules}

- [`mac/hmac`](/ja/docs/stdlib/mac) — HMAC-SHA-2 ファミリー。タグの検証には常に `constant_time_eq` を使用してください。
- [`aead`](/ja/docs/stdlib/security/aead) — AEAD の復号はすでに内部で `constant_time_eq` を使用しています。
- [`random`](/ja/docs/stdlib/random) — 暗号論的に安全な乱数生成器および決定的な乱数生成器（`core.random.secure` / `core.random.deterministic`）。

---

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/subtle/mod.vr` | `constant_time` および `zeroize` を再エクスポートするアンブレラモジュール |
| `core/subtle/constant_time.vr` | タイミング安全な等価比較（`constant_time_eq`）および 3 値比較（`constant_time_compare`） |
| `core/subtle/zeroize.vr` | volatile メモリ消去（`secure_zero`、`secure_zero_text`、`secure_zero_bytes`） |

## 参考文献 {#references}

- [Bernstein のタイミング攻撃論文](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — AES に対する古典的なキャッシュタイミング攻撃
- [`libsodium` の設計原則](https://libsodium.gitbook.io/doc/)
- [Rust `subtle` クレート](https://docs.rs/subtle/) — Rust エコシステムにおける同様の定数時間プリミティブ
