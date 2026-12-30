[English](README.md) | **Русский**

# Spotify Idle Sleep

Лёгкое расширение для [Spicetify](https://spicetify.app/) без внешних зависимостей, которое снижает нагрузку Spotify на **CPU, GPU и ОЗУ** в фоне — без поломки звука, медиа-клавиш и иконок в боковом меню.

Работает на **Linux, Windows и macOS**.

## Реальные замеры

Замеры на Arch Linux (Spotify `1.3.12.2781`, CEF / `Chrome/156.0.8078.80`, Spicetify `2.46.7`):

| Метрика | Обычный Spotify | С Idle Sleep (v2.1) | Изменение |
|---|---:|---:|---:|
| **`renderer` CPU** | `33.0%` | **`7.0%`** | **-4.7×** |
| **`gpu-process` CPU** | `12.6%` | **`1.0%`** | **-12.6×** |
| **Главный процесс CPU** | `6.8%` | **`5.0%`** | -1.4× |
| **Весь Spotify CPU** | **`~53%`** | **`13.0%`** | **-4.1×** |
| **Всего PSS (ОЗУ)** | `1 612 МБ` | **`1 403–1 509 МБ`** | **-103…-209 МБ** |

> *Честно о возможностях:* расширение внутри renderer-процесса Spotify не может убрать базовые ~1.2–1.3 ГБ Chromium (CEF), C++-ядра и Widevine DRM. Зато оно **реально убирает** постоянный фоновый жор CPU/GPU и раздувание React-интерфейса.

## Как это работает

1. **Active** — нулевые накладные расходы, обычный `requestAnimationFrame` и стандартный UI.
2. **Soft Sleep** (через `10 сек` без фокуса или при сворачивании):
   - Отключает CSS-анимации, переходы и `backdrop-filter` через `0.001ms` и `1` итерацию (вместо `none`), чтобы события `animationend` / `transitionend` продолжали срабатывать и **лениво загружаемые иконки в боковом меню не пропадали**.
   - Ставит на паузу `<video>` (Canvas / клипы) и перехватывает новые попытки запуска видео, не трогая `<audio>`.
   - Троттлит `requestAnimationFrame` с дедупликацией (`WeakMap`) и лимитом очереди.
3. **Deep Sleep** (через `90 сек` без фокуса или при сворачивании):
   - Всё из Soft Sleep + опциональная парковка роута React на лёгкий `/search`, чтобы React штатно размонтировал тяжёлые плейлисты, тексты песен и сетки обложек.
   - При возврате фокуса на окно автоматически возвращает на предыдущий путь.

## Управление в меню

Открой **Меню профиля → Idle Sleep**:

- **Enabled** — вкл/выкл автоматический Soft/Deep Sleep.
- **Always disable animations** — отключать анимации и блюр даже в активном окне.
- **Always kill Canvas/videos** — всегда блокировать зацикленные видео Canvas.
- **Park route in Deep Sleep** — вкл/выкл автоматическую парковку роута.
- **Sleep now (test Deep Sleep)** — включить Deep Sleep вручную для проверки.
- **Wake up** — вручную вернуться в режим Active.
- **Show status** — показать текущий режим и размер `JS heap`.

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
