# UniRide

A carpool app for university students in North Texas. It runs as a website and installs as an app on phones and computers.

> **Demo status:** there is no server yet. Everything is saved in the visitor's own browser, the other
> students are samples, and their booking replies are automatic. Two real people cannot see each other's
> rides or messages until a backend and student sign-in are added.

## Features

* **Trip planner:** post a ride or a request with place autocomplete, date, time, and seats. You can also type
  a sentence such as "Denton to Irving tomorrow 2pm".
* **Ride matching:** pairs drivers with riders whose pickup and drop-off are each within 10 miles and who leave
  within 3 hours of each other, ranked by distance, time, and trust score (`lib/matching.ts`).
* **Booking and messages:** request, confirm, chat, and cancel. There is one conversation per person, with unread badges.
* **PIN check:** the rider's 4-digit PIN completes the trip. Completing earns 1 trust point, once per pair of people.
  Cancelling on someone costs 5.
* **Map:** road routes from OSRM on OpenStreetMap.
* **Works offline:** the app opens without a connection. The map and new routes need one.

## Project layout

| Path | Contents |
| --- | --- |
| `App.tsx` | App state, navigation, and booking actions |
| `components/` | Screens and shared UI |
| `lib/` | Matching, booking rules, time, trip parsing, and saved data, with tests in `lib/lib.test.ts` |
| `services/geminiService.ts` | Optional AI parsing and reply suggestions |
| `constants.ts` | Sample students and rides, and the built-in place list |

Built with React, TypeScript, Tailwind CSS, Leaflet, and Vite.

## How to Run Locally

1.  **Install dependencies:**
    ```bash
    npm install
    ```

2.  **Start the server:**
    ```bash
    npm start
    ```

3.  **Open in Browser:**
    Navigate to `http://localhost:3000`

Run the tests with `npm test`, and the production build with `npm run build`.

---

## Deploying as a Website

UniRide is a static site, so it runs on GitHub Pages with no server.

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow in `.github/workflows/deploy.yml` builds the app and publishes it to
   `https://deekshitvegi.github.io/univride/`.

You can also run it by hand from the **Actions** tab ("Deploy to GitHub Pages" → Run workflow).
`vite.config.ts` uses `base: './'`, so the same build works at any URL path.

## Installing as an App

The site ships a web app manifest, so phones and desktop browsers can install it:

* **iPhone (Safari):** Share → *Add to Home Screen*
* **Android / desktop Chrome:** menu → *Install app*

## AI Features (optional)

Smart ride parsing and suggested replies use the Gemini API. Without a key the app still works and
falls back to built-in parsing. To enable them locally, create `.env.local`:

```bash
VITE_API_KEY=your-gemini-key
```

Do not add the key to the GitHub Pages build: anything bundled into a static site is visible to every visitor.
