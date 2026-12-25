---
sidebar_position: 5
title: "TLS 1.3 記錄層（RFC 8446 §5）"
description: "外層明文分幀、內層明文填充、AEAD 封裝／解封，以及序號計數器單調性。"
locale: "zh-tw"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/zh-tw/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 記錄層 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` 實作介於交握訊息發出與網路傳輸之間的記錄封裝機制。它具備兩種載體：

- **TLSPlaintext** — 加密前的記錄（早期交握訊息、為了中介設備相容性的虛擬 ChangeCipherSpec）。
- **TLSCiphertext** — 金鑰安裝後經 AEAD 封裝的記錄。

## 外層記錄（TLSPlaintext，§5.1） {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8，取自 {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

`ContentType` 代碼點（`core.net.tls13.record.content_type`）：

| 代碼 | 名稱 | 用途 |
|:---:|------|------|
| 0 | `Invalid` | 永不寫入；接收時拒絕 |
| 20 | `ChangeCipherSpec` | 舊版虛擬訊息，§D.4 中介設備相容性 |
| 21 | `Alert` | 警告／致命警示（RFC 8446 §6） |
| 22 | `Handshake` | ClientHello、ServerHello 等 |
| 23 | `ApplicationData` | 所有加密記錄的外層型別 |
| 其他 | `Unknown(UInt8)` | 未識別的線上代碼點 |

常數：線上的 `legacy_record_version` 永遠為 `0x0303`（TLS 1.2 哨兵值 — 實際版本會透過 `supported_versions` 協商）。

`core.net.tls13.record.plaintext` 中的片段長度上限：
`MAX_PLAINTEXT_SIZE = 16384`（2¹⁴）與 `MAX_CIPHERTEXT_SIZE = 16640`（2¹⁴ + 256）。`TlsPlaintext.encode` 會以 `RecordEncodeError.FragmentTooLarge(Int)` 拒絕超過 `MAX_PLAINTEXT_SIZE` 的片段。`TlsPlaintext` 的欄位具有 `public(in core.net)` 可見性，因此明文記錄是由 `core.net` 內的交握層與連線階段層所建構：

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

空 Handshake 記錄的精確位元組配置：

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  型別   舊版版本     長度 = 0
```

