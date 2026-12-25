---
sidebar_position: 3
title: "Teori birlikte çalışabilirliği"
description: "Teori kayıt defteri, çeviri, tutarlılık denetimi ve JSON-RPC değişim protokolü."
status: partial
locale: "tr"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/tr/docs/stdlib/theory-interop"
---

# `core.theory_interop` — teori değişim ilkelleri {#core-theoryinterop-theory-interchange-primitives}

**Biçimsel olarak temsil edilen teorileri** bir ∞-topos içindeki nesneler
olarak düzenleyen, çeviren ve denetleyen araştırma odaklı bir standart
kütüphane modülüdür. Teorileri araçlar arasında değiş tokuş etmesi veya
karşılaştırması gereken kanıt altyapısı ve dış araçlar (teorem kanıtlayıcı
köprüleri, IDE eklentileri, LLM güdümlü çeviriciler) için tasarlanmıştır.

:::note{title="Kanonik modül yolu"}
Teori birlikte çalışabilirliği API'lerini `core.theory_interop` (veya
alt modülleri `core.theory_interop.core`, `protocol`, `coord`,
`congruence_closure` ve `bridges`) üzerinden içe aktarın.
:::

:::caution{title="Hedef kitle"}
Uygulama kodu yazıyorsanız bu modüle ihtiyacınız yoktur.
Verum üzerine bir teorem kanıtlayıcı inşa ediyorsanız veya
dış otomatik akıl yürütücüleri entegre ediyorsanız okumaya devam edin.
:::

## Modül yerleşimi {#module-layout}

| Modül | İşlemler |
|---|---|
| `core` | Teorileri yükler, savları çevirir, tutarlılığı sınar ve bağımlılıkları denetler |
| `protocol` | İstekleri dağıtır ve JSON sonuçlarını kodlar |
| `coord` | Yayımlanmış çerçeveleri koordinatlara çözümler |
| `congruence_closure` | Yorumlanmamış işlev sembolleri içeren terimler arasındaki eşitliği karara bağlar |
| `bridges` | Desteklenen teori temsilleri arasında çeviri yapar |

## Mimari yığın {#architecture-stack}

`core.theory_interop`, [`math`](/tr/docs/stdlib/math) altındaki çok daha büyük
bir matematiksel yığının **uygulama katmanıdır**. Çağırıcı tek satırlık bir
API alır; kategori teorisi çağrı noktasının dışında tutulur.

Bu ayrım kasıtlıdır. `core/math/` matematiksel ilkelerin kanonik yuvasıdır ve
her yerden yeniden kullanılabilir; bu modül ise teori birlikte çalışabilirliği
için dar, kullanıcıya dönük yüzeydir. `core/math/` üzerine inşa edilen diğer
bileşenler — doğrulama, çekirdek sağlamlığı meta-teoremleri, ayrım mantığı —
bir JSON-RPC sunucusunun veya köprü kayıt defterinin içe aktarma maliyetini
ödemez.

```
Teori birlikte çalışabilirliği uygulama katmanı (bu modül)
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — JSON-RPC sunucusu (theory/list, claim/translate, …)
        │
        ▼
Matematiksel temel (core/math/)
 ├── epistemic.vr       — EpistemicStatus, Theory ve sonlu sav kapsamı
 ├── infinity_topos.vr  — ∞-topos, iniş (descent), tutarlılık ihlalleri
 ├── kan_extension.vr   — Lan/Ran, virgül kategorileri, engel (obstruction)
 ├── quantum_logic.vr   — kuantum epistemik durumlar, yoğunluk matrisleri
 ├── giry.vr            — Giry monadı, LLM kâhini
 ├── cohesive.vr        — bağdaşık kiplikler (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, bilişsel genişleme
 └── hott.vr            — kübik HoTT, yol türleri, denklikler
```

## Hızlı başlangıç {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Temel türler {#core-types}

### Kayıt defteri {#registry}

