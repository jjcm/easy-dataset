/**
 * 静态启动壳（服务端组件）：应用是纯客户端渲染的，真实内容要等 JS 下载并水合后
 * 才会出现（ThemeRegistry 在挂载前渲染 null）。这里用纯 HTML+CSS 先画出导航栏
 * 和首页英雄区，让首屏（含 LCP 文本）不必等待应用包；应用挂载后由
 * ThemeRegistry 在同一帧移除本壳。非首页路由只显示导航栏部分。
 */
const HERO_TEXTS = {
  en: {
    subtitle: 'A powerful tool for creating fine-tuning datasets for Large Language Models',
    create: 'Create Project',
    search: 'Search Public Datasets'
  },
  'zh-CN': {
    subtitle: '一个强大的大型语言模型微调数据集创建工具',
    create: '创建项目',
    search: '搜索公开数据集'
  },
  tr: {
    subtitle: 'Büyük Dil Modelleri için ince ayar veri setleri oluşturmak için güçlü bir araç',
    create: 'Proje Oluştur',
    search: 'Açık Veri Setlerinde Ara'
  },
  'pt-BR': {
    subtitle: 'Uma poderosa ferramenta de criação de conjunto de dados para ajuste fino de grandes modelos de linguagem',
    create: 'Criar Projeto',
    search: 'Pesquisar Conjunto de Dados Público'
  },
  it: {
    subtitle: 'Un potente strumento per creare Dataset di fine-tuning per Large Language Models (LLM)',
    create: 'Crea Progetto',
    search: 'Cerca Dataset Pubblici'
  }
};

const SHELL_SCRIPT = `(function(){try{
if(location.pathname!=='/'){var h=document.getElementById('bs-hero');if(h)h.style.display='none';return;}
var l=localStorage.getItem('i18nextLng')||navigator.language||'en';
l=String(l);if(/^zh/i.test(l))l='zh-CN';else if(/^tr/i.test(l))l='tr';else if(/^pt/i.test(l))l='pt-BR';else if(/^it/i.test(l))l='it';else l='en';
var t=${JSON.stringify(HERO_TEXTS)}[l];if(!t)return;
var s=document.getElementById('bs-subtitle');if(s)s.textContent=t.subtitle;
var c=document.getElementById('bs-create');if(c)c.lastChild.textContent=t.create;
var q=document.getElementById('bs-search');if(q)q.lastChild.textContent=t.search;
}catch(e){}})();`;

const SHELL_CSS = `
#boot-shell{font-family:"Inter","HarmonyOS Sans","PingFang SC",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}
#boot-shell .bs-nav{height:65px;background:#2A5CAA;border-bottom:1px solid rgba(0,0,0,0.12);display:flex;align-items:center;padding:0 16px;gap:12px}
#boot-shell .bs-nav img{width:28px;height:28px}
#boot-shell .bs-nav span{color:#fff;font-size:1.25rem;font-weight:600;letter-spacing:-0.5px}
#boot-shell .bs-hero{background:linear-gradient(135deg,rgba(42,92,170,0.08) 0%,rgba(139,92,246,0.08) 100%);padding:88px 16px}
#boot-shell .bs-inner{max-width:800px;margin:0 auto;text-align:center}
#boot-shell h1{font-size:1.25rem;line-height:1.4;font-weight:700;letter-spacing:-1px;margin-bottom:24px;background:linear-gradient(90deg,#2A5CAA 0%,#8B5CF6 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
#boot-shell p{font-size:1rem;line-height:1.8;font-weight:400;color:#6B7280;opacity:0.9;max-width:650px;margin:0 auto 32px}
#boot-shell .bs-actions{margin-top:48px;display:flex;flex-direction:column;justify-content:center;gap:16px}
#boot-shell .bs-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 32px;border-radius:12px;border:0;background:linear-gradient(90deg,#2A5CAA 0%,#8B5CF6 100%);color:#fff;font:inherit;font-size:0.9375rem;font-weight:600;line-height:1.75;cursor:pointer;text-decoration:none}
#boot-shell .bs-btn svg{width:22px;height:22px;fill:currentColor}
@media (min-width:600px){
#boot-shell h1{font-size:2rem;line-height:1.2}
#boot-shell .bs-actions{flex-direction:row;gap:24px}
}
@media (min-width:900px){
#boot-shell .bs-hero{padding:144px 24px}
#boot-shell p{font-size:1.2rem}
}
@media (prefers-color-scheme:dark){
#boot-shell .bs-nav{background:#1E1E1E;border-bottom-color:rgba(255,255,255,0.12)}
#boot-shell .bs-hero{background:linear-gradient(135deg,rgba(42,92,170,0.25) 0%,rgba(139,92,246,0.25) 100%)}
#boot-shell p{color:#9CA3AF}
}`;

export default function BootShell() {
  return (
    <div id="boot-shell">
      <style dangerouslySetInnerHTML={{ __html: SHELL_CSS }} />
      <div className="bs-nav">
        <img src="/imgs/logo.svg" alt="Easy Dataset Logo" />
        <span>Easy DataSet</span>
      </div>
      <div className="bs-hero" id="bs-hero">
        <div className="bs-inner">
          <h1>Easy Dataset</h1>
          <p id="bs-subtitle">{HERO_TEXTS.en.subtitle}</p>
          <div className="bs-actions">
            <span className="bs-btn" id="bs-create">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2C6.49 2 2 6.49 2 12s4.49 10 10 10 10-4.49 10-10S17.51 2 12 2m5 11h-4v4h-2v-4H7v-2h4V7h2v4h4z" />
              </svg>
              {HERO_TEXTS.en.create}
            </span>
            <a className="bs-btn" id="bs-search" href="/dataset-square">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14" />
              </svg>
              {HERO_TEXTS.en.search}
            </a>
          </div>
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: SHELL_SCRIPT }} />
    </div>
  );
}
