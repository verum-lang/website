---
sidebar_position: 11
title: Protokol
description: Bangun kerangka kerja Serialize/Deserialize kecil dan pelajari sistem antarmuka Verum secara langsung.
locale: "id"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/id/docs/tutorials/protocols"
---

# Tutorial: Protokol {#tutorial-protocols}

Protokol adalah antarmuka di Verum — setara dengan trait di Rust atau type class di Haskell. Tutorial ini membangun **kerangka kerja serialisasi kecil** dari nol: definisikan protokol, implementasikan untuk tipe inti, turunkan untuk tipe pengguna, dan lihat bagaimana generik + batasan protokol berpadu.

**Waktu: 45 menit.**

**Prasyarat:** generik (dari [tur bahasa](/id/docs/getting-started/tour)), pencocokan pola dasar.

## Langkah 1 — Definisikan protokol {#step-1-define-the-protocol}

```verum
// src/serialize.vr
public type Serialize is protocol {
    fn write(&self, out: &mut SerializeBuf);
};

public type SerializeBuf is { bytes: List<Byte> };

implement SerializeBuf {
    public fn new() -> Self {
        Self { bytes: List.new() }
    }

    public fn push_byte(&mut self, b: Byte) {
        self.bytes.push(b);
    }

    public fn push_bytes(&mut self, b: &[Byte]) {
        self.bytes.extend_from_slice(b);
    }

    public fn into_bytes(self) -> List<Byte> {
        self.bytes
    }
}
```

Satu-satunya tugas implementasi `Serialize` adalah menuliskan byte-nya ke dalam buffer. API buffer dibuat konkret (tidak generik terhadap keluaran) demi kesederhanaan; kerangka kerja yang sesungguhnya akan menggunakan protokol `Write`. Kita akan sampai ke sana.

## Langkah 2 — Implementasikan untuk tipe primitif {#step-2-implement-for-primitives}

```verum
// src/impls.vr
mount self.serialize.*;

implement Serialize for Int {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.to_le_bytes();       // little-endian, 8 byte
        out.push_bytes(&bytes[..]);
    }
}

implement Serialize for Bool {
    fn write(&self, out: &mut SerializeBuf) {
        out.push_byte(if *self { 1 } else { 0 });
    }
}

implement Serialize for Text {
    fn write(&self, out: &mut SerializeBuf) {
        let bytes = self.as_bytes();
        let len = bytes.len();
        (len as Int).write(out);              // awalan panjang
        out.push_bytes(bytes);
    }
}
```

Setiap implementasi adalah sebuah resep. Perhatikan rekursi pada `Text` — `(len as Int).write(out)` memanggil implementasi `Int`.

## Langkah 3 — Implementasikan untuk tupel {#step-3-implement-for-a-tuple}

Protokol dapat dikomposisikan dengan generik:

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

Kini `(42, "hello")`, `(true, false)`, dan pasangan mana pun yang komponen-komponennya sendiri mengimplementasikan `Serialize` akan bekerja secara otomatis.

## Langkah 4 — Gunakan protokol {#step-4-use-the-protocol}

```verum
// src/main.vr
mount self.serialize.*;
mount self.impls.*;

fn main() {
    let mut out = SerializeBuf.new();
    42.write(&mut out);
    "hello".write(&mut out);
    (true, 100).write(&mut out);

    let bytes = out.into_bytes();
    print(f"wrote {bytes.len()} bytes: {bytes:?}");
}
```

```bash
$ verum run
wrote 30 bytes: [42, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 104, 101, 108, 108, 111, 1, 100, 0, 0, 0, 0, 0, 0, 0]
```

## Langkah 5 — Implementasikan untuk `List<T>` {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // awalan panjang
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

Dengan ini, `List<Int>`, `List<Text>`, dan `List<(Bool, Int)>` semuanya dapat diserialisasi — kompiler menyusun rantai implementasi yang tepat.

