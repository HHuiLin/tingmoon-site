# 临听月 · 生成“二十四节气”日历订阅文件 jieqi.ics
# 为什么：访客点一下就能把节气加进手机日历，每到一个节气，日历会在早上 8 点提醒一句“这几天听什么”，
#        点进去回到临听月。提醒是访客自己选的，不打扰。
# 什么时候跑：改了节气文案、颐养题目，或者快到 2031 年需要往后续几年时，在 tingmoon-site 文件夹里运行
#   python tools/make-ics.py
# 节气日期用寿星公式推算（和首页同一个算法，21 世纪通用，个别年份可能差一天）
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NIAN = range(2026, 2032)
DIZHI = "https://tingmoon.com/yiyang.html"

# 名字、寿星公式常数、这几天听什么（和首页 index.html 里的 JIEQI 一致）、颐养那一层·抽屉、颐养题目
JIEQI = [
    ("小寒", 5.4055, "听炉火噼啪", "身 · 动形", "冷天在屋里绕几圈"),
    ("大寒", 20.12, "听冰封的河", "身 · 饮食", "最冷的时候，吃点暖的"),
    ("立春", 3.87, "听冰下有水", "天 · 顺时", "春天的第一件事：把门打开"),
    ("雨水", 18.73, "听雨落进泥里", "心 · 调神", "春天的心，要让它长"),
    ("惊蛰", 5.63, "听第一声雷", "身 · 动形", "去院子里多走几步"),
    ("春分", 20.646, "听风换了方向", "心 · 调神", "昼夜一样长，喜怒也一样平"),
    ("清明", 4.81, "听细雨打新叶", "身 · 动形", "出门走走，像门轴一样常转"),
    ("谷雨", 20.1, "听雨催着种子", "身 · 饮食", "春天的味道"),
    ("立夏", 5.52, "听树叶变厚", "天 · 顺时", "夏天，万物都在往外长"),
    ("小满", 21.04, "听麦穗慢慢饱", "身 · 饮食", "小满不满：吃七分就好"),
    ("芒种", 5.678, "听田里的忙", "身 · 起居", "别嫌白天长"),
    ("夏至", 21.37, "听最长的一天", "心 · 调神", "最长的一天，最不该发火"),
    ("小暑", 7.108, "听热风过巷", "身 · 起居", "夏夜短，觉怎么睡够"),
    ("大暑", 22.83, "听午后一场雷雨", "心 · 调神", "心静自然凉，古人怎么说"),
    ("立秋", 7.5, "听第一阵凉风", "天 · 顺时", "秋天，开始往回收"),
    ("处暑", 23.13, "听暑气退去", "身 · 起居", "跟着鸡一起起床"),
    ("白露", 7.646, "听露水落草尖", "身 · 饮食", "秋天的味道"),
    ("秋分", 23.042, "听秋声各半", "心 · 调神", "把心收回来"),
    ("寒露", 8.318, "听夜里变凉", "身 · 动形", "动一动，但别累着"),
    ("霜降", 23.438, "听霜落在瓦上", "身 · 起居", "早半小时上床"),
    ("立冬", 7.438, "听万物收起来", "天 · 顺时", "冬天，把自己收起来"),
    ("小雪", 22.36, "听雪还没落", "心 · 调神", "心像藏起来一样"),
    ("大雪", 7.18, "听雪压竹枝", "身 · 起居", "冬天可以睡个懒觉"),
    ("冬至", 21.94, "听最长的一夜", "身 · 起居", "最长的一夜，好好睡"),
]

def riqi(nian, i):
    y = nian % 100
    tian = int(y * 0.2422 + JIEQI[i][1]) - (y - 1 if i < 4 else y) // 4
    return date(nian, i // 2 + 1, tian)

def wen(s):
    # 日历文件里逗号、分号、反斜杠要转义，换行写成 \n
    return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")

def zhe(line):
    # 每行不超过 75 个字节，超了折行（下一行以空格开头），中文按 UTF-8 字节算，不能从一个字中间切开
    out, cur = [], b""
    for ch in line:
        b = ch.encode("utf-8")
        if len(cur) + len(b) > (75 if not out else 74):
            out.append(cur); cur = b""
        cur += b
    out.append(cur)
    return b"\r\n ".join(out).decode("utf-8")

hang = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//tingmoon.com//jieqi//ZH", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:临听月 · 二十四节气", "X-WR-CALDESC:" + wen("每个节气，提醒你听一听。临听月 tingmoon.com"),
    "X-WR-TIMEZONE:Asia/Shanghai", "REFRESH-INTERVAL;VALUE=DURATION:P7D", "X-PUBLISHED-TTL:P7D",
]
for nian in NIAN:
    for i, (ming, _, ting, ceng, ti) in enumerate(JIEQI):
        d = riqi(nian, i)
        hang += [
            "BEGIN:VEVENT",
            f"UID:jieqi-{nian}-{i:02d}@tingmoon.com",
            "DTSTAMP:20261029T000000Z",
            f"DTSTART;VALUE=DATE:{d:%Y%m%d}",
            f"DTEND;VALUE=DATE:{d + timedelta(days=1):%Y%m%d}",
            "SUMMARY:" + wen(f"{ming} · {ting}"),
            "DESCRIPTION:" + wen(f"这几天，{ting}。\n颐养 · {ceng}：《{ti}》\n{DIZHI}"),
            "URL:" + DIZHI,
            "TRANSP:TRANSPARENT",
            # 当天早上 8 点轻轻提醒一次
            "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER;RELATED=START:PT8H", "DESCRIPTION:" + wen(f"{ming} · {ting}"), "END:VALARM",
            "END:VEVENT",
        ]
hang.append("END:VCALENDAR")
(ROOT / "jieqi.ics").write_bytes(("\r\n".join(zhe(h) for h in hang) + "\r\n").encode("utf-8"))
print(f"jieqi.ics：{len(NIAN)} 年，{len(NIAN) * 24} 个节气")
