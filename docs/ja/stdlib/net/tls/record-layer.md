---
sidebar_position: 5
title: "TLS 1.3 レコード層 (RFC 8446 §5)"
description: "外側平文フレーミング、内側平文パディング、AEAD のシール／オープン、およびシーケンスカウンタの単調性。"
locale: "ja"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/ja/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 レコード層 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` は、ハンドシェイクメッセージの送出とネットワークの間に位置するレコードラッピングを実装します。次の 2 種類のキャリアがあります。

- **TLSPlaintext** — 暗号化前のレコード（初期ハンドシェイクや、ミドルボックス互換性のためのダミー ChangeCipherSpec）。
- **TLSCiphertext** — 鍵インストール後の AEAD シール済みレコード。

## 外側レコード (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8、{20, 21, 22, 23} のいずれか
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

`ContentType` コードポイント（`core.net.tls13.record.content_type`）:

| コード | 名前 | 用途 |
|:---:|------|-----|
| 0 | `Invalid` | 送信されない；受信時に拒否 |
| 20 | `ChangeCipherSpec` | レガシーダミー、§D.4 ミドルボックス互換 |
| 21 | `Alert` | 警告／致命的アラート (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello、ServerHello など |
| 23 | `ApplicationData` | すべての暗号化レコードの外側タイプ |
| その他 | `Unknown(UInt8)` | 未認識のワイヤコードポイント |

定数：`legacy_record_version` はワイヤ上で常に `0x0303` です（TLS 1.2 の番兵値であり、実際のバージョンは `supported_versions` でネゴシエートされます）。

`core.net.tls13.record.plaintext` におけるフラグメント長の上限：`MAX_PLAINTEXT_SIZE = 16384`（2¹⁴）および `MAX_CIPHERTEXT_SIZE = 16640`（2¹⁴ + 256）。`TlsPlaintext.encode` は `MAX_PLAINTEXT_SIZE` を超えるフラグメントを `RecordEncodeError.FragmentTooLarge(Int)` で拒否します。`TlsPlaintext` のフィールドは `public(in core.net)` であるため、平文レコードは `core.net` 内のハンドシェイク層およびセッション層によって構築されます。

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

空の Handshake レコードのバイト正確なレイアウト:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  type legacy ver. length = 0
```

