# Changelog

## Unreleased

## 1.6.3 - 2027-01-02

A single correction. Nothing else changes from 1.6.2, and your Dashboard and settings stay as they are.

### Login blocks

- **Who is affected:** homes where a long-lived token was once typed into Domus UI on a device, and Home Assistant limits failed logins (`ip_ban_enabled` with `login_attempts_threshold`).
- **What happened:** Domus UI sent that token on its own to load the charts of the processor and, when the normal request failed, the camera history and the Irrigation consumption. If the token had expired, Home Assistant counted each refusal and could block the address. When that address is your router, every device using the external address at home is shut out.
- **Now:** these requests use only the connection that is already open. The saved token is no longer sent for them.

### If you are blocked

1. Use the mobile network, or the local address of Home Assistant.
2. In the Home Assistant configuration folder, open `ip_bans.yaml` and remove only the address of your router.
3. Close Domus UI on every device, restart Home Assistant, then install this version before opening Domus UI again.


## 1.6.2 - 2026-12-31

The first stable release after 1.6.0. It brings together the 1.6.1 and 1.6.2 previews and what came after beta 6.

### Before you update

- Make a Home Assistant backup and download a Domus UI Dashboard backup.
- **Home Assistant 2025.12 or newer is required.** On older versions HACS does not install this release, and the one you have stays as it is.
- **From 1.6.0:** your Dashboard moves to the new arrangement with all its cards. Their positions may change: check them in Edit. The previous one stays in Settings › Dashboard › versions.
- Saved Stacks open as groups. Nothing is rewritten until the Dashboard is saved again.
- Restart Home Assistant after the update, then reopen the Home Assistant app or reload the browser.

### Dashboard

- One arrangement for every screen, with new cards in fixed sizes and a new Edit: one panel for the options of a card, Undo and Redo in the pill, Free or Compact arrangement.
- Card groups: a tile that opens in place with the real cards inside, and one action for the whole group. They replace the old Stacks.
- New Weather card, a lower Greeting and new Scenes.

### Device panels

- Panels redesigned for thermostats, music players, people, alarm, sensors, cameras and calendar.
- Sensors choose their chart from what they measure. Each sensor has a type, chosen by Domus from its name and changed in Edit; an oven at 3 kW is no longer read against the meter limit.
- Cameras: native live video, a new full-screen viewer, and Full screen always at hand, even without a preview.
- Opening or closing a group no longer empties an open panel; events and charts no longer cover what follows.

### Calendar

- New Calendar page with day, week and month, and an agenda panel with every calendar of the home. It has a tile in House and can be added to the navigation bar.

### Climate (beta)

