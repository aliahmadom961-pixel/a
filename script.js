document.body.addEventListener("touchmove", function(e){
    e.preventDefault();
}, { passive:false });
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
canvas.width = window.innerWidth; canvas.height = window.innerHeight;

let unlocked = parseInt(localStorage.getItem('ali_v3_u')) || 1;
let coins = parseInt(localStorage.getItem('ali_v3_c')) || 0;
let ownedSk = JSON.parse(localStorage.getItem('ali_v3_s')) || ['default'], activeSk = localStorage.getItem('ali_v3_a') || 'default';

// --- تشكيلة الصواريخ الجديدة ---
const skins = {
    default: { n: "المقاتلة الرمادية", c1: "#aaa", c2: "#444", h: "#0ff", price: 0, trail: "#555" },
    red: { n: "نجم اللهب", c1: "#f22", c2: "#500", h: "#ff0", price: 300, trail: "#f00" },
    blue: { n: "برق السماء", c1: "#08f", c2: "#005", h: "#fff", price: 700, trail: "#0cf" },
    green: { n: "صائد المجرات", c1: "#0f4", c2: "#040", h: "#ff0", price: 1200, trail: "#0f0" },
    gold: { n: "المدمرة الذهبية", c1: "#ffd700", c2: "#8b4513", h: "#fff", price: 2000, trail: "#ff0" },
    legend: { n: "الظل الكوني", c1: "#a0f", c2: "#204", h: "#0ff", price: 3500, trail: "#f0f" }
};

let lives, level, active = false, frame = 0, player, boss = null, bullets = [], chickens = [], eggs = [], drops = [], stars = [], parts = [];
let power = 0, shield = false, freeze = 0, chDir = 1, tilt = 0;
const keys = { up: false, down: false, left: false, right: false, space: false, canShoot: true };

function save() { localStorage.setItem('ali_v3_u', unlocked); localStorage.setItem('ali_v3_c', coins); localStorage.setItem('ali_v3_s', JSON.stringify(ownedSk)); localStorage.setItem('ali_v3_a', activeSk); }

function buildMenu() {
    document.getElementById('wallet').innerText = coins;
    const grid = document.getElementById('grid'); grid.innerHTML = '';
    for(let i=1; i<=100; i++) {
        const b = document.createElement('button'); b.innerText = i;
        b.className = `lvl-btn ${i <= unlocked ? 'unlocked' : ''}`;
        if(i <= unlocked) b.onclick = () => start(i);
        grid.appendChild(b);
    }
}

function showShop() {
    document.getElementById('overlay-main').classList.add('hidden');
    document.getElementById('overlay-shop').classList.remove('hidden');
    const list = document.getElementById('shop-list'); list.innerHTML = '';
    for (let s in skins) {
        const isO = ownedSk.includes(s);
        list.innerHTML += `<div style="display:flex; justify-content:space-between; align-items:center; margin:10px; background:#111; padding:15px; border-radius:12px; border:2px solid ${skins[s].c1}; box-shadow: 0 0 10px ${skins[s].c1}55;">
            <div style="text-align:right">
                <div style="color:${skins[s].c1}; font-weight:bold; font-size:18px;">${skins[s].n}</div>
                <div style="color:#888; font-size:12px;">صاروخ هجومي متطور</div>
            </div>
            <button class="buy-btn" style="width:auto; min-width:80px; margin:0;" onclick="buy('${s}')">${isO ? (activeSk===s?'مفعل':'تفعيل') : skins[s].price+'💰'}</button>
        </div>`;
    }
}

function buy(s) {
    if (ownedSk.includes(s)) activeSk = s;
    else if (coins >= skins[s].price) { coins -= skins[s].price; ownedSk.push(s); activeSk = s; }
    save(); showShop(); buildMenu();
}

function hideShop() { document.getElementById('overlay-shop').classList.add('hidden'); document.getElementById('overlay-main').classList.remove('hidden'); }

