---- MODULE Placeholder ----
EXTENDS Naturals, Sequences, FiniteSets
CONSTANTS Items, UniqueTempIds
VARIABLES rows, state
vars == <<rows, state>>
Life == INSTANCE LifetimeEnvironment
TempId(n) == IF UniqueTempIds THEN 100 + n ELSE 100
Init == rows = <<>> /\ state = [n \in Items |-> "idle"]
Add(n) == /\ state[n] = "idle" /\ state' = [state EXCEPT ![n] = "pending"]
          /\ rows' = Append(rows, [id |-> TempId(n), label |-> n])
Succeed(n) == /\ state[n] = "pending" /\ state' = [state EXCEPT ![n] = "ok"]
              /\ rows' = [i \in DOMAIN rows |->
                   IF rows[i].id = TempId(n) THEN [id |-> n, label |-> n] ELSE rows[i]]
Next == \E n \in Items : Add(n) \/ Succeed(n)
Spec == Init /\ [][Next]_vars
ReactRow(i) == Life!Child(Life!Key(rows[i].id), "direct", i)
KeysAccepted == Life!History(<<Life!Frame("checklist", "items", FALSE, [i \in DOMAIN rows |-> ReactRow(i)])>>)
Saved == {n \in Items : state[n] = "ok"}
EveryItemOnce == (\A n \in Items : state[n] = "ok") =>
  /\ Len(rows) = Cardinality(Saved) /\ {rows[i].label : i \in DOMAIN rows} = Saved
NeverAllSaved == \E n \in Items : state[n] # "ok"
====
