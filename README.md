# Guess The Time

A private multiplayer party game built with Next.js, TypeScript, Tailwind CSS, Node.js, and Socket.io.

Players join a private room and compete in one of three Free For All modes: Guess The Time, Reaction Time, or Freeze Reaction.

## Features

- Host-created private rooms with 6-character codes
- Join by nickname, invite link, or QR code
- Free For All only, with 2+ players
- Host settings for target seconds, rounds, max players, and timer visibility
- Selectable modes: hidden target timer, random-signal reaction challenge, or hold-and-release Freeze Reaction
- Server-authoritative hidden timer and stop-time calculation
- Server-authoritative reaction signal timing, millisecond reaction results, and false-start penalties
- Freeze Reaction mode with random 2-10 second STOP signals, moving objects, slowest-release elimination, and false-start penalties
- Win streak tracking across rounds
- Live lobby, countdown, gameplay, results, event log, and scoreboard
- Reconnect support using a local session id
- Countdown/stop sounds, winner confetti, and mobile-first party UI
- In-memory rooms only, no database

## Setup

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

On Windows PowerShell, if `npm` is blocked by execution policy, use:

```bash
npm.cmd install
npm.cmd run dev
```

## Notes

- Rooms are stored in memory and disappear when the server restarts.
- The game uses a custom `server.ts` so Socket.io can share the same HTTP server as Next.js.
- Stop times are calculated on the server with `Date.now() - roundStartedAt`, so clients cannot submit their own times.
- Reaction signals are scheduled server-side with a random 2-8 second delay. Freeze STOP signals use a random 2-10 second delay.
- Early taps/releases are marked as false starts and receive a -1 round penalty.
