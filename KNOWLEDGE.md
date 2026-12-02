# Gymlog Local (Capacitor) — what to know

Standalone offline edition (appId `com.gkassar.gymlog.local`, version 1.0.0, 2 Dec 2026), brought up to the web app's beta1.11.22f screens: routine cards on Train (the Routines tab is gone), previous sessions folded on Train, the picker remembers its group, routines refuse duplicate exercises. Published without the Gym visual pictures. The notes below date from the first Android build.


Snapshot: 1 Nov 2026. This replaces the native Kotlin attempt
(`gymlog-android`, never built). The web app (`gymlog`, PHP on gkassar.com)
stays as it is and is separate.

## Decisions

| Question | Decision |
|---|---|
| Technology | Capacitor 8: the web app's HTML/CSS/JS running inside a real Android app |
| Server | **None.** No link to gkassar.com or any other server. The CSP in `index.html` only allows the app's own files |
| Accounts | None. One database for whoever installs it |
| GEORGE | Doesn't exist here: no admin, no "his 29", no import button, no request-an-account |
| Exercises | The original dataset as is: 1,324 (id = the dataset number, e.g. 584 = `0584-dRTfGZT`) |
| Pictures | Inside the app (`www/media`, ~137 MB, 2,648 files), put in by the owner before building |
| Export | Excel (.xlsx) built on the phone: Save (Documents/Gymlog) or Share (Drive, email, …). No Google sign-in. Drive works through the share menu |
| Licence | Data MIT; pictures © Gym visual, which need their own licence for anything beyond private use |

## How it's built

- `www/assets/engine.js` holds all the data and maths, with no screen code.
  It's tested with `npm test` (10 tests). Storage is one JSON document,
  written atomically (temp file, then rename) to the app's private files
  folder through Capacitor Filesystem. In a browser it falls back to
  IndexedDB.
- What the engine stores: sessions, sets, routines, your own exercises
  (ids from 100000), edits to library exercises, hidden (deleted) library
  ids, your own pictures (as separate entries), and settings (unit, range,
  heat metric).
- The rules are ported from the web app's `api.php`:
  - volume = weight × reps;
  - the heat map counts sets, with assisting muscles at 0.35;
  - the best set and heaviest weight per exercise;
  - "last time" = the most recent other session with that exercise.
- Import: grouped by day, or by `Session start` when the file has it (Gymlog's
  own export), so two sessions on one day stay two. A day already present is
  skipped. Unknown names become your own exercises, with no muscles set.
  GymRun books 2 and 3 are read as minutes.
- `www/assets/app.js` holds the screens, adapted from the web app: no
  sign-in, sync, install prompt or admin. It adds the Backup + Settings cards
  on Progress, "Delete all my data", "Bring back deleted library exercises",
  "Undo my changes" on edited library exercises, and the Android back button.

## Tested (1 Nov 2026)

- `npm test`: 10/10 pass, including import of the real GymRun log (30 days,
  917 sets; 25 names not in the dataset become own exercises).
- In the browser (Chromium, phone size):
  - opens with no sign-in; 1,324 exercises; no GEORGE;
  - cards show the 180×180 GIF with the credit, the side deltoid lit and
    the steps;
  - logging fills in the last numbers; a reload mid-session keeps it;
  - routines, a custom exercise, heat map and charts all work;
  - the Excel export round-trips into a fresh phone, and a second import
    adds nothing.
- With the full media copied in, every exercise has its picture and animation.
- Not run on an Android phone: Android's tools can't be downloaded where this
  was made. On the first build, check *Save Excel* (Documents/Gymlog) and
  *Share Excel* (Gmail/Drive), the two parts that use Android itself.

## Stats views (1 Nov 2026)

These are the same as the web app (see its KNOWLEDGE.md §9), worked out on
the phone in `app.js`:
- Progress: Volume | Reps | Sets.
- By exercise: slim cards ranked by Volume | Heaviest | Est. 1RM, each
  opening its card.
- Card: Volume | Heaviest | Est. 1RM (columns).
- Logging: Heaviest and Est. 1RM badges.
- Colours: ember, slate, green, amber, petrol.

## beta1.11.06 (1 Nov 2026)

- Version label `beta1.11.06` = `versionName` in `android/app/build.gradle`
  (versionCode stays 1 until the first upload; raise it for every later one).
- Sample routines: `Sample Full-Body Routine - Day 1/2/3`, seeded once by
  `engine.js` (`seedSample`, flag `db.sampled`) when the phone has no routines.
  Deleting them is permanent; Delete all my data also leaves it empty.
- Privacy page rewritten: no server, no internet.
