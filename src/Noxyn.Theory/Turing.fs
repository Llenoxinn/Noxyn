/// A deterministic, single tape Turing machine.
///
/// The machine is a table of rules "state, read -> next state, write, move". Each step looks up the rule for the
/// current state and the symbol under the head, writes, moves the head one cell left, right or not at all (L, R, S),
/// and goes to the next state. The tape is endless in both directions and holds blanks (written _) outside the input.
/// The first rule's state is the start state. The run stops when:
///   the machine is in the accept state          -> Accepted
///   the machine is in the reject state          -> Rejected
///   no rule matches the state and symbol        -> Rejected (the machine is stuck)
///   it has taken MaxSteps steps and not stopped -> StepLimit (we cannot tell if it would ever halt)
/// Only the first MaxTrace configurations are kept; Steps still counts every step.
module Noxyn.Theory.Turing

open System
open System.Collections.Generic

type Move =
    | Left
    | Right
    | Stay

type Rule =
    { State: string
      Read: char
      Next: string
      Write: char
      Move: Move }

type Machine =
    { Start: string
      Accept: string
      Reject: string
      Rules: Rule list }

/// The tape shown from its first non-blank cell (or the head, if that is further left) to its last one; Head is
/// an index into Tape.
type Config = { State: string; Tape: string; Head: int }

type Status =
    | Accepted
    | Rejected
    | StepLimit

type RunResult =
    { Status: Status
      /// Why a Rejected run stopped: the reject state, or no rule for the state and symbol.
      Reason: string
      Steps: int
      Trace: Config list
      Final: Config }

[<Literal>]
let MaxSteps = 10000

[<Literal>]
let MaxRules = 100

[<Literal>]
let MaxInput = 100

[<Literal>]
let MaxRulesText = 5000

[<Literal>]
let MaxTrace = 500

[<Literal>]
let Blank = '_'

let private isName (text: string) =
    text <> "" && text |> Seq.forall (fun c -> Char.IsLetterOrDigit c)

let private moveOf (text: string) =
    match text.ToUpperInvariant() with
    | "L" -> Some Left
    | "R" -> Some Right
    | "S" -> Some Stay
    | _ -> None

/// One rule per line, like "q0, a -> q1, X, R". Move is L, R or S, and _ is the blank. Blank lines are skipped.
let parse (text: string) (accept: string) (reject: string) : Result<Machine, string> =
    let accept, reject = accept.Trim(), reject.Trim()

    let lines =
        text.Split '\n'
        |> Array.toList
        |> List.indexed
        |> List.filter (fun (_, line) -> line.Trim() <> "")

    let readLine (index, line: string) =
        let fail message = Error $"Line {index + 1}: {message}"
        let symbol (s: string) = if s.Trim().Length = 1 then Some (s.Trim()[0]) else None

        match line.Replace("→", "->").Split("->") with
        | [| left; right |] ->
            let l = left.Split(',') |> Array.map (fun s -> s.Trim())
            let r = right.Split(',') |> Array.map (fun s -> s.Trim())

            if l.Length <> 2 || r.Length <> 3 then
                fail "write it as q0, a -> q1, X, R (state, read -> next state, write, move)."
            elif not (isName l[0]) || not (isName r[0]) then
                fail "state names use letters and digits only."
            else
                match symbol l[1], symbol r[1], moveOf r[2] with
                | Some read, Some write, Some move ->
                    Ok { State = l[0]; Read = read; Next = r[0]; Write = write; Move = move }
                | None, _, _ -> fail "the symbol to read must be one character (use _ for blank)."
                | _, None, _ -> fail "the symbol to write must be one character (use _ for blank)."
                | _ -> fail "the move must be L, R or S."
        | _ -> fail "write it as q0, a -> q1, X, R (state, read -> next state, write, move)."

    if text.Length > MaxRulesText then
        Error $"Use {MaxRulesText} characters or fewer in the rules."
    elif lines.IsEmpty then
        Error "Enter at least one rule, like q0, a -> q1, X, R."
    elif lines.Length > MaxRules then
        Error $"Use {MaxRules} rules or fewer."
    elif not (isName accept) then
        Error "Name the accept state with letters and digits only."
    elif not (isName reject) then
        Error "Name the reject state with letters and digits only."
    elif accept = reject then
        Error "The accept and reject states must differ."
    else
        let rec collect remaining (found: Rule list) =
            match remaining with
            | [] -> Ok(List.rev found)
            | ((index, _) as line) :: rest ->
                match readLine line with
                | Error e -> Error e
                | Ok rule when found |> List.exists (fun f -> f.State = rule.State && f.Read = rule.Read) ->
                    Error $"Line {index + 1}: {rule.State} already has a rule for {rule.Read}; the machine must be deterministic."
                | Ok rule -> collect rest (rule :: found)

        collect lines []
        |> Result.map (fun rules ->
            { Start = rules.Head.State
              Accept = accept
              Reject = reject
              Rules = rules })

/// Runs the machine on the input. The input may not contain spaces, commas or the blank symbol.
let run (machine: Machine) (input: string) : Result<RunResult, string> =
    if input.Length > MaxInput then
        Error $"Use {MaxInput} characters or fewer."
    elif input.Contains ',' then
        Error "The input cannot contain a comma: rules are split on commas."
    elif input |> Seq.exists (fun c -> Char.IsWhiteSpace c || c = Blank) then
        Error "The input cannot contain spaces or the blank symbol _."
    else
        let rules = machine.Rules |> List.map (fun r -> (r.State, r.Read), r) |> dict
        let tape = List<char>(if input = "" then [ Blank ] else Seq.toList input)
        let mutable head = 0
        let mutable state = machine.Start
        let mutable steps = 0
        let trace = List<Config>()

        let snapshot () =
            let used = [ for i in 0 .. tape.Count - 1 do if tape[i] <> Blank then i ]
            let lo = min head (if used.IsEmpty then head else used.Head)
            let hi = max head (if used.IsEmpty then head else List.last used)
            { State = state; Tape = String(tape.GetRange(lo, hi - lo + 1).ToArray()); Head = head - lo }

        let record () = if trace.Count < MaxTrace then trace.Add(snapshot ())
        record ()

        let mutable status = None
        let mutable reason = ""

        while status.IsNone do
            if state = machine.Accept then
                status <- Some Accepted
            elif state = machine.Reject then
                status <- Some Rejected
                reason <- $"reached the reject state {machine.Reject}"
            elif steps >= MaxSteps then
                status <- Some StepLimit
            else
                match rules.TryGetValue((state, tape[head])) with
                | false, _ ->
                    status <- Some Rejected
                    reason <- $"no rule for state {state} reading {tape[head]}"
                | true, rule ->
                    tape[head] <- rule.Write
                    state <- rule.Next
                    steps <- steps + 1

                    match rule.Move with
                    | Left ->
                        if head = 0 then tape.Insert(0, Blank) else head <- head - 1
                    | Right ->
                        head <- head + 1
                        if head = tape.Count then tape.Add Blank
                    | Stay -> ()

                    record ()

        Ok
            { Status = status.Value
              Reason = reason
              Steps = steps
              Trace = List.ofSeq trace
              Final = snapshot () }
