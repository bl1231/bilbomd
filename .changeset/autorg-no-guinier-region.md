---
'@bilbomd/backend': patch
'@bilbomd/worker': patch
'@bilbomd/ui': patch
---

Explain when SAXS data have no usable Guinier region instead of suggesting an Rg range of 10–10 Å. The Classic and SANS forms now show why the Rg estimate failed and let users enter Rg, Rg Min and Rg Max themselves. Auto, AlphaFold, OpenFold and BioEmu submissions (and API Classic submissions without an Rg range) are refused with the same explanation instead of running with the fallback range.