[`tls_plaintext_encode_kat`](#references) を参照してください。

## 内側平文 (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

鍵インストール後、ワイヤ上には暗号文が流れます。復号された内側ブロブは次の構造を持ちます。

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← 実際の型
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

*外側* の ContentType は、内側の型にかかわらず常に `ApplicationData`（23）です。復号後、`parse_inner_plaintext` は末尾のゼロバイトを後ろ向きに走査して実際の `ContentType` バイトを見つけます。

```verum
mount core.net.tls13.record.content_type.ContentType;
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext,
};

fn roundtrip_inner() {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice()).unwrap();
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
}
```

拒否条件（`core.net.tls13.record.plaintext` の `RecordDecodeError`）:

- **`RecordDecodeError.NoContentType`** — 空または全バイトがゼロのブロブ（パディングのみで非ゼロのコンテンツタイプバイトが存在しない）。
- **`RecordDecodeError.InvalidInnerType`** — デコードされた内側コンテンツタイプが `ContentType.Invalid`（`0`）の場合に予約されたエラーバリアント。

[`inner_plaintext_roundtrip`](#references) を参照してください。

## AEAD のシール／オープン (§5.2) {#aead-seal-open-5-2}

方向ごとの `AeadState` は、トラフィック鍵、静的 IV、および単調増加するシーケンスカウンタを保持します（フィールドはプライベートです。`AeadState.new(kind, key, iv)` で構築し、`seq(&self)` でカウンタを参照します）。

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

レコードごとのナンス (§5.3):

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` はビッグエンディアンバイト順で `iv` の *末尾 8 バイト* と XOR され、`iv` の先頭 4 バイトはそのまま保持されます。

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. `seq >= 0xFFFFFFFFFFFFFFFF_u64` の場合、`Tls13RecordError.SequenceOverflow` を返します。
2. 内側平文（`content || content_type || zeros[padding_len]`）を構築します。`inner.len() > MAX_PLAINTEXT_SIZE` の場合は `Tls13RecordError.PlaintextTooLarge(inner.len())` で拒否します（したがってパディングなしのレコードが運べるコンテンツは最大 `MAX_PLAINTEXT_SIZE - 1` バイトです）。
3. `ct_len = inner.len() + tag_len` として、AAD = 5 バイトの外側ヘッダ `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` を計算します。
4. 上記の規則でナンスを導出し、`(key, nonce, aad)` で `inner` をシールします。
5. `seq += 1` をインクリメントし、外側ヘッダと暗号文を出力します。

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. `seq >= 0xFFFFFFFFFFFFFFFF_u64` の場合は `SequenceOverflow`、`record.len() < 5 + tag_len` の場合は `CiphertextTooShort` で拒否します。
2. 外側タイプが `ApplicationData` であることを要求します（そうでなければ `BadContentType`）。16 ビットのヘッダ長 `ct_len <= MAX_CIPHERTEXT_SIZE` かつ `record.len() == 5 + ct_len` であることを検証します（そうでなければ `CiphertextTooShort`）。
3. 静的 IV と現在のシーケンス番号からナンスを導出し、5 バイトの外側ヘッダを AAD として暗号文を認証します。タグ不正や鍵不一致の場合は `Tls13RecordError.AeadFailure` を返し、`seq` は変更しません。
4. 認証が成功した後に `seq += 1` をインクリメントし、内側コンテンツタイプとペイロードを解析します。内側平文が不正な場合は、インクリメント後に `Tls13RecordError.InnerPlaintextMalformed` を返します。

シーケンスカウンタの単調性契約は [`v8_aead_seq_theorem`](#references) で検証されています。

## エラーカタログ {#error-catalogue}

レコード層の失敗をマッチするには、`core.net.tls13`（または `core.net.tls13.record`）から `Tls13RecordError` をマウントします。

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — シーケンスカウンタが `UInt64` の最大値（`2⁶⁴ − 1`）に達しました。呼び出し元は鍵更新を行うか接続を閉じる必要があります。
- `AeadFailure` — タグ検証の失敗、鍵長と `AeadKind` の不一致、またはシール／オープンで未サポートの暗号ファミリー。改ざんと誤った鍵の両ケースが [`aead_state_roundtrip`](#references) でカバーされています。
- `PlaintextTooLarge(Int)` — 内側平文の長さが `MAX_PLAINTEXT_SIZE` を超過しました。
- `CiphertextTooShort` — レコードが `5 + tag_len` 未満、長さフィールドが `MAX_CIPHERTEXT_SIZE` を超過、または外側長とバッファ長の不一致。
- `BadContentType` — 鍵インストール後に受信した外側レコードのタイプが `ApplicationData` ではありません。
- `InnerPlaintextMalformed` — 認証済みペイロードに有効な内側 `ContentType` が含まれていません。

## AEAD 暗号ファミリー {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // 鍵 16、タグ 16 — 必須 §9.1
    | Aes256Gcm                  // 鍵 32、タグ 16 — 推奨 §9.1
    | ChaCha20Poly1305           // 鍵 32、タグ 16 — 必須 §9.1
    | Aes128Ccm                  // 鍵 16、タグ 16 — パースのみ、ネゴシエート対象外
    | Aes128Ccm8                 // 鍵 16、タグ 8  — パースのみ、ネゴシエート対象外
    | Unknown;
```

`AeadKind` は `key_len()`、`iv_len()`（常に `12`）、および `tag_len()`（`Aes128Ccm8` は `8`、それ以外は `16`）を公開します。[`aead_kind_sizes`](#references) を参照してください。`AeadState.seal` と `AeadState.open` は `Aes128Gcm`、`Aes256Gcm`、`ChaCha20Poly1305` を実装しています。`Aes128Ccm`、`Aes128Ccm8`、`Unknown` は暗号スイートの診断用にパースされ、`seal` または `open` に渡されると `Tls13RecordError.AeadFailure` を返します。

## フラグメンテーション (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment` は 2 つのヘルパーを提供します。

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — `data` を最大 `MAX_PLAINTEXT_SIZE` バイトのチャンクに分割し、それぞれをパディングなしでシールします（空スライスは 0 バイトを出力し `seq` を進めません）。なお、`AeadState.seal` は 1 バイトの内側 `ContentType` を付加した後に `inner.len() <= MAX_PLAINTEXT_SIZE` を検査するため、パディングなしの単一レコードが収容できるコンテンツは最大 `MAX_PLAINTEXT_SIZE - 1` バイトです。ちょうど `MAX_PLAINTEXT_SIZE` バイトのチャンクは `PlaintextTooLarge` を引き起こします。
- `HandshakeReassembler` — `push(&mut self, bytes: &[Byte])` でオープン済み `Handshake` レコードのペイロードをバッファリングし、`buffered(&self) -> Int` でバッファ長を報告し、`take_next(&mut self) -> Maybe<List<Byte>>` で完全な 4 バイトフレーム付きハンドシェイクメッセージ（1 バイトのタイプ + 24 ビットビッグエンディアン長 + 本体）を取り出します。

[`fragment_reassembler`](#references) と [`seal_all_fragmenting`](#references) を参照してください。

## 参照 {#references}

- `vcs/specs/L2-standard/net/tls13/tls_plaintext_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/inner_plaintext_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_state_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_kind_sizes.vr`
- `vcs/specs/L2-standard/net/tls13/content_type_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/seal_all_fragmenting.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/alert_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/alert_close_notify.vr`
