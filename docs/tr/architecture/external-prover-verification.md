---
sidebar_position: 10
title: "Dış Kanıtlayıcı Doğrulaması"
description: "Dışa aktarılan çekirdek kuralı şemalarının kapsamı, varsayımları ve arka uç kapsama alanı."
locale: "tr"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/tr/docs/architecture/external-prover-verification"
---

# Dış Kanıtlayıcı Doğrulaması {#external-prover-verification}

Verum, dış inceleme amacıyla soyut bir türleme yargısı (typing judgment) dışa
aktarır. Lean ve Coq, söz konusu yargının karşılık gelen kurucusunu uygulayarak
bir kuralın sonucunun belirtilen öncüllerinden çıktığını denetleyebilir. Örneğin
uygulama kuralı, işlevin bağımlı işlev türüne sahip olduğuna ve argümanının
tanım kümesi türünde olduğuna ilişkin kanıtı alır. Uygulamanın, bağlayıcının
yerine argümanın geçirildiği değer kümesi türüne sahip olduğu sonucunu çıkarır.

Bu sonuç, dışa aktarılan dosyadaki türleme tanımını ilgilendirir. Rust'ın bu
öncülleri denetlediğini göstermek, yürütülebilir denetleyici için bir eşleşim
kanıtı gerektirir. Yargıyı Verum kaynak koduyla ilişkilendirmek de ayrıştırma
ve açımlama (elaboration) aşamalarının gerekçelendirilmesini gerektirir.
[Doğrulama hattı](./verification-pipeline.md)

## Hızlı başlangıç {#quick-start}

Dış kanıtlayıcı denetim demetini çalıştırmadan önce sağlam bir monotonluk iddiasını Verum'un SMT hattı üzerinden yerel olarak doğrulayın:

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## Kural kapsama alanı {#rule-coverage}

Rust kural kayıt defteri ve `core/verify/kernel_soundness/` altındaki Verum
envanteri 38 kural tanımlayıcısını tanımlar.

| Envanter durumu | Kurallar | Anlamı |
|---|---:|---|
| `Proved` | 21 | Lean ve Coq modellerinde bildirilen kuralın öncüllerinden elde edilen yerel bir türetimi vardır. |
| `UnverifiedFrameworkReference` | 7 | Yapısal bir kuralın yerel bir şema türetimi ve ayrı bir atfı vardır. Atıf yapılan sonucun uygulanabilirliği doğrulanmamış kalır. |
| `Unsupported` | 5 | Yürütülebilir çekirdek işlemi reddeder veya belirtilen çıkarımı yetkilendiren bir kurala sahip değildir. Dışa aktarım çıkarım kuralını dışarıda bırakır. |
| `ModelUnavailable` | 5 | Yerel denetim, modelde bulunmayan bilgiler gerektirir. Dışa aktarım çıkarım kuralını dışarıda bırakır. |
| `Admitted` | 0 | Dışa aktarıcı çözülmemiş yükümlülüğün nedenini kaydeder ve teoremini dışarıda bırakır. |

