"""Замітки менеджера (створення, згортання, правка, видалення) і видалення абонементів: виданого й виду."""
import os, pathlib, sys
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:3101"
APP = BASE + "/cabinet"
OUT = pathlib.Path(os.environ["SHOTS"]); OUT.mkdir(parents=True, exist_ok=True)
results, console = [], []

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra else ""), flush=True)

def new(b, w=1280, h=860):
    ctx = b.new_context(viewport={"width": w, "height": h}, locale="uk-UA", color_scheme="light")
    p = ctx.new_page()
    p.on("console", lambda m: console.append(f"{m.type}: {m.text}") if m.type == "error" and "status of 4" not in m.text else None)
    p.on("pageerror", lambda e: console.append(f"pageerror: {e}"))
    return ctx, p

def login(p, u, pw):
    p.goto(APP); p.wait_for_load_state("networkidle")
    p.get_by_label("Логін").fill(u); p.locator("input[type=password]").fill(pw)
    p.get_by_role("button", name="Увійти").click(); p.wait_for_selector(".rail"); p.wait_for_load_state("networkidle")

def toast(p, text): expect(p.locator(".toast", has_text=text).first).to_be_visible(timeout=6000)
def api(ctx, m, path, **kw): return ctx.request.fetch(f"{BASE}/api{path}", method=m, **kw)
def shot(p, n): p.wait_for_timeout(300); p.screenshot(path=str(OUT / f"{n}.png"))

