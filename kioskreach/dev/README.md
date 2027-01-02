# KioskReach source

`../index.html` and `../sw.js` are generated. Edit `src/`, then:

    npm install
    python3 build.py
    ./run-tests.sh      # needs Python Playwright with Chromium

- `src/i18n.js` text in zh, en, ja, ko, es. Every row has 6 columns.
- `src/core.js` data rules: validation, merging, fit, share links.
- `src/life.js` the home "What's around": everyday places (`src/cats.json`), opening hours (`src/hours.js`), weather and air (Open-Meteo), live bikes (CityBikes), sights (Wikipedia). All automatic. Keep the credits; the free Open-Meteo and CityBikes services are for non-commercial use with attribution.
- `fetch_places.py` weekly list of everyday places in Taiwan in `../places`, same workflow. Elsewhere the page asks Overpass once when it opens, then only after a tap.
- `src/brands.js` published brand facts with sources. Add one only with an official or named news source, its date and its real scope.
- `fetch_stores.py` weekly store list in `../data`, run by the workflow `kioskreach-data.yml`. Data © OpenStreetMap contributors, ODbL 1.0.
- `src/kiosk3d.js` the CSS 3D kiosk used in the report form and store sheets. Decorative for screen readers; every part also has a real button. Show no numbers a brand did not publish.
- `src/cloud.js` optional Firebase sharing, off until `../firebase-config.js` is filled in.
- `src/app.js`, `src/app.css`, `src/page.html` the interface.
- `firestore.rules` must match the fields written in `cloud.js`.

Keep existing localStorage keys (`kioskreach-v1`, `kioskreach-pref`, `kioskreach-order`) and share links readable.

Nick asked on 2026-12-23 that the map must not stay empty until people report. So one store lookup when the map opens (`autoShops`, cached 7 days) is intended: keep it. All other lookups need a tap.

Nick asked on 2027-01-02 that the platform is for everyone, not only for kiosks or disabled people, and fills itself with information instead of waiting for reports. So `pref.mode` opens "What's around" by default and the kiosk map is one kind in it (More, or the last tile). Old tests open the kiosk map through `test/kioskmode.py`.

## Upgrade log
- 2027-01-02: new home "What's around": 19 kinds of everyday places with distance, open or closed now, fees, phone and details; the nearest usable one first; looks further by itself; rain, heat and air hints; live shared bikes; sights with a short story; saved places and "remember this spot"; kiosk map moved to More (`test/life.py`).
- 2027-01-02: a tap or click that lands just beside a pin opens that store instead of an empty report for an unnamed place; while a report is under way the map still takes the exact spot (`test/nearmiss.py`).
- 2027-01-01: reporting a store again from the nearby list, or by typing its name, no longer wipes the answers you gave before; it says so when you pick the store (`test/again.py`).
- 2026-12-31: for wheelchair users, a store whose entrance is marked "not accessible" in OpenStreetMap is no longer suggested or shown as "Works" just because its kiosk was reported as reachable; it says why and asks to check with the store (`test/entrance.py`).
- 2026-12-30: stores typed by hand at the same spot (food courts, the same map centre) are kept as separate reports; before, the second one replaced the first (`test/foodcourt.py`).
- 2026-12-29: "find stores near me" and "my location" no longer depend on the public lookup alone: the place is always kept, the shipped store list steps in when the lookup is down or slow, and with no list you just type the name (`test/busy.py`).
- 2026-12-28: what is not needed now can be put away and always leaves a labelled handle: needs, suggestion, long store list, help card forms, sections under More, a bigger map, and a bottom menu that steps aside while reading down (never for large text, blind or slow-pace needs, or "Always show") (`test/fold.py`).
- 2026-12-28: when you look at another city, the suggestion, distances and order follow the place on the map instead of where you are, and the nearest store that may work is named there too (`test/elsewhere.py`).
- 2026-12-27: the help card remembers the staff language and your own sentence; the sentence offered on the map also shows what staff will see (`test/remember.py`).
- 2026-12-26: the big card fills the screen and staff can answer with one tap in the reader's language; when nothing fits nearby, the suggestion names the nearest store that may work and offers the right sentence to show (`test/reply.py`).
- 2026-12-26: "Show another" on the suggestion; a full entrance beats a partial one; a store with a first good report stays in the suggestions instead of dropping out (`test/choices.py`).
- 2026-12-26: the 3D kiosk opens the home page with a short scene and acts out the known feature on the suggestion card; the suggested store glows on the map with a line from you; icons on the help card. Every motion ends within 5 seconds and is off with reduced motion (`test/visual.py`).
- 2026-12-25: start panel with the three main jobs, one clear suggestion under the chosen needs (checked in person first, public data marked as such), icons in the bottom bar (`test/start.py`).
- 2026-12-25: KFC, Burger King and MOS Burger worldwide in the store list; "only show what may work" also filters stores without reports.
- 2026-12-25: only visible pins are drawn and crowded ones share a number, map buttons sit on the map, progress in the report, the 3D kiosk glides.
- 2026-12-25: starts near your time zone, stores button zooms in by itself, saved copy after 3 s on weak signal, long share links, no stuck saves offline.
- 2026-12-24: 3D kiosk you can turn and tap to report, one question at a time, height slider, features acted out in store sheets, pull-down sheets, kiosk-shaped pins.
- 2026-12-24: a properly dark map in dark mode.
- 2026-12-23: published brand features (with source) and automatic nearby stores, so new areas are not empty.
- 2026-12-23: one-tap "I checked, all still true" on a store.
- 2026-12-23: search choices, dark mode, offline note, back button, bottom sheets, order card, store sign, nearby list.
- 2026-12-23: choosing a place on the map keeps the answers already given; a different store starts a new report with Undo. Order test waits for the card to finish closing.
- 2026-12-24: the live store lookup keeps branch names, so stores of one chain can be told apart. Browser tests no longer mix in the shipped store list (only `tiles.py` uses it).
- 2026-12-25: tapping a part of the kiosk scrolls its question into sight instead of leaving it behind the bottom bar; no text shows under the fixed Close button in store sheets (`test/insight.py`).
- 2026-12-26: keyboard and screen reader users keep their place: after loading, after a search, after closing a store sheet, when lists are drawn again, and on a new page the focus starts at its heading (`test/focus.py`).
