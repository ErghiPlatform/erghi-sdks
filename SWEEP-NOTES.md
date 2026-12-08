# SDK sweep notes (uncommitted working file)

DONE (committed on fix/sdk-sweep-2026-12-08)
- python 2.5.0, dotnet 3.5.0, javascript 2.5.0, flutter 1.4.0: SDK-01/04/05/09/11 + changelogs, READMEs
- release-npm.yml @erghi-ai (SDK-10); publish-*.yml labelled as CI, not renamed (SDK-12)
- PARITY.md regenerated; generator has scope section + Swift 2.0.0 pending; swift.json synced (SDK-06/07/08)
- widget WDG-01 apiUrl default (committed, tests not yet run)

LEFT
- widget: run jest + build; WDG-02 (CSAT), WDG-04 (a11y), WDG-05 (linkify), WDG-06 (mobile), ADM-06 (agent display name on bubble); bump 1.8.0 + CHANGELOG
- senderId optional in widget, JS, Python, .NET, Flutter
- live smoke Python/.NET/Flutter at localhost:5080
- final test runs + parity --check, handback
