# Vitamin

A premium, minimal educational productivity platform that converts long educational YouTube courses into structured, manageable daily learning journeys.

## Tech Stack

- React 18 + TypeScript
- Vite 5
- Tailwind CSS 3
- React Router 6
- Lucide icons
- Firebase Authentication & Cloud Firestore

## Getting Started

```bash
npm install
cp .env.example .env
# Fill in the Firebase configuration values (see Environment Variables below)
npm run dev
```

Open http://localhost:5173

## Scripts

- `npm run dev` — development server
- `npm run build` — production build (typecheck + build)
- `npm run preview` — preview production build
- `npm run typecheck` — TypeScript check only

## Environment Variables

| Variable | Description |
|----------|-------------|
| `VITE_FIREBASE_API_KEY` | Firebase web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase Storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase app ID |

Never commit secrets. Use `.env.example` as a template.

## Firebase Setup

1. **Create a Firebase project** — go to the [Firebase Console](https://console.firebase.google.com/) and add a new project.
2. **Enable Google authentication** — in the Firebase Console, go to Build > Authentication > Sign-in method, enable Google, and add your authorised domains (e.g. `localhost` for development and your production domain).
3. **Register a web application** — in the Firebase Console project settings, add a web app and copy the configuration object.
4. **Configure environment variables** — copy `.env.example` to `.env` and fill in the values from your web app configuration.
5. **Deploy Firestore security rules** — install the Firebase CLI (`npm install -g firebase-tools`), log in (`firebase login`), initialise (`firebase init`), and deploy the rules:
   ```bash
   firebase deploy --only firestore:rules
   ```
   The rules are defined in `firestore.rules` and restrict user profiles so each user can only read and modify their own document.

## Architecture

```
src/
  app/         Router and protected routes
  components/common/  Reusable UI components (Button, Input, Modal, etc.)
  components/layout/  Sidebar, TopNav, MobileTopBar
  components/navigation/
  pages/       Route pages
  contexts/    Auth context
  hooks/       Custom React hooks
  services/    Firebase auth & user services
  lib/         Firebase client initialisation
  types/       Shared TypeScript types
  utils/       Helpers (cn, formatting)
  styles/      Global CSS & design tokens
```

## Design System

- Palette: sage-green accent (#66836B) on warm off-white (#F8F8F5)
- Fonts: Manrope (headings), Inter (body), JetBrains Mono (mono)
- Restrained spacing (4px multiples), subtle 10–16px radii, borders over shadows
- Animation durations 160–350ms, respects `prefers-reduced-motion`

## Notes

- Firebase client configuration values are not a substitute for database security. Configure Firestore security rules separately before deploying to production.
- Do not store API keys or sensitive authentication credentials inside user profile documents.
- Firestore Storage is not used unless required later and after confirming the project's billing configuration.
