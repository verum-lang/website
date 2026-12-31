---
sidebar_position: 8
title: "subtle — 定数時間演算・ゼロ化"
description: "機械が「してはならないこと」— タイミングの漏洩や消去の省略 — によって定義される演算。"
status: partial
status_detail: "core-tests/subtle/constant_time はインタプリタ下で stable であり、core-tests/subtle/zeroize および core-tests/security/util/constant_time は部分的なインタプリタカバレッジを持ちます（コード生成レベルでは volatile memset の保持が固定されています）。core-tests/security/util/zeroize は unverified のままであり、ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/ja/docs/stdlib/subtle"
---

# `core.subtle` — 起こってはならないことによって定義される演算 {#core-subtle-operations-defined-by-what-must-not-happen}

**Ring 1.5（`byte-primitive`）— サイドチャネルを意識した比較と揮発性メモリ消去**

通常のコードは、それが計算する値によって仕様が決まります。`core.subtle` のプリミティブは、計算中に**起こってはならないこと**によって仕様が決まります — そのため、素朴な書き換えは単体テストに合格する一方で本番環境ではシークレットを漏洩してしまいます。

- `core.subtle.constant_time` — 短絡評価する `==` ではなく分岐なしのビットマスキングで構成されたバイトスライスの等価比較、UTF-8 `Text` の等価比較、およびバイトスライスの三方比較。
- `core.subtle.zeroize` — 最適化レベルを跨いでデッドストア除去（dead-store elimination）を生き延びる揮発性メモリ消去（`secure_zero`、`secure_zero_text`、`secure_zero_bytes`）。

乱数は [`core.random`](/ja/docs/stdlib/random) に配置されており、CSPRNG（`core.random.secure`）と再現可能な生成器（`core.random.deterministic`）の選択は `mount` 行で明示的に行われます。

## サイドチャネル安全なプリミティブの選び方 {#choosing-a-subtle-primitive}

