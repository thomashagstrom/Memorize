This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Firebase App Hosting

This app goes live on Firebase App Hosting, not Vercel: once a Firebase project is
connected, every change merged to the main branch goes online by itself. See the
Firebase section below.

## Firebase

This app is wired to **Cloud Firestore** and **Firebase Authentication** and runs
against the local emulators until a real Firebase project is connected.

```bash
npm run emulators   # Auth on :9099, Firestore on :8081, dashboard on :4000
npm run dev         # in a second terminal
```

- `lib/firebase.ts` builds the Firebase clients. LoomShift hosting gives the app its project,
  sign-in tenant and database while it runs (`FIREBASE_WEB_CONFIG`, read through
  `lib/firebase-runtime-config.ts`). Otherwise the `NEXT_PUBLIC_FIREBASE_*` settings are used, and
  with no `NEXT_PUBLIC_FIREBASE_PROJECT_ID` set, the emulators.
- There is no game server. The rounds are issued and scored in the browser
  (`lib/gameClient.ts`, rules of the game in `lib/gameSession.ts`), and the player's browser saves
  the result (`lib/scoreStore.ts`).
- `firestore.rules` is the security policy, closed by default. A player can write only their own
  score entries, a best score only rises and a day's counted score is written once. **The rules
  cannot tell whether a score was really played**, so a determined player can put a made-up score
  on the leaderboard. Review every change to this file.
- `apphosting.yaml` sets the limits for Firebase App Hosting, where this app is
  deployed once a Firebase project is connected.
