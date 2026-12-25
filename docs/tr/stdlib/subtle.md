---
sidebar_position: 8
title: "subtle — sabit zamanlı işlemler, sıfırlama"
description: "Makinenin YAPMAMASI gerekenlerle tanımlanan işlemler — zamanlamayı açığa çıkarmak veya bir silme işlemini atlamak."
status: partial
locale: "tr"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/tr/docs/stdlib/subtle"
---

# `core.subtle` — OLMAMASI gerekenlerle tanımlanan işlemler {#core-subtle-operations-defined-by-what-must-not-happen}

Sıradan kod hesapladığı değerle belirtilir. Buradaki işlemler ise
hesaplama sırasında **olmaması** gerekenlerle belirtilir — bu yüzden
apaçık görünen bir yeniden yazım, onları sessizce yok eder.

* `constant_time` — çalışma zamanı gizli verilere bağlı olmayan
  karşılaştırma ve seçim. İki bayt dizisi üzerindeki `==` ilk farkta
  çıkar; bu nedenle çalışma süresi doğru ön ekin uzunluğunu açığa çıkarır
  ve bu da bir MAC etiketini bayt bayt sahtelemek için yeterlidir.
* `zeroize` — eniyilemeden (optimisation) sağ çıkan silme işlemleri. Bir
  derleyici, bir daha asla okunmayan belleğe yapılan bir yazmayı
  silebilir; bu da tam olarak serbest bırakmadan önce bir anahtarı
  silmenin biçimidir.

Rastgelelik [`core.random`](/tr/docs/stdlib/random) modülünde yer alır;
burada bir CSPRNG (`core.random.secure`) ile yeniden üretilebilir bir
üreteç (`core.random.deterministic`) arasındaki seçim `mount` satırında
açıkça yapılır.

Her kriptografik programın gereksinim duyduğu iki küçük ilkel burada yer
alır — saf alternatifi (sıradan `==` veya ölü-yazma elemesinin kaldırdığı
düz bir temizleme) kullanmak sıradan testlerden geçerken üretimde sırları
sızdırır.

## Neden bu ikisi? {#why-these-two}

