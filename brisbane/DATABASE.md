# Turning on the live crew board (about 5 minutes)

Brisbane Lens stores the crew leaderboard in a free Firebase Realtime Database.
Each phone writes only its own row (name, stamps, points), and nothing else is stored.

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. **Create a project**: name it `brisbane-lens` and turn Google Analytics **off**.
3. In the left menu: **Build → Realtime Database → Create database**.
   Location: **Singapore (asia-southeast1)**. Choose **Start in locked mode**.
4. Open the **Rules** tab, replace everything with the contents of `brisbane/database.rules.json`, and click **Publish**.
5. On the **Data** tab, copy the database URL shown at the top
   (looks like `https://brisbane-lens-default-rtdb.asia-southeast1.firebasedatabase.app`).
6. Put it in `brisbane/config.js` as `window.BRIS_DB = '…';` and commit
   (or just send the URL to Claude).

No API key is needed: the rules allow reading a crew's board and writing a single member row, and nothing else.

## How crews work
The first person to tap **Invite someone** creates a crew; the invite link/QR carries its id (`?crew=…`).
Everyone who joins from that link lands on the same live board. It refreshes every 15 s while the
Passport tab is open. If the database is unreachable, sharing score links still works.