- Climate can be set up, with a guide: devices, rooms, temperatures, a ready-made week, and how much Domus may do. A page shows the rooms, today's schedule and temporary changes.
- Domus works out the right temperature and changes a device only after you press Apply in the room. You can also choose to only watch.
- **It is a beta, and we need your help to test it.** Its commands are covered by automated tests but have not been through our documented test on a real thermostat yet. Start with "Only show", or with one room you can watch, and keep the safety devices of your boiler or stove.
- Something wrong? Use Profile › Support and feedback, or [report a bug](https://github.com/Mattia2399/DomusUI/issues/new?template=bug_report.yml) with your thermostat model and Home Assistant version.

### Energy (beta)

- New page with live flows, today's import, export and costs, and the history of seven and thirty days. A guide connects meter, solar, battery and vehicle.
- It only reads Home Assistant: no command goes to inverters, batteries or chargers. Water and Gas are still coming soon.

### Irrigation (beta)

- Guided setup, new Consumption and Activity, and a layout for wide screens. No alert appears when no zone is set up.

### Alerts and notifications

- One bell on every page: what needs attention now and past notifications in the same sheet. Alerts, thresholds and phones are chosen in one page of Settings.
- At startup Domus no longer reports devices as not found, and then solved, before Home Assistant has sent their state.

### Settings and functions

- Settings › Functions lists what is set up and what is not, with Set up. Climate, Irrigation, Energy, Security alerts and Waste can start again from scratch, and the setup can be restored for 30 days.
- Total reset sits on its own at the bottom of Data and backup.

### Home Assistant

- Back stays inside Domus UI, pages can be reloaded and bookmarked, and every page starts below the status bar of the phone.
- Updates can run by themselves from Settings, with each step on screen.
- Leaving Edit now says when another device has changed the Dashboard.
- The Demo is on the website only: inside Home Assistant, Domus UI starts by reading your home.

### Known limits

- Automations, Lists, Water and Gas are not available yet.
- Climate, Energy and Irrigation are betas; Domus UI is not a certified alarm or safety system.

## 1.6.2-beta.6 - 2026-12-18

### Home Assistant

- Back stays in Domus UI: inside Home Assistant each Domus page is now a Home Assistant address (for example /domusos/rooms), so the Back button and the Back gesture of the phone go to the previous Domus page instead of leaving the app. Reloading keeps the page you were on, and a page can be bookmarked.

### Cameras

- Camera panel redesigned: a 16:9 picture with LIVE and the time, the events below it, Move opening the pan controls under the picture, and no alarm red.
- Full-screen viewer redesigned: black, with the camera names under the picture and a glass bar with Pause, Audio, Photo, Move and Screen. The panel and the viewer use the same states and words (connecting, photo only, not responding, no permission).

### Sensors

- The sensor panel chooses its chart from the device class: power as an area with the meter limit, energy and water as bars per hour or day, battery and signal as steps, wind direction as a rose, wind with its gusts, CO2 and PM with the air quality bands, voltage and frequency with the nominal value, weight as points, prices as coloured bars with today and tomorrow.

## 1.6.2-beta.5 - 2026-12-18

### Dashboard

- Card groups: a small tile with a folder of dots, the room name and a short summary (what is on, the temperature, or an alert such as an open window or a device that does not answer). Tapped, it opens in place over two columns with the real cards inside, fully usable; the rest of the screen is blurred.
- Group: in Edit, each card has a dot in its corner; with two or more chosen, the pill at the bottom shows Group. The new group takes the place of the first card and the name of the room the cards share.
- One action next to the close button of an open group, chosen in its settings (the one that fits the group is marked as recommended): Brightness, with the same slider as the light card, Turn off everything, or a scene.
- The old vertical, horizontal and grid stacks open as groups. Nothing is rewritten until the Dashboard is saved again.
- In Free layout, while editing, an empty space between cards shows as a dashed box with a ×: the × moves the cards below up, and Undo puts them back.
- The loading placeholder of a small card fits its cell on the phone.

### Alerts and notifications

- One bell, on every page: a number for what needs fixing now and a dot for unread notifications. Its sheet shows Now (the Attention Center, with Snooze and See) and Notifications; an alert that is solved stays as a notification.
- Settings › Alerts and notifications: show alerts in the app, my phones, send a test notification, and for each kind of alert where it arrives (phone and app, app only, never) and when (battery level, door open for how long).

### Rooms and sensors

- Rooms and the Dashboard use the same sensor card, with the colour of its kind (temperature, humidity, air, light, sound, energy, water, weather, signal) on the icon and on the line.

### Irrigation

- On tablets and desktops the page uses the width: the photo and the zones on the left, Next, Conditions and Water on the right.
- The App Gallery name is gone: Irrigation has its own route, and old addresses still work.

### Cameras

- Live video uses the native playback of Home Assistant, with the right availability when a camera is idle.

### Performance

- The chart library is no longer loaded: the CPU chart of Settings and the sidebar sparkline use the chart of Domus. About 100 KB less to download.

## 1.6.2-beta.4 - 2026-12-16

### Device panels

- Media player: a row with Where it plays, Queue, Library, Source and Audio, shown only when the player supports them. On a phone each one opens as a page in place of the player, with ‹ to go back; on tablets and desktops the player stays on the left and one of them is always open on the right.
  - Where it plays: the speakers to group, each with its own volume, and the Spotify devices to move the music to.
  - Queue (Music Assistant): what is playing now and what comes next.
  - Library: what Home Assistant can browse for the player, to play it or add it to the queue.
- Thermostats and air conditioners use a round dial with − and +, the current temperature on the arc and two handles for heat and cool together. The room sheet of Climate uses the same dial.
- Sensors: the chart is the main part of the panel, with the period inside it, the ideal band, the highest and lowest points and the value under your finger. Boilers, freezers and outdoor sensors no longer get room advice.
- People: who is home, who is away with place, time and distance, phone battery, and today's arrivals and departures. Each person has a page of their own.
- Alarm: the shield of the Security page, the arming modes, open doors and windows, the latest events and a link to Security.
- The last card of a panel no longer touches its bottom edge, the ‹ chip of Other is no longer cut, a state is not repeated next to its group title, and the close button of the player sits where it does in the other panels.

### Dashboard

- Edit mode on tablets and desktops keeps the arrangement chip and the other commands on one row; Undo and Redo are in the pill at the bottom with the number of changes, on every screen.
- The title of the Scenes section can be hidden from its appearance settings.

### Irrigation

- The water box of Consumption is there at once while it loads, and says why when the data does not arrive.

### Fixed

- The component reports the same version as the release, so Home Assistant loads the new panel after an update.

## 1.6.2-beta.3 - 2026-12-11

### Energy

- The Energy page now shows live power flows, today's import/export and costs, and seven- and thirty-day history.
- Guided setup helps connect the meter, solar generation, battery and vehicle. Plant, tariff, meter and appliance settings open in the app's shared sheets.
- Choose the appliances to track, compare their energy use and see the rest of the home. Energy can start again from scratch with a recoverable configuration backup.
- The Attention Center warns when grid power approaches or exceeds the configured meter limit; opening the warning leads to Energy.

### Attention Center

- Alert categories and thresholds are saved in the signed-in user's Domus profile and synchronized across that user's devices. Existing browser preferences are imported only by an explicit choice.
- Snoozes survive page reloads and reconnections while entity states load. One hour starts at the click; deadlines refresh immediately while the app is active and when returning to it. After 20:00 the evening option says "Tomorrow evening".
- Irrigation Core faults and unavailable configured valves appear with the same explanations as Irrigation. Mower entities report real error and unavailable states without treating normal activities as faults.
- Snoozes remain local to each device and separate for each user. Reading an alert never operates a valve or a mower.

### Shared interface

- Notifications use the shared responsive sheet, grouped rows and filters. Consumption details use the shared page header, with consistent focus and close behavior.
- Shared controls and status text follow the app's current themes and translations.

## 1.6.2-beta.2 - 2026-12-10

### Fixed

- Rooms: adding accessories works again, from the "⋯" menu and from inside a section. Every change in Home Assistant made Domus think for a moment that it was connecting again: the page went back to loading, the choices in the sheet were lost and, after adding, the whole page seemed to reload. A live connection now stays connected.
- Rooms: the room and status chips no longer show a cut shadow band under them.
- Cards that are on (a stove, a fan, a plug) have the same light shadow as the other cards, without the dark band cut by the edge of the section.

### Changed

- Irrigation: Consumption is redone with the total, the bars of the period and the use of each zone; Activity is a list with one row per watering. Settings, Programs, the notices and the sheet for the old automations use the app's own pieces.
- The Attention Center banner on the Dashboard has the same glass as the phone's navigation bar.

## 1.6.2-beta.1 - 2026-12-10

### Irrigation

- "Set up Irrigation" now opens a guided setup, like Climate: the valves Domus found in Home Assistant, one screen per zone with its name, what it waters and its minutes, the first program with its days and time, the rain sensor, and a summary with "Start Irrigation". What is coming later (pump, valve test, flow, soil sensor, season, rain forecast, lawn mower) is shown as "Coming soon".
- When old Home Assistant automations still open the same valves, the guide offers to switch them off together with the save. They are only switched off, never deleted.
- An Irrigation without zones opens its guided setup instead of an empty page.

### Changed

- "Set up" in Casa opens the guided setup over Casa; closing it leaves Casa as it was. The page of the function opens only after the setup is started.
- Starting a function from scratch goes back to Casa when it is done, where "Restore the setup" is also offered.
- Rooms: the subtitle of a room with no temperature or humidity sensor says "No sensor in this room". The sheets to add and edit rooms and floors use the app's own fields, swatches and buttons.
- Demo: between 640 and 767 px the Demo label sits at the bottom and no longer covers the pencil and the bell.

## 1.6.1-beta.10 - 2026-12-10

### Climate

- "Set up Climate" now opens a guided setup, full screen on the phone and in the middle on the desktop: the system, the devices it found, the rooms, one screen per room with its sensor and device, the temperatures, a ready-made week, how much Domus may do, and a summary with "Start Climate". Domus suggests almost everything; what is coming later is shown as "Coming soon". Closing halfway keeps the answers for next time.

### Start from scratch

- Climate, Irrigation, Security alerts and Waste can start again from scratch, from the bottom of their settings (administrators only). A sheet says what is deleted, what Domus does first (closing open valves, stopping device control or alerts) and what stays in Home Assistant; then the steps tick by one by one.
- Domus keeps a copy for 30 days: "Restore the setup from …" puts everything back as it was.

### Changed

- On the desktop, the sheet of a function in Casa and the update sheet open inside the right column instead of over it.

## 1.6.1-beta.9 - 2026-12-10

### Fixed

- Climate: inside Home Assistant the Domus panel refused every Climate request, so Climate could not be read or set up ("Domus cannot read it" in All functions). Home Assistant must restart once after this update; the self-running update does it.
- Irrigation: starting a program, skipping the next watering and cancelling a skip were refused the same way.
- Settings: the room of each device is read again from Home Assistant.

## 1.6.1-beta.8 - 2026-12-10

### Fixed

- Home: a function Domus cannot read is no longer hidden. It appears under "To check" in All functions, with Try again.
- Home: a function the devices do not allow yet appears under "To add" with what it needs (for Climate: a thermostat, or a temperature sensor and a plug or valve), instead of disappearing.

## 1.6.1-beta.7 - 2026-12-10

### Climate

- Climate is no longer "Coming soon": with a thermostat, Casa offers
  "Set up Climate". The new page shows the mode of the house (with
  "Change" for heating, cooling or off, automatic or manual), what needs a
  look, a tile per room and the schedule of today.
- A room opens its sheet: the reading, the target with − and +, a
  temporary change until the next change, for 1 or 2 hours or until a time,
  "Back to the schedule", the room on or off and "Apply" for the devices
  Domus may regulate.
- Schedules: the week with a bar per day; a day opens its changes (time and
  profile, add, copy to other days), a profile its temperature per room.
- Settings are now sheets: rooms with their main and backup sensors, when a
  sensor counts as broken, humidity and devices; each device with what it
  is, its entity, what it can do, its circuit and "Domus can regulate it";
  device control; the system with boilers, stoves, heat pumps and circuits.
  The first setup starts from the rooms of Home Assistant. Each sheet saves
  on "Done"; the old settings are gone.

### Attention

- On a phone the attention banner leaves a small gap under the top buttons.

## 1.6.1-beta.6 - 2026-12-09

### Updates

- Updating Domus from Settings now runs by itself. "Install and restart"
  asks once, then a full-screen view shows each step as it happens:
  download with its percentage, restart of Home Assistant, wait for Home
  Assistant, open the new version. At the end Domus reloads by itself and
  says "Domus updated to …". If a step stops, it turns red with Close and
  Retry. People who cannot restart Home Assistant see the update as before.
- After a restart Home Assistant no longer leaves you on its own page:
  Domus registers its panel earlier and brings you back as soon as it is
  ready. This works once Home Assistant has been fully reloaded with this
  version; the self-running update starts with the update after this one.

### Dashboard

- Only the new Dashboard remains. A Dashboard saved with the old layout
  starts again from the one suggested for your home (or an empty one, if it
  was empty) and says so once; first setup and "Restore the initial
  Dashboard" save the new layout directly.
- The old cards and the old grid are gone: the Home loads about 60 KB less
  (compressed) and Rooms about 15 KB less.
- Attention: a danger banner sits under the top buttons instead of covering
  them, and on a tablet the Demo label no longer covers "View".

### Panels

- Buttons in device panels are glass, like the controls in the cards: the
  close button, the round buttons at the bottom, the timer times, − and +,
  and "back". Containers, sliders and list rows stay flat; the active choice
  stays filled. The same buttons in the card configurator, "Add" in Edit,
  Settings and Irrigation change the same way.

## 1.6.1-beta.5 - 2026-12-09

### Dashboard

- The Greeting is lower: one row on a phone, 128 px on a tablet or a
  computer. The weather sits at the right of the title, with the chance of
  rain under the degrees; the bar "29° | ☁" and the small row of days are
  gone.
- New Weather card in the colour of the sky, which follows the time of day:
  Mini (degrees and weather), Standard (large degrees, high and low) and
  Wide (the next 5 hours, or the next days when Home Assistant gives only a
  daily forecast). It is in Edit › Add › Sections, and its size is chosen in
  its panel; the old "Shape" choice is gone. The chance of rain is purple,
  as in the Weather panel.
- Scenes: round on a phone, tiles on a computer, with no frame, also when
  the section is added by hand. After a touch they show "Activated" with a
  tick for two seconds, or "Failed" in red.
- Attention: the bar "Needs attention" becomes a banner under the top
  buttons, with a coloured icon (red for a danger, orange for something to
  check, grey for maintenance), one line and "View". It opens the list:
  a sheet on a phone, a window on a tablet, a column on a computer, grouped
  in Urgent, To check and Maintenance. Each item opens its device; "⋯"
  snoozes it (in an hour, this evening, tomorrow morning) or hides it, with
  Undo for 4 seconds. Dangers cannot be hidden and stay at the top of the
  Dashboard. With nothing left the list says "All good".

### Cards

- Sensor cards for all 17 families at 128 px (U×3 and W×3), and U×4 and
  W×4 that fit their 174 px, with short words in Mini.
- At 128 px, climate, lights and calendar have one row of controls under
  the head (U×3 and W×3). The dehumidifier looks like the climate card; at
  128 px its target has no % and no "Dehumidify to".

### Profile

- Personal information, Code and confirmations, Notifications and Activity
  open as sheets over the Profile, each at its own address, with the lists
  of the app.
- Code and confirmations: a "Face or fingerprint" switch; turning it off
  asks with the app's dialog instead of the browser's.
- Notifications: each personal device is a row with its switch and "⋯";
  "Add device" is the last row, and linking a device asks in the app's
  dialog.

### Look

- First setup uses the colours of the app and follows the theme.
- Search fields and drop-down menus look like the rest of the app.
- Sign out, removing or renaming a personal device, the Automations picker,
  a Climate zone and the confirmation of sensitive actions (restore, reset,
  restart) use the app's dialogs and sheets. The confirmation of sensitive
  actions is translated and readable in light mode.

## 1.6.1-beta.4 - 2026-12-07

### Dashboard editing

- Below 1024 px a touch chooses a card instead of opening its options. The
  chosen card is held and dragged; a second touch, or Options, opens the
  panel, where its size is set. The blue dot is gone; the corner to resize a
  card stays on a computer only.
- The chosen card has a bar with its name and icons only: Duplicate,
  Options, the bin (red at the first touch, then it asks) and Redo while
  there is a step to redo. On a phone the bar takes the place of the pill.
- Duplicate puts the copy at the bottom, already chosen, in every size set by
  hand, without moving the other cards.
- Undo and Redo sit together in one capsule in the Edit header.

### Look

- Glass is kept for controls and navigation only, in three strengths:
  control, bar and panel. The side bar is a glass bar with a soft drop on
  the active item.
- Cards and lists are solid surfaces: white in light mode, #1c1c1e in dark
  mode, with a short shadow. Devices that turn on and off are light grey
  while off; sensors, locks, scenes and "Others…" stay white.
- The controls inside cards (round icons, − and +, pills, button grids) look
  like glass without blur: light fill, bright top edge, short shadow; the
  active choice is solid white. On coloured cards, such as climate and lights
  that are on, the glass is light on the colour. The media player buttons
  follow the same look.
- On the Dashboard the cards fade under the controls fixed at the top while
  they scroll. The Demo badge uses the controls' glass, with orange text and
  dot.
- Fields in panels have their own background, so they stay visible in dark
  mode.

### Climate card

- Standard: − and + one above the other, so "Heating to" and the
  temperature are larger and grow with the card.
- Expanded: the quick modes are gone (they stay in the panel). Under the
  target, a row shows the room over the last 6 hours, with the target as a
  dashed line. The row reads Home Assistant once every five minutes at most.
  When the Climate function arrives, a unit it runs on a schedule will show
  the day of that schedule in the same row.
- Without a program and without the room temperature, the Expanded card
  shows the target alone, larger, with larger − and +. A unit that is off
  and has no room temperature shows the target it will go back to.

## 1.6.1-beta.3 - 2026-12-05

### Dashboard editing

- The pencil starts editing at once, with no confirmation. On a phone it sits
  in the Dashboard header beside the bell; on a tablet or a computer it stays
  in the side bar, in the app colour, and becomes Done while editing. It is
  shown only on the Dashboard and only to people allowed to edit it.
- Done saves and leaves; with nothing changed it just leaves. Changes are
  thrown away with "Undo all" in the pill at the bottom, after a
  confirmation. Saving, drafts and recovery work as before.
- While editing, one "Edit" header holds the tools the screen has room for:
  "+" and Done on a phone; Undo, Redo, "+" and Done on a tablet; on a computer
  also the preview menu (This screen / Tablet / Phone). The old top and bottom
  edit bars are gone, and on a phone the navigation bar hides while editing.
- The options of a card open in one panel: a sheet from the bottom below
  768 px, a window in the middle from 768 to 1023 px, and the column at the
  right from 1024 px (it used to start at 768 px). The page never changes its
  width. Sections use the same panel: Scenes have Appearance and Content,
  Greeting has Appearance and Weather.
- The selected card has a blue dot at its top right corner to move it; the
  handle no longer covers the title. The panel preview draws the card as it
  looks on the Dashboard, and removing a card or a section is shown in red.
- "+" and the dashed "Add a card" tile under the cards open Add in the same
  sheet, window or column: tap a type, then a device, and the card lands at
  the bottom, already selected.
- Card arrangement: the old Manual / Automatic becomes Free and Compact, in a
  chip under the "Edit" title with a drawing of each. Free keeps the cards
  where you leave them; Compact moves them up to fill the gaps. Switching to
  Compact closes the gaps at once, as one change Undo takes back. The choice
  is kept on this device; Free is the default.
- Adding or removing a card and then moving another one can be saved: Done no
  longer stops with "the root inventory changed", where the only way out was
  to discard the work. Removing a card no longer moves the other cards with
  the old engine's rule.
- The steps to the new arrangement and the new sizes moved to Settings ›
  Dashboard › Advanced, for those who manage the system. A Demo with nothing
  saved starts with the new arrangement and the new cards, and is not saved
  until Done. Technical labels of the layout engine appear only in
  development builds.

## 1.6.1-beta.2 - 2026-12-02

### Updates

- Settings › Updates and diagnostics recognizes the Domus update offered by
  HACS again, with its dot and its install button. Home Assistant 2026.11 lists
  the HACS update entity of Domus under no integration and with no title: it is
  now recognized by its release page on this repository or by the Domus icon.

### Rooms

- The "Add accessories" row at the bottom of a room is gone: accessories are
  added from the "…" menu at the top of the page.
- Adding, moving and removing accessories use the shared Domus sheets and
  confirmation, as in Security and Settings. The add sheet search reads
  "Search devices".
- While a section is in edit mode, Done is the only way out; Esc ends the
  editing first and leaves the page the second time.
- An empty room says so, with a button to add accessories. A section without
  devices is not shown, so "No lights in this room" is gone, and an empty room
  no longer reads "all off" under its name.

### Demo

- The "Demo · Connect your home" badge steps aside while a dialog, sheet or
  section page is open, so it no longer covers Done or the action bar.

### Releases

- A tag with a pre-release suffix, such as v1.6.1-beta.1, is published as a
  GitHub pre-release and not as the latest release: HACS offers it only to
  those who turn on beta versions for Domus UI.

## 1.6.0 - 2026-12-01

### Availability

- This release includes code and assets for features that are not available yet.
  Their interface stays closed: no module is removed merely because it is not
  available from the interface. No Dashboard storage migration is included.
- Consumption / Energy, Water and Gas remain informational previews with their
  configuration action disabled. Their operational pages are intentionally
  unavailable in this release. Existing saved configuration is not deleted.
  Climate and Automations are presented the same way, as coming in a future
  update: the Climate configuration and the Automation Builder are not reachable,
  and Climate is never shown as an active function. Their code, engines and saved
  data are kept. Utility Room and Pool & Spa remain unavailable.
- Saved legacy Stacks remain visible and their data is preserved, but creation,
  editing and operations that would rewrite their contents are suspended while
  Groups are being prepared. This is a functional limitation compared with
  v1.5.0, not full builder feature parity. No automatic coordinate migration is
  introduced by the release preparation.

### Security and safety

- React Router is updated to 8.5.3, outside the high-severity advisories
  GHSA-2rq8-3rm6-2w8f and GHSA-qhgm-jj2j-75wj that affect 8.0.0 to 8.5.0.
- A Dashboard reset made on another device no longer reloads this device by
  itself. A dialog that cannot be dismissed says so; unsaved local changes are
  discarded only when the user presses Reload, and nothing can be edited or
  republished from the old layout meanwhile. The legacy backend has no atomic
  revision check: a request already sent before the reset can still be written
  after it.
- An Administrator role kept from an older version on an account that is not a
  Home Assistant administrator is flagged again in People and access, so that it
  can be reviewed after upgrading.

### Added and improved

- Updated house, rooms and device interfaces, grouped Settings, entity and device
  details, and floor/room management through Home Assistant registries.
- Personal profiles and devices, notification preferences and self-test, and
  person-based waste reminders. Existing technical notification targets remain
  in use until an administrator explicitly chooses the person-based migration.
- Optional device-local kiosk mode and screensaver, plus administrator-controlled
  tablet charging policies. These are off until configured; kiosk is not a lock.
- Domus roles and permission-aware navigation. Home Assistant remains the final
  authority. Backend enforcement is incremental; device power administration
  requires an HA administrator. Hiding a control is not an authorization boundary.
- Language-specific catalogs and existing on-demand Settings/onboarding loading.

### Fixes

- On a phone, the first-run guide about a device's controls appears above the
  panel instead of under it, so it can be read and dismissed.
- The sensors of the Demo home have a value, so their card and panel no longer
  report that the device is not responding.
- The Grid Engine 2.0 conversion and save messages and the Climate supervisory
  preview are translated (Italian, English, French).

### Irrigation safety

- Legacy scheduler handover requires explicit administrator confirmation. User
  and unrelated registry disables are preserved; Domus ownership and migration
  progress are journaled to support recovery after partial failures.
- The new scheduler remains blocked until the legacy scheduler is safely disabled
  and valve closure is verified. Persisted faults survive restart, block automatic
  and API starts, and require explicit administrative recovery after verification.
- Existing migrated installations and saved irrigation documents remain supported.
  Irrigation is still Beta and must be commissioned on a safe installation.

### HACS review and presentation

- Frontend file existence checks during integration setup run in the HA executor.
- Demo media artwork is bundled locally; obsolete Unsplash URLs were removed
  without relaxing Content Security Policy. The current member position diagram
  does not request CARTO tiles; historic external-map privacy implications are
  documented.
- The presentation build reuses the ten production demo cards through a closed
  mock-only adapter. It excludes the full Dashboard renderer from the site graph
  and restores desktop navigation utilities. Existing budget limits are unchanged.

### Update and rollback

- Back up Home Assistant configuration and Domus data before updating from v1.5.0.
  Install the eventual domusos.zip through HACS and restart Home Assistant. No
  automatic legacy Dashboard cutover is introduced in this release.
- Keep the v1.5.0 package and a pre-update backup. A binary downgrade does not
  reverse configuration changes: restore the matching backup when rolling back.
  See docs/update-and-rollback.md for the recovery procedure.

## 1.5.0 - 2026-10-08

### Added

- Domus Energy Core phase 1: a read-only, vendor-neutral Energy Profile with
  optional grid, solar, home, battery, and wallbox modules. Configured
  modules are distinguished from absent ones and stay visible while offline.
- Energy sensors are normalized to W and % without turning missing data into
  zero, accepting cumulative energy as power, or guessing signed flow
  direction. Derived home consumption is labelled and computed only from
  complete, coherent flows.
- Assisted discovery proposes energy sensors from Home Assistant metadata and
  the Energy dashboard configuration, and reports ambiguous matches for
  confirmation instead of configuring them.
- The Energy page in Consumi now shows the configured installation with real
  Home Assistant values: only the modules that exist, offline modules kept
  visible, and every value marked as measured or derived.
- Administrators can set up and change the energy installation with a guided
  four-step flow (detection, bindings, preview, save) directly on the Energy
  page, without reloading the integration.

- The Energy page is redesigned around a 3D render of the home that matches
  the configured hardware, with subtle live energy flows, a card per
  component, and prepared history and analysis sections that clearly state
  what is not available yet.
- An _Impostazioni Energia_ page replaces the wizard after the first setup:
  it lists the configured modules with their sensors for inline editing and
  re-detection, and stores the electricity tariff (single, two-band or
  three-band ARERA prices, fixed monthly fee, VAT and export price). The
  Energy page shows the current band and its price. The first guided setup
  offers the same tariff fields as an optional step that can be skipped.
- The guided setup asks for the plant type on illustrated tiles (grid only,
  photovoltaic, battery, wallbox and their combinations, or _Altro_ for
  manual setup) and then, on its own step, only for the sensors that type
  needs. A detected plant is summarised with its matched
  entities so it can be confirmed in one step.
- The Energy page lists self-consumption, self-sufficiency, costs, savings and
  the comparison with the previous period as coming soon; no period figure is
  computed on the page.
- Energy components open a details sheet with live figures, estimated power
  paths, the grid's current band and hourly cost and the sensors;
  administrators can jump from there to that module's settings.
- Domus Energy reads installations with several inverters, batteries,
  wallboxes or meters per module. Each device is normalized on its own and the
  module total is their sum, a configured total sensor, or for batteries a
  capacity-weighted charge level. A total missing some devices is reported as
  partial, with how many devices contribute, instead of being shown as
  complete; the live state also lists every device. Existing single-device
  installations read exactly as before.
- Energy meters declared in the energy installation (grid import and export,
  production, consumption, battery charge and discharge, wallbox) are checked
  against Home Assistant's long-term statistics: valid, waiting for their
  first statistics, unavailable, unknown or incompatible. A power or
  temperature sensor is refused as an energy meter, while a meter that is new
  or temporarily unavailable, or a stopped Recorder, never blocks a save.
- Energy detection also proposes installations with several inverters,
  batteries and wallboxes, each with its power sensors and energy meters,
  from the Energy dashboard, the Home Assistant devices and, with low
  confidence, names. Tariff-band meters, plant totals and sensors that could
  overlap are reported for confirmation instead of being summed, and a new
  detection on a configured installation only suggests additions, never
  replacing names, ids, sensors or conventions already chosen.
- The Energy page shows installations with several inverters, batteries or
  wallboxes: each component's details list its devices with their own
  values and states, the total sensor apart from them, and where each value
  comes from (measured, sum of devices, weighted average). A total missing
  some devices says how many report instead of showing their sum as the
  total. Single-device installations look as before.
- *Impostazioni Energia* edits multi-device installations: names, power
  sensors, sign conventions, energy meters with their verification and
  battery capacities, with a confirmation before removing a device. Every
  save sends the whole installation and keeps the tariff.
- The guided Energy setup configures installations with several inverters,
  batteries, wallboxes and meters, for a first setup or on an existing one:
  each detected device, new sensor, correction or total is added only on
  request, sensors are chosen from a searchable list that leaves out
  incompatible ones, and a summary lists every change and asks to confirm
  unverified meters, summed tariff-band meters and removals before saving.
- The guided Energy setup is now a step-by-step configurator in plain words:
  a welcome, the components of the home as illustrated cards, a detection
  summary per component (ready, to check, waiting, not found), one screen
  per component with device cards and their live readings, recommended
  sensors to accept or change, the sign of a signed meter asked as a simple
  question with a picture, a history step that explains energy meters and
  can be skipped, a visual final check and a confirmation screen. Technical
  names stay available under _Dettagli tecnici_ and _Configurazione
  avanzata_, and the energy settings use the same device cards.
- Domus Energy can read the energy history of the installation from Home
  Assistant's long-term statistics: production, home consumption (measured or
  computed from complete meters only), grid import and export, battery charge
  and discharge and wallbox, by hour, day, week or month in the Home Assistant
  time zone, also per device. Missing data stays missing instead of becoming
  zero, tariff-band meters are summed only when all of them report, and a
  total meter is never added to its devices. Nothing is stored by Domus.
