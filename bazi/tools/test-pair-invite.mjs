import { ok, done, testDb } from "./test-kit.mjs";
import { onRequest } from "../functions/api/pair/[[path]].js";

const { mf, DB } = await testDb();
const localPreviewNoLogin = { DB, PAID_PREVIEW: "1" };
const accountOpen = { DB, ACCOUNT_OPEN: "1", MAIL_DEV: "1" };

const hit = async (path, body, env = localPreviewNoLogin, method) => {
  const m = method || (body === undefined ? "GET" : "POST");
  const init = { method: m, ...(m === "POST" ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}) };
  const r = await onRequest({ request: new Request(`http://localhost:8799/api/pair${path.length ? "/" + path.join("/") : ""}`, init), env, params: { path } });
  return { status: r.status, json: await r.json() };
};
const chart = (day, sex) => ({ sex, pillars: { year: { gan: "丙", zhi: "子" }, month: { gan: "乙", zhi: "未" }, day, hour: { gan: "辛", zhi: "酉" } }, dayun: [{ gz: "丙申", startAge: 8 }, { gz: "丁酉", startAge: 18 }], birthYear: 1996, currentYear: 2026, currentGz: "丙午" });
const A = chart({ gan: "戊", zhi: "戌" }, "女"), B = chart({ gan: "癸", zhi: "卯" }, "男");

const made = await hit([], { relation: "lover", name: "小林", chart: A });
ok("发起：创建邀请成功，拿到链接编号和凭证", made.status === 200 && made.json.id.length >= 16 && made.json.token.length >= 24);
const { id, token } = made.json;
ok("关系不对被拒", (await hit([], { relation: "x", name: "a", chart: A })).status === 400);
ok("命盘格式不对被拒", (await hit([], { relation: "lover", name: "a", chart: { sex: "女" } })).status === 400);
ok("没登录也能创建邀请", (await hit([], { relation: "lover", name: "a", chart: A }, accountOpen)).status === 200);

const info = await hit([id]);
ok("B 打开链接，能看到称呼和关系", info.status === 200 && info.json.name === "小林" && info.json.relation === "lover" && info.json.joined === false);
ok("链接信息里没有命盘", !JSON.stringify(info.json).includes("pillars"));
ok("编号乱写，返回 404", (await hit(["abcdefghijklmnop1234"])).status === 404 && (await hit(["x"])).status === 404);

const wait = await hit([id, "result"], { token });
ok("还没人加入，A 看到等待中，没有对方内容", wait.status === 200 && wait.json.waiting === true && !JSON.stringify(wait.json).includes("chart"));
ok("凭证不对看不了", (await hit([id, "result"], { token: "x".repeat(32) })).status === 404);

const openId = (await hit([], { relation: "friend", chart: A }, accountOpen)).json.id;
ok("没登录也能加入", (await hit([openId, "join"], { chart: B, name: "阿霖" }, accountOpen)).status === 200);
const joined = await hit([id, "join"], { chart: B, name: "阿霖" });
ok("B 加入成功，拿到自己的凭证", joined.status === 200 && joined.json.token && joined.json.token !== token);
ok("第二个人不能再加入", (await hit([id, "join"], { chart: B, name: "别人" })).status === 409);
ok("加入后链接信息显示已有人填", (await hit([id])).json.joined === true);

const ra = await hit([id, "result"], { token }), rb = await hit([id, "result"], { token: joined.json.token });
ok("A 看到 A 和 B 的命盘，身份是 a", ra.json.who === "a" && ra.json.a.name === "小林" && ra.json.b.name === "阿霖" && ra.json.b.chart.pillars.day.gan === "癸");
ok("B 看到同样的结果，身份是 b", rb.json.who === "b" && rb.json.a.chart.pillars.day.gan === "戊");
ok("结果里没有生日、出生地这类字段", !/birth(Date|Place)|city|lon/.test(JSON.stringify(ra.json)));

ok("B 的凭证不能删除", (await hit([id, "delete"], { token: joined.json.token })).status === 404);
ok("A 能删除", (await hit([id, "delete"], { token })).json.ok === true);
ok("删除后两边都看不到", (await hit([id])).status === 404 && (await hit([id, "result"], { token: joined.json.token })).status === 404);

const old = await hit([], { relation: "friend", name: "旧的", chart: A });
await DB.prepare("UPDATE pair_invites SET expires_at = ? WHERE id = ?").bind(new Date(Date.now() - 1000).toISOString(), old.json.id).run();
ok("过期的邀请当没有", (await hit([old.json.id])).status === 404 && (await hit([old.json.id, "result"], { token: old.json.token })).status === 404);

const odd = await hit([], { relation: "friend", name: "  <b>很长很长很长很长很长的名字</b>\n", chart: A });
const oddInfo = await hit([odd.json.id]);
ok("称呼去掉尖括号、换行，最长 10 个字", !/[<>\n]/.test(oddInfo.json.name) && oddInfo.json.name.length <= 10);
ok("没填称呼用默认", (await hit([(await hit([], { relation: "friend", chart: A })).json.id])).json.name === "你的朋友");
const moons = await hit([], { relation: "friend", name: "🌙".repeat(12), chart: A });
ok("称呼按字符截到 10 个，表情不会被截成半个", (await hit([moons.json.id])).json.name === "🌙".repeat(10));
const extra = await hit([], { relation: "friend", name: "多", chart: { ...A, birthDate: "1990-02-03", city: "上海", lon: 121.5 } });
const extraJoin = await hit([extra.json.id, "join"], { chart: { ...B, birthPlace: "北京" }, name: "带" });
const extraResult = await hit([extra.json.id, "result"], { token: extra.json.token });
ok("命盘里多带的生日、出生地不存，结果里也没有", extraJoin.status === 200 && extraResult.status === 200 && !/birthDate|birthPlace|city|lon|上海|北京/.test(JSON.stringify(extraResult.json)));


