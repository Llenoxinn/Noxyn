module Noxyn.Theory.Tests.FloatTests

open Xunit
open Noxyn.Theory.Float

let private ok result =
    match result with
    | Ok value -> value
    | Error error -> failwith $"{error}"

let private single text = ok (fromDecimal text) |> fst
let private double text = ok (fromDecimal text) |> snd

[<Fact>]
let ``-6.25 as a single is C0C80000`` () =
    let f = single "-6.25"
    Assert.Equal("C0C80000", hex f)
    Assert.Equal(1, f.Sign)
    Assert.Equal("10000001", exponentBits f)
    Assert.Equal("10010000000000000000000", fractionBits f)
    Assert.Equal(2, unbiased f)
    Assert.Equal(Normal, f.Kind)
    Assert.Equal("-6.25", exact f)

[<Fact>]
let ``0.1 rounds to 3DCCCCCD and shows the exact stored value`` () =
    let f = single "0.1"
    Assert.Equal("3DCCCCCD", hex f)
    Assert.Equal("0.100000001490116119384765625", exact f)
    Assert.Equal("3FB999999999999A", hex (double "0.1"))

[<Fact>]
let ``signed zero keeps its sign`` () =
    let f = single "-0"
    Assert.Equal("80000000", hex f)
    Assert.Equal(Zero, f.Kind)
    Assert.Equal("-0", exact f)

[<Fact>]
let ``the smallest subnormal single is exact`` () =
    let f = single "1.401298464324817E-45"
    Assert.Equal("00000001", hex f)
    Assert.Equal(Subnormal, f.Kind)
    Assert.Equal(-126, unbiased f)
    Assert.StartsWith("0.000000000000000000000000000000000000000000001401298464324817070923729583289916", exact f)

[<Theory>]
[<InlineData("1e39", "7F800000", "Infinity")>]
[<InlineData("-Infinity", "FF800000", "-Infinity")>]
let ``overflow and infinity`` (text: string, expectedHex: string, expectedExact: string) =
    let f = single text
    Assert.Equal(expectedHex, hex f)
    Assert.Equal(Infinity, f.Kind)
    Assert.Equal(expectedExact, exact f)

[<Fact>]
let ``NaN is recognised`` () =
    let f = single "NaN"
    Assert.Equal(NaN, f.Kind)
    Assert.Equal("NaN", exact f)

[<Fact>]
let ``hex reads back to the same float`` () =
    let f = ok (fromHex "0xc0c8 0000")
    Assert.Equal(Single, f.Format)
    Assert.Equal("-6.25", exact f)
    Assert.Equal(Double, (ok (fromHex "3FB999999999999A")).Format)

[<Theory>]
[<InlineData("", "Enter a number, like -6.25 or 1e-3.")>]
[<InlineData("abc", "abc is not a number.")>]
let ``fromDecimal rejects bad input`` (text: string, message: string) =
    match fromDecimal text with
    | Error error -> Assert.Equal(message, error)
    | Ok _ -> failwith "expected an error"

[<Theory>]
[<InlineData("C0C8", "Enter 8 hex digits for a single or 16 for a double.")>]
[<InlineData("C0C8000G", "Use only the hex digits 0-9 and A-F.")>]
let ``fromHex rejects bad input`` (text: string, message: string) =
    match fromHex text with
    | Error error -> Assert.Equal(message, error)
    | Ok _ -> failwith "expected an error"