- The _Andamento_ section of the Energy page shows that history for the last
  24 hours, 7 or 30 days or 12 months: consumption, photovoltaics, grid import
  and export, battery charge and discharge and car charging, only for the
  hardware that has energy meters. Missing hours leave a gap instead of a
  zero, incomplete data and the hour, day or month still in progress are
  marked, a calculated consumption is labelled, and times follow the Home
  Assistant time zone. A plant without meters, meters without statistics yet
  and an unavailable Recorder each get their own message while the live view
  keeps working. The history is read when the page opens or the period
  changes, never on every power change.
- Waste collection can be configured from _Settings > Home_ with fixed weekly
  or multi-week schedules, Home Assistant calendar sources, aliases, special
  dates, per-type icons and colors, and a seven-day preview. Collections are
  published as separate read-only rows in the Domus calendar, including when
  several types are collected on the same day.
- Optional waste reminders run inside Home Assistant at the chosen time on the
  evening before collection. One message aggregates every type due, can target
  one or more notification services, and is suppressed when a configured
  calendar source is unavailable rather than sending incomplete information.
- The public presentation site now includes dedicated Energy and project-update
  sections, derives its card totals from the product catalog, lazy-loads the
  interactive demos, and ships optimized local imagery with automated desktop,
  mobile and performance checks.

