---
id: "page:/tr/blog/verum-examined"
slug: "/tr/blog/verum-examined"
title: "Verum neden bir yerde sıfır portunu kabul edip başka bir yerde reddeder"
description: "İki standart kütüphane çağrısını karşılaştırın, 65535 sınırındaki bir hatayı yakalayın ve doğrulayıcının neden her portu reddeden bir işlevi kabul edebileceğini görün."
publishedAt: "2026-04-17"
authors: ["Verum Ekibi"]
cover: { src: "/img/blog/verum-examined.svg", width: 960, height: 540 }
tags: ["scripting", "testing", "contracts", "verification"]
locale: "tr"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# Verum neden bir yerde sıfır portunu kabul edip başka bir yerde reddeder {#verum-examined-making-program-intent-checkable}

[Verum Mühendislik Blogu](/tr/blog) · 1 / 3 · *Yayınlanma: 2026-04-17 · Verum Ekibi*

Sıfır değeri, Verum standart kütüphanesinin bir bölümünde çalışırken başka bir bölümünde hata verir. Sıfır portuyla bir IPv4 soket adresi oluşturduğunuzda geri okuduğunuz değer sıfır olur. Aynı tam sayıyı kabuk yapılandırma ayrıştırıcısına verdiğinizde ise hata alırsınız. Bir geçerlilik denetleyicisi bunlardan hangisini izlemelidir?

**Sabit bir portu** belirten bir yapılandırma alanı istiyoruz. Bu bize kesin bir kural verir. 1 ile 65535 arasındaki (sınırlar dahil) her tam sayıyı kabul edin ve diğer her şeyi reddedin. Küçük bir gerçeklemeyi kütüphaneyle karşılaştıracak, tek basamaklı bir hata ekleyecek ve ardından doğrulayıcıya doğru olduğunu kanıtlayabileceği çok daha kötü bir gerçekleme vereceğiz.

## Hangi işlem sıfırı kabul eder? {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) bir adres oluşturur. Değer aralığı sıfırı da içerir. [`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) bir tam sayı alır ve bir `Result` döndürür. Alt sınırı birdir. Bir soket açmadan her ikisini de çağırabiliriz.

Bunu `ports.vr` olarak kaydedin. İlk satır dosyayı [betik kipine](/tr/docs/getting-started/script-mode) alır; böylece çağrılar işlev bildirimleriyle yan yana durabilir.

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

Adres onaylaması geçer. Yorumlayıcı şu satırları yazdırır ve başarıyla sonlanır.

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

Karşılaştırabileceğimiz iki gerçekleme zaten varken neden `expected` parametresini veriyoruz? İkisi de tesadüfen sıfırı kabul ediyor olsaydı birbirleriyle uyuşur ancak yapılandırma kuralını ihlal ederlerdi. Her onaylama, kendi yanıtını test senaryosuna yazılmış kararla karşılaştırır.

## Onaylamadan önceki son satır başarısız olur {#verification-results-have-different-meanings}

Yalnızca `valid_port` içinde `n < 65536` ifadesini `n < 65535` olarak değiştirin. Aynı komutları çalıştırın. Her iki ifade de `Bool` türünde olduğundan `check` hâlâ başarılı olur. Yorumlayıcı yalnızca şu satır çiftine kadar ilerler.

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

`sample` içindeki ikinci onaylama başarısız olur ve süreç 1 çıkış koduyla sonlanır. Bir test raporunu okurken 65536 satırının eksik olması önemlidir. Bu durum dosyada mevcuttur, ancak bu çalıştırma oraya hiç ulaşamamıştır. Özgün karşılaştırmayı geri yükleyin.

## Kuralı bozan girdiyi isteyin {#types-and-contracts-make-requirements-inspectable}

Yüklemi kendi dosyası olan `policy.vr` içine koyun. [Sonkoşulu](/tr/docs/verification/contracts) gereksinimdeki kapsayıcı sınırları kullanarak yazın. Gövdede ise dışlayıcı üst sınırı koruyun.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

Doğrulama raporu `1 proved` sonucunu gösterir. Bir ihlal bulmak için doğrulayıcının gövde ile sonkoşulun uyuşmadığı bir tam sayıya ihtiyacı vardır. Tam sayılar üzerinde 65536'dan kesin olarak küçük en büyük değer 65535'tir. Diğer uçta ise sıfırdan büyük en küçük tam sayı birdir. İfadeler hem bu aralık boyunca hem de aralığın dışında birbiriyle uyuşur.

`ensures` kısmına dokunmadan `policy.vr` gövdesinde aynı değişikliği yapın. Bu kez `verify` hata ile sonlanır ve aşağıdaki karşıt örneği verir.

```text
n = 65535
result = false
```

Doğrulayıcıya örnek portlardan oluşan bir liste verilmedi. Girdisi yalnızca bir işlev ve bu işlevin döndürdüğü değer hakkındaki bir iddiaydı. Bir zaman aşımı veya hiçbir yükümlülük içermeyen bir rapor, bu iddiayı çözümsüz bırakırdı.

## Her portu reddeden doğrulanmış bir işlev {#packages-and-foundations-need-an-auditable-trust-boundary}

Makul bir kod inceleme yorumu şöyledir: “Kabul edilen her portun geçerli aralıkta olduğundan emin olun”. Tam olarak bu gereksinimi `weak.vr` içinde deneyin.

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

Rapor yine `1 proved` der. `!result || …` ifadesini soldan sağa okuyun. İşlev bir portu her reddettiğinde ilk terim zaten doğru olur. İkinci terimin herhangi bir iş yapması gereken hiçbir girdi yoktur.

Yalnızca `!result ||` kısmını `result ==` ile değiştirin ve dosyayı yeniden doğrulayın. Özgün çift yönlü kuralla yaptığımız çalıştırma `n = 1` ve `result = false` sonucunu buldu. İzin verilen aralıktaki herhangi bir tam sayı aynı kusuru ortaya çıkarırdı.

## Test paketinde neler tutulmalı {#dependencies-computation-and-architecture-answer-different-questions}

Sıfır durumunu iki kütüphane çağrısının yanında tutun. Bu, hangi API'nin bu alanla eşleştiğini kayıt altına alır. 65535 durumunu da tutun, çünkü iki üst sınırı birbirinden ayırır. Yeni bir sözleşmeyi incelerken ise gövdeyi bir sabitle değiştirmeyi deneyin. Kanıt hâlâ geçiyorsa, gereksinimin hangi yönünü yazdığınızı kontrol edin.

`policy.vr` için yapılan kanıt tam sayı yüklemini kapsar. Betik, ayrıştırıcıyı yedi girdi üzerinde denetler. Bu alıştırmaların hiçbiri bir yapılandırma dizgesini ayrıştırmaz ya da bir adrese bağlanmayı (bind) denemez. Bir dağıtım denetiminin yine de gerçek bağlama işlemini denemesi ve meşgul bir portu ele alması gerekir.

[Sonraki yazı](/tr/blog/architecture-as-types), bir yazıcının bir değişikliği ne zaman onaylayabileceğini sorar. [Üçüncü yazı](/tr/blog/ai-agents-tests-and-proofs) ise bir çağrıdaki koşulu bozarken tüm çıktıları koruyan bir değişikliği inceler.
