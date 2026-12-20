/// Regular expressions: from text to a tree.
///
/// The parser is "recursive descent": one function per precedence level, each calling the next tighter one.
///   union  = concat, then maybe | and another union      (loosest)
///   concat = repeat, then maybe another concat           (symbols side by side)
///   repeat = atom, then any number of * + ?              (tightest)
///   atom   = symbol, ε, ∅, or ( union )
/// Each function takes the characters still to read and returns the tree it built plus what is left.
module Noxyn.Theory.Regex

type Regex =
    | Empty // ∅ matches nothing at all
    | Epsilon // ε matches only the empty string
    | Symbol of char
    | Union of Regex * Regex
    | Concat of Regex * Regex
    | Star of Regex
    // + and ? keep their own cases: rewriting a+ as aa* doubles the tree, so a++++... would explode.
    | Plus of Regex
    | Optional of Regex

/// Position counts from 1, so it matches what a person sees.
type SyntaxError = { Position: int; Message: string }

let private operators = set "|*+?()ε∅"

/// The symbols a regex uses, sorted and without repeats.
let alphabet (text: string) : char list =
    text
    |> Seq.filter (fun c -> not (operators.Contains c || System.Char.IsWhiteSpace c))
    |> Seq.distinct
    |> Seq.sort
    |> List.ofSeq

/// Marks the end of the text. Spaces the user types are skipped, so it cannot clash with one.
[<Literal>]
let private End = ' '

let private fail position message = Error { Position = position; Message = message }

let rec private parseUnion chars =
    match parseConcat chars with
    | Ok(left, ('|', _) :: rest) -> parseUnion rest |> Result.map (fun (right, rest) -> Union(left, right), rest)
    | result -> result

and private parseConcat chars =
    match parseAtom chars |> Result.map parseRepeat with
    | Ok(left, ((next, _) :: _ as rest)) when next <> '|' && next <> ')' && next <> End ->
        parseConcat rest |> Result.map (fun (right, rest) -> Concat(left, right), rest)
    | result -> result

and private parseRepeat (inner, chars) =
    match chars with
    | ('*', _) :: rest -> parseRepeat (Star inner, rest)
    | ('+', _) :: rest -> parseRepeat (Plus inner, rest)
    | ('?', _) :: rest -> parseRepeat (Optional inner, rest)
    | _ -> inner, chars

and private parseAtom chars =
    match chars with
    | ('(', opened) :: rest ->
        match parseUnion rest with
        | Ok(inner, (')', _) :: rest) -> Ok(inner, rest)
        | Ok _ -> fail opened "This ( is never closed."
        | error -> error
    | ('ε', _) :: rest -> Ok(Epsilon, rest)
    | ('∅', _) :: rest -> Ok(Empty, rest)
    | (('*' | '+' | '?') as c, position) :: _ -> fail position $"{c} needs something before it to repeat."
    | (('|' | ')' | End), position) :: _ -> fail position "Expected a symbol here. Use ε for the empty string."
    | (c, position) :: _ when System.Char.IsControl c || System.Char.IsSurrogate c ->
        fail position "This character cannot be used as a symbol."
    | (c, _) :: rest -> Ok(Symbol c, rest)
    | [] -> fail 1 "Expected a symbol here." // unreachable: the list always ends with End

let parse (text: string) : Result<Regex, SyntaxError> =
    let chars =
        [ for i, c in Seq.indexed text do
              if not (System.Char.IsWhiteSpace c) then
                  c, i + 1
          End, text.Length + 1 ]

    match parseUnion chars with
    | Ok(_, (')', position) :: _) -> fail position "This ) has no matching (."
    | Ok(regex, _) -> Ok regex
    | Error error -> Error error

/// Writes the tree back as text with every grouping spelled out, to show how precedence was read.
let rec show regex =
    match regex with
    | Empty -> "∅"
    | Epsilon -> "ε"
    | Symbol c -> string c
    | Union(left, right) -> $"({show left}|{show right})"
    | Concat(left, right) -> $"({show left}{show right})"
    | Star inner -> show inner + "*"
    | Plus inner -> show inner + "+"
    | Optional inner -> show inner + "?"