### Changed

- The release check now budgets the real cost of each part of the app instead
  of mainly the total: startup, Home, each section opened from Home and each
  on-demand feature (Energy setup and settings, card catalog, sidebars, members
  map), raw and gzip, on the build's module graph. Limits are versioned and
  documented in `docs/performance-budget.md`; the total cap moves from 5.52 MB
  to 6.2 MB because the growth since then is code loaded only when needed.
  The check also rejects circular imports between chunks, and a smoke test
  now opens the distributed production build (Home, Consumi and Energia)
  before the end-to-end suite.
- The presentation website is no longer bundled into the dashboard: the
  internal `/beta` address of the Home Assistant panel is gone, and the site
  is built on its own with `npm run build:site` (now checked in CI). The
  dashboard bundle shrinks by about 100 KB.
- Energy values report whether their sensors are still updating: a value
  without a report for 30 minutes (3 hours for battery charge) keeps its
  reading and is shown as not updated since then, never as zero.
- Small negative solar readings at night (down to −50 W) and small balance
  deficits from sensor timing now read 0 W instead of making the
  photovoltaic invalid or the home consumption incoherent; larger values are
  still reported.
- Energy source splits and flows say when they are calculated from the
  meters and when they are only an estimate; the grid's hourly cost includes
  the tariff's VAT.
