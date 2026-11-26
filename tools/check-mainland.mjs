import { spawnSync } from "node:child_process";

const HOSTS = ["linyii.xin", "www.linyii.xin", "bazi.linyii.xin", "id.linyii.xin"];
const MAINLAND_DNS = { "114": "114.114.114.114", "阿里": "223.5.5.5", "腾讯": "119.29.29.29" };
const TRIES = 3;
const LIMIT_SECS = 6;

const iface = process.argv.find((a) => a.startsWith("--interface="))?.split("=")[1] || "en0";
const sh = (cmd, args) => (spawnSync(cmd, args, { encoding: "utf8" }).stdout || "").trim();

const localIp = sh("ipconfig", ["getifaddr", iface]);
if (!localIp) {
  console.error(`网卡 ${iface} 没有地址。用 --interface=网卡名 指定连着内地网络的那块网卡（ifconfig 能看到）。`);
  process.exit(2);
}

const resolved = new Map();
for (const host of HOSTS) {
  for (const [name, server] of Object.entries(MAINLAND_DNS)) {
    const ips = sh("dig", ["+short", "+time=3", "+tries=1", "-b", localIp, `@${server}`, host, "A"]).split("\n").filter((l) => /^\d+\.\d+\.\d+\.\d+$/.test(l));
    if (!ips.length) console.log(`解析不到  ${host}（${name} DNS）`);
    for (const ip of ips) {
      const seen = resolved.get(`${host} ${ip}`) || { host, ip, dns: new Set() };
      seen.dns.add(name);
      resolved.set(`${host} ${ip}`, seen);
    }
  }
}

const probe = (host, ip) => {
  const out = sh("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code} %{time_total}", "--interface", iface, "--noproxy", "*", "--max-time", String(LIMIT_SECS), "--resolve", `${host}:443:${ip}`, `https://${host}/`]);
  const [code, secs] = out.split(" ");
  return { ok: /^[1-5]\d\d$/.test(code), code, secs: Number(secs) };
};

const bad = [];
console.log(`从 ${iface}（${localIp}）直连，不走代理，每个地址试 ${TRIES} 次\n`);
for (const { host, ip, dns } of [...resolved.values()].sort((a, b) => a.host.localeCompare(b.host) || a.ip.localeCompare(b.ip))) {
  const runs = Array.from({ length: TRIES }, () => probe(host, ip));
  const good = runs.filter((r) => r.ok);
  const avg = good.length ? (good.reduce((s, r) => s + r.secs, 0) / good.length).toFixed(2) + " 秒" : "—";
  const line = `${good.length === TRIES ? "能通" : "不通"}  ${host.padEnd(16)} ${ip.padEnd(16)} ${good.length}/${TRIES}  ${avg}  ${good[0]?.code || ""}  ${[...dns].join("、")} DNS`;
  console.log(line);
  if (good.length < TRIES) bad.push({ host, ip });
}

if (bad.length) {
  console.log(`\n${bad.length} 个地址从内地连不通：${[...new Set(bad.map((b) => b.ip))].join("、")}`);
  console.log("改法：到阿里云云解析，把这台主机“默认”线路里不通的 A 记录换成能通的 ESA 地址（163.181.78.x），再跑一次本命令。");
  process.exit(1);
}
console.log(`\n${resolved.size} 个“主机 + 地址”都能连通`);
