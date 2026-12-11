import { company } from "@/lib/company";
import { APP_COLORS } from "@/theme/app";

/**
 * App opening screen (approved mockup: design/mockups/loading-lion.html, "Replay App Opening").
 * Server-rendered as the first thing in <body> with its own inline styles, so the phone shows the navy
 * screen and the lion right away (never a blank white screen while fonts and sign-in load).
 * The lion fills with gold, the crown lands, then the screen fades once the page has loaded.
 * Shows once per app session; a CSS fallback hides it after a few seconds even if scripts fail.
 */
export function LaunchSplash() {
  const words = company().name.trim().split(/\s+/);
  const first = (words[0] ?? "").toUpperCase(), rest = words.slice(1).join(" ").toUpperCase();
  const tagline = company().tagline;
  const css = `
#sl-splash{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;align-content:center;gap:18px;padding:24px;
  background:${APP_COLORS.navy};background:radial-gradient(120% 80% at 50% 40%,color-mix(in srgb,var(--sl-navy) 88%,var(--sl-champagne)) 0%,var(--sl-navy) 60%);
  transition:opacity .5s,transform .5s;animation:slsp-fallback .5s ease 6s forwards}
#sl-splash.gone{opacity:0;transform:scale(1.06);pointer-events:none}
#sl-splash.off{display:none}
html.sl-splash-seen #sl-splash{display:none}
#sl-splash .lion{--p:0;--gold:linear-gradient(180deg,var(--sl-champagne) 0%,var(--sl-yellow-ink) 35%,var(--sl-yellow) 100%);
  position:relative;width:min(150px,40vw);aspect-ratio:320/332}
#sl-splash .lion>i{position:absolute;inset:0;-webkit-mask:url(/brand/lion-body.png) center/contain no-repeat;mask:url(/brand/lion-body.png) center/contain no-repeat}
#sl-splash .l-base{background:color-mix(in srgb,var(--sl-champagne) 18%,transparent)}
#sl-splash .l-fill{background:var(--gold);clip-path:inset(calc(100% - var(--p) * 78%) 0 0 0);transition:clip-path 1.1s cubic-bezier(.5,0,.3,1)}
#sl-splash .l-crown{-webkit-mask-image:url(/brand/lion-crown.png)!important;mask-image:url(/brand/lion-crown.png)!important;background:color-mix(in srgb,var(--sl-champagne) 18%,transparent);transform-origin:73% 22%}
#sl-splash .lion.go{--p:1}
#sl-splash .lion.crowned .l-crown{background:var(--gold);animation:slsp-crown .6s cubic-bezier(.3,1.6,.5,1)}
#sl-splash .word{font:700 30px var(--sl-font-display);letter-spacing:.32em;margin-right:-.32em;color:var(--sl-champagne);text-align:center}
#sl-splash .word span{display:inline-block;opacity:0;transform:translateY(8px);animation:slsp-in .5s ease forwards}
#sl-splash .subw{font:600 12px var(--sl-font-display);letter-spacing:.5em;margin:-10px -.5em 0 0;color:var(--sl-yellow-ink);opacity:0;animation:slsp-in .6s ease 1.9s forwards}
#sl-splash .tag{font:500 12px var(--sl-font-mono);letter-spacing:.14em;text-transform:uppercase;color:color-mix(in srgb,var(--sl-champagne) 65%,transparent);opacity:0;animation:slsp-in .6s ease 2.2s forwards;text-align:center}
@keyframes slsp-in{to{opacity:1;transform:none}}
@keyframes slsp-crown{0%{transform:translateY(-30%) scale(.7);opacity:0}100%{transform:none;opacity:1}}
@keyframes slsp-fallback{to{opacity:0;visibility:hidden}}
@media (prefers-reduced-motion:reduce){#sl-splash .l-fill{transition:none}#sl-splash .word span,#sl-splash .subw,#sl-splash .tag{animation-duration:.01s;animation-delay:0s}}`;
  // Once per app session. Only classes change (no node removal), so React's copy of the page stays in step. Fill now, crown at 1.15s, fade when the page has loaded (but not before the crown), 5s at most, and at least 3s so the name shows.
  const js = `(function(){var d=document,h=d.documentElement,s=d.getElementById('sl-splash');if(!s)return;
try{if(sessionStorage.getItem('sl-splash')){h.classList.add('sl-splash-seen');return}sessionStorage.setItem('sl-splash','1')}catch(e){}
var l=s.querySelector('.lion'),t0=Date.now(),done=false,loaded=false,crowned=false;
requestAnimationFrame(function(){requestAnimationFrame(function(){l.classList.add('go')})});
function hide(){if(done)return;done=true;s.classList.add('gone');setTimeout(function(){s.classList.add('off')},600)}
function check(){if(loaded&&crowned)setTimeout(hide,Math.max(0,3000-(Date.now()-t0)))}
setTimeout(function(){l.classList.add('crowned');crowned=true;check()},1150);
if(d.readyState==='complete')loaded=true;else addEventListener('load',function(){loaded=true;check()});
setTimeout(hide,5000)})();`;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div id="sl-splash" aria-hidden="true" suppressHydrationWarning>
        <div className="lion" suppressHydrationWarning><i className="l-base" /><i className="l-fill" /><i className="l-crown" /></div>
        <div className="word">{[...first].map((ch, i) => <span key={i} style={{ animationDelay: `${1.35 + i * 0.08}s` }}>{ch}</span>)}</div>
        {rest && <div className="subw">{rest}</div>}
        {tagline && <div className="tag">{tagline}</div>}
      </div>
      <script dangerouslySetInnerHTML={{ __html: js }} />
    </>
  );
}
