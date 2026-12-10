import { ok, done, testDb, root, codes, clearCodes } from "./test-kit.mjs";
import { onRequest as account } from "../functions/api/account/[action].js";
import { onRequest as shelf } from "../functions/api/shelf/[action].js";
import { screen } from "../server/shelf-guard.js";
import { BOOKS } from "../server/shelf-books.js";

const { mf, DB } = await testDb();
const env = { DB, ACCOUNT_OPEN: "1", MAIL_DEV: "1", ADMIN_TOKEN: "test-admin", SHELF_OWNER_EMAIL: "owner@example.test" };

const BASE = "http://localhost:8799";

const acct = async (action, body) => {
  const r = await account({ request: new Request(`${BASE}/api/account/${action}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }), env, params: { action } });
  return { status: r.status, cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
const signup = async (email) => {
  clearCodes();
  await acct("send-code", { email, purpose: "register" });
  const r = await acct("register", { email, code: codes[0], password: "test-pass-1234", agree: true });
  return r.cookie;
};
const post = async (action, body, cookie, e = env, headers = {}) => {
  const r = await shelf({ request: new Request(`${BASE}/api/shelf/${action}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", ...headers, ...(cookie ? { cookie } : {}) } }), env: e, params: { action } });
  return { status: r.status, json: await r.json() };
};
const get = async (book, cookie, extra = "") => {
  const r = await shelf({ request: new Request(`${BASE}/api/shelf/list?book=${book}${extra}`, { headers: cookie ? { cookie } : {} }), env, params: { action: "list" } });
  return { status: r.status, json: await r.json() };
};
const ADMIN = { authorization: "Bearer test-admin" };

ok("机器把关：太短被退回", screen("note", "好", env).verdict === "reject");
ok("太长被退回", screen("note", "字".repeat(141), env).verdict === "reject");
ok("刷屏被退回", screen("note", "哈哈哈哈哈哈哈哈哈", env).verdict === "reject");
ok("留联系方式进待看", screen("note", "写得真好，加我微信聊聊", env).verdict === "hold");
ok("带网址进待看", screen("note", "推荐看 http://a.example/x 这个", env).verdict === "hold");
ok("长数字串进待看", screen("comment", "打这个电话 13800138000 就行", env).verdict === "hold");
ok("广告词进待看", screen("comment", "兼职日赚三百，感兴趣的看简介", env).verdict === "hold");
ok("自己加的敏感词也生效", screen("note", "这一句含有特别词语", { SHELF_BAD_WORDS: "特别词语" }).verdict === "hold");
ok("正常的一句直接过", screen("note", "读到后半本才明白，前面越琐碎的甜，后面越疼。", env).verdict === "ok");
ok("昵称带联系方式被退回", screen("nick", "加我微信", env).verdict === "reject");
ok("中文标点原样留下", screen("comment", "读完了，你呢？（第三章）：好看；", env).text === "读完了，你呢？（第三章）：好看；");
ok("全角字母写的联系方式也进待看", screen("comment", "有事找我 ｗｅｃｈａｔ 聊", env).verdict === "hold");
ok("全角空格、零宽字符被清掉", screen("note", "读​完　之后想了很久", env).text === "读完 之后想了很久");

const empty = await get("fusheng");
ok("不登录也能读，现在是空的", empty.status === 200 && empty.json.notes.length === 0 && empty.json.me === null);
ok("书号乱写被拒", (await get("../x")).status === 400);

const a = await signup("a@example.test"), b = await signup("b@example.test"), c = await signup("c@example.test"), d = await signup("d@example.test"), owner = await signup("owner@example.test");
ok("没登录不能写", (await post("note", { book: "fusheng", body: "读后感写在这里" })).status === 401);
ok("没点“我读过”不能写读后感", (await post("note", { book: "fusheng", body: "读后感写在这里" }, a)).status === 403);
ok("点“我读过”", (await post("read", { book: "fusheng" }, a)).json.read === true);
ok("太短写不进去", (await post("note", { book: "fusheng", body: "好" }, a)).status === 400);
const n1 = await post("note", { book: "fusheng", body: "前半本越是琐碎的甜，后半本越让人心疼。" }, a);
ok("读后感上架", n1.status === 200 && n1.json.review === false);
ok("同一本只能写一条", (await post("note", { book: "fusheng", body: "我换一句话再写一次试试" }, a)).status === 409);
ok("别人抄一样的被拒", (await post("read", { book: "fusheng" }, b), (await post("note", { book: "fusheng", body: "前半本越是琐碎的甜，后半本越让人心疼。" }, b)).status === 409));
ok("取消“我读过”要先删读后感", (await post("read", { book: "fusheng", on: false }, a)).status === 409);

const nb = await post("note", { book: "fusheng", body: "写得好，欢迎加我微信一起聊" }, b);
ok("留联系方式的进待看", nb.status === 200 && nb.json.review === true);
ok("别人看不到待看的", (await get("fusheng", c)).json.notes.every((n) => n.id !== nb.json.id));
const mineB = (await get("fusheng", b)).json.notes.find((n) => n.id === nb.json.id);
ok("自己看得到“审核中”", mineB?.review === true && mineB.mine === true);
ok("后台能看到待看", (await post("admin-queue", {}, null, env, ADMIN)).json.items.some((i) => i.id === nb.json.id));
ok("后台口令不对不能看", (await post("admin-queue", {}, null, env, { authorization: "Bearer nope" })).status === 403);
{
  const split = { ...env, SHELF_ADMIN_TOKEN: "shelf-only" };
  const grant = await account({ request: new Request(`${BASE}/api/account/grant`, { method: "POST", body: JSON.stringify({ orderId: "TM0000" }), headers: { "content-type": "application/json", authorization: "Bearer shelf-only" } }), env: split, params: { action: "grant" } });
  ok("设了书房口令后，书房口令能进书房后台", (await post("admin-queue", {}, null, split, { authorization: "Bearer shelf-only" })).status === 200);
  ok("设了书房口令后，开通口令进不了书房后台", (await post("admin-queue", {}, null, split, ADMIN)).status === 403);
  ok("书房口令开不了订单", grant.status === 403);
}
ok("后台通过", (await post("admin-set", { target: "n:" + nb.json.id, status: "ok" }, null, env, ADMIN)).status === 200);
ok("通过后别人看得到", (await get("fusheng", c)).json.notes.some((n) => n.id === nb.json.id));

await post("read", { book: "fusheng" }, c);
const like = await post("like", { target: "n:" + n1.json.id }, b);
ok("点同感 +1", like.json.liked === true && like.json.likes === 1);
ok("再点取消", (await post("like", { target: "n:" + n1.json.id }, b)).json.likes === 0);
await post("like", { target: "n:" + n1.json.id }, b); await post("like", { target: "n:" + n1.json.id }, c);
ok("不能给自己点", (await post("like", { target: "n:" + n1.json.id }, a)).status === 400);
const ranked = (await get("fusheng", d)).json.notes;
ok("同感多的排前面", ranked[0].id === n1.json.id && ranked[0].likes === 2);
ok("liked 只对自己标亮", (await get("fusheng", b)).json.notes.find((n) => n.id === n1.json.id).liked === true && ranked[0].liked === false);

ok("不能举报自己", (await post("report", { target: "n:" + n1.json.id }, a)).status === 400);
await post("report", { target: "n:" + n1.json.id }, b); await post("report", { target: "n:" + n1.json.id }, b);
ok("同一个人举报两次只算一次", (await get("fusheng", d)).json.notes.some((n) => n.id === n1.json.id));
await post("report", { target: "n:" + n1.json.id }, c);
const fold = await post("report", { target: "n:" + n1.json.id }, d);
ok("满 3 个不同的人，自动折叠", fold.json.hidden === true && !(await get("fusheng", d)).json.notes.some((n) => n.id === n1.json.id));
ok("后台再通过能恢复，且清掉举报", (await post("admin-set", { target: "n:" + n1.json.id, status: "ok" }, null, env, ADMIN)).status === 200 && (await get("fusheng", d)).json.notes.some((n) => n.id === n1.json.id));

const c1 = await post("comment", { book: "fusheng", body: "布衣菜饭，可乐终身，这句我现在才算懂一半。" }, d);
ok("发讨论不用先读过", c1.status === 200);
const r1 = await post("comment", { book: "fusheng", body: "我也是，懂的那一半是搬家那年。", parent: c1.json.id }, owner);
ok("回复", r1.status === 200);
ok("回复的回复被拒（只一层）", (await post("comment", { book: "fusheng", body: "再回一层试试看", parent: r1.json.id }, a)).status === 404);
ok("回复别的书的被拒", (await post("comment", { book: "taoan", body: "跨书回复试试看", parent: c1.json.id }, a)).status === 404);
const tree = (await get("fusheng", a)).json.comments;
ok("回复挂在顶层下面", tree.length === 1 && tree[0].replies.length === 1 && tree[0].replies[0].author === true);
ok("作者小章只给作者", tree[0].author === false);
await post("like", { target: "c:" + c1.json.id }, a);
const c2 = await post("comment", { book: "fusheng", body: "有人读到坎坷记愁那卷吗？读不下去。" }, b);
ok("最热：同感多的在前", (await get("fusheng", a)).json.comments[0].id === c1.json.id);
ok("最新：新的在前", (await get("fusheng", a, "&sort=new")).json.comments[0].id === c2.json.id);
ok("讨论里留联系方式进待看", (await post("comment", { book: "fusheng", body: "加我微信吧，我发你资料" }, a)).json.review === true);
ok("连发一样的被拒", (await post("comment", { book: "fusheng", body: "有人读到坎坷记愁那卷吗？读不下去。" }, b)).status === 409);

const nget = async (path, cookie) => { const r = await shelf({ request: new Request(`${BASE}/api/shelf/${path}`, { headers: cookie ? { cookie } : {} }), env, params: { action: path } }); return { status: r.status, json: await r.json() }; };
ok("没登录时消息数是 0", (await nget("notice-count")).json.unread === 0);
ok("没登录不能看消息列表", (await nget("notices")).status === 401);
const nd = (await nget("notices", d)).json;
ok("被回复的人收到“回复”消息，带对方昵称和书名", nd.items.some((i) => i.kind === "reply" && i.book === "fusheng" && i.bookName === "浮生六记" && i.from && i.snip.startsWith("我也是")));
ok("同感也有消息（同一条只一行，带人数）", nd.items.some((i) => i.kind === "like" && i.n === 1 && i.target === "c:" + c1.json.id));
ok("消息数就是没看过的条数", (await nget("notice-count", d)).json.unread === nd.unread && nd.unread >= 2);
const na = (await nget("notices", a)).json;
ok("读后感被 2 人同感，消息里是 2", na.items.some((i) => i.kind === "like" && i.n === 2 && i.target === "n:" + n1.json.id));
ok("被折叠有消息", na.items.some((i) => i.kind === "fold" && i.target === "n:" + n1.json.id));
const nbList = (await nget("notices", b)).json;
ok("待看的通过后，作者收到“通过”消息", nbList.items.some((i) => i.kind === "pass" && i.target === "n:" + nb.json.id));
ok("自己回复自己、点自己的不发消息", !(await nget("notices", owner)).json.items.some((i) => i.kind === "reply"));
const oneId = nd.items.find((i) => i.kind === "reply").id;
ok("点开一条，标成已看", (await post("notice-read", { id: oneId }, d)).json.unread === nd.unread - 1);
ok("别人的消息我标不了", (await post("notice-read", { id: oneId }, a)).json.unread === na.unread);
ok("全部已读", (await post("notice-read", { all: true }, d)).json.unread === 0 && (await nget("notice-count", d)).json.unread === 0);
await post("like", { target: "c:" + c1.json.id }, a);
ok("取消同感，同感消息跟着撤掉", !(await nget("notices", d)).json.items.some((i) => i.kind === "like"));
await post("like", { target: "c:" + c1.json.id }, a);
ok("取消后再点同感，数字涨了才重新标成没看过", (await nget("notice-count", d)).json.unread === 1);
ok("机器拿不准的回复先不通知", await (async () => { const before = (await nget("notice-count", d)).json.unread; await post("comment", { book: "fusheng", body: "加我微信聊聊，我发你好书", parent: c1.json.id }, a); return (await nget("notice-count", d)).json.unread === before; })());
ok("书号不在书单里被拒", (await post("read", { book: "no-such-book" }, a)).status === 400);

ok("不能删别人的", (await post("comment-del", { id: c1.json.id }, a)).status === 404);
ok("删顶层，回复一起删", (await post("comment-del", { id: c1.json.id }, d)).status === 200 && !(await get("fusheng", a)).json.comments.some((x) => x.id === c1.json.id));
ok("删自己的读后感", (await post("note-del", { id: n1.json.id }, a)).status === 200 && !(await get("fusheng", d)).json.notes.some((n) => n.id === n1.json.id));
ok("删掉之后能重写", (await post("note", { book: "fusheng", body: "重新写一条自己的话好了。" }, a)).status === 200);

ok("改昵称", (await post("nick", { nick: "晚风集" }, a)).json.nick === "晚风集");
ok("昵称里放联系方式被拒", (await post("nick", { nick: "加我微信" }, a)).status === 400);
ok("新昵称出现在读后感上", (await get("fusheng", d)).json.notes.some((n) => n.nick === "晚风集"));

const uidD = (await DB.prepare("SELECT id FROM users WHERE email = ?").bind("d@example.test").first()).id;
await post("read", { book: "taoan" }, d);
const dc = await post("comment", { book: "fusheng", body: "这条是被封之前发的话。" }, d);
ok("封人之前他的话大家看得到", (await get("fusheng", a)).json.comments.some((x) => x.id === dc.json.id));
ok("封人", (await post("admin-ban", { userId: uidD }, null, env, ADMIN)).status === 200);
ok("被封的不能再发言", (await post("comment", { book: "fusheng", body: "我还能说话吗，试试看。" }, d)).status === 403);
ok("被封的人，之前发的也藏起来", !(await get("fusheng", a)).json.comments.some((x) => x.id === dc.json.id));
ok("不封的人不受影响", (await post("comment", { book: "fusheng", body: "我还能正常说话，对吧。" }, a)).status === 200);

const lim = await signup("limit@example.test");
let last;
for (const [i, bk] of Object.keys(BOOKS).slice(0, 7).entries()) { await post("read", { book: bk }, lim); last = await post("note", { book: bk, body: `这是第${i}本书的读后感，一句话。` }, lim); }
ok("读后感每天最多 5 条", last.status === 429);

{
  const top = await post("comment", { book: "taoan", body: "这一篇写雪夜看湖，读着很安静。" }, a);
  const sub = await post("comment", { book: "taoan", body: "我也很喜欢这一段。", parent: top.json.id }, b);
  ok("后台删顶层讨论连同回复一起清掉", (await post("admin-set", { target: "c:" + top.json.id, status: "gone" }, null, env, ADMIN)).status === 200
    && !(await DB.prepare("SELECT 1 FROM shelf_comments WHERE id = ?").bind(sub.json.id).first()));
}

ok("账号没开放时写不了", (await post("comment", { book: "fusheng", body: "没开放的时候试试看" }, a, { DB })).status === 403);

await done(mf);
