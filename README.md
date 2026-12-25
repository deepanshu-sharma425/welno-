<p align="center">
  <img src="assets/icon.png" width="96" alt="Welno icon: a red W made of dots inside a ring">
</p>

<h1 align="center">Welno</h1>

<p align="center">
  Log your workouts and food, see which muscles are ready to train, and find out what you really burn.<br>
  For Android phones and the web.
</p>

<p align="center">
  <a href="https://welno.expo.app"><b>Open the web app</b></a> ·
  <a href="#install-it">Install it</a> ·
  <a href="#run-it-yourself">Run it yourself</a> ·
  <a href="#how-the-numbers-are-worked-out">How the numbers work</a>
</p>

<table>
  <tr>
    <td><img src="docs/screenshots/welcome.png" width="200" alt="Welcome screen with a turning 3D dumbbell"></td>
    <td><img src="docs/screenshots/home.png" width="200" alt="Home screen with the streak in the top corner, activity rings, calories and minutes"></td>
    <td><img src="docs/screenshots/workout.png" width="200" alt="A workout in progress with a new record and a rest timer"></td>
    <td><img src="docs/screenshots/recovery.png" width="200" alt="3D body with every muscle drawn, showing which are tired and which have recovered"></td>
  </tr>
  <tr>
    <td align="center">Welcome</td>
    <td align="center">Home</td>
    <td align="center">Logging a workout</td>
    <td align="center">Recovery</td>
  </tr>
</table>

## Contents