function start(n) {
    level = n; lives = 3; active = true; frame = 0; boss = null; bullets = []; chickens = []; eggs = []; drops = []; parts = [];
    power = 0; shield = false; freeze = 0; tilt = 0;
    document.getElementById('overlay-main').classList.add('hidden'); document.getElementById('controls').classList.remove('hidden');
    player = { x: canvas.width/2-25, y: canvas.height-160, w: 50, h: 65, s: 9 };
    stars = Array.from({length: 100}, () => ({x: Math.random()*canvas.width, y: Math.random()*canvas.height, s: Math.random()*2+1, o: Math.random()}));
    
    if(level % 5 === 0 || level === 100) {
        let isFinal = (level === 100);
        boss = { x: canvas.width/2-100, y: -250, ty: 100, w: isFinal?240:180, h: isFinal?180:130, hp: isFinal?800:(50+level*5), m: isFinal?800:(50+level*5), dir: 2, hitC: 0, type: isFinal?'dragon':(level%3) };
    } else {
        for(let r=0; r<3; r++) for(let c=0; c<6; c++) chickens.push({x: 60+c*75, y: 80+r*60, w: 50, h: 45, ph: Math.random()*10});
    }
    updateUI(); loop();
}

function explode(x, y, c, n=25) { for(let i=0; i<n; i++) parts.push({x,y,dx:(Math.random()-0.5)*10,dy:(Math.random()-0.5)*10,l:35,c,r:Math.random()*3+1}); }

function loop() {
    if(!active) return; frame++;
    ctx.fillStyle = '#00040a'; ctx.fillRect(0,0, canvas.width, canvas.height);
    stars.forEach(s => { s.y += s.s; if(s.y > canvas.height) s.y = -10; ctx.fillStyle=`rgba(255,255,255,${s.o})`; ctx.fillRect(s.x, s.y, s.s, s.s); });

    let targetTilt = keys.left ? -0.2 : (keys.right ? 0.2 : 0);
    tilt += (targetTilt - tilt) * 0.1;
    if(keys.up) player.y -= player.s; if(keys.down) player.y += player.s;
    if(keys.left) player.x -= player.s; if(keys.right) player.x += player.s;
    player.x = Math.max(0, Math.min(canvas.width-player.w, player.x));
    player.y = Math.max(100, Math.min(canvas.height-120, player.y));

    if(keys.space && keys.canShoot) {
        let c = power > 0 ? '#0ff' : '#fff';
        bullets.push({x: player.x+player.w/2-3, y: player.y, w:6, h:25, c: c});
        if(power > 0) { bullets.push({x:player.x, y:player.y+20, w:6, h:25, c:c}); bullets.push({x:player.x+player.w-6, y:player.y+20, w:6, h:25, c:c}); }
        keys.canShoot = false;
    }
    if(power > 0) power--; if(freeze > 0) freeze--;

    bullets.forEach((b, i) => {
        b.y -= 18;
        ctx.shadowBlur = 15; ctx.shadowColor = b.c;
        ctx.fillStyle = b.c; ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.shadowBlur = 0;
        if(b.y < -30) bullets.splice(i,1);
        if(boss && b.x > boss.x && b.x < boss.x+boss.w && b.y < boss.y+boss.h && b.y > boss.y) {
            boss.hp--; boss.hitC++; bullets.splice(i,1); explode(b.x, b.y, 'orange', 6);
            if(boss.hitC >= 4) { 
                let ts = [{t:'P',c:'#0ff'},{t:'S',c:'#ff0'},{t:'H',c:'#0f0'}];
                let d = ts[Math.floor(Math.random()*ts.length)];
                drops.push({x: boss.x+Math.random()*boss.w, y: boss.y+boss.h, ...d});
                boss.hitC = 0;
            }
            if(boss.hp <= 0) { explode(boss.x+boss.w/2, boss.y+boss.h/2, 'red', 100); coins += 500; boss = null; win(); }
        }
    });

    if(boss) {
        if(boss.y < boss.ty) boss.y += 2;
        else {
            boss.x += boss.dir * 1.5; if(boss.x > canvas.width-boss.w || boss.x < 0) boss.dir *= -1;
            if(Math.random() < 0.05 && freeze <= 0) eggs.push({x: boss.x+boss.w/2, y: boss.y+boss.h, s: 6, sp: boss.type==='dragon'});
        }
        drawBoss(boss);
    }

    chickens.forEach((c, ci) => {
        c.ph += 0.15; if(freeze <= 0) c.x += chDir * (1.6 + level/50);
        if(c.x > canvas.width-50 || c.x < 0) { chDir *= -1; chickens.forEach(k => k.y += 25); }
        drawChicken(c);
        if(Math.random() < 0.002 && freeze <= 0) eggs.push({x: c.x+25, y: c.y+40, s: 5});
        bullets.forEach((b, bi) => {
            if(b.x > c.x && b.x < c.x+c.w && b.y < c.y+c.h && b.y > c.y) {
                explode(c.x+25, c.y+20, '#eee', 15);
                if(Math.random() < 0.1) drops.push({x:c.x+25, y:c.y, t:'C', c:'#fb0'});
                chickens.splice(ci, 1); bullets.splice(bi, 1); if(chickens.length === 0 && !boss) win();
            }
        });
    });

    eggs.forEach((e, i) => { 
        e.y += e.s; ctx.fillStyle = e.sp ? '#ff3300' : '#fff';
        ctx.beginPath(); ctx.ellipse(e.x, e.y, e.sp?12:8, e.sp?15:11, 0, 0, Math.PI*2); ctx.fill();
        if(e.x > player.x && e.x < player.x+player.w && e.y > player.y && e.y < player.y+player.h) { eggs.splice(i,1); hit(); }
    });

    drops.forEach((d, i) => {
        d.y += 3; ctx.shadowBlur=15; ctx.shadowColor=d.c; ctx.fillStyle=d.c;
        ctx.beginPath(); ctx.arc(d.x, d.y, 12, 0, Math.PI*2); ctx.fill(); ctx.shadowBlur=0;
        if(d.x > player.x && d.x < player.x+player.w && d.y > player.y && d.y < player.y+player.h) {
            if(d.t==='P') power=500; if(d.t==='S') shield=true; if(d.t==='C') coins+=100; if(d.t==='H') lives++;
            drops.splice(i,1); updateUI();
        }
    });

    parts.forEach((p, i) => { p.x+=p.dx; p.y+=p.dy; p.l--; ctx.globalAlpha=p.l/35; ctx.fillStyle=p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI*2); ctx.fill(); if(p.l<=0) parts.splice(i,1); });
    ctx.globalAlpha=1; drawPlayer(); requestAnimationFrame(loop);
}