- The Energy house renders download as AVIF or WebP, about 97% smaller than
  the PNG originals, which remain as fallback.
- The Energy page no longer shows generated charts, sample metrics, or
  demonstration devices.
- Energy components are shown as compact tiles, two by two beside the house
  on desktop, instead of a full-height column of cards.
- Third-party license notices are kept once per bundle file instead of once
  per icon module, reducing the frontend size by about 35 KB.
- The energy installation is saved in a new storage format
  (`domusos.energy.v2`) from the first change made after updating; until
  then the existing configuration is read as is and nothing is written. The
  previous document is kept unchanged, so going back to an older Domus UI
  restores the installation as it was before that first change.
- Calendar and waste settings use a seven-day strip, preserve each waste
  type's icon and color in cards and contextual panels, expose friendly
  notification targets, and warn before discarding unsaved changes.

### Fixed

- Press-and-hold on mobile now opens the contextual panel for Light, Calendar
  and the other dashboard cards without firing the Light toggle. Sliders and
  operational controls keep ownership of their own touch gestures.
- Manual release packages can carry an explicit SemVer build identifier, and
  the HACS archive now updates both root-level version files and excludes an
  already-built frontend directory instead of packaging stale assets.
- Portalled dropdowns and responsive confirmation dialogs inherit the active
  dashboard theme and keep their actions reachable on small screens.
- `source-map-js` is updated to 1.2.2 and Vitest to 4.1.11, resolving the
  dependency advisories reported by the release audit without adding runtime
  packages to the Home Assistant distribution.

## 1.4.0 - 2026-10-01

### Added

- A Domus Core runtime foundation inside the Home Assistant integration, with
  typed context providers, capabilities, decisions, action outcomes, an event
  bus, and durable audit primitives for future server-side features.
- Local development and preview automatically use the optional mkcert
  certificate pair in `.cert/`, while CI and developers without certificates
  continue to use HTTP.
- Lazy-loading failures now stay inside a localized recovery boundary instead
  of replacing the dashboard with a permanently incomplete screen.

### Changed

- Onboarding, setup persistence tools, the dashboard catalog, and contextual
  device controls are loaded only when needed. MapLibre remains outside the
  Home critical path and is downloaded only when a member location map opens.
- Bundle validation now measures the complete Home critical path and the full
  members-map lazy path, including required shared chunks, instead of checking
  individual files only.
- Release packaging builds with a neutral CSP environment and verifies that
  standalone and HACS artifacts contain the same distribution policy.

### Fixed

- The Members card and People panel preserve people that have trackers but no
  current coordinates, while loading the map only when a usable location is
  available.
- The members map no longer remains in an opening loop when MapLibre reports
  recoverable tile or style activity. Blocking initialization errors still
  produce an explicit retry state.
- CARTO map resources are allowed by default in production and HACS CSP only
  through `img-src` and `connect-src`; no personal Home Assistant origin,
  wildcard, media permission, or CARTO WebSocket permission is embedded.
- Playwright follows the local HTTPS origin when mkcert certificates are
  present, keeping OAuth callbacks and absolute navigation URLs aligned with
  the test server.

### Validation

- The release gate passes TypeScript, 946 unit tests, the production build,
  dependency audit, bundle budgets, and 75 Chromium end-to-end scenarios.
- The complete Home critical path is 1.94 MB raw / 0.55 MB gzip. The separate
  members-map lazy path is 3.82 MB raw / 1.07 MB gzip.

## 1.3.0 - 2026-09-28

### Added

