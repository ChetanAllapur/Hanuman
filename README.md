# Hanuman Bhakti

A React Native devotional app built with Expo modules and Firebase for:
- reading Hanuman Chalisa in multiple languages
- listening to bhajans
- browsing and downloading wallpapers

## Getting started

### 1. Install dependencies
```bash
npm install
```

### 2. Start Metro for live updates
```bash
npm run start:metro
```

If Metro behaves strangely after dependency or native changes, clear the cache once:
```bash
npm run metro:clear
```

### 3. Install the debug APK on the emulator/device
```bash
npm run android
```

### 4. Launch the installed app and connect it to Metro
```bash
npm run android:launch
```

This workflow uses a native debug APK plus the React Native Metro server for live reload. Expo Go and Expo dev client are not part of the current setup.

## Firebase setup
Add `firebase-applet-config.json` and `google-services.json` locally (they are not committed). Download them from the Firebase console for your project and place them in the repo root next to `app.json`.

## Google sign-in
To enable Google login, add these environment variables before starting Metro:

```bash
EXPO_PUBLIC_GOOGLE_CLIENT_ID=your_android_client_id
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=your_android_client_id
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=your_web_client_id
```

Email/password auth works without those values.

## Useful commands
```bash
npm run doctor
npm run clean
npm run web
```
