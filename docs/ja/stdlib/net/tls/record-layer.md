---
sidebar_position: 5
title: "TLS 1.3 レコード層（RFC 8446 §5）"
description: "外側平文フレーミング、内側平文パディング、AEAD seal/open、および V8 シーケンス単調性定理。"
locale: "ja"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "bbc5e125eed1c6ac"
slug: "/ja/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 レコード層 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` は、ハンドシェイクメッセージの送出とネットワークの間に位置するレコードラッピングを実装します。キャリアは 2 つあります。

- **TLSPlaintext** — 暗号化前のレコード（初期ハンドシェイク、ミドルボックス互換性のためのダミー ChangeCipherSpec）。
- **TLSCiphertext** — 鍵インストール後の AEAD で保護（seal）されたレコード。

## 外側レコード（TLSPlaintext、§5.1） {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8、{20, 21, 22, 23} のいずれか
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

ContentType コードポイント:

| コード | 名前 | 用途 |
|:---:|------|-----|
| 20 | `ChangeCipherSpec` | レガシーダミー、§D.4 ミドルボックス互換 |
| 21 | `Alert` | 警告 / 致命的アラート（RFC 8446 §6） |
| 22 | `Handshake` | ClientHello、ServerHello など |
| 23 | `ApplicationData` | すべての暗号化レコードの外側タイプ |

定数: ワイヤ上の `legacy_record_version` は常に `0x0303` です（TLS 1.2 センチネル — 実際のバージョンは `supported_versions` 経由でネゴシエートされます）。

フラグメント長の上限: `MAX_PLAINTEXT_SIZE = 16384`（2¹⁴）。エンコーダは、これより大きいフラグメントを `RecordEncodeError.FragmentTooLarge` で拒否します。

```verum
mount core.net.tls13.record.plaintext.{
    TlsPlaintext, MAX_PLAINTEXT_SIZE, MAX_CIPHERTEXT_SIZE,
};

let rec = TlsPlaintext {
    content_type: ContentType.Handshake,
    fragment:     hs_message_bytes,
};
let mut out: List<Byte> = [];
rec.encode(&mut out)?;
```

空の Handshake レコードに対するバイト単位の厳密なレイアウト:

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  type legacy ver. length = 0
```

[`tls_plaintext_encode_kat`](#references) を参照してください。

## 内側平文（TLSInnerPlaintext、§5.2） {#inner-plaintext-tlsinnerplaintext-5-2}

鍵のインストール後、ワイヤ上は暗号文が流れます。復号された内側のブロブは次の形状を持ちます。

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← 実際のタイプ
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

内側のタイプにかかわらず、*外側*の ContentType は常に `ApplicationData`（23）です。復号後、パーサは末尾のゼロバイトを後ろ向きにスキャンして実際の ContentType バイトを見つけます。

```verum
public fn build_inner_plaintext(content: &[Byte],
                                 content_type: ContentType,
                                 padding_len: Int) -> List<Byte>;

public fn parse_inner_plaintext(inner: &[Byte])
    -> Result<(ContentType, List<Byte>), RecordDecodeError>;
```

拒否条件（§5.1 最終段落）:

- **すべてゼロのブロブ** → `NoContentType`（パディングしか含まれない）。
- **末尾の ContentType = 0（無効）** → `InvalidInnerType`。

[`inner_plaintext_roundtrip`](#references) を参照してください。

## AEAD seal / open（§5.2） {#aead-seal-open-5-2}

方向ごとの `AeadState` は、トラフィック鍵 + IV + 単調増加するシーケンスカウンタを保持します。

```verum
public type AeadState is {
    kind: AeadKind,              // Aes128Gcm | Aes256Gcm | ChaCha20Poly1305 | ...
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

レコード単位のノンス（§5.3）:

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` は `iv` の*末尾 8 バイト*と XOR されます。`iv` の先頭 4 バイトはそのまま通過します。

`AeadState.seal(content, content_type, padding_len)`:

1. 内側平文を構築する。
2. AAD = 5 バイトの外側ヘッダ `[23, 0x03, 0x03, len_hi, len_lo]` を計算する（ここで `len = inner.len() + tag_len`）。
3. 上記に従ってノンスを計算する。
4. `ciphertext = AEAD_seal(key, nonce, aad, inner_plaintext)`。
5. 外側ヘッダ + 暗号文を送出する。
6. `seq += 1`。

`AeadState.open(record)`:

1. 外側タイプとエンコードされた長さを確認し、5 バイトのヘッダを暗号文とタグから分離する。
2. 静的 IV と現在のシーケンス番号からノンスを導出する。
3. 受信したヘッダを関連データ（associated data）として暗号文を認証する。無効なタグの場合は `Tls13RecordError.AeadFailure` を返し、シーケンス番号を保持する。
4. 認証成功後、シーケンス番号をインクリメントし、内側のコンテンツタイプとペイロードをパースする。不正な形式の内側平文の場合は、インクリメント後に `Tls13RecordError.InnerPlaintextMalformed` を返す。

シーケンス演算は [`v8_aead_seq_theorem`](#references) で規定されています。

## エラーカタログ {#error-catalogue}

レコード層の失敗にマッチさせるには `core.net.tls13` から `Tls13RecordError` をマウントします。

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `AeadFailure` — タグ検証の失敗。改ざんまたは誤った鍵のいずれかです。[`aead_state_roundtrip`](#references) の両方のテストがこれをカバーしています。
- `BadContentType` — 鍵インストール後に受信した外側レコードのタイプが `ApplicationData` ではありませんでした。

## AEAD 暗号ファミリー {#aead-cipher-families}

```verum
public type AeadKind is
    | Aes128Gcm                  // 鍵 16, タグ 16 — 必須 §9.1
    | Aes256Gcm                  // 鍵 32, タグ 16 — 推奨 §9.1
    | ChaCha20Poly1305           // 鍵 32, タグ 16 — 必須 §9.1
    | Aes128Ccm                  // 鍵 16, タグ 16 — オプション
    | Aes128Ccm8                 // 鍵 16, タグ 8  — オプション (IoT)
    | Unknown;
```

`AeadKind.{key_len,iv_len,tag_len}` がサイズパラメータを公開します。TLS 1.3 では `iv_len` は常に 12 です。[`aead_kind_sizes`](#references) を参照してください。

## フラグメンテーション（§5.1） {#fragmentation-5-1}

`MAX_PLAINTEXT_SIZE` より大きいハンドシェイクメッセージは複数のレコードに分割されます。受信側は内部の長さフィールドが一致するまで `Handshake` レコードをバッファリングして再構築します。[`fragment_reassembler`](#references) および [`seal_all_fragmenting`](#references) を参照してください。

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
