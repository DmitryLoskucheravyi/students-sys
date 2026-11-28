"""Генератор сертифікатів: прев'ю, видача PNG і PDF, мови, стать, рівні, доступ."""
import os, pathlib, sys, struct
import pymupdf
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:3101"
APP = BASE + "/cabinet"
OUT = pathlib.Path(os.environ["SHOTS"]); OUT.mkdir(parents=True, exist_ok=True)
results, console = [], []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra else ""), flush=True)

def new(b, w=1280, h=900):
    ctx = b.new_context(viewport={"width": w, "height": h}, locale="uk-UA", color_scheme="light", accept_downloads=True)
    p = ctx.new_page()
    p.on("console", lambda m: console.append(f"{m.type}: {m.text}") if m.type == "error" and "status of 4" not in m.text else None)
    p.on("pageerror", lambda e: console.append(f"pageerror: {e}"))
    return ctx, p

def login(p, u, pw):
    p.goto(APP); p.wait_for_load_state("networkidle")
    p.get_by_label("Логін").fill(u); p.locator("input[type=password]").fill(pw)
    p.get_by_role("button", name="Увійти").click(); p.wait_for_selector(".rail"); p.wait_for_load_state("networkidle")

def painted(p):
    p.wait_for_function("""() => { const c = document.querySelector('.cert-preview canvas'); if (!c || c.width < 300) return false;
      const d = c.getContext('2d').getImageData(c.width / 2 - 50, c.height * 0.41, 100, 10).data;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 200) return true; return false; }""", timeout=20000)

def issue(p, stem):
    got = []
    handler = lambda d: got.append(d)
    p.on("download", handler)
    p.get_by_role("button", name="Видати").click()
    for _ in range(300):
        if len(got) >= 2: break
        p.wait_for_timeout(100)
    p.remove_listener("download", handler)
    files = {}
    for d in got:
        path = OUT / f"{stem}{pathlib.Path(d.suggested_filename).suffix}"
        d.save_as(path); files[path.suffix] = (path, d.suggested_filename)
    return files

def pdf_text(path):
    # Розрядку PDF віддає пробілами між літерами: «С Е Р Т И Ф І К А Т». Порівнюємо без пробілів
    return pymupdf.open(path)[0].get_text()

def has(txt, part):
    return part.replace(" ", "") in txt.replace(" ", "").replace(chr(10), "")

def png_size(path):
    with open(path, "rb") as f: head = f.read(24)
    return struct.unpack(">II", head[16:24])

