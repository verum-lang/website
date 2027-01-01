---
sidebar_position: 5
title: "TLS 1.3 記錄層（RFC 8446 §5）"
description: "外層明文分幀、內層明文填補、AEAD 封裝／解封、序號計數器單調性，以及交握片段重組。"
status: partial
status_detail: "core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} 所有測試套件與傘狀 core-tests/net/tls13 測試套件皆已在直譯器下通過，涵蓋 TlsPlaintext/TLSInnerPlaintext 分幀、AES-128-GCM 與 ChaCha20-Poly1305 的 AeadState 封裝／解封與竄改拒絕、seal_all 以及 HandshakeReassembler；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/zh-tw/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 記錄層 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` 實作介於 TLS 1.3 交握／應用程式酬載與傳輸串流之間的記錄分幀。它對兩種 RFC 8446 載體建立模型：

- **`TlsPlaintext`** — 加密前的記錄（初始交握訊息與舊版 `ChangeCipherSpec` 相容性記錄）。
- **`TLSCiphertext`** — 在安裝流量金鑰後由 `AeadState` 封裝與解封的受 AEAD 保護記錄。

## 快速入門 {#quick-start}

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

    // 以 3 位元組內層填補進行封裝；外層內容型別恆為 23（ApplicationData）。
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // 遭到竄改的標籤會以 AeadFailure 失敗，且不會推進 rx.seq()。
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // 還原標籤即可鑑別內層明文並推進 rx.seq()。
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## 外層記錄（`TlsPlaintext`，§5.1） {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8，取自 {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // 在線路上恆為 0x0303
    uint16          length;
    opaque          fragment[length];
}
```

`ContentType` 代碼點（`core.net.tls13.record.content_type`）：

| 代碼 | 變體 | 用途 |
| :---: | --- | --- |
| `0` | `Invalid` | 永不寫入；接收時予以拒絕 |
| `20` | `ChangeCipherSpec` | 舊版中介設備相容性（§D.4） |
| `21` | `Alert` | 警告與致命警報（RFC 8446 §6） |
| `22` | `Handshake` | `ClientHello`、`ServerHello` 與其他交握訊息 |
| `23` | `ApplicationData` | 所有已加密 TLS 1.3 記錄的外層記錄型別 |
| 其他 | `Unknown(UInt8)` | 未識別的線路代碼點 |

`core.net.tls13.record.plaintext` 中的長度上限：`MAX_PLAINTEXT_SIZE = 16384`（2¹⁴）與 `MAX_CIPHERTEXT_SIZE = 16640`（2¹⁴ + 256）。`TlsPlaintext.encode` 會以 `RecordEncodeError.FragmentTooLarge(Int)` 拒絕超過 `MAX_PLAINTEXT_SIZE` 的片段。`TlsPlaintext` 上的欄位帶有 `public(in core.net)` 可見性：

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

空的 `Handshake` 記錄會編碼為 5 位元組標頭 `[0x16, 0x03, 0x03, 0x00, 0x00]`。

## 內層明文（`TLSInnerPlaintext`，§5.2） {#inner-plaintext-tlsinnerplaintext-5-2}

已加密記錄一律攜帶外層內容型別 `ApplicationData`（`23`）。在 AEAD 密文內部，解密後的內層酬載具有下列佈局：

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // 真實的內層 ContentType
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` 會從尾端反向掃描過零填補位元組以定位真實的 `ContentType`：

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

`RecordDecodeError` 中的錯誤變體：

- `RecordDecodeError.NoContentType` — 解密後緩衝區為空或全為零，找不到非零的內容型別位元組。
- `RecordDecodeError.InvalidInnerType` — 解碼出的內層內容型別為 `ContentType.Invalid`（`0`）。

## AEAD 封裝與解封（`AeadState`，§5.2–§5.3） {#aead-seal-and-open-aeadstate-5-2-5-3}

每個流量方向擁有一個透過 `AeadState.new(kind, key, iv)` 初始化的 `AeadState`（可透過 `seq(&self) -> UInt64` 檢視序號計數器）：

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

每筆記錄的 12 位元組 nonce（§5.3）：

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` 會以大端序位元組順序與 `iv` 的最後 8 個位元組進行 XOR 運算；`iv` 的前 4 個位元組則保持不變。

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`：

