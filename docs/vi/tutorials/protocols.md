---
sidebar_position: 11
title: Giao thức
description: Xây dựng một framework tuần tự hóa/giải tuần tự hóa nhỏ và học trực tiếp hệ thống giao diện của Verum.
locale: "vi"
canonicalId: "tutorials/protocols"
canonicalSha256: "33dc0835eb1dad6f"
slug: "/vi/docs/tutorials/protocols"
---

# Hướng dẫn: Giao thức {#tutorial-protocols}

Giao thức (protocol) là hệ thống giao diện của Verum — tương đương với
trait trong Rust hay type class trong Haskell. Bài hướng dẫn này xây
dựng một **framework tuần tự hóa nhỏ** từ đầu: định nghĩa giao thức,
triển khai nó cho các kiểu lõi, dẫn xuất (`derive`) cho kiểu người dùng,
và xem cách kiểu tổng quát + ràng buộc giao thức kết hợp với nhau.

**Thời gian: 45 phút.**

**Điều kiện tiên quyết:** kiểu tổng quát (từ
[dạo quanh ngôn ngữ](/vi/docs/getting-started/tour)), khớp mẫu cơ bản.

## Bước 1 — Định nghĩa giao thức {#step-1-define-the-protocol}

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

Công việc duy nhất của một triển khai `Serialize` là ghi các byte của
nó vào bộ đệm. API bộ đệm ở đây là cụ thể (không tổng quát hóa đầu ra)
để đơn giản; một framework thực thụ sẽ dùng giao thức `Write`. Chúng ta
sẽ tiến tới đó.

## Bước 2 — Triển khai cho kiểu nguyên thủy {#step-2-implement-for-primitives}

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
        (len as Int).write(out);              // tiền tố độ dài
        out.push_bytes(bytes);
    }
}
```

Mỗi triển khai là một công thức. Chú ý phép đệ quy trong `Text` —
`(len as Int).write(out)` gọi đến triển khai của `Int`.

## Bước 3 — Triển khai cho một bộ (tuple) {#step-3-implement-for-a-tuple}

Giao thức kết hợp mượt mà với kiểu tổng quát:

```verum
implement<A: Serialize, B: Serialize> Serialize for (A, B) {
    fn write(&self, out: &mut SerializeBuf) {
        self.0.write(out);
        self.1.write(out);
    }
}
```

Giờ đây `(42, "hello")`, `(true, false)` và bất kỳ cặp nào có các thành
phần đều là `Serialize` sẽ hoạt động tự động.

## Bước 4 — Sử dụng giao thức {#step-4-use-the-protocol}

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

## Bước 5 — Triển khai cho `List<T>` {#step-5-implement-for-list}

```verum
implement<T: Serialize> Serialize for List<T> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);        // tiền tố độ dài
        for item in self.iter() {
            item.write(out);
        }
    }
}
```

Với triển khai này, `List<Int>`, `List<Text>` và `List<(Bool, Int)>` đều
tuần tự hóa được — trình biên dịch tự dựng chuỗi triển khai phù hợp.

## Bước 6 — Dẫn xuất (`derive`) cho kiểu người dùng {#step-6-derive-for-user-types}

Đối với giao thức `Serialize` tùy chỉnh của chúng ta trong `src/serialize.vr`,
việc triển khai nó cho một bản ghi kết hợp các triển khai trường theo đúng thứ tự khai báo:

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

Viết mã lặp đi lặp lại như vậy bằng tay cho mọi bản ghi sẽ rất nhàm chán.
Đối với giao thức `core.base.serde.Serialize` của thư viện chuẩn, trình biên dịch
cung cấp sẵn macro `@derive(Serialize)` tích hợp:

```verum
mount core.base.serde.{Serialize as StdSerialize, Serializer};

@derive(Serialize)
type ApiUser is {
    id:    Int,
    name:  Text,
    admin: Bool,
};
```

`@derive(Serialize)` tích hợp nhắm tới `core.base.serde.Serialize` — nó sinh ra:

```verum
// Được khai triển bởi @derive(Serialize) tích hợp:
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

Đối với kiểu tổng, `@derive(Serialize)` tích hợp phát ra thẻ biến thể và tải trọng
thông qua giao diện bộ tuần tự hóa. Vì nó nhắm tới `core.base.serde.Serialize`
(chứ không phải một phương thức `write(&mut SerializeBuf)` tùy chỉnh), nên việc dẫn xuất
một giao thức dây *tùy chỉnh* như ở các Bước 1–5 sẽ dùng một trình xử lý `@derive_macro("Name")`
do người dùng định nghĩa.

Xem [cookbook/write-a-derive](/vi/docs/cookbook/write-a-derive) để biết
cách tự viết macro derive của riêng bạn — hoàn toàn dùng chung một cơ chế.

## Bước 7 — Thêm giao thức thứ hai (`Deserialize`) {#step-7-add-a-second-protocol-deserialize}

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

Và chiều giải tuần tự hóa khứ hồi:

```verum
implement Deserialize for Int {
    fn read(input: &mut DeserializeBuf) -> Result<Self, DeserializeError> {
        let b = input.read_bytes(8)?;
        Result.Ok(Int.from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]))
    }
}
```