`new_registry()` boş bir kayıt defteri döndürür. `list_theories(&registry)`
adları yükleme sırasıyla döndürür. `find_theory(&registry, &name)` bu ad
mevcut olduğunda ödünç alınmış bir girdi döndürür. `load_theory` boş veya
zaten kayıtlı bir ad için `None` döndürür. Bir sonraki başarılı yükleme
bir sonraki tanıtıcıyı (handle) alır.

### `LoadedTheory` {#loadedtheory}

`handle()` girdiyi tanımlar. `claim_count()` ifadeleri sayar ve
`dependency_count()` tekil yönlü kenarları sayar. `snapshot()` durum yayılımı
gibi işlemler için sahiplenilmiş bir çizge döndürür.

### Yükleme {#loading}

`Theory.new(name)` adlandırılmış boş bir sav çizgesi oluşturur.
`add_claim(claim)` boş olmayan her sav tanımlayıcısını bir kez kabul eder.
Tanımlayıcılar ekleme sıralarını korur; bu sıra bir sav eşlemesinde
kullanılan dizinleri tanımlar. `add_dependency(source, target)` bilinen bir
savdan bir ön koşula giden bir kenar kaydeder. Boş hedefleri ve yinelenen
kenarları reddeder. Denetçi için eksik bir hedefi saklar.

## Çeviri {#translation}

### `TranslationResult` {#translationresult}

Her hedefin sonuçta bir yeri vardır. `optimistic_rank(index)` oraya eşlenen
savlar arasındaki en güçlü durumu döndürür. `conservative_rank(index)` en
zayıf olanı döndürür. Hedefin hiç katkısı yoksa veya dizin aralık dışındaysa
ikisi de `None` döndürür. `target_count()` eşlenmemiş hedefleri de içerir.

Eşlenen bir hedef için engel (obstruction), muhafazakâr ve özgün durum
sıralamaları arasındaki mutlak uzaklığın bir ile özgün sıralamanın büyük
olanına bölünmesiyle elde edilir ve bire sabitlenir. Eşlenmemiş bir hedef
bir katkı yapar. `quality()` bir eksi ortalama engele eşittir. Boş bir
hedef bir kalitesine sahiptir.

### İşlemler {#operations}

`translate(&source, &target, &mapping)` geçerli bir kısmi işlev için
`Some(result)` döndürür. Her çift bir kaynak dizinini bir hedef dizinine
bağlar. Birden fazla kaynak tek bir hedefe eşlenebilir. Yinelenen bir
kaynak veya aralık dışı bir dizin `None` döndürür.

`registry.translate_claims(&source_name, &target_name, &mapping)` ayrıca
tutarlılık denetimleri için karşılığı kaydeder. Başarılı bir çağrı, o sıralı
çift için önceki karşılığın yerini alır. Geçersiz bir eşleme önceki kaydı
kullanılabilir durumda bırakır.

## Tutarlılık {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` kararı bildirir. `coherence_quality(&result)` küresel
kaliteyi bildirir. Engellenmiş bir sonuç ayrıca `violation_count()` ve
`obstruction_severity()` yöntemlerini de sunar.

### İşlemler {#operations-1}

`check_coherence(&registry, &pairs)` sağlanan sıralı teori adı çiftleri için
kayıtlı çevirileri inceler. Eksik kayıtlar ihlal üretir. Bileştirilebilir bir
çift için, eşlenen savların bir sonraki teoriye devam edip edemeyeceğini
denetler. Doğrudan bir çevirinin bulunduğu yerde, gerçek sav hedeflerini
ve doğrudan ile bileşik çevirilerin sapmasını karşılaştırır.

## Denetim {#auditing}

`audit_theory(&mut theory)` durumları sav çizgesi boyunca yayar. Daha
zayıf bir ön koşula sahip bir savın düzeyi düşürülebilir. Sonuç; durum
değişikliği sayısını, saptanan bağımlılık döngülerini ve askıda kalan
referansları olduğu kadar sav ve kenar sayılarını da bildirir. RPC işlemi
sahiplenilmiş bir anlık görüntüyü denetler. `audit_meta()` yerleşik üç
savlı çizgeyi denetler.

