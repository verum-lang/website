---
sidebar_position: 9
title: "zk — Halo2 + STARK sıfır bilgi"
description: "Halo2 + KZG10 (BLS12-381 üzerinde Plonk tarzı) ve STARK + FRI (kuantum sonrası güvenli, şeffaf kurulum). Ortak bir devre-DSL tasarımını paylaşan iki tamamlayıcı sıfır bilgi kanıt sistemi."
status: partial
status_detail: "Halka 5 (alan). Saf Verum Halo2 + KZG10 ve STARK + FRI motorları; core-tests/security/zk/halo2/{circuit, prover, srs, verifier} ve core-tests/security/zk/stark/{air, prover} yorumlayıcı altında geçer, core-tests/security/zk/stark/verifier ise doğrulanmamış durumdadır ve yerel AOT eşliği ayrı olarak takip edilir."
locale: "tr"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/tr/docs/stdlib/security/zk"
---

# `core.security.zk` — sıfır bilgi kanıt sistemleri {#core-security-zk-zero-knowledge-proof-systems}

**Halka 5 (`domain`) — Saf Verum Halo2 + KZG10 ve STARK + FRI kanıt motorları**

Bu modül, sıfır C/C++ ara katmanı ve sıfır kayıtsız çalışma zamanı içsel
işleviyle saf Verum içinde yazılmış **Halo2 + KZG10** ve **STARK + FRI**
motorlarını (`core/security/zk/halo2/engine.vr` ve
`core/security/zk/stark/engine.vr`) sunar. Her ikisi de devre/AIR
oluşturucular, yinelemeli değerlendiriciler, kanıtlama ve doğrulama
sağlar. Aşağıdaki tablo temel kanıt sistemlerinin özelliklerini verir.

| Sistem | Kurulum | Kuantum sonrası güvenli | Kanıt boyutu | Doğrulayıcı süresi | En uygun kullanım alanı |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | evrensel SRS (tek tören, herhangi bir devre) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | rollup kanıtları, özyinelemeli birleştirme, kısa ömürlü kanıtlar |
| **STARK + FRI** | şeffaf (yalnızca cisim + özet seçimi) | ✓ (yalnızca çarpışma direnci) | ~50–200 KB | ~5–15 ms | uzun ömürlü onaylar, kuantum sonrası dağıtımlar |

Her iki sistem de **devre-DSL tasarım örüntüsünü** paylaşır: kullanıcı
kanıtlanacak ilişkinin değişmez bir tanımını (Halo2 için `Circuit`, STARK
için `Air`) oluşturur, ardından tanık (witness) girdileriyle kanıtlayıcıyı
çağırır. Doğrulayıcı tarafı yapıtları (`VerifyingKey` / `AirVk`) içerik
adreslidir.

---

## Hangisini ne zaman seçmeli {#choosing-a-proof-system}

### Şu durumlarda Halo2'yu seçin {#choose-halo2-if}

* İletimde **küçük kanıtlara** gereksiniminiz varsa (50–200 KB yerine 1–2 KB).
* **Özyinelemeli kanıt bileşimi** gerekiyorsa — rollup toplayıcıları
  tarafından kullanılan, N kanıtı tek bir özlü dış kanıt içinde kanıtlama.
* Güven modeliniz tek seferlik evrensel bir SRS törenini kabul ediyorsa.
* Yüksek kanıt hacmi için azami doğrulayıcı hızına gereksiniminiz varsa.

### Şu durumlarda STARK'ı seçin {#choose-stark-if}

* Kutudan çıktığı haliyle **kuantum sonrası güvenlik** gerekiyorsa. STARK
  yalnızca altta yatan özet işlevinin çarpışma direncine dayanır; kafes
  ve eşleştirme varsayımları geçerli değildir.
* **Şeffaf kurulum** gerekiyorsa — tören yok, zehirli atık yok.
* Standart GPU'larda kanıtlayıcı iş hacmi için eniyileme yapıyorsanız.
* Doğrulayıcınız kanıt başına 50–200 KB boyutunu karşılayabiliyorsa.

İki sistem birbirini dışlamaz — melez bir dağıtım sıcak rollup yolları
için Halo2, uzun ömürlü arşiv onayları için ise STARK kullanır.

---

## Halo2 devre düzeni {#halo2-circuit-layout}

`core.security.zk.halo2` modülü `CircuitColumnType`, `GateConstraint`,
`ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey` ve `precompute`
öğelerini dışa aktarır. Yapılandırma, tavsiye (`advice`), örnek (`instance`),
sabit (`fixed`) ve seçici (`selector`) sütunlarına bağımsız olarak ardışık
dizinler atar. `build(k)` yapılandırmayı tüketir ve sütunlarını, seçicilerini,
kapılarını ve aramalarını bildirim sırasıyla döndürür. Satır sayısı `2^k`
olup işaretli bir `Int` içine sığmalıdır.

