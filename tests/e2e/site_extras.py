"""Сайт: пробне заняття, подарунковий сертифікат, спосіб звʼязку в заявці й кнопка Telegram, тривалість курсів,
блоки сторінки курсу («Спробуй сам» для кожного курсу, таймлайн, калькулятор, опитувальник, шлях), статті для батьків."""
import hashlib, json, os, pathlib, re, time, urllib.request
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:3101"
APP = BASE + "/cabinet"
TG = os.environ["TELEGRAM_API_BASE"]
TG_SECRET = hashlib.sha256(("webhook:" + os.environ["TELEGRAM_BOT_TOKEN"]).encode()).hexdigest()
OUT = pathlib.Path(os.environ["SHOTS"]); OUT.mkdir(parents=True, exist_ok=True)
results, console = [], []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra else ""), flush=True)

def new(b, w=1280, h=900):
    ctx = b.new_context(viewport={"width": w, "height": h}, locale="uk-UA", color_scheme="light")
    p = ctx.new_page()
    p.on("console", lambda m: console.append(f"{m.type}: {m.text}") if m.type == "error" and "status of 4" not in m.text else None)
    p.on("pageerror", lambda e: console.append(f"pageerror: {e}"))
    return ctx, p

def login(p, u, pw):
    p.goto(APP); p.wait_for_load_state("networkidle")
    p.get_by_label("Логін").fill(u); p.locator("input[type=password]").fill(pw)
    p.get_by_role("button", name="Увійти").click(); p.wait_for_selector(".rail"); p.wait_for_load_state("networkidle")

def api(ctx, m, path, **kw): return ctx.request.fetch(f"{BASE}/api{path}", method=m, **kw)

def tg_messages():
    with urllib.request.urlopen(f"{TG}/_messages") as r: return json.loads(r.read())

def tg_wait(n, timeout=8):
    end = time.time() + timeout
    while time.time() < end:
        if len(tg_messages()) >= n: break
        time.sleep(0.2)
    return tg_messages()

def over(p): return p.evaluate("document.documentElement.scrollWidth - innerWidth")

