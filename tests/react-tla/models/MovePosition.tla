---- MODULE MovePosition ----
EXTENDS Naturals
CONSTANTS HomeSize, OtherSize, ReadsIndex, FollowsList
VARIABLES open, index, cached, list, pos, touched
vars == <<open, index, cached, list, pos, touched>>
Offers(l) == IF l = "home" THEN HomeSize ELSE OtherSize + 1
Init == /\ index \in 0..(HomeSize-1) /\ cached = index
        /\ open = FALSE /\ list = "home" /\ pos = 0 /\ touched = FALSE
Drag(i) == /\ ~open /\ i # index /\ index' = i /\ cached' = (IF ReadsIndex THEN i ELSE cached)
           /\ UNCHANGED <<open, list, pos, touched>>
Open == ~open /\ open' = TRUE /\ pos' = cached + 1 /\ UNCHANGED <<index, cached, list, touched>>
Choose(l) == /\ open /\ l # list /\ list' = l /\ touched' = TRUE
             /\ pos' = (IF FollowsList THEN (IF l = "home" THEN cached + 1 ELSE 1) ELSE pos)
             /\ UNCHANGED <<open, index, cached>>
Next == Open \/ (\E i \in 0..(HomeSize-1) : Drag(i)) \/ (\E l \in {"home","other"} : Choose(l))
Spec == Init /\ [][Next]_vars
OffersSelected == open => pos \in 1..Offers(list)
OpensAtCurrent == (open /\ ~touched) => pos = index + 1
NeverOther == list # "other"
====