| Gereksinim | Başarısız olan saf alternatif | Ne kullanılmalı |
|---|---|---|
| Gizli bir bayt dilimini kullanıcının sağladığıyla karşılaştırma | `==` | [`constant_time_eq`](#constant-time-equality) |
| Bırakmadan önce gizli baytları veya `Text` değerini bellekten temizleme | `= 0` / düz `memset` | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

Ana fikir: her alternatif doğru görünür ve testlerde çalışır, ancak
pratik saldırılara maruz kaldığında üretimde sırları sızdırır.

---

## Sabit zamanlı eşitlik {#constant-time-equality}

### Sorun {#the-problem}

Bir isteğe eklenmiş bir HMAC etiketini doğruladığınızı varsayın. Saf
denetim:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

Modern CPU’larda bayt dilimleri üzerindeki `==`, ilk uyuşmazlıkta kısa
devre yapar. Bu işlevin harcadığı süre, eşleşen ön ekin uzunluğuyla
orantılıdır:

- 0 eşleşen bayt → ~1 ns.
- 1 eşleşen bayt → ~2 ns.
- 2 eşleşen bayt → ~3 ns.
- ...

Birçok yoklama boyunca yanıt süresini ölçen bir saldırgan, ilk bayttan
başlayıp ilerleyerek etiketi bayt bayt öğrenir. 32 baytlık bir MAC
(256 bitlik güvenlik) uzak bir sunucuya yapılan yaklaşık 32 × 256 = 8192
yoklamada düşer — yürütülmesi uygulanabilirdir.

Bu saldırı kuramsal değildir. [Xbox 360 imzalama anahtarı kurtarma](https://www.youtube.com/watch?v=9Jrht_UwA7o),
[Lucky-13 TLS saldırısı](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack)
ve [OpenSSL ECDSA üzerindeki zamanlama saldırıları](https://eprint.iacr.org/2018/367)
— hepsi aynı sınıf zamanlama yan kanalını kullanır.

### Çözüm {#the-fix}

`constant_time_eq(a, b)`, ilk uyuşmazlığın nerede olduğuna bakılmaksızın
aynı süre boyunca çalışır. Uygulama:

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

Temel özellikler:

1. **Kısa devre yok.** Döngü ne olursa olsun `a.len()` kez yinelenir.
2. **`diff` içine XOR birikimi.** `diff`, yalnızca ve yalnızca her bayt
   eşleştiğinde `0` olur. Sonunda `diff == 0` okuması, sonucun sabit
   zamanlı alandan çıktığı tek noktadır.
3. **Uzunluk denetimi gizli DEĞİLDİR.** Saldırgan kendi yoklamasının
   uzunluğunu zaten bilir (onu kendisi göndermiştir); bu yüzden uzunluk
   uyuşmazlığında erken dönmek henüz sahip olmadığı bir bilgiyi sızdırmaz.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// İki dilim eşit uzunluktaysa VE her bayt eşleşiyorsa true döndürür.
/// Çalışma süresi girdi içeriğinden bağımsız olarak O(n)'dir.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Üç yönlü karşılaştırma (strcmp gibi -1 / 0 / +1) — sabit zamanlı.
/// Büyük tamsayı kripto ilkellerinde MPI compare tarafından kullanılır.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

`@verify(constant_time)` özniteliği, kod üretim arka ucuna veriye bağlı
dallanmaları veya bellek erişimlerini yeniden sokabilecek her türlü
eniyilemeyi **reddetme** isteğidir. Bu ek açıklamaya sahip üretim derlemeleri
kısıtı derleme zamanında zorunlu kılar.

### Ne zaman kullanılmalı — sırları karşılaştırdığınız her zaman {#when-to-use-every-time-you-compare-secrets}

Aşağıdaki durumlarda her zaman `constant_time_eq` kullanın (asla `==` kullanmayın):

- Bir HMAC / Poly1305 / HKDF çıktı etiketini doğrularken.
- Bir AEAD etiketini hesaplanmış bir değerle karşılaştırırken (AEAD’nin
  kendi `decrypt` işlevi bunu dahili olarak yapar; kendi birleşik
  kriptonuzu yazdıysanız siz de yapmalısınız).
- Bir ECDSA / Ed25519 / ML-DSA imzasının «tamsayı bileşenlerini» beklenen
  bir örüntüye karşı doğrularken.
- Parolaları doğrularken (yine de parolalar için Argon2 gibi *parola
  özetleme* HMAC’ten daha uygundur).
- Sertifika parmak izlerini denetlerken.
- Herhangi bir kriptografik sırrı (oturum anahtarı, taşıyıcı belirteç, …)
  karşılaştırırken.

### Ne zaman KULLANILMAMALI {#when-not-to-use}

- **Gizli olmayan veriler** için — dosya yolları, URL’ler, başlık adları,
  protokol tanımlayıcıları. `==` uygundur ve daha hızlıdır.
- Uzunluğun kendisinin de gizli olduğu **uzunluk ön ekiyle doğrulanmış**
  opak ikili veriler için — bu durumda önce girdileri ortak bir boyuta
  doldurun, ardından karşılaştırın.

### Hızlı örnek — bir çerezi imzalama {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ `expected == *tag` DEĞİL
}
```

### Örnek — bir AEAD etiketini doğrulama (sizin yerinize yapılır) {#example-verifying-an-aead-tag-done-for-you}

Yüksek düzey AEAD API’leri (`Aes128Gcm.decrypt`, `ChaCha20Poly1305.decrypt`)
dahili olarak zaten `constant_time_eq` kullanır. Yalnızca AEAD katmanının
altında çalışıyorsanız bunu kendiniz çağırmanız gerekir.

### Algoritma — `diff == 0` neden güvenlidir {#algorithm-why-diff-0-is-safe}

Sondaki `diff == 0` denetimi 32 bitlik bir tamsayıdan bir `Bool` üretir.
Çoğu CPU mimarisinde `CMP` + `SETE` bunu dallanmasız tek bir yönergeye
derler. Derleyicinin koşullu bir atlama ekleyebileceği mimarilerde
`@verify(constant_time)` özniteliği, kod üretiminin dallanmasız kalmak
için bit manipülasyonuna (`diff |= (diff >> 16); diff |= (diff >> 8); …`)
indirmesine neden olur.

---

## Sıfırlama (Zeroize) — sırları bellekten temizleme {#zeroise-clearing-secrets-from-memory}

### Sorun {#the-problem-1}

Sır taşıyan bir değer (özel anahtar, oturum anahtarı, parola) kapsam
dışına çıktığında, başka bir şey üzerine yazana kadar baytlar bellekte
kalır. Sayfalanmış bellek takas (swap) yoluyla diske ulaşabilir; çekirdek
dökümleri (core dump) onu yakalayabilir; ölüm sonrası bir saldırgan
(ele geçirilen bir cihazın adli analizi) onları kurtarabilir.

Saf `buf = [0; 32]` yardımcı olmaz — akıllı bir eniyileyici derleyici
`buf` değerinin bir daha asla okunmadığını görür ve temizlemeyi «ölü
yazma elemesi» olarak tamamen siler. Bu durum her dilde kriptografik
kodu vurmuştur — OpenSSL `OPENSSL_cleanse` eklemek zorunda kalmıştır,
libsodium’da `sodium_memzero` vardır, Rust’ta ise `zeroize` kasası
bulunur.

### Çözüm {#the-fix-1}

Şunları yapan bir `zeroize` işlevi:

1. Belleğe sıfır yazar.
2. Ölü-yazma elemesini (DSE) önleyen, derleyici tarafından görülebilir bir
   yan etkiye sahiptir.
3. İdeal olarak kullanılabilir olduğunda platforma özgü bir sistem çağrısı
   (`explicit_bzero`, `memset_s`, `SecureZeroMemory`) kullanır.

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize`, uçucu (volatile) bir LLVM `memset`
(`llvm.memset.p0.i64(..., i1 true)`) biçimine indirilen `secure_zero`
derleyici içsel (intrinsic) işlevi üzerinden yönlendirilir. Yazma işlemi
uçucu olduğu için, ölü-yazma elemesi ve `MemCpyOpt` dahil eniyileme
geçişleri bunu `-O0` ile `-O3` arasında ve LTO boyunca korur.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Uçucu memset ile bir bayt dilimini sıfırlar. Boş dilimler etkisizdir (no-op).
public fn secure_zero(slice: &mut [Byte]);

/// Bayt uzunluğunu koruyarak `text` içindeki her baytı NUL ile değiştirir.
/// Sahipli depolama uçucu yazmalarla silinir; hazır sabit (literal) destekli
/// veya paylaşılan depolama yeni bir sıfır dolu arabellekle değiştirilir.
public fn secure_zero_text(text: &mut Text);

/// Uçucu memset ile `ptr` konumundaki `n` baytı sıfırlar.
/// Güvenlik: `ptr` boş olmamalı ve en az `n` baytlık yazılabilir, yalnızca
/// bu erişime açık bir bölgeyi göstermelidir.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Hızlı örnek — geçici bir anahtar arabelleğini silme {#quick-example-wiping-a-temporary-key-buffer}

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

Temel değişmezler ve tuzaklar:

- **Depolamayı serbest bırakmaz.** `secure_zero`, baytların üzerine yerinde
  yazar ve kapsayıcıyı bellekten ayırmaz. Sildikten sonra değeri düşürün
  (drop) veya bellekten ayırın.
- **Yalnızca sağlanan arabelleği kapsar.** `secure_zero` veya
  `secure_zero_text` çağrılmadan önce oluşturulan kopyalar özgün baytlarını
  korur.
- **Sabit zamanlı üzerine yazma.** Dilimin her baytı veriye bağlı
  dallanmalar olmadan yazılır.

### En iyi uygulamalar — derinlemesine savunma {#best-practices-defence-in-depth}

- **Kısa ömürlü sırlar.** Anahtarları kapsamda mümkün olduğunca kısa süre
  tutun. Kullanmadan hemen önce anahtar deposundan yükleyin, sonrasında
  sıfırlayın.
- **Hata ayıklama yazdırması yok.** Gizli türleri `Debug` ile
  biçimlendirmeyi reddedin. Gelecekteki bir `@opaque_debug` özniteliği
  bunu statik olarak zorunlu kılacaktır.
- **Donanım anahtar depoları.** Uzun vadeli anahtarlar için ideal yer,
  işlem belleğinde hiç bulunmamaktır — donanım güvenlik modülü (HSM),
  platform KMS veya yalnızca kullanımda şifresi çözülen TPM mühürlü bir
  ikili veri.
- **Drop-on-panic tuhaflıklarından kaçının.** Düşürme sırasında bir panik
  oluşması sıfırlamanın çalışmasını engelleyebilir. Kapsam çıkışında
  her koşulda sıfırlayan [`ScopeGuard`](/tr/docs/stdlib/runtime)
  örüntülerini tercih edin.

---

## Diğer modüllerle ilişki {#relationship-to-other-modules}

- [`mac/hmac`](/tr/docs/stdlib/mac) — HMAC-SHA-2 ailesi. Etiketleri her
  zaman `constant_time_eq` ile doğrulayın.
- [`aead`](/tr/docs/stdlib/security/aead) — AEAD şifre çözme işlemi dahili
  olarak zaten `constant_time_eq` kullanır.
- [`random`](/tr/docs/stdlib/random) — kriptografik olarak güvenli ve
  belirlenimci (deterministic) rastgele üreteçler (`core.random.secure` /
  `core.random.deterministic`).

---

## Dosya düzeni {#file-layout}

| Dosya | Rol |
|---|---|
| `core/subtle/mod.vr` | `constant_time` ve `zeroize` modüllerini yeniden dışa aktaran şemsiye modül |
| `core/subtle/constant_time.vr` | Zamanlama güvenli eşitlik (`constant_time_eq`) ve üç yönlü karşılaştırma (`constant_time_compare`) |
| `core/subtle/zeroize.vr` | Uçucu bellek silme (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`) |

## Kaynakça {#references}

- [Bernstein’ın zamanlama saldırısı makalesi](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — AES üzerindeki kanonik önbellek-zamanlama saldırısı
- [`libsodium` tasarım ilkeleri](https://libsodium.gitbook.io/doc/)
- [Rust `subtle` kasası](https://docs.rs/subtle/) — Rust ekosistemi için benzer sabit zamanlı ilkeller
