import { beforeEach, describe, expect, it } from "vitest";
import {
  dayHoursForDate,
  formatWorkCost,
  formatWorkHours,
  workCostAmount,
  rateForDate,
  type HourlyRates,
} from "@/lib/hours";
import { setLanguage } from "@/lib/i18n";

/**
 * Цена покупки в рабочем времени.
 *
 * Смысл не в цифре, а в единице: «четыре рабочих дня» доходит быстрее, чем
 * «17 273 ₽». Поэтому проверяется выбор единицы и то, что отсутствие ставки
 * даёт «посчитать не из чего», а не ноль — ноль означал бы, что покупка
 * досталась даром.
 */

beforeEach(() => {
  setLanguage("ru");
});

const RATES: HourlyRates = {
  months: { "2026-01": "500", "2026-02": "600" },
  overall: "400",
  // Свой рабочий день: 10,5 часа в январе, 5,5 в феврале — чтобы было видно,
  // что перевод в дни берёт день того месяца, а не один на всю историю.
  day_hours: { months: { "2026-01": "10.5", "2026-02": "5.5" }, overall: "8" },
};

describe("rateForDate", () => {
  it("берёт ставку того месяца, в котором была покупка", () => {
    // Не сегодняшнюю: за несколько лет заработок меняется в разы, и старая
    // покупка по нынешней ставке выглядела бы втрое дешевле, чем была.
    expect(rateForDate(RATES, "2026-01-15")).toBe(500);
    expect(rateForDate(RATES, "2026-02-01")).toBe(600);
  });

  it("месяц отрезается от строки, а не считается из даты", () => {
    // Разбор даты втянул бы часовой пояс, и покупка первого числа съезжала
    // бы в предыдущий месяц вместе со своей ставкой.
    expect(rateForDate(RATES, "2026-02-01")).toBe(600);
    expect(rateForDate(RATES, "2026-02-28")).toBe(600);
  });

  it("месяц без своей ставки падает на среднюю за всё время", () => {
    // Человек работал и тогда — просто в скользящем окне не набралось часов.
    expect(rateForDate(RATES, "2025-07-10")).toBe(400);
  });

  it("без ставок вовсе отвечает «не из чего»", () => {
    expect(rateForDate({ months: {}, overall: null, day_hours: { months: {}, overall: null } }, "2026-01-15")).toBeNull();
    expect(rateForDate(undefined, "2026-01-15")).toBeNull();
  });

  it("нулевую ставку считает отсутствием ставки", () => {
    // Ноль рублей в час — не ставка, а незаполненные часы: делить на него
    // нельзя, и «бесконечно дорого» на экране не нужно.
    expect(rateForDate(
        { months: { "2026-01": "0" }, overall: null, day_hours: { months: {}, overall: null } },
        "2026-01-15"
      )).toBeNull();
  });
});