// --- رسم الصواريخ المحسنة حسب النوع ---
function drawPlayer() {
    const s = skins[activeSk];
    ctx.save(); ctx.translate(player.x+player.w/2, player.y+player.h/2); ctx.rotate(tilt);
    
    // نيران المحرك المتلونة
    let fh = 15 + Math.random()*20;
    ctx.fillStyle = s.trail; ctx.beginPath(); ctx.moveTo(-12, 25); ctx.lineTo(12, 25); ctx.lineTo(0, 25+fh); ctx.fill();
    
    // تصميم جسم الصاروخ (يتغير قليلاً حسب النوع)
    ctx.shadowBlur = 10; ctx.shadowColor = s.c1;
    ctx.fillStyle = s.c1;
    
    if(activeSk === 'legend') { // شكل مدبب أكثر
        ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(30, 25); ctx.lineTo(15, 25); ctx.lineTo(15, 35); ctx.lineTo(-15, 35); ctx.lineTo(-15, 25); ctx.lineTo(-30, 25); ctx.fill();
    } else if(activeSk === 'gold') { // شكل عريض فخم
        ctx.beginPath(); ctx.moveTo(0, -35); ctx.lineTo(28, 10); ctx.lineTo(28, 30); ctx.lineTo(-28, 30); ctx.lineTo(-28, 10); ctx.fill();
    } else { // الشكل القياسي الهجومي
        ctx.beginPath(); ctx.moveTo(0, -35); ctx.lineTo(25, 25); ctx.lineTo(-25, 25); ctx.closePath(); ctx.fill();
    }
    
    // قمرة القيادة
    ctx.fillStyle = s.h; ctx.beginPath(); ctx.arc(0, -5, 8, 0, Math.PI*2); ctx.fill();
    
    if(shield) { ctx.strokeStyle='#0ff'; ctx.lineWidth=3; ctx.shadowBlur=20; ctx.beginPath(); ctx.arc(0,0, 45, 0, Math.PI*2); ctx.stroke(); }
    ctx.restore();
}

