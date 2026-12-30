# Gym Log — 1.0.8-SE

> **Gym Log 1.0.8-SE (Special Edition) — private repository.**
> This copy includes the exercise pictures and animations and is kept **strictly for personal
> safeguard and later use**. It is not for distribution: the pictures are licensed for private
> use only. Do not make this repository or the APK public.

A simple, private workout log for Android. **No account, no sign-in, no server, no internet.**
Everything you log lives on your phone; when you want a copy, export it to Excel and keep it
on the phone or send it to your own Google Drive, email or any other app.

![Gym Log 1.0.8-SE: Progress, Train, Exercises and an exercise card](docs/screens.png)

## Features

- **Train:** start a session from a routine or an empty one. Each exercise starts from last
  time's numbers, with a "Last time" line, and the Heaviest and Est. 1RM badges update as you log.
- **Routine cards:** two per row, each with a small body figure coloured from the routine's
  exercises, the name and the exercise count. The pencil edits a routine; a new routine takes
  a few taps. The picker remembers the muscle group you used last and refuses duplicates.
  Three starter routines ship with the app (Chest & Biceps, Shoulders & Triceps, Back & Legs).
  Edit or delete them freely; they never come back.
- **Progress:** volume, reps or sets per session; a front and back body heat map of what you
  trained; per-exercise ranking by volume, heaviest or estimated 1RM; every earlier session under
  "Previous sessions" on the Train screen.
- **Exercises:** your collection starts with 29 favourites. *Add exercises* opens the full
  library (1,325 exercises with muscles worked and how-to steps): tick the ones you want, tap a
  row to read its card first, then add them all at once. *Remove from my collection* only hides
  an exercise; nothing is deleted and past sessions still show it.
- **Your data, your choice:** export every set to an Excel file (Sets, Sessions and Exercises
  sheets). *Save Excel to this phone* writes to Documents/Gymlog. *Share Excel* opens Android's
  share menu (Google Drive, Gmail, WhatsApp and so on). Import takes a Gymlog Excel file, a
  Gymlog web CSV or a GymRun log, and days already on the phone are skipped.
- **Private by design:** no analytics, no ads, no tracking. The app's Content-Security-Policy only
  allows its own files, so the web view cannot contact any server. Uninstalling deletes the data,
  so export first. Details in [privacy.html](privacy.html).

## Download

**Latest: Gym Log 1.0.8-SE** (Android 7.0 and up, about 143 MB)

1. Open the repository's **[Releases](../../releases/latest)** page and download `Gym-Log-1.0.8-SE.apk`.
2. No release yet? Open **[Actions](../../actions/workflows/build.yml)**, pick the latest green *build* run and
   download the `gymlog-se-apk` artifact (a zip containing the APK).
3. Open the APK on your phone and allow "install unknown apps" if Android asks. Nothing to set up afterwards.

This repository is private, so you must be signed in to GitHub to download. The APK is for personal safeguard and later use only.

> APKs built by GitHub Actions are signed with a different debug key than the one built on the author's machine, so Android
> will not install one over the other. Export your data to Excel first, uninstall, then install.

## At a glance

| | |
|---|---|
| Version | **Gym Log 1.0.8-SE** (Special Edition), versionCode 10 |
| Application ID | `com.gkassar.gymlog.se` |
| Exercises | 29 favourites + 1,296 more in the library (1,325), with pictures and animations |
| App size | about 143 MB (pictures and animations built in) |
| Android | 7.0 and up (API 24), built for Android 16 (API 36) |
| Built with | Capacitor 8, plain HTML/CSS/JS, no build step; ExcelJS (MIT) for Excel |
| Tests | 11 engine tests (`npm test`) covering sessions, stats, routines and import/export round-trips |
| Network | none: no server, no accounts |

## Install

1. Download `Gym-Log-1.0.8-SE.apk` (from the [Releases](../../releases) page if one is attached,
   or build it yourself below, or from a *build* run under Actions, artifact `gymlog-se-apk`).
2. Open it on your phone and allow "install unknown apps" for your browser or file manager when
   Android asks.
3. Open **Gym Log**. There is nothing to set up.

The APK is signed with the standard Android debug key, which is fine for installing on your own
phone. It is not a Google Play build, and updating requires installing a build signed with the
same key.

## Exercise pictures

The pictures and animations (`www/media`, 2,649 files, about 137 MB) are © [Gym visual](https://gymvisual.com/),
licensed for **private use only**, which is why this repository is private and must stay private.
The 28 favourites with a twin in the library use that twin's picture. "Stretch and Relax" has none and
shows its body figure. The exercise data (names, muscles, steps) is MIT-licensed; its notice is in
`www/data/DATASET-LICENSE.txt`. See `www/data/MEDIA-NOTICE.md` for the picture terms.

## Build from source

You need Node.js 22 and, for the APK, Android Studio (or JDK 21 and the Android SDK).

```
npm ci
npm test
npm run sync                   # copies www/ into the Android project
cd android && ./gradlew assembleDebug
```

The APK lands in `android/app/build/outputs/apk/debug/`. Or open the `android` folder in
Android Studio and press Run. GitHub Actions does the same on every push.

To try the screens without a phone: `cd www && python3 -m http.server`, then open
http://localhost:8000. In a browser the data goes to the browser's storage.

## Where things are

```
www/assets/app.js       screens
www/assets/engine.js    the database and every calculation (tested)
www/data/exercises.json the exercise library
android/                the Android project
www/media/             exercise pictures and animations
scripts/add-media.js    copies missing dataset pictures into www/media
tests/engine.test.js    npm test
```

Data is one JSON document in the app's private storage, written atomically (temp file, then rename).

## What is in 1.0.8-SE

- Exercise pictures and animations built in; favourites use the matching library pictures.
- Training screen: three columns per exercise (picture | name | Log set button with the logged sets under it, each with a red minus to remove it).
- After a free session ends, the app offers to save it as a routine ("No thanks" changes nothing).
- Collection mode: 29 favourites, "Add exercises" from the full library, three starter routines.
- No accounts, no sync, no admin: data stays on the phone, exported to Excel when you choose.

## Credits

- **George Kassar** (`zak-the-gray`): owner, product direction and testing.
- **Claude** (Anthropic): code, build and documentation, written in collaboration with George.
- **Exercise pictures and animations:** © Gym visual — https://gymvisual.com/ (private use only).
- **Exercise data:** exercises-dataset © Hasan Emir Yıldırım (https://github.com/hasaneyldrm/exercises-dataset), MIT licence.