| 用途 | 失敗する素朴な代替手段 | 代わりに使用すべきもの |
|---|---|---|
| 秘密タグまたは鍵を信頼できないバイト列と比較する | `==`（最初の不一致バイトで終了） | [`constant_time_eq`](#constant-time-equality) |
| 秘密の UTF-8 文字列（16 進ダイジェスト、ベアラー・トークン、base64 MAC）を比較する | `Text` 上の `==`（最初の不一致バイトで短絡評価） | [`constant_time_eq_text`](#constant-time-equality) |
| 多倍長整数または固定長秘密バイト配列を比較する | 辞書順の `<` / `==` ループ | [`constant_time_compare`](#constant-time-equality) |
| ドロップ前に秘密バイトスライスまたはバッファを消去する | 通常の代入または非揮発性 `memset`（DSE で削除される） | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| ドロップ前に秘密 UTF-8 `Text` バッファを消去する | 再代入するか、消去せずに `Text` をドロップさせる | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| 鍵付き HMAC または Poly1305 認証タグを検証する | タグを計算して `==` で検査する | [`core.mac`](/ja/docs/stdlib/mac)（`verify_hmac_*` / `poly1305_verify` は `constant_time_eq` に委譲） |

## クイックスタート {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## 定数時間等価比較 {#constant-time-equality}

### なぜ通常の `==` が失敗するのか {#why-ordinary-fails}

2 つのバイトスライスを `==` で比較すると、最初の不一致箇所で短絡評価によって終了します。実行時間が一致するプレフィックスの長さに比例するため、反復プローブを送信する攻撃者は秘密の MAC タグやトークンを 1 バイトずつ復元できてしまいます。

### ソースレベルの分岐なし実装 {#source-level-branchless-implementation}

`core.subtle.constant_time` は、Verum ソースレベルで秘密データに依存する分岐と秘密データでインデックスされるメモリアクセスを回避します。

- `constant_time_eq(a, b)` はまず公開長さを検査し、その後すべてのバイトをループして `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))` を累算し、ループ後に一度だけ `diff == 0` を判定します。
- `constant_time_eq_text(a, b)` は基盤となる UTF-8 バイトスライス上で `constant_time_eq(a.as_bytes(), b.as_bytes())` に直接委譲するため、秘密文字列の比較でも同じ分岐なしのアキュムレータを共有します。
- `constant_time_compare(a, b)` は等長スライスの全バイトを走査し、分岐なしのゼロマスク `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);` を使用して最初の非ゼロバイト差分をループ内分岐なしでラッチし、最後の公開戻り値（`-1`、`0`、または `1`）のみを末尾で分類します。

### API サーフェス {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| 関数 | 戻り値 | 長さが異なる場合の挙動 |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | 即座に `false` を返す。長さは公開情報として扱われる |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | 即座に `false` を返す。UTF-8 バイト長は公開情報として扱われる |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | 長さを即座に比較する（`a.len() < b.len()` なら `-1`、そうでなければ `1`） |

:::warning{title="@verify(constant_time) に対する現在のコード生成境界"}
これら 3 つの関数はいずれも意図を文書化するためにソース上で `@verify(constant_time)` を持ち、ソースレベルで秘密依存分岐を避ける純粋 Verum ビットマスクアルゴリズムを使用しています。**定数時間機械語ローワリングの自動コンパイラ／コード生成検証はまだ強制されていません**：ターゲット命令が秘密依存分岐を導入しないことを証明するために、LLVM 最適化パスが現在 `@verify(constant_time)` によって自動的にゲートまたは監査されているわけではありません。ハードウェアレベルのタイミング保証が極めて重要な場合は、対象のプラットフォームと最適化レベルについて生成されたターゲットアセンブリを検査してください。
:::

### 使用すべき場面 {#when-to-use}

以下を比較する際は、必ず `==` ではなく `constant_time_eq`（バイトスライス用）または `constant_time_eq_text`（UTF-8 `Text` 値用）を使用してください。

- HMAC、Poly1305、または BLAKE3 鍵付き認証タグ（生バイト列、16 進文字列、または base64）。
- パスワードハッシュ、ベアラー・トークン、API キー、およびセッション識別子。
- 証明書フィンガープリントおよび署名バイト構成要素。

高レベル AEAD 復号（`Aes128Gcm.decrypt`、`Aes256Gcm.decrypt`、`ChaCha20Poly1305.decrypt`）はすでに内部で `constant_time_eq` を呼び出しています。長さ自体が秘密である場合は、比較前に双方の入力を共通の固定長にパディングしてください。

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## ゼロ化 — メモリからシークレットを消去する {#zeroise-clearing-secrets-from-memory}

### なぜ単純なゼロ埋めが失敗するのか {#why-plain-zeroing-fails}

スコープを抜ける直前にバッファへゼロを書き込む処理はデッドストアです。最適化パス（`DeadStoreElimination`、`MemCpyOpt`）は非揮発性のストアを完全に削除することがあり、プロセスメモリ、スワップ、またはクラッシュダンプに鍵や平文が残ってしまいます。

### API サーフェス — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` は `secure_zero` VBC 組み込み関数を経由し、これは揮発性（volatile）の LLVM `memset`（`llvm.memset.p0.i64(..., i1 true)`）へローワリングされます。書き込みが揮発性であるため、`-O0` から `-O3` および LTO にわたる最適化パスでも上書きが保持されます。

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// 揮発性 memset によりバイトスライスをゼロ埋めする。空スライスはノーオペレーション。
public fn secure_zero(slice: &mut [Byte]);

/// バイト長を保ったまま `text` 内のすべてのバイトを NUL で置換する。
/// 所有されたストレージは揮発性書き込みで消去され、リテラル裏打ちまたは共有ストレージは
/// 新しいゼロ埋め済みバッファに置換される。
public fn secure_zero_text(text: &mut Text);

/// 揮発性 memset により `ptr` 先頭から `n` バイトをゼロ埋めする。
/// 安全性：`ptr` は非ヌルであり、少なくとも `n` バイトの書き込み可能で排他的にアクセスされる領域を指すこと。
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### クイック例 — 一時的鍵マテリアルの消去 {#quick-example-wiping-ephemeral-key-material}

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

### 不変条件と落とし穴 {#invariants-and-pitfalls}

- **ストレージを解放しません。** `secure_zero` はコンテナを解放せずにその場でバイトを上書きします。消去後にドロップまたは解放を行ってください。
- **渡されたバッファのみを対象とします。** 以前クローンされたコピーは元のバイトを保持しているため、秘密バッファの意図しないクローンを避けてください。
- **排他的アクセスが必要です。** スライス消去は排他的可変アクセスを強制します。`secure_zero_bytes` は呼び出し側が `n` バイトの有効性と排他性を維持することを要求します。
- **短命なシークレットとエラー時のクリーンアップ。** 鍵マテリアルは必要最小限のスコープでのみ読み込み、通常リターンと同様にエラーパスでも消去してください。ログや診断出力に秘密バッファを出力しないでください。

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/subtle/mod.vr` | `constant_time` と `zeroize` をエクスポートするアンブレラモジュール |
| `core/subtle/constant_time.vr` | `constant_time_eq`、`constant_time_eq_text`、および `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text`, および `secure_zero_bytes` |

## 関連項目 {#see-also}

- [`core.mac`](/ja/docs/stdlib/mac) — HMAC および Poly1305 タグ生成（検証には `constant_time_eq` と組み合わせる）
- [`core.security.aead`](/ja/docs/stdlib/security/aead) — 内部で `constant_time_eq` を使用する認証付き暗号
- [`core.security.spiffe`](/ja/docs/stdlib/security/spiffe) — `secure_zero` で消去されるワークロードアイデンティティ資格情報
- [`core.random`](/ja/docs/stdlib/random) — `core.random.secure` CSPRNG および `core.random.deterministic`
