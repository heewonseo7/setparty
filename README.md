# setparty

A multiplayer puzzle party game.

## Development

Use Node.js 22, npm 10, the Firebase CLI, and JDK 25 or newer for the Firebase
emulators.

```sh
npm install -g firebase-tools
npm ci
npm ci --prefix functions
npm run develop
```

Open http://localhost:5173. The emulator UI is available at
http://localhost:4000. Local development uses the isolated `demo-setparty`
project; no production credentials are needed. The database target maps the
security rules to the same emulator instance used by the app and functions.

```sh
npm test
npm run lint
npm run build:dev
npm run build --prefix functions
npm run test:party:integration
```

To build against a real Firebase project, copy `.env.example` to `.env.local`
and fill in the Firebase web app configuration. Enable Realtime Database and the
anonymous and Google authentication providers. Before deploying database rules,
map the `primary` target to the production database instance:

```sh
firebase target:apply database primary DATABASE_INSTANCE --project PROJECT_ID
```

Run `npm run build`. Provision the default Cloud Storage bucket for the game
archive and configure billing alerts before deploying. Callable functions are
limited to 20 instances each; room creation is limited to 24 attempts per
account per hour (up to 8 public rooms). These limits are not spending caps. The
`demo-setparty` project remains the default for local development.

## License

MIT. Based on [Set with Friends](https://github.com/ekzhang/setwithfriends) by
Eric Zhang and Cynthia Du. See [LICENSE.txt](LICENSE.txt) for the original
copyright and license. This project is not affiliated with the official SET card
game.
