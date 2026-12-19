/// Context-free grammars, Chomsky normal form (CNF) and the CYK parser.
///
/// CNF allows only A -> B C, A -> a, and S -> ε for the start symbol. Any grammar converts in five steps:
///   START  if the start appears on a right side, add a new start symbol S0 -> S.
///   DEL    remove A -> ε: for every rule, add copies that leave out nullable symbols.
///   UNIT   remove A -> B: give A every non-unit rule of each B it reaches by unit rules.
///   TERM   in rules of two or more symbols, replace each terminal a by a new <a> with <a> -> a.
///   BIN    split A -> X1 X2 ... Xn into a chain of two-symbol rules.
/// CYK then fills a table bottom-up: the cell for a substring holds every nonterminal that derives it.
/// A substring of length 1 comes from A -> a; a longer one from A -> B C over every split point.
module Noxyn.Theory.Grammar

open System

/// A rule is a left nonterminal and its right side; [] is ε. Symbols are strings, because CNF adds
/// names like S0 and <a>.
type Grammar =
    { Start: string
      Rules: (string * string list) list }

type Step = { Name: string; Grammar: Grammar }

type Tree = { Symbol: string; Children: Tree list }

/// Table[length - 1][i] holds the nonterminals that derive the substring of that length starting at i.
type CykResult =
    { Table: string list list list
      Tree: Tree option }

[<Literal>]
let MaxProductions = 30

[<Literal>]
let MaxInput = 30

[<Literal>]
let MaxCnfRules = 500

[<Literal>]
let MaxGrammarLength = 2000

let nonterminals (g: Grammar) = g.Rules |> List.map fst |> List.distinct
let isNonterminal (g: Grammar) symbol = g.Rules |> List.exists (fun (left, _) -> left = symbol)

/// Capitals (with digits or primes after them) are nonterminals; any other character is a terminal.
let private tokens (text: string) =
    let rec read i found =
        if i >= text.Length then
            List.rev found
        elif Char.IsWhiteSpace text[i] then
            read (i + 1) found
        elif Char.IsUpper text[i] then
            let mutable j = i + 1

            while j < text.Length && (Char.IsDigit text[j] || text[j] = '\'') do
                j <- j + 1

            read j (text.Substring(i, j - i) :: found)
        else
            read (i + 1) (string text[i] :: found)

    read 0 []

/// One rule per line, like "S -> aSb | ε". The first left side is the start symbol.
let parse (text: string) : Result<Grammar, string> =
    let lines =
        if text.Length > MaxGrammarLength then [] else
        text.Split '\n'
        |> Array.toList
        |> List.indexed
        |> List.filter (fun (_, line) -> line.Trim() <> "")

    let readLine (index, line: string) =
        let fail message = Error $"Line {index + 1}: {message}"

        match line.Replace("→", "->").Split("->") with
        | [| left; right |] ->
            match tokens left with
            | [ name ] when Char.IsUpper name[0] ->
                let alternatives = right.Split '|' |> Array.toList |> List.map (fun a -> a.Trim())

                if alternatives |> List.exists ((=) "") then
                    fail "write ε for the empty string."
                else
                    Ok(index, alternatives |> List.map (fun a -> name, tokens a |> List.filter ((<>) "ε")))
            | _ -> fail "write it as S -> a | b, with one capital letter on the left."
        | _ -> fail "write it as S -> a | b, with one capital letter on the left."

    let read = lines |> List.map readLine

    match read |> List.tryPick (function Error e -> Some e | Ok _ -> None) with
    | _ when text.Length > MaxGrammarLength -> Error $"Use {MaxGrammarLength} characters or fewer."
    | Some error -> Error error
    | None when lines.IsEmpty -> Error "Enter at least one rule, like S -> aSb | ε."
    | None ->
        let numbered = read |> List.choose Result.toOption
        let rules = numbered |> List.collect snd

        let defined = rules |> List.map fst |> set

        let undefined =
            numbered
            |> List.tryPick (fun (index, alternatives) ->
                alternatives
                |> List.collect snd
                |> List.tryFind (fun s -> Char.IsUpper s[0] && not (defined.Contains s))
                |> Option.map (fun s -> $"Line {index + 1}: {s} has no rules."))

        match undefined with
        | Some error -> Error error
        | None when rules.Length > MaxProductions -> Error $"Use {MaxProductions} productions or fewer."
        | None ->
            Ok
                { Start = fst rules.Head
                  Rules = List.distinct rules }