function drawChicken(c) {
    ctx.save(); ctx.translate(c.x+25, c.y+22);
    let flap = Math.sin(c.ph) * 8;
    ctx.fillStyle = '#ccc';
    ctx.beginPath(); ctx.ellipse(-22, flap, 13, 7, Math.PI/4, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(22, -flap, 13, 7, -Math.PI/4, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = freeze>0?'#0bf':'#fff';
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'black'; ctx.beginPath(); ctx.arc(-8, -6, 3, 0, Math.PI*2); ctx.arc(8, -6, 3, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'orange'; ctx.beginPath(); ctx.moveTo(-6, 2); ctx.lineTo(6, 2); ctx.lineTo(0, 12); ctx.fill();
    ctx.fillStyle = 'red'; ctx.fillRect(-7, -26, 14, 9);
    ctx.restore();
}

function drawBoss(b) {
    ctx.save(); ctx.translate(b.x+b.w/2, b.y+b.h/2);
    let col = b.type==='dragon' ? '#f30' : (b.type===1?'#0f4':'#80f');
    ctx.shadowBlur = 40; ctx.shadowColor = col;
    ctx.fillStyle = col;
    if(b.type === 'dragon') {
        ctx.beginPath(); ctx.moveTo(-b.w/2, 0); ctx.lineTo(-40, -b.h/2); ctx.lineTo(40, -b.h/2); ctx.lineTo(b.w/2, 0); ctx.lineTo(0, b.h/2); ctx.fill();
    } else {
        ctx.beginPath(); ctx.ellipse(0, 0, b.w/2, b.h/2, 0, 0, Math.PI*2); ctx.fill();
    }
    ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(-45, -20, 25, 0, Math.PI*2); ctx.arc(45, -20, 25, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'red'; ctx.beginPath(); ctx.arc(-45, -20, 12, 0, Math.PI*2); ctx.arc(45, -20, 12, 0, Math.PI*2); ctx.fill();
    ctx.restore();
}

function hit() { if(shield){ shield=false; return; } lives--; updateUI(); if(lives<=0){ alert("Game Over!"); location.reload(); } }
function win() { active=false; coins+=200; if(level===unlocked) unlocked++; save(); setTimeout(()=>{ buildMenu(); document.getElementById('overlay-main').classList.remove('hidden'); document.getElementById('controls').classList.add('hidden'); }, 400); }
function updateUI() { document.getElementById('cur-lvl').innerText=level; document.getElementById('cur-coins').innerText=coins; document.getElementById('cur-lives').innerText="❤️".repeat(lives); }

window.onkeydown = e => { if(e.key.includes('Arrow')) keys[e.key.replace('Arrow','').toLowerCase()]=true; if(e.code==='Space') keys.space=true; };
window.onkeyup = e => { if(e.key.includes('Arrow')) keys[e.key.replace('Arrow','').toLowerCase()]=false; if(e.code==='Space') {keys.space=false; keys.canShoot=true;} };

buildMenu();
let touchId = null;

canvas.addEventListener("touchstart", e => {

    const t = e.touches[0];
    touchId = t.identifier;

    player.x = t.clientX - player.w/2;
    player.y = t.clientY - player.h/2;

    keys.space = true;

});

canvas.addEventListener("touchmove", e => {

    for(let t of e.touches){
        if(t.identifier === touchId){
            player.x = t.clientX - player.w/2;
            player.y = t.clientY - player.h/2;
        }
    }

});

canvas.addEventListener("touchend", () => {

    keys.space = false;

});
window.addEventListener("resize", () => {

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

});