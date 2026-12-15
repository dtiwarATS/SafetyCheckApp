# Mobile App - React Native Navigation Demo

A simple React Native mobile application with React Navigation, demonstrating basic navigation between screens.

## Features

- **Home Screen**: Main screen with navigation buttons
- **Profile Screen**: User profile information display
- **Settings Screen**: App settings with toggle switches
- **Stack Navigation**: Smooth navigation between screens with headers

## Prerequisites

Before you begin, ensure you have the following installed:

1. **Node.js** (v16 or higher)
   - Download from [nodejs.org](https://nodejs.org/)
   - Verify installation: `node --version`

2. **npm** (comes with Node.js)
   - Verify installation: `npm --version`

3. **For Android Development:**
   - **Android Studio**: Download from [developer.android.com/studio](https://developer.android.com/studio)
   - **Android SDK**: Installed via Android Studio
   - **Android Emulator**: Set up through Android Studio AVD Manager
   - Or use a physical Android device with USB debugging enabled

4. **Environment variables for Android:**
   - `ANDROID_HOME`: Path to Android SDK
   - Add SDK tools to PATH

## Installation

1. Navigate to the project directory:
   ```bash
   cd SafetyCheckMobileApp
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

## Running the App

### Development Mode

1. Start the Metro bundler (only needed for development):
   ```bash
   npm start
   ```

2. In another terminal, run on Android:
   ```bash
   npm run android
   ```

   Or run on iOS (macOS only):
   ```bash
   npm run ios
   ```

### Physical Android device

- **USB:** `npm run start:usb` (in one terminal), then `npm run android` (in another)
- **Wireless:** See [CONNECTION_SETUP.md](CONNECTION_SETUP.md) for setup; then `npm run start:wireless` and configure device

## Building APK (Release)

You do **not** need to run the Metro server to build a release APK. The JavaScript bundle is produced during the Gradle build and embedded in the APK.

1. Ensure Android SDK and Java JDK are installed.
2. From the project root:
   ```bash
   npm run build:android
   ```
   Or manually (Unix/macOS/Git Bash):
   ```bash
   cd android && ./gradlew assembleRelease
   ```
   On Windows (PowerShell/CMD), run from the project root:
   ```bash
   cd android
   gradlew.bat assembleRelease
   ```

3. The APK is generated at:
   `android/app/build/outputs/apk/release/app-release.apk`

4. Install on a device: copy the APK to the device and open it, or use `adb install android/app/build/outputs/apk/release/app-release.apk`

## Project Structure

```
SafetyCheckMobileApp/
├── App.js                 # Main app entry point
├── app.json               # App name / displayName (React Native CLI)
├── package.json           # Dependencies and scripts
├── assets/                # Images, icons
├── navigation/
│   └── AppNavigator.js    # Navigation configuration
├── screens/
│   ├── HomeScreen.js      # Home screen
│   ├── ProfileScreen.js   # Profile screen
│   └── SettingsScreen.js  # Settings screen
└── android/               # Native Android project (Gradle)
```

## Push notifications (FCM)

The app uses Firebase Cloud Messaging for push notifications. On first launch it will ask for notification permission, then register the device token with your backend. See **[docs/FCM_SETUP.md](docs/FCM_SETUP.md)** for:

- Replacing the placeholder `android/app/google-services.json` with your Firebase project file
- Backend: storing FCM tokens and sending notifications with the Firebase Admin SDK

## Dependencies

- **@react-navigation/native**: Navigation library
- **@react-navigation/stack**: Stack navigator
- **react-native-screens**: Native screen components
- **react-native-safe-area-context**: Safe area handling
- **react-native-gesture-handler**: Gesture handling

## Development Tips

- Hot reloading is enabled by default when running with `npm start` and `npm run android`
- React Navigation docs: [reactnavigation.org](https://reactnavigation.org)
- React Native docs: [reactnative.dev](https://reactnative.dev)

## Troubleshooting

### "Could not connect to development server" error
If you're getting this error on a physical Android device, see **[CONNECTION_SETUP.md](CONNECTION_SETUP.md)** for detailed setup instructions.

**Quick fix:**
- **USB connection:** `npm run start:usb` then `npm run android`
- **Wireless connection:** `npm run start:wireless` (then configure device settings)

### Metro bundler issues
```bash
npm run start:reset
```
or
```bash
npm start -- --reset-cache
```

### Android build errors
- Ensure Android Studio and SDK are properly installed
- Check that `ANDROID_HOME` environment variable is set
- Verify Java JDK is installed (required for Android builds)

### Navigation not working
- Ensure all dependencies are installed: `npm install`
- Clear cache and restart: `npm start -- --reset-cache`

## License

This project is private and for development purposes.
