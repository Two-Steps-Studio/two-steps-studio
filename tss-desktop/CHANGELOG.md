# Two Steps Studio desktop app - changelog

## Unreleased

## 2.5.2

- The window no longer turns white and "not responding" while Windows checks a game that is being started. The page says "Starting..." meanwhile.
- After the last bytes of a download the page says that the install is being finished, instead of standing at 99%.
- A link that writes an e-mail opens the mail program. Until now it did nothing.

## 2.5.1

- A new version is noticed within half an hour, and when the window comes to the front, instead of twice a day.
- "Later" puts an update off until the next day, not until the app is started again.
- After a change on the site, an app left open loads it by itself while its window is hidden or when you come back to it. Not while something is typed, playing or asked. This part comes with the site.

## 2.5.0

- A game update that is cancelled or cut off leaves the installed version as it was, and the game still starts. New files take their places only once all of them have arrived, so an update needs free space for them.
- A cancelled or cut off install is remembered, also after the app or the computer was turned off: "Finish the download" goes on from where it stopped, in the same folder, and another button removes what was downloaded.
- A download shows its progress on every page of the site, and says when the game is ready.
- In English, errors and update windows are in English too.

## 2.4.0

- The app has its own section in the site's settings: start with Windows (hidden in the tray), what the window's X does, and Windows notifications.
- Windows notifications while the window is hidden: news from the site's bell, a game that finished downloading or stopped, a new version of the app. A click opens the right page.
- The tray menu starts installed games, and is in the language of the site.
- On Windows the tray menu is drawn by the app, in the look of the site.
- Installing a game asks in the site's look and suggests a folder, next to the game installed last. The Windows folder window opens only to change it.
- The tuner no longer shows the browser's microphone question (Windows).
- Before a download the app checks the free space, and says how much is missing (Windows).
- A download shows its speed and the time left. An installed game has a button that opens its folder. An app update shows its progress.

## 2.3.0

- Updates are offered in the app's own look. Before the site has loaded, or without internet, the system window still does it.
- Downloaded files are announced by the app, without the browser's download panel.
- A page that can't be reached brings back the start screen, which reopens the site by itself, instead of the browser's error page (Windows).
- Right click shows the app's own menu, and browser shortcuts such as print and find are off. This part comes with the site.
- Windows: no more system title bar. The app reaches the top of the window, and the window's buttons sit in its header, in the TSS look. Moving, double click, window layouts and the right-click menu work as before.

## 2.2.0

- Plugins (Windows): the Plugins page in the app shows which TSS audio plugins are on this computer, and installs, updates and removes them. Plugins installed from the site are recognised too.
- Plugins: when a DAW has the plugin open, the app names it and waits, so unsaved work stays safe.
- The app opens in the language used last, so "Otwórz mimo to" shows the saved home page when there is no internet.
- On a fast connection the app could stay on "Otwieram Two Steps Studio..." and never open the site.
- Hidden in the tray or minimized, the app stops drawing pages and gives memory back (Windows). Sound and downloads go on.
- Games download four files at a time, and a lost connection has over a minute to come back before a download stops.
- The TSS icon fills its square better and is easier to make out when small. The installer has it too, with its own pictures instead of the default ones.
- The taskbar always shows the TSS icon (Windows).
- The app looks for updates twice a day, not only at start.
- A power cut while the game library is saved no longer loses it.

## 2.1.1

- Games also download from our own server, ready for the move of the database there.
- Updates come from twostepsstudio.gg, so they keep working wherever the installers are stored.

## 2.1.0

- The app opens with its own start screen. Without internet, or when the site is down, it says so and opens the site by itself once it is back.
- The tray menu has "Strona główna", which reopens the site after a page failed to load.
- Games: an install that was cancelled or cut off continues where it stopped.
- Games: a big file cut off half way continues from that point, and picking the game's own folder no longer puts a second copy inside it.
- Games: Cancel works at once on a stalled connection, and a connection with no data for 30 seconds is retried.
- Games: "Play" works right after an install finishes, and an update no longer starts while the game is running.
- Games: clear messages for a full disk, missing permissions and a lost connection. Download progress shows on the taskbar.
- Linux: installed games get permission to run.
- Errors are written to desktop.log in the app's log folder.
- Windows: games start in a plain folder path, so ones that load files from their own folder work.
- Games: uninstalling a game that is still open says so instead of leaving its files behind.
- The installer speaks Polish, English or German, following Windows.

## 2.0.0

- New desktop app built on Tauri instead of Electron. It is smaller and opens the TSS site online.
- Discord and Google sign-in run in your browser and come back to the app through tss:// links.
- Links that lead off the site open in your browser.
- The tray icon shows or hides the window. Closing the window keeps the app in the tray.
- Game library: install, update, repair, launch and remove TSS games, as in the old app. Downloads come only from TSS storage and are checked file by file.
- Updates are signed and checked at start and from the tray menu.
