type Language = 'ru' | 'en' | 'ro'

type PromptCopy = {
  role: string
  topic: string
  count: string
  sortingOn: string
  sortingOff: string
  only: string
  rulesTitle: string
  rules: string[]
  finish: string
  fallbackTopic: string
}

const copy: Record<Language, PromptCopy> = {
  ru: {
    role: 'Преобразуй приложенный документ с тестовыми вопросами в один валидный JSON-файл для импорта в San Quiz. Верни только JSON: без пояснений и markdown-ограждений.',
    topic: 'НАЗВАНИЕ СБОРНИКА',
    count: 'ВОПРОСОВ В ОДНОМ КВИЗЕ',
    sortingOn: 'Сначала сгруппируй вопросы по темам, сохраняя порядок тем из документа и исходный порядок вопросов внутри каждой темы.',
    sortingOff: 'Сохраняй исходный порядок вопросов и разделов документа.',
    only: 'Используй точно такую структуру. В каждом разделе должно быть не более указанного числа вопросов; последний раздел может быть короче.',
    rulesTitle: 'ПРАВИЛА',
    rules: [
      'Разделяй все найденные вопросы на квизы по указанному количеству вопросов в каждом квизе. Все квизы, кроме последнего, должны содержать ровно это число вопросов. Не ограничивай общее количество вопросов и никогда не выдумывай вопросы. Названия разделов: "Quiz N (Questions X–Y)", где X–Y — сквозные номера вопросов в итоговом порядке.',
      'Сохраняй исходный язык, формулировки и диакритические знаки. Удаляй только метки вариантов (a), b), A., 1.) и маркеры правильных ответов из текста вопроса и вариантов.',
      'Ищи правильные ответы по всем явным способам разметки: звёздочка до или после варианта либо его буквы; жирный шрифт, подчёркивание, выделение цветом; ✓ или [x]; ключ ответов в другом месте документа (например, Answers: 1-b, 2-a,c или таблица в конце, сопоставленная по номеру вопроса); фразы Correct answer:, Răspuns corect:, Ответ: и их эквиваленты. В одном документе могут сочетаться разные способы.',
      'Устанавливай isMultiple в true, если правильных вариантов больше одного или вопрос явно обозначен как множественный выбор (например, CM). Если метка и число отмеченных ответов расходятся, доверяй отмеченным ответам.',
      'Если правильный ответ определить невозможно, не угадывай и пропусти вопрос. Добавь его id в массив skippedQuestions верхнего уровня. В массив warnings верхнего уровня добавь сведения о повторяющихся или повреждённых вариантах. Если предупреждений или пропусков нет, верни пустые массивы.',
      'Встраивай изображение каждого вопроса прямо в его поле image как полный Base64 data URI, например data:image/webp;base64,UklGR.... Используй фактический MIME-тип; не используй пути, URL или заполнители и не обрезай строку. Если изображения нет, поле image не добавляй.',
      'id — уникальное целое число для каждого вопроса во всём файле. Назначай id в исходном порядке вопросов, начиная с 1; сохраняй назначенный id при сортировке по темам. В skippedQuestions указывай id пропущенных вопросов.',
      'При включённой сортировке группируй вопросы по темам в порядке первого появления темы в документе; внутри темы сохраняй исходный порядок. После сортировки разбей вопросы на квизы выбранного размера. При выключенной сортировке оставь исходный порядок.',
      'Проверь JSON: используй двойные кавычки, экранируй специальные символы и не ставь завершающие запятые. Не добавляй поля, которых нет в формате, кроме skippedQuestions и warnings верхнего уровня.',
      'Если ответ слишком длинный, остановись после полного квиза, закрой JSON и добавь отдельной строкой: CONTINUE_FROM: <id следующего вопроса>. После команды "continue" продолжи с того же места и используй тот же формат.'
    ],
    finish: 'Перед отправкой проверь, что JSON целиком корректен и его можно разобрать программно.',
    fallbackTopic: 'Указанная тема'
  },
  en: {
    role: 'Convert the attached document with test questions into ONE valid JSON file for San Quiz. Return ONLY the JSON: no explanations or Markdown fences.',
    topic: 'COLLECTION NAME',
    count: 'QUESTIONS PER QUIZ',
    sortingOn: 'First group questions by topic, keeping the topic order from the document and the original question order within each topic.',
    sortingOff: 'Keep the original order of questions and document sections.',
    only: 'Use exactly this structure. Each quiz may contain no more than the selected number of questions; the last quiz may contain fewer.',
    rulesTitle: 'RULES',
    rules: [
      'Split all found questions into quizzes using the selected number of questions per quiz. Every quiz except the last must contain exactly that many questions. Do not limit the total number of questions and never invent questions. Name chapters "Quiz N (Questions X–Y)", where X–Y are the continuous question numbers in the final order.',
      'Keep the original language, wording, and diacritics exactly. Remove only option labels (a), b), A., 1.) and correct-answer markers from question and option text.',
      'Check all ways correct answers may be marked: an asterisk before or after an option or its letter; bold, underline, highlight, or color; ✓ or [x]; an answer key elsewhere (for example, Answers: 1-b, 2-a,c or a table at the end matched by question number); phrases such as Correct answer:, Răspuns corect:, Ответ:, and their equivalents. Different styles may be mixed in one document.',
      'Set isMultiple to true if more than one option is correct or the question is explicitly labeled as multiple choice (for example, CM). If the label and the number of marked answers disagree, trust the marked answers.',
      'If a correct answer cannot be identified, do not guess and skip the question. Add its id to the top-level skippedQuestions array. Add details about duplicated or broken options to the top-level warnings array. Use empty arrays if there are no skipped questions or warnings.',
      'Embed each question image directly in that question’s image field as a complete Base64 data URI, for example data:image/webp;base64,UklGR.... Use the correct MIME type; do not use file paths, URLs, or placeholders, and do not truncate the string. If a question has no image, omit the image field.',
      'Use a unique integer id for every question across the entire file. Assign ids in original question order, starting at 1, and keep each assigned id when sorting by topic. Put the ids of skipped questions in skippedQuestions.',
      'When topic sorting is enabled, group questions by topic in the order each topic first appears in the document; preserve original order within each topic. Then split the sorted questions into quizzes of the selected size. When sorting is disabled, keep the original order.',
      'Validate the JSON: use double quotes, escape special characters, and do not use trailing commas. Do not add fields outside the format, except the top-level skippedQuestions and warnings arrays.',
      'If the response is too long, stop after a complete quiz, close the JSON, and add a separate line: CONTINUE_FROM: <next question id>. After I say "continue", resume from that point using the same format.'
    ],
    finish: 'Before returning the result, verify that the complete JSON is valid and can be parsed.',
    fallbackTopic: 'The specified topic'
  },
  ro: {
    role: 'Convertește documentul atașat cu întrebări de test într-un singur fișier JSON valid pentru San Quiz. Returnează DOAR JSON-ul: fără explicații sau blocuri Markdown.',
    topic: 'NUMELE COLECȚIEI',
    count: 'ÎNTREBĂRI PER QUIZ',
    sortingOn: 'Grupează mai întâi întrebările după teme, păstrând ordinea temelor din document și ordinea inițială a întrebărilor în cadrul fiecărei teme.',
    sortingOff: 'Păstrează ordinea inițială a întrebărilor și a secțiunilor din document.',
    only: 'Folosește exact această structură. Fiecare quiz poate conține cel mult numărul selectat de întrebări; ultimul quiz poate avea mai puține.',
    rulesTitle: 'REGULI',
    rules: [
      'Împarte toate întrebările găsite în quizuri folosind numărul selectat de întrebări per quiz. Fiecare quiz, cu excepția ultimului, trebuie să conțină exact acest număr. Nu limita numărul total de întrebări și nu inventa întrebări. Denumește capitolele "Quiz N (Questions X–Y)", unde X–Y sunt numerele consecutive ale întrebărilor în ordinea finală.',
      'Păstrează exact limba, formularea și diacriticele originale. Elimină doar etichetele variantelor (a), b), A., 1.) și marcajele răspunsurilor corecte din textul întrebărilor și variantelor.',
      'Verifică toate modalitățile de marcare a răspunsurilor corecte: asterisc înainte sau după variantă ori literă; text îngroșat, subliniat, evidențiat sau colorat; ✓ sau [x]; barem în altă parte (de exemplu, Answers: 1-b, 2-a,c sau un tabel final asociat numerelor întrebărilor); expresii precum Correct answer:, Răspuns corect:, Ответ: și echivalentele lor. În același document pot exista stiluri diferite.',
      'Setează isMultiple la true dacă sunt corecte mai multe variante sau dacă întrebarea este marcată explicit ca alegere multiplă (de exemplu, CM). Dacă eticheta și numărul răspunsurilor marcate nu coincid, ai încredere în răspunsurile marcate.',
      'Dacă răspunsul corect nu poate fi identificat, nu ghici și omite întrebarea. Adaugă id-ul acesteia în array-ul skippedQuestions de la nivel superior. Adaugă în array-ul warnings de la nivel superior detalii despre variante duplicate sau deteriorate. Folosește array-uri goale dacă nu există omisiuni sau avertismente.',
      'Încorporează imaginea fiecărei întrebări direct în câmpul image al întrebării ca URI Base64 complet, de exemplu data:image/webp;base64,UklGR.... Folosește tipul MIME corect; nu folosi căi, URL-uri sau texte provizorii și nu trunchia șirul. Dacă întrebarea nu are imagine, omite câmpul image.',
      'Folosește un id întreg unic pentru fiecare întrebare din întregul fișier. Atribuie id-urile în ordinea inițială a întrebărilor, începând cu 1, și păstrează id-ul atribuit la sortarea după teme. Include în skippedQuestions id-urile întrebărilor omise.',
      'Când sortarea după teme este activată, grupează întrebările după teme în ordinea primei apariții a fiecărei teme în document; păstrează ordinea inițială în interiorul temei. Apoi împarte întrebările sortate în quizuri de dimensiunea selectată. Când sortarea este dezactivată, păstrează ordinea inițială.',
      'Validează JSON-ul: folosește ghilimele duble, escapează caracterele speciale și nu adăuga virgule finale. Nu adăuga alte câmpuri în afară de format, cu excepția array-urilor skippedQuestions și warnings de la nivel superior.',
      'Dacă răspunsul este prea lung, oprește-te după un quiz complet, închide JSON-ul și adaugă pe o linie separată: CONTINUE_FROM: <id-ul următoarei întrebări>. După ce spun "continue", continuă din acel punct folosind același format.'
    ],
    finish: 'Înainte de a returna rezultatul, verifică dacă întregul JSON este valid și poate fi procesat.',
    fallbackTopic: 'Tema specificată'
  }
}

export function makePrompt(topic: string, count: number, sorted: boolean, language: Language = 'ru'): string {
  const text = copy[language] ?? copy.ru
  const name = topic.trim() || text.fallbackTopic
  const chapterName = `Quiz 1 (Questions 1–${count})`
  const sorting = sorted ? text.sortingOn : text.sortingOff
  const example = {
    fileVersion: '2.0',
    data: {
      name,
      quizChapters: [{
        name: chapterName,
        questions: [{
          id: 1,
          text: 'Question text',
          options: [
            { text: 'Option text', isCorrect: true },
            { text: 'Option text', isCorrect: false }
          ],
          isMultiple: false,
          image: 'data:image/webp;base64,UklGR...'
        }]
      }]
    },
    skippedQuestions: [],
    warnings: []
  }

  return [
    text.role,
    '',
    `${text.topic}: ${JSON.stringify(name)}`,
    `${text.count}: ${count}`,
    sorting,
    '',
    text.only,
    JSON.stringify(example, null, 2),
    '',
    `${text.rulesTitle}:`,
    ...text.rules.map((rule, index) => `${index + 1}. ${rule}`),
    '',
    text.finish
  ].join('\n')
}