describe("formatWorkCost", () => {
  it("мелочь показывает минутами", () => {
    // «0,03 дня» за проезд на автобусе так же бесполезно, как «112 часов»
    // за монитор.
    expect(formatWorkCost(250, 500)).toBe("30 мин");
  });

  it("до рабочего дня — часами с десятой долей", () => {
    expect(formatWorkCost(1000, 500)).toBe("2,0 ч");
    expect(formatWorkCost(2100, 500)).toBe("4,2 ч");
  });

  it("от рабочего дня — днями", () => {
    // Без своей длины дня — восьмичасовой, как последнее средство.
    expect(formatWorkCost(4000, 500)).toBe("1,0 раб. дн.");
    expect(formatWorkCost(17273, 500)).toBe("4,3 раб. дн.");
  });

  it("дальше десяти дней округляет до дня", () => {
    // «23,4 дня» точнее, чем нужно, чтобы ужаснуться.
    expect(formatWorkCost(100000, 500)).toBe("25 раб. дн.");
  });

  it("считает дни переданной длиной дня, а не восьмёркой", () => {
    // 36 часов работы. У человека с днём в 10,5 часа это три с половиной
    // дня, а с днём в 5,5 — больше шести. Восьмёрка не права ни там, ни там,
    // и завышение на треть обесценивает ровно то число, ради которого эта
    // колонка существует.
    expect(formatWorkCost(18000, 500, 10.5)).toBe("3,4 раб. дн.");
    expect(formatWorkCost(18000, 500, 5.5)).toBe("6,5 раб. дн.");
    expect(formatWorkCost(18000, 500, 8)).toBe("4,5 раб. дн.");
  });

  it("порог перехода к дням — та же длина дня", () => {
    // Пока покупка не стоит целого рабочего дня, показывать её в днях
    // нечем: при дне 10,5 девять часов — это ещё часы.
    expect(formatWorkCost(4500, 500, 10.5)).toBe("9,0 ч");
    expect(formatWorkCost(5250, 500, 10.5)).toBe("1,0 раб. дн.");
    // А при коротком дне те же девять часов — уже больше дня.
    expect(formatWorkCost(4500, 500, 5.5)).toBe("1,6 раб. дн.");
  });

  it("нулевую длину дня не принимает за правду", () => {
    // Иначе деление на ноль дало бы бесконечность вместо числа.
    expect(formatWorkCost(18000, 500, 0)).toBe("4,5 раб. дн.");
  });

  it("смотрит на величину, а не на знак", () => {
    // Возврат — тоже покупка, и в часах он стоит столько же.
    expect(formatWorkCost(-2100, 500)).toBe("4,2 ч");
  });

  it("без ставки и на нулевой сумме отвечает пусто", () => {
    expect(formatWorkCost(1000, null)).toBeNull();
    expect(formatWorkCost(1000, 0)).toBeNull();
    expect(formatWorkCost(0, 500)).toBeNull();
  });

  it("на нечисле не выдумывает значение", () => {
    expect(formatWorkCost("не число", 500)).toBeNull();
  });

  it("единицы переводятся вместе с языком", () => {
    setLanguage("en");
    expect(formatWorkCost(250, 500)).toContain("min");
    expect(formatWorkCost(1000, 500)).toMatch(/2\.0/);
  });
});

describe("dayHoursForDate", () => {
  it("берёт длину дня того месяца, в котором была покупка", () => {
    // Покупка 2022 года переводится в дни по дню 2022 года: если тогда
    // работали по 5,5 часа, двадцать два часа — это четыре дня, а не два с
    // половиной.
    expect(dayHoursForDate(RATES, "2026-01-15")).toBe(10.5);
    expect(dayHoursForDate(RATES, "2026-02-01")).toBe(5.5);
  });

  it("месяц без своей длины падает на среднюю", () => {
    expect(dayHoursForDate(RATES, "2025-07-10")).toBe(8);
  });

  it("без данных вовсе берёт восьмичасовой день", () => {
    // Последнее средство: для пустой установки восьмёрка лучше отказа.
    expect(dayHoursForDate({ months: {}, overall: null, day_hours: { months: {}, overall: null } }, "2026-01-15")).toBe(8);
    expect(dayHoursForDate(undefined, "2026-01-15")).toBe(8);
  });

  it("нуль в данных считает отсутствием, а не длиной дня", () => {
    expect(
      dayHoursForDate(
        { months: {}, overall: null, day_hours: { months: { "2026-01": "0" }, overall: null } },
        "2026-01-15"
      )
    ).toBe(8);
  });
});

describe("workCostAmount", () => {
  it("считает часы покупки за 20 долларов по её сумме в базовой валюте", () => {
    setLanguage("ru");
    const purchase = { amount: "20", amount_base: "1800" };
    const amount = workCostAmount([purchase]);
    expect(amount).toBe(1800);
    expect(formatWorkHours(amount ?? 0, 600)).toBe("3,0 ч");
  });

  it("складывает пересчитанные суммы в группе и учитывает отсутствие курса", () => {
    const first = { amount_base: "1800" };
    expect(workCostAmount([first, { amount_base: "600" }])).toBe(2400);
    expect(workCostAmount([first, { amount_base: null }])).toBeNull();
  });
});

describe("formatWorkHours", () => {
  it("всегда часы, сколько бы их ни было", () => {
    // Дни отвечают «сколько это в моей работе», а часы остаются точным
    // числом за ними — в подсказке под курсором.
    expect(formatWorkHours(18000, 500)).toBe("36,0 ч");
    expect(formatWorkHours(250, 500)).toBe("0,5 ч");
  });

  it("без ставки и на нулевой сумме молчит", () => {
    expect(formatWorkHours(18000, null)).toBeNull();
    expect(formatWorkHours(0, 500)).toBeNull();
  });
});