### Hızlı başlangıç {#quick-start}

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "expected a valid layout"),
    }
}
```

Her kapı en az bir kısıta gereksinim duyar. Bir arama (`lookup`), ayrılmış
bir seçici ve her girdi ifadesi için bir sabit tablo sütunu gerektirir.
`set_membership_constraint` tek sütunlu bir arama ekler ve yanlış türdeki
bir tabloyu reddeder. `gate_count()`, `lookup_count()`, `selector_count()` ve
`column_count()` saklanan düzeni inceler.

`UniversalSrs.capacity_exponent()` desteklediği boyutu verir. `precompute`,
kanıtlama ve doğrulama anahtarlarını türetmeden önce bu üssü devreye karşı
doğrular. Saf Verum Halo2 motoru (`core/security/zk/halo2/engine.vr`),
BLS12-381 `F_r` taban-2 Cooley-Tukey NTT/INTT ve eşküme LDE'sini, evrensel
KZG10 SRS törenini (`setup`, `setup_with_entropy`, `verify`, `serialize`,
`load`) BLS12-381 `G1`/`G2` üzerinde, yinelemeli (sıfır özyinelemeli) bir
`GateConstraint` düzleştirici ve değerlendiriciyi, özel kapıları, seçici
ikililiğini, Plonk kopya-kısıtı permütasyon argümanlarını, Halo2 arama
argümanlarını, bölüm parçalama işlemini ve toplu çok noktalı KZG10 açma
ile toplu doğrulamayı gerçekler.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

FRI düşük derece testi ile Reed-Solomon IOP. Özet işlevinin çarpışma
direnci altında kuantum sonrası güvenlidir. Şeffaf kuruluma sahiptir.
StarkWare, RISC Zero, Plonky3 ve özyinelemeli zk-VM tasarımları tarafından
kullanılır.

### Alt modüller {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR DSL: Expr (iz hücreleri üzerinde polinom) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — Saf Verum STARK + FRI motoru (cisimler, NTT, Merkle, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — Cebirsel Ara Temsil {#air-algebraic-intermediate-representation}

Bir STARK içinde kanıtlayıcının iddiası şudur: "öyle bir *iz* (her biri K
cisim elemanından oluşan N satırlık bir dizi) vardır ki:

1. sonuncusu dışındaki her satır, ardılına karşı *geçiş kısıtını* sağlar;
2. belirli bazı hücreler *sınır kısıtlarını* sağlar."

AIR, her iki kısıt türünün de ifade edildiği *dildir*: iz sütunları
üzerindeki düşük dereceli çok değişkenli polinomlar.

### Cisim seçimi {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — SIMD dostu, M31 ailesi
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — NTT dostu, Plonky3
    | Custom { public modulus: List<Byte> };
```

### API yüzeyi {#api-surface}

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()` oluşturucuyu tüketir. İkinin kuvveti satır sayısını, pozitif
sütun sayısını, temsil edilebilir bayt uzunluğunu ve açık girdi sayısını
(arity) denetler. Her geçiş, geçerli veya sonraki satıra başvurabilir.
AIR döndürülmeden önce sütunlar, sınır satırları ve polinom üsleri
denetlenir. `prove()` kanıt üretimini istemeden önce girdi sayısını ve
iz biçimini denetler. Kısmi bir son satır, bayt cinsinden gerçek iz
uzunluğunu ve satır başına gereken bayt sayısını bildirir.


### Kanıt parametreleri {#proof-params}

`ProofParams.{fast, production}` sağlamlık/boyut ödünleşimi için önceden
tanımlanmış bütçelerdir:

* `fast()` — 100 bit sağlamlık, hızlı kanıtlayıcı. Test ağı, geliştirme
  ortamları ve düşük riskli kanıtlar için uygundur.
* `production()` — 128 bit sağlamlık, daha yavaş kanıtlayıcı, daha büyük kanıtlar.

Alternatif olarak doğrudan bir kayıt sabiti oluşturun (`ProofParams { blowup_factor, num_queries, grinding_factor }`; üç alanın tamamı `public` durumundadır).

### Kanıt üretimi ve doğrulama {#proof-generation-and-verification}

Saf Verum STARK motoru (`core/security/zk/stark/engine.vr`), harici bir
kanıtlayıcı bağlaması olmaksızın tam kanıtlama ve doğrulama hattını
doğrudan Verum içinde gerçekler:

- **Sonlu cisimler**: Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), Mersenne31 ikinci dereceden genişlemesi `F_{p^2}` (2-adikliği 32) ve `BigUint` aracılığıyla keyfi özel asal modüller.
- **Polinom ve iz aritmetiği**: Yinelemeli taban-2 Cooley-Tukey NTT/INTT, eşküme düşük dereceli genişleme ve yinelemeli önek sıralı `AirTerm` değerlendirmesi ile derece sınırlaması (sıfır özyineleme).
- **Taahhütler ve FRI**: RFC 6962 alan ayrımlı BLAKE3 Merkle ağaçları, Fiat-Shamir sünger transkripti, DEEP-ALI bileşim polinomu, FRI katlama, iş kanıtı öğütme (grinding) ve tekli/toplu doğrulama.

## İlgili modüller {#related-modules}

* [`core.security.ecc.bls12_381`](/tr/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — Halo2 + KZG10 için eşleştirme arka ucu.
* [`core.hash.crypto.blake3`](/tr/docs/stdlib/hash#blake3) —
  STARK için Merkle taahhüt arka ucu.

---

## Kaynaklar {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)