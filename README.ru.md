[English](README.md) | **Русский**

# Spotify Idle Sleep

Лёгкое расширение для [Spicetify](https://spicetify.app/) без внешних зависимостей, которое снижает нагрузку Spotify на **CPU, GPU и ОЗУ** в фоне — без поломки звука, медиа-клавиш и иконок в боковом меню.

Работает на **Linux, Windows и macOS**.

## Реальные замеры

Замеры на Void Linux (`Linux 6.18.71_1`, Ryzen 5 PRO 4650U, Spotify `1.2.95.453` Flatpak, CEF / `Chrome/146.0.7680.179`, Spicetify `2.47.0`, с установленным Spicy Lyrics), окно без фокуса при воспроизведении музыки (усреднение по интервалам 10–15 сек через `/proc`):

| Метрика | Обычный Spotify | Idle Sleep v2.1 | Idle Sleep v2.2 *(+ Spicy Lyrics)* | К Stock |
|---|---:|---:|---:|---:|
| **`renderer` CPU** | `46.6%` *(38.7–54.4%)* | `21.3%` *(19.2–22.4%)* | **`10.1%`** *(7.4–12.8%)* | **-4.6×** |
| **`gpu-process` CPU** | `2.3%` *(2.2–2.3%)* | `0.4%` *(0.4–0.5%)* | **`0.45%`** *(0.4–0.5%)* | **-5.0×** |
| **Главный процесс CPU** | `7.5%` *(7.0–7.9%)* | `6.3%` *(6.1–6.6%)* | **`6.3%`** *(6.1–6.5%)* | **-1.2×** |
| **Весь Spotify CPU** | **`56.8%`** *(49.1–64.5%)* | `28.1%` *(26.4–29.3%)* | **`17.0%`** *(14.1–19.9%)* | **-3.3×** |
| **Всего PSS (ОЗУ)** | `1 766–1 985 МБ` | `1 909–1 942 МБ` | **`1 298–1 308 МБ`**\* | **−463…−687 МБ** |

*\*Замер сделан после свежего перезапуска на 9 процессах Spotify (процессы `AudioService` и `OnDeviceModelService`, суммарно ~67 МБ в прошлых прогонах на 11 процессах, не запускались).*

> *Честно о возможностях:* расширение внутри renderer-процесса Spotify не может убрать базовые ~1.2–1.3 ГБ Chromium (CEF), C++-ядра и Widevine DRM. Зато оно **реально убирает** постоянный фоновый жор CPU/GPU и раздувание React-интерфейса.

## Как это работает

1. **Active** — нулевые накладные расходы, обычный `requestAnimationFrame` и стандартный UI.
2. **Soft Sleep** (через `10 сек` без фокуса или при сворачивании):
   - Отключает CSS-анимации, переходы и `backdrop-filter` через `0.001ms` и `1` итерацию (вместо `none`), чтобы события `animationend` / `transitionend` продолжали срабатывать и **лениво загружаемые иконки в боковом меню не пропадали**.
   - Ставит на паузу `<video>` (Canvas / клипы) и перехватывает новые попытки запуска видео, не трогая `<audio>`.
   - Троттлит `requestAnimationFrame` с дедупликацией (`WeakMap`) и лимитом очереди.
3. **Deep Sleep** (через `90 сек` без фокуса или при сворачивании):
   - Всё из Soft Sleep + более сильный троттлинг `rAF` (`0.5 FPS` / `2000ms`, против `2 FPS` / `500ms` в Soft Sleep) + опциональная парковка роута React на лёгкий `/search`, чтобы React штатно размонтировал тяжёлые плейлисты, тексты песен и сетки обложек.
   - При возврате фокуса на окно автоматически возвращает на предыдущий путь.

## Интеграция с Spicy Lyrics

Работает автоматически, если установлен [Spicy Lyrics](https://github.com/Spikerko/spicy-lyrics) (если его нет — нулевой оверхед и никаких ошибок):

- **Заморозка декоративных слоёв и блюра во сне** — скрывает декоративные WebGL/2D-слои (`canvas.spicy-dynamic-bg` / Kawarp, сезонный снег `.SpicySnow` / `.SnowFrost` / `.SnowFlakes`, `.CanvasAmbient`), ставит на паузу `video.AnimatedArtwork` и `.CanvasLayer video`, отключает `filter: blur(...)` на текстах/модалках и сбрасывает `will-change: auto` внутри `#SpicyLyricsPage` и `#SpicyLyricsNPVCard` (не скрывая сами контейнеры с текстом и иконки бокового меню).
- **Учёт Popup Lyrics (Document PiP)** — если открыто видимое окно `.spicy-pip-wrapper`, парковка роута пропускается и `requestAnimationFrame` не троттлится, чтобы плавающее окно с текстом оставалось плавным, даже когда главное окно Spotify без фокуса.
- **Защита Fullscreen** — не паркует роут, пока активен `#SpicyLyricsPage.Fullscreen`.
- **Глубокий троттлинг в Deep Sleep** — замедляет фоновый `AnimationFrameLoop` / Kawarp до `0.5 FPS` (`2000ms`), если Popup Lyrics не открыт.

## Управление в меню

Открой **Меню профиля → Idle Sleep**:

- **Enabled** — вкл/выкл автоматический Soft/Deep Sleep.
- **Always disable animations** — отключать анимации и блюр даже в активном окне.
- **Always kill Canvas/videos** — всегда блокировать зацикленные видео Canvas.
- **Park route in Deep Sleep** — вкл/выкл автоматическую парковку роута.
- **Spicy Lyrics optimization** — замораживать декоративные канвасы/блюр/GPU-слои Spicy Lyrics во сне.
- **Keep Spicy Popup Lyrics alive** — не замораживать и не парковать роут при открытом окне Popup Lyrics (PiP).
- **Sleep now (test Deep Sleep)** — включить Deep Sleep вручную для проверки.
- **Wake up** — вручную вернуться в режим Active.
- **Show status** — показать текущий режим, статус Spicy Lyrics и размер `JS heap`.

## Установка

### Через Spicetify Marketplace (рекомендуется)
Найди **Idle Sleep** во вкладке **Extensions** в Marketplace и нажми **Install**.

### Вручную
1. Скопируй `spotify-idle-sleep.js` в папку `Extensions`:
   - **Linux / macOS:** `~/.config/spicetify/Extensions/`
   - **Windows:** `%appdata%\spicetify\Extensions\`
2. Подключи и примени:
   ```bash
   spicetify config extensions spotify-idle-sleep.js
   spicetify apply
   ```
3. Перезапусти Spotify.

### Удаление
```bash
spicetify config extensions spotify-idle-sleep.js-
spicetify apply
```

## Примечания
- **Не трогает** `<audio>`, Widevine DRM и системные файлы.
- Не использует `content-visibility: hidden` или `visibility: hidden` на боковом меню/навигации, поэтому не вызывает баги с `ResizeObserver` (100% CPU) и пропавшими иконками.

## Лицензия
[MIT](LICENSE)
