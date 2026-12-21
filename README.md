# 你好! Китайский HSK 1–5

Интерактивный сайт для изучения китайского языка от HSK1 до HSK5
на TypeScript + Vite.

## Запуск

```bash
npm install
npm run dev      # разработка (http://localhost:5173)
npm run build    # продакшн-сборка в dist/
```

## Что внутри

| Раздел | Что умеет |
|---|---|
| 📚 Словарь | 2501 слово (HSK1–5), фильтры по уровню и теме, поиск, избранное, прогресс по уровням, пагинация |
| 🧩 Грамматика | 30 тем (по 6 на уровень): объяснение RU + примеры с озвучкой |
| ✍️ Черты | Порядок написания черт: анимация по штрихам, шаги вперёд/назад, скорость |
| 🎧 Диктант | Слово на слух → выбрать иероглиф / перевод / напечатать пиньинь |
| 🃏 Флеш-карточки | Колоды по уровням, 3D-переворот, отметки «знаю» |
| 🎯 Тест | Вопросы в обе стороны, счёт и серия, выбор уровня |
| 🌐 Переводчик | Фраза → русский (MyMemory API) + пиньинь (pinyin-pro) |
| 🎧 Голоса | 3 движка озвучки: SpeechSynthesis (выбор системного голоса), Youdao, Google TTS; скорость и тон |

Прогресс («знаю», избранное, настройки голоса, до-переведённые слова)
хранится в `localStorage`.

## Бесплатные API и данные (без ключей)

| Источник | Использование | Где |
|---|---|---|
| Официальные списки HSK (Hanban 2012), зеркало hskhsk.com | Все 2501 слово: иероглифы, пиньинь, EN-глоссы (CC-CEDICT) | `scripts/build_vocab.py` |
| MyMemory Translation Memory API | EN → RU перевод глоссов при сборке; живой переводчик и кнопка перевода слова на сайте (лимит — дневная квота по IP) | `scripts/build_vocab.py`, `src/main.ts` |
| hanzi-writer-data (Make Me A Hanzi, лицензия Arphic) через CDN jsDelivr | Данные stroke order: локальная копия для HSK1 + CDN для остальных символов | `public/data/strokes/`, `src/strokes.ts` |
| Youdao dictvoice / Google Translate TTS | Онлайн-голоса озвучки | `src/main.ts` (`speak`) |
| pinyin-pro (npm, локально) | Пиньинь для произвольных фраз в переводчике | `src/main.ts` |

Русские переводы: HSK1–3 полностью (150 + 151 + 300), в HSK4 и HSK5 —
по 150 частотных слов вручную (`scripts/ru_manual.json`, `scripts/ru_overrides.json`),
остаток — через MyMemory API. В карточке слова без RU есть кнопка
«Перевести на русский», перевод кэшируется в браузере.

## Пересборка словаря

```bash
# скачать списки, перевести остаток через MyMemory (квота суточная -
# скрипт кэширует прогресс в scripts/cache/ru_cache.json и продолжает
# с места останова при повторном запуске)
python3 scripts/build_vocab.py

# (опционально) офлайн-перевод остатка локальной моделью Argos EN->RU:
# нужен Python 3.11/3.12 + pip install argostranslate
python3 scripts/translate_argos.py
python3 scripts/build_vocab.py --no-translate

# скачать stroke-данные для символов HSK1
python3 scripts/download_strokes.py --levels 1
```

## Структура

```
src/
  data.ts            курируемый HSK1 (примеры, картинки) + фразы
  data/generated.ts  АВТОГЕНЕРАЦИЯ: слова HSK1-5 (scripts/build_vocab.py)
  data/vocab.ts      агрегатор: generated + curated, уровни, кэш переводов
  data/grammar.ts    30 грамматических тем
  strokes.ts         загрузчик и SVG-рендер stroke order
  main.ts            вся интерактивная логика
  style.css          базовые стили
  sections.css       стили новых секций (голос, грамматика, диктант, черты)
public/
  images/            сгенерированные иллюстрации (hero, tea, dog, plane, beijing, taxi)
  data/strokes/      локальные stroke JSON для символов HSK1
scripts/
  build_vocab.py     сборка словаря из официальных списков + MyMemory
  ru_manual.json     ручные RU-переводы ядра HSK3-5
  ru_overrides.json  ручные RU-переводы недостающих слов HSK1
  download_strokes.py
  translate_argos.py офлайн-переводчик (fallback)
  cache/             кэш сырых списков и переводов
```
