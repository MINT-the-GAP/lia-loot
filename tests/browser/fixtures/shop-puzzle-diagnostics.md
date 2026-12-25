<!--
author: Lia Loot Test
version: 1.0.0
language: de
import: ../../../README.md
-->

# Shop-Puzzlediagnosen

@Ressourcen(5, 2)

@lootif(Puzzletor: rot; spawn)
@Shop(puzzleteil-rot-1=1gold)
@Endelootif

@Shop(puzzleteil-gelb-1=1energie; puzzleteil-braun-1=2gold+1diamant; puzzleteil-braun-2=4gold; puzzleteil-blau-1=1energie; puzzleteil-blau-1=1gold; futter-puzzleteil-gruen-1=1gold)

@Puzzletor(rot; [[1]])

@Puzzletor(gelb; [[1]])

@Puzzletor(braun; [[1;2]])

@Puzzletor(blau; [[1]])

@Puzzletor(gruen; [[1]])
