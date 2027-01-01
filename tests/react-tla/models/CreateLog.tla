---- MODULE CreateLog ----
EXTENDS Naturals
CONSTANTS Cards, LogFromHook
VARIABLES state, watched, logged
vars == <<state, watched, logged>>
Init == state = [c \in Cards |-> "idle"] /\ watched = 0 /\ logged = {}
Submit(c) == /\ state[c] = "idle" /\ state' = [state EXCEPT ![c] = "pending"]
             /\ watched' = c /\ UNCHANGED logged
Succeed(c) == /\ state[c] = "pending" /\ state' = [state EXCEPT ![c] = "ok"]
              /\ logged' = (IF LogFromHook /\ watched # c THEN logged ELSE logged \cup {c})
              /\ watched' = (IF watched = c THEN 0 ELSE watched)
Next == \E c \in Cards : Submit(c) \/ Succeed(c)
Spec == Init /\ [][Next]_vars
EveryCardLogged == logged = {c \in Cards : state[c] = "ok"}
NeverTwo == ~(\E a, b \in Cards : a # b /\ state[a] = "ok" /\ state[b] = "ok")
====
