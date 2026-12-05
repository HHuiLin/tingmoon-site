#!/bin/bash
# 内地直连检查：绕开本机代理，走真实网卡 en0
# 用法：bash mainland-check.sh [域名] [每个 IP 试几次]；网卡不是 en0 时前面加 IF=网卡名
# 只测指定节点（比如改 DNS 前先测新 CDN）：前面加 IPS="1.2.3.4 5.6.7.8"
HOST="${1:-bazi.linyii.xin}"
TRIES="${2:-3}"
IF="${IF:-en0}"
SRC4=$(ipconfig getifaddr $IF)
SRC6=$(ifconfig $IF | awk '/inet6 2/ && /autoconf secured/ {print $2; exit}')
DNS_LIST="223.5.5.5 119.29.29.29 114.114.114.114 180.76.76.76 192.168.1.1"

echo "== 本机 =="
echo "IPv4 $SRC4  IPv6 ${SRC6:-无}"
echo "出口：$(curl -s --interface $IF --noproxy '*' -m 5 https://myip.ipip.net 2>/dev/null)"
echo

echo "== 解析 $HOST =="
ALL4=""; ALL6=""
for d in $DNS_LIST; do
  a=$(dig +short +time=4 +tries=3 -b "$SRC4" @"$d" "$HOST" A | grep -E '^[0-9.]+$' | sort | tr '\n' ' ')
  aaaa=$(dig +short +time=4 +tries=3 -b "$SRC4" @"$d" "$HOST" AAAA | grep ':' | sort | tr '\n' ' ')
  https=$(dig +short +time=4 +tries=3 -b "$SRC4" @"$d" "$HOST" TYPE65 | head -1)
  cname=$(dig +short +time=4 +tries=3 -b "$SRC4" @"$d" "$HOST" A | grep -vE '^[0-9.]+$' | tr '\n' ' ')
  printf '%-16s A: %s\n' "$d" "${a:-（无）}"
  [ -n "$cname" ] && printf '%-16s CNAME: %s\n' "" "$cname"
  printf '%-16s AAAA: %s\n' "" "${aaaa:-（无）}"
  [ -n "$https" ] && printf '%-16s HTTPS记录: %s\n' "" "$https"
  ALL4="$ALL4 $a"; ALL6="$ALL6 $aaaa"
done
ALL4=$(echo $ALL4 | tr ' ' '\n' | grep . | sort -u)
[ -n "$IPS" ] && { echo "按 IPS 只测：$IPS"; ALL4=$(echo $IPS | tr ' ' '\n'); ALL6=""; }
ALL6=$(echo $ALL6 | tr ' ' '\n' | grep . | sort -u)
echo

probe() { # $1=ip $2=4|6
  local ip=$1 fam=$2 ok=0 line
  local target=$ip; [ "$fam" = 6 ] && target="[$ip]"
  for i in $(seq 1 "$TRIES"); do
    line=$(curl -s -o /dev/null --interface $IF --noproxy '*' -$fam -m 10 \
      --resolve "$HOST:443:$target" "https://$HOST/" \
      -w '%{http_code} 连接%{time_connect}s 握手%{time_appconnect}s 首字节%{time_starttransfer}s 总%{time_total}s HTTP/%{http_version} 证书校验%{ssl_verify_result}' 2>&1)
    code=$?
    if [ $code -eq 0 ] && [[ "$line" =~ ^[23] ]]; then ok=$((ok+1)); fi
    echo "   第$i次 curl退出码$code  $line"
  done
  echo "  → $ip 成功 $ok/$TRIES"
  [ $ok -lt "$TRIES" ] && BAD="$BAD $ip"
}

BAD=""
echo "== 逐个 IP 直连 https://$HOST/ =="
for ip in $ALL4; do echo "$ip"; probe "$ip" 4; done
if [ -n "$ALL6" ]; then
  if [ -n "$SRC6" ]; then for ip in $ALL6; do echo "$ip"; probe "$ip" 6; done
  else echo "有 AAAA 记录，但本机没有公网 IPv6，测不了"; fi
fi
echo

echo "== 证书 =="
first=$(echo "$ALL4" | head -1)
curl -sv -o /dev/null --interface $IF --noproxy '*' -m 10 --resolve "$HOST:443:$first" "https://$HOST/" 2>&1 \
  | grep -E 'subject:|issuer:|expire date|start date|subjectAltName|SSL connection using'
echo

echo "== 页面返回（用手机 UA）=="
curl -s --interface $IF --noproxy '*' -m 10 -A 'Mozilla/5.0 (Linux; Android 14; 23127PN0CC) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 XiaoMi/MiuiBrowser/18.0' \
  --resolve "$HOST:443:$first" "https://$HOST/" -D - -o /tmp/.mc_body | head -20
echo "正文 $(wc -c < /tmp/.mc_body) 字节，标题：$(grep -o '<title>[^<]*' /tmp/.mc_body | head -1)"
echo
if [ -n "$BAD" ]; then echo "不通的 IP：$BAD"; exit 1; else echo "全部 IP 都通"; fi
