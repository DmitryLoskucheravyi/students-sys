CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role ENUM('manager','teacher','student') NOT NULL,
  name VARCHAR(120) NOT NULL,
  login VARCHAR(40) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  phone VARCHAR(30) NULL,
  avatar VARCHAR(32) NULL,        -- id з готового набору аватарок
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  token_version INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Сесії входу: «Вийти» видаляє рядок, і токен з цього пристрою більше не діє.
CREATE TABLE IF NOT EXISTS auth_sessions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_auth_sessions_user (user_id),
  INDEX idx_auth_sessions_exp (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Кабінети вчителя: сервіс (Zoom, Google Meet...) і посилання. Обираються під час постановки в розклад.
CREATE TABLE IF NOT EXISTS teacher_rooms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  teacher_id INT NOT NULL,
  service VARCHAR(60) NOT NULL,
  url VARCHAR(300) NOT NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,   -- підставляється, коли вчителя ставлять у розклад
  position INT NOT NULL DEFAULT 0,
  FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_rooms_teacher (teacher_id, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Курс: зміст навчання і роадмап. З абонементом не пов'язаний.
CREATE TABLE IF NOT EXISTS courses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  summary VARCHAR(300) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roadmap_steps (
  id INT AUTO_INCREMENT PRIMARY KEY,
  course_id INT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  title VARCHAR(120) NOT NULL,
  description VARCHAR(300) NULL,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  INDEX idx_steps_course (course_id, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roadmap_progress (
  student_id INT NOT NULL,
  step_id INT NOT NULL,
  done_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  marked_by INT NULL,
  PRIMARY KEY (student_id, step_id),
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (step_id) REFERENCES roadmap_steps(id) ON DELETE CASCADE,
  FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Учень на курсі напряму, без розкладу. Вчитель необов'язковий: він бачить курс і веде прогрес учня.
CREATE TABLE IF NOT EXISTS course_students (
  course_id INT NOT NULL,
  student_id INT NOT NULL,
  teacher_id INT NULL,
  added_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (course_id, student_id),
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (added_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_course_students_student (student_id),
  INDEX idx_course_students_teacher (teacher_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Підпункти етапу. Етап вважається пройденим, коли позначено всі його підпункти.
CREATE TABLE IF NOT EXISTS roadmap_substeps (
  id INT AUTO_INCREMENT PRIMARY KEY,
  step_id INT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  title VARCHAR(160) NOT NULL,
  FOREIGN KEY (step_id) REFERENCES roadmap_steps(id) ON DELETE CASCADE,
  INDEX idx_substeps_step (step_id, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roadmap_substep_progress (
  student_id INT NOT NULL,
  substep_id INT NOT NULL,
  done_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  marked_by INT NULL,
  PRIMARY KEY (student_id, substep_id),
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (substep_id) REFERENCES roadmap_substeps(id) ON DELETE CASCADE,
  FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Абонемент-шаблон: кількість уроків і базова вартість заняття.
CREATE TABLE IF NOT EXISTS plans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  lessons_count INT NOT NULL,
  price_per_lesson DECIMAL(10,2) NOT NULL,
  valid_days INT NOT NULL DEFAULT 30,
  color VARCHAR(16) NOT NULL DEFAULT 'red',  -- колір квитка; видані абонементи беруть його з виду
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Абонемент учня: вартість заняття можна скоригувати окремо від шаблону.
CREATE TABLE IF NOT EXISTS subscriptions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  plan_id INT NULL,
  name VARCHAR(120) NOT NULL,
  lessons_total INT NOT NULL,
  lessons_used INT NOT NULL DEFAULT 0,
  price_per_lesson DECIMAL(10,2) NOT NULL,
  sold_amount DECIMAL(10,2) NULL,  -- сума в момент видачі: «продано» у статистиці не змінюється після правок
  starts_on DATE NOT NULL,
  expires_on DATE NOT NULL,
  status ENUM('active','closed') NOT NULL DEFAULT 'active',
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_subs_student (student_id, status, expires_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ручне списання уроків з абонемента: без заняття в розкладі. Ціна фіксується в момент списання.
CREATE TABLE IF NOT EXISTS subscription_writeoffs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  subscription_id INT NOT NULL,
  lessons INT NOT NULL,
  price_per_lesson DECIMAL(10,2) NOT NULL,
  done_on DATE NOT NULL,
  note VARCHAR(300) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_writeoffs_date (done_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Урок — шаблон: назва, курс, тривалість, місце. Хто веде, хто вчиться і коли — у lesson_schedules.
-- teacher_id: вчитель за замовчуванням, підставляється під час постановки в розклад.
-- lesson_students лишилася від старої моделі: з неї переноситься склад під час міграції.
CREATE TABLE IF NOT EXISTS lessons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  course_id INT NULL,
  teacher_id INT NULL,
  duration_min INT NOT NULL DEFAULT 60,
  location VARCHAR(200) NULL,
  note VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  FOREIGN KEY (teacher_id) REFERENCES users(id),
  INDEX idx_lessons_teacher (teacher_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lesson_students (
  lesson_id INT NOT NULL,
  student_id INT NOT NULL,
  PRIMARY KEY (lesson_id, student_id),
  FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_ls_student (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Постановка уроку в розклад: постійно (дні тижня) або одноразово, зі своїм вчителем і учнями.
CREATE TABLE IF NOT EXISTS lesson_schedules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lesson_id INT NOT NULL,
  teacher_id INT NULL,
  kind ENUM('weekly','once') NOT NULL,
  weekday TINYINT NULL,            -- старі записи: один день, 1 = Пн ... 7 = Нд
  weekdays VARCHAR(20) NULL,       -- дні постановки через кому, напр. "1,4"
  room_id INT NULL,                -- кабінет вчителя: його посилання стає місцем занять
  start_time TIME NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NULL,
  materialized_until DATE NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
  FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (room_id) REFERENCES teacher_rooms(id) ON DELETE SET NULL,
  INDEX idx_schedules_teacher (teacher_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS schedule_students (
  schedule_id INT NOT NULL,
  student_id INT NOT NULL,
  PRIMARY KEY (schedule_id, student_id),
  FOREIGN KEY (schedule_id) REFERENCES lesson_schedules(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_ss_student (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Конкретне заняття в календарі. Скасування і перенесення змінюють лише його.
CREATE TABLE IF NOT EXISTS lesson_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lesson_id INT NOT NULL,
  schedule_id INT NOT NULL,
  original_starts_at DATETIME NOT NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  status ENUM('scheduled','completed','cancelled') NOT NULL DEFAULT 'scheduled',
  cancel_reason VARCHAR(300) NULL,
  location VARCHAR(200) NULL,      -- місце чи посилання лише цього заняття; порожньо: місце з уроку
  completed_at DATETIME NULL,
  FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
  FOREIGN KEY (schedule_id) REFERENCES lesson_schedules(id) ON DELETE CASCADE,
  UNIQUE KEY uq_occurrence (schedule_id, original_starts_at),
  INDEX idx_sessions_time (starts_at, status),
  INDEX idx_sessions_lesson (lesson_id, starts_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Відвідування і списання: ціна фіксується на момент заняття.
CREATE TABLE IF NOT EXISTS attendance (
  session_id INT NOT NULL,
  student_id INT NOT NULL,
  attended TINYINT(1) NOT NULL,
  subscription_id INT NULL,
  price_charged DECIMAL(10,2) NULL,
  PRIMARY KEY (session_id, student_id),
  FOREIGN KEY (session_id) REFERENCES lesson_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE SET NULL,
  INDEX idx_att_student (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Запит учня на скасування або перенесення.
CREATE TABLE IF NOT EXISTS session_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  student_id INT NOT NULL,
  kind ENUM('cancel','reschedule') NOT NULL,
  reason VARCHAR(300) NULL,
  proposed_starts_at DATETIME NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  resolved_by INT NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES lesson_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_req_status (status, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Домашнє належить постановці: його бачать лише учні цієї групи.
-- Домашнє до уроку (lesson_id + schedule_id) або до теми роадмапу (course_id, теми в homework_topics).
-- Домашнє до теми отримують учні курсу; якщо teacher_id заданий, лише учні цього вчителя.
CREATE TABLE IF NOT EXISTS homework (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lesson_id INT NULL,
  schedule_id INT NULL,
  session_id INT NULL,
  course_id INT NULL,
  teacher_id INT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NULL,
  due_at DATETIME NOT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
  FOREIGN KEY (schedule_id) REFERENCES lesson_schedules(id) ON DELETE SET NULL,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (session_id) REFERENCES lesson_sessions(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_hw_lesson (lesson_id, due_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Теми роадмапу, яких стосується домашнє: етап цілком (substep_id порожній) або окремий підпункт.
CREATE TABLE IF NOT EXISTS homework_topics (
  id INT AUTO_INCREMENT PRIMARY KEY,
  homework_id INT NOT NULL,
  step_id INT NOT NULL,
  substep_id INT NULL,
  FOREIGN KEY (homework_id) REFERENCES homework(id) ON DELETE CASCADE,
  FOREIGN KEY (step_id) REFERENCES roadmap_steps(id) ON DELETE CASCADE,
  FOREIGN KEY (substep_id) REFERENCES roadmap_substeps(id) ON DELETE CASCADE,
  INDEX idx_hw_topics_hw (homework_id),
  INDEX idx_hw_topics_step (step_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  homework_id INT NOT NULL,
  student_id INT NOT NULL,
  comment TEXT NULL,
  status ENUM('submitted','returned','accepted') NOT NULL DEFAULT 'submitted',
  grade TINYINT NULL,
  feedback TEXT NULL,
  submitted_at DATETIME NOT NULL,
  first_submitted_at DATETIME NULL,  -- перша здача: за нею видно запізнення, повторна здача після повернення не рахується
  reviewed_at DATETIME NULL,
  reviewed_by INT NULL,
  UNIQUE KEY uq_submission (homework_id, student_id),
  FOREIGN KEY (homework_id) REFERENCES homework(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submission_files (
  id INT AUTO_INCREMENT PRIMARY KEY,
  submission_id INT NOT NULL,
  kind ENUM('file','archive','screenshot') NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(80) NOT NULL,
  mime VARCHAR(120) NULL,
  size BIGINT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Вміст файлів домашніх у проді: диск безкоштовного хостингу стирається під час рестарту.
-- Файл ділиться на частини: TiDB не приймає рядок більше 6 МБ.
CREATE TABLE IF NOT EXISTS file_chunks (
  stored_name VARCHAR(80) NOT NULL,
  part INT NOT NULL,
  gzipped TINYINT(1) NOT NULL,
  stored_size INT NOT NULL,
  data MEDIUMBLOB NOT NULL,
  PRIMARY KEY (stored_name, part)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Тести. Створює менеджер; учневі тест відкривають окремо, за бажанням із темами роадмапу.
CREATE TABLE IF NOT EXISTS quizzes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  description VARCHAR(1000) NULL,
  -- Тести вчителя чекають на схвалення менеджера; тести менеджера одразу в загальному списку.
  status ENUM('approved','pending','rejected') NOT NULL DEFAULT 'approved',
  review_note VARCHAR(300) NULL,
  -- Публічне посилання /q/<token>: пройти може будь-хто, записується лише результат учня.
  share_token VARCHAR(32) NULL UNIQUE,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Картинки питань лежать у тому самому сховищі, що й файли домашніх.
CREATE TABLE IF NOT EXISTS quiz_images (
  stored_name VARCHAR(80) PRIMARY KEY,
  mime VARCHAR(40) NOT NULL,
  size INT NOT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_questions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  quiz_id INT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  text VARCHAR(2000) NOT NULL,  -- з кодом у ^^…^^
  image VARCHAR(80) NULL,
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
  FOREIGN KEY (image) REFERENCES quiz_images(stored_name) ON DELETE SET NULL,
  INDEX idx_quiz_questions (quiz_id, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_options (
  id INT AUTO_INCREMENT PRIMARY KEY,
  question_id INT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  text VARCHAR(200) NOT NULL,
  is_correct TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (question_id) REFERENCES quiz_questions(id) ON DELETE CASCADE,
  INDEX idx_quiz_options (question_id, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Тест, відкритий учневі. Одна спроба; менеджер може дозволити пройти ще раз.
CREATE TABLE IF NOT EXISTS quiz_assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  quiz_id INT NOT NULL,
  student_id INT NOT NULL,
  course_id INT NULL,
  due_at DATETIME NULL,
  assigned_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at DATETIME NULL,
  score INT NULL,
  max_score INT NULL,
  UNIQUE KEY uq_quiz_student (quiz_id, student_id),
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_quiz_assign_student (student_id, submitted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Обрані учнем варіанти. Бал рахується при здачі й зберігається в призначенні.
CREATE TABLE IF NOT EXISTS quiz_answers (
  assignment_id INT NOT NULL,
  question_id INT NOT NULL,
  option_id INT NOT NULL,
  PRIMARY KEY (assignment_id, option_id),
  FOREIGN KEY (assignment_id) REFERENCES quiz_assignments(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES quiz_questions(id) ON DELETE CASCADE,
  FOREIGN KEY (option_id) REFERENCES quiz_options(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Сайт школи. Заявка з форми «Записатись»: менеджер бачить її в кабінеті, а якщо задано бота — і в Telegram.
CREATE TABLE IF NOT EXISTS leads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  note VARCHAR(500) NULL,
  contact ENUM('call','telegram','viber') NULL,  -- як зручніше звʼязатися
  status ENUM('new','done') NOT NULL DEFAULT 'new',
  telegram_sent TINYINT(1) NOT NULL DEFAULT 0,
  client_key VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_leads_status (status, id),
  UNIQUE KEY uq_leads_client_key (client_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Адміністратор бота заявок: той, хто першим написав боту /start. Рядок лише один (id = 1).
CREATE TABLE IF NOT EXISTS telegram_admin (
  id TINYINT PRIMARY KEY,
  chat_id BIGINT NOT NULL,
  name VARCHAR(120) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Відгуки на сайті. Додає менеджер; на сайті лише опубліковані.
CREATE TABLE IF NOT EXISTS reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  author VARCHAR(80) NOT NULL,
  author_role VARCHAR(60) NULL,
  text VARCHAR(1200) NOT NULL,
  course_id INT NULL,
  -- Курс сайту (id напрямку з client/src/site/directions.js). course_id — старі відгуки, привʼязані до курсу кабінету
  direction VARCHAR(40) NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Контакти школи на сайті: телефон, Telegram, Instagram, адреса, email. Ключ — значення.
CREATE TABLE IF NOT EXISTS site_settings (
  name VARCHAR(40) PRIMARY KEY,
  value VARCHAR(300) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Картинки сайту (скріни проєктів учнів). Самі байти — у сховищі файлів, як картинки тестів.
CREATE TABLE IF NOT EXISTS site_images (
  stored_name VARCHAR(48) PRIMARY KEY,
  mime VARCHAR(40) NOT NULL,
  size INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Проєкти учнів на сайті. Додає менеджер; автор — як підписати (ім'я чи «учень 12 років»), не акаунт.
CREATE TABLE IF NOT EXISTS projects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  author VARCHAR(80) NULL,
  description VARCHAR(600) NULL,
  course_id INT NULL,
  url VARCHAR(300) NULL,
  image VARCHAR(48) NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Напрямок на сайті («Курси» для відвідувача): складається з курсів системи у заданому порядку.
-- Вигляд (іконку й колір) бере з першого курсу. Складає менеджер.
CREATE TABLE IF NOT EXISTS directions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  summary VARCHAR(600) NULL,
  cover VARCHAR(48) NULL,
  icon_image VARCHAR(48) NULL,
  position INT NOT NULL DEFAULT 0,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS direction_courses (
  direction_id INT NOT NULL,
  course_id INT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  PRIMARY KEY (direction_id, course_id),
  FOREIGN KEY (direction_id) REFERENCES directions(id) ON DELETE CASCADE,
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Папки тестів: у кожного менеджера й вчителя свої. Тест у папках одного власника — щонайбільше в одній.
CREATE TABLE IF NOT EXISTS quiz_folders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  owner_id INT NOT NULL,
  name VARCHAR(80) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_quiz_folder_name (owner_id, name),
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_folder_items (
  folder_id INT NOT NULL,
  quiz_id INT NOT NULL,
  PRIMARY KEY (folder_id, quiz_id),
  INDEX idx_quiz_folder_items_quiz (quiz_id),
  FOREIGN KEY (folder_id) REFERENCES quiz_folders(id) ON DELETE CASCADE,
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Замітки менеджерів: спільні для всіх менеджерів. Автор лишається підписом, навіть якщо його акаунт видалять.
CREATE TABLE IF NOT EXISTS notes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  body TEXT NULL,
  author_id INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_notes_updated (updated_at),
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Свої назви програм для сертифікатів (крім курсів сайту). Сертифікати не зберігаються, лише ці назви.
CREATE TABLE IF NOT EXISTS certificate_programs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  title_en VARCHAR(120) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
