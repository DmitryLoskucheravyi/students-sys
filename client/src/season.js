/** Зимовий сезон за датою пристрою: сніг із 1 грудня до кінця лютого, свято (ялинка й шапка на лого) до 14 січня. */
export function season(now = new Date()) {
  const month = now.getMonth(); // 0 — січень, 11 — грудень
  return {
    winter: month === 11 || month <= 1,
    holiday: month === 11 || (month === 0 && now.getDate() <= 14),
  };
}