- Manage Home Assistant people from Settings > People and access > Members
  (administrators only):
  - link a Home Assistant login to a person, or unlink it. The link dialog
    only offers people without an account and highlights the one with the
    same name. Unlinking never deletes the Home Assistant user;
  - create a person, optionally linked to a login without a person, or
    straight from an account row with its name prefilled. Duplicate names are
    blocked;
  - rename a person and add, change, or remove its photo. Photos are cropped
    to a centered square, resized to 512 px, and stored in Home Assistant like
    the Home Assistant frontend does. The entity id never changes, so
    automations keep working.
- The updated panel bridge (protocol 5) adds the `person_links`,
  `person_create`, and `person_picture` capabilities. It allows `person/update`
  and `person/create` for administrators, and photo uploads of JPEG, PNG, or
  WebP images up to 5 MB. With an older bridge the corresponding actions are
  simply hidden.

### Changed

- Members, Guest access, and Sharing are now pages of their own under
  `/settings/access`, with the same header as the other settings pages: one
  title and a single back button, instead of a second title and back link
  inside the page.
- Link, unlink, create, and edit actions use compact icon buttons with
  tooltips.
- The installation guide and README explain the most common reason Domus UI
  does not appear under Add integration: the repository was added to HACS as
  Dashboard instead of Integration, or Home Assistant was not restarted.

### Fixed

- The Members card and Settings > Access now list house members from Home
  Assistant people. A person and their login are shown once, and system or
  disabled accounts are hidden. Logins without a person appear in a separate
  "Accounts without a person" section.
- In Edit Mode on desktop, cards can be dragged with the mouse again while
  previewing the tablet or mobile breakpoint.
- Developer mode is now off by default for everyone and can only be turned on
  from Settings. It is stored on the device only, is no longer synchronized or
  included in backups, and requires the developer permission. Users who had it
  on need to enable it again once.
- Option lists in the person dialogs no longer overflow the dialog on long
  labels.

### Validation

- Added unit coverage for house member selection, linking, creating, renaming
  people and their photos, the panel bridge allowlist and image upload
  checks, the house access routes, and the developer mode default, plus an
  end-to-end test for mouse dragging in compact previews.
- The total bundle budget grows by 50 KB for Home Assistant people management.

## 1.2.1 - 2026-09-25

### Fixed

- Domus UI now falls back to English when neither Home Assistant nor the
  browser uses a language it ships (for example German, Spanish, or Dutch).
  These installations previously opened the first-run setup and the whole
  interface in Italian. Italian and French keep their own translations, and a
  language chosen in Profile still takes precedence.

### Project

- New presentation website, in Italian and English, built from the real
  Domus UI cards with demo-only data. It ships as a separate static build
  (`npm run build:site`) and is not part of the Home Assistant package.
- Added a "Support Domus UI" section to the README and a Sponsor button on the
  repository.

### Validation

- Added unit coverage for browser-language detection and the English fallback.
- The release workflow verifies TypeScript, unit tests, production build,
  bundle budgets, dependency audit, Chromium end-to-end tests, HACS packaging,
  checksums, and generated English release notes.

## 1.2.0 - 2026-09-23

### Added

- A native editable `calendar.domus_ui` entity backed by versioned Home
  Assistant storage, so users can create calendar events without installing an
  external calendar provider.
- A responsive Calendar Card with Mini, Standard, and Expanded presets. It
  shows the nearest event in compact layouts, a localized week strip, and
  progressively more events when additional rows are available.
- Direct support for existing Home Assistant `calendar.*` entities, including
  live agenda subscriptions and create, update, or delete actions whenever the
  selected integration exposes the corresponding Home Assistant features.
- Read-only irrigation schedule events in Calendar. Their source of truth stays
  in Domus Core Irrigation, preventing duplicate or conflicting schedules.
- Italian, English, and French Calendar labels, empty states, editor controls,
  validation messages, and Demo data.
- Adaptive Mini, Standard, and Expanded sizing for Cover, Fan, and Humidifier
  cards, alongside the existing Light Card implementation.

### Improved

- Light, Cover, Fan, and Humidifier cards now use deterministic responsive
  matrices across mobile, tablet, and desktop while their content adapts to the
  actual card container.
- Compact controls, sliders, mode selectors, padding, corner radii, and
  theme-aware selection accents are visually consistent across adaptive device
  cards.
- Fan and Humidifier Standard cards expose one useful control in narrow
  layouts; Expanded cards reveal the additional supported controls without
  relying on viewport-only breakpoints.
- The Calendar Card grows its visible agenda progressively when the user adds
  rows, instead of leaving the additional space empty.
- Home Assistant panel navigation validates and forwards Calendar
  subscriptions and event commands through the existing authenticated bridge.

### Fixed

- `Return to Home Assistant` now resolves the native Overview path reliably
  without changing the user's Domus UI startup preference.
- Saved dashboards created by a newer local development build continue to load
  safely on an older installed frontend when a card capability is not yet
  available.
- Intermediate segmented slider steps no longer round the internal edge, which
  keeps Fan and Humidifier controls visually continuous.

### Validation

- Added frontend coverage for Calendar queries, subscriptions, adaptive
  variants, progressive event capacity, panel bridge validation, and device
  card sizing contracts.
- Added Home Assistant tests for the Domus UI Calendar store, entity lifecycle,
  editing, irrigation projection, and persistence.
- The release workflow verifies TypeScript, unit tests, production build,
  bundle budgets, dependency audit, Chromium end-to-end tests, HACS packaging,
  checksums, and generated English release notes.

### Known limitations

- Recurring-event authoring, multi-calendar aggregation, and the advanced
  month interaction remain planned for a future Calendar iteration.
- Irrigation entries shown in Calendar are intentionally read-only and must be
  changed from Domus Core Irrigation.

## 1.1.0 - 2026-09-21

### Added

- Developer-only **Adaptive card sizing** option in Advanced settings. The
  preference is stored locally per device, defaults to Adaptive, and can switch
  supported cards back to the Legacy sizing engine without changing shared
  Home Assistant layout data.

### Improved

- Light Card preset sizing now uses the selected runtime engine only when the
  user explicitly applies Mini, Standard, or Expanded. Existing cards, manual
  resize values, stacks, and saved dashboards are left untouched.
- Unsupported card types remain on the Legacy sizing path even when Adaptive is
  enabled, preparing a conservative one-card-at-a-time rollout.

### Fixed

- Domus UI now survives shared layouts saved by a newer local development build
  when an older Home Assistant installation does not yet know a widget kind or
  card capability. Unknown card kinds fall back to safe Sensor sizing instead
  of crashing with `resolveDisplayVariant` errors.
- Invalid local card-sizing preferences are repaired safely to Adaptive.

### Validation

- Added unit coverage for local card-sizing preferences, Developer Mode
  visibility, runtime engine selection, unsupported-card fallback, missing-grid
  fallback, and future widget-kind compatibility.
- Verified targeted unit tests, TypeScript check, and production build.

## 0.1.0 - 2026-09-14

### Stable scope

- Domus UI reaches its first stable release for the Home dashboard and visual
  builder, Rooms, Security, Consumption, Profile, Settings, shared layouts,
  backups, revision history, and the HACS installation lifecycle.
- Italian, English, and French remain supported across the stable routes,
  onboarding, dialogs, contextual controls, errors, and accessible labels.
- Incomplete workspaces remain unavailable behind an explicit `Coming later`
  screen instead of exposing partial controls.

### Added

- A per-user Home Assistant startup preference in Profile. Users can choose to
  open Domus UI after signing in without changing other frontend preferences;
  disabling it restores the previous available panel or the Home Assistant
  system default.
- A separate `Return to Home Assistant` action in the desktop/tablet sidebar
  and mobile drawer. It opens the native Home Assistant Overview without
  disabling the Domus UI startup preference or disconnecting the account.
- The same return action is available during local development when Domus UI is
  connected to a real Home Assistant instance.

### Improved

- The panel bridge now exposes an explicit, allowlisted host-navigation
  capability and keeps iframe navigation separate from WebSocket commands and
  stored frontend preferences.
- Public documentation, installation guidance, release notes, and feature
  status now distinguish the stable Domus UI surface from features that are
  still in Beta or planned.

