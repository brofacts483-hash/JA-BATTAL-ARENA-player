# JA BATTLE — Firebase Setup & Deployment Guide

## 1. Enable Required Firebase Services
In Firebase Console for project **`gen-lang-client-0077296396`**:
1. **Authentication** → Sign-in method:
   - Google (enabled by default).
   - Email/Password (enable if using email registration & password reset).
   - Phone (optional; add test phone numbers and enable reCAPTCHA).
2. **Cloud Firestore**:
   - Use database ID **`ai-studio-89a66bda-14ce-421f-9bd6-90a886b3926e`**.
   - Deploy `firestore.rules` and `firestore.indexes.json`.
3. **Firebase Storage**:
   - Deploy `storage.rules`.
4. **Firebase Cloud Messaging (FCM)**:
   - Generate a Web Push certificate key pair under *Project Settings → Cloud Messaging → Web Push certificates*.
   - Place the public VAPID key in `VITE_FIREBASE_VAPID_KEY`.
5. **Firebase App Check**:
   - Register your web app and Android app with reCAPTCHA Enterprise / Play Integrity to protect callable Cloud Functions and Firestore quotas.

## 2. Deploy Cloud Functions
```bash
cd JA_BATTLE_FIREBASE_HANDOVER/cloud_functions
npm install
firebase deploy --only functions
```
*(Requires Blaze plan for outbound Cloud Functions deployment.)*

## 3. Deploy Rules & Indexes
```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```

## 4. Android Build (Capacitor / TWA)
To package the responsive JA BATTLE web app as an Android APK/AAB:
```bash
npm run build
npx @capacitor/cli init "JA BATTLE" "com.jabattle.player" --web-dir dist
npx @capacitor/cli add android
npx @capacitor/cli sync android
npx @capacitor/cli open android
```
Update SHA-1 / SHA-256 fingerprints in Firebase Console before testing Google Sign-In on Android.
