# Changelog – Developer Tools

**[Deutsch](#deutsch) · [English](#english)**

---

## Deutsch

### 1.0.2 – 14. Dezember 2026

Für Toast Flipper **1.0.3.1** und Mano-Loader **1.0.3**.

#### Spiel-Update
- **Angepasst an Toast Flipper 1.0.3.1** (das Spiel-Update vom Dezember ohne neue Versionsnummer): Die Spieldateien, die Developer Tools mitbringt (`i18n.js`, `ui/game-ui.js`, `community-levels.js`, `online-leaderboard.js`), enthalten jetzt die Änderungen des Updates, zum Beispiel Suche, Filter und Ersteller-Profile bei den Community Levels und den Challenge Run.
- Für Toast Flipper 1.0.3 passt diese Version nicht mehr.

#### Dev Level Builder
- **Playtest** verändert kein Story-Level mehr. Du spielst dein Level, das Level im Spiel bleibt das Original.
- **Speichern ohne Mod** („Jetzt nicht“ oder Esc) verändert ebenfalls kein Story-Level mehr. Das Level bleibt nur im Editor spielbar, der Editor zeigt dazu einen Hinweis.
- Ins Spiel kommt ein Level nur noch über eine Mod, die du beim Speichern wählst, und nur solange diese Mod an ist.
- Editor-Entwürfe, die frühere Versionen auf Story-Level gelegt haben (z. B. nach einem Playtest), werden beim Start entfernt und gesichert (`toast_toss_editor_levels_backup`). Story-Level, die dadurch kaputt waren, sind wieder spielbar.

#### Multiplayer-Menü
- Der Knopf **Community Levels** ist wieder da.
- Der **Dev Level Builder** hat einen eigenen Knopf neben **Level Builder**. Er sieht aus wie die Knöpfe des Spiels und ist auch da, wenn du aus einem Raum oder nach einer Fehlermeldung ins Menü zurückkommst.
- **Community Levels** steht darunter und ist so breit wie beide Builder-Knöpfe zusammen.

#### Level Builder (Community-Level-Editor)
- Bei einer **Boss-Arena** mit einem Boss, den du noch nicht geschafft hast, ist das **Schloss** neben dem Boss jetzt anklickbar und schaltet ihn frei, nur im Editor. Dein Spielfortschritt bleibt, wie er ist.

#### Community Levels
- Ist in Mano-Loader der Schalter **Community-Level offline** an, zeigen sie die echten Community-Level vom Server. Du kannst sie ansehen und spielen, dazu Ersteller-Profile. Zeiten, Likes, Melden, Veröffentlichen und Krümel-Belohnungen gibt es dabei nicht.
- Ohne den Schalter zeigen sie wie bisher deine lokal veröffentlichten Level. Das Suchfeld sucht dort nach Name oder Level-ID.
- Like, Melden und die Krümel-Hinweise sind ausgeblendet, weil sie offline nur Fehler geben würden.
- Der neue **Challenge Run** ist im Multiplayer-Menü da. Mano-Loader 1.0.3 lässt ihn offline lokal auf deinem PC laufen, wie die Community Levels: Leben, geschaffte Level, Aufnahmen und Highscores werden nicht an den Server gesendet. Die Level kommen mit dem Schalter **Community-Level offline** vom Server (die weltweite Bestenliste kannst du dann ansehen), sonst aus deinen lokal veröffentlichten Leveln.

#### Sonstiges
- Übersetzungen für alle neuen Texte.
- Neue Datei `LICENSE` mit den Lizenzbedingungen.
- Alle anderen Funktionen von Developer Tools bleiben wie bisher.

---

## English

### 1.0.2 – December 14, 2026

For Toast Flipper **1.0.3.1** and Mano-Loader **1.0.3**.

#### Game update
- **Updated for Toast Flipper 1.0.3.1** (the December game update without a new version number): the game files Developer Tools brings (`i18n.js`, `ui/game-ui.js`, `community-levels.js`, `online-leaderboard.js`) now contain the changes of the update, for example search, filters and creator profiles in Community Levels and the Challenge Run.
- This version no longer fits Toast Flipper 1.0.3.

#### Dev Level Builder
- **Playtest** no longer changes a story level. You play your level, the level in the game stays the original.
- **Save without a mod** ("Not now" or Esc) no longer changes a story level either. The level stays playable in the editor only, and the editor shows a hint about it.
- A level only comes into the game through a mod you pick when saving, and only while that mod is on.
- Editor drafts that earlier versions laid over story levels (e.g. after a playtest) are removed at start and kept as a backup (`toast_toss_editor_levels_backup`). Story levels that were broken by this are playable again.

#### Multiplayer menu
- The **Community Levels** button is back.
- The **Dev Level Builder** has its own button next to **Level Builder**. It looks like the game's buttons and is also there when you come back to the menu from a room or after an error.
- **Community Levels** sits below, as wide as both builder buttons together.

#### Level Builder (community level editor)
- In a **boss arena** with a boss you have not beaten yet, the **lock** next to the boss can now be clicked and unlocks it, only in the builder. Your game progress stays as it is.

#### Community Levels
- With the **Community levels offline** switch on in Mano-Loader, they show the real community levels from the server. You can look at them and play them, and view creator profiles. There are no times, likes, reports, publishing or crumb rewards.
- Without the switch they show your locally published levels as before. The search box there looks for a name or level ID.
- Like, Report and the crumb hints are hidden, as offline they would only give errors.
- The new **Challenge Run** is in the Multiplayer menu. Mano-Loader 1.0.3 runs it locally on your PC while offline, like the Community Levels: lives, beaten levels, recordings and highscores are not sent to the server. With the **Community levels offline** switch the levels come from the server (and the global leaderboard can be viewed), otherwise from your locally published levels.

#### Other
- Translations for all new texts.
- New `LICENSE` file with the license terms.
- All other features of Developer Tools stay as before.
