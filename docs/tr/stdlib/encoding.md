---
sidebar_position: 34
title: encoding
description: "Veri kodlama ve serileştirme (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)."
status: partial
status_detail: "Varint yorumlayıcı altında kararlıdır; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack ve der kısmi yorumlayıcı kapsamına sahiptir; pem doğrulanmamış durumdadır ve yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/encoding"
canonicalSha256: "dfcd1da064828510"
slug: "/tr/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Halka 2 (`data`) — Saf Verum veri kodlama ve serileştirme**

`core.encoding`, C FFI bağımlılıkları olmaksızın metinsel, ikili ve
kriptografik aktarım biçimleri için saf Verum kodlayıcıları, çözücüleri ve
kanonikleştirme yardımcıları sağlar. Tüm çözücüler, kötü niyetli girdilere
karşı koruma sağlamak için açık iç içe geçme, uzunluk veya boyut sınırları
uygular.

## Biçim seçimi {#choosing-a-format}

| Gereksinim | Alt modül | Notlar |
|------|-----------|-------|
| İnsan tarafından okunabilir yapılandırma, REST API'leri, günlükler | `core.encoding.json` | Sınırlı `parse_strict` ve `decode_bytes_strict` ile katı RFC 8259 ayrıştırıcısı |
| Kodekler arası biçimden bağımsız değişim | `core.encoding.value` | Açık kayıplı/kayıpsız dönüşümlere sahip evrensel `Value` ADT'si |
| İmzalama veya özetleme için deterministik JSON | `core.encoding.jcs` | RFC 8785 UTF-16 anahtar sıralaması ve sıkıştırılmış yayım |
| JSON alt ağaçlarını adresleme veya yama uygulama | `core.encoding.json_pointer`, `core.encoding.json_patch` | RFC 6901 işaretçileri ve atomik RFC 6902 yama uygulaması |
| PostgreSQL ikili JSONB aktarım yükleri | `core.encoding.jsonb` | Sürüm ön ekli UTF-8 JSON zarfı (`0x01`); SQLite JSONB'den ayrıdır |
| Belge depoları, ObjectId'ler, türlendirilmiş ikili belgeler | `core.encoding.bson` | Ekleme sırası ve kanonik kodlayıcılarla BSON v1.1 |
| Sıkıştırılmış kendi kendini tanımlayan ikili biçim, COSE, WebAuthn | `core.encoding.cbor` | RFC 8949 belirli/belirsiz kod çözme ve deterministik §4.2 kodlama |
| Sıkıştırılmış ikili JSON alternatifi (RPC, önbellekler) | `core.encoding.msgpack` | `Ext` dahil tam MessagePack aktarım türleri |
| URL güvenli veya standart bayt-metin aktarımı | `core.encoding.base64`, `core.encoding.hex` | `Text` / `&Text` alır ve döndürür |
| TOTP sırları, DNSSEC NSEC3, Bitcoin/IPFS kimlikleri | `core.encoding.base32`, `core.encoding.base58` | `&[Byte]` / `List<Byte>` alır ve döndürür |
| X.509 sertifikaları, anahtarlar, PKIX yapıları | `core.encoding.pem`, `core.encoding.der` | RFC 7468 PEM çerçeveleme ve katı X.690 DER imleç/kodlayıcıları |
| Sıkıştırılmış tamsayı aktarım çerçeveleme | `core.encoding.varint` | SQLite 1–9 bayt varint'leri ve QUIC 1/2/4/8 bayt varint'leri |