請參閱 [`tls_plaintext_encode_kat`](#references)。

## 內層明文（TLSInnerPlaintext，§5.2） {#inner-plaintext-tlsinnerplaintext-5-2}

金鑰安裝後，線上傳輸的皆為密文；解密後的內層二進位資料具有以下結構：

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← 實際型別
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

無論內層型別為何，*外層* ContentType 永遠是 `ApplicationData`（23）。解密後，`parse_inner_plaintext` 會由後往前掃描尾端的零位元組，以找出實際的 `ContentType` 位元組：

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

拒絕條件（`core.net.tls13.record.plaintext` 中的 `RecordDecodeError`）：

- **`RecordDecodeError.NoContentType`** — 空資料或全零資料（除了填充之外別無他物；不存在非零的內容型別位元組）。
- **`RecordDecodeError.InvalidInnerType`** — 當解碼出的內層內容型別為 `ContentType.Invalid`（`0`）時的保留錯誤變體。

請參閱 [`inner_plaintext_roundtrip`](#references)。

## AEAD 封裝／解封（§5.2） {#aead-seal-open-5-2}

每個方向的 `AeadState` 保存流量金鑰、靜態 IV 以及單調遞增的序號計數器（欄位皆為私有；請透過 `AeadState.new(kind, key, iv)` 建構，並以 `seq(&self)` 檢視計數器）：

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

每筆記錄的隨機數（nonce，§5.3）：

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` 會以大端序（big-endian）位元組順序與 `iv` 的*最後 8 個位元組*進行 XOR 運算；`iv` 的前 4 個位元組則保持不變。

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`：

1. 若 `seq >= 0xFFFFFFFFFFFFFFFF_u64`，回傳 `Tls13RecordError.SequenceOverflow`。
2. 建構內層明文（`content || content_type || zeros[padding_len]`）。若 `inner.len() > MAX_PLAINTEXT_SIZE`，則以 `Tls13RecordError.PlaintextTooLarge(inner.len())` 拒絕（因此未填充的記錄最多可攜帶 `MAX_PLAINTEXT_SIZE - 1` 個內容位元組）。
3. 計算 AAD = 5 位元組外層標頭 `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`，其中 `ct_len = inner.len() + tag_len`。
4. 依上述方式計算隨機數，並以 `(key, nonce, aad)` 封裝 `inner`。
5. 遞增 `seq += 1`，並輸出外層標頭加上密文。

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`：

1. 若 `seq >= 0xFFFFFFFFFFFFFFFF_u64`，以 `SequenceOverflow` 拒絕；若 `record.len() < 5 + tag_len`，則以 `CiphertextTooShort` 拒絕。
2. 要求外層型別為 `ApplicationData`（否則回傳 `BadContentType`）。檢查 16 位元標頭長度 `ct_len <= MAX_CIPHERTEXT_SIZE` 且 `record.len() == 5 + ct_len`（否則回傳 `CiphertextTooShort`）。
3. 從靜態 IV 與目前序號推導隨機數，並以 5 位元組外層標頭作為 AAD 來驗證密文。無效的標籤或錯誤的金鑰會回傳 `Tls13RecordError.AeadFailure`，且維持 `seq` 不變。
4. 驗證成功後，遞增 `seq += 1` 並解析內層內容型別與負載。格式錯誤的內層明文會在遞增後回傳 `Tls13RecordError.InnerPlaintextMalformed`。

序號計數器單調性契約已在 [`v8_aead_seq_theorem`](#references) 中驗證。

## 錯誤目錄 {#error-catalogue}

從 `core.net.tls13`（或 `core.net.tls13.record`）掛載 `Tls13RecordError` 以比對記錄層失敗情形：

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — 序號計數器達到 `UInt64` 上限（`2⁶⁴ − 1`）；呼叫端必須重新換鑰（rekey）或關閉連線。
- `AeadFailure` — 標籤驗證失敗、金鑰長度與 `AeadKind` 不符，或該密碼家族不支援封裝／解封。竄改與錯誤金鑰兩種情況皆涵蓋於 [`aead_state_roundtrip`](#references)。
- `PlaintextTooLarge(Int)` — 內層明文長度超過 `MAX_PLAINTEXT_SIZE`。
- `CiphertextTooShort` — 記錄短於 `5 + tag_len`、長度欄位超過 `MAX_CIPHERTEXT_SIZE`，或外層長度與緩衝區長度不符。
- `BadContentType` — 金鑰安裝後收到的外層記錄型別 ≠ `ApplicationData`。
- `InnerPlaintextMalformed` — 已驗證的負載不包含有效的內層 `ContentType`。

## AEAD 密碼家族 {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // 金鑰 16、標籤 16 — §9.1 強制支援
    | Aes256Gcm                  // 金鑰 32、標籤 16 — §9.1 建議支援
    | ChaCha20Poly1305           // 金鑰 32、標籤 16 — §9.1 強制支援
    | Aes128Ccm                  // 金鑰 16、標籤 16 — 僅解析，不參與協商
    | Aes128Ccm8                 // 金鑰 16、標籤 8  — 僅解析，不參與協商
    | Unknown;
```

`AeadKind` 提供 `key_len()`、`iv_len()`（恆為 `12`）與 `tag_len()`（`Aes128Ccm8` 為 `8`，其餘為 `16`）；請參閱 [`aead_kind_sizes`](#references)。`AeadState.seal` 與 `AeadState.open` 實作了 `Aes128Gcm`、`Aes256Gcm` 與 `ChaCha20Poly1305`；`Aes128Ccm`、`Aes128Ccm8` 與 `Unknown` 僅為密碼套件診斷而解析，若傳入 `seal` 或 `open` 則回傳 `Tls13RecordError.AeadFailure`。

## 分段（§5.1） {#fragmentation-5-1}

`core.net.tls13.record.fragment` 提供兩個輔助項目：

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — 將 `data` 切分為最多 `MAX_PLAINTEXT_SIZE` 位元組的區塊，並以零填充各自封裝（空切片會輸出零位元組且不會推進 `seq`）。請注意，`AeadState.seal` 會在附加 1 位元組的內層 `ContentType` 之後才檢查 `inner.len() <= MAX_PLAINTEXT_SIZE`，因此單一未填充記錄最多只能容納 `MAX_PLAINTEXT_SIZE - 1` 個內容位元組；完整的 `MAX_PLAINTEXT_SIZE` 位元組區塊將會觸發 `PlaintextTooLarge`。
- `HandshakeReassembler` — 透過 `push(&mut self, bytes: &[Byte])` 緩衝已解封的 `Handshake` 記錄負載，以 `buffered(&self) -> Int` 回報緩衝區長度，並透過 `take_next(&mut self) -> Maybe<List<Byte>>` 取出完整的 4 位元組分幀交握訊息（1 位元組型別 + 24 位元大端序長度 + 主體）。

請參閱 [`fragment_reassembler`](#references) 與 [`seal_all_fragmenting`](#references)。

## 參考資料 {#references}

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
