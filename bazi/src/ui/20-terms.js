function Term({ t, children, className }) {
  return html`<${Pop} title=${t} content=${html`<div className="term-pop">${TERMS[t]}</div>`}>
    <button type="button" className=${"term" + (className ? " " + className : "")}>${children || t}</button>
  <//>`;
}

function Tip({ title, text, children, className }) {
  return html`<${Pop} title=${title} content=${html`<div className="term-pop">${text}</div>`}>
    <button type="button" className=${className}>${children}</button>
  <//>`;
}
let TERM_RE = null;
function Rich({ s }) {
  TERM_RE = TERM_RE || new RegExp("(" + Object.keys(TERMS).filter((k) => k.length >= 2).sort((a, b) => b.length - a.length).join("|") + ")", "g");
  const seen = new Set();
  return html`<${React.Fragment}>${String(s).split(TERM_RE).map((part, i) => (i % 2 && !seen.has(part) && seen.add(part) ? html`<${Term} key=${i} t=${part} />` : part))}<//>`;
}

function Basis({ children, label = "看依据", learn }) {
  const [open, setOpen] = useState(false);
  const shut = (e) => { if (!e.target.closest("button, a, input, .term")) setOpen(false); };
  return html`<${Fold} className="acc basis" head=${html`<span>${label}</span>`} on=${open} onToggle=${() => setOpen(!open)}>
    <div className="acc-box" onClick=${shut}>${children}${learn && html`<p className="basis-learn"><a href="#baike">想系统学</a></p>`}</div>
  <//>`;
}
function BasisAll({ parts }) {
  const list = (parts || []).filter(([, text]) => text);
  if (!list.length) return null;
  return html`<${Basis} label="依据">${list.map(([title, text], i) => html`<p className="basis-part" key=${i}><b>${title}</b>：${text}</p>`)}<//>`;
}

const El = ({ e }) => html`<span className=${"el e-" + e}>${e}</span>`;
const Gz = ({ s }) => [...s].map((ch, i) => GAN.includes(ch) ? html`<span key=${i} className=${"gzt e-" + ganEl(ch)}>${ch}</span>`
  : ZHI.includes(ch) ? html`<span key=${i} className=${"gzt e-" + zhiEl(ch)}>${ch}</span>` : ch);

