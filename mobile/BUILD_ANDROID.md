# Збірка й підпис Android APK

Команди розраховані на Manjaro з установленими JDK та Android SDK. Для підпису використовується `apksigner` з Android SDK Build Tools 36.0.0.

## 1. Підготувати Android-проєкт

Якщо це свіжа копія репозиторію, виконай із його кореня:

```bash
cd mobile
npm ci
npm run prebuild:android
cd ..
```

У `mobile/android/app/build.gradle` залиш `applicationId 'local.yeelight.app'`. Для оновлення збільш `versionCode` порівняно з установленою версією та задай новий `versionName`. Для релізу 1.1.0 після версії з кодом 1 це такі значення.

```groovy
versionCode 2
versionName "1.1.0"
```

Каталог `mobile/android/` ігнорується Git, тому після генерації Android-проєкту перевір ці значення.

## 2. Зібрати APK

Виконай із кореня репозиторію. Параметр `--max-workers=1` обмежує паралельність збірки, а `arm64-v8a` відповідає 64-бітним ARM-телефонам.

```bash
export ANDROID_HOME="$HOME/Android/Sdk"

cd mobile/android
./gradlew :app:assembleRelease --no-daemon --max-workers=1 \
  -PreactNativeArchitectures=arm64-v8a
```

Gradle запише APK у `mobile/android/app/build/outputs/apk/release/app-release.apk`.

## 3. Підписати й перевірити

Залишайся в `mobile/android`. Підстав шлях до свого файла ключів та його alias. Для оновлення використай той самий ключ, яким підписано встановлений APK. `apksigner` попросить пароль у терміналі. [Документація Android про підпис APK](https://developer.android.com/tools/apksigner)

```bash
APKSIGNER="$ANDROID_HOME/build-tools/36.0.0/apksigner"

"$APKSIGNER" sign \
  --ks "$HOME/шлях/до/yeelight-release.jks" \
  --ks-key-alias "твій-alias" \
  --out "$HOME/yeelight-local-1.1.0.apk" \
  app/build/outputs/apk/release/app-release.apk

"$APKSIGNER" verify --verbose --print-certs \
  "$HOME/yeelight-local-1.1.0.apk"
```

## 4. Оновити застосунок

Відкрий підписаний APK на телефоні й натисни **«Оновити»** або встанови його через ADB. Параметр `-r` зберігає дані застосунку. [Документація ADB](https://developer.android.com/tools/adb#appinstallation)

```bash
adb install -r "$HOME/yeelight-local-1.1.0.apk"
```