## Langkah 6 — Turunkan untuk tipe pengguna {#step-6-derive-for-user-types}

Untuk protokol `Serialize` kustom kita di `src/serialize.vr`, mengimplementasikannya
untuk sebuah rekaman menyusun implementasi setiap bidang dalam urutan deklarasi:

```verum
type User is {
    id:    Int,
    name:  Text,
    admin: Bool,
};

implement Serialize for User {
    fn write(&self, out: &mut SerializeBuf) {
        self.id.write(out);
        self.name.write(out);
        self.admin.write(out);
    }
}

fn main() {
    let u = User { id: 42, name: "Alice", admin: true };
    let mut out = SerializeBuf.new();
    u.write(&mut out);
    print(f"{out.into_bytes().len()} bytes");
}
```

Menulis kode berulang seperti itu secara manual untuk setiap rekaman akan membosankan.
Untuk protokol `core.base.serde.Serialize` di pustaka standar, kompiler
menyediakan makro bawaan `@derive(Serialize)`:

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

`@derive(Serialize)` bawaan menargetkan `core.base.serde.Serialize` — ia
menghasilkan:

```verum
// Diperluas oleh @derive(Serialize) bawaan:
implement StdSerialize for ApiUser {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S.Ok, S.Error> {
        let mut state = serializer.serialize_struct("ApiUser", 3)?;
        state.serialize_field("id", &self.id)?;
        state.serialize_field("name", &self.name)?;
        state.serialize_field("admin", &self.admin)?;
        state.end()
    }
}
```

Untuk tipe jumlah (*sum types*), `@derive(Serialize)` bawaan memancarkan tag
varian dan muatannya melalui antarmuka serializer. Karena makro ini menargetkan
`core.base.serde.Serialize` (dan bukan metode kustom `write(&mut SerializeBuf)`),
menurunkan protokol kawat *kustom* seperti pada Langkah 1–5 menggunakan handler
`@derive_macro("Name")` yang didefinisikan pengguna.

Lihat [cookbook/write-a-derive](/id/docs/cookbook/write-a-derive) untuk cara menulis makro derive Anda sendiri — mekanismenya sama.

## Langkah 7 — Tambahkan protokol kedua (`Deserialize`) {#step-7-add-a-second-protocol-deserialize}

```verum
public type Deserialize is protocol {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError>;
};

public type DeserializeBuf is {
    bytes: List<Byte>,
    pos:   Int,
};

implement DeserializeBuf {
    public fn new(bytes: List<Byte>) -> Self {
        Self { bytes, pos: 0 }
    }

    public fn read_byte(&mut self) -> Result<Byte, DeserializeError> {
        if self.pos >= self.bytes.len() {
            return Result.Err(DeserializeError.Eof);
        }
        let b = self.bytes[self.pos];
        self.pos += 1;
        Result.Ok(b)
    }

    public fn read_bytes(&mut self, n: Int) -> Result<&[Byte], DeserializeError> {
        if self.pos + n > self.bytes.len() {
            return Result.Err(DeserializeError.Eof);
        }
        let slice = &self.bytes[self.pos..self.pos + n];
        self.pos += n;
        Result.Ok(slice)
    }
}

type DeserializeError is Eof | InvalidData(Text);
```

Dan uji bolak-baliknya:

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## Langkah 8 — Perluasan protokol (`extends`) {#step-8-protocol-extension-extends}

Gabungkan protokol dengan `extends`:

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` mendeklarasikan persyaratan superprotokol ke atas; implementasi
// menyeluruh ini memberikan `Serde` ke setiap tipe yang mengimplementasikan keduanya.
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` adalah **protokol penanda (*marker protocol*)** — ia tidak menambahkan metode apa pun, dan dipasangkan dengan implementasi menyeluruh di atas, setiap tipe yang mengimplementasikan `Serialize` maupun `Deserialize` memenuhi `T: Serde`. Berguna untuk mewajibkan keseluruhan proses bolak-balik di suatu batas antarmuka.

