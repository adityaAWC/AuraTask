# To-Do Reminder (Stage 1)

A polished React Native + Expo Router mobile & web app shell for **To-Do Reminder** featuring:
- Light & dark mode design system (`Plus Jakarta Sans` via `expo-font`, custom color/spacing/typography tokens, reusable UI kit)
- 4-slide onboarding carousel with skip, progress dots, and **Watch Demo** (`expo-video` with play, pause, replay)
- **Try Demo Mode** & **Continue as Guest**
- **Google Sign-In** & **Sign in with Apple** (iOS only) with automatic mock fallback when OAuth credentials are absent
- Protected route groups (`(auth)` and `(tabs)`) persisted via `expo-secure-store`
- Main tabs: **Today**, **Pending**, **Add/Edit Task** (center button), and **Settings** (profile, theme toggle, working hours, Connect Telegram placeholder, logout)

## Folder Structure

```text
To_Do_Reminder/
├── assets/                 # App icons, splash screen, and demo.mp4 placeholder
├── src/
│   ├── app/
│   │   ├── (auth)/         # Onboarding, Watch Demo, Login
│   │   ├── (tabs)/         # Today, Pending, Add/Edit Task, Settings
│   │   ├── _layout.tsx     # Fonts, SplashScreen, Providers, Route Guard
│   │   └── index.tsx       # Initial loading redirect
│   ├── components/         # TaskCard + ui/ (Button, Input, Card, Chip, Avatar, EmptyState, Skeleton)
│   ├── constants/theme.ts  # Color tokens, priority colors, spacing, radius, typography, shadows
│   ├── context/            # AuthContext, TasksContext, ThemeContext
│   ├── hooks/              # useTheme, useIsDark
│   ├── services/           # Mock tasks, Auth helpers, SecureStore/web storage wrapper
│   ├── types/              # Shared TypeScript models
│   └── utils/              # Haptics helpers
├── .env.example            # OAuth environment variable placeholders
└── app.json                # Expo config, splash screen, icons, plugins
```

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` (optional for local mock mode):
   ```bash
   cp .env.example .env
   ```
3. Start the Expo dev server:
   ```bash
   npx expo start
   ```
   - Press `w` for Web, or scan the QR code with **Expo Go** on iOS / Android.
   - Without OAuth client IDs configured, **Continue with Google** and **Continue with Apple** automatically run in clearly labeled **Mock Mode** so you can test every screen safely in Expo Go.

## Configuring Google & Apple Sign-In

### Google Sign-In
1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services** → **Credentials**.
2. Create OAuth 2.0 Client IDs for **Web**, **iOS** (bundle ID from `app.json`), and **Android** (package name + SHA-1).
3. Add them to `.env`:
   ```env
   EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
   EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=your-ios-client-id.apps.googleusercontent.com
   EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=your-android-client-id.apps.googleusercontent.com
   ```
4. Restart Expo with `npx expo start -c`.

### Sign in with Apple (iOS)
1. `expo-apple-authentication` and `ios.usesAppleSignIn: true` are already configured in `app.json`.
2. In your [Apple Developer](https://developer.apple.com/) account, enable the **Sign in with Apple** capability for your App ID.
3. Build a development/production iOS build via EAS (`npx eas build --platform ios`) to test native Apple Sign-In on a physical iOS device (Expo Go falls back to Mock Mode if native Apple Sign-In is unavailable).

## Replacing the Demo Video
Replace `assets/demo.mp4` with your own MP4 recording; the **Watch Demo** screen automatically picks it up.
