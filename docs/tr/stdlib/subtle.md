---
sidebar_position: 8
title: "subtle — sabit zamanlı işlemler, sıfırlama"
description: "Makinenin YAPMAMASI gerekenlerle tanımlanan işlemler — zamanlamayı açığa çıkarmak veya bir silme işlemini atlamak."
status: partial
status_detail: "core-tests/subtle/constant_time yorumlayıcı altında stable durumundadır; core-tests/subtle/zeroize ve core-tests/security/util/constant_time kısmi yorumlayıcı kapsamına sahiptir (kod üretimi düzeyinde uçucu memset korunması sabitlenmiştir); core-tests/security/util/zeroize unverified olarak kalmaktadır ve yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/tr/docs/stdlib/subtle"
---

# `core.subtle` — OLMAMASI gerekenlerle tanımlanan işlemler {#core-subtle-operations-defined-by-what-must-not-happen}

**Halka 1.5 (`byte-primitive`) — Yan kanal duyarlı karşılaştırma ve uçucu bellek silme**

Sıradan kod hesapladığı değerle belirtilir. `core.subtle` içindeki ilkeler
ise hesaplama sırasında **olmaması** gerekenlerle belirtilir — bu yüzden
safça yapılan yeniden yazımlar birim testlerinden geçerken üretimde sırları
sızdırır.

- `core.subtle.constant_time` — kısa devre yapan `==` yerine dalsız bit
  maskelemesiyle yapılandırılmış bayt dilimi eşitliği, UTF-8 `Text` eşitliği
  ve üç yönlü bayt dilimi karşılaştırması.
- `core.subtle.zeroize` — eniyileme düzeyleri boyunca ölü-saklama elemesinden
  (dead-store elimination) sağ çıkan uçucu bellek silme işlemleri
  (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`).

Rastgelelik [`core.random`](/tr/docs/stdlib/random) modülünde yer alır;
burada bir CSPRNG (`core.random.secure`) ile yeniden üretilebilir bir
üreteç (`core.random.deterministic`) arasındaki seçim `mount` satırında
açıkça yapılır.

## Yan kanal güvenli ilkel seçimi {#choosing-a-subtle-primitive}

| Gereksinim | Başarısız olan safça seçenek | Yerine kullanılacak |
|---|---|---|
| Gizli bir etiketi veya anahtarı güvenilmeyen baytlarla karşılaştırma | `==` (ilk farklı baytta çıkar) | [`constant_time_eq`](#constant-time-equality) |
| Gizli UTF-8 dizelerini karşılaştırma (hex özetler, taşıyıcı belirteçler, base64 MAC'ler) | `Text` üzerinde `==` (ilk farklı baytta kısa devre yapar) | [`constant_time_eq_text`](#constant-time-equality) |
| Büyük tamsayı veya sabit uzunluklu gizli bayt dizilerini karşılaştırma | Sözlüksel `<` / `==` döngüsü | [`constant_time_compare`](#constant-time-equality) |
| Düşürmeden önce gizli bayt dilimlerini veya arabelleklerini silme | Düz atama veya uçucu olmayan `memset` (DSE tarafından silinir) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Düşürmeden önce gizli UTF-8 `Text` arabelleklerini silme | Yeniden atama veya silmeden `Text` değerinin düşürülmesine izin verme | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Anahtarlı bir HMAC veya Poly1305 kimlik doğrulama etiketini doğrulama | Etiketi hesaplayıp `==` ile denetleme | [`core.mac`](/tr/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` işlevleri `constant_time_eq` işlevine devreder) |

## Hızlı başlangıç {#quick-start}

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

## Sabit zamanlı eşitlik {#constant-time-equality}

### Sıradan `==` neden başarısız olur {#why-ordinary-fails}

İki bayt dilimini `==` ile karşılaştırmak ilk uyuşmazlıkta kısa devre yapar.
Yürütme süresi eşleşen ön ekin uzunluğuyla ölçeklenir; bu da yinelenen
yoklamalar gönderen bir saldırganın gizli bir MAC etiketini veya belirteci
bayt bayt kurtarmasına olanak tanır.

### Kaynak düzeyinde dalsız uygulama {#source-level-branchless-implementation}

`core.subtle.constant_time`, Verum kaynak düzeyinde sırra bağlı dallardan
ve sırla dizinlenen bellek aramalarından kaçınır:

- `constant_time_eq(a, b)` önce herkese açık uzunlukları denetler, ardından her bayt üzerinde döngü kurarak `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))` biriktirir ve döngüden sonra bir kez `diff == 0` sınar.
- `constant_time_eq_text(a, b)` doğrudan altta yatan UTF-8 bayt dilimleri üzerinden `constant_time_eq(a.as_bytes(), b.as_bytes())` işlevine devreder; böylece gizli dize karşılaştırmaları aynı dalsız biriktiriciyi paylaşır.
- `constant_time_compare(a, b)` eşit uzunluklu dilimlerin her baytı üzerinde yineler ve ilk sıfır olmayan bayt farkının döngü içinde dallanmadan kilitlenmesi için dalsız sıfır maskesini (`let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`) kullanır; yalnızca son herkese açık dönüş değeri (`-1`, `0` veya `1`) en sonda sınıflandırılır.

### API yüzeyi {#api-surface}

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

| İşlev | Dönüş | Eşit olmayan uzunluklarda davranış |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Hemen `false` döndürür; uzunluk herkese açık sayılır |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Hemen `false` döndürür; UTF-8 bayt uzunluğu herkese açık sayılır |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | Uzunlukları hemen karşılaştırır (`a.len() < b.len()` ise `-1`, aksi halde `1`) |