1. 若 `seq >= 0xFFFFFFFFFFFFFFFF_u64`，回傳 `Tls13RecordError.SequenceOverflow`。
2. 建構內層明文（`content || content_type || zeros[padding_len]`）。若 `inner.len() > MAX_PLAINTEXT_SIZE`，回傳 `Tls13RecordError.PlaintextTooLarge(inner.len())`（未填補的記錄至多容納 `MAX_PLAINTEXT_SIZE - 1` 個內容位元組）。
3. 組成 5 位元組外層標頭 `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`（`ct_len = inner.len() + tag_len`）作為 AAD。
4. 在 `(key, nonce, aad)` 下封裝 `inner`，遞增 `seq += 1`，並回傳 `header || ciphertext`。

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`：

1. 若已達 `UInt64` 上限則以 `SequenceOverflow` 拒絕，若 `record.len() < 5 + tag_len` 則以 `CiphertextTooShort` 拒絕。
2. 要求外層型別為 `ApplicationData`（否則為 `BadContentType`）、`ct_len <= MAX_CIPHERTEXT_SIZE` 且 `record.len() == 5 + ct_len`（否則為 `CiphertextTooShort`）。
3. 使用 5 位元組外層標頭作為 AAD 驗證 AEAD 標籤；標籤失敗會回傳 `Tls13RecordError.AeadFailure` 且不推進 `seq`。
4. 推進 `seq += 1` 並剝除內層填補與型別；畸形的內層明文會回傳 `Tls13RecordError.InnerPlaintextMalformed`。

## 錯誤目錄（`Tls13RecordError`） {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| 變體 | 成因 |
| --- | --- |
| `SequenceOverflow` | 序號計數器已達 `2⁶⁴ − 1`；呼叫端必須重新協商金鑰（`KeyUpdate`）或關閉連線 |
| `AeadFailure` | AEAD 標籤驗證失敗、金鑰長度與 `AeadKind` 不符或不支援的密碼套件家族 |
| `PlaintextTooLarge(Int)` | 內層明文超過 `MAX_PLAINTEXT_SIZE`（`16384`） |
| `CiphertextTooShort` | 記錄短於 `5 + tag_len`、長度超過 `MAX_CIPHERTEXT_SIZE` 或外層長度不符 |
| `BadContentType` | 啟用加密後，外層記錄型別並非 `ApplicationData`（`23`） |
| `InnerPlaintextMalformed` | 通過鑑別的明文缺乏有效的內層 `ContentType` |

## AEAD 密碼套件家族（`AeadKind`） {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // 金鑰 16、標籤 16 — §9.1 強制支援
    | Aes256Gcm                  // 金鑰 32、標籤 16 — §9.1 建議支援
    | ChaCha20Poly1305           // 金鑰 32、標籤 16 — §9.1 強制支援
    | Aes128Ccm                  // 金鑰 16、標籤 16 — 可剖析，不進行協商
    | Aes128Ccm8                 // 金鑰 16、標籤 8  — 可剖析，不進行協商
    | Unknown;
```

`AeadKind` 公開 `key_len()`、`iv_len()`（`12`）與 `tag_len()`（`Aes128Ccm8` 為 `8`，其餘為 `16`）。`AeadState.seal` 與 `AeadState.open` 會執行 `Aes128Gcm`、`Aes256Gcm` 與 `ChaCha20Poly1305`；`Aes128Ccm`、`Aes128Ccm8` 與 `Unknown` 則會回傳 `Tls13RecordError.AeadFailure`。

## 分片與交握重組（`record.fragment`） {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — 將 `data` 分塊並以零填補封裝每個片段（空切片會輸出零位元組且維持 `seq` 不變）。由於 `AeadState.seal` 在附加 1 位元組內層 `ContentType` 後強制要求 `inner.len() <= MAX_PLAINTEXT_SIZE`，大小為完整 `MAX_PLAINTEXT_SIZE` 位元組的分塊會觸發 `PlaintextTooLarge`。
- `HandshakeReassembler` — 透過 `push(&mut self, bytes: &[Byte])` 緩衝已解密的 `Handshake` 記錄片段、透過 `buffered(&self) -> Int` 回報已緩衝長度，並透過 `take_next(&mut self) -> Maybe<List<Byte>>` 擷取完整的 4 位元組分幀交握訊息。

## 另請參閱 {#see-also}

- [`core.net.tls13` 總覽](/zh-tw/docs/stdlib/net/tls/) — 模組對照表與一致性狀態。
- [金鑰排程](/zh-tw/docs/stdlib/net/tls/keyschedule) — 為 `AeadState` 推導金鑰與 IV。
- [`core.net.tls`](/zh-tw/docs/stdlib/net#tls-transport) — `TlsStream` 與 Linux kTLS 卸載（`enable_ktls`）。