### Validation

- TypeScript, unit tests, production build, bundle budget, dependency audit,
  release packaging, and Chromium end-to-end tests are required by the release
  workflow before GitHub and HACS assets are published.
- The Home Assistant panel bridge distribution contract verifies that the
  navigation action is present in the generated HACS frontend bundle.

### Known limitations

- Domus Core Irrigation remains explicitly in Beta while additional real-world
  actuator and failure-path validation continues. It is not part of the stable
  unattended-operation guarantee.
- Automations, Utility Room, Pool & Spa, Calendar, Map, Lists, QR sharing,
  device profiles, and Domus Core Security remain planned or `Coming later`.
- Domus UI is not a certified alarm, security, irrigation, or safety system.

## 0.1.0-beta.15 - 2026-09-14

### Added

- **Domus Core Irrigation**, an authoritative server-side irrigation engine
  built directly into the Domus UI Home Assistant integration. Schedules,
  safety timers, queues, and active sessions now continue to run when every
  browser and Domus UI screen is closed.
- A versioned Home Assistant Store for irrigation configuration and runtime
  state, with optimistic revisions and idempotent command identifiers.
- Authenticated WebSocket commands and native Home Assistant actions for
  starting or stopping a zone, stopping the complete system, and pausing or
  resuming irrigation. Action descriptions are available in Italian, English,
  and French.
- A server-owned scheduler using Home Assistant local time, duplicate-run
  protection across daylight-saving transitions, configurable concurrency,
  and a FIFO queue when all available slots are occupied.
- A compact activity card on the Irrigation overview and a dedicated Activity
  page for completed, stopped, skipped, interrupted, and failed sessions.
- A guided migration for configurations created by earlier Domus UI betas. Only
  recognizable legacy irrigation automations are disabled and presented for
  review and manual removal.
- A localized end-of-onboarding choice between keeping the prepared starter
  dashboard and beginning with an intentionally empty canvas, plus an explicit
  starter-template restore action in Settings.
- A redesigned contextual Weather experience with hourly or daily temperature,
  animated humidity, pressure, UV, wind, sunrise/sunset, localized conditions,
  and capability-based modules that disappear when data is unavailable.

### Safety and reliability

- Real irrigation zones accept only `valve.*` and `switch.*` actuators;
  `input_boolean.*` remains isolated to Demo mode.
- Manual and scheduled sessions have a server-side deadline and watchdog, with
  configurable durations from 5 to 60 minutes.
- Parallel operation defaults to one zone and requires an explicit hydraulic
  capacity acknowledgement before a higher limit can be saved.
- Rain protection is fail-closed when enabled: an unavailable rain sensor blocks
  new starts and closes active zones. Rain during a cycle can either stop it
  immediately or allow the active cycle to finish.
- Pause closes active actuators while preserving remaining time for an explicit
  resume. Stop closes everything, clears queued work, and blocks schedules until
  the system is enabled again.
- Failed actuator confirmation is retried; an unconfirmed close moves the engine
  to `fault` and creates a persistent Home Assistant Repair issue.
- Integration reloads and Home Assistant restarts never resume old cycles:
  previously active actuators are closed and their sessions are recorded as
  interrupted.
- Owner/Admin permissions protect configuration changes, while every operational
  command re-checks the Home Assistant user's permission for its actuator.

### Improved

- Irrigation configuration, rain-protection changes, sessions, countdowns,
  queue state, and anomalies synchronize between open clients through push
  updates instead of browser polling.
- New zones can be prepared while other zones are running; changes that would
  affect an active actuator or live safety policy are rejected with a clear,
  localized explanation.
- Manual zone controls now expose queued, opening, running, closing, and paused
  states consistently with the server, including remaining-time countdowns.
- Consumption history is loaded on the overview as well as the detailed page.
  Its chart now has stable dimensions and uses a per-user, per-server session
  cache so known data renders immediately while stale values refresh in the
  background.
- Irrigation overview spacing, warning banners, configuration access, calendar,
  zone cards, activity history, and responsive mobile/desktop layouts have been
  refined.

### Fixed

- Opening Irrigation now always starts from the Overview instead of reusing a
  stale nested route such as Consumption.
- Rain-protection changes now propagate live to other open Domus UI clients.
- Paused sessions retain their backend remaining time instead of resetting the
  zone timer in the interface.
- Safe zone additions are no longer blocked merely because another zone is
  currently irrigating.
- Irrigation command failures now surface the reason returned by Home Assistant
  instead of a generic API error.
- The overview consumption bars no longer collapse inside an auto-sized card.

### Validation performed

- Real Home Assistant checks completed with a `switch.*` actuator and a binary
  rain sensor: configuration persistence, reload, manual start/stop, rain block,
  rain interruption, single-slot FIFO queue, parallel capacity, global
  pause/resume, and live multi-client rain-setting synchronization.
- Automated backend coverage includes Store normalization, revisions,
  idempotency, WebSocket and action routing, permissions, scheduling, queueing,
  rain policies, actuator timeouts, close retries, fault recovery, reload, and
  restart safety.
- Frontend coverage includes migration, unavailable backend, configuration
  conflicts, active-session editing, countdown behavior, activity history,
  consumption caching, and Italian/English/French interface contracts.

### Known limitations

- This first Core release does not yet include pump control, flow monitoring,
  weather- or soil-based automatic adjustment, Cycle & Soak, or robot lawn
  mower support.
- A host power outage cannot close a powered valve while Home Assistant is
  offline. Critical installations still require a hardware auto-off or local
  watchdog and should not rely solely on beta software.

## 0.1.0-beta.14 - 2026-09-07

### Added

- Essential multilingual experience in Italian, English, and French, with the
  initial language detected from Home Assistant or the browser and an explicit
  per-device language selector in Profile.
- Complete translations for onboarding and reconnection, Home, Rooms,
  Settings, App Library, and the Irrigation workspace, including their nested
  pages, dialogs, empty states, errors, and accessible labels.
- Localized `Coming soon` protection for routes that are not ready to offer a
  consistent translated experience yet.
- English release notes generated automatically for GitHub and the HACS update
  preview, plus a French Home Assistant Config Flow translation.

### Improved

- Home Assistant entity states, dates, times, and numbers now follow the active
  language without changing user-defined entity, device, area, or person names.
- Apple devices now use the native system font stack consistently with Windows
  and Android.
- App Library and Irrigation navigation, configuration, calendar, consumption,
  zone management, and demo previews now share the same localization contract.
- Release checks now audit untranslated strings and test a deterministic Italian
  browser locale while retaining explicit English and French coverage.

### Fixed

- Compatibility with Home Assistant versions that do not expose
  `frontend.async_panel_exists` through the same API.
- Tablet navigation no longer maps the App Library icon to the Home route when
  the sidebar switches to its compact layout.
- Legacy test selectors and accessibility contracts now follow the localized
  navigation and control labels.

## 0.1.0-beta.13 - 2026-09-01

### Added

- Integrated Support & feedback center with direct access to bug reports,
  feature requests, Discussions, and local diagnostics.
- Contextual help in Rooms device lists explaining selection, long press, and
  section customization.
- Explicit choice when removing a stack: keep its cards on the canvas, remove
  them with the stack, or cancel.

### Improved

- More compact and complete desktop/tablet sidebar on intermediate viewports.
- Smoother Rooms header while scrolling, compatible with touch dragging.
- Grid and horizontal stacks now derive automatic width from their content and
  respect the configured column count in manual mode.
- Favorites stacks populate automatically without removing cards that were
  already placed manually on the canvas.
- Public repository assets and documentation aligned with the Domus UI brand
  and the HACS information view.

### Fixed

- The System section now always opens at the top of the page.
- README images render correctly in the HACS information view.
- Cards at the bottom of stacks are no longer clipped, and automatic layouts
  no longer leave unused horizontal space.
- Stack removal now requires an explicit decision, preventing accidental loss
  of contained cards.