with sync_playwright() as pw:
    b = pw.chromium.launch()

    # --- Доступ: замітки лише для менеджера
    ct, t = new(b); login(t, "teacher", "teacher123")
    check("вчитель не бачить заміток у меню", t.locator(".rail-nav a", has_text="Замітки").count() == 0)
    check("вчителю API заміток закрите", api(ct, "GET", "/notes").status == 403)
    check("вчитель не видаляє абонементи", api(ct, "DELETE", "/subscriptions/1").status == 403)
    ct.close()

    ctx, p = new(b); login(p, "manager", "manager123")

    # --- Замітки: порожньо, створення, згортання
    p.locator(".rail-nav a", has_text="Замітки").click(); p.wait_for_load_state("networkidle")
    expect(p.get_by_role("heading", name="Замітки", level=1)).to_be_visible(); check("сторінка заміток", True)
    expect(p.get_by_text("Заміток ще немає")).to_be_visible(); check("порожній список", True)
    p.get_by_role("button", name="Нова замітка").first.click()
    m = p.get_by_role("dialog", name="Нова замітка")
    m.get_by_role("button", name="Створити").click()
    check("без назви не створюється", m.is_visible())
    m.get_by_label("Назва").fill("Оплата за грудень")
    m.get_by_label("Опис").fill("Нагадати батькам до 5 числа.\nДеталі: https://example.com/pay")
    m.get_by_role("button", name="Створити").click(); toast(p, "Замітку створено")
    note = p.locator(".note", has_text="Оплата за грудень")
    toggle = note.get_by_role("button", name="Оплата за грудень", exact=True)
    check("нова замітка одразу розгорнута", toggle.get_attribute("aria-expanded") == "true" and note.locator(".note-text").is_visible())
    check("посилання в описі клікабельне", note.locator(".note-text a[href='https://example.com/pay']").count() == 1)
    check("переноси рядків збережено", "до 5 числа.\nДеталі" in note.locator(".note-text").inner_text())
    toggle.click(); p.wait_for_timeout(350)
    # Згорнутий опис має нульову висоту й inert (ui.jsx, Collapse)
    check("згортання ховає опис", toggle.get_attribute("aria-expanded") == "false" and note.locator(".collapse.is-open").count() == 0
          and note.locator(".collapse").evaluate("e => e.getBoundingClientRect().height") < 1)
    toggle.click(); p.wait_for_timeout(350)
    check("розгортання показує опис", note.locator(".collapse.is-open .note-text").is_visible()
          and note.locator(".collapse").evaluate("e => e.getBoundingClientRect().height") > 20)

    # Друга замітка без опису і кнопки «всі»
    p.get_by_role("button", name="Нова замітка").first.click()
    m = p.get_by_role("dialog", name="Нова замітка"); m.get_by_label("Назва").fill("Купити навушники"); m.get_by_role("button", name="Створити").click()
    toast(p, "Замітку створено")
    expect(p.locator(".note")).to_have_count(2)
    check("свіжіша замітка зверху", p.locator(".note-title").first.inner_text() == "Купити навушники")
    expect(p.locator(".note", has_text="Купити навушники").get_by_text("Без опису")).to_be_visible(); check("замітка без опису", True)
    p.get_by_role("button", name="Згорнути всі").click(); p.wait_for_timeout(350)
    check("згорнути всі", p.locator(".note-toggle[aria-expanded='true']").count() == 0)
    p.get_by_role("button", name="Розгорнути всі").click(); p.wait_for_timeout(350)
    check("розгорнути всі", p.locator(".note-toggle[aria-expanded='false']").count() == 0)
    p.locator(".note", has_text="Купити навушники").get_by_role("button", name="Купити навушники", exact=True).click()
    p.reload(); p.wait_for_load_state("networkidle")
    check("стан згортання памʼятається після оновлення",
          p.locator(".note", has_text="Купити навушники").locator(".note-toggle").get_attribute("aria-expanded") == "false"
          and p.locator(".note", has_text="Оплата за грудень").locator(".note-toggle").get_attribute("aria-expanded") == "true")
    shot(p, "notes-list")

    # Правка
    p.get_by_role("button", name="Редагувати замітку «Оплата за грудень»").click()
    m = p.get_by_role("dialog", name="Редагувати замітку")
    check("у формі правки поточні дані", m.get_by_label("Назва").input_value() == "Оплата за грудень")
    m.get_by_label("Назва").fill("Оплата за січень"); m.get_by_role("button", name="Зберегти").click(); toast(p, "Зміни збережено")
    expect(p.locator(".note-title", has_text="Оплата за січень")).to_have_count(1); check("назву змінено", True)
    n = next(x for x in api(ctx, "GET", "/notes").json() if x["title"] == "Оплата за січень")
    check("автор замітки підписаний", n["author_name"] == "Менеджер", str(n.get("author_name")))
    check("порожня назва через API відхиляється", api(ctx, "PATCH", f"/notes/{n['id']}", data={"title": "  "}).status == 400)

    # Видалення
    p.get_by_role("button", name="Видалити замітку «Купити навушники»").click()
    p.get_by_role("dialog").get_by_role("button", name="Видалити").click(); toast(p, "Замітку видалено")
    expect(p.locator(".note")).to_have_count(1)
    check("замітку видалено", p.locator(".note", has_text="Купити навушники").count() == 0)

    # Телефон: без горизонтальної прокрутки
    cm, pm = new(b, 390, 800); login(pm, "manager", "manager123"); pm.goto(APP + "/notes"); pm.wait_for_load_state("networkidle")
    over = pm.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    check("замітки на телефоні без гориз. прокрутки", over <= 0, str(over)); shot(pm, "notes-mobile"); cm.close()

    # --- Видалення виданого абонемента
    p.locator(".rail-nav a", has_text="Абонементи").click(); p.wait_for_load_state("networkidle")
    subs = api(ctx, "GET", "/subscriptions").json()
    closed_of = lambda x: x["status"] == "closed" or x["is_expired"] or x["lessons_left"] <= 0
    active = [x for x in subs if not closed_of(x)]
    expect(p.locator(".sub-row")).to_have_count(len(active)); check("у вкладці «Активні» лише активні", True)
    s = active[0]
    row = p.locator(".sub-row", has_text=s["student_name"]).filter(has_text=s["name"]).first
    row.get_by_role("button", name="Змінити").click()
    p.get_by_role("dialog").get_by_role("button", name="Видалити абонемент").click()
    confirm = p.get_by_role("dialog", name=f"Видалити абонемент «{s['name']}» учня {s['student_name']}?")
    check("підтвердження з попередженням", "Повернути не вийде" in confirm.inner_text())
    confirm.get_by_role("button", name="Видалити").click(); toast(p, "Абонемент видалено")
    after = api(ctx, "GET", "/subscriptions").json()
    check("абонемент видалено", len(after) == len(subs) - 1 and all(x["id"] != s["id"] for x in after))
    expect(p.locator(".sub-row")).to_have_count(len(active) - 1); check("рядок зник зі списку", True)
    # Закриті: окрема вкладка; списаний до нуля абонемент переходить туди сам
    p.locator(".segmented label", has_text="Закриті").click()
    expect(p.locator(".sub-row")).to_have_count(len(subs) - len(active)); check("вкладка «Закриті»", True)
    last = active[1]
    api(ctx, "POST", f"/subscriptions/{last['id']}/writeoffs", data={"lessons": last["lessons_left"]})
    p.reload(); p.wait_for_load_state("networkidle")
    p.locator(".segmented label", has_text="Закриті").click()
    expect(p.locator(".sub-row")).to_have_count(len(subs) - len(active) + 1)
    check("уроки скінчились — абонемент у закритих з позначкою", p.locator(".sub-state[aria-label='Уроки закінчились']").count() >= 1)
    p.locator(".segmented label", has_text="Активні").click()
    expect(p.locator(".sub-row")).to_have_count(len(active) - 2); check("і зник з активних", True)
    check("повторне видалення: 404", api(ctx, "DELETE", f"/subscriptions/{s['id']}").status == 404)

    # --- Видалення виду: виданий не видаляється, невиданий видаляється
    plans = api(ctx, "GET", "/plans").json()
    used = next(x for x in plans if x["name"] == "Базовий")
    r = api(ctx, "DELETE", f"/plans/{used['id']}")
    check("вид, який видавали, не видаляється", r.status == 400 and "приховати" in r.json()["error"], r.text())
    p.locator(".segmented label", has_text="Види").click()
    p.locator(".ticket", has_text="Річний ритм").get_by_role("button", name="Змінити").click()
    p.get_by_role("dialog").get_by_role("button", name="Видалити абонемент").click()
    p.get_by_role("dialog", name="Видалити абонемент «Річний ритм»?").get_by_role("button", name="Видалити").click()
    toast(p, "Абонемент видалено")
    expect(p.locator(".ticket", has_text="Річний ритм")).to_have_count(0)
    check("невиданий вид видалено", all(x["name"] != "Річний ритм" for x in api(ctx, "GET", "/plans").json()))

    # --- Люди: клік на імʼя відкриває картку людини
    p.locator(".rail-nav a", has_text="Люди").click(); p.wait_for_load_state("networkidle")
    p.locator(".person-row", has_text="Дарина Бойко").get_by_role("button", name="Дарина Бойко").click()
    card = p.get_by_role("dialog", name="Дарина Бойко")
    expect(card.locator(".person-facts")).to_be_visible()
    text = card.inner_text()
    check("картка учня: курси, абонементи, відвідування, ДЗ, тести",
          all(x in text for x in ["КУРСИ", "АБОНЕМЕНТИ", "ВІДВІДУВАННЯ", "ДОМАШНІ ЗАВДАННЯ", "ТЕСТИ", "Логін: boiko"]), text[:300])
    shot(p, "person-card")
    card.get_by_role("button", name="Редагувати").click()
    expect(p.get_by_role("dialog").get_by_label("Ім'я та прізвище")).to_be_visible(); check("з картки — у редагування", True)
    p.keyboard.press("Escape")
    p.locator(".page-tools .segmented label", has_text="Вчителі").click()
    p.locator(".person-row").first.locator(".person-open").click()
    expect(p.get_by_role("dialog").locator(".person-facts")).to_contain_text("Веде курси")
    check("картка вчителя: курси, які веде", "Немає" not in p.get_by_role("dialog").locator(".person-fact", has_text="Веде курси").inner_text())
    boiko = next(u for u in api(ctx, "GET", "/users").json() if u["login"] == "boiko")
    ov = api(ctx, "GET", f"/users/{boiko['id']}/overview").json()
    check("API картки: дані учня", ov["user"]["login"] == "boiko" and "attendance" in ov and isinstance(ov["subscriptions"], list))
    check("API картки: чужа роль — 404", api(ctx, "GET", "/users/1/overview").status == 404)
    b.close()

fails = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(fails)}/{len(results)} пройшло")
if fails: print("Провалені:", fails)
print("Console errors:", console[:15])
sys.exit(1 if fails or console else 0)
