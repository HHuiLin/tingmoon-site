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
function Basis({ children, label = "看依据", learn }) {
  const [open, setOpen] = useState(false);
  const shut = (e) => { if (!e.target.closest("button, a, input, .term")) setOpen(false); };
  return html`<div className=${"basis acc" + (open ? " on" : "")}>
    <button type="button" className="acc-head" aria-expanded=${open} onClick=${() => setOpen(!open)}><span>${label}</span><i className="basis-chev" aria-hidden="true" /></button>
    <div className="acc-panel"><div className="acc-in"><div className="acc-box" onClick=${shut}>${children}${learn && html`<p className="basis-learn"><a href="#baike">想系统学</a></p>`}</div></div></div>
  </div>`;
}

const El = ({ e }) => html`<span className=${"el e-" + e}>${e}</span>`;
// 正文里出现的天干、地支，每个字按它的五行上色，其余字原样
const Gz = ({ s }) => [...s].map((ch, i) => GAN.includes(ch) ? html`<span key=${i} className=${"gzt e-" + ganEl(ch)}>${ch}</span>`
  : ZHI.includes(ch) ? html`<span key=${i} className=${"gzt e-" + zhiEl(ch)}>${ch}</span>` : ch);