## 0.1.0-beta.12 - 2026-08-31

### Changed

- The public product name is now **Domus UI**, better reflecting its role as a
  Home Assistant dashboard and builder.
- The public repository was renamed to `Mattia2399/DomusUI`; GitHub preserves a
  redirect from the previous address.
- Panel title, Config Flow, HACS, onboarding, documentation, and user-facing
  messages now use the new brand consistently.
- `domusos` remains the compatible technical domain for the integration,
  storage, internal URLs, and HACS package; existing layouts require no
  migration.
- Added 256/512 px icons and documentation for Home Assistant brand assets.

## 0.1.0-beta.11 - 2026-08-28

### Improved

- New responsive promotional image for the GitHub repository and HACS page.
- Complete separation between Demo fixtures and real data: cards, catalog, and
  panels no longer use simulated values in a Home Assistant session.
- Rooms keeps separate preferences for Demo and real homes and no longer
  invents rooms when Home Assistant exposes no areas.
- Nested Consumption pages now use the shared nested-page header.
- Security logs are empty in real homes and explicitly marked as demonstrative
  in Demo mode.

### Fixed

- Stacks preserve their configured width when a Light changes state. Automatic
  expansion can use more rows without resizing adjacent cards or changing the
  persisted layout.
- Light panel no longer crashes for entities without `hs_color`.
- Real cards no longer inherit capabilities or fallback values from Demo mock
  entities.
- Minor responsive alignment fixes for Light, Climate, Consumption, and App
  Library.

## 0.1.0-beta.10 - 2026-08-28

### Added

- Irrigation redesigned as an independent responsive workspace with Overview,
  Zones, Calendar, Consumption, and shared home configuration.
- Guided setup for valves, weather sensors, soil sensors, and meters, with
  suggestions based on available Home Assistant entities.
- Real consumption history for 7 days, 30 days, and 12 months, including data
  caching and refreshes that preserve existing values instead of showing `N/A`.
- Clearly separated Demo mockups for Utility Room and Pool & Spa.
- Recognition of an existing shared Domus UI configuration from a new origin,
  including `localhost`, avoiding repeated setup for the same home.
- Roadmap for a server-side irrigation engine with scheduler, watchdog, safe
  recovery, and fail-closed controls in the HACS integration.

### Improved

- Panel/iframe onboarding now distinguishes a new home from an existing Domus
  UI installation.
- Mobile and desktop App Library layouts, contextual navigation, and immersive
  pages.
- Irrigation sensor formatting with consistent rounding and readable units.
- App configuration is shared through Home Assistant while the browser remains
  a local cache.

### Fixed

- Scenario card removal from the Builder.
- Shared configuration recovery and panel-bridge allowlist for new
  initialization and reset flows.
- Mobile padding, loading states, and Consumption card updates.

### Known limitations

- Irrigation beta does not yet replace an autonomous controller with a
  server-side watchdog. Manual commands must be supervised, and beta scheduling
  must not be the only safeguard for a real installation.

## 0.1.0-beta.9 - 2026-08-25

### Added

- Authoritative shared reset with blocking progress and Home Assistant storage
  verification.
- Synchronized reset tombstone preventing secondary browsers and devices from
  republishing obsolete layouts.
- Local reset recognition preventing loops in the new onboarding flow.

### Fixed

- Reset removes layouts, history, caches, drafts, and card secrets without
  treating an intentionally cleared store as a first migration.
- Secondary devices keep Home Assistant credentials, passkeys, and personal
  preferences when applying a global reset.
- Panel bridge now validates the reset marker through a strict schema and
  allowlist.

## 0.1.0-beta.8 - 2026-08-25

### Fixed

- Panel registration is compatible with current and future Home Assistant APIs.
- `handle_safe_area` is passed only when supported by the installed Home
  Assistant version.

## 0.1.0-beta.7 - 2026-08-25

### Fixed

- Home Assistant manifest aligned with Hassfest, including local-push IoT class
  and ordered keys.
- YAML configuration explicitly excluded for the Config Flow-only integration.
- Added the Hassfest workflow required for submission to the public HACS store.

## 0.1.0-beta.6 - 2026-08-25

### Added

- Public **DomusOS** identity applied to the app, GitHub project, Home Assistant
  panel, and HACS distribution.
- HACS integration with Config Flow and automatic panel registration.
- `domusos.zip` release package, HACS validation, and tag-based automated
  publishing.
- Complete GitHub README with real screenshots, page matrix, and HACS
  installation.
- Shared `Coming later` state for unfinished features.

### Fixed

- The `dist` build now includes `ha-dashboard-builder-panel.js`, preventing
  partial updates between the app and iframe bridge.
- App and bridge declare protocol and persistence capabilities so mismatched
  versions can be diagnosed.
- Edit Mode reports specific errors for outdated bridges, insufficient
  permissions, conflicts, or unavailable HA storage.
- Updated `js-yaml` and `nanoid` to versions resolving release-gate advisories.

## 0.1.0-beta.5 - in preparation

### Improved

- Greeting is now a stable home summary without duplicating weather and values
  from individual cards.
- Mock weather is restricted to Demo mode and explicit mockups.
- Separate states for unconfigured weather and Home Assistant offline.

### Fixed

- Removed artificial forecasts when Home Assistant returns no forecast data.
- Weather card and panel now show explicit unconfigured, offline, and forecast
  unavailable states.

## 0.1.0-beta.4 - in preparation

### Fixed

- Correct active state for desktop navigation, mobile drawer, and bottom bar
  while running inside the iframe panel.
- Explicit initial Home route for internal panel navigation.
- Nested route matching now uses the effective React route rather than the
  iframe's static URL.

## 0.1.0-beta.3 - in preparation

### Fixed

- Added `config/area_registry/list` to app and panel-bridge allowlists.
- Organize can once again read the area registry through the panel.
- App and bridge are distributed together in one versioned directory for
  atomic updates and rollback.

## 0.1.0-beta.2 - in preparation

### Added

- Mandatory welcome screen for every new installation, including the Home
  Assistant panel.
- Automatic Home Assistant session detection after choosing to connect a home.
- Timed fallback to classic setup when no home is detected.

### Fixed

- Migration for panel installations left in the old intermediate `detected`
  state.
- Responsive tests updated for the new connection flow.

## 0.1.0-beta.1 - technical baseline

### Added

- Initial onboarding with isolated Demo mode, OAuth, and panel-bridge detection.
- Explicit confirmation of the home detected inside iframe/panel installations.
- Centralized permissions, fail-closed behavior, and local confirmation for
  sensitive actions.
- Backups, restore, reset, and recovery snapshots without secrets.
- Shared command coordinator with pending, confirmation, timeout, and rollback.
- Undo/redo, responsive preview, and editor save status.
- Shared Glass components and semantic theme system.
- Installation, update, rollback, and security documentation.
- Versioned distribution package with manifest and SHA-256 checksums.

### Changed

- Updated React and React DOM to 19.2.8.
- Updated React Router to 8.3.0.
- Aligned the `panel_custom` name with the Web Component registered by the
  bridge.
- Made application routes immutable through a central registry.
- Reduced MainBoard and split responsibilities into dedicated controllers and
  services.
- Migrated Sensor, Light, and Switch to the first container-owned phase.

### Security

- Tokens, PINs, codes, passkeys, and local snapshots are excluded from backups
  and synchronization.
- One-time OAuth state with expiration and same-origin return URL.
- Same-origin panel bridge with allowlist and request/response correlation.
- Production CSP without `unsafe-eval`.
- Alarm and Lock share one gate and do not display negative validation before
  submitting a command.

### Known limitations

- The beta is not a certified security system.
- Calendar, Map, Lists, and the official app are not yet available.
- Advanced hardware testing for Climate, Cover, Vacuum, and some Lock/Alarm
  capabilities is still incomplete.
- The bundle remains within the blocking limit but needs additional code
  splitting.
- The final anti-clipping matrix will resume after the container-query pause.
