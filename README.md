# CaseDairy

CaseDairy is an offline diary and drafting workspace for advocates and legal practitioners in India. It uses Expo SDK 58, React Native, Expo Router, strict TypeScript, SQLite and app-private files on Android and iOS.

## Local setup

Use Node 22.22.3 or later in the Node 22 LTS line and npm. A development build is required for native features. For Android, install Android Studio, the SDK and a compatible JDK, then start an emulator or connect a device with USB debugging. For local iOS builds, use macOS with the SDK 58-compatible Xcode toolchain.

```sh
npm ci
npm run android
# On macOS
npm run ios
# Once the development app is installed
npm start
```

The application ships with an original diary icon and text-only court presets. Set your name, email, phone number, bar association number, enrollment number and signature under **Settings → User profile**. Set your logo or seal under **Drafts → Letterheads**. Review the auto-filled case caption for the actual court and bench. Templates are starting formats and do not constitute legal advice.

## Data and reminders

- Cases, hearings, drafts, settings and file references use SQLite. Attachments and profile artwork are copied to app-private storage. There are no accounts, cloud sync, analytics or eCourts calls. Shared English navigation labels and notices live under `src/i18n/`.
- An app PIN or biometric check gates the interface. PIN verification uses device secure storage and rate limiting. The SQLite database uses the OS app sandbox. Backups and exports are readable files. The app lock stays with the device when you restore a backup.
- Settings exports a ZIP with the SQLite snapshot and every referenced attachment, logo and signature. Restore checks the archive, validates the database, stages the files, and replaces the records in one transaction. Restore replaces current records. The ZIP and its total extracted contents are each limited to 128 MiB.
- Reminders are local and off by default. Android may require granting **Alarms & reminders** for exact scheduling. iOS keeps the next 60 pending reminders scheduled and refreshes the queue when the app returns to the foreground. The app uses the device timezone and displays generic notification text. Overdue shows hearings before today that are still scheduled.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npx expo-doctor
npx expo install --check
npx expo export --platform android
npx expo export --platform ios
```

Tests use Node’s SQLite engine for schema upgrades, repository writes and cascades. Export tests cover template content and the A4 print adapter’s HTML, header and footer parts, embedded images and editable clause numbering. To generate independent verification samples, run `node --import tsx tests/writeExportSamples.ts`. Open `dist/export-samples/sample.docx` in Word or LibreOffice and print `sample.html` to PDF with A4 paper and browser headers/footers off.

Before signing a release, run these checks on Android and iOS devices with airplane mode enabled:

1. Create a case, filter for it, add a hearing with a next date, change its date, and verify the case detail and calendar agree. Complete an overdue hearing and confirm it leaves the Home dashboard.
2. Enable reminders, schedule a reminder a few minutes ahead, and test opening it from a cold start. Change or delete its hearing and check that the old notification is gone. Test the denied-permission flow.
3. Attach a PDF, DOCX and image. Rename and open each. Delete the original source and verify that CaseDairy’s copy remains available.
4. Save a lawyer profile and two letterheads. Create a draft, preview it, then open and share its native PDF and DOCX. Check the logo, cause title, disclaimer, numbered clauses and editability in Word.
5. Set a PIN and enable biometrics if available. Background and reopen the app. Try an incorrect PIN. Export a backup, change the records, restore the backup and verify the original records, images and attachments. Try an invalid ZIP and confirm current records are still present.

## EAS builds and store submission

1. Create or select your Expo project and run `npx eas-cli@latest login` and `npx eas-cli@latest init`. Confirm ownership of the Android package and iOS bundle identifier in `app.json` before registering either listing. Both default to `in.casedairy.app`.
2. Run `npx eas-cli@latest build --platform android --profile production` for an AAB, or use `--profile preview` for an internal APK. Run `npx eas-cli@latest build --platform ios --profile production` for an App Store distribution IPA. Configure signing credentials in the EAS prompts.
3. In Play Console, create the listing, add screenshots and the public privacy-policy URL, and complete Data safety, content rating, permissions declarations and the testing requirements for your developer account. Use an internal or closed testing track before production. Upload the AAB in Play Console, or configure a Google service account and run `npx eas-cli@latest submit --platform android --profile production`. [Expo’s Google Play submission instructions](https://docs.expo.dev/submit/android/)
4. In App Store Connect, register the app and bundle ID, complete App Privacy and export compliance, and add the public privacy-policy URL, screenshots and review notes. Run `npx eas-cli@latest submit --platform ios --profile production`, validate the uploaded build in TestFlight, then select the build and submit it for App Review. [Expo’s App Store submission instructions](https://docs.expo.dev/submit/ios/)
5. Publish the privacy policy on the publisher’s public site using the in-app policy as the starting text. Store listings, signing credentials and EAS ownership are publisher-specific.

