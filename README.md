# AuraTask

**Speak it. Get reminded.**

AuraTask is a voice-first, offline-capable To-Do & Reminder app built with **Expo (React Native + TypeScript + Expo Router)** for Android, iOS, and Web.

---

## Key Features

- **Voice-First One-Go Task Creation**: Tap the animated orb (or type) and speak naturally—e.g. *"Remind me to go home at 6 o'clock in the evening and also remind me before 10 minutes"*.
- **“Hello App” Wake Word**: Passive wake-word listener on Today, Pending, and Settings screens (Chrome/Edge Web & native APK/Dev builds).
- **Gemini AI + Offline Fallback (BYOK)**:
  - Optionally add your free Gemini API key in **Settings → Bring Your Own Key (Gemini AI)** or via `EXPO_PUBLIC_GEMINI_API_KEY` in `.env`.
  - Automatically falls back to the built-in offline parser if offline or if the free-tier quota (`429`) is reached.
- **Smart Reminders (Open & Closed App)**:
  - Schedules a reminder **X minutes before** the deadline (if requested) plus **at the deadline** itself.
  - **App Open**: Speaks the task aloud via `expo-speech` with **Done** and **Dismiss** options.
  - **App Closed (APK / Dev Build)**: Fires scheduled OS notifications with spoken `voice_reminder.wav` audio and a **Done** action.
- **Today, Pending & Calendar**:
  - **Today**: Tasks due today sorted by priority (`Critical`, `Medium`, `Low`) and deadline, with a daily progress bar.
  - **Pending**: Overdue tasks from earlier days with **Done**, **Extend** (warns at 3 extensions), and **Drop**.
  - **Calendar**: View tasks on any date (past dates are view-only; backdated task creation is blocked).
  - **Update & Delete**: Tap any unfinished task card to edit its details, or tap the trash icon to delete it.
- **Backup & Restore**: Export tasks as JSON via the share sheet and restore them anytime using **Import Backup** in Settings.

---

## Tech Stack

- **Framework**: Expo SDK 58, React Native, TypeScript, Expo Router
- **Storage**: `expo-sqlite` (native), `localStorage` (Web), `expo-secure-store` (profile & API key)
- **Voice & Audio**: `expo-speech-recognition`, `expo-speech`
- **Notifications**: `expo-notifications`
- **Animations & UI**: `react-native-reanimated`, `@expo/vector-icons`, `@expo-google-fonts/plus-jakarta-sans`

---

## Getting Started

1. **Install dependencies**
   ```powershell
   cd D:\To_Do_app\To_Do_Reminder
   npm install
   ```

2. **Start the app**
   ```powershell
   npx expo start
   ```
   - Press `w` to open in Web browser.
   - Scan the QR code with Expo Go (note: custom notification sounds and native speech recognition require a Development/Production APK build).

3. **(Optional) Configure Gemini API Key**
   - Add `EXPO_PUBLIC_GEMINI_API_KEY=your_key` to `.env`, **or** paste your key directly in **Settings → Bring Your Own Key (Gemini AI)**.

---

## Verification & Testing

```powershell
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\eslint.cmd src
npm test
```

---

## Building the Android APK

```powershell
npm install -g eas-cli
eas login
eas build -p android --profile preview
```
