/// Regular expressions as typed by the user.
module Noxyn.Theory.Regex

let private operators = set "|*+?()ε∅"

/// The symbols a regex uses, sorted and without repeats.
let alphabet (text: string) : char list =
    text
    |> Seq.filter (fun c -> not (operators.Contains c || System.Char.IsWhiteSpace c))
    |> Seq.distinct
    |> Seq.sort
    |> List.ofSeq