/// A name not used yet: the base itself, or the base with a number after it.
let private fresh (used: Set<string>) (base': string) =
    if not (used.Contains base') then
        base'
    else
        Seq.initInfinite (fun i -> $"{base'}{i + 1}") |> Seq.find (used.Contains >> not)

let private start (g: Grammar) =
    if g.Rules |> List.exists (fun (_, right) -> List.contains g.Start right) then
        let s0 = fresh (set (nonterminals g)) (g.Start + "0")
        { Start = s0; Rules = (s0, [ g.Start ]) :: g.Rules }
    else
        g

let private nullable (g: Grammar) =
    let rec grow found =
        let next =
            g.Rules
            |> List.filter (fun (_, right) -> right |> List.forall (fun s -> Set.contains s found))
            |> List.map fst
            |> set
            |> Set.union found

        if next = found then found else grow next

    grow Set.empty

let private tooMany = $"The Chomsky normal form would need more than {MaxCnfRules} rules."

let private delete (g: Grammar) =
    let canVanish = nullable g

    // Every way to keep or drop each nullable symbol.
    let rec variants right =
        match right with
        | [] -> [ [] ]
        | s :: rest ->
            let tails = variants rest
            let kept = tails |> List.map (fun t -> s :: t)
            if canVanish.Contains s then kept @ tails else kept

    // A rule with n nullable symbols has 2^n versions. Count them first: building 2^25 lists would hang.
    let count =
        g.Rules
        |> List.sumBy (fun (_, right) -> 2.0 ** float (right |> List.filter canVanish.Contains |> List.length))

    if count > float MaxCnfRules then
        Error tooMany
    else
        let rules =
            g.Rules
            |> List.collect (fun (left, right) -> variants right |> List.map (fun r -> left, r))
            |> List.filter (fun (left, right) -> not right.IsEmpty || left = g.Start)
            |> List.distinct

        Ok { g with Rules = rules }

let private removeUnits (g: Grammar) =
    let isUnit (_, right) =
        match right with
        | [ s ] -> isNonterminal g s
        | _ -> false

    let rec reach found =
        let next =
            g.Rules
            |> List.filter (fun (left, _) -> Set.contains left found)
            |> List.filter isUnit
            |> List.map (snd >> List.head)
            |> set
            |> Set.union found

        if next = found then found else reach next

    let rules =
        nonterminals g
        |> List.collect (fun a ->
            let reached = reach (set [ a ])

            g.Rules
            |> List.filter (fun rule -> reached.Contains(fst rule) && not (isUnit rule))
            |> List.map (fun (_, right) -> a, right))
        |> List.distinct

    { g with Rules = rules }

let private terminals (g: Grammar) =
    let named =
        g.Rules
        |> List.collect (fun (_, right) -> if right.Length >= 2 then right else [])
        |> List.filter (isNonterminal g >> not)
        |> List.distinct

    let used = set (nonterminals g)
    let nameOf = named |> List.map (fun t -> t, fresh used $"<{t}>") |> Map.ofList
    let swap s = Map.tryFind s nameOf |> Option.defaultValue s

    let rules =
        g.Rules
        |> List.map (fun (left, right) -> left, (if right.Length >= 2 then List.map swap right else right))

    { g with Rules = rules @ (named |> List.map (fun t -> nameOf[t], [ t ])) }

let private binarize (g: Grammar) =
    let mutable used = set (nonterminals g)

    let split (left, right: string list) =
        if right.Length <= 2 then
            [ left, right ]
        else
            // A -> X1 X2 X3 becomes A -> X1 A1 and A1 -> X2 X3.
            let names =
                [ for _ in 1 .. right.Length - 2 do
                      let name = fresh used (left + "1")
                      used <- used.Add name
                      name ]

            let heads = left :: names

            [ for i in 0 .. right.Length - 3 -> heads[i], [ right[i]; names[i] ] ]
            @ [ List.last heads, [ right[right.Length - 2]; right[right.Length - 1] ] ]

    { g with Rules = g.Rules |> List.collect split }

/// Every intermediate grammar, from the original to CNF.
let toCnf (g: Grammar) : Result<Step list, string> =
    let stages =
        [ "START", start >> Ok
          "DEL", delete
          "UNIT", removeUnits >> Ok
          "TERM", terminals >> Ok
          "BIN", binarize >> Ok ]

    (Ok [ { Name = "Original"; Grammar = g } ], stages)
    ||> List.fold (fun found (name, convert) ->
        match found with
        | Error e -> Error e
        | Ok steps ->
            match convert (List.last steps).Grammar with
            | Error e -> Error e
            | Ok next when next.Rules.Length > MaxCnfRules -> Error tooMany
            | Ok next -> Ok(steps @ [ { Name = name; Grammar = next } ]))

/// Runs CYK on a CNF grammar and returns the table and, when the input is accepted, one parse tree.
let cyk (g: Grammar) (input: string) : CykResult =
    let n = input.Length
    let order = nonterminals g
    let sorted (found: Set<string>) = order |> List.filter found.Contains

    // How each nonterminal first got into a cell: a terminal, or a split point and two nonterminals.
    let back = Collections.Generic.Dictionary<int * int * string, (int * string * string) option>()
    let cells = Array2D.create (max n 1) (max n 1) Set.empty

    for i in 0 .. n - 1 do
        for (left, right) in g.Rules do
            if right = [ string input[i] ] && not (back.ContainsKey(0, i, left)) then
                back[(0, i, left)] <- None
                cells[0, i] <- cells[0, i].Add left

    for length in 2..n do
        for i in 0 .. n - length do
            for k in 1 .. length - 1 do
                for (left, right) in g.Rules do
                    match right with
                    | [ b; c ] when cells[k - 1, i].Contains b && cells[length - k - 1, i + k].Contains c ->
                        if not (back.ContainsKey(length - 1, i, left)) then
                            back[(length - 1, i, left)] <- Some(k, b, c)
                            cells[length - 1, i] <- cells[length - 1, i].Add left
                    | _ -> ()

    let rec build row i symbol =
        match back[(row, i, symbol)] with
        | None ->
            { Symbol = symbol
              Children = [ { Symbol = string input[i]; Children = [] } ] }
        | Some(k, b, c) ->
            { Symbol = symbol
              Children = [ build (k - 1) i b; build (row - k) (i + k) c ] }

    let tree =
        if n = 0 then
            if List.contains (g.Start, []) g.Rules then
                Some
                    { Symbol = g.Start
                      Children = [ { Symbol = "ε"; Children = [] } ] }
            else
                None
        elif cells[n - 1, 0].Contains g.Start then
            Some(build (n - 1) 0 g.Start)
        else
            None

    { Table = [ for row in 0 .. n - 1 -> [ for i in 0 .. n - row - 1 -> sorted cells[row, i] ] ]
      Tree = tree }
