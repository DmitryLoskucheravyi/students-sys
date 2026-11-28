"""Сайт школи: головна з превʼю, сторінки курсів, цін і відгуків, заявка в Telegram, керування в кабінеті, старі адреси."""
import hashlib, os, json, pathlib, re, struct, tempfile, time, urllib.request, zlib
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:3101"
APP = BASE + "/cabinet"  # кабінет; на / тепер сайт школи
TG = os.environ["TELEGRAM_API_BASE"]
TG_SECRET = hashlib.sha256(("webhook:" + os.environ["TELEGRAM_BOT_TOKEN"]).encode()).hexdigest()
OUT = pathlib.Path(os.environ["SHOTS"]); OUT.mkdir(parents=True, exist_ok=True)
results, console = [], []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra else ""), flush=True)

def new(b, w=1280, h=900, theme="light"):
    ctx = b.new_context(viewport={"width": w, "height": h}, locale="uk-UA", color_scheme=theme)
    p = ctx.new_page()
    p.on("console", lambda m: console.append(f"{m.type}: {m.text}") if m.type == "error" and "status of 4" not in m.text else None)
    p.on("pageerror", lambda e: console.append(f"pageerror: {e}"))
    return ctx, p

def login(p, u, pw):
    p.goto(APP); p.wait_for_load_state("networkidle")
    p.get_by_label("Логін").fill(u); p.locator("input[type=password]").fill(pw)
    p.get_by_role("button", name="Увійти").click(); p.wait_for_selector(".rail"); p.wait_for_load_state("networkidle")

def course_card(p):
    # За точною назвою: «Frontend з нуля» є ще й у рядку-умові картки Frontend PRO
    return p.locator(".cc").filter(has=p.locator(".cc-title", has_text=re.compile(r"^Frontend з нуля$")))

def shot(p, n, full=False):
    p.wait_for_timeout(500); p.screenshot(path=str(OUT / f"{n}.png"), full_page=full)

def api(ctx, m, path, **kw): return ctx.request.fetch(f"{BASE}/api{path}", method=m, **kw)

def png(path, w=320, h=200):
    """Справжній PNG без бібліотек: червоне тло з білою смугою."""
    rows = b"".join(b"\x00" + b"".join((b"\xff\xff\xff" if 80 < y < 120 else b"\xd6\x11\x2b") for _ in range(w)) for y in range(h))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    pathlib.Path(path).write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))

def tg_messages(clear=False):
    req = urllib.request.Request(f"{TG}/_messages", method="DELETE" if clear else "GET")
    with urllib.request.urlopen(req) as r: return json.loads(r.read())

def tg_wait(n, timeout=8):
    """Заявка йде у фоні (черга в браузері), тож повідомлення зʼявляється трохи після «Дякуємо»."""
    end = time.time() + timeout
    while time.time() < end:
        msgs = tg_messages()
        if len(msgs) >= n: return msgs
        time.sleep(0.2)
    return tg_messages()