with sync_playwright() as pw:
    b = pw.chromium.launch()

    ct, t = new(b); login(t, "teacher", "teacher123")
    check("вчителю шаблони закриті", ct.request.get(f"{BASE}/api/certificates/files/senior.pdf").status == 403)
    check("вчителю свої назви закриті", ct.request.get(f"{BASE}/api/certificates/programs").status == 403)
    check("вчитель не бачить сертифікатів у меню", t.locator(".rail-nav a", has_text="Сертифікати").count() == 0)
    ct.close()

    ctx, p = new(b); login(p, "manager", "manager123")
    check("чужий файл не віддається", ctx.request.get(f"{BASE}/api/certificates/files/..%2Fschema.sql").status == 404)
    p.locator(".rail-nav a", has_text="Сертифікати").click(); p.wait_for_load_state("networkidle")
    expect(p.get_by_role("heading", name="Сертифікати", level=1)).to_be_visible()
    painted(p); check("прев'ю намальовано з даними за замовчуванням", p.locator(".cert-form .empty").count() == 0)
    check("за замовчуванням: українська, приклад імені, номер", p.get_by_label("Ім'я та прізвище").input_value() == "Олександра Коваленко"
          and p.get_by_label("Номер").input_value().startswith("BSS-"))
    p.locator(".cert-preview").screenshot(path=str(OUT / "cert-preview.png"))

    # Українською: хлопець, Senior, Frontend PRO
    p.locator(".segmented label", has_text="Senior").click()
    p.locator(".segmented label", has_text="Хлопець").click()
    p.get_by_label("Ім'я та прізвище").fill("Тарас Шевченко")
    p.get_by_label("Курс").click(); p.get_by_role("option", name="Frontend PRO").click()
    p.get_by_label("Номер").fill("BSS-2026-0147")
    files = issue(p, "cert-uk")
    check("скачано PDF і PNG", set(files) == {".pdf", ".png"}, str(files))
    check("назва файлу з іменем", files[".pdf"][1] == "Сертифікат Тарас Шевченко.pdf", files[".pdf"][1])
    txt = pdf_text(files[".pdf"][0])
    for part in ["СЕРТИФІКАТ", "РІВЕНЬ · SENIOR", "засвідчує, що", "Тарас Шевченко", "успішно завершив навчання за програмою", "«Frontend PRO»", "№ BSS-2026-0147", "Лоскучерявий Дмитро Віталійович", "директор школи"]:
        check(f"PDF: «{part}»", has(txt, part), txt.replace("\n", " | ")[:200])
    check("PDF векторний: текст справжній, не картинка", len(pymupdf.open(files[".pdf"][0])[0].get_images()) <= 1)
    w, h = png_size(files[".png"][0])
    check("PNG високої роздільності (≈400 dpi)", w >= 4600 and h >= 3200, f"{w}×{h}")
    check("наступний номер підставлено сам", p.get_by_label("Номер").input_value().endswith("-0148"), p.get_by_label("Номер").input_value())

    # Дівчина: «завершила»
    p.locator(".segmented label", has_text="Дівчина").click()
    files = issue(p, "cert-uk-f")
    check("дівчина: «завершила»", has(pdf_text(files[".pdf"][0]), "успішно завершила навчання"))

    # English
    p.locator(".segmented label", has_text="English").click()
    expect(p.locator(".segmented label", has_text="Хлопець")).to_have_count(0); check("англійською статі немає", True)
    p.get_by_label("Ім'я та прізвище").fill("Taras Shevchenko")
    p.locator(".segmented label", has_text="Middle").click()
    painted(p)
    files = issue(p, "cert-en")
    txt = pdf_text(files[".pdf"][0])
    for part in ["CERTIFICATE", "LEVEL · MIDDLE", "this is to certify that", "Taras Shevchenko", "has successfully completed the program", "“Frontend PRO”", "Dmytro Loskucheriavyi", "School Director"]:
        check(f"EN PDF: «{part}»", has(txt, part), txt.replace("\n", " | ")[:200])
    check("EN: жодної кирилиці", not any("Ѐ" <= ch <= "ӿ" for ch in txt), txt[:120])
    p.locator(".cert-preview").screenshot(path=str(OUT / "cert-preview-en.png"))

    # Своя назва програми: додати, обрати, видати; англійською — англійська назва; видалити
    p.locator(".segmented label", has_text="Українська").click()
    p.get_by_role("button", name="Своя назва").click()
    f = p.get_by_role("dialog", name="Своя назва програми")
    f.get_by_label("Назва", exact=True).fill("Літній інтенсив з Python")
    f.get_by_label("Назва англійською").fill("Python Summer Intensive")
    f.get_by_role("button", name="Додати").click()
    expect(p.get_by_label("Курс або програма")).to_contain_text("Літній інтенсив з Python"); check("своя назва додана й обрана", True)
    check("своя назва збережена для всіх менеджерів", any(x["title"] == "Літній інтенсив з Python" for x in ctx.request.get(f"{BASE}/api/certificates/programs").json()))
    p.get_by_label("Ім'я та прізвище").fill("Тарас Шевченко")
    files = issue(p, "cert-own")
    check("PDF: своя назва програми", has(pdf_text(files[".pdf"][0]), "«Літній інтенсив з Python»"))
    p.locator(".segmented label", has_text="English").click()
    p.get_by_label("Ім'я та прізвище").fill("Taras Shevchenko")
    files = issue(p, "cert-own-en")
    check("EN PDF: англійська назва програми", has(pdf_text(files[".pdf"][0]), "“Python Summer Intensive”"))
    p.get_by_role("button", name="Видалити цю назву").click()
    p.get_by_role("dialog").get_by_role("button", name="Видалити").click()
    expect(p.get_by_label("Курс або програма")).not_to_contain_text("Python Summer Intensive"); check("свою назву видалено", True)

    # Телефон: вхід зі сторінки «Люди», без прокрутки вбік
    cm, pm = new(b, 390, 820); login(pm, "manager", "manager123")
    pm.goto(APP + "/people"); pm.wait_for_load_state("networkidle")
    pm.get_by_role("link", name="Сертифікат").click(); pm.wait_for_load_state("networkidle")
    painted(pm)
    over = pm.evaluate("document.documentElement.scrollWidth - innerWidth")
    check("телефон: сертифікати без прокрутки вбік", over <= 0, str(over))
    pm.screenshot(path=str(OUT / "cert-mobile.png"), full_page=True)
    cm.close()
    b.close()

fails = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(fails)}/{len(results)} пройшло")
if fails: print("Провалені:", fails)
print("Console errors:", console[:15])
sys.exit(1 if fails or console else 0)
