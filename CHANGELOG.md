# Changelog – Developer Tools

**[Deutsch](#deutsch) · [English](#english)**

---

## Deutsch

### 1.1.1 – 20. Dezember 2026

Für Toast Flipper **1.0.6** und Mano-Loader **1.0.5**.

- **Angepasst an Toast Flipper 1.0.5 und 1.0.6:** Die Spieldateien, die Developer Tools mitbringt (`community-levels.js`, `online-leaderboard.js`) enthalten jetzt die Änderungen beider Updates, zum Beispiel die neuen verdienten Titel, das neue Spielerprofil und den neuen Reiter **Toasters** in der Sammlung.
- **Sammlungs-Cheat für Toaster:** Auch im Reiter **Toasters** lässt sich jeder Toaster einzeln oder alle auf einmal freischalten und sperren. Der Standard-Toaster ist immer frei. Wird der angelegte Toaster gesperrt, kommt der Standard-Toaster wieder.
- **Wintergeschenk offline:** Im Shop gibt es offline das ganze Jahr die Geschenk-Karte des Winter-Events. Ein Geschenk kostet 1.000 Krümel aus dem Mod-Spielstand und wird mit der Animation des Spiels geöffnet. Drin ist zufällig eins der 5 Winter-Items, das du noch nicht hast. Hast du alle, ist die Karte ausgegraut. Das Spiel selbst verkauft seit 1.0.6 keine Geschenke für dich selbst mehr, Developer Tools bringt dafür eine eigene Karte mit. Online bleibt alles wie im Spiel.
- **Danksagung:** Developer Tools ändert die Danksagung (Special Thanks) nicht mehr und bringt `ui/game-ui.js` nicht mehr mit. Es gilt die Datei des Spiels.
- **Geister bei Community-Leveln:** Mit dem Schalter **Community-Level offline** von Mano-Loader lassen sich bei Community-Leveln jetzt wieder die Geister anderer Spieler laden (Geister-Knopf, Rennen und Zuschauen in der Bestenliste). Eigene Zeiten und Geister werden weiterhin nicht gesendet.
- **Titel offline:** Kaufen lassen sich nur noch die Titel, die das Spiel auch verkauft. Verdiente Titel lassen sich nicht kaufen.
- Für ältere Spielversionen passt diese Version nicht mehr.

### 1.1.0 – 18. Dezember 2026

Für Toast Flipper **1.0.4** und Mano-Loader **1.0.4**. Alle Änderungen seit 1.0.2.

#### Cheats, Menü-Knöpfe und Übersetzungen als Script
- Die Cheats (Krümel, Level, Super schwer, Sammlung), die Knöpfe **Mods** / **Texture Packs**, der Online-Hinweis im Hauptmenü und die Übersetzungen sind jetzt ein **Mod-Script** (`src\mod-scripts\developer-tools.js`).
- Das Script lädt nur Mano-Loader ins Spiel. Ins Originalspiel kopiert, gibt es diese Teile gar nicht.
- `ui/game-ui.js` ist jetzt die Datei des Spiels, nur die Danksagung (Special Thanks) mit den Moddern des Spiels ist geändert.
- `i18n.js` bringt Developer Tools nicht mehr mit. Andere Mods können sie jetzt ändern, ohne mit Developer Tools zusammenzustoßen.
- Die Übersetzungen gelten wie bisher auch im Mods-Fenster und wechseln mit der Sprache im Spiel.

#### Braucht jetzt Mano-Loader
- **Developer Tools geht nur noch mit Mano-Loader** und solange das Spiel offline läuft. Online bleiben die Cheats, der Dev Level Builder und das Boss-Freischalten im Level Builder aus, im Hauptmenü steht dann ein Hinweis.
- So landen Cheats nicht in deinem normalen Spielstand oder im neuen Krümelkonto auf dem Server.
- Die Anleitung „Installieren ohne Mano-Loader“ gibt es nicht mehr.

#### Spiel-Update
- **Angepasst an Toast Flipper 1.0.4:** Die Spieldateien, die Developer Tools mitbringt (`community-levels.js`, `online-leaderboard.js`, `ui/game-ui.js`), enthalten jetzt die Änderungen des Updates, zum Beispiel die neuen Spielerprofile mit Titeln und die Spielersuche.
- Im Gewonnen-Fenster ist nur noch **Weiter** hell, wenn es ein nächstes Level gibt (aus dem Spiel übernommen).
- Für ältere Spielversionen passt diese Version nicht mehr.

#### Profile offline
- **Mein Profil** zeigt dein Profil, ohne es an den Server zu senden. Titel kaufst du mit den Krümeln dieses Spielstands.
- **Spieler suchen** und der Tab **Players** in den Community Levels gibt es nur mit dem Schalter **Community-Level offline** von Mano-Loader, sonst sind sie ausgeblendet.

#### Sonstiges
- Übersetzungen für die neuen Hinweise.
- Alle anderen Funktionen von Developer Tools bleiben wie bisher.

### 1.0.2 – 14. Dezember 2026

Für Toast Flipper **1.0.3** (mit dem Spiel-Update vom Dezember) und Mano-Loader **1.0.3**.

#### Spiel-Update
- **Angepasst an das Spiel-Update vom Dezember** (ohne neue Versionsnummer): Die Spieldateien, die Developer Tools mitbringt (`i18n.js`, `ui/game-ui.js`, `community-levels.js`, `online-leaderboard.js`), enthalten jetzt die Änderungen des Updates, zum Beispiel Suche, Filter und Ersteller-Profile bei den Community Levels und den Challenge Run.
- Für Toast Flipper 1.0.3 ohne dieses Update passt diese Version nicht mehr.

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

### 1.0.1 – 7. Dezember 2026

Für Toast Flipper **1.0.3** und Mano-Loader **1.0.2**.

- **Angepasst an Toast Flipper 1.0.3:** Die Spieldateien, die Developer Tools mitbringt (`i18n.js`, `ui/game-ui.js`, `levels.js`, `community-levels.js`, `online-leaderboard.js`), enthalten jetzt die Änderungen des Spiel-Updates, zum Beispiel die Einstellung **Dark mode**, die neuen Teile im Level-Editor (Knopf, Barriere, Himmelssäge) und das neue Konto mit Cloud-Spielstand.
- Alle Funktionen von Developer Tools bleiben wie bisher.
- Übersetzungen für die neuen Texte von Mano-Loader 1.0.2.
- Für Toast Flipper 1.0.2 passt diese Version nicht mehr.

### 1.0.0 – 3. Dezember 2026

Erste Veröffentlichung. Für Toast Flipper **1.0.2** und Mano-Loader **1.0.0**.

- **Cheats:** Krümel hinzufügen und zurücksetzen, Story-Level freischalten und wieder sperren, Super schwer freischalten und sperren, Skins, Spuren und Cursor in der Sammlung freischalten und sperren.
- **Mods** und **Texture Packs** als Knöpfe im Hauptmenü.
- **Dev Level Builder** unter Multiplayer, anstelle der Community Levels. Öffnet den Level-Editor des Spiels.
- **Level in eine Mod speichern:** Nach dem Speichern im Dev Level Builder wählst du eine vorhandene Mod oder legst eine neue an. Das Level bleibt so auch nach einem Neustart, und ausschalten bringt das Original zurück.
- Ersetzte Story-Level schicken keine Zeiten an die globalen Bestenlisten.
- Übersetzungen für alle neuen Texte in allen Sprachen des Spiels.
- Die Taste **Esc** für die Einstellungen ist entfernt, weil das Spiel sie seit 1.0.2 selbst hat.
- Solange die Mod an ist, läuft das Spiel offline.

---

## English

### 1.1.1 – December 20, 2026

For Toast Flipper **1.0.6** and Mano-Loader **1.0.5**.

- **Updated for Toast Flipper 1.0.5 and 1.0.6:** the game files Developer Tools brings (`community-levels.js`, `online-leaderboard.js`) now contain the changes of both updates, for example the new earned titles, the new player profile and the new **Toasters** tab in the collection.
- **Collection cheat for toasters:** on the **Toasters** tab too, every toaster can be unlocked and locked one by one or all at once. The standard toaster is always free. If the equipped toaster is locked, the standard toaster comes back.
- **Winter gift offline:** offline, the shop has the Winter Event's gift card all year. A gift costs 1,000 crumbs from the mod save and is opened with the game's animation. It holds a random one of the 5 winter items you don't have yet. Once you have them all, the card is greyed out. Since 1.0.6 the game itself no longer sells gifts for yourself, so Developer Tools brings its own card. Online everything stays as in the game.
- **Special Thanks:** Developer Tools no longer changes the Special Thanks and no longer brings `ui/game-ui.js`. The game's own file is used.
- **Ghosts on community levels:** with Mano-Loader's **Community levels offline** switch, other players' ghosts can be loaded on community levels again (ghost button, Race and Watch on the leaderboard). Your own times and ghosts are still not sent.
- **Titles offline:** only the titles the game sells can be bought. Earned titles can't be bought.
- This version no longer fits older game versions.

### 1.1.0 – December 18, 2026

For Toast Flipper **1.0.4** and Mano-Loader **1.0.4**. All changes since 1.0.2.

#### Cheats, menu buttons and translations as a script
- The cheats (crumbs, levels, Super Hard, collection), the **Mods** / **Texture Packs** buttons, the online note in the main menu and the translations are now a **mod script** (`src\mod-scripts\developer-tools.js`).
- Only Mano-Loader loads the script into the game. Copied into the original game, these parts don't exist at all.
- `ui/game-ui.js` is now the game's own file; only the Special Thanks with the modders of the game are changed.
- Developer Tools no longer brings `i18n.js`. Other mods can now change it without clashing with Developer Tools.
- The translations still cover the mods window and follow the game's language.

#### Needs Mano-Loader now
- **Developer Tools now only works with Mano-Loader** and while the game runs offline. Online, the cheats, the Dev Level Builder and the boss unlocking in the Level Builder stay off, and the main menu shows a note.
- This way cheats stay out of your normal save and the new crumb account on the server.
- The "Install without Mano-Loader" guide is gone.

#### Game update
- **Updated for Toast Flipper 1.0.4:** the game files Developer Tools brings (`community-levels.js`, `online-leaderboard.js`, `ui/game-ui.js`) now contain the changes of the update, for example the new player profiles with titles and the player search.
- On the win screen only **Next** is light when there is a next level (taken from the game).
- This version no longer fits older game versions.

#### Profiles offline
- **My profile** shows your profile without sending it to the server. Titles are bought with this save's crumbs.
- **Find players** and the **Players** tab in Community Levels are only there with Mano-Loader's **Community levels offline** switch; otherwise they are hidden.

#### Other
- Translations for the new notes.
- All other features of Developer Tools stay as before.

### 1.0.2 – December 14, 2026

For Toast Flipper **1.0.3** (with the December game update) and Mano-Loader **1.0.3**.

#### Game update
- **Updated for the December game update** (without a new version number): the game files Developer Tools brings (`i18n.js`, `ui/game-ui.js`, `community-levels.js`, `online-leaderboard.js`) now contain the changes of the update, for example search, filters and creator profiles in Community Levels and the Challenge Run.
- This version no longer fits Toast Flipper 1.0.3 without that update.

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

### 1.0.1 – December 7, 2026

For Toast Flipper **1.0.3** and Mano-Loader **1.0.2**.

- **Updated for Toast Flipper 1.0.3:** the game files Developer Tools brings (`i18n.js`, `ui/game-ui.js`, `levels.js`, `community-levels.js`, `online-leaderboard.js`) now contain the changes of the game update, for example the **Dark mode** setting, the new level editor parts (button, barrier, sky saw) and the new account with cloud save.
- All features of Developer Tools stay as before.
- Translations for the new texts of Mano-Loader 1.0.2.
- This version no longer fits Toast Flipper 1.0.2.

### 1.0.0 – December 3, 2026

First release. For Toast Flipper **1.0.2** and Mano-Loader **1.0.0**.

- **Cheats:** add and reset crumbs, unlock and lock story levels again, unlock and lock Super Hard, unlock and lock skins, trails and cursors in the collection.
- **Mods** and **Texture Packs** buttons in the main menu.
- **Dev Level Builder** under Multiplayer, in place of Community Levels. Opens the game's level editor.
- **Save levels into a mod:** after saving in the Dev Level Builder you pick an existing mod or make a new one. The level then stays after a restart, and turning the mod off brings the original back.
- Replaced story levels send no times to the global leaderboards.
- Translations for all new texts in every language of the game.
- The **Esc** key for the settings is removed, because the game has it itself since 1.0.2.
- While the mod is on, the game runs offline.