:::warning{title="@verify(constant_time) için geçerli kod üretimi sınırı"}
Üç işlevin tümü amacı belgelemek için kaynakta `@verify(constant_time)`
taşır ve kaynak düzeyinde sırra bağlı dallardan kaçınan saf Verum bit
maskeleme algoritmaları kullanır. **Sabit zamanlı makine indirgemesinin
otomatik derleyici/kod üretimi doğrulaması henüz zorunlu kılınmamaktadır**:
LLVM eniyileme geçişleri, hiçbir hedef yönergenin sırra bağlı bir dal
eklemediğini kanıtlamak için şu anda `@verify(constant_time)` tarafından
otomatik olarak kapılanmaz veya denetlenmez. Donanım düzeyinde zamanlama
garantilerinin kritik olduğu yerlerde, platformunuz ve eniyileme düzeyiniz
için üretilen hedef çevirici (assembly) kodunu inceleyin.
:::

### Ne zaman kullanılır {#when-to-use}

Şunları karşılaştırırken `==` yerine her zaman `constant_time_eq` (bayt
dilimleri için) veya `constant_time_eq_text` (UTF-8 `Text` değerleri için)
kullanın:

- HMAC, Poly1305 veya BLAKE3 anahtarlı kimlik doğrulama etiketleri (ham
  baytlar, hex veya base64).
- Parola özetleri, taşıyıcı belirteçler, API anahtarları ve oturum tanımlayıcıları.
- Sertifika parmak izleri ve imza bayt bileşenleri.

Üst düzey AEAD şifre çözme (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) dahili olarak zaten `constant_time_eq` çağırır.
Uzunlukların kendisi de gizliyse, karşılaştırmadan önce her iki girdiyi
ortak sabit bir uzunluğa doldurun.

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

## Sıfırlama — sırları bellekten temizleme {#zeroise-clearing-secrets-from-memory}

### Düz sıfırlama neden başarısız olur {#why-plain-zeroing-fails}

Bir arabellek kapsam dışına çıkmadan hemen önce içine sıfır yazmak ölü
bir saklamadır (dead store): eniyileyici geçişler (`DeadStoreElimination`,
`MemCpyOpt`) uçucu olmayan saklamaları tamamen ortadan kaldırarak
anahtarları veya düz metni süreç belleğinde, takas alanında ya da çökme
dökümlerinde bırakabilir.

### API yüzeyi — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize`, uçucu bir LLVM `memset` (`llvm.memset.p0.i64(..., i1 true)`)
olarak indirgenen `secure_zero` VBC içseli üzerinden yönlendirilir. Yazma
uçucu (volatile) olduğu için `-O0` ile `-O3` arası tüm eniyileme düzeyleri ve
LTO bu üzerine yazmayı korur.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Uçucu memset aracılığıyla bir bayt dilimini sıfırlar. Boş dilimler etkisizdir.
public fn secure_zero(slice: &mut [Byte]);

/// Bayt uzunluğunu koruyarak `text` içindeki her baytı NUL ile değiştirir.
/// Sahiplenilmiş depolama uçucu yazmalarla silinir; sabit destekli veya paylaşılan
/// depolama sıfırla doldurulmuş yeni bir arabellekle değiştirilir.
public fn secure_zero_text(text: &mut Text);

/// Uçucu memset aracılığıyla `ptr` konumunda `n` baytı sıfırlar.
/// Güvenlik: `ptr` boş olmamalı ve en az `n` baytlık yazılabilir, münhasıran
/// erişilen bir bölgeye işaret etmelidir.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Hızlı örnek — geçici anahtar materyalini silme {#quick-example-wiping-ephemeral-key-material}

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

### Değişmezler ve tuzaklar {#invariants-and-pitfalls}

- **Depolamayı serbest bırakmaz.** `secure_zero` kapsayıcıyı serbest bırakmadan baytların üzerine yerinde yazar. Silme sonrasında düşürün veya serbest bırakın.
- **Yalnızca sağlanan arabelleği kapsar.** Daha önce klonlanan herhangi bir kopya özgün baytlarını korur; gizli arabelleklerin kazara klonlanmasından kaçının.
- **Münhasır erişim gerektirir.** Dilim silme münhasır değiştirilebilir erişimi zorunlu kılar; `secure_zero_bytes` çağıranın `n` bayt için geçerliliği ve münhasırlığı korumasını gerektirir.
- **Kısa ömürlü sırlar ve hata durumunda temizlik.** Anahtar materyalini yalnızca gereken en küçük kapsam için yükleyin ve normal dönüşler kadar hata yolları boyunca da silin. Gizli arabellekleri günlüklerde veya tanılarda yazdırmaktan kaçının.

## Dosya düzeni {#file-layout}

| Dosya | Görev |
|---|---|
| `core/subtle/mod.vr` | `constant_time` ve `zeroize` modüllerini dışa aktaran şemsiye modül |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text` ve `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text` ve `secure_zero_bytes` |

## Ayrıca bkz. {#see-also}

- [`core.mac`](/tr/docs/stdlib/mac) — HMAC ve Poly1305 etiket üretimi (doğrulamayı `constant_time_eq` ile eşleştirin)
- [`core.security.aead`](/tr/docs/stdlib/security/aead) — dahili olarak `constant_time_eq` kullanan kimlik doğrulamalı şifreleme
- [`core.security.spiffe`](/tr/docs/stdlib/security/spiffe) — `secure_zero` ile silinen iş yükü kimliği bilgileri
- [`core.random`](/tr/docs/stdlib/random) — `core.random.secure` CSPRNG ve `core.random.deterministic`