## Bước 8 — Mở rộng giao thức (`extends`) {#step-8-protocol-extension-extends}

Kết hợp các giao thức bằng `extends`:

```verum
public type Serde is protocol extends Serialize + Deserialize {};

// `extends` khai báo ràng buộc giao thức cha hướng lên; triển khai phủ quát
// (blanket implementation) này cấp `Serde` cho mọi kiểu triển khai cả hai.
implement<T: Serialize + Deserialize> Serde for T {}

fn roundtrip<T: Serde>(value: &T) -> Result<T, DeserializeError> {
    let mut out = SerializeBuf.new();
    value.write(&mut out);
    let mut input = DeserializeBuf.new(out.into_bytes());
    T.read(&mut input)
}
```

`Serde` là một **giao thức đánh dấu (marker protocol)** — nó không thêm
phương thức nào, và khi kết hợp với triển khai phủ quát ở trên, bất kỳ
kiểu nào triển khai cả `Serialize` và `Deserialize` đều thỏa mãn
`T: Serde`. Rất hữu ích khi cần đòi hỏi toàn bộ quy trình khứ hồi tại
một ranh giới API.

## Bước 9 — Kiểu liên kết (Associated types) {#step-9-associated-types}

Đối với một giao thức tạo ra một kiểu cụ thể:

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

`Self.Output` trong chữ ký tham chiếu tới kiểu mà bên triển khai đã
chọn. Khi gọi `IntParser.parse(&"42")`, bạn nhận được `Result<Int, IntParseError>`
— hệ thống kiểu lan truyền lựa chọn đó.

## Bước 10 — Kiểu liên kết tổng quát (GATs) {#step-10-generic-associated-types-gats}

Một kiểu liên kết có thể tự nhận tham số, nhờ đó bên triển khai cung cấp
một *hàm tạo kiểu* thay vì chỉ một kiểu đơn lẻ:

```verum
public type Wrapper is protocol {
    type Wrapped<T>;
    fn wrap<T>(&self, x: T) -> Self.Wrapped<T>;
};
```

Phần triển khai phải gắn kết nó với đúng số lượng tham số —
`type Wrapped<T> = List<T>;`, không phải `type Wrapped = List<Int>;`.

GAT là công cụ cho các trừu tượng hóa bậc cao (higher-kinded). Lưu ý
rằng thời gian sống (lifetime) **không** phải là một tham số ở đây:
`type Iter<'a>` vẫn phân tích cú pháp được, nhưng chú thích thời gian sống
bị bộ kiểm tra loại bỏ, vì vậy cách viết đó thực chất khai báo một kiểu
liên kết không có tham số nào cả. Xem
[language/protocols](/vi/docs/language/protocols#generic-associated-types-gats).

## Bước 11 — Chuyên biệt hóa (Specialisation) {#step-11-specialisation}

Đối với những kiểu có triển khai cụ thể nhanh hơn, hãy dùng `@specialize`:

```verum
@specialize
implement Serialize for List<Byte> {
    fn write(&self, out: &mut SerializeBuf) {
        (self.len() as Int).write(out);
        out.push_bytes(self.as_slice());    // một lần memcpy, không gọi từng phần tử
    }
}
```

Triển khai tổng quát `implement<T: Serialize> Serialize for List<T>` vẫn hoạt động
cho `List<Int>` hay `List<Text>`; trình biên dịch chỉ sử dụng phiên bản
chuyên biệt hóa cho `List<Byte>`.

## Bạn đã xây dựng được gì {#what-you-built}

Một framework tuần tự hóa tối giản nhưng thực tế:

- Các giao thức `Serialize` / `Deserialize` cho một bộ đệm byte cụ thể.
- Triển khai cho kiểu nguyên thủy, bộ (tuple), `List<T>`, và bản ghi người dùng, cùng cách `@derive(Serialize)` tích hợp nhắm tới `core.base.serde.Serialize`.
- `Serde` như một giao thức đánh dấu mở rộng cả hai.
- Kiểu liên kết (`Parser.Output`).
- Chuyên biệt hóa cho `List<Byte>`.

Và trên chặng đường đó, bạn đã thấy:

- Định nghĩa và triển khai giao thức.
- Tham số tổng quát bị ràng buộc bởi giao thức.
- Mở rộng giao thức bằng `extends`.
- Lời gọi giao thức đệ quy (`Text` gọi triển khai của `Int`).
- Cơ chế dẫn xuất qua `@derive(...)`.

## Đọc tiếp những gì {#what-to-read-next}

- **[language/protocols](/vi/docs/language/protocols)** — GAT, ràng buộc
  phủ định, chuyên biệt hóa, tính nhất quán (coherence).
- **[language/generics](/vi/docs/language/generics)** — tham số kiểu,
  ràng buộc, HKT.
- **[cookbook/write-a-derive](/vi/docs/cookbook/write-a-derive)** — cách
  tự viết macro `@derive(...)` của bạn.
- **[language/metaprogramming](/vi/docs/language/meta/overview)** —
  nền tảng `meta fn` / `quote` của derive.
- **[`stdlib/base`](/vi/docs/stdlib/base)** — các giao thức mà thư viện
  chuẩn cung cấp (Eq, Ord, Hash, Clone, Display, Debug, Default, v.v.).
