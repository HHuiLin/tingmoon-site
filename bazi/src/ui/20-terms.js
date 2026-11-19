// ---------------------------------------------------------------------------
// 术语词典 + 术语按钮
// ---------------------------------------------------------------------------
// 注意：模板里一律写 className，不写 class。Popover 这类组件开关时会改子元素的 className，
// 写成 class 会在关闭后被清空，按钮退回浏览器默认样式
function Term({ t, children, className }) {
  return html`<${Popover} trigger="click" arrow=${false} rootClassName="term-popover" title=${t} content=${html`<div className="term-pop">${TERMS[t]}</div>`}>
    <button type="button" className=${"term" + (className ? " " + className : "")}>${children || t}</button>
  <//>`;
}

// 对比表里的小标记：点开看这一对具体是什么关系，再加一句这种关系的通用解释
function Tip({ title, text, children, className }) {
  return html`<${Popover} trigger="click" arrow=${false} rootClassName="term-popover" title=${title} content=${html`<div className="term-pop">${text}</div>`}>
    <button type="button" className=${className}>${children}</button>
  <//>`;
}
// 一段话里出现的术语（词典里两个字以上的），每个词第一次出现时变成可以点开的解释
let TERM_RE = null;
function Rich({ s }) {
  TERM_RE = TERM_RE || new RegExp("(" + Object.keys(TERMS).filter((k) => k.length >= 2).sort((a, b) => b.length - a.length).join("|") + ")", "g");
  const seen = new Set();
  return html`<${React.Fragment}>${String(s).split(TERM_RE).map((part, i) => (i % 2 && !seen.has(part) && seen.add(part) ? html`<${Term} key=${i} t=${part} />` : part))}<//>`;
}

// 手风琴：点整行展开 / 收起，高度顺滑地展开，箭头跟着转；展开后点里面的内容也会收起（里面的术语、链接、按钮照常点）
// learn：末尾加一行“想系统学”，去百科的七天（#baike）。只放在报告里讲“怎么算”的几处
// 按钮和展开的内容用 aria-controls / aria-labelledby 连起来：读屏和代理点开前就知道它管哪一块，点开后能按名字找到这块内容。
// 样子是浅墨色小字（朱色只留给标题），可点的范围是整行，手机上不用瞄。
function Basis({ children, label = "看依据", learn }) {
  const [open, setOpen] = useState(false);
  const id = React.useId();
  const shut = (e) => { if (!e.target.closest("button, a, input, .term")) setOpen(false); };
  return html`<div className=${"basis acc" + (open ? " on" : "")}>
    <button type="button" className="acc-head" id=${id + "h"} aria-expanded=${open} aria-controls=${id + "p"} onClick=${() => setOpen(!open)}><span>${label}</span><i className="basis-chev" aria-hidden="true" /></button>
    <div className="acc-panel" id=${id + "p"} role="region" aria-labelledby=${id + "h"}><div className="acc-in"><div className="acc-box" onClick=${shut}>${children}${learn && html`<p className="basis-learn"><a href="#baike">想系统学</a></p>`}</div></div></div>
  </div>`;
}
// 同一大节里各小节的依据合成一处（原来每个主题、每一节各挂一个“看依据”）。
// parts：[[小节名, 依据文字], …]。每段前面写小节名，读的人、读屏和代理都分得清哪句是哪一节的依据。
function BasisAll({ parts }) {
  const list = (parts || []).filter(([, text]) => text);
  if (!list.length) return null;
  return html`<${Basis} label="依据">${list.map(([title, text], i) => html`<p className="basis-part" key=${i}><b>${title}</b>：${text}</p>`)}<//>`;
}

const El = ({ e }) => html`<span className=${"el e-" + e}>${e}</span>`;
// 正文里出现的天干、地支，每个字按它的五行上色，其余字原样
const Gz = ({ s }) => [...s].map((ch, i) => GAN.includes(ch) ? html`<span key=${i} className=${"gzt e-" + ganEl(ch)}>${ch}</span>`
  : ZHI.includes(ch) ? html`<span key=${i} className=${"gzt e-" + zhiEl(ch)}>${ch}</span>` : ch);