## JSON-RPC protokolü (`protocol.vr`) {#json-rpc-protocol-protocol-vr}

### Zarf türleri {#envelope-types}

`JsonRpcRequest.new(id, method, params)` ile bir istek oluşturun. Kimlik
bir tam sayıdır ve parametreler JSON nesne metnidir. Yanıt kimliği korur.
Başarılı yanıtlar `result()` içinde JSON metni taşır. Başarısızlıkta
`error_code(&response)` sayısal kodu döndürür.

### Tiplendirilmiş parametre kayıtları {#typed-parameter-records}

Kod çözücü eksiksiz bir JSON belgesini okur ve yinelenen çözümlenmiş
nesne anahtarlarını reddeder. Bir yükleme gövdesi isteğe bağlı `claims` ve
`dependencies` dizilerini içerir. Bir sav; `core.math.epistemic` içindeki
varyant adlarını kullanarak benzersiz `id`, `claim_type`, metin `content`
ve `status` alanlarını sağlar. Her bağımlılık bir sav tanımlayıcı çiftidir.
Bir çeviri eşlemi tam sayı dizin çiftleri içerir. Bir tutarlılık isteği
teori adı çiftleri içerir. Bir gövde veya çift dizisi JSON ile kodlanmış
bir dizge olarak da sağlanabilir.

### Sunucu {#server}

`new_server()` boş bir sunucu döndürür. `handle_request(&mut server, request)`
(şemsiye kökünde `serve_request` olarak da yeniden dışa aktarılır) bir
isteği tüketir ve yanıtını döndürür. Hatalı biçimlendirilmiş bir sav,
eşleme veya bağımlılık, sunucu yeni durumu yayımlamadan önce `-32602`
hatasını verir. Mevcut bir adı yüklemek de bir hatadır. Bilinmeyen bir
teori `1001` üretir. Kayıtlı bir çevirisi olmayan bir tutarlılık isteği
`1002` üretir. Bilinmeyen yöntemler `-32601` üretir.

### Yöntem kataloğu {#method-catalogue}

| Yöntem | Parametreler | Sonuç |
|---|---|---|
| `theory/list` | Nesne | Yükleme sırasıyla kayıtlı teori adları |
| `theory/load` | `name`, `body` | Kayıtlı ad ve tanıtıcı |
| `theory/audit` | `theory` | Sayımlar, durum değişiklikleri, döngü ve askıda referans sayıları, sağlık |
| `claim/translate` | `source`, `target`, isteğe bağlı `map` | Genişleme sayımları, ortalama ve en büyük engel, kalite |
| `theory/coherence` | `pairs` | Tutarlılık kararı ve küresel kalite veya şiddet |
| `meta/audit` | Nesne | Yerleşik denetim sonucu |

## Örnek {#example}

