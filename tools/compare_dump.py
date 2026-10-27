"""用原脚本 pai_pan.py 批量排盘，把结果写成 JSON，给 compare.mjs 对答案。

用法：python -X utf8 -I tools/compare_dump.py tools/reference/pai_pan.py 输出文件.json [随机数种子]
"""

import importlib.util
import json
import random
import sys
from datetime import date, datetime, timedelta


def load(path):
    spec = importlib.util.spec_from_file_location("pai_pan", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def norm(r):
    def pillar(p):
        if p[0] == "未知":
            return None
        return {"gan": p[0], "zhi": p[1], "shishen": p[2], "canggan": p[3]}

    return {
        "lunarText": r["lunar_text"],
        "zishi": r["zishi"],
        "pillars": {k: pillar(r["pillars"][k]) for k in ("year", "month", "day", "hour")},
        "forward": r["forward"],
        "qiyun": [r["qiyun_years"], r["qiyun_months"]],
        "dayun": [list(row) for row in r["dayun_rows"]],
        "currentGz": r["current_gz"],
        "warnings": r["warnings"],
        "yearNum": r["year_num"],
        "jieName": r["jie_name"],
    }


def main():
    pp = load(sys.argv[1])
    out_path = sys.argv[2]
    rng = random.Random(int(sys.argv[3]) if len(sys.argv) > 3 else 20261027)
    now = datetime(2026, 10, 27, tzinfo=pp.BJ)
    cases = []

    def add(kind, d, hour=None, minute=None, shichen=None, sex="男", place=None):
        case = {"kind": kind, "date": [d.year, d.month, d.day], "hour": hour, "minute": minute,
                "shichen": shichen, "sex": sex, "place": place}
        try:
            r = pp.compute(d, hour=hour, minute=minute, shichen=shichen, sex=sex, place=place, now=now)
            case["expect"] = norm(r)
        except ValueError as exc:
            case["error"] = str(exc)
        cases.append(case)

    start = date(1901, 3, 1).toordinal()
    end = date(2099, 10, 31).toordinal()

    # 1. 随机生日：钟点 / 只知时辰 / 不知时辰
    for _ in range(20000):
        d = date.fromordinal(rng.randint(start, end))
        sex = rng.choice(("男", "女"))
        place = rng.choice((None, "某地"))
        mode = rng.random()
        if mode < 0.6:
            # 一部分故意落在 23 点、0 点和时辰交界附近
            if rng.random() < 0.3:
                h = rng.choice((22, 23, 0, 1))
                add("random-clock", d, h, rng.randint(0, 59), sex=sex, place=place)
            else:
                add("random-clock", d, rng.randint(0, 23), rng.randint(0, 59), sex=sex, place=place)
        elif mode < 0.85:
            add("random-shichen", d, shichen=rng.choice(pp.ZHI_LIST), sex=sex)
        else:
            add("random-unknown", d, sex=sex)

    # 2. 节气前后 ±90 分钟：年柱、月柱最容易出错的地方
    for _ in range(4000):
        y = rng.randint(1901, 2099)
        lon = rng.choice(pp.JIE_LONGS)
        t = pp.solar_term_beijing(y, lon) + timedelta(minutes=rng.randint(-90, 90))
        add("near-jie", t.date(), t.hour, t.minute, sex=rng.choice(("男", "女")))

    # 3. 农历 → 公历
    lunar = []
    for _ in range(3000):
        ly = rng.randint(1902, 2098)
        lm = rng.randint(1, 12)
        ld = rng.randint(1, 30)
        leap = rng.random() < 0.15
        item = {"y": ly, "m": lm, "d": ld, "leap": leap}
        try:
            s = pp.lunar_to_solar(ly, lm, ld, leap=leap)
            item["solar"] = [s.year, s.month, s.day]
        except ValueError as exc:
            item["error"] = str(exc)
        lunar.append(item)

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump({"now": 2026, "cases": cases, "lunar": lunar}, f, ensure_ascii=False)
    print("写出 %d 个排盘、%d 个农历换算 → %s" % (len(cases), len(lunar), out_path))


if __name__ == "__main__":
    main()