with sync_playwright() as pw:
    b = pw.chromium.launch()

    # 1. Порожній сайт: нічого не обрано — превʼю курсів, цін і відгуків немає, але сайт працює
    gc, g = new(b, 390, 844)
    g.goto(BASE); g.wait_for_load_state("networkidle")
    check("на / — сайт, а не вхід", g.locator(".s-hero h1").is_visible() and g.get_by_label("Логін").count() == 0)
    check("без обраного превʼю приховані", g.locator(".s-ticket, .s-review").count() == 0)
    check("без телефону кнопки «Зателефонувати» немає", g.locator("a[href^='tel:']").count() == 0)
    pub = api(gc, "GET", "/site").json()
    check("публічні дані без учнів і порожні", "directions" not in pub and pub["plans"] == [] and pub["reviews"] == [] and "students" not in json.dumps(pub))

    # 2. Менеджер налаштовує сайт у кабінеті
    mc, m = new(b)
    login(m, "manager", "manager123")
    check("у меню менеджера є «Сайт»", m.locator(".rail-nav a", has_text="Сайт").count() == 1)
    m.locator(".rail-nav a", has_text="Сайт").click(); m.wait_for_load_state("networkidle")
    check("кабінет на /cabinet", m.url.startswith(APP + "/site"), m.url)
    expect(m.get_by_text("Заявок ще немає")).to_be_visible()
    check("у кабінеті немає вкладки «Напрямки»", m.locator(".page-dock").get_by_role("radio", name="Напрямки").count() == 0)
    check("напрямки не керуються через кабінет", api(mc, "GET", "/site-admin/directions").status == 404)
    course_name = "Frontend з нуля"
    m.locator(".page-dock").get_by_role("radio", name="На сайті").check()
    plan_boxes = m.locator(".showcase section").first.locator(".check:not(.is-disabled)")
    plan_boxes.nth(0).click(); expect(m.locator(".toast").last).to_contain_text("Збережено")
    m.wait_for_timeout(300); plan_boxes.nth(1).click(); m.wait_for_timeout(300)
    sc = api(mc, "GET", "/site-admin/showcase").json()
    check("вибір абонементів зберігся", sum(p["on_site"] for p in sc["plans"]) == 2)
    m.locator(".page-dock").get_by_role("radio", name="Контакти").check()
    m.get_by_label("Телефон").fill("067 123 45 67"); m.get_by_label("Telegram").fill("@be_smart_school")
    m.get_by_label("Адреса").fill("вул. Тестова, 1")
    m.get_by_role("button", name="Зберегти").click(); expect(m.locator(".toast").last).to_contain_text("Контакти збережено")
    check("телефон нормалізовано й показано з +38", m.get_by_label("Телефон").input_value() == "+38 067 123 45 67" and api(mc, "GET", "/site-admin/settings").json()["phone"] == "+380671234567", m.get_by_label("Телефон").input_value())
    bad = api(mc, "PUT", "/site-admin/settings", data={"email": "не пошта", "telegram": "javascript:alert(1)"})
    check("неправильні email і Telegram відхилено", bad.status == 400 and api(mc, "GET", "/site-admin/settings").json()["email"] == "")
    m.locator(".page-dock").get_by_role("radio", name="Відгуки").check()
    m.get_by_role("button", name="Новий відгук").first.click()
    d = m.get_by_role("dialog")
    d.get_by_label("Ім'я").fill("Олена Тест"); d.get_by_label("Хто це").fill("мама учня")
    d.get_by_label("Відгук").fill("Дитина з радістю йде на заняття.\nДякуємо!")
    # Курс — з курсів сайту, а не кабінету
    d.get_by_label("Курс").click()
    check("курси у відгуку — з сайту", m.get_by_role("option", name="Scratch: програмуємо граючись").count() == 1 and m.get_by_role("option", name="Frontend з нуля").count() == 1)
    m.get_by_role("option", name="Frontend з нуля").click()
    d.get_by_role("button", name="Додати").click(); expect(m.locator(".toast").last).to_contain_text("Відгук додано")
    expect(m.locator(".review-row", has_text="Олена Тест")).to_contain_text("мама учня, Frontend з нуля"); check("у списку — курс сайту", True)
    check("невідомий курс сайту відхилено", api(mc, "POST", "/site-admin/reviews", data={"author": "X", "text": "Y", "direction": "Bad Course!"}).status == 400)
    m.get_by_role("button", name="Новий відгук").first.click()
    d = m.get_by_role("dialog")
    d.get_by_label("Ім'я").fill("Прихований Автор"); d.get_by_label("Відгук").fill("Цей текст не має бути на сайті")
    d.locator(".check", has_text="Показувати на сайті").click()
    d.get_by_role("button", name="Додати").click(); expect(m.locator(".row", has_text="Прихований Автор")).to_contain_text("Прихований")
    check("у кабінеті обидва відгуки", m.locator(".review-row").count() == 2)
    shot(m, "site-admin-reviews")
    # Проєкти учнів: скрін завантажується з форми й зменшується в браузері
    m.locator(".page-dock").get_by_role("radio", name="Проєкти").check()
    expect(m.get_by_text("Проєктів ще немає")).to_be_visible()
    m.get_by_role("button", name="Новий проєкт").first.click()
    d = m.get_by_role("dialog")
    shot_file = os.path.join(tempfile.mkdtemp(), "shot.png"); png(shot_file, 2400, 1500)
    d.locator("input[type=file]").set_input_files(shot_file)
    expect(d.locator(".project-image-box img")).to_be_visible()
    check("скрін завантажено й показано в формі", d.locator(".project-image-box img").evaluate("i => i.complete && i.naturalWidth > 0"))
    d.get_by_label("Назва").fill("Гра «Змійка»"); d.get_by_label("Автор").fill("Іван, 12 років")
    d.get_by_label("Посилання на проєкт").fill("example.com/snake")
    d.get_by_label("Опис").fill("Класична змійка на Python і pygame.")
    d.get_by_role("button", name="Додати").click(); expect(m.locator(".toast").last).to_contain_text("Проєкт додано")
    projects = api(mc, "GET", "/site-admin/projects").json()
    check("посилання доповнено до https", projects[0]["url"] == "https://example.com/snake", projects[0]["url"])
    m.goto(f"{BASE}/api/site-admin/images/{projects[0]['image']}")
    dims = m.evaluate("[document.images[0].naturalWidth, document.images[0].naturalHeight]")
    check("великий скрін зменшено до 1600 px", dims == [1600, 1000], str(dims))
    m.goto(f"{APP}/site?tab=projects"); m.wait_for_load_state("networkidle")
    own = mc.request.post(f"{BASE}/api/site-admin/images", multipart={"image": {"name": "d.png", "mimeType": "image/png", "buffer": pathlib.Path(shot_file).read_bytes()}}).json()
    check("не картинка відхилена", mc.request.post(f"{BASE}/api/site-admin/images", multipart={"image": {"name": "x.png", "mimeType": "image/png", "buffer": b"not an image"}}).status == 400)
    hidden = api(mc, "POST", "/site-admin/projects", data={"title": "Чернетка", "is_published": False, "image": own["image"]}).json()
    check("javascript: у посиланні відхилено", api(mc, "POST", "/site-admin/projects", data={"title": "x", "url": "javascript:alert(1)"}).status == 400)
    check("чужа назва картинки відхилена", api(mc, "POST", "/site-admin/projects", data={"title": "x", "image": "../../etc/passwd"}).status == 400)
    m.locator(".page-dock").get_by_role("radio", name="Проєкти").check()
    m.reload(); m.wait_for_load_state("networkidle")
    check("у кабінеті два проєкти, один прихований", m.locator(".project-row").count() == 2 and m.locator(".project-row", has_text="Чернетка").locator(".status").count() == 1)
    shot(m, "site-admin-projects")
    check("відгуки й заявки закриті для анонімів", api(gc, "GET", "/site-admin/reviews").status == 401 and api(gc, "GET", "/site-admin/leads").status == 401)
    tc, t = new(b); login(t, "teacher", "teacher123")
    check("вчителю керування сайтом закрите", api(tc, "GET", "/site-admin/leads").status == 403 and t.locator(".rail-nav a", has_text="Сайт").count() == 0)
    tc.close()

    # Палітра: і сайт, і кабінет фіолетові; рядок браузера не червоний
    check("кабінет у тій самій фіолетовій палітрі, що й сайт", m.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--red-fill').trim().toLowerCase()") == "#2f2172")
    g.goto(BASE); g.wait_for_load_state("networkidle")
    check("сайт фіолетовий", g.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--red-fill').trim()") == "#2f2172")
    check("рядок браузера не червоний", g.evaluate("document.querySelector('meta[name=theme-color]').content").lower() != "#d6112b")

    # 3. Сайт для відвідувача: телефон
    g.goto(BASE); g.wait_for_load_state("networkidle")
    check("тема сайту світла навіть із темною системною", g.evaluate("document.documentElement.dataset.theme") == "light")
    expect(g.locator(".cc")).to_have_count(7)
    check("курси сайту — напрямки з коду, від молодших до старших", "Комп’ютерна грамотність" in g.locator(".cc").first.inner_text() and "Backend" in g.locator(".cc").last.inner_text())
    first = g.locator(".cc").first
    check("картка: вік, «З нуля» і 3 чипи з результатом", "6–9 років" in first.locator(".cc-age").inner_text() and "З нуля" in first.locator(".cc-level").inner_text()
          and first.locator(".cc-chips li").count() == 3 and "Безпечний інтернет" in first.locator(".cc-chip.is-result").inner_text())
    check("кнопка картки — «Записати дитину» з назвою курсу", first.get_by_role("button", name="Записати дитину на курс Комп’ютерна грамотність").count() == 1)
    check("без тексту передумови на картках", g.locator(".cc-pre").count() == 0)
    check("слайдер: перша стрілка вимкнена, друга — ні", g.locator(".cc-sec .s-pill-arrow").first.is_disabled() and not g.locator(".cc-sec .s-pill-arrow").nth(1).is_disabled())
    check("превʼю двох абонементів", g.locator(".s-ticket").count() == 2)
    check("на сайті лише опублікований відгук", g.locator(".s-review").count() == 1 and "Олена Тест" in g.locator(".s-review").inner_text() and "Прихований" not in g.content())
    expect(g.locator(".s-project")).to_have_count(1)
    check("превʼю проєкту учня без чернетки", "Змійка" in g.locator(".s-project").inner_text() and "Чернетка" not in g.content())
    g.locator(".s-project img").scroll_into_view_if_needed()
    expect(g.locator(".s-project img")).to_be_visible()
    # Картинка лінива: чекаємо, доки справді завантажиться, а не лише потрапить у вікно
    loaded = g.locator(".s-project img").evaluate("i => i.complete && i.naturalWidth > 0 || new Promise(r => { i.onload = () => r(i.naturalWidth > 0); i.onerror = () => r(false); setTimeout(() => r(false), 10000); })")
    check("скрін проєкту видно на сайті", loaded)
    check("посилання проєкту — у новій вкладці", g.locator(".s-project-link").get_attribute("target") == "_blank" and "noopener" in g.locator(".s-project-link").get_attribute("rel"))
    check("скрін прихованого проєкту відвідувачу недоступний", api(gc, "GET", f"/site/images/{hidden['image']}").status == 404 and api(gc, "GET", "/site/images/00000000-0000-0000-0000-000000000000.bin").status == 404)
    check("кнопка «Зателефонувати» з номером", g.locator(".s-hero a[href='tel:+380671234567']").count() == 1)
    check("контакти у футері", "+380 67 123 45 67" in g.locator(".s-foot").inner_text() and g.locator(".s-foot a[href='https://t.me/be_smart_school'][aria-label='Telegram']").count() == 1)
    over = g.evaluate("document.documentElement.scrollWidth - innerWidth")
    check("телефон: без прокрутки вбік", over <= 0, str(over))
    shot(g, "site-home-phone", full=True)
    # Меню: «Для учнів» веде в кабінет
    g.get_by_role("button", name="Меню").click()
    check("у меню «Для учнів» → /cabinet", g.locator("#s-menu a", has_text="Для учнів").get_attribute("href") == "/cabinet")
    g.locator("#s-menu").get_by_role("link", name="Ціни").click()
    expect(g.get_by_role("heading", name="Ціни", level=1)).to_be_visible()
    expect(g.locator("#s-menu")).to_have_count(0)
    check("меню закривається після переходу", g.locator("#s-menu").count() == 0)
    check("сторінка цін: ті самі абонементи", g.locator(".s-ticket").count() == 2)
    g.goto(f"{BASE}/courses"); g.wait_for_load_state("networkidle")
    # Фільтр за віком: лишає свої курси й пише вік в адресу
    g.locator(".cc-filter").get_by_role("button", name="10–13 років").click()
    expect(g.locator(".cc-fold:not(.is-out)")).to_have_count(4)
    check("фільтр за віком — у адресі", "age=10-13" in g.url, g.url)
    g.locator(".cc-filter").get_by_role("button", name="Усі курси").click()
    expect(g.locator(".cc-fold:not(.is-out)")).to_have_count(7)
    course_card(g).get_by_role("link", name="Програма курсу").click(); g.wait_for_load_state("networkidle")
    expect(g.locator("h1", has_text=course_name)).to_be_visible()
    check("сторінка курсу з програмою", g.locator(".s-program > li").count() >= 1)
    check("відгук про цей курс на його сторінці", g.locator(".s-review", has_text="Олена Тест").count() == 1)
    check("назва вкладки — курс", course_name in g.title())
    check("адреса курсу — /courses/frontend", g.url.endswith("/courses/frontend"), g.url)
    check("canonical і JSON-LD курсу", g.locator("link[rel=canonical]").get_attribute("href").endswith("/courses/frontend")
          and '"@type":"Course"' in g.locator("script[data-seo]").text_content())
    check("крихти на сторінці курсу", g.locator(".s-crumbs a[href='/courses']").count() == 1)
    shot(g, "site-course-phone", full=True)
    g.goto(f"{BASE}/projects"); g.wait_for_load_state("networkidle")
    check("сторінка проєктів", g.locator(".s-project").count() == 1 and g.get_by_role("heading", name="Проєкти учнів", level=1).is_visible())
    g.goto(f"{BASE}/reviews"); g.wait_for_load_state("networkidle")
    check("сторінка відгуків", g.locator(".s-review").count() == 1 and "Frontend з нуля" in g.locator(".s-review").inner_text())
    g.goto(f"{BASE}/courses/scratch"); g.wait_for_load_state("networkidle")
    check("на сторінці іншого курсу чужого відгуку немає", g.locator(".s-review").count() == 0)
    g.goto(f"{BASE}/courses/no-such-course"); g.wait_for_load_state("networkidle")
    expect(g.get_by_role("heading", name="Курс не знайдено")).to_be_visible(); check("невідомий курс — не знайдено", True)
    check("сторінка курсу зібрана заздалегідь", "HTML" in gc.request.get(BASE + "/courses/frontend-pro", max_redirects=0).text() and "React" in gc.request.get(BASE + "/courses/frontend-pro", max_redirects=0).text())
    g.goto(f"{BASE}/no-such-page"); g.wait_for_load_state("networkidle")
    expect(g.get_by_role("heading", name="Сторінку не знайдено")).to_be_visible(); check("404 на сайті", True)

    # SEO: зібрані сторінки, службові файли, статуси
    raw = lambda path: gc.request.get(BASE + path, max_redirects=0)
    r = raw("/no-such-page")
    check("неіснуюча адреса — статус 404 і noindex", r.status == 404 and 'name="robots" content="noindex' in r.text())
    r = raw("/robots.txt")
    check("robots.txt: текст, ШІ-боти дозволені, кабінет закритий", r.ok and "text/plain" in r.headers.get("content-type", "") and "User-agent: GPTBot" in r.text() and "Disallow: /cabinet" in r.text())
    r = raw("/sitemap.xml")
    check("sitemap.xml з головною і питаннями", r.ok and "<urlset" in r.text() and "/faq</loc>" in r.text() and "/cabinet" not in r.text())
    check("llms.txt", raw("/llms.txt").ok and raw("/llms.txt").text().startswith("# Be Smart School"))
    html = raw("/faq").text()
    check("сторінка питань зібрана в HTML без JavaScript", "З якого віку" in html and '"@type":"FAQPage"' in html and "<h1" in html)
    html = raw("/").text()
    check("головна: запит у title, опис, canonical, OG", "Онлайн-школа програмування" in html and 'name="description"' in html and 'rel="canonical"' in html and 'property="og:image"' in html)
    check("кабінет закритий від індексації", 'content="noindex' in raw("/cabinet").text())
    g.goto(f"{BASE}/faq"); g.wait_for_load_state("networkidle")
    check("сторінка питань", g.get_by_role("heading", name="Питання й відповіді", level=1).is_visible() and g.locator(".s-faq details").count() >= 5)
    g.goto(f"{BASE}/privacy"); g.wait_for_load_state("networkidle")
    check("політика конфіденційності", g.get_by_role("heading", name="Політика конфіденційності", level=1).is_visible())

    # 4. Бот заявок: адміном стає той, хто першим написав /start; без секрету вебхук закритий
    def tg_update(chat_id, text="/start", secret=TG_SECRET, chat_type="private"):
        return api(gc, "POST", "/site/telegram", headers={"X-Telegram-Bot-Api-Secret-Token": secret},
                   data={"update_id": 1, "message": {"message_id": 1, "text": text, "chat": {"id": chat_id, "type": chat_type, "first_name": "Адмін"}}})
    check("вебхук без секрету закритий", tg_update(42, secret="wrong").status == 401)
    r = tg_update(-100, chat_type="group")
    check("/start у групі не робить адміном", r.status == 200 and r.json() == {})
    r = tg_update(42)
    check("перший /start робить адміном", r.status == 200 and r.json().get("chat_id") == 42 and "адміністратор" in r.json().get("text", ""), r.text())
    r = tg_update(99)
    check("другий /start від іншого не робить адміном", "службовий бот" in r.json().get("text", ""), r.text())
    r = tg_update(42)
    check("повторний /start адміна", "вже адміністратор" in r.json().get("text", ""), r.text())

    # 5. Заявка: форма, «або», «Зателефонувати», Telegram
    tg_messages(clear=True)
    g.goto(BASE); g.wait_for_load_state("networkidle")
    g.locator(".s-head").get_by_role("button", name="Записати").click()
    d = g.get_by_role("dialog", name="Запис", exact=True)
    check("у формі ім'я, телефон і необов'язкове «Додатково»", d.get_by_label("Ім'я").is_visible() and d.get_by_label("Телефон").is_visible() and d.get_by_label("Додатково").is_visible())
    check("під формою «або» і «Зателефонувати»", d.locator(".or-line").inner_text().strip() == "або" and d.locator("a.call-btn[href='tel:+380671234567']").count() == 1)
    shot(g, "site-lead-phone")
    check("у полі телефону вже стоїть +38", d.get_by_label("Телефон").input_value() == "+38 ", d.get_by_label("Телефон").input_value())
    d.get_by_label("Телефон").press_sequentially("671234567")
    check("номер без нуля доповнюється й форматується", d.get_by_label("Телефон").input_value() == "+38 067 123 45 67", d.get_by_label("Телефон").input_value())
    d.get_by_label("Ім'я").fill("Марко Петренко"); d.get_by_label("Телефон").fill("12345")
    d.get_by_role("button", name="Надіслати заявку").click()
    st = d.get_by_label("Телефон").evaluate("e => ({ v: e.value, valid: e.validity.valid, msg: e.validationMessage })")
    check("короткий номер не відправляється", not st["valid"] and "10 цифр" in st["msg"] and len(tg_messages()) == 0, f"{st} tg={len(tg_messages())}")
    d.get_by_label("Телефон").fill("(067) 765-43-21")
    d.get_by_label("Додатково").fill("Цікавить <b>Python</b> для сина")
    d.get_by_role("button", name="Надіслати заявку").click()
    expect(g.get_by_role("dialog", name="Заявку надіслано")).to_contain_text("Дякуємо, Марко!")
    msgs = tg_wait(1)
    check("заявка пішла в Telegram адміну", len(msgs) == 1 and msgs[0]["chat_id"] == "42", str(msgs)[:200])
    check("у повідомленні ім'я, телефон, екранований текст", msgs and "Марко Петренко" in msgs[0]["text"] and "+380677654321" in msgs[0]["text"] and "&lt;b&gt;Python&lt;/b&gt;" in msgs[0]["text"])
    g.get_by_role("button", name="Готово").click()
    # Заявка з курсу підставляє курс у «Додатково»
    g.goto(f"{BASE}/courses"); course_card(g).get_by_role("link", name="Програма курсу").click(); g.wait_for_load_state("networkidle")
    g.get_by_role("button", name="Записатись на курс").click()
    check("заявка з курсу підставляє курс", g.get_by_role("dialog").get_by_label("Додатково").input_value() == f"Курс: {course_name}")
    g.keyboard.press("Escape")
    # Бот із заповненою пасткою: відповідь «успіх», але нічого не збережено
    r = api(gc, "POST", "/site/leads", data={"name": "Bot", "phone": "+380501112233", "website": "http://spam"})
    check("пастка для ботів", r.status == 201 and len(tg_messages()) == 1)
    # 6. Менеджер бачить заявку
    m.reload(); m.wait_for_load_state("networkidle")
    expect(m.locator(".rail-nav a", has_text="Сайт").locator(".nav-badge")).to_have_text("1")
    check("лічильник нових заявок у меню", True)
    m.locator(".page-dock").get_by_role("radio", name="Заявки").check()
    row = m.locator(".lead-row").first
    expect(row).to_contain_text("Марко Петренко")
    check("заявка в кабінеті з телефоном і текстом", row.locator("a[href='tel:+380677654321']").count() == 1 and "<b>Python</b>" in row.inner_text())
    check("бот у заявки не потрапив", m.locator(".lead-row").count() == 1)
    shot(m, "site-admin-leads")
    row.get_by_role("button", name="Опрацьовано").click()
    expect(row).to_contain_text("Опрацьовано")
    expect(m.locator(".rail-nav a", has_text="Сайт").locator(".nav-badge")).to_have_count(0); check("після опрацювання лічильник зник", True)

    # 7. Заявка, коли сервер спить, і повтори без дублів
    # Той самий ключ двічі (повтор після загубленої відповіді): друга не зберігається і не йде в Telegram
    dup = {"name": "Дубль Тест", "phone": "+380501112244", "key": "e2e-dup-key-0001"}
    r1 = api(gc, "POST", "/site/leads", data=dup); r2 = api(gc, "POST", "/site/leads", data=dup)
    check("повтор із тим самим ключем не дублює заявку", r1.status == 201 and r2.status == 201 and len(tg_wait(2)) == 2 and len(tg_messages()) == 2, str(len(tg_messages())))

    # Сервер недоступний (спить): «Дякуємо» одразу, заявка чекає в браузері й доходить при наступному відкритті сайту
    g.route("**/api/site/leads", lambda route: route.abort())
    g.goto(BASE); g.wait_for_load_state("networkidle")
    g.locator(".s-head").get_by_role("button", name="Записати").click()
    d = g.get_by_role("dialog", name="Запис", exact=True)
    d.get_by_label("Ім'я").fill("Ірина Сон"); d.get_by_label("Телефон").fill("0931112233")
    d.get_by_role("button", name="Надіслати заявку").click()
    expect(g.get_by_role("dialog", name="Заявку надіслано")).to_contain_text("Дякуємо, Ірина!")
    queued = g.evaluate("() => JSON.parse(localStorage.getItem('bs-lead-queue') || '[]').length")
    check("без звʼязку: «Дякуємо» одразу, заявка в черзі браузера", queued == 1 and len(tg_messages()) == 2, f"queue={queued} tg={len(tg_messages())}")
    g.unroute("**/api/site/leads")
    console[:] = [c for c in console if "net::ERR_FAILED" not in c]  # обірваний нами запит — очікувано
    g.reload(); g.wait_for_load_state("networkidle")
    msgs = tg_wait(3)
    left = g.evaluate("() => localStorage.getItem('bs-lead-queue')")
    check("відкладена заявка дійшла один раз і черга порожня", len(msgs) == 3 and "Ірина Сон" in msgs[2]["text"] and left is None, f"tg={len(msgs)} left={left}")


    # 8. Десктоп і старі адреси
    dc, dp = new(b, 1366, 860, theme="dark")
    dp.goto(BASE); dp.wait_for_load_state("networkidle")
    check("десктоп: меню в шапці, бургера немає", dp.locator(".s-nav").is_visible() and not dp.locator(".s-burger").is_visible())
    check("десктоп: «Для учнів» у шапці", dp.locator(".s-nav a[href='/cabinet']").is_visible())
    over = dp.evaluate("document.documentElement.scrollWidth - innerWidth")
    check("десктоп: без прокрутки вбік", over <= 0, str(over))
    shot(dp, "site-home-desktop", full=True)
    dp.locator(".s-nav a[href='/cabinet']").click(); dp.wait_for_load_state("networkidle")
    check("«Для учнів» відкриває вхід", dp.get_by_label("Логін").is_visible() and dp.url.rstrip("/") == APP)
    check("на вході є шлях назад на сайт", dp.locator("a.login-site[href='/']").count() == 1)
    dp.goto(f"{BASE}/homework?tab=quizzes"); dp.wait_for_load_state("networkidle")
    check("стара адреса веде в кабінет", dp.url == f"{APP}/homework?tab=quizzes", dp.url)
    dp.goto(f"{BASE}/subscription"); dp.wait_for_load_state("networkidle")
    check("стара адреса абонемента теж", dp.url == f"{APP}/subscription", dp.url)
    login(dp, "student", "student123")
    check("учень входить у кабінет на /cabinet", dp.url.startswith(APP) and dp.locator(".rail").is_visible())
    check("тема кабінету — темна з системи", dp.evaluate("document.documentElement.dataset.theme") == "dark")
    dc.close(); mc.close(); gc.close()
    b.close()

fails = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(fails)}/{len(results)} пройшло")
print("Console errors:", console)
raise SystemExit(1 if fails or console else 0)