## Langkah 9 — Tipe terkait {#step-9-associated-types}

Untuk protokol yang menghasilkan tipe tertentu:

```verum
public type IntParseError is InvalidInt(Text);

public type Parser is protocol {
    type Output;
    fn parse(&self, input: &Text) -> Result<Self.Output, IntParseError>;
};

type IntParser is ();

implement Parser for IntParser {
    type Output = Int;
    fn parse(&self, input: &Text) -> Result<Int, IntParseError> {
        input.trim().parse_int().map_err(|e| IntParseError.InvalidInt(e.message))
    }
}
```

`Self.Output` dalam tanda tangan merujuk pada tipe pilihan pengimplementasi. Memanggil `IntParser.parse(&"42")` memberi Anda `Result<Int, IntParseError>` — sistem tipe menyebarkan pilihan tersebut.

## Langkah 10 — Tipe terkait generik (GAT) {#step-10-generic-associated-types-gats}

Sebuah tipe terkait itu sendiri dapat menerima parameter, sehingga pengimplementasi menyediakan *konstruktor* tipe alih-alih satu tipe tunggal:

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

Implementasinya harus mengikatnya dengan jumlah parameter yang sama — `type Wrapped<T> = List<T>;`, bukan `type Wrapped = List<Int>;`.

GAT adalah alat untuk abstraksi tingkat tinggi (higher-kinded). Perhatikan bahwa masa hidup (lifetime) **bukan** parameter di sini: `type Iter<'a>` berhasil di-parse, tetapi anotasi masa hidup dibuang oleh pemeriksa, sehingga penulisan tersebut mendeklarasikan tipe terkait tanpa parameter sama sekali. Lihat [language/protocols](/id/docs/language/protocols#generic-associated-types-gats).

## Langkah 11 — Spesialisasi {#step-11-specialisation}

Untuk tipe-tipe di mana implementasi yang lebih spesifik lebih cepat, gunakan `@specialize`:

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // satu memcpy, tanpa pemanggilan per item
    }
}
```

Implementasi generik `implement<T: Serialize> Serialize for List<T>` tetap bekerja untuk `List<Int>` atau `List<Text>`; kompiler menggunakan versi terspesialisasi hanya untuk `List<Byte>`.

## Apa yang telah Anda bangun {#what-you-built}

Kerangka kerja serialisasi minimal namun nyata:

- Protokol `Serialize` / `Deserialize` untuk buffer byte konkret.
- Implementasi untuk tipe primitif, tupel, `List<T>`, dan rekaman pengguna, ditambah cara `@derive(Serialize)` bawaan menargetkan `core.base.serde.Serialize`.
- `Serde` sebagai protokol penanda yang memperluas keduanya.
- Tipe terkait (`Parser.Output`).
- Spesialisasi untuk `List<Byte>`.

Dan sepanjang prosesnya, Anda telah melihat:

- Definisi dan implementasi protokol.
- Parameter generik yang dibatasi oleh protokol.
- Perluasan protokol dengan `extends`.
- Pemanggilan protokol rekursif (`Text` memanggil implementasi `Int`).
- Mekanisme derive melalui `@derive(...)`.

## Apa yang dibaca selanjutnya {#what-to-read-next}

- **[language/protocols](/id/docs/language/protocols)** — GAT, batasan negatif, spesialisasi, koherensi.
- **[language/generics](/id/docs/language/generics)** — parameter tipe, batasan, HKT.
- **[cookbook/write-a-derive](/id/docs/cookbook/write-a-derive)** — cara menulis makro `@derive(...)` Anda sendiri.
- **[language/metaprogramming](/id/docs/language/meta/overview)** — fondasi `meta fn` / `quote` dari derive.
- **[`stdlib/base`](/id/docs/stdlib/base)** — protokol yang disertakan dalam pustaka standar (Eq, Ord, Hash, Clone, Display, Debug, Default, dll.).
