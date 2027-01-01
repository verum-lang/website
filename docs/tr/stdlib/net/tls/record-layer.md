---
sidebar_position: 5
title: "TLS 1.3 kayıt katmanı (RFC 8446 §5)"
description: "Dış düz metin çerçeveleme, iç düz metin dolgusu, AEAD mühürleme/açma, sıra sayacı monotonluğu ve el sıkışma parçası yeniden birleştirme."
status: partial
status_detail: "Tüm core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} paketleri ve şemsiye core-tests/net/tls13 paketi; TlsPlaintext/TLSInnerPlaintext çerçevelemesi, AES-128-GCM ve ChaCha20-Poly1305 AeadState mühürleme/açma ve tahrifat reddi, seal_all ile HandshakeReassembler kapsamıyla yorumlayıcı altında geçer; yerel AOT eşliği ayrı olarak takip edilir."
locale: "tr"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/tr/docs/stdlib/net/tls/record-layer"
---

# TLS 1.3 kayıt katmanı — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record`, TLS 1.3 el sıkışma/uygulama yükleri ile aktarım
akışı arasında yer alan kayıt çerçevelemesini uygular. İki RFC 8446
taşıyıcısını modeller:

- **`TlsPlaintext`** — şifreleme öncesi kayıtlar (ilk el sıkışma uçuşları ve eski `ChangeCipherSpec` uyumluluk kayıtları).
- **`TLSCiphertext`** — trafik anahtarları kurulduktan sonra `AeadState` tarafından mühürlenen ve açılan AEAD korumalı kayıtlar.

## Hızlı başlangıç {#quick-start}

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

    // 3 baytlık iç dolguyla mühürle; dış içerik türü her zaman 23 (ApplicationData) olur.
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Tahrif edilmiş etiket AeadFailure ile başarısız olur ve rx.seq() değerini ilerletmez.
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // Etiketi geri yüklemek iç düz metni doğrular ve rx.seq() değerini ilerletir.
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Dış kayıt (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // {20, 21, 22, 23} içinde u8
    ProtocolVersion legacy_record_version;     // aktarımda her zaman 0x0303
    uint16          length;
    opaque          fragment[length];
}
```

`ContentType` kod noktaları (`core.net.tls13.record.content_type`):

| Kod | Varyant | Kullanım |
| :---: | --- | --- |
| `0` | `Invalid` | Asla yazılmaz; alındığında reddedilir |
| `20` | `ChangeCipherSpec` | Eski ara kutu uyumluluğu (§D.4) |
| `21` | `Alert` | Uyarı ve ölümcül uyarılar (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello` ve diğer el sıkışma iletileri |
| `23` | `ApplicationData` | Şifrelenmiş tüm TLS 1.3 kayıtları için dış kayıt türü |
| diğer | `Unknown(UInt8)` | Tanınmayan aktarım kod noktası |

`core.net.tls13.record.plaintext` içindeki uzunluk sınırları:
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) ve `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode`, `MAX_PLAINTEXT_SIZE` değerini aşan
parçaları `RecordEncodeError.FragmentTooLarge(Int)` ile reddeder.
`TlsPlaintext` alanları `public(in core.net)` görünürlüğü taşır:

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Boş bir `Handshake` kaydı 5 baytlık `[0x16, 0x03, 0x03, 0x00, 0x00]` başlığı
olarak kodlanır.

## İç düz metin (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Şifrelenmiş kayıtlar her zaman dış içerik türü olarak `ApplicationData` (`23`)
taşır. AEAD şifreli metninin içinde, şifresi çözülmüş iç yük şu düzene
sahiptir:

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // gerçek iç ContentType
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext`, gerçek `ContentType` değerini bulmak için sondaki
sıfır dolgu baytlarını geriye doğru tarar:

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

`RecordDecodeError` içindeki hata varyantları:

- `RecordDecodeError.NoContentType` — sıfır olmayan içerik türü baytı bulunmayan boş veya tümü sıfır çözülmüş arabellek.
- `RecordDecodeError.InvalidInnerType` — çözülen iç içerik türü `ContentType.Invalid` (`0`).

## AEAD mühürleme ve açma (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

Her trafik yönü `AeadState.new(kind, key, iv)` ile başlatılan bir `AeadState`
sahibidir (sıra sayacını `seq(&self) -> UInt64` ile inceleyin):

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Kayıt başına 12 baytlık tek kullanımlık sayı (nonce, §5.3):

```text
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq`, big-endian bayt sırasıyla `iv`'nin son 8 baytına XOR'lanır; `iv`'nin
ilk 4 baytı değişmeden geçer.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>`:

1. `seq >= 0xFFFFFFFFFFFFFFFF_u64` ise `Tls13RecordError.SequenceOverflow` döndürür.
2. İç düz metni oluşturur (`content || content_type || zeros[padding_len]`). `inner.len() > MAX_PLAINTEXT_SIZE` ise `Tls13RecordError.PlaintextTooLarge(inner.len())` döndürür (dolgusuz bir kayıt en fazla `MAX_PLAINTEXT_SIZE - 1` içerik baytı tutar).
3. AAD olarak 5 baytlık dış başlığı `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` (`ct_len = inner.len() + tag_len`) oluşturur.
4. `inner` verisini `(key, nonce, aad)` altında mühürler, `seq += 1` artırır ve `header || ciphertext` döndürür.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>`:

1. `UInt64` azamisinde `SequenceOverflow` ile veya `record.len() < 5 + tag_len` ise `CiphertextTooShort` ile reddeder.
2. Dış tür olarak `ApplicationData` (aksi halde `BadContentType`), `ct_len <= MAX_CIPHERTEXT_SIZE` ve `record.len() == 5 + ct_len` (aksi halde `CiphertextTooShort`) gerektirir.
3. 5 baytlık dış başlığı AAD olarak kullanarak AEAD etiketini doğrular; etiket hatası `seq` değerini ilerletmeden `Tls13RecordError.AeadFailure` döndürür.
4. `seq += 1` ilerletir ve iç dolgu/türü soyar; bozuk iç düz metin `Tls13RecordError.InnerPlaintextMalformed` döndürür.

## Hata kataloğu (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| Varyant | Neden |
| --- | --- |
| `SequenceOverflow` | Sıra sayacı `2⁶⁴ − 1` değerine ulaştı; çağıran anahtar yenilemeli (`KeyUpdate`) veya kapatmalıdır |
| `AeadFailure` | AEAD etiket doğrulaması başarısız oldu, anahtar uzunluğu `AeadKind` ile uyuşmadı veya desteklenmeyen şifre ailesi |
| `PlaintextTooLarge(Int)` | İç düz metin `MAX_PLAINTEXT_SIZE` (`16384`) sınırını aştı |
| `CiphertextTooShort` | Kayıt `5 + tag_len` değerinden kısa, uzunluk `MAX_CIPHERTEXT_SIZE` üzerinde veya dış uzunluk uyuşmuyor |
| `BadContentType` | Şifreleme etkinleştirildikten sonra dış kayıt türü `ApplicationData` (`23`) değildi |
| `InnerPlaintextMalformed` | Kimliği doğrulanmış düz metin geçerli bir iç `ContentType` içermiyordu |

## AEAD şifre aileleri (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // anahtar 16, etiket 16 — zorunlu §9.1
    | Aes256Gcm                  // anahtar 32, etiket 16 — önerilen §9.1
    | ChaCha20Poly1305           // anahtar 32, etiket 16 — zorunlu §9.1
    | Aes128Ccm                  // anahtar 16, etiket 16 — ayrıştırılır, uzlaşılmaz
    | Aes128Ccm8                 // anahtar 16, etiket 8  — ayrıştırılır, uzlaşılmaz
    | Unknown;
```

`AeadKind`; `key_len()`, `iv_len()` (`12`) ve `tag_len()` (`Aes128Ccm8` için `8`, diğerleri için `16`) sunar. `AeadState.seal` ve `AeadState.open`; `Aes128Gcm`, `Aes256Gcm` ve `ChaCha20Poly1305` ailelerini çalıştırır; `Aes128Ccm`, `Aes128Ccm8` ve `Unknown` ise `Tls13RecordError.AeadFailure` döndürür.

## Parçalama ve el sıkışma yeniden birleştirme (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — `data` dilimini parçalara böler ve her parçayı sıfır dolguyla mühürler (boş bir dilim sıfır bayt yayar ve `seq` değerini değiştirmez). `AeadState.seal`, 1 baytlık iç `ContentType` eklendikten sonra `inner.len() <= MAX_PLAINTEXT_SIZE` kuralını zorladığı için tam `MAX_PLAINTEXT_SIZE` baytlık parçalar `PlaintextTooLarge` tetikler.
- `HandshakeReassembler` — şifresi çözülmüş `Handshake` kayıt parçalarını `push(&mut self, bytes: &[Byte])` ile arabelleğe alır, arabellekteki uzunluğu `buffered(&self) -> Int` ile bildirir ve `take_next(&mut self) -> Maybe<List<Byte>>` ile 4 baytlık çerçevelenmiş tam el sıkışma iletilerini çıkarır.

## Ayrıca bkz. {#see-also}

- [`core.net.tls13` genel bakış](/tr/docs/stdlib/net/tls/) — modül haritası ve uyumluluk durumu.
- [Anahtar çizelgesi](/tr/docs/stdlib/net/tls/keyschedule) — `AeadState` için anahtar ve IV türetme.
- [`core.net.tls`](/tr/docs/stdlib/net#tls-transport) — `TlsStream` ve Linux kTLS yük boşaltma (`enable_ktls`).
