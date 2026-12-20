/// IEEE 754 floating point. A float is three bit fields: a sign bit, a biased exponent and a fraction.
///   single: 1 + 8 + 23 bits, bias 127.   double: 1 + 11 + 52 bits, bias 1023.
/// A normal number is (-1)^sign * 1.fraction * 2^(exponent - bias). An exponent of all zeros means zero
/// or a subnormal (0.fraction * 2^(1 - bias)); all ones means infinity (fraction 0) or NaN.
/// The exact stored value is a whole number m times 2^e. When e is negative, m * 2^e = m * 5^-e / 10^-e,
/// so it always has a finite decimal expansion, which is what "0.1 is not really 0.1" means.
module Noxyn.Theory.Float

open System
open System.Globalization
open System.Numerics

type Format =
    | Single
    | Double

type Kind =
    | Zero
    | Subnormal
    | Normal
    | Infinity
    | NaN

type Inspection =
    { Format: Format
      Bits: uint64
      Sign: int
      /// The stored (biased) exponent field.
      Exponent: int
      Fraction: uint64
      Kind: Kind }

let exponentWidth format = if format = Single then 8 else 11
let fractionWidth format = if format = Single then 23 else 52
let bias format = if format = Single then 127 else 1023

let private inspect format (bits: uint64) =
    let e = exponentWidth format
    let f = fractionWidth format
    let exponent = int ((bits >>> f) &&& ((1UL <<< e) - 1UL))
    let fraction = bits &&& ((1UL <<< f) - 1UL)
    let allOnes = (1 <<< e) - 1

    let kind =
        match exponent, fraction with
        | 0, 0UL -> Zero
        | 0, _ -> Subnormal
        | x, 0UL when x = allOnes -> Infinity
        | x, _ when x = allOnes -> NaN
        | _ -> Normal

    { Format = format
      Bits = bits
      Sign = int (bits >>> (e + f))
      Exponent = exponent
      Fraction = fraction
      Kind = kind }

let private binary width (value: uint64) =
    Convert.ToString(int64 value, 2).PadLeft(width, '0')

let hex f =
    let digits = if f.Format = Single then 8 else 16
    f.Bits.ToString("X" + string digits)

let exponentBits f = binary (exponentWidth f.Format) (uint64 f.Exponent)
let fractionBits f = binary (fractionWidth f.Format) f.Fraction

/// The power of two the significand is scaled by. Subnormals use 1 - bias, like the smallest normal.
let unbiased f =
    if f.Kind = Subnormal || f.Kind = Zero then 1 - bias f.Format else f.Exponent - bias f.Format

/// The stored value written out in full, with no rounding.
let exact f =
    let sign = if f.Sign = 1 then "-" else ""

    match f.Kind with
    | NaN -> "NaN"
    | Infinity -> sign + "Infinity"
    | Zero -> sign + "0"
    | Subnormal
    | Normal ->
        let hidden = if f.Kind = Normal then 1UL <<< fractionWidth f.Format else 0UL
        let m = BigInteger(hidden + f.Fraction)
        let power = unbiased f - fractionWidth f.Format

        if power >= 0 then
            sign + (m * BigInteger.Pow(2I, power)).ToString()
        else
            let places = -power
            let digits = (m * BigInteger.Pow(5I, places)).ToString().PadLeft(places + 1, '0')
            let whole = digits.Substring(0, digits.Length - places)
            let part = digits.Substring(digits.Length - places).TrimEnd '0'
            sign + (if part = "" then whole else whole + "." + part)

/// Parses a decimal (or Infinity / NaN) and rounds it to the nearest single and double.
let fromDecimal (text: string) : Result<Inspection * Inspection, string> =
    let text = text.Trim()

    if text = "" then
        Error "Enter a number, like -6.25 or 1e-3."
    else
        // Each format parses the text itself, so a single is not rounded twice through a double.
        match
            System.Single.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture),
            System.Double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture)
        with
        | (true, s), (true, d) ->
            Ok(
                inspect Single (uint64 (uint32 (BitConverter.SingleToInt32Bits s))),
                inspect Double (uint64 (BitConverter.DoubleToInt64Bits d))
            )
        | _ -> Error $"{text} is not a number."

/// Reads 8 hex digits as a single or 16 as a double. A 0x prefix and spaces are ignored.
let fromHex (text: string) : Result<Inspection, string> =
    let digits = text.Trim().Replace(" ", "")

    let digits =
        if digits.StartsWith("0x", StringComparison.OrdinalIgnoreCase) then digits.Substring 2 else digits

    if not (digits |> Seq.forall Uri.IsHexDigit) then
        Error "Use only the hex digits 0-9 and A-F."
    else
        match digits.Length with
        | 8 -> Ok(inspect Single (UInt64.Parse(digits, NumberStyles.HexNumber)))
        | 16 -> Ok(inspect Double (UInt64.Parse(digits, NumberStyles.HexNumber)))
        | _ -> Error "Enter 8 hex digits for a single or 16 for a double."
