# Hanuman Bhakti - Application Documentation

## 1. Overview
**Hanuman Bhakti** is an Android-focused mobile application dedicated to Lord Hanuman. It provides users with sacred texts (Hanuman Chalisa in multiple languages), devotional music (bhajans), and divine wallpapers.

## 2. Core Features
### 📖 Read Tab
- **Language Selection**: Users can choose from multiple languages (Hindi, English, Kannada, etc.).
- **Sacred Text**: Displays the full Hanuman Chalisa in the selected language with a clean, readable font.
- **Admin Control**: Admins can add new language versions and their corresponding text.

### 🎵 Listen Tab
- **Music Player**: A custom audio player to listen to Hanuman Chalisa and bhajans from different authors.
- **Non-Downloadable**: Audio is streamable but does not provide a download button for standard users.
- **Admin Control**: Admins can upload new audio files (.mp3) and manage titles/artists.

### 🖼️ Wallpapers Tab
- **Divine Gallery**: A high-quality grid of Hanuman Ji wallpapers.
- **Downloadable**: Users can download wallpapers directly to their devices.
- **Admin Control**: Admins can upload new high-resolution images.

## 3. Technology Stack
- **Frontend**: React Native with Expo modules + JavaScript
- **Styling**: Native `StyleSheet` with a saffron/dark devotional theme
- **Media**: Expo Audio, Image Picker, Document Picker, Media Library
- **Backend/Database**: Firebase (Serverless)
  - **Authentication**: Firebase Auth (Email/Password + optional Google login for Android builds)
  - **Database**: Firestore (real-time metadata)
  - **Storage**: Firebase Storage (audio and image files)

## 4. User Roles & Permissions
| Feature | Standard User | Admin (`allapurchetan@gmail.com`) |
| :--- | :---: | :---: |
| Read Chalisa | ✅ | ✅ |
| Listen to Music | ✅ | ✅ |
| Download Wallpapers | ✅ | ✅ |
| Add/Upload Content | ❌ | ✅ |
| Delete Content | ❌ | ✅ |

## 5. Data Structure (Firestore)
### `reading` Collection
- `language`: string
- `content`: string
- `createdAt`: timestamp

### `music` Collection
- `title`: string
- `artist`: string
- `audioUrl`: string (Storage URL)
- `filePath`: string (Storage path for deletion)
- `createdAt`: timestamp
- `createdBy`: string (Admin UID)

### `wallpapers` Collection
- `title`: string
- `imageUrl`: string (Storage URL)
- `filePath`: string (Storage path for deletion)
- `createdAt`: timestamp
- `createdBy`: string (Admin UID)

## 6. Current Status & Roadmap
- [x] React Native mobile app structure with native Android debug build workflow.
- [x] Real-time Firestore synchronization for reading, music, and wallpapers.
- [x] Admin-only upload/delete controls.
- [x] Audio streaming and gallery download support on mobile.
- [x] Email/password authentication.
- [x] Direct debug APK deployment to emulator/device with Metro live updates.
- [ ] **Optional next step**: add production Google OAuth client IDs for Android builds.
- [ ] **Optional next step**: add branded app icon, splash screen, and store-ready assets.
- [ ] **Optional next step**: populate more devotional content in Firestore.