**LEB128** (Protocol Buffers little-endian varint'leri) burada yinelenmek yerine
kendi aktarım biçiminin yanında, `core.protobuf.wire` içinde yer alır.

## Hızlı başlangıç {#quick-start}

```verum
mount core.encoding.json.{parse_strict, stringify, JsonError};
mount core.encoding.jcs.{canonicalize_value, JcsError};
mount core.encoding.base64.{encode_url};
mount core.hash.crypto.sha256.{Sha256};

fn canonical_digest_token(raw: &Text) -> Result<Text, JcsError> {
    let parsed = match parse_strict(raw, 65_536) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(JcsError.JsonParseFailed(e)),
    };
    let canonical = canonicalize_value(&parsed)?;
    let digest = Sha256.digest(canonical.as_bytes());
    Result.Ok(encode_url(&digest))
}

fn main() {
    let a = canonical_digest_token(&"{\"b\":1,\"a\":2}").unwrap();
    let b = canonical_digest_token(&"{ \"a\": 2, \"b\": 1 }").unwrap();
    assert_eq(a, b);
}
```

## Alt modüller {#submodules}

| Alt modül | Amaç | Belirtim |
|-----------|---------|---------------|
| `encoding.json` | `JsonValue` içine JSON ayrıştırma ve serileştirme | RFC 8259 |
| `encoding.value` | Evrensel şemasız `Value` ADT'si ve JSON dönüşümleri | `core.encoding.value` |
| `encoding.jsonb` | PostgreSQL sürüm ön ekli ikili JSONB zarfı | PostgreSQL wire v1 |
| `encoding.jcs` | JSON Kanonikleştirme Şeması (imzalama-deterministik) | RFC 8785 |
| `encoding.json_pointer` | JSON alt değeri araması için yol sözdizimi | RFC 6901 |
| `encoding.json_patch` | Atomik JSON Patch belge dönüşümleri | RFC 6902 |
| `encoding.bson` | Kanonik kodlamalı ikili JSON belge kodeği | BSON v1.1 |
| `encoding.cbor` | Özlü İkili Nesne Temsili (CBOR) | RFC 8949 |
| `encoding.msgpack` | MessagePack ikili kodlayıcı ve çözücüsü | MessagePack belirtimi |
| `encoding.base64` | Base64 standart ve URL güvenli kodekleri (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 Standard ve ExtendedHex kodekleri (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Bitcoin tarzı Base58 ve Base58Check (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Küçük/büyük harfli hex kodlayıcı ve çözücüsü (`Text`) | RFC 4648 §8 |
| `encoding.pem` | DER yığınları için PEM metinsel zarfı | RFC 7468 |
| `encoding.varint` | SQLite 1–9 bayt varint'leri ve QUIC 1/2/4/8 bayt varint'leri | SQLite / RFC 9000 §16 |
| `encoding.der` | ASN.1 Ayırt Edici Kodlama Kuralları (DER) okuyucu ve kodlayıcıları | X.690 |

Şemsiye `core.encoding` modülü, alt modüller genelindeki temel türleri ve hata
tanımlarını yeniden dışa aktarır: `JsonValue`, `JsonError`, `JsonErrorKind`,
`parse`, `parse_value`, `stringify`, `stringify_pretty`, `Value`, `ConvertError`,
`JsonbValue`, `JsonbError`, `JSONB_VERSION_1`, `BsonValue`, `BsonDocument`,
`BsonDocumentBuilder`, `BsonObjectId`, `BsonBinary`, `BsonRegex`,
`BsonTimestamp`, `BsonError`, `CborValue`, `CborError`, `MAX_CBOR_NESTING`,
`Base64Error`, `Base64ErrorKind`, `Base32Error`, `Base58Error`, `HexError`,
`HexErrorKind`, `VarintError`, `VarintErrorKind`, `QUIC_VARINT_MAX`,
`DerReader`, `DerError`, `DerErrorKind`, `Tag`, `TagClass`, `BitString` ve
`Time` (`DerTime` yeniden dışa aktarımı).

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public type JsonError is {
    public kind: JsonErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
};

public type JsonErrorKind is
      UnexpectedEof
    | UnexpectedChar
    | InvalidEscape
    | InvalidNumber
    | InvalidUnicode
    | DepthLimit
    | StringTooLong
    | ArrayTooLarge
    | ObjectTooLarge
    | TrailingGarbage
    | DuplicateKey
    | DocumentTooLarge
    | InvalidLimit;
```

### İşlevler, erişimciler ve oluşturucular {#functions-accessors-and-builders}

| Öğe | İmza | Notlar |
|------|-----------|-------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Tam belge; sondaki belirteçleri reddeder; yinelenen anahtarda sonuncusu kazanır |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Ayırmadan önce bayt sınırını zorlar ve çözümlenmiş yinelenen anahtarları (`DuplicateKey`) reddeder |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | `Text.from_utf8_lossy` aracılığıyla kayıplı UTF-8 dönüşümü, ardından `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Geçersiz UTF-8'i (`InvalidUnicode`, tam bayt konumunda) reddeder, `max_bytes` sınırını zorlar ve yinelenen anahtarları reddeder |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Baştaki tek bir JSON değerini ayrıştırır ve sondaki girdiyi yok sayar |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Eşlem yineleme sırasına göre sıkıştırılmış serileştirme |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | İki boşluklu girintili serileştirme |
| `JsonValue` erişimcileri | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Türlendirilmiş çıkarım için `Bool` veya `Maybe<...>` döndürür |
| Oluşturucular | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | `JsonValue` için serbest işlev kurucuları |

### Anlambilim ve yerleşik sınırlar {#semantics-and-built-in-limits}

`JsonValue`, `PartialEq` uygular ve `Clone` türetir (`CborValue`,
`Base32Alphabet` ve `DerTime` da `Clone` türetir ve her `core.encoding`
hata türü `Display`, `Debug`, `PartialEq` ve `Eq` uygular). Diziler öğe öğe sırasıyla karşılaştırılır;
nesneler ekleme sırasından bağımsız olarak anahtarları ve karşılık gelen değerleri
karşılaştırır; dizgeler Unicode içeriğine göre karşılaştırılır. `JsonInt` ve
`JsonFloat`, tam olarak aynı matematiksel sayıyı temsil ettiklerinde eşit kabul
edilir (`9007199254740993`, `9007199254740992.0` değerinden farklıdır).
Doğrudan oluşturulan bir `JsonFloat(Float.nan())`, dizilerin veya nesnelerin içi
dahil olmak üzere kendisine eşit değildir.

Tüm ayrıştırıcı giriş noktaları dahili güvenlik tavanlarını zorunlu kılar:
iç içe geçme derinliği 256 (`DepthLimit`), tek dizge uzunluğu 32 MiB
(`StringTooLong`), dizi uzunluğu 1.000.000 öğe (`ArrayTooLarge`) ve nesne
boyutu 1.000.000 anahtar (`ObjectTooLarge`). `parse_strict` ve
`decode_bytes_strict` ek olarak negatif sınırları (`InvalidLimit`),
`max_bytes` sınırını aşan girdileri (`DocumentTooLarge`) ve Unicode kaçışları
aracılığıyla farklı yazılmış olsa bile yinelenen anahtarları (`"name"` ve
`"\u006eame"` gibi) reddeder.

`JsonError` 1 tabanlı `line`, 1 tabanlı UTF-8 bayt `column` ve 0 tabanlı
`byte_offset` bilgilerini kaydeder. Ayrıştırma sahiplenilmiş bir değer ağacı
(`Text`, `List`, `Map`) kurar ve her zaman `JsonValue` üretir; açık alan
doğrulaması için [JSON tarif kitabına](/tr/docs/cookbook/json) bakın.
`stringify` veya `stringify_pretty` çağırmadan önce kayan noktalı sayıların
sonlu olduğunu doğrulayın.

## `value` {#value}

`core.encoding.value`, dönüştürme ve doğrulama boru hatlarının tek bir aktarım
temsiline bağlanmaması için kodlayıcılar arasında paylaşılan evrensel şemasız
`Value` ADT'sini tanımlar.

```verum
mount core.encoding.value.*;

public type Value is
      VNull
    | VBool(Bool)
    | VInt(Int)
    | VFloat(Float)
    | VText(Text)
    | VBytes(List<Byte>)
    | VArray(List<Value>)
    | VMap(List<(Text, Value)>)
    | VTimestamp(Int)
    | VUuid(List<Byte>)
    | VDecimal(List<Byte>)
    | VExtension { tag: Int, payload: List<Byte> };

public type ConvertError is
      CeUnsupportedVariant(Text)
    | CeIntegerOutOfRange { value: Int, target: Text }
    | CeBytesNotUuid(Int)
    | CeBytesNotDecimal(Int)
    | CeDuplicateMapKey(Text)
    | CeMapKeyNotText
    | CeExtensionUnsupported(Int);
```

| Öğe | İmza | Davranış |
|------|-----------|----------|
| Kurucular | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Doğrudan `Value` varyantları oluşturur |
| Doğrulanmış kurucular | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Tam olarak 16 bayt gerektirir; aksi halde `Maybe.None` döndürür |
| İnceleme | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | Skaler denetimi `VArray` ve `VMap` için `false` döner |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Yapısal eşitlik; kayan noktalı sayılar IEEE-754 bit örüntüsüne (`to_bits()`) göre, `VMap` ise girdi sırasıyla karşılaştırılır |
| `from_json` | `fn(&JsonValue) -> Value` | Kayıpsız dönüşüm; `JsonObject` girdileri kaynak eşlem yineleme sırasını korur |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Yinelenen `VMap` anahtarlarını (`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` varyantlarını (`CeUnsupportedVariant`) ve `VExtension` (`CeExtensionUnsupported`) varyantını reddeder |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Yinelenen son eşlem anahtarını tutar; `VTimestamp`'i `JsonInt` milisaniyeye eşler ve ikili varyantları `bytes:`, `uuid:`, `decimal:` veya `ext(tag):` ön ekli küçük harfli hex dizgeleri olarak işler |

Örneğin `VBytes([0_u8, 15_u8, 160_u8, 255_u8])`, `to_json_lossy` altında
`JsonString("bytes:000fa0ff")` haline gelir.

## `jsonb` {#jsonb}

`core.encoding.jsonb`, **PostgreSQL** ikili JSONB aktarım zarfını uygular:
1 baytlık sürüm ön eki (`0x01`) ve ardından UTF-8 JSON metni. Doğrudan
`core.database.postgres.wire.codec` tarafından tüketilir.

:::note{title="PostgreSQL JSONB ve SQLite JSONB"}
PostgreSQL JSONB ile SQLite JSONB aynı adı paylaşır, ancak aynı aktarım biçimini
paylaşmaz. SQLite'ın ikili JSONB'si sürüm ön eki olmadan etiketli yarım bayt
(nibble) başlıkları kullanır ve `core.database.sqlite.native.jsonb_binary_format`
içinde yer alır. `core.encoding.jsonb` modülünü yalnızca PostgreSQL sürüm ön ekli
aktarım düzeni için kullanın.
:::

```verum
mount core.encoding.jsonb.*;

public const JSONB_VERSION_1: Int = 1;

public type JsonbValue is {
    public version: Int,
    public json_text: Text,
};

public type JsonbError is
      JbeEmpty
    | JbeUnsupportedVersion(Int)
    | JbeBadUtf8
    | JbeBadJson(JsonError)
    | JbeBadValue(ConvertError);
```

| Öğe | İmza | Davranış |
|------|-----------|----------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Metni `JSONB_VERSION_1` ile sarmalar |
| `JsonbValue` yöntemleri | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Zarf alanlarına erişir veya yükü ayrıştırır |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | JSON metnini yeniden ayrıştırmadan veya biçimlendirmeden `0x01` ön ekini ekler |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Sürüm baytını (`1`) ve UTF-8'i doğrular; JSON ayrıştırmayı erteler |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Doğrudan `JsonValue` ile gidiş-dönüş yapar |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | `core.encoding.value.Value` üzerinden gidiş-dönüş yapar; `ConvertError` hatasını `JbeBadValue` içinde sunar |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — JSON Kanonikleştirme Şeması (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs`, kriptografik imzalama (JWS-on-JSON, W3C Doğrulanabilir
Kimlik Bilgileri, DID'ler, Matrix olayları ve imzalı derleme bildirimleri) için
deterministik JSON üretir. `canonicalize` kanonik UTF-8 bayt dizisini doğrudan
yayar; `canonicalize_value` baytları `Text` olarak sarmalar; `canonicalize_str`
kanonikleştirmeden önce `parse_strict` çalıştırır (Unicode kaçış yazımlarında
bile yinelenen anahtarları reddeder).

| Kural | RFC 8785 | Etki |
|------|----------|--------|
| Nesne anahtarları UTF-16 kod birimlerine göre sıralanır | §3.2.3 | `{"b":1,"a":2}` -> `{"a":2,"b":1}` (`O(n log n)` birleştirme sıralaması) |
| Belirteçler arası boşluk yok | §3.2.4 | Sıkıştırılmış çıktı |
| Güvenli tamsayı aralığındaki tamsayı değerli kayan noktalılar daraltılır | §3.2.2.1 | `1.0` -> `1` |
| En az dizge kaçışı | §3.2.1 | Yalnızca `"`, `\` ve U+0000..U+001F denetim karakterlerini kaçırır |

Astral düzlem kod noktaları (U+10000+), sıralamanın standart ECMAScript UTF-16
sıralamasıyla eşleşmesi için anahtar karşılaştırmasından önce UTF-16 vekil
çiftlerine genişletilir. Sonlu olmayan kayan noktalılar (`NaN`, ±Inf)
`JcsError.UnsupportedValue` döndürür.

```verum
mount core.encoding.jcs.{canonicalize_str, JcsError};
mount core.hash.crypto.sha256.{Sha256};

fn hash_canonical(raw_json: &Text) -> Result<[Byte; 32], JcsError> {
    let canonical = canonicalize_str(raw_json)?;
    Result.Ok(Sha256.digest(canonical.as_bytes()))
}
```

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, JsonPointerError, MAX_JSON_POINTER_BYTES,
    parse, format_json_pointer, resolve,
};

public const MAX_JSON_POINTER_BYTES: Int = 64 * 1024;

public type JsonPointer is {
    tokens: List<Text>,
};

public type JsonPointerError is
      Malformed(Text)
    | InvalidEscape(Text)
    | PointerTooLong { public limit_bytes: Int };

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

| Belirteç sözdizimi | Anlam |
|--------------|---------|
| `""` | Belgenin kökü |
| `"/foo"` | `"foo"` özelliği |
| `"/foo/0"` | `"foo"` dizisinin `0` dizini |
| `"/a~1b"` | `"a/b"` özelliği (`~1`, `/` olarak açılır) |
| `"/m~0n"` | `"m~n"` özelliği (`~0`, `~` olarak açılır) |

`JsonPointer` değişmez oluşturma ve inceleme yöntemleri sağlar: `root()`,
`from_tokens(&[Text])`, `is_root(&self) -> Bool`, `depth(&self) -> Int`,
`push(&self, token: Text) -> JsonPointer` ve `parent(&self) -> JsonPointer`.

RFC 6901 §4 uyarınca dizi dizini belirteçleri baştaki sıfırları (`"0"` hariç)
yasaklar, okumada `"-"` karakterini reddeder (`resolve` `Maybe.None` döndürür)
ve 64 bitlik tamsayı taşmasına karşı koruma sağlar. `MAX_JSON_POINTER_BYTES`
(64 KiB) boyutundan büyük işaretçiler `JsonPointerError.PointerTooLong` döndürür.

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — JSON Patch (RFC 6902) {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch`, RFC 6901 JSON Pointer kullanarak RFC 6902 yama
dizilerini ayrıştırır ve atomik olarak uygular.

```verum
mount core.encoding.json_patch.{
    JsonPatch, JsonPatchOp, JsonPatchError, parse, apply,
};

public type JsonPatchOp is
      Add     { path: JsonPointer, value: JsonValue }
    | Remove  { path: JsonPointer }
    | Replace { path: JsonPointer, value: JsonValue }
    | Move    { from: JsonPointer, path: JsonPointer }
    | Copy    { from: JsonPointer, path: JsonPointer }
    | Test    { path: JsonPointer, value: JsonValue };

public type JsonPatch is {
    ops: List<JsonPatchOp>,
};

public type JsonPatchError is
      Malformed(Text)
    | BadPointer(Text)
    | MissingField(Text)
    | TargetNotFound(Text)
    | TestFailed(Text)
    | InvalidOp(Text);

public fn parse(patch_text: &Text) -> Result<JsonPatch, JsonPatchError>;
public fn apply(doc: &mut JsonValue, patch: &JsonPatch) -> Result<(), JsonPatchError>;
```

| İşlem | Zorunlu alanlar | Davranış |
|-----------|-----------------|----------|
| `add` | `path`, `value` | Nesne üyesi atar, kökü (`""`) değiştirir veya bir dizi öğesini yazar/sona ekler (`"-"`) |
| `remove` | `path` | Var olan bir nesne anahtarını veya dizi öğesini siler; yoksa `TargetNotFound` ile başarısız olur |
| `replace` | `path`, `value` | Var olan bir hedefi değiştirir; yoksa `TargetNotFound` ile başarısız olur |
| `move` | `from`, `path` | `from` konumunu okur ve kaldırır, ardından `path` konumuna yazar |
| `copy` | `from`, `path` | `from` konumunu okur ve bir kopyasını `path` konumuna yazar |
| `test` | `path`, `value` | `JsonValue` `PartialEq` kullanarak eşitliği denetler; uyuşmazlıkta `TestFailed` ile başarısız olur |

**Atomiklik (RFC 6902 §5):** `apply`, işlem dizisini yürütmeden önce `doc`
belgesini derin kopyalar. Herhangi bir işlem hata döndürürse `*doc` yama
öncesi anlık görüntüye geri yüklenir; böylece çağıranlar yalnızca yamanın
tamamı başarılı olduğunda değişiklik görür.

```verum
mount core.encoding.json.{parse as parse_json, stringify};
mount core.encoding.json_patch.{parse as parse_patch, apply, JsonPatchError};

fn patch_config(doc_text: &Text, patch_text: &Text) -> Result<Text, JsonPatchError> {
    let mut doc = match parse_json(doc_text) {
        Result.Ok(v) => v,
        Result.Err(_) => return Result.Err(JsonPatchError.Malformed("invalid target document")),
    };
    let patch = parse_patch(patch_text)?;
    apply(&mut doc, &patch)?;
    Result.Ok(stringify(&doc))
}
```

## `bson` — Binary JSON (BSON v1.1) {#bson-binary-json-bson-v1-1}

`core.encoding.bson`, BSON v1.1 ikili belge kodeğini saf Verum'da uygular;
tüm kanonik öğe türlerini, little-endian çerçevelemeyi, akıcı belge
oluşturmayı ve içerik özetlemesi için deterministik anahtar sıralı kodlamayı
destekler.

```verum
mount core.encoding.bson.*;

public const MAX_BSON_DOCUMENT_BYTES: Int = 16_777_216;
public const MAX_BSON_NESTING: Int = 100;
public const MAX_BSON_FIELDS: Int = 1_000_000;

public type BsonObjectId is { public bytes: List<Byte> };
public type BsonBinary is { subtype: Byte, data: List<Byte> };
public type BsonRegex is { pattern: Text, options: Text };
public type BsonTimestamp is { increment: UInt32, seconds: UInt32 };
public type BsonDocument is { public fields: List<(Text, BsonValue)> };
public type BsonDocumentBuilder is { fields: List<(Text, BsonValue)> };

public type BsonValue is
      BsonV_Double(Float)
    | BsonV_String(Text)
    | BsonV_Document(Heap<BsonDocument>)
    | BsonV_Array(List<BsonValue>)
    | BsonV_Binary(BsonBinary)
    | BsonV_ObjectId(BsonObjectId)
    | BsonV_Bool(Bool)
    | BsonV_Datetime(Int)
    | BsonV_Null
    | BsonV_Regex(BsonRegex)
    | BsonV_Code(Text)
    | BsonV_Int32(Int)
    | BsonV_Timestamp(BsonTimestamp)
    | BsonV_Int64(Int)
    | BsonV_Decimal128(List<Byte>)
    | BsonV_MinKey
    | BsonV_MaxKey;

public type BsonError is
      BsonE_Truncated(Int)
    | BsonE_BadType(Byte)
    | BsonE_BadLength(Int)
    | BsonE_BadUtf8
    | BsonE_NestingTooDeep
    | BsonE_TooManyFields(Int)
    | BsonE_DocumentTooLarge(Int)
    | BsonE_BadDecimal128
    | BsonE_TrailingBytes(Int)
    | BsonE_MissingDocumentTerminator;
```

### İşlevler ve türler {#functions-and-types}

| Öğe | İmza / Yöntemler | Notlar |
|------|---------------------|-------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Alan ekleme sırasını korur |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | İçerik belirlenimli özetleme için belge anahtarlarını ham UTF-8 baytlarına göre sözlük sırasıyla sıralar |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | `BsonV_Document(Heap<BsonDocument>)` döndürür; sondaki baytları (`BsonE_TrailingBytes`) reddeder |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Yapısal eşitlik; kayan noktalılar `to_bits()` ile karşılaştırılır |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | 12 baytlık ObjectId; ilk 4 bayt big-endian çağ saniyesidir |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Sıraya duyarlı alan listesi |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, türlendirilmiş yardımcılar `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key` ve `build(self) -> BsonDocument` | Akıcı belge oluşturma |
| Aktarım sabitleri | Tür etiketleri `BSON_DOUBLE` (`0x01`) ile `BSON_MAX_KEY` (`0x7F`) arası ve `BSON_MIN_KEY` (`0xFF`); ikili alt türler `BSON_BIN_GENERIC` (`0x00`) ile `BSON_BIN_SENSITIVE` (`0x08`) arası | BSON v1.1 aktarım belirtimiyle eşleşir |

Kullanımdan kaldırılmış aktarım etiketleri (`0x06` Undefined, `0x0C` DBPointer,
`0x0E` Symbol, `0x0F` Code-with-scope) `decode` sırasında kabul edilir ve
çağdaş karşılıklarına (`BsonV_Null`, `BsonV_String` veya kapsamı düşürülmüş
`BsonV_Code`) eşlenir; yeniden kodlama her zaman kanonik değişim etiketini yayar.
`BsonDocument.equals` sıraya duyarlıdır; anahtar sırasından bağımsız eşdeğerlik
için `encode_canonical` tarafından üretilen baytları karşılaştırın.

```verum
mount core.encoding.bson.{
    BsonDocumentBuilder, BsonValue, BsonError,
    encode_canonical, decode,
};

fn round_trip_bson() -> Result<Bool, BsonError> {
    let doc = BsonDocumentBuilder.with_capacity(3)
        .add_string("user", "alice")
        .add_int64("seq", 42)
        .add_bool("active", true)
        .build();
    let wire = encode_canonical(&doc);
    let decoded = decode(wire.as_slice())?;
    Result.Ok(decoded is BsonValue.BsonV_Document(_))
}
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

```verum
mount core.encoding.cbor.*;

public const MAX_CBOR_NESTING: Int = 128;
public const MAX_CBOR_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_CBOR_MAP_ENTRIES: Int = 1_000_000;

public type CborValue is
      CborUint(UInt64)
    | CborNint(UInt64)
    | CborBytes(List<Byte>)
    | CborText(Text)
    | CborArray(List<CborValue>)
    | CborMap(List<(CborValue, CborValue)>)
    | CborTag { tag: UInt64, value: Heap<CborValue> }
    | CborBool(Bool)
    | CborNull
    | CborUndefined
    | CborF64(Float);

public type CborError is
      Truncated(Int)
    | InvalidHeader(Byte)
    | InvalidUtf8
    | InvalidIndefinite
    | NestingTooDeep
    | ArrayTooLarge
    | MapTooLarge
    | TrailingBytes(Int);

public fn from_signed(v: Int) -> CborValue;
public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;
```

COSE (RFC 9052), CWT (RFC 8392), WebAuthn doğrulaması ve CoAP yükleri tarafından
kullanılan sıkıştırılmış kendi kendini tanımlayan ikili biçim. `from_signed(v)`,
negatif olmayan değerleri `CborUint` (major 0) olarak, negatif değerleri ise
`0` yükünün `-1` değerini temsil ettiği `CborNint((-1 - v) as UInt64)` (major 1)
olarak kodlar.

`CborValue`, `Maybe` döndüren okuma erişimcileri sunar:

| Yöntem | Dönüş türü | Notlar |
|--------|-------------|-------|
| `as_int(&self)` | `Maybe<Int>` | Değer işaretli `Int` içine sığdığında hem `CborUint` hem de `CborNint` türlerini işler |
| `as_text(&self)` | `Maybe<Text>` | `CborText` klonlar |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | `CborMap` girdilerini çıkarır |
| `as_array(&self)` | `Maybe<List<CborValue>>` | `CborArray` öğelerini çıkarır |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | `CborBytes` klonlar |
| `as_bool(&self)` | `Maybe<Bool>` | `CborBool` çıkarır |

Çözücü belirli (definite) ve belirsiz (indefinite) uzunluk biçimlerini kabul eder;
kodlayıcı ise RFC 8949 §4.1 uyarınca her zaman belirli uzunlukta kodlama yayar.
Yarı duyarlıklı (`f16`) ve tek duyarlıklı (`f32`) yükler, bit düzeyinde tam
dönüşümle `CborF64` türüne genişletilir. Çok baytlı bir Unicode skaleri yığın
sınırları boyunca bölen belirsiz uzunluklu yığınlar dahil olmak üzere bozuk
UTF-8 metin dizgeleri `CborError.InvalidUtf8` döndürür. `encode_canonical`,
deterministik imzalama için RFC 8949 §4.2 uyarınca eşlem anahtarlarını
kodlanmış bayt sırasına göre sıralar.

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.*;

public const MAX_MSGPACK_NESTING: Int = 128;
public const MAX_MSGPACK_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_MSGPACK_MAP_ENTRIES: Int = 1_000_000;
public const MAX_MSGPACK_STRING_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_BIN_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_EXT_BYTES: Int = 32 * 1024 * 1024;

public type MsgPackValue is
      Nil
    | Bool(Bool)
    | PositiveInt(UInt64)
    | NegativeInt(Int)
    | Float32(Float)
    | Float64(Float)
    | Str(Text)
    | Bin(List<Byte>)
    | Array(List<MsgPackValue>)
    | Map(List<(MsgPackValue, MsgPackValue)>)
    | Ext { type_id: Int, data: List<Byte> };

public type MsgPackError is
      Truncated(Int)
    | InvalidPrefix(Byte)
    | InvalidUtf8
    | NestingTooDeep
    | ArrayTooLarge { declared: Int, limit: Int }
    | MapTooLarge { declared: Int, limit: Int }
    | StringTooLong { declared: Int, limit: Int }
    | BinTooLong { declared: Int, limit: Int }
    | ExtTooLong { declared: Int, limit: Int }
    | TrailingBytes(Int);

public fn encode(v: &MsgPackValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<MsgPackValue, MsgPackError>;
```

Kodlayıcı, her tamsayı ve kapsayıcı için en küçük aktarım temsilini otomatik
olarak seçer. Çözücü tüm sabit, 8 bit, 16 bit ve 32 bit uzunluk varyantlarını
işler; `Bin` ve `Ext` içindeki keyfi bayt dizilerini korurken `Str` üzerinde
UTF-8'i kesinlikle doğrular (`InvalidUtf8`) ve kök değerden sonraki baytları
reddeder (`TrailingBytes`). Altı `MAX_MSGPACK_*` sınırının tamamı, güvenilmeyen
girdilerde bellek ayırmayı ve özyineleme derinliğini sınırlar.

## `base64` — RFC 4648 §4 / §5 {#base64-rfc-4648-4-5}

```verum
mount core.encoding.base64.*;

public type Base64Error is {
    public kind: Base64ErrorKind,
    public position: Int,
    public message: Text,
};

public type Base64ErrorKind is
      InvalidChar
    | InvalidLength
    | InvalidPadding;

public fn encode(input: &[Byte]) -> Text;
public fn encode_url(input: &[Byte]) -> Text;
public fn encode_url_no_pad(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url_no_pad(input: &Text) -> Result<List<Byte>, Base64Error>;
```

`encode`, `=` dolgusu ile standart `+`/`/` alfabesini kullanır. `encode_url`
(ve açık takma adı `encode_url_no_pad`), JOSE/JWT kurallarına uygun olarak
dolgusuz URL güvenli `-`/`_` alfabesini kullanır. `decode_url_no_pad`,
`decode_url` işlevinin bir takma adıdır.

### Kanoniklik {#canonicality}

Her iki çözücü de RFC 4648 §3.5 kuralını zorunlu kılar: son karakterdeki
anlamlı olmayan sondaki bitler sıfır olmalıdır (aksi halde
`Base64ErrorKind.InvalidPadding`). İkisi de ayrıca, belirteç veya parmak izi
denetimlerinde farklı kodlanmış dizgelerin aynı bayt yükünü takma adlamaması
için kanonik olmayan dolgu biçimlerini reddeder:

| `n % 4` | Standart `decode` | URL güvenli `decode_url` |
|---------|-------------------|-----------------------|
| 0 | Kabul edilir (0, 1 veya 2 dolgu sayısını ve sondaki grup eşleşmesini doğrular) | Kabul edilir (`=` varsa aynı kurallar) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (askıda karakter) |
| 2 | `==` gerektirir (`AABB==`); `AA` kabul edilmez (`InvalidLength`) | `AA` (dolgusuz) veya `AA==` kabul eder; `AA=` reddeder (`InvalidLength`) |
| 3 | `=` gerektirir (`AAA=`); `AAA` kabul edilmez (`InvalidLength`) | `AAA` (dolgusuz) veya `AAA=` kabul eder; `AAA==` reddeder (`InvalidLength`) |

4'ün katı bir dizge içindeki bozuk dolgu (örneğin ikiden fazla `=` karakteri,
`A===` veya sıfır olmayan sondaki bitler)
`Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }` bildirir.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="Bayt dilimi API'si (&[Byte] / List<Byte>)"}
`Text` olarak kodlayan ve `&Text` üzerinden çözen `core.encoding.base64` ve
`core.encoding.hex` modüllerinden farklı olarak **`core.encoding.base32` ve
`core.encoding.base58`, `&[Byte]` üzerinde çalışır ve `List<Byte>` döndürür**.
`Text` ile birlikte çalışırken `.as_bytes()` veya `Text.from_utf8(...)` ile
dönüştürün.
:::

```verum
mount core.encoding.base32.{
    Base32Alphabet, Base32Error,
    encode, decode, decode_no_pad,
    encode_hex, decode_hex, decode_hex_no_pad,
};

public type Base32Alphabet is
      Standard
    | ExtendedHex;

public type Base32Error is
      InvalidCharacter(Byte)
    | InvalidLength(Int)
    | TrailingBits;

public fn encode(src: &[Byte]) -> List<Byte>;
public fn decode(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn encode_hex(src: &[Byte]) -> List<Byte>;
public fn decode_hex(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_hex_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
```

`Standard` alfabesi (`A-Z`, `2-7`) TOTP/HOTP sırları ve onion v3 adresleri
tarafından kullanılır. `ExtendedHex` alfabesi (`0-9`, `A-V`) bayt bazlı
sıralama düzenini korur ve DNSSEC NSEC3 özetlenmiş sahip adları tarafından
kullanılır. Kodlayıcılar 8 baytın katına `=` dolgusu ile büyük harf yayar;
çözücüler büyük/küçük harf duyarsızdır.

### Kanoniklik {#canonicality-1}

Son beşlideki kullanılmayan düşük bitler sıfır olmalıdır
(`Base32Error.TrailingBits`). Yalnızca RFC 4648 kanonik dolgu sayıları
`{0, 1, 3, 4, 6}` kabul edilir; kanonik olmayan sayılar
`Base32Error.InvalidLength(pad)` ile başarısız olur:

| `pad` | Geçerli | Kodlanan bayt |
|-------|-------|---------------|
| 0 | Evet | 5 (tam blok) |
| 1 | Evet | 4 |
| 2 | Hayır | Kanonik değil |
| 3 | Evet | 3 |
| 4 | Evet | 2 |
| 5 | Hayır | Kanonik değil |
| 6 | Evet | 1 |
| 7, 8 | Hayır | Kanonik değil |

`decode_no_pad` ve `decode_hex_no_pad` ASCII boşluklarını yok sayar ve aynı
kanoniklik ve sondaki bit denetimlerini uygulamadan önce dolgusuz girdileri
(örneğin kimlik doğrulayıcı QR sırlarını) kabul eder.

## `base58` — Bitcoin tarzı Base58 ve Base58Check {#base58-bitcoin-style-base58-and-base58check}

`base32` gibi `core.encoding.base58` de `Text` yerine `&[Byte]` girdileri
üzerinde çalışır ve `List<Byte>` çıktıları döndürür.

```verum
mount core.encoding.base58.{
    BASE58_ALPHABET, MAX_BASE58_INPUT_BYTES, Base58Error,
    encode, decode, encode_check, decode_check,
};

public const BASE58_ALPHABET: [Byte; 58] = ...;
public const MAX_BASE58_INPUT_BYTES: Int = 64 * 1024;

public type Base58Error is
      InvalidCharacter(Byte)
    | ChecksumMismatch
    | TruncatedChecksum
    | InputTooLong { public len: Int, public limit: Int };

public fn encode(input: &[Byte]) -> List<Byte>;
public fn decode(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
public fn encode_check(payload: &[Byte]) -> List<Byte>;
public fn decode_check(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
```

`123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` alfabesi, görsel
yazım hatalarını önlemek için `0`, `O`, `I` ve `l` karakterlerini dışarıda
bırakır. Baştaki `0x00` baytları baştaki `'1'` baytlarıyla bire bir eşlenir.
`encode_check` / `decode_check` 4 baytlık çift SHA-256 kuyruk sağlama toplamını
ekler ve doğrular.

58 tabanlı dönüşüm `O(N^2)` çözme karmaşıklığına sahip büyük tamsayı
aritmetiği kullandığından, `decode` `MAX_BASE58_INPUT_BYTES` (64 KiB) sınırını
zorlar ve daha büyük girdileri `Base58Error.InputTooLong` ile reddeder.
Toplu ikili yükler için `base64` kullanın.

## `hex` — RFC 4648 §8 {#hex-rfc-4648-8}

```verum
mount core.encoding.hex.*;

public type HexError is {
    public kind: HexErrorKind,
    public position: Int,
    public message: Text,
};

public type HexErrorKind is
      InvalidChar
    | InvalidLength;

public fn encode(input: &[Byte]) -> Text;
public fn encode_upper(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

`encode` küçük harfli rakamlar (`0-9`, `a-f`); `encode_upper` büyük harfli
rakamlar (`0-9`, `A-F`) yayar. `decode` her iki harf biçimini kabul eder;
tek uzunluklu girdileri `HexError { kind: HexErrorKind.InvalidLength, position, message }`,
geçersiz karakterleri ise `HexErrorKind.InvalidChar` ile reddeder.

## `pem` — RFC 7468 {#pem-rfc-7468}

```verum
mount core.encoding.pem.*;

public const PEM_MAX_BODY_BYTES: Int = 16 * 1024 * 1024;
public const PEM_MAX_INPUT_BYTES: Int = 64 * 1024 * 1024;
public const PEM_MAX_LABEL_BYTES: Int = 256;

public type PemBlock is {
    public label: Text,
    public contents: List<Byte>,
};

public type PemError is
      NoBlockFound
    | MismatchedLabels(Text)
    | Base64Failed
    | Malformed(Text)
    | TooLarge(Int);

public type PemReader is { ... };

public fn encode_block(label: &Text, contents: &[Byte]) -> Text;
public fn encode_bundle(blocks: &List<PemBlock>) -> Text;
public fn decode_one(input: &Text) -> Result<PemBlock, PemError>;
public fn decode_all(input: &Text) -> Result<List<PemBlock>, PemError>;
```

`encode_block` ve `encode_bundle`, Base64'ü 64 karakterde satır sonuyla sararak
kanonik `-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` zarfları yayar.
`decode_all` her bloğu sırayla doğrular ve RFC 7468 §2 uyarınca bloklar arası
ön söz metnini atlar (hiç blok yoksa boş `List` döndürür). `decode_one` tüm
demeti doğrular ve ilk bloğu (veya `PemError.NoBlockFound`) döndürür. Bir
demetin geri kalanını taramadan artımlı akış için `PemReader.new(&text)?`
ile bir `PemReader` oluşturun ve `Maybe.None` dönene dek `reader.next_block()`
çağrısı yapın.

## `varint` — SQLite ve QUIC varint'leri {#varint-sqlite-and-quic-varints}

```verum
mount core.encoding.varint.*;

public const QUIC_VARINT_MAX: UInt64 = 0x3FFFFFFFFFFFFFFF_u64;

public type VarintError is {
    kind: VarintErrorKind,
    position: Int,
    message: Text,
};

public type VarintErrorKind is
      Truncated
    | Overflow;
```

### SQLite 1–9 baytlık varint'ler {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

SQLite dosya biçimi tarafından kullanılan big-endian 1–9 baytlık kodlama:
1–8. baytlar 7 veri biti artı bir MSB devam biti taşır ve 9. bayta ulaşıldığında
devam biti olmadan 8 veri biti taşır. Tam işaretli `Int64` aralığı kapsanır;
bit 63 ayarlı olduğundan negatif değerler her zaman 9 baytlık biçimi kullanır.

### QUIC 1/2/4/8 baytlık varint'ler (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

İlk baytın en üstteki iki biti aktarım genişliğini seçer: `00` = 1 bayt
(6 bit, `< 64`), `01` = 2 bayt (14 bit, `< 16.384`), `10` = 4 bayt (30 bit,
`< 1.073.741.824`) ve `11` = 8 bayt (62 bit, `QUIC_VARINT_MAX = 2^62 - 1`
değerine kadar). Kodlayıcılar en kısa biçimi yayar; çözücüler herhangi bir
geçerli RFC 9000 §16 genişliğini kabul eder.

:::warning{title="Demet dönüş kuralı ve taşma davranışı"}
- `sqlite_decode(buf, start)` `(value, bytes_consumed)` (1..9) döndürürken,
  `quic_decode(buf, start)` `(value, next_pos)` (`start + len`) döndürür.
  Hem `sqlite_skip` hem de `quic_skip` bir sonraki imleç konumu olan
  `start + len` değerini döndürür.
- `quic_encode_into` ve `quic_encode`, `value > QUIC_VARINT_MAX` olduğunda
  **panikler**. Güvenilmeyen protokol sınırlarında
  `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })` döndüren
  `quic_try_encode_into` işlevini kullanın.
:::

## `der` — ASN.1 Distinguished Encoding Rules (X.690) {#der-asn-1-distinguished-encoding-rules-x-690}

```verum
mount core.encoding.der.*;

public type TagClass is Universal | Application | ContextSpecific | Private;

public type Tag is {
    public class_: TagClass,
    public constructed: Bool,
    public number: UInt32,
};

public type DerErrorKind is
      UnexpectedEndOfInput
    | MalformedDer
    | UnexpectedTag
    | LengthOverflow
    | TrailingBytes
    | InvalidOid
    | InvalidBoolean
    | InvalidInteger
    | InvalidBitString
    | InvalidTime;

public type DerError is {
    public kind: DerErrorKind,
    public position: Int,
    public message: Text,
};
```

Evrensel etiket sabitleri X.509/PKIX kümesini kapsar: `TAG_BOOLEAN` (`0x01`),
`TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`), `TAG_OCTET_STRING` (`0x04`),
`TAG_NULL` (`0x05`), `TAG_OID` (`0x06`), `TAG_UTF8_STRING` (`0x0C`),
`TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`), `TAG_PRINTABLE_STRING` (`0x13`),
`TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING` (`0x16`), `TAG_UTC_TIME` (`0x17`),
`TAG_GENERALIZED_TIME` (`0x18`), `TAG_VISIBLE_STRING` (`0x1A`),
`TAG_UNIVERSAL_STRING` (`0x1C`) ve `TAG_BMP_STRING` (`0x1E`).

### `DerReader` ve kodlayıcılar {#derreader-and-encoders}

| Kategori | API | Notlar |
|----------|-----|-------|
| Oluşturma ve imleç | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new`, girdiyi sahiplenilmiş bir `List<Byte>` içine kopyalar |
| Göz atma ve aralık | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | İlerlemeden sıradaki öğeleri inceler veya ham TBS baytlarını çıkarır |
| Çerçeveleme | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` sınırlı alt okuyucular döndürür |
| İlkeller | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Katı DER denetimleri (kanonik mantıksal `0x00`/`0xFF`, en küçük tamsayılar, geçerli kullanılmayan bitler `0..=7`) |
| Dizgeler ve zaman | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` işaretli `Int64` UTC çağ saniyelerini döndürür (UTCTime `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Kodlayıcılar | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Kanonik DER TLV öğeleri yayar |

`BitString.into_parts(self)` bit dizgesini tüketir ve yük sekizlilerini ve
sondaki kullanılmayan bit sayısını içeren `(List<Byte>, UInt8)` döndürür.
X.509 çağıranları geçerlilik pencerelerini `core.security.x509` içindeki
`CertValidity.unix_bounds()` aracılığıyla inceleyebilir.

## Ayrıca bkz. {#see-also}

- [`core.hash`](/tr/docs/stdlib/hash) — JCS, Base58Check ve BSON kanonikleştirmesiyle eşleştirilmiş kriptografik ve kriptografik olmayan özetler
- [`core.security.auth-primitives`](/tr/docs/stdlib/security/auth-primitives) — JWT (URL güvenli Base64 + JSON) ve COSE (CBOR kanonik kodlama)
- [`core.database.postgres`](/tr/docs/stdlib/database-postgres) — `core.encoding.jsonb` kullanan PostgreSQL sürücüsü
- [JSON tarif kitabı](/tr/docs/cookbook/json) — `JsonValue` üzerinde şema doğrulama ve türlendirilmiş çıkarım örüntüleri