with sync_playwright() as pw:
    b = pw.chromium.launch()

    # Підготовка: абонементи на сайті, Telegram школи, адмін бота
    mc, m = new(b); login(m, "manager", "manager123")
    plans = api(mc, "GET", "/site-admin/showcase").json()["plans"]
    api(mc, "PUT", "/site-admin/showcase", data={"plan_ids": [p["id"] for p in plans if p["is_active"]]})
    api(mc, "PUT", "/site-admin/settings", data={"telegram": "@bssedu"})
    api(mc, "POST", "/site/telegram", headers={"X-Telegram-Bot-Api-Secret-Token": TG_SECRET},
        data={"update_id": 1, "message": {"message_id": 1, "text": "/start", "chat": {"id": 7, "type": "private", "first_name": "Адмін"}}})

    gc, g = new(b)
    g.goto(BASE + "/"); g.wait_for_load_state("networkidle")

    # Пробне заняття
    trial = g.locator(".s-trial")
    expect(trial).to_be_visible()
    text = trial.inner_text()
    for part in ["45 хвилин", "Ваш майбутній викладач", "Перша гра", "Рекомендація", "6–8 років", "Що підготувати"]:
        check(f"пробне: «{part}»", part in text)

    # Подарунковий сертифікат: номінали з абонементів на 4 і 8 занять
    gift = g.locator(".s-gift")
    amounts = gift.locator(".s-gift-amount").all_inner_texts()
    check("подарунок: два номінали 4 і 8 занять", len(amounts) == 2 and "4 уроки" in amounts[0] and "8 уроків" in amounts[1], str(amounts))
    gift.locator(".s-gift-amount").first.click()
    modal = g.get_by_role("dialog")
    check("подарунок відкриває заявку з номіналом", "Подарунковий сертифікат" in modal.get_by_label("Додатково").input_value())

    # Заявка зі способом звʼязку Telegram
    modal.get_by_label("Ім'я").fill("Ірина"); modal.get_by_label("Телефон").fill("671234567")
    modal.locator(".segmented label", has_text="Telegram").click()
    modal.get_by_role("button", name="Надіслати заявку").click()
    expect(modal).to_contain_text("напишемо вам у Telegram"); check("дякуємо: напишемо в Telegram", True)
    msgs = tg_wait(1)
    check("Telegram: спосіб звʼязку в повідомленні", msgs and "Зручніше: Telegram" in msgs[-1]["text"], msgs[-1]["text"] if msgs else "")
    lead = api(mc, "GET", "/site-admin/leads").json()[0]
    check("заявка: contact = telegram", lead["contact"] == "telegram" and "Подарунковий" in (lead["note"] or ""), str(lead))
    check("невідомий спосіб звʼязку не ламає заявку", api(gc, "POST", "/site/leads", data={"name": "Тест", "phone": "+380671112233", "contact": "pigeon"}).status == 201)
    g.keyboard.press("Escape")

    # Плаваюча кнопка Telegram
    fab = g.locator(".s-tg-fab")
    check("кнопка Telegram веде на Telegram школи", fab.get_attribute("href") == "https://t.me/bssedu", str(fab.get_attribute("href")))

    # Свій курсор і скролбар (миша): системний скролбар схований, курсор міняє стан над кнопкою
    check("системного скролбара немає, сайт до краю", g.evaluate("innerWidth - document.documentElement.clientWidth") == 0)
    check("свій скролбар і курсор увімкнені", g.evaluate("document.documentElement.classList.contains('has-overlay-scroll') && document.documentElement.classList.contains('has-custom-cursor')"))
    scale = lambda: g.locator(".inv-cursor-scale").get_attribute("style") or ""
    g.mouse.move(400, 500); g.wait_for_timeout(300)
    bf = lambda: g.locator(".inv-cursor-dot").evaluate("e => getComputedStyle(e).backdropFilter")
    # Фон (порожнє місце секції): коло ≈33 px з інверсією
    g.locator(".s-trial").scroll_into_view_if_needed(); g.wait_for_timeout(200)
    box = g.locator(".s-trial-facts").bounding_box()
    # Проміжок між картками фактів — чистий фон секції
    gx, gy = box["x"] + box["width"] / 2, box["y"] + 4
    g.mouse.move(gx, gy); g.wait_for_timeout(300)
    under = g.evaluate(f"document.elementFromPoint({gx}, {gy})?.className")
    check("курсор: над фоном — коло ≈33 px з інверсією", "0.444" in scale() and bf() == "invert(1)" and "is-shown" in g.locator(".inv-cursor").get_attribute("class"), f"{scale()} {bf()} {under}")
    # Звичайний текст: без інверсії
    t = g.locator(".s-trial-lead").bounding_box()
    g.mouse.move(t["x"] + 30, t["y"] + 10); g.wait_for_timeout(300)
    check("курсор: над звичайним текстом — без інверсії", bf() == "none", bf())
    # Декоративна іконка: без інверсії
    ic = g.locator(".s-trial-ico").first.bounding_box()
    g.mouse.move(ic["x"] + ic["width"] / 2, ic["y"] + ic["height"] / 2); g.wait_for_timeout(300)
    check("курсор: над декоративною іконкою — без інверсії", bf() == "none", bf())
    g.locator(".s-head-cta").hover(); g.wait_for_timeout(300)
    check("курсор: над кнопкою — 75 px з інверсією", "scale(1)" in scale() and bf() == "invert(1)" and g.locator(".inv-cursor").bounding_box()["width"] == 75, f"{scale()} {bf()}")
    g.mouse.down(); check("курсор: натиснуто — ×0.8", "scale(0.8)" in scale(), scale()); g.mouse.up()
    g.wait_for_timeout(400)
    # У формі запису: над полем і над вкладкою способу звʼязку коло теж збільшене
    if g.locator(".modal-body input").count():
        g.locator(".modal-body input").first.hover(); g.wait_for_timeout(300)
        check("курсор: над полем вводу — 75 px", "scale(1)" in scale(), scale())
        g.locator(".modal-body .segmented label").nth(1).hover(); g.wait_for_timeout(300)
        check("курсор: над вкладкою-перемикачем — 75 px", "scale(1)" in scale(), scale())
    g.keyboard.press("Escape"); g.wait_for_timeout(300)
    check("курсор-інверсія: поверх усього", g.locator(".inv-cursor").evaluate("e => getComputedStyle(e).zIndex") == "2147483647")
    saw = g.evaluate("""() => new Promise((done) => {
      const dot = document.querySelector('.inv-cursor-dot');
      const mo = new MutationObserver(() => { if (dot.classList.contains('is-loading')) { mo.disconnect(); done(true); } });
      mo.observe(dot, { attributes: true });
      document.querySelector('.s-nav a[href="/prices"]').click();
      setTimeout(() => { mo.disconnect(); done(false); }, 2000);
    })""")
    check("курсор: пульсує під час переходу між сторінками", saw)
    g.go_back(); g.wait_for_load_state("networkidle")
    g.mouse.wheel(0, 600); g.wait_for_timeout(200)
    check("повзунок зʼявляється під час гортання", "is-on" in g.locator(".s-scroll").get_attribute("class"))
    g.evaluate("window.scrollTo(0, 0)")

    # Статті на головній
    check("на головній чотири статті", g.locator(".s-posts .s-post").count() == 4)
    left, right = g.evaluate("(() => { const w = document.querySelector('.s-posts').getBoundingClientRect(); const c = [...document.querySelectorAll('.s-posts .s-post')].map(e => e.getBoundingClientRect()); return [Math.min(...c.map((r) => r.left)) - w.left, w.right - Math.max(...c.map((r) => r.right))]; })()")
    check("статті по центру, без порожнього місця з одного боку", abs(left - right) < 4, f"{left:.0f} / {right:.0f}")

    # Картки курсів: тривалість
    g.goto(BASE + "/courses"); g.wait_for_load_state("networkidle")
    lens = g.locator(".cc-len").all_inner_texts()
    check("у кожній картці тривалість ≈ N місяців", len(lens) == 7 and all(re.match(r"≈ \d+ місяц", t) for t in lens), str(lens[:2]))

    # Сторінка Python: справжній Python у браузері (під CSP сервера)
    g.goto(BASE + "/courses/python"); g.wait_for_load_state("networkidle")
    check("шапка курсу: ≈ занять і місяців", "≈ 32 заняття" in g.locator(".s-course-hero").inner_text() and "," not in g.locator(".s-course-hero-meta").inner_text())
    demo = g.locator(".cx-demo")
    demo.locator(".cx-code").fill('name = "Тарас"\nprint("Привіт,", name)\nprint(sum(range(5)))')
    demo.get_by_role("button", name="Запустити ▶").click()
    expect(demo.locator(".cx-out")).to_contain_text("Привіт, Тарас", timeout=60000)
    check("Python виконав код у браузері", "10" in demo.locator(".cx-out").inner_text())
    demo.locator(".cx-code").fill("print(1/0)")
    demo.get_by_role("button", name="Запустити ▶").click()
    expect(demo.locator(".cx-err")).to_contain_text("ZeroDivisionError", timeout=15000); check("помилка Python показана коротко", True)
    demo.locator(".cx-code").fill("while True:\n    pass")
    demo.get_by_role("button", name="Запустити ▶").click()
    expect(demo.locator(".cx-err")).to_contain_text("надто довго", timeout=15000); check("нескінченний цикл зупиняється", True)
    g.screenshot(path=str(OUT / "course-python-demo.png"))

    # Таймлайн і калькулятор
    tl = g.locator(".cx-timeline li").all_inner_texts()
    check("таймлайн 4 / 8 / 16 без назв абонементів", len(tl) == 3 and "Після 4 занять" in tl[0] and "абонемент" not in " ".join(tl) and "Вгадай число" in tl[1], str(tl))
    hero = g.locator(".s-course-hero")
    check("шапка курсу в кольорі курсу, без іконки спереду", hero.evaluate("e => getComputedStyle(e).backgroundColor") != "rgb(47, 33, 114)" and hero.locator(".course-ico").count() == 0)
    check("тривалість у шапці окремими плашками", hero.locator(".s-course-hero-meta li").count() == 3)
    check("слова: різні кольори карток", len(set(g.locator(".cx-words li").evaluate_all("els => els.map(e => getComputedStyle(e).backgroundColor)"))) >= 4)
    calc = g.locator(".cx-calc2")
    ctext = lambda: calc.inner_text().replace(" ", " ")
    check("калькулятор: 2 на тиждень → 8 занять, 3 200 ₴", "3 200 ₴" in ctext() and "«Базовий»" in ctext(), ctext()[:120])
    calc.locator(".cx-calc2-pick label").nth(0).click()
    check("калькулятор: 1 на тиждень → 4 заняття по 450 ₴", "1 800 ₴" in ctext(), ctext()[:120])
    check("калькулятор: тиждень показує 1 день занять", calc.locator(".cx-week li.is-on").count() == 1)
    calc.locator(".cx-calc2-pick label").nth(2).click()
    check("калькулятор: 3 на тиждень → більший абонемент", "«Річний ритм»" in ctext(), ctext()[:160])
    check("калькулятор: тиждень показує 3 дні занять", calc.locator(".cx-week li.is-on").count() == 3)
    calc.scroll_into_view_if_needed()
    week = lambda: ",".join(str(i) for i, li in enumerate(calc.locator(".cx-week li").all()) if "is-on" in (li.get_attribute("class") or ""))
    seen = {week()}
    for _ in range(10):
        g.wait_for_timeout(500); seen.add(week())
    check("калькулятор: дні занять міняються самі (раз на 2 с), їх так само 3", len(seen) > 1 and all(len(w.split(",")) == 3 for w in seen), str(seen))

    # Блоки з контентом курсу
    for sel, name in [(".cx-flow2 .cx-flow2-step", "5 кроків заняття"), (".cx-fl2 figure", "перше й останнє"), (".cx-words li", "слова"), (".cx-worries article", "страхи")]:
        check(f"блок: {name}", g.locator(sel).count() >= 2)
    check("приклад «сьогодні робимо»", "Вгадай число" in g.locator(".cx-today").inner_text())
    # Компʼютер: секції щонайменше ~80% екрана, кроки заняття зигзагом зі стрілками між ними
    vh = g.evaluate("innerHeight")
    tall = g.locator(".cx-tall").evaluate_all("els => els.map(e => e.getBoundingClientRect().height)")
    check("секції курсу щонайменше 80% висоти екрана", all(h >= vh * 0.79 for h in tall), f"{vh} {[round(h) for h in tall]}")
    g.locator(".cx-flow2").scroll_into_view_if_needed(); g.wait_for_timeout(1500)
    check("кроки заняття: 4 стрілки між 5 кроками", g.locator(".cx-flow2-arrows > path").count() == 4, str(g.locator(".cx-flow2-arrows > path").count()))
    xs = g.locator(".cx-flow2-step").evaluate_all("els => els.map(e => Math.round(e.getBoundingClientRect().left))")
    check("кроки заняття зигзагом (по черзі праворуч і ліворуч)", xs[0] > xs[1] and xs[2] > xs[1] and xs[2] > xs[3], str(xs))
    trio = g.locator(".cx-trio2")
    check("тест: 5 питань", trio.locator(".cx-quiz-dots li").count() == 5)
    first_q = trio.locator(".cx-quiz-q").inner_text()
    trio.locator(".cx-options button").nth(0).click()
    check("тест: після відповіді правильна підсвічена", trio.locator(".cx-options .is-right").count() == 1)
    g.wait_for_timeout(1400)
    check("тест: сам переходить до наступного питання", trio.locator(".cx-quiz-q").inner_text() != first_q and trio.locator(".cx-quiz-dots .is-done").count() == 1)
    for _ in range(4):
        trio.locator(".cx-options button").nth(0).click(); g.wait_for_timeout(1300)
    check("тест: після 5 питань — результат", " з 5" in trio.locator(".cx-quiz-end").inner_text(), trio.inner_text()[:120])
    check("звіт батькам без підпису «у кабінеті учня»", "у кабінеті учня" not in trio.inner_text())

    # Опитувальник лояльний: Python підходить і малюку, інший курс радить лише за явно не той вік
    quiz = g.locator(".cx-quiz2")
    quiz.locator("label", has_text="6–8").click(); quiz.locator("label", has_text="Ні, ніколи").click(); quiz.locator("label", has_text="Ігри").click()
    expect(quiz.locator(".cx-verdict")).to_contain_text("курс підійде"); check("опитувальник: Python для 6–8 підходить", True)

    # Підтеми програми розгортаються поверх: висота секції не змінюється, клік поза панеллю закриває
    prog = g.locator(".s-program-wrap")
    h0 = prog.evaluate("e => e.offsetHeight")
    g.locator(".s-topics-box summary").nth(1).click()
    expect(g.locator(".s-topics-box[open] .s-topics")).to_be_visible()
    check("підтеми поверх: висота секції та сама", prog.evaluate("e => e.offsetHeight") == h0)
    g.locator(".s-program-side").click()
    check("клік поза панеллю закриває підтеми", g.locator(".s-topics-box[open]").count() == 0)

    # Шлях курсу «з нуля»: він перший, далі наступний курс і фініш
    path_txt = g.locator(".cx-path2").inner_text()
    check("шлях: Python → Frontend → фініш", "ШІ з нуля" not in path_txt and "Python з нуля" in path_txt and "Frontend з нуля" in path_txt and "фініш" in path_txt.lower(), path_txt[:120])

    # Демо інших курсів
    g.goto(BASE + "/courses/frontend"); g.wait_for_load_state("networkidle")
    g.locator(".cx-code").fill('<h1 style="color: rgb(255, 0, 0)">Тест</h1>')
    frame = g.frame_locator(".cx-frame")
    expect(frame.locator("h1")).to_have_text("Тест"); check("Frontend: живий результат", frame.locator("h1").evaluate("e => getComputedStyle(e).color") == "rgb(255, 0, 0)")

    g.goto(BASE + "/courses/scratch"); g.wait_for_load_state("networkidle")
    g.locator(".cx-palette .cx-block", has_text="стрибнути").click()
    check("Scratch: блок додано", g.locator(".cx-repeat .cx-block").count() == 5)
    # Усі команди виконуються: поворот униз і крок униз змінюють положення (раніше крок упирався в край)
    g.locator(".cx-palette .cx-block", has_text="поворот").click(); g.locator(".cx-palette .cx-block", has_text="іти 40").click()
    start = g.locator(".cx-sprite").get_attribute("transform")
    g.get_by_role("button", name="Запустити 🏁").click(); g.wait_for_timeout(1500)
    check("Scratch: спрайт рухається", g.locator(".cx-sprite").get_attribute("transform") != start, f"{start}")
    check("Scratch: виконуваний блок підсвічено", g.locator(".cx-repeat .cx-block.is-active").count() == 1)
    g.get_by_role("button", name="Стоп ■").click()
    check("Scratch: стоп повертає спрайта на старт", g.locator(".cx-sprite").get_attribute("transform") == start)

    g.goto(BASE + "/courses/scratch"); g.wait_for_load_state("networkidle")
    quiz = g.locator(".cx-quiz2")
    quiz.locator("label", has_text="15–18").click(); quiz.locator("label", has_text="Ні, ніколи").click(); quiz.locator("label", has_text="Ігри").click()
    check("опитувальник: Scratch для 15–18 — радить інший курс", "Радимо почати" in quiz.locator(".cx-verdict").inner_text(), quiz.locator(".cx-verdict").inner_text())
    check("Scratch: на шляху немає «до» — курс перший", g.locator(".cx-path2 li").first.evaluate("e => e.classList.contains('is-now')"))

    for slug in ["kompiuterna-hramotnist", "scratch", "ai", "python", "frontend", "frontend-pro", "backend"]:
        g.goto(BASE + f"/courses/{slug}"); g.wait_for_load_state("networkidle")
        check(f"{slug}: рівно 5 слів", g.locator(".cx-words li").count() == 5, str(g.locator(".cx-words li").count()))

    g.goto(BASE + "/courses/ai"); g.wait_for_load_state("networkidle")
    g.get_by_role("tab", name="Як професіонал").click()
    check("ШІ: інший промпт — інша відповідь", "постер" in g.locator(".cx-msg.is-ai").inner_text())

    g.goto(BASE + "/courses/kompiuterna-hramotnist"); g.wait_for_load_state("networkidle")
    g.get_by_label("Друкуйте текст тут").fill("кіт сидить")
    check("друк: правильні знаки рахуються", "10" in g.locator(".cx-typing-stats").inner_text() and g.locator(".cx-typing-text .is-ok").count() == 10)

    g.goto(BASE + "/courses/backend"); g.wait_for_load_state("networkidle")
    g.get_by_role("button", name="Надіслати запит").click()
    expect(g.locator(".cx-api .cx-out")).to_contain_text("майбутній бекенд-розробнику"); check("Backend: JSON від нашого API", "200" in g.locator(".cx-status").inner_text())

    # Статті для батьків
    g.goto(BASE + "/blog"); g.wait_for_load_state("networkidle")
    posts = g.locator(".s-post")
    check("сторінка статей: 5 статей", posts.count() == 5)
    posts.first.click(); g.wait_for_load_state("networkidle")
    expect(g.locator("h1")).to_have_text("З якого віку вчити дитину програмуванню"); check("стаття відкривається", True)
    ld = g.locator("script[data-seo]").text_content()
    check("стаття: розмітка Article", '"@type":"Article"' in ld and '"datePublished":"2026-11-28"' in ld)
    check("стаття: розмітка FAQPage з питань статті", '"@type":"FAQPage"' in ld)
    check("стаття: «Коротко» з трьома пунктами", g.locator(".s-article-short li").count() == 3)
    check("стаття: бічна колонка зі змістом і пробним", g.locator(".s-article-toc.is-side a").count() >= 4 and g.locator(".s-article-trial .btn").is_visible())
    g.locator(".s-article-toc.is-side a").first.click()
    check("зміст веде до розділу", g.url.endswith("#rozdil-1"), g.url)
    check("текст статті ширший за 760 px", g.locator(".s-article").evaluate("e => e.getBoundingClientRect().width") > 760)
    g.locator(".s-article-trial .btn").click()
    check("пробне з бічної колонки відкриває заявку", "Стаття:" in g.get_by_role("dialog").get_by_label("Додатково").input_value())
    g.keyboard.press("Escape")
    g.goto(BASE + "/faq"); g.wait_for_load_state("networkidle")
    faq_box = g.locator(".s-faq").bounding_box(); vw = g.evaluate("innerWidth")
    check("питання й відповіді по центру", abs((faq_box["x"] + faq_box["width"] / 2) - vw / 2) < 4, str(faq_box))
    g.goto(BASE + "/blog/z-yakoho-viku-vchyty-prohramuvannia"); g.wait_for_load_state("networkidle")
    raw = gc.request.get(BASE + "/blog/scratch-chy-python-dlia-dytyny", max_redirects=0).text()
    check("стаття зібрана заздалегідь (текст у HTML)", "Scratch чи Python для дитини 10 років" in raw and "<table" in raw)
    check("sitemap містить статті", "/blog/chym-zainiaty-dytynu-za-kompiuterom" in gc.request.get(BASE + "/sitemap.xml").text())
    check("llms.txt містить статті", "Статті для батьків" in gc.request.get(BASE + "/llms.txt").text())
    g.goto(BASE + "/blog/nema-takoi"); g.wait_for_load_state("networkidle")
    expect(g.get_by_role("heading", name="Статтю не знайдено")).to_be_visible(); check("невідома стаття — не знайдено", True)

    # Телефон: без прокрутки вбік
    pc, p = new(b, 360, 780)
    for url in ["/", "/courses/python", "/courses/scratch", "/blog/scratch-chy-python-dlia-dytyny", "/prices"]:
        p.goto(BASE + url); p.wait_for_load_state("networkidle")
        check(f"360px {url}: без прокрутки вбік", over(p) <= 0, str(over(p)))
    p.goto(BASE + "/courses/python"); p.wait_for_load_state("networkidle")
    p.screenshot(path=str(OUT / "course-python-mobile.png"), full_page=True)
    b.close()

fails = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(fails)}/{len(results)} пройшло")
if fails: print("Провалені:", fails)
print("Console errors:", console[:15])
import sys
sys.exit(1 if fails or console else 0)