Bir yükleme isteği gövdesi olarak sıradan bir JSON nesnesi taşıyabilir.

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Çerçeveler arası köprüler (`bridges/`) {#cross-framework-bridges-bridges}

Adlandırılmış dış çerçeveler arasındaki somut çeviriler. Her köprü
`@framework(...)` işaretleyicileriyle kaydedilen ve
`verum audit --bridge-discharge` tarafından denetlenen yük taşıyan
bir yapıttır.

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — Morita çifti {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

OWL 2 Direct Semantics ↔ Higher Topos Theory **Morita denk çifti**. İleri
köprü (`owl2_to_htt.vr`), her OWL 2 işleçini HTT'deki kategorik imgesine
(öndemetler / monomorfizmler / eşlenik çiftler / funktör kategorileri)
eşler; ters köprü (`htt_to_owl2.vr`), her HTT imgesini OWL 2 ön-imgesine
geri eşler. **Her iki yönde 31 işaretleyici**, 1'e 1 eşleştirilmiştir.

**Tek kayıt defteri girdisi.** Çift, `bridges/mod.vr` içinde
`MORITA_PAIR_OWL2_HTT` olarak kayıtlıdır ve Verum'un sunduğu her köprü
çiftini yakalayan birleşik `MoritaBridgePair` kaydını tüketir. Köprü
başına bir `Fidelity` sınıflandırıcısı veya köprü başına bir gidiş-dönüş
modülü yoktur: `core.theory_interop.coord` içindeki kanonik
`TranslationVerdict` numaralandırması her çifti tekdüze biçimde sınıflandırır
ve tek bir `bridge_round_trip_property` aksiyomu her çiftin sağlamlık
iddiasını destekler.

**Sağlamlık iddiası.** W3C OWL 2 Direct Semantics §5.6 uyarınca sadık
çeviri — sessizce hiçbir kapalı dünya varsayımı enjekte edilmez. Morita
denkliği, birleşik işaretleyici eşleştirmesi ve kayıtlı her çifti
destekleyen tek `bridge_round_trip_property` aksiyomu aracılığıyla
yapısal olarak güvence altına alınır.

**Çapraz referanslar:**

- [Doğrulama → OWL 2 entegrasyonu](/tr/docs/verification/owl2)
  — tam OWL 2 yığını.
- [Tarif Kitabı → OWL 2 akıl yürütme](/tr/docs/cookbook/owl2-reasoning)
  — Pizza tarzı uçtan uca demo.
- [`owl2_fs` çerçeve paketi](/tr/docs/verification/framework-axioms)
  — çerçeve aksiyomu envanteri.

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

Köprü, `core.action` içindeki `Articulation` ve `Enactment` kayıtları
üzerinde çalışır. `translate(articulation)` sağlanan eklemlenmeyi
(articulation) içeren bir yürürlüğe koyma (enactment) oluşturur.
`inverse(enactment)` saklanan bu eklemlenmeyi çerçevesini, atfını ve
soyunu koruyarak döndürür.

`canonicalize(articulation)` kendi girdisini döndürür.
`decide_gauge_on_fragment` kanonikleştirilmiş eklemlenmeleri karşılaştırır
ve yapıcı bir `GaugeDecision` (`Equivalent { canonical_rep }` veya
`Distinct { left_normal, right_normal }`) döndürür. Ayar yüklemi
`gauge_verdict_for(&left, &right)` iki eklemlenmeyi kabul eder ve her
çift için `GaugeVerdict.SemiDecidable` döndürür. Modül ayrıca bu türler
üzerindeki Diakrisis çerçeve aksiyomlarıyla birlikte `RoundTripCertificate`,
`Sigma1Certificate` ve `UndecidabilityReduction` tanık kayıtlarını tanımlar.
`bridges/mod.vr` hem `MORITA_PAIR_OC_DC` hem de `MORITA_PAIR_OWL2_HTT`
çiftlerini `registered_morita_pairs()` içinde kaydeder.

---

## MSFS koordinatı (`coord.vr`) {#msfs-coordinate-coord-vr}

`coord_of(articulation)` çerçeve adını, bir ν ordinalini ve Boolean τ
değerini içeren bir `MsfsCoord` döndürür. Doğru bir τ içlemsel (intensional),
yanlış bir τ ise kaplamsal (extensional) olarak işlenir. Çerçeve adı
koordinatı belirler. Aynı çerçeveye ve farklı atıflara sahip iki
eklemlenme aynı koordinata sahiptir.

| Çerçeve | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | kaplamsal (extensional) |
| `petz_classification` | 2 | kaplamsal (extensional) |
| `arnold_catastrophe` | 2 | içlemsel (intensional) |
| `owl2_fs` | 1 | içlemsel (intensional) |
| `lurie_htt` | ω | içlemsel (intensional) |
| `connes_reconstruction` | ω | kaplamsal (extensional) |
| `baez_dolan` | ω + 1 | içlemsel (intensional) |
| `schreiber_dcct` | ω + 2 | içlemsel (intensional) |
| Başka herhangi bir çerçeve adı | 0 | içlemsel (intensional) |

`Ordinal` ω'nın tam sayı katsayısını ve sonlu bir kaydırmayı saklar.
`ord_omega_times_plus(n, k)` ω·n + k değerini oluşturur. `ord_lt` önce
katsayıyı, ardından kaydırmayı karşılaştırır. `theorem_coord` çerçeve
adlarını girdi sırasıyla korur ve en büyük ordinali alır. Her girdi
içlemsel olduğunda τ değeri içlemseldir. Boş bir girdi sıfır ordinaline
ve içlemsel bir τ değerine sahiptir.

`verdict_of(obstruction)` çeviriyi engel puanına göre sınıflandırır.
`verdict_admits` tablodaki ilk dört kararı kabul eder.

| Engel | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| 0'ın üstünden 0.05'e kadar | `Strong` |
| 0.05'in üstünden 0.20'ye kadar | `Moderate` |
| 0.20'nin üstünden 0.50'ye kadar | `Weak` |
| 0.50'nin üstü | `Untranslatable` |

---

## Denklik kapanışı (`congruence_closure.vr`) {#congruence-closure-congruenceclosure-vr}

İçe aktarılan teorilerin eşitlik parçası için birleşim-bulma (union-find)
tabanlı bir denklik-kapanışı düzeneğidir. Güvenilir tabanın dış
kanıtlayıcının kanıt nesnesinden yükseltilen yapısal eşitlikleri tanıması
gerektiğinde SMT-yeniden oynatma yolu tarafından kullanılır. Uygulama,
standart Nelson-Oppen tarzı E-çizgesi artı bölüm (quotient)
temsilcileridir.

---

## Durum {#status}

| Dosya | Durum | Notlar |
|---|---|---|
| `core.vr` | **undocumented** | tam load / translate / check_coherence / audit — `core-tests/` içinde uyumluluk paketi yok |
| `protocol.vr` | **undocumented** | altı JSON-RPC yöntemi (`theory/list`, `theory/load`, `theory/audit`, `claim/translate`, `theory/coherence`, `meta/audit`) — `core-tests/` içinde uyumluluk paketi yok |
| `congruence_closure.vr` | **undocumented** | birleşim-bulma + denklik kuralı + doygunluk — `core-tests/` içinde uyumluluk paketi yok |
| `coord.vr` | **unverified** | tam kayıt defteri + ordinal koordinat çözümleyici — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complete** / karma | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` ve `registered_morita_pairs()` kapsamını kapsar; `htt_to_owl2` ∞-grupsular olmadan DL-karar verilebilir parçasını kapsar |

## Ayrıca bakınız {#see-also}

- **[math → infinity_topos](/tr/docs/stdlib/math)** — altta yatan
  ∞-topos yapıları.
- **[math → kan_extension](/tr/docs/stdlib/math)** — teorem koruyucu
  funktöriyel çeviri.
- **[proof](/tr/docs/stdlib/proof)** — çevrilen teoremler için kanıt
  sertifikaları.
- **[Doğrulama → kanıtlar](/tr/docs/verification/proofs)** — birlikte
  çalışabilirlik yoluyla çevrilen teoremlerin nasıl Verum `theorem`
  bildirimlerine dönüştüğü.
- **[Doğrulama → MSFS coord](/tr/docs/verification/msfs-coord)** —
  işlemsel koordinat tutarlılığı düzeneği.
- **[Doğrulama → OWL 2](/tr/docs/verification/owl2)** — `owl2_to_htt`
  köprüsünün OWL 2 tarafı.
- **[Doğrulama → actic-dual](/tr/docs/verification/actic-dual)** —
  `oc_dc_bridge` köprüsünün gerçekleştirdiği AC/OC ikiliği.
