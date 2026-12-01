# Android release signing

The Android release build reads signing credentials from the environment and never stores them in the project:

- `VPLAYER_KEYSTORE_FILE`
- `VPLAYER_KEYSTORE_PASSWORD`
- `VPLAYER_KEY_ALIAS`
- `VPLAYER_KEY_PASSWORD`

Set all four variables before running `.\gradlew.bat assembleRelease` from the `android` directory. If they are all unset, Gradle produces an unsigned release APK for build verification only. It cannot be installed until signed.

Keep the keystore and its passwords backed up securely. Do not commit the keystore, passwords, or environment files. A signed APK distributed outside Google Play can still receive Android's unknown-source or Play Protect warnings.
