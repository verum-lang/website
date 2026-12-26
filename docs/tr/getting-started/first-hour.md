---
sidebar_position: 2
title: "Verum ile İlk Saatiniz"
description: "Bir Studio çalışma alanı açın, bir program ve bir betik çalıştırın ve sınırlı bir fonksiyon sözleşmesini doğrulayın."
locale: "tr"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/tr/docs/getting-started/first-hour"
---

# Verum ile İlk Saatiniz {#your-first-hour-with-verum}

Kaynak kodunuzu düzenlemek ve incelemek için Studio'yu kullanın, ardından kodu
çalıştırmak ve bir fonksiyon sözleşmesini doğrulamak için aynı Verum araç
zincirinden yararlanın. Aşağıdaki örneklerin her biri eksiksiz bir dosyadır.

## Bir çalışma alanı açın {#open-a-workspace}

[Verum'u kurun](/tr/docs/getting-started/installation), boş bir dizin oluşturun
ve dizini açın:

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

Komutun yazdırdığı URL'yi açın. Oturum kimlik bilgisini gizli tutun.
Kurulumunuzda Studio komutu yoksa
[bağımsız Studio derleme talimatlarını](/tr/docs/tooling/studio#start-a-workspace)
izleyin.

Studio bir dosya gezgini, bir düzenleyici ve bir sonuç paneli sunar. Etiketini
ve kısayolunu görmek için bir eylem simgesinin üzerine gelin. Arayüz dilini veya
klavye kısayollarını değiştirmek için Ayarlar'ı açın. Studio yerel olarak
çalışır ve programları hesabınızın izinleriyle yürütür; koduna güvendiğiniz bir
çalışma alanı kullanın.

## Eksiksiz bir program çalıştırın {#run-a-complete-program}

Aşağıdaki kodu çalışma alanınızda `main.vr` olarak kaydedin, Gezgin'i
yenileyin ve dosyayı açın:

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

Önce **Check source** (**Check** düğmesi), ardından **Run source** (**Run**)
seçeneğini seçin. Program `49` yazdırır. Düzenleyici odaktayken
Command/Ctrl + Shift + Enter **Check source** komutunu, Command/Ctrl + Enter
ise **Run source** komutunu çalıştırır. Her iki eylem de gönderilen
düzenleyici arabelleğini kullanır; bu nedenle kaydedilmemiş bir düzenlemenin
kendi sonucu olabilir. Command/Ctrl + S kaynağı diske kaydeder.

Eşdeğer terminal komutları kaydedilmiş dosyayı kullanır:

```bash
verum check main.vr
verum run --interp main.vr
```

Argümanı `8` olarak değiştirip yeniden çalıştırın: çıktı `64` olur. Mevcut
kodunuzu değerlendirmek için daha önceki bir sonucu kullanmadan önce Sonuçlar
bölümündeki seçili çalıştırmanın kaynak kimliğini ve durumunu gözden geçirin.
Başarılı bir çalıştırma o girdi üzerinde ne gerçekleştiğini ortaya koyar;
fonksiyonu her tam sayı için kanıtlamaz.

## Bir betikle denemeler yapın {#experiment-with-a-script}

Bunu `experiment.vr` olarak kaydedin ve Studio'da açın:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

`42` yazdırmak için **Run source** (**Run**) seçeneğini seçin. Shebang satırı betik
ayrıştırmasını seçerek `fn main()` olmadan üst düzey deyimlere izin verir.
Kaydedilmiş aynı betik doğrudan da çalışır:

```bash
verum experiment.vr
```

Betikler Verum'un dilini ve standart kütüphanesini uygulamalarla paylaşır.
Argümanlar, izinler ve yürütme arka uçları için
[betik kipine](/tr/docs/getting-started/script-mode) bakın.

## Sınırlı bir sözleşmeyi doğrulayın {#verify-a-bounded-contract}

Bu eksiksiz programı `increment.vr` olarak kaydedin:

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

Ön koşul, kabul edilen girdiyi bir eklemenin `Int` taşmasına yol açmayacağı
`0` ile `99` aralığıyla sınırlar. Son koşul, döndürülen değerin girdiden büyük
olmasını gerektirir. Terminalde bu fonksiyonun doğrulanmasını isteyin:

```bash
verum verify increment.vr --function increment --timeout 15
```

Özet satırı her sonuç kovasını ayrı ayrı raporlar — bu dosya için:
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
(burada `1 without obligations` olan `main`'dir). `proved` değerinin `1`
ve `failed`, `timeout` ve `skipped` değerlerinin tümünün `0` olduğunu
doğrulayın. Bu, seçilen fonksiyon ve belirtilen sözleşmesi için doğrulayıcı
modeli altında elde edilen bir biçimsel doğrulama motoru sonucudur. Tüm
uygulamanın, derleyicinin veya tüm çalışma zamanı davranışının kanıtı
değildir. Zaman aşımı veya atlanmış bir yükümlülük başarılı bir kanıt
değildir.

`value + 1` ifadesini `value - 1` ile değiştirin ve aynı doğrulama komutunu
çalıştırın. Son koşul başarısız olur; rapor bir karşı örnek sunar ve komut
başarısızlıkla sonlanır. Devam etmeden önce özgün uygulamayı geri yükleyin.

Studio'nun **Check a declaration** eylemi (Alt + Shift + Enter),
**Logical theorem** bildirimlerini ve **Finite function contract** bildirimlerini
(Boolean ve alansız varyant fonksiyonları) denetler. `increment` gibi tam sayı
aritmetiği fonksiyon sözleşmeleri için yukarıdaki `verum verify` CLI komutunu
kullanın; modül denetimi ve başarılı yürütme biçimsel doğrulamanın yerini
almaz.

## Öğrenmeye devam edin {#continue-learning}

- [Dil turu](/tr/docs/getting-started/tour) — türler, fonksiyonlar ve akış denetimi.
- [Studio](/tr/docs/tooling/studio) — proje gezinmesi, tanılar, gözden geçirilmiş
  ajan düzenlemeleri ve kaynağa bağlı sonuçlar.
- [REPL](/tr/docs/tooling/repl) — kısa denemeler için bir terminal oturumu.
- [Kademeli doğrulama](/tr/docs/verification/gradual-verification) — sözleşmeler ve
  doğrulama düzeyleri.