- [What it does](#what-it-does)
- [More screenshots](#more-screenshots)
- [Install it](#install-it)
- [How the numbers are worked out](#how-the-numbers-are-worked-out)
- [How it’s built](#how-its-built)
- [Run it yourself](#run-it-yourself)
- [Release it](#release-it)
- [Project layout](#project-layout)
- [Server and database](#server-and-database)
- [Tests](#tests)
- [Privacy and permissions](#privacy-and-permissions)
- [Not built yet](#not-built-yet)
- [Sources and thanks](#sources-and-thanks)

## What it does

**Train**

- Log sets, drop sets, holds, and walks and runs with their speed and slope, from 897 exercises, nearly all with written steps and a clear 3D picture of the start and end positions, with the muscles it works in red.
- The rest timer starts itself, picks a rest that suits the exercise, and can alert you while the phone is locked.
- Each exercise shows what you did last time and when to go up in weight. A new record gets a cheer.
- Start from 8 ready-made plans, make your own routines, or let the app build a workout from your time, your equipment and the muscles that have recovered.
- Rate how a muscle felt, and the next workout’s number of sets goes up or down to match.

**Know if it was good**

- Every workout gets a score for *your* goal (build muscle, lose fat or get stronger), with the changes that would help most.
- A coach writes a short note about the workout, using the actual numbers.

**Recover**

- A detailed 3D body shows how tired each of 15 muscles is now, and in 12, 24 and 48 hours. Tap a muscle and it turns and zooms in.

**Eat**

- Search 5,943 foods from the USDA and 56 everyday Indian foods, or add your own.
- Type a meal the way you’d say it, such as `100 g soya chunks + 200 g dahi`.
- Save meals and log them again with one tap.
- The day’s calories are green while there’s room, amber in the last tenth, and red once you go over, with how far over you are and which meal was the biggest. You see it before you add a food, too.

**See progress**

- After two weeks of food and weight logs, the app works out what you really burn in a day.
- Graphs over one month to a year: body weight against your target, how much stronger you’re getting over all your lifts, and the weight lifted, calories and training time of each week.
- Your streak of weeks sits in the top corner of Home.
- Three 3D models change as you train: a body that lights up where you worked, a barbell loaded with the plates you lifted, and a trophy that fills.
- Weight history with a target, records for every exercise and comparisons with last week.

**Make it yours**

- Vibrations for taps, dials, finished sets and records, with an off switch in Settings.
- Light and dark, six colours, metric or imperial.
- Works without a connection: what you log is saved on the phone first and backed up later.
- Lighter on Android phones with 4 GB of memory or less: 3D is drawn smaller and less often, and pictures leave memory while the app is in the background. On a virtual phone with 2 GB and Android 9, it used about 100 MB on Home and 170 MB after opening nine screens.

## More screenshots

<table>
  <tr>
    <td><img src="docs/screenshots/score.png" width="200" alt="A finished workout scored for the goal, with advice"></td>
    <td><img src="docs/screenshots/coach.png" width="200" alt="The coach’s note about a workout"></td>
    <td><img src="docs/screenshots/generate.png" width="200" alt="Building a workout from time, equipment and recovered muscles"></td>
    <td><img src="docs/screenshots/exercise.png" width="200" alt="How to do an exercise, with a picture and steps"></td>
  </tr>
  <tr>
    <td align="center">Workout score</td>
    <td align="center">Coach’s note</td>
    <td align="center">Build a workout</td>
    <td align="center">How to do it</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/food.png" width="200" alt="Today’s food with calories, protein, carbs and fat"></td>
    <td><img src="docs/screenshots/burn.png" width="200" alt="What the person really burns in a day, from their food and weight"></td>
    <td><img src="docs/screenshots/weight.png" width="200" alt="Weight over three months as a graph, with the target as a dotted line"></td>
    <td><img src="docs/screenshots/stats.png" width="200" alt="Strength over three months as a graph, with how much each lift went up"></td>
  </tr>
  <tr>
    <td align="center">Food</td>
    <td align="center">Real daily burn</td>
    <td align="center">Weight graph</td>
    <td align="center">Strength graph</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/muscles.png" width="200" alt="3D body lit up by the sets done this week"></td>
    <td><img src="docs/screenshots/strength.png" width="200" alt="3D barbell loaded with the person’s heaviest set"></td>
    <td><img src="docs/screenshots/trophy.png" width="200" alt="3D trophy filling up with the total weight lifted"></td>
    <td><img src="docs/screenshots/dark.png" width="200" alt="Home screen in dark mode"></td>
  </tr>
  <tr>
    <td align="center">Muscles this week</td>
    <td align="center">Heaviest lift</td>
    <td align="center">Total lifted</td>
    <td align="center">Dark mode</td>
  </tr>
</table>

These pictures are from the app. The person and the numbers in them are made up.

## Install it

### On an Android phone

Welno isn’t in the Play Store. It’s one file, `Welno.apk`, for Android 8 or newer.

1. Send `Welno.apk` to the phone, for example through Google Drive, WhatsApp or a USB cable.
2. Open the file on the phone. Android asks whether to allow installing from there: allow it.
3. If Play Protect says it doesn’t know the app, choose **More details**, then **Install anyway**.
4. Open Welno and create an account.

To update, install the newer file over the old one. Your data stays.

### On an iPhone or a computer

Open **[welno.expo.app](https://welno.expo.app)**. On an iPhone, open it in Safari and choose **Share**, then **Add to Home Screen**.

There’s also an iPhone file, `Welno.ipa`, for iOS 16.4 or newer. Apple only accepts it once it’s signed with an Apple ID:

1. Install [Sideloadly](https://sideloadly.io) on a Mac or a Windows computer and connect the iPhone with a cable.
2. Drag `Welno.ipa` into Sideloadly, enter an Apple ID and choose **Start**.
3. On the iPhone, trust that Apple ID under **Settings**, **General**, **VPN & Device Management**. Turn on **Developer Mode** if iOS asks for it.

With a free Apple ID the app stops opening after 7 days and has to be installed again. With a paid developer account it lasts up to a year.

The same account works everywhere. Steps, vibrations and rest alerts are only in the installed app.

## How the numbers are worked out

These are estimates, not medical advice. All of this maths runs on the phone.

| Number | How | Based on |
| --- | --- | --- |
| Calories from lifting | The weight, and your own body where it moves, × how far it travels × reps, divided by how efficient muscles are, plus being on your feet between sets | Sets measured in a lab by Scott et al. (2014) |
| Calories from cardio | Speed, slope and time × body weight. Without a speed, the exercise and how hard it felt | 2024 Adult Compendium of Physical Activities, ACSM for slopes |
| Calories from daily steps | Distance × what you weighed that day | The middle of three published walking costs |
| Resting calories | From weight, height, age and sex | Mifflin-St Jeor equation |
| Real daily burn | Average eaten, minus the weight trend turned into calories | 7,700 kcal for each kg gained or lost |
| Daily food goals | Your burn, adjusted for your goal | The real daily burn when there is one, otherwise an activity estimate |
| When to add weight | Every planned set reached its reps last time | Double progression |
| Number of sets next time | Your ratings for pump, work and soreness | A muscle that is still sore never gets more |
| Muscle recovery | Hard sets, then up to 24 to 72 hours depending on the muscle. A walk needs none, and half an hour of running about a day | Typical recovery times |
| Best lift | Weight and reps of the best set, up to 12 reps | Epley formula |
| Strength over time | Average change in the best lift, over every lift done on more than one day | The best of four weeks, so one light day changes nothing |

**Workout calories** are what you burned on top of resting, so a heavier person burns more doing the same thing: a 30-minute walk at 5.5 km/h up a 2% slope is about 130 kcal at 60 kg and 216 kcal at 100 kg. The tests compare the lifting method with 40 sets measured in a lab, where the totals agree within 5% and half the single sets within 20%, and with [an equation made from 52 people’s whole gym sessions](https://pubmed.ncbi.nlm.nih.gov/30768553/), where it stays inside that equation’s own error. Lifting burns less than many apps say: those people averaged 134 kcal a session.

**The real daily burn** needs at least 14 days between the first and last weigh-in, 5 weigh-ins, and food logged on 7 days out of 10. It uses a trend line through every weigh-in, because one salty dinner can move the scale by a kilo.

**The workout score** comes from a small neural network for each goal. It looks at things such as finished sets, effort, pace, recovery and progress. There is no data from real coaches yet, so the networks learned from simulated workouts, scored by rules based on general training guidelines. They reach the same verdict as those rules about 98% of the time. That shows how well they learned the rules, not how well they agree with a real coach. See [`ml/train.py`](ml/train.py).

**The coach’s note** is written by a language model on the server. It gets the workout, the score, the previous session and the next steps the app worked out, so the note agrees with the rest of the screen. It gets no name or email.

## How it’s built

```mermaid
flowchart LR
  subgraph device ["Phone or browser"]
    A["Welno app"] <--> B[("Saved on the device")]
  end
  A <-->|"login, backup, coach"| C["API routes on Expo Hosting"]
  C <--> D[("Neon Postgres")]
  C <--> E["Groq writes the coach’s note"]
  C <--> F["Google login"]
```

One codebase makes the Android app, the website and the server.

| Part | Uses |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, React 19, TypeScript |
| Screens and links | Expo Router |
| Server | Expo Router API routes on Expo Hosting |
| Database | Neon Postgres, over HTTP |
| Accounts | Better Auth: email and password, or Google |
| Coach’s note | `gpt-oss-120b` on Groq, with `gpt-oss-20b` as the spare |
| Workout score | Our own small neural networks, running on the phone |
| 3D models | Our own shapes and lighting on `expo-gl`, about 5,500 to 40,000 triangles each |
| Steps | Android Health Connect |
| Storage on the phone | SQLite, and secure storage for the login |

**Nothing gets lost in the gym.** Each set goes into a table on the phone the moment it’s logged. It’s sent when there’s a connection, and sending it twice changes nothing. If the app closes halfway through a workout, or you switch phones that day, the workout is picked up from its logged sets.

## Run it yourself

You need [Node.js](https://nodejs.org) 24.3 or newer, a [Neon](https://neon.com) database and a [Groq](https://console.groq.com) key.

```bash
git clone https://github.com/deepanshu-sharma425/welno-.git
cd welno-
npm install
```

Create a file called `.env.local`:

```bash
# From Neon
DATABASE_URL=
# Any long random text. This makes one: openssl rand -base64 32
BETTER_AUTH_SECRET=
# From Groq
GROQ_API_KEY=
# Leave empty on your own computer
BETTER_AUTH_URL=
# Only for Google login. See below
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

These are secrets. Never commit this file, and never start a name with `EXPO_PUBLIC_`, because that would put it inside the app.

Then create the tables and start:

```bash
npm run db:migrate
npx expo start
```

Press `w` for the browser, or scan the code with Expo Go. Steps and Google login don’t work in Expo Go: use the browser for Google login, and an installed build for both.

| Command | What it does |
| --- | --- |
| `npx expo start` | Starts the app and its server |
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks the code style |
| `npm run db:migrate` | Creates or updates the database tables. Safe to repeat |
| `npm run deploy` | Builds the website and server and puts them online |
| `npm run train` | Trains the score networks again. Needs Python with NumPy |

### Google login

1. In [Google Cloud](https://console.cloud.google.com), create an **OAuth client ID** of the type **Web application**. The Android app uses the same one.
2. Add these redirect addresses:
   - `http://localhost:8081/api/auth/callback/google`
   - `https://YOUR-ADDRESS/api/auth/callback/google`
3. Put the ID and secret in `.env.local`, and in the hosting settings below.
4. Under **Branding**, fill in the app name, support email, home page (`https://YOUR-ADDRESS/about`) and privacy policy (`https://YOUR-ADDRESS/privacy`). Google needs these before it lets you publish. Its brand check is optional: it only adds the app’s name to the login page.
5. Under **Audience**, choose **Publish app**. Until then, only the test users you list there are meant to log in with Google.

## Release it

You need an [Expo](https://expo.dev) account: `npx eas-cli@latest login`. To release under your own account, first remove `owner` and `extra.eas.projectId` from [`app.json`](app.json) and run `npx eas-cli@latest init`.

### Website and server

Add the six values from `.env.local` to the project’s **production** environment on expo.dev, with `BETTER_AUTH_URL` set to your public address. Then:

```bash
npm run deploy
```

This builds the site and puts it online with those settings. If you run `eas deploy` yourself, keep `--environment production`. Without it your local settings are used and nobody can log in.

### Android file

```bash
npx eas-cli@latest build --platform android --profile preview
```

This builds on Expo’s computers and gives you a link to the APK. The app talks to the `origin` address in [`app.json`](app.json), so change that first if you host the server somewhere else.

For the Play Store, use `--profile production`, which makes an app bundle instead.

### iPhone file

```bash
npx eas-cli@latest build --platform ios --profile iphone-file
```

This makes an unsigned `.ipa`, without an Apple developer account. The steps are in [`iphone-file.yml`](.eas/build/iphone-file.yml). It builds, but hasn’t been tested on an iPhone yet. For the App Store, use `--profile production` with a paid Apple developer account.

## Project layout

```text
src/
  app/          Screens. Each file is one page or route
    (tabs)/     Home, Workouts, Recovery, Food, Stats, Profile
    api/        The server: login, workouts, sets, food, profile, coach
  components/   Buttons, cards, charts, rings, dials and the 3D view
  lib/          Training, calorie, food and sync logic, mostly plain functions
  ml/           The workout score and its trained networks
  models/       Shapes of the 3D body, barbell, dumbbell and trophy, and their lighting
  data/         Exercises, how-to steps, foods, ready-made plans and the 3D body
  server/       Database and login setup. Never sent to the phone
db/             Database tables
ml/             Training script for the score networks
scripts/        Database setup, and tools that built the data, pictures and 3D body
tests/          Tests
assets/         Icons and exercise pictures
```

## Server and database

Every route except login needs a logged-in account, and only returns that account’s data.

| Route | Does |
| --- | --- |
| `/api/auth/*` | Sign up, log in, Google, log out |
| `GET` `POST` `/api/workouts` | Finished workouts and custom routines |
| `GET` `POST` `/api/sets` | Single sets, and an unfinished workout to pick up |
| `GET` `POST` `/api/food` | Food by day, own foods and saved meals |
| `GET` `POST` `/api/profile` | Body details, goals and weigh-ins |
| `POST` `/api/coach` | Writes the note. At most 30 a day per person and 1,000 a day in total. Groq’s free plan stops earlier, at 100 a day for each of the two models (December 2026) |

The tables are in [`db/schema.sql`](db/schema.sql). Better Auth adds its own for users, sessions and login attempts.

## Tests

```bash
npm test
```

137 tests cover the calorie, food, recovery, progression, record and graph maths, the workout generator, the set log and its database queries, the 3D models, and whole workouts with the verdict each one should get. They need no server or phone.

## Privacy and permissions

**Saved on the server:** name, email, body details, workouts, food and weigh-ins, so that they’re on every device. Passwords are stored hashed. Each login also keeps its IP address and type of browser.

**Never leaves the phone:** steps, water and how the app looks.

**The Android app may ask for:**

| Permission | Why |
| --- | --- |
| Steps from Health Connect | To show steps on Home and in Stats. Read only |
| Notifications | To say when a rest is over |
| Alarms and reminders | So that alert arrives on time |

Every one is optional, and the rest of the app works without them. There are no ads and no trackers.

The app’s own privacy policy is at `/privacy`, in [`privacy.tsx`](src/app/privacy.tsx). Change it whenever the app starts to store or share something else.

## Not built yet

- Resetting a forgotten password
- Deleting an account from inside the app, which both app stores require
- Steps on iPhone

## Sources and thanks

- Exercises and written steps: [free-exercise-db](https://github.com/yuhonas/free-exercise-db), public domain. The pictures are our own, rendered in 3D by [`scripts/pictures`](scripts/pictures).
- Foods: [USDA FoodData Central](https://fdc.nal.usda.gov), SR Legacy, public domain. Indian foods were written by hand and checked against published ranges.
- Energy costs: [2024 Adult Compendium of Physical Activities](https://pacompendium.com), [Scott et al. 2014](https://wnus.usz.edu.pl/cejssm/file/article/download/175.pdf) for single sets, [Lytle et al. 2019](https://pubmed.ncbi.nlm.nih.gov/30768553/) for whole sessions, and the ACSM and Pandolf walking equations as listed by [Looney et al. 2018](https://academic.oup.com/milmed/article/183/9-10/e357/5025891).
- Font: Apple’s own San Francisco on iPhones and Macs, and [Inter](https://rsms.me/inter/) everywhere else, under the SIL Open Font License.
- 3D body, in the app and in the pictures: shaped from the [MakeHuman](https://static.makehumancommunity.org) base figure, CC0, by [`scripts/build-body.py`](scripts/build-body.py). The muscles on it are our own.
- Flat body map: [react-native-body-highlighter](https://github.com/HichamELBSI/react-native-body-highlighter).