Yedi atıf; bağımlı işlev oluşturma, lambda girişi, uygulama, bağımlı çift türü
oluşturma, çift oluşturma ve iki projeksiyona eşlik eder. İlişkili Lean ve Coq
kural lemmaları yerel kurucular kullanır. Bu lemmaların bağımlılıklarını
listeleyen bir kanıt denetleyicisi, kullandıkları bildirimleri görür. Çerçeve
tanımlayıcıları ve kaynakça atıfları güven raporunda mevcuttur.
[Çerçeve aksiyomları](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Beş `Unsupported` girdisi birbirinden farklı ret durumlarını kapsar.

| Kurallar | Dışarıda bırakılma nedeni |
|---|---|
| `K_HComp`, `K_Glue` | Yerel denetleyici, sınır ve tutarlılık denetimleri mevcut olmadığı için bileşim (composition) ve yapıştırmayı (gluing) reddeder. |
| `K_Smt` | Opak bir çözücü zarfı denetlenmiş bir yeniden kurulum sağlamaz. Çekirdek, çözücü etiketini tanısa bile bunu reddeder. |
| `K_Eps_Mu`, `K_Round_Trip` | Hiçbir yerel kural, keyfî bir türü bir yürürlükten (enactment) bir eklemlenmeye (articulation) aktarmaya ya da yalnızca bir gidiş-dönüş (round-trip) iddiasına dayanarak kurtarılmış bir tür atamaya yetki vermez. |

`ModelUnavailable` durumunda ayrım yerel giriş noktasında görülür. Bir aksiyom
başvurusu türünü aksiyom kayıt defterinden alır. Endüktif oluşturma bildirim
kayıt defterine ve parametre denetimlerine ihtiyaç duyar. Pozitiflik kurucu
argümanlarının analizini gerektirir; eleme (elimination) ise dalları kayıtlı
bildirime karşı denetler. Omega iyileştirme oluşturma, modal derinlik üzerinde
bir ordinal sınırını denetler. Model `K_FwAx`, `K_Inductive`, `K_Pos`, `K_Elim`
ve `K_Refine_Omega` için bu yargılardan yoksundur. Bir çıkarım kuralının
dışarıda bırakılması, dışa aktarımın yine de söz konusu işlem için terim
sözdizimini tanımlamasına izin verir.

## Her arka ucun denetledikleri {#what-each-backend-checks}

| Arka uç | Kapsam |
|---|---|
| Lean 4 | Desteklenen şemaları endüktif bir `Typing` ilişkisi olarak kodlar. Kural başına lemmalar bunun kurucularını uygular. |
| Coq / Rocq | Desteklenen şemaları endüktif bir `Typing` ilişkisi olarak kodlar ve karşılık gelen lemmaların kurucu kanıtlarını denetler. |
| Isabelle/HOL | Değişkenler, evrenler, bağımlı işlevler ve bağımlı çiftler için dokuz yapısal kuralı denetler. Kanıt kapsamı bu parçada sona erer. |
| Cubical Agda | Kural envanterini temsil eder ve atıflar ile eksikleri kaydeder. Kural başına türleme kanıtı sağlamaz. |

İyileştirme girişi (refinement introduction) için bildirilen öncüller, önerilen
değerde örneklenmiş yüklemin bir tanığını içerir. Bölüm elemesi (quotient
elimination) için durum işlevinin ilişkiye saygı duyduğuna dair kanıt
içerirler. Modal tümel evetleme (modal conjunction) için her bileşenin bir
türleme öncülü vardır ve sonucun çeşidi (sort) `Prop` olur. Yerine koymanın
sağlamlığı, bu öncüllerin Rust ile eşleşimi ve tam hesabın tutarlılığı ayrı
metateorik yükümlülüklerdir.

## Denetimlerin çalıştırılması {#running-the-audits}

Verum deposunun bir kopyasında, `PATH` üzerinde Verum CLI varken `core/`
proje dizininden aşağıdaki komutları çalıştırın. İlk komut bildirilen kapsama
alanını raporlar ve `target/audit-reports/kernel-soundness/` altına Lean ve Coq
dosyalarını üretir. JSON `backend_models` girdileri, 38 katalog kuralının
tamamına karşı türleme-şeması türetimlerini sayar. Lean ve Coq her biri 28,
Isabelle dokuz ve Agda sıfır kuralı kapsar. Yetki alanları
`external_replay: "not_run"` ve
`implementation_correspondence: "not_established"` şeklindedir. İkinci komut
sınıflandırmaları, atıfları ve dışarıda bırakılma nedenlerini listeler.

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay`, `target/audit-reports/kernel-soundness/` altında
Lean (`KernelSoundness.lean`), Coq (`kernel_soundness.v`) ve Isabelle
(`KernelSoundness.thy`) dosyalarını yeniden üretir; ardından Lean'i
`lake build`, Coq'u `coqc` ve Isabelle'i `isabelle build` aracılığıyla
çağırır. `--backend` seçeneği `lean`, `coq`, `isabelle` veya `all` değerlerini
kabul eder ve varsayılan olarak yeniden oynatılabilir her üç arka ucu da
çalıştırır. `--format json` ile sürücü ayrıca
`target/audit-reports/kernel-soundness/external-prover-replay.json` dosyasını
yazar. `verification/external/lean/lean-toolchain` dosyasında adlandırılan Lean
sürümünü kurun. `verification/external/agda/KernelSoundness.agda` içindeki Agda
envanteri bu CLI yeniden oynatmasının dışındadır.

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| JSON yeniden oynatma kararı | Yorum |
|---|---|
| `SchemaElaborated` | Araç, hedefin tanımları ve varsayımları altında üretilen şemasını kabul etti. |
| `IouOnly` | Yeniden oynatma sürücüsü açık bir kabul işaretçisi bildirdi. |
| `HardError` | Yeniden oynatma başarısız oldu. Rapor tanı çıktısını içerir. |
| `NotAvailable` | Seçilen araç veya projesi bulunamadı. `--strict` ile bu durum komutun başarısız olmasına yol açar. |

JSON özeti `execution_passes` ile `schema_elaboration_complete` alanlarını
birbirinden ayırır. Örneğin eksik bir kanıtlayıcı uyarı niteliğinde kalırken
açımlamayı eksik bırakabilir. Süreç sonucunun yanında kapsam alanlarını da
okuyun. Sürücü `axiom_dependencies: "not_inspected"` ve
`implementation_correspondence: "not_established"` değerlerini bildirir.

Bir sertifika kümesi üzerindeki yürütülebilir kararları karşılaştırmak için
farksal denetleyiciyi kullanın. Bu denetleyici, test kümesindeki her girdi için
Rust ve Lean kabul veya ret kararlarını karşılaştırır. Sonucu sınanan
sertifikalar için geçerlidir.
[Farksal Lean denetleyicisi](./differential-lean-checker.md)
