---
sidebar_position: 5
title: "TLS 1.3 レコード層 (RFC 8446 §5)"
description: "外側平文フレーミング、内側平文パディング、AEAD のシール／オープン、シーケンスカウンタの単調性、およびハンドシェイクフラグメント再構築。"
status: partial
status_detail: "すべての core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} スイートおよびアンブレラの core-tests/net/tls13 スイートはインタープリタ環境で合格しており、TlsPlaintext/TLSInnerPlaintext フレーミング、AES-128-GCM および ChaCha20-Poly1305 における AeadState のシール／オープンと改ざん拒否、seal_all、ならびに HandshakeReassembler を網羅しています。ネイティブ AOT パリティは個別に追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/ja/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 レコード層 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` は、TLS 1.3 ハンドシェイク／アプリケーションペイロードとトランスポートストリームの間に位置するレコードフレーミングを実装します。次の 2 種類の RFC 8446 キャリアをモデル化しています：

- **`TlsPlaintext`** — 暗号化前のレコード（初期ハンドシェイクフライトおよびレガシーな `ChangeCipherSpec` 互換レコード）。
- **`TLSCiphertext`** — トラフィック鍵のインストール後に `AeadState` によってシールおよびオープンされる AEAD 保護済みレコード。

## クイックスタート {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{AeadKind};
mount core.net.tls13.keyschedule.schedule.{SecretBytes};
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.aead.{AeadState, Tls13RecordError};

fn main() {
    let key: List<Byte> = [
        0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8, 0x05_u8, 0x06_u8, 0x07_u8, 0x08_u8,
        0x09_u8, 0x0A_u8, 0x0B_u8, 0x0C_u8, 0x0D_u8, 0x0E_u8, 0x0F_u8, 0x10_u8,
    ];
    let iv: [Byte; 12] = [0xAA_u8; 12];

    let mut tx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key.clone()), iv);
    let mut rx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key), iv);

    // 3 バイトの内側パディング付きでシールする。外側コンテンツタイプは常に 23（ApplicationData）。
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // 改ざんされたタグは AeadFailure で失敗し、rx.seq() を進めない。
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // タグを元に戻すと内側平文が認証され、rx.seq() が進む。
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## 外側レコード (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8 in {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // ワイヤ上では常に 0x0303
    uint16          length;
    opaque          fragment[length];
}
```

`ContentType` コードポイント（`core.net.tls13.record.content_type`）：

| コード | バリアント | 用途 |
| :---: | --- | --- |
| `0` | `Invalid` | 書き込まれない；受信時に拒否 |
| `20` | `ChangeCipherSpec` | レガシーなミドルボックス互換性（§D.4） |
| `21` | `Alert` | 警告および致命的アラート（RFC 8446 §6） |
| `22` | `Handshake` | `ClientHello`、`ServerHello`、およびその他のハンドシェイクメッセージ |
| `23` | `ApplicationData` | すべての暗号化 TLS 1.3 レコードの外側レコード型 |
| その他 | `Unknown(UInt8)` | 未認識のワイヤコードポイント |

`core.net.tls13.record.plaintext` における長さ上限：`MAX_PLAINTEXT_SIZE = 16384`（2¹⁴）および `MAX_CIPHERTEXT_SIZE = 16640`（2¹⁴ + 256）。`TlsPlaintext.encode` は `MAX_PLAINTEXT_SIZE` を超えるフラグメントを `RecordEncodeError.FragmentTooLarge(Int)` で拒否します。`TlsPlaintext` のフィールドは `public(in core.net)` 可視性を持ちます：

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

空の `Handshake` レコードは 5 バイトヘッダ `[0x16, 0x03, 0x03, 0x00, 0x00]` としてエンコードされます。

## 内側平文 (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

暗号化レコードは常に外側のコンテンツタイプとして `ApplicationData`（`23`）を運びます。AEAD 暗号文の内部では、復号された内側ペイロードは次のレイアウトを持ちます：

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // 実際の内側 ContentType
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` は末尾のゼロパディングバイトを後ろ向きに走査して実際の `ContentType` を見つけます：

```verum
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext, RecordDecodeError,
};

fn roundtrip_inner() -> Result<Int, RecordDecodeError> {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice())?;
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
    Result.Ok(payload.len())
}

fn main() {
    let n = roundtrip_inner().unwrap();
    print(f"tls13 record inner ok: {n}B\n");
}
```

`RecordDecodeError` のエラーバリアント：

- `RecordDecodeError.NoContentType` — 非ゼロのコンテンツタイプバイトが存在しない空または全ゼロの復号済みバッファ。
- `RecordDecodeError.InvalidInnerType` — デコードされた内側コンテンツタイプが `ContentType.Invalid`（`0`）。

## AEAD のシールとオープン (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

各トラフィック方向は `AeadState.new(kind, key, iv)` で初期化された `AeadState` を所有します（`seq(&self) -> UInt64` を通じてシーケンスカウンタを検査できます）：

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

レコードごとの 12 バイトナンス（§5.3）：

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` はビッグエンディアンバイト順で `iv` の末尾 8 バイトと XOR され、`iv` の先頭 4 バイトは変更されずにそのまま通過します。

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`：

1. `seq >= 0xFFFFFFFFFFFFFFFF_u64` の場合は `Tls13RecordError.SequenceOverflow` を返します。
2. 内側平文（`content || content_type || zeros[padding_len]`）を構築します。`inner.len() > MAX_PLAINTEXT_SIZE` の場合は `Tls13RecordError.PlaintextTooLarge(inner.len())` を返します（パディングなしレコードが運べるコンテンツは最大 `MAX_PLAINTEXT_SIZE - 1` バイトです）。
3. AAD として 5 バイトの外側ヘッダ `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`（`ct_len = inner.len() + tag_len`）を形成します。
4. `(key, nonce, aad)` の下で `inner` をシールし、`seq += 1` をインクリメントして `header || ciphertext` を返します。

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`：

1. `UInt64` 上限では `SequenceOverflow`、`record.len() < 5 + tag_len` の場合は `CiphertextTooShort` で拒否します。
2. 外側タイプが `ApplicationData` であること（そうでなければ `BadContentType`）、`ct_len <= MAX_CIPHERTEXT_SIZE`、および `record.len() == 5 + ct_len`（そうでなければ `CiphertextTooShort`）を要求します。
3. 5 バイトの外側ヘッダを AAD として用いて AEAD タグを検証します。タグ失敗時は `seq` を進めずに `Tls13RecordError.AeadFailure` を返します。
4. `seq += 1` を進め、内側パディング／タイプを剥がします。不正な内側平文は `Tls13RecordError.InnerPlaintextMalformed` を返します。

## エラーカタログ (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| バリアント | 原因 |
| --- | --- |
| `SequenceOverflow` | シーケンスカウンタが `2⁶⁴ − 1` に到達しました。呼び出し側は鍵更新（`KeyUpdate`）またはクローズを行う必要があります |
| `AeadFailure` | AEAD タグ検証失敗、`AeadKind` との鍵長不一致、または未サポートの暗号ファミリー |
| `PlaintextTooLarge(Int)` | 内側平文が `MAX_PLAINTEXT_SIZE`（`16384`）を超過しました |
| `CiphertextTooShort` | レコード長が `5 + tag_len` 未満、長さが `MAX_CIPHERTEXT_SIZE` 超過、または外側長さ不一致 |
| `BadContentType` | 暗号化有効化後の外側レコードタイプが `ApplicationData`（`23`）ではありませんでした |
| `InnerPlaintextMalformed` | 認証済み平文に有効な内側 `ContentType` が含まれていませんでした |

## AEAD 暗号ファミリー (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // 鍵 16, タグ 16 — 必須 §9.1
    | Aes256Gcm                  // 鍵 32, タグ 16 — 推奨 §9.1
    | ChaCha20Poly1305           // 鍵 32, タグ 16 — 必須 §9.1
    | Aes128Ccm                  // 鍵 16, タグ 16 — パース対象、ネゴシエート対象外
    | Aes128Ccm8                 // 鍵 16, タグ 8  — パース対象、ネゴシエート対象外
    | Unknown;
```

`AeadKind` は `key_len()`、`iv_len()`（`12`）、および `tag_len()`（`Aes128Ccm8` は `8`、それ以外は `16`）を公開しています。`AeadState.seal` と `AeadState.open` は `Aes128Gcm`、`Aes256Gcm`、および `ChaCha20Poly1305` を実行し、`Aes128Ccm`、`Aes128Ccm8`、および `Unknown` は `Tls13RecordError.AeadFailure` を返します。

## フラグメンテーションとハンドシェイク再構築 (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — `data` をチャンク分割し、ゼロパディングで各断片をシールします（空スライスは 0 バイトを出力し、`seq` を変更しません）。`AeadState.seal` は 1 バイトの内側 `ContentType` を付加した後に `inner.len() <= MAX_PLAINTEXT_SIZE` を強制するため、丸ごと `MAX_PLAINTEXT_SIZE` バイトのチャンクは `PlaintextTooLarge` を引き起こします。
- `HandshakeReassembler` — `push(&mut self, bytes: &[Byte])` 経由で復号済み `Handshake` レコードフラグメントをバッファリングし、`buffered(&self) -> Int` 経由でバッファ長を報告し、`take_next(&mut self) -> Maybe<List<Byte>>` 経由で完全な 4 バイトフレーム付きハンドシェイクメッセージを抽出します。

## 関連項目 {#see-also}

- [`core.net.tls13` 概要](/ja/docs/stdlib/net/tls/) — モジュールマップと適合性ステータス。
- [鍵スケジュール](/ja/docs/stdlib/net/tls/keyschedule) — `AeadState` 向けの鍵および IV の導出。
- [`core.net.tls`](/ja/docs/stdlib/net#tls-transport) — `TlsStream` および Linux kTLS オフロード（`enable_ktls`）。
