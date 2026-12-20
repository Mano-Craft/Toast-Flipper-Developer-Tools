# Developer Tools

**Version 1.1.1** · für / for Toast Flipper **1.0.6** · von / by Mano-Craft · braucht / needs **[Mano-Loader](https://github.com/Mano-Craft/Mano-Loader)**

**[Deutsch](#deutsch) · [English](#english)**

---

## Deutsch

Developer Tools bringt Cheat-Knöpfe, den Dev Level Builder des Spiels und Übersetzungen für alles davon.

### Braucht Mano-Loader
Developer Tools geht nur mit **[Mano-Loader](https://github.com/Mano-Craft/Mano-Loader)**. Die Cheats, die Knöpfe **Mods** / **Texture Packs**, der Online-Hinweis und die Übersetzungen sind ein **Mod-Script** (`src\mod-scripts\developer-tools.js`), das nur Mano-Loader ins Spiel lädt. Ohne Mano-Loader gibt es sie gar nicht. Läuft das Spiel online, bleiben die Cheats, der Dev Level Builder und das Boss-Freischalten aus, und im Hauptmenü steht ein Hinweis. So landen Cheats nicht in deinem normalen Spielstand oder in deinem Krümelkonto auf dem Server.

Mit Mano-Loader:
- Mod mit einem Klick an- und ausschalten, die Originaldateien kommen automatisch zurück.
- Eigener Spielstand für Mods: dein normaler Spielstand und Steam Cloud bleiben unberührt.
- Das Spiel läuft offline, solange die Mod an ist. Cheats landen so nicht in Bestenlisten, Erfolgen oder auf dem Server.
- Updates der Mod direkt im Mods-Menü.
- Gebaute Level lassen sich in Mods speichern.

### Installieren mit Mano-Loader
1. Mano-Loader muss installiert sein.
2. Entpacke die ZIP in den Spielordner von Toast Flipper (`steamapps\common\Toast Flipper`). Danach liegt die Mod in `mods\Developer Tools`.
3. Starte das Spiel, drücke **M** und schalte **Developer Tools** ein. Dann das Spiel neu starten.

Bei einem Update von Hand: Mod zuerst im Mods-Menü **ausschalten**, dann die neue ZIP entpacken, dann wieder einschalten. Hat die Mod einen Update-Button im Mods-Menü, geht das von allein.

Ein Spiel-Update kann dazu führen, dass die Mod nicht mehr zur Spielversion passt. Dann zeigt das Mods-Menü einen Hinweis. Warte in dem Fall auf eine passende Version der Mod.

### Was die Mod kann
**Cheats**
- **Shop:** „+ Krümel“ fügt beliebig viele Krümel hinzu, „Krümel zurücksetzen“ setzt sie auf 0.
- **Levelauswahl:** „Freischalten bis Level …“, „Alle freischalten“ und „Zurücksetzen“, jeweils für die gewählte Schwierigkeit.
- **Schwierigkeit:** „Super schwer freischalten“ und wieder sperren.
- **Sammlung:** jedes gesperrte Skin, jede Spur, jeden Toaster und jeden Cursor einzeln freischalten oder sperren, oder alles in einem Reiter auf einmal.
- **Wintergeschenk:** Im Shop gibt es offline das ganze Jahr die Geschenk-Karte des Winter-Events. Ein Geschenk kostet 1.000 Krümel aus dem Mod-Spielstand und wird wie im Spiel geöffnet. Drin ist eins der Winter-Items, das du noch nicht hast.
- Aktionen, die etwas zurücksetzen, fragen nach: zweimal klicken.

**Menü**
- Knöpfe **Mods** und **Texture Packs** unten rechts im Hauptmenü.

**Dev Level Builder**
- Unter **Multiplayer** steht der Knopf **Dev Level Builder** neben **Level Builder**, **Community Levels** darunter. **Dev Level Builder** öffnet den Level-Editor, mit dem die Entwickler die Story-Level bauen.
- **Playtest** im Editor: Du spielst das Level, das Story-Level im Spiel bleibt unverändert.
- **Speichern** im Editor: Ein Fenster fragt, **in welche Mod** das Level gespeichert werden soll: eine vorhandene Mod oder **+ Neue Mod…** mit eigenem Namen. Die zuletzt gewählte Mod ist vorausgewählt.
- Die gewählte Mod wird eingeschaltet. Schaltest du sie im Mods-Menü aus, sind die Original-Level wieder da.
- Eine Mod kann beliebig viele Level enthalten. Hat schon eine andere Mod dasselbe Level ersetzt, wird diese ausgeschaltet und bleibt in der Liste.
- **Jetzt nicht** oder **Esc** speichert in keine Mod. Das Level bleibt dann nur im Editor, das Original-Level im Spiel wird nicht verändert.
- Boss-Arenen und Sägewellen-Räume lassen sich nicht in eine Mod speichern.
- Ersetzte Story-Level schicken keine Zeiten an die globalen Bestenlisten.

**Level Builder (Community-Level-Editor)**
- **Als JSON exportieren** speichert das Level als `.json`-Datei. Das Format ist dasselbe wie bei einem Story-Level in einer Mod (`src\story-levels\level-NNN.json`). Ist das Level geschafft, wird die beste Testzeit zur Zielzeit.
- **Story-Level ersetzen:** Levelnummer eingeben, dann **Ersetzen**. Danach wählst du wie beim Dev Level Builder eine vorhandene Mod oder **+ Neue Mod…** (Vorschlag: „Level N - Name“).
- **Bosse freischalten:** Wählst du eine Boss-Arena mit einem Boss, den du noch nicht geschafft hast, ist das **Schloss** daneben anklickbar. Ein Klick schaltet den Boss frei, aber nur im Editor. Dein Spielfortschritt bleibt, wie er ist.

**Community Levels**
- Der Knopf **Community Levels** ist wie im Spiel da. Er zeigt die Level, die du im Level Builder lokal veröffentlicht hast.
- Ist in Mano-Loader der Schalter **Community-Level offline** an, zeigt er die echten Community-Level vom Server. Du kannst sie ansehen und spielen, Geister anderer Spieler laden, Ersteller-Profile ansehen, Spieler suchen und den Challenge Run spielen. Zeiten, Likes, Melden, Veröffentlichen und Krümel-Belohnungen gibt es dabei nicht.
- **Mein Profil:** Bild, Lieblingstoast und Titel kannst du einstellen. Titel kaufst du mit den Krümeln dieses Spielstands, dein Profil wird nicht an den Server gesendet. **Spieler suchen** gibt es nur mit dem Schalter.
- Der **Challenge Run** läuft offline über Mano-Loader lokal auf deinem PC: Leben, Ergebnisse und Highscores werden nicht gesendet. Mit dem Schalter kommen die Level vom Server, sonst aus deinen lokal veröffentlichten Leveln.

**Sonstiges**
- Alle neuen Texte sind übersetzt (Deutsch, Französisch, Italienisch, Spanisch, Chinesisch, Japanisch, Koreanisch, Portugiesisch), auch im Mods-Fenster.
- Solange die Mod an ist, läuft das Spiel **offline** (nach einem Neustart).

### Ausschalten
Im Mods-Menü (**M**) ausschalten und das Spiel neu starten. Alle Originaldateien kommen zurück.

---

## English

Developer Tools adds cheat buttons, the game's Dev Level Builder and translations for all of it.

### Needs Mano-Loader
Developer Tools only works with **[Mano-Loader](https://github.com/Mano-Craft/Mano-Loader)**. The cheats, the **Mods** / **Texture Packs** buttons, the online note and the translations are a **mod script** (`src\mod-scripts\developer-tools.js`) that only Mano-Loader loads into the game. Without Mano-Loader they don't exist at all. While the game runs online, the cheats, the Dev Level Builder and the boss unlocking stay off, and the main menu shows a note. This way cheats stay out of your normal save and your crumb account on the server.

With Mano-Loader:
- Turn the mod on and off with one click; the original files come back automatically.
- A separate save for mods: your normal save and Steam Cloud are not touched.
- The game runs offline while the mod is on, so cheats don't end up on leaderboards, in achievements or on the server.
- Mod updates right in the mods menu.
- Levels you build can be saved into mods.

### Install with Mano-Loader
1. Mano-Loader has to be installed.
2. Extract the zip into the Toast Flipper game folder (`steamapps\common\Toast Flipper`). The mod is then in `mods\Developer Tools`.
3. Start the game, press **M** and turn **Developer Tools** on. Then restart the game.

Updating by hand: first turn the mod **off** in the mods menu, then extract the new zip, then turn it on again. If the mods menu shows an update button for the mod, this happens by itself.

A game update can make the mod no longer fit the game version. The mods menu then shows a note. In that case, wait for a matching version of the mod.

### Features
**Cheats**
- **Shop:** "+ Crumbs" adds any number of crumbs, "Reset crumbs" sets them to 0.
- **Level select:** "Unlock up to level …", "Unlock all" and "Reset", each for the chosen difficulty.
- **Difficulty:** "Unlock Super Hard" and lock it again.
- **Collection:** unlock or lock every locked skin, trail, toaster and cursor one by one, or everything on a tab at once.
- **Winter gift:** offline, the shop has the Winter Event's gift card all year. A gift costs 1,000 crumbs from the mod save and is opened like in the game. It holds one of the winter items you don't have yet.
- Actions that reset something ask first: click twice.

**Menu**
- **Mods** and **Texture Packs** buttons bottom right in the main menu.

**Dev Level Builder**
- Under **Multiplayer**, the **Dev Level Builder** button sits next to **Level Builder**, with **Community Levels** below. **Dev Level Builder** opens the level editor the developers build the story levels with.
- **Playtest** in the editor: you play the level, the story level in the game stays unchanged.
- **Save** in the editor: a window asks **which mod** to save the level into: an existing mod or **+ New mod…** with a name of your own. The mod you picked last is selected.
- The chosen mod is turned on. Turn it off in the mods menu and the original levels are back.
- One mod can hold any number of levels. If another mod already replaces the same level, that one is turned off and stays in the list.
- **Not now** or **Esc** saves into no mod. The level then stays in the editor only, the original level in the game is not changed.
- Boss arenas and saw-wave rooms can't be saved into a mod.
- Replaced story levels send no times to the global leaderboards.

**Level Builder (community level editor)**
- **Export as json** saves the level as a `.json` file. The format is the same as a story level in a mod (`src\story-levels\level-NNN.json`). If the level is cleared, the best test time becomes the target time.
- **Replace story level:** enter the level number, then **Replace**. Then, like in the Dev Level Builder, pick an existing mod or **+ New mod…** (suggested: "Level N - name").
- **Unlock bosses:** when you pick a boss arena with a boss you have not beaten yet, the **lock** next to it can be clicked. One click unlocks the boss, but only in the builder. Your game progress stays as it is.

**Community Levels**
- The **Community Levels** button is there like in the game. It shows the levels you published locally in the Level Builder.
- With the **Community levels offline** switch on in Mano-Loader, it shows the real community levels from the server. You can look at them, play them, load other players' ghosts, view creator profiles, search for players and play the Challenge Run. There are no times, likes, reports, publishing or crumb rewards.
- **My profile:** you can set a picture, favourite toast and title. Titles are bought with this save's crumbs, and your profile is not sent to the server. **Find players** is only there with the switch.
- The **Challenge Run** runs locally on your PC through Mano-Loader while offline: lives, results and highscores are not sent. With the switch the levels come from the server, otherwise from your locally published levels.

**Other**
- All new texts are translated (German, French, Italian, Spanish, Chinese, Japanese, Korean, Portuguese), in the mods window too.
- While the mod is on, the game runs **offline** (after a restart).

### Turn it off
Turn it off in the mods menu (**M**) and restart the game. All original files come back.
