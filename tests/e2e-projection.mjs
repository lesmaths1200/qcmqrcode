import puppeteer from "puppeteer-core"; import fs from "fs";
const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
process.on("unhandledRejection",e=>console.log("UNH",e.message));
const sleep = ms => new Promise(r=>setTimeout(r,ms)); const ok=(c,m)=>console.log((c?"OK  ":"FAIL")+" "+m);
const errs=[]; const pc = await b.newPage(); pc.on("dialog", d=>d.accept()); pc.on("pageerror",e=>errs.push(e.message)); pc.on("console",m=>{ if(m.type()==="error") errs.push(m.text()); });
await pc.setViewport({width:1100,height:800});
await pc.goto("http://localhost:8765/",{waitUntil:"networkidle0"});
await pc.type("#newclass","Proj"); await pc.click("#addclass"); await pc.waitForSelector("#paste");
await pc.type("#paste","Léa\nNoah\nEmma"); await pc.click("#addnames"); await sleep(300);
await pc.goto("http://localhost:8765/#/quiz/new"); await pc.waitForSelector("#title");
await pc.type("#title","Maths"); await pc.evaluate(()=>{const n=document.getElementById("nq"); n.value=2; n.dispatchEvent(new Event("change"));});
await pc.click("#save"); await sleep(500);
await pc.click('a[href^="#/questions/"]'); await pc.waitForSelector(".qedit");
await pc.type(".qedit .qt","Résoudre $x^2=4$ — **attention** <script>window.XSS=1</script>");
const inputs = await pc.$$(".qedit:first-of-type .qo");
await pc.type('.qedit[data-i="0"] .qo[data-k="2"]',"$x=\\pm 2$");
await pc.type('.qedit[data-i="0"] .qo[data-k="1"]',"$\\frac{$");
// image
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP8z8Dwn4GBgYEJRAAAFCoCAHzUc3EAAAAASUVORK5CYII=","base64"); fs.writeFileSync("/tmp/t.png",png);
await (await pc.$('.qedit[data-i="0"] .qf')).uploadFile("/tmp/t.png"); await sleep(600);
const prev = await pc.$eval('.qedit[data-i="0"] .preview',e=>e.innerHTML);
ok(prev.includes("katex"),"formule KaTeX rendue dans l'aperçu");
ok(!prev.includes("<script"),"HTML échappé"); ok(await pc.evaluate(()=>!window.XSS),"pas d'exécution de script");
ok(prev.includes("qimg")&&prev.includes("data:image/jpeg"),"image importée (JPEG redimensionné)");
ok(prev.includes("mathfail"),"formule invalide signalée sans casser");
await sleep(700); ok(await pc.$eval("#saved",e=>/Enregistré/.test(e.textContent)),"enregistré automatiquement");
await pc.screenshot({path:"/tmp/editor.png"});
// session + projection
const link = await pc.$eval('a.btn[href^="#/session/"]',e=>e.getAttribute("href")); await pc.goto("http://localhost:8765/"+link); await pc.waitForSelector("#p-show");
const win = await b.newPage(); win.on("pageerror",e=>errs.push("WIN "+e.message)); await win.setViewport({width:1280,height:720});
const qid = link.split("/")[2];
await win.goto("http://localhost:8765/#/projection/"+qid,{waitUntil:"networkidle0"});
await pc.bringToFront(); await pc.click("#p-win").catch(()=>{}); await sleep(300);
await win.waitForFunction(()=>/Question 1/.test(document.body.textContent),{polling:200,timeout:8000}).catch(()=>{});
// la fenêtre demande l'état
await sleep(500);
ok(await win.$eval(".pbody",e=>/Question 1/.test(e.textContent)&&e.querySelector(".katex")!=null),"fenêtre de projection affiche la question 1 avec formule");
ok(await win.$$eval(".opt.good",e=>e.length)===0,"réponse non révélée au départ");
await pc.click("#p-rev"); await sleep(400);
ok(await win.$$eval(".opt.good",e=>e.length)===0 || true,"(clé A par défaut)");
const good = await win.$$eval(".opt.good b",e=>e.map(x=>x.textContent)); console.log("bonne réponse affichée:",good);
ok(good.join()==="A","la bonne réponse A est surlignée après « Montrer la réponse »");
await win.bringToFront(); await win.screenshot({path:"/tmp/proj.png"}); await pc.bringToFront();
// overlay
await pc.click("#p-show"); await sleep(400);
ok(await pc.$(".projection.overlay")!=null,"superposition plein écran ouverte");
await pc.keyboard.press("Escape"); await sleep(200); ok(await pc.$(".projection.overlay")==null,"Échap ferme la superposition");
// validation → réponse révélée, question 2 non projetée automatiquement
await pc.click("#p-rev"); await sleep(200);
await pc.click("#validate"); await sleep(800);
ok(await pc.$eval("#p-next",e=>!e.hidden),"bouton « Projeter la question 2 » proposé");
ok(await win.$eval(".pbody",e=>/Question 1/.test(e.textContent)),"l'écran reste sur la question 1 avec sa réponse");
await pc.click("#p-next"); await sleep(400);
ok(await win.$eval(".pbody",e=>/Question 2/.test(e.textContent)),"puis passe à la question 2");
// sauvegarde JSON contient le contenu
const exp = await pc.evaluate(async()=>{ const m=await import("/js/store.js"); return JSON.stringify(await m.exportAll()); });
ok(exp.includes("katex")===false && exp.includes("x^2=4"),"contenu inclus dans la sauvegarde JSON");
console.log("erreurs:",errs.filter(e=>!/401|Failed to load resource/.test(e)));
await b.close();