{
  const full = async (path, body, env) => hit(path, body, env);
  const m = await hit([], { relation: "lover", name: "付", chart: A });
  const j = await hit([m.json.id, "join"], { chart: B, name: "乙" });
  ok("开放登录后，没登录看不了详细合盘（邀请）", (await full([m.json.id, "full"], { token: m.json.token }, accountOpen)).status === 402);
  const okFull = await full([m.json.id, "full"], { token: m.json.token }, localPreviewNoLogin);
  ok("本机预览能看，并带近期三周和神煞这一节", okFull.status === 200 && okFull.json.detail.weeks.length === 3 && okFull.json.detail.sections.some((x) => x.key === "sha"));
  const byB = await full([m.json.id, "full"], { token: j.json.token }, localPreviewNoLogin);
  const asA = await full(["full"], { relation: "lover", a: A, b: B }, localPreviewNoLogin), asB = await full(["full"], { relation: "lover", a: B, b: A }, localPreviewNoLogin);
  ok("发起的人看详细合盘：你是 A", JSON.stringify(okFull.json.detail) === JSON.stringify(asA.json.detail));
  ok("加入的人看详细合盘：你是 B，不会反过来", JSON.stringify(byB.json.detail) === JSON.stringify(asB.json.detail) && JSON.stringify(asA.json.detail) !== JSON.stringify(asB.json.detail));
  ok("凭证不对，详细合盘 404", (await full([m.json.id, "full"], { token: "x".repeat(32) }, localPreviewNoLogin)).status === 404);
  ok("开放登录后，没登录看不了详细合盘（本机填的两个人）", (await full(["full"], { relation: "friend", a: A, b: B }, accountOpen)).status === 402);
  ok("本机填的两个人，本机预览能看", (await full(["full"], { relation: "friend", a: A, b: B }, localPreviewNoLogin)).json.detail.overview.length === 6);
  ok("格式不对被拒", (await full(["full"], { relation: "friend", a: A }, localPreviewNoLogin)).status === 400);
  const weeks = await hit(["weeks"], { relation: "lover", a: A, b: B }, localPreviewNoLogin);
  ok("近期关系单独接口能看三周，每天都有", weeks.status === 200 && weeks.json.weeks.length === 3 && weeks.json.weeks[0].days.length === 7 && !weeks.json.detail);
  ok("近期关系线上还没开放", (await hit(["weeks"], { relation: "lover", a: A, b: B }, accountOpen)).status === 402);
  const peek = await full(["full"], { relation: "lover", a: A, b: B, peek: true }, accountOpen);
  ok("没登录也能看到合盘遮挡开头，看不到长文", peek.status === 200 && peek.json.peek === true && peek.json.detail.lines?.length >= 1 && peek.json.detail.lines.length <= 5 && !peek.json.detail.sections && !peek.json.detail.roles && !peek.json.detail.weeks);
  const invitePeek = await full([m.json.id, "full"], { token: m.json.token, relation: "lover", peek: true }, accountOpen);
  ok("邀请里没登录也能看到开头，看不到长文", invitePeek.status === 200 && invitePeek.json.peek === true && invitePeek.json.detail.lines?.length >= 1 && !invitePeek.json.detail.sections);
  const weekPeek = await hit(["weeks"], { relation: "lover", a: A, b: B, peek: true }, accountOpen);
  ok("没开通也能看到近期关系的开头，看不到每一天", weekPeek.status === 200 && weekPeek.json.peek === true && weekPeek.json.weeks.length === 3 && weekPeek.json.weeks[0].read && !weekPeek.json.weeks[0].days && !weekPeek.json.weeks[0].do);
}

{
  const C = chart({ gan: "甲", zhi: "子" }, "男"), D = chart({ gan: "庚", zhi: "午" }, "女");
  const peekFirst = await hit(["full"], { relation: "work", a: C, b: D, peek: true });
  ok("只看遮挡开头，不定关系", peekFirst.json.relation === "work");
  const first = await hit(["full"], { relation: "family", a: C, b: D });
  ok("第一次看详细解读，按选的关系定下来", first.status === 200 && first.json.relation === "family");
  const other = await hit(["full"], { relation: "lover", a: C, b: D });
  ok("定下来以后换关系不认，内容不变", other.json.relation === "family" && JSON.stringify(other.json.detail) === JSON.stringify(first.json.detail));
  ok("两个人对调过来也是同一对", (await hit(["full"], { relation: "work", a: D, b: C })).json.relation === "family");
  ok("定下来以后遮挡开头也按这个关系", (await hit(["full"], { relation: "lover", a: C, b: D, peek: true })).json.relation === "family");
  ok("近期关系也按定下来的关系", (await hit(["weeks"], { relation: "lover", a: C, b: D })).json.relation === "family");
  const inv = await hit([], { relation: "lover", chart: C });
  const joined = await hit([inv.json.id, "join"], { chart: D });
  ok("同一对人走邀请选的是伴侣，结果里仍按定下来的家人", (await hit([inv.json.id, "result"], { token: inv.json.token })).json.relation === "family");
  ok("邀请里请求带别的关系也不认", (await hit([inv.json.id, "full"], { token: joined.json.token, relation: "work" })).json.relation === "family");
}

await done(mf);
