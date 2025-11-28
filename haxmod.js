// ============================================
// HaxMod v6.0 - Ball Chaser & Chat Bot
// Created by: Motioon
// GitHub: github.com/motioonofficial
// ============================================

(function() {
    'use strict';

    const isInIframe = window.self !== window.top;
    const isMainPage = window.location.pathname.includes('/play');

    console.log("%c HaxMod v5.0 ", "background: #222; color: #0f0; font-size: 16px;");

    if (!isInIframe && isMainPage) {
        function injectIntoIframe() {
            document.querySelectorAll('iframe').forEach(iframe => {
                try {
                    if (iframe.contentWindow._haxmodInjected) return;
                    iframe.contentWindow._haxmodInjected = true;
                    const script = iframe.contentDocument.createElement('script');
                    script.textContent = `(${haxModMain.toString()})();`;
                    iframe.contentDocument.head.appendChild(script);
                    console.log("%c[HaxMod] iframe OK!", "color: #0f0");
                } catch(e) {}
            });
        }
        new MutationObserver(injectIntoIframe).observe(document.body, { childList: true, subtree: true });
        setTimeout(injectIntoIframe, 1000);
        setTimeout(injectIntoIframe, 3000);
    }

    function haxModMain() {
        if (window._haxmodRunning) return;
        window._haxmodRunning = true;

        console.log("%c[HaxMod] Aktif! by Motioon", "color: #0f0; font-weight: bold;");
        console.log("%c GitHub: github.com/motioonofficial", "color: #888;");

        // ===== CONFIG =====
        const CONFIG = {
            enabled: true,
            trajColor: "#00FF00",
            playerColor: "#00FFFF",
            ballColor: "#FFFFFF",
            ballChaser: false      // Top takip + şut botu
        };

        // ===== STATE =====
        let canvas = null;
        let overlay = null;
        let ctx = null;

        // Top ve oyuncu - son 5 frame tutarak hız hesapla
        let ballFrames = [];
        let playerFrames = [];
        let ball = { x: 0, y: 0, vx: 0, vy: 0, found: false };
        let player = { x: 0, y: 0, found: false };

        // Saha sınırları (otomatik algılanacak)
        let field = { left: 50, right: 750, top: 50, bottom: 450, detected: false };

        // ===== SETUP =====
        function setup() {
            // En büyük canvas'ı bul
            let maxArea = 0;
            document.querySelectorAll("canvas").forEach(c => {
                if (c.width >= 400 && c.height >= 200 && c.width * c.height > maxArea) {
                    maxArea = c.width * c.height;
                    canvas = c;
                }
            });

            if (!canvas) {
                setTimeout(setup, 500);
                return;
            }

            console.log(`%c[HaxMod] Canvas: ${canvas.width}x${canvas.height}`, "color: #0f0");

            // Overlay
            const rect = canvas.getBoundingClientRect();
            overlay = document.createElement("canvas");
            overlay.width = rect.width;
            overlay.height = rect.height;
            overlay.style.cssText = `position:fixed;top:${rect.top}px;left:${rect.left}px;width:${rect.width}px;height:${rect.height}px;pointer-events:none;z-index:999999;`;
            document.body.appendChild(overlay);
            ctx = overlay.getContext("2d");

            // Pozisyon sync
            setInterval(() => {
                const r = canvas.getBoundingClientRect();
                overlay.style.top = r.top + "px";
                overlay.style.left = r.left + "px";
                if (overlay.width !== r.width) overlay.width = r.width;
                if (overlay.height !== r.height) overlay.height = r.height;
            }, 100);

            // Ana döngü
            requestAnimationFrame(mainLoop);

            // UI
            createUI();

            // Chat dinleyici
            setupChatListener();
        }

        // ===== KLAVYE =====
        document.addEventListener("keydown", e => {
            if (e.target.tagName === "INPUT") return;

            if (e.key === "t" || e.key === "T") {
                CONFIG.enabled = !CONFIG.enabled;
                notify("Trajectory: " + (CONFIG.enabled ? "ON" : "OFF"));
                updateUI();
            }
            if (e.key === "b" || e.key === "B") {
                CONFIG.ballChaser = !CONFIG.ballChaser;
                if (!CONFIG.ballChaser) releaseAllKeys();
                notify("Ball Chaser: " + (CONFIG.ballChaser ? "ON" : "OFF"), CONFIG.ballChaser ? "#0f0" : "#f00");
                updateUI();
            }
        });

        function notify(text, color = "#0f0") {
            const n = document.createElement("div");
            n.style.cssText = `position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:#000;color:${color};padding:15px 40px;border-radius:8px;font:bold 20px monospace;z-index:9999999;border:2px solid ${color};`;
            n.textContent = text;
            document.body.appendChild(n);
            setTimeout(() => n.remove(), 800);
        }

        function createUI() {
            const ui = document.createElement("div");
            ui.id = "haxmod-ui";
            ui.innerHTML = `<div style="position:fixed;top:10px;right:10px;background:rgba(0,0,0,0.9);color:#0f0;padding:10px 14px;border-radius:8px;font:12px monospace;z-index:999999;border:1px solid #0f0;">
                <b style="font-size:14px;">HaxMod v6</b> <span style="color:#888;font-size:10px;">by Motioon</span><br>
                <span id="hm-status" style="color:#888;">...</span><br>
                <div style="margin-top:6px;border-top:1px solid #333;padding-top:6px;">
                    <span style="color:#ff0;">T</span> = Trajectory: <span id="hm-traj">ON</span><br>
                    <span style="color:#ff0;">B</span> = Ball Chaser: <span id="hm-chaser">OFF</span>
                </div>
                <div style="margin-top:4px;color:#555;font-size:9px;">github.com/motioonofficial</div>
            </div>`;
            document.body.appendChild(ui);
        }

        function updateUI() {
            const trajEl = document.getElementById("hm-traj");
            const chaserEl = document.getElementById("hm-chaser");

            if (trajEl) {
                trajEl.textContent = CONFIG.enabled ? "ON" : "OFF";
                trajEl.style.color = CONFIG.enabled ? "#0f0" : "#f00";
            }
            if (chaserEl) {
                chaserEl.textContent = CONFIG.ballChaser ? "ON" : "OFF";
                chaserEl.style.color = CONFIG.ballChaser ? "#0f0" : "#f00";
            }
        }

        // ===== ANA DÖNGÜ =====
        let frameCount = 0;
        let scanCanvas = null;
        let scanCtx = null;

        function mainLoop() {
            if (!canvas || !ctx) {
                requestAnimationFrame(mainLoop);
                return;
            }

            frameCount++;

            // Her 2 frame'de bir tara (performans)
            if (frameCount % 2 === 0) {
                scan();
            }

            // Top takip botu
            ballChaser();

            // Her frame çiz
            draw();

            requestAnimationFrame(mainLoop);
        }

        // ===== TARAMA =====
        let allPlayers = []; // Tüm oyuncuların pozisyonları

        function scan() {
            const W = canvas.width;
            const H = canvas.height;

            if (!scanCanvas || scanCanvas.width !== W) {
                scanCanvas = document.createElement("canvas");
                scanCanvas.width = W;
                scanCanvas.height = H;
                scanCtx = scanCanvas.getContext("2d", { willReadFrequently: true });
            }

            try {
                scanCtx.drawImage(canvas, 0, 0);
                const imageData = scanCtx.getImageData(0, 0, W, H);
                const data = imageData.data;

                const rect = canvas.getBoundingClientRect();
                const scaleX = rect.width / W;
                const scaleY = rect.height / H;

                // ÖNCELİKLE OYUNCULARI BUL (kırmızı/mavi diskler)
                allPlayers = findAllPlayers(data, W, H);

                if (allPlayers.length > 0) {
                    // Ekran ortasına en yakın = sen
                    const cx = W / 2, cy = H / 2;
                    allPlayers.sort((a, b) => {
                        const da = (a.x - cx) ** 2 + (a.y - cy) ** 2;
                        const db = (b.x - cx) ** 2 + (b.y - cy) ** 2;
                        return da - db;
                    });
                    player.x = allPlayers[0].x * scaleX;
                    player.y = allPlayers[0].y * scaleY;
                    player.found = true;
                }

                // SONRA TOPU BUL (oyuncuların olmadığı yerde)
                const ballPos = findBallFast(data, W, H, allPlayers);
                if (ballPos) {
                    const newX = ballPos.x * scaleX;
                    const newY = ballPos.y * scaleY;

                    ballFrames.push({ x: newX, y: newY, t: performance.now() });
                    if (ballFrames.length > 5) ballFrames.shift();

                    if (ballFrames.length >= 3) {
                        const f1 = ballFrames[0];
                        const f2 = ballFrames[ballFrames.length - 1];
                        const dt = (f2.t - f1.t) / 1000;
                        if (dt > 0) {
                            ball.vx = (f2.x - f1.x) / dt;
                            ball.vy = (f2.y - f1.y) / dt;
                        }
                    }

                    ball.x = newX;
                    ball.y = newY;
                    ball.found = true;
                }

                // Saha sınırlarını algıla
                if (!field.detected) {
                    detectField(data, W, H, scaleX, scaleY);
                }

                // Status
                const status = document.getElementById("hm-status");
                if (status) {
                    status.textContent = `Top: ${ball.found ? '✓' : '✗'} | Oyuncu: ${allPlayers.length}`;
                }

            } catch(e) { console.log(e); }
        }

        // ===== TÜM OYUNCULARI BUL =====
        function findAllPlayers(data, W, H) {
            const players = [];
            const step = 4;

            for (let y = 20; y < H - 20; y += step) {
                for (let x = 20; x < W - 20; x += step) {
                    const i = (y * W + x) * 4;
                    const r = data[i], g = data[i+1], b = data[i+2];

                    // Kırmızı oyuncu
                    const isRed = r > 180 && g < 100 && b < 100;
                    // Mavi oyuncu
                    const isBlue = b > 180 && r < 100 && g < 100;

                    if (isRed || isBlue) {
                        // Disk boyutu kontrol - oyuncu diski büyük (~15-25px)
                        let sameCount = 0;
                        for (let d = 8; d <= 16; d += 4) {
                            const checks = [[x+d,y], [x-d,y], [x,y+d], [x,y-d]];
                            for (const [cx, cy] of checks) {
                                if (cx < 0 || cx >= W || cy < 0 || cy >= H) continue;
                                const ci = (cy * W + cx) * 4;
                                if (isRed && data[ci] > 140 && data[ci+1] < 120 && data[ci+2] < 120) sameCount++;
                                if (isBlue && data[ci+2] > 140 && data[ci] < 120 && data[ci+1] < 120) sameCount++;
                            }
                        }

                        if (sameCount >= 3) {
                            // Zaten yakında bir oyuncu var mı? (duplicate önle)
                            const isDuplicate = players.some(p => Math.abs(p.x - x) < 25 && Math.abs(p.y - y) < 25);
                            if (!isDuplicate) {
                                players.push({ x, y, isRed, isBlue });
                            }
                        }
                    }
                }
            }

            return players;
        }

        // ===== TOP BULMA (Oyuncuları atla) =====
        function findBallFast(data, W, H, players) {
            const step = 4;
            let bestX = 0, bestY = 0, bestScore = 0;

            for (let y = 20; y < H - 20; y += step) {
                for (let x = 20; x < W - 20; x += step) {
                    // Oyuncu pozisyonlarını atla (40px mesafe)
                    let nearPlayer = false;
                    for (const p of players) {
                        if (Math.abs(x - p.x) < 40 && Math.abs(y - p.y) < 40) {
                            nearPlayer = true;
                            break;
                        }
                    }
                    if (nearPlayer) continue;

                    const i = (y * W + x) * 4;
                    const r = data[i], g = data[i+1], b = data[i+2];

                    // Beyaz merkez (top)
                    if (r > 230 && g > 230 && b > 230) {
                        // Top küçük - 6-12px yarıçap, siyah kenar
                        let blackCount = 0;
                        let whiteCount = 0;

                        // Küçük yarıçapta siyah kenar kontrolü (top küçük!)
                        for (const dist of [8, 10, 12]) {
                            const checks = [[x+dist,y], [x-dist,y], [x,y+dist], [x,y-dist]];
                            for (const [cx, cy] of checks) {
                                if (cx < 0 || cx >= W || cy < 0 || cy >= H) continue;
                                const ci = (cy * W + cx) * 4;
                                // Siyah kenar
                                if (data[ci] < 50 && data[ci+1] < 50 && data[ci+2] < 50) {
                                    blackCount++;
                                }
                            }
                        }

                        // İç kısım beyaz mı? (küçük yarıçap)
                        for (const dist of [3, 5]) {
                            const checks = [[x+dist,y], [x-dist,y], [x,y+dist], [x,y-dist]];
                            for (const [cx, cy] of checks) {
                                if (cx < 0 || cx >= W || cy < 0 || cy >= H) continue;
                                const ci = (cy * W + cx) * 4;
                                if (data[ci] > 220 && data[ci+1] > 220 && data[ci+2] > 220) {
                                    whiteCount++;
                                }
                            }
                        }

                        // Top: siyah kenar + beyaz iç
                        if (blackCount >= 3 && whiteCount >= 3) {
                            const score = blackCount + whiteCount;
                            if (score > bestScore) {
                                bestScore = score;
                                bestX = x;
                                bestY = y;
                            }
                        }
                    }
                }
            }

            if (bestScore > 0) {
                return { x: bestX, y: bestY };
            }
            return null;
        }

        // ===== SAHA SINIRLARINI ALGILA =====
        function detectField(data, W, H, scaleX, scaleY) {
            // Yeşil alan sınırlarını bul
            let minX = W, maxX = 0, minY = H, maxY = 0;
            const step = 10;

            for (let y = 0; y < H; y += step) {
                for (let x = 0; x < W; x += step) {
                    const i = (y * W + x) * 4;
                    const r = data[i], g = data[i+1], b = data[i+2];

                    // Yeşil saha (g > r ve g > b)
                    if (g > 80 && g > r + 20 && g > b + 20) {
                        if (x < minX) minX = x;
                        if (x > maxX) maxX = x;
                        if (y < minY) minY = y;
                        if (y > maxY) maxY = y;
                    }
                }
            }

            if (maxX > minX && maxY > minY) {
                field.left = minX * scaleX + 10;
                field.right = maxX * scaleX - 10;
                field.top = minY * scaleY + 10;
                field.bottom = maxY * scaleY - 10;
                field.detected = true;
                console.log(`%c[HaxMod] Saha: ${Math.round(field.left)}-${Math.round(field.right)} x ${Math.round(field.top)}-${Math.round(field.bottom)}`, "color: #0f0");
            }
        }

        // ===== KALE POZİSYONLARI (basit) =====
        let goals = {
            left: { x: 0, topY: 0, bottomY: 0, centerY: 0 },
            right: { x: 0, topY: 0, bottomY: 0, centerY: 0 }
        };

        function updateGoals() {
            const fieldHeight = field.bottom - field.top;
            const goalHeight = fieldHeight * 0.4;
            const centerY = (field.top + field.bottom) / 2;

            goals.left = {
                x: field.left,
                topY: centerY - goalHeight / 2,
                bottomY: centerY + goalHeight / 2,
                centerY: centerY
            };
            goals.right = {
                x: field.right,
                topY: centerY - goalHeight / 2,
                bottomY: centerY + goalHeight / 2,
                centerY: centerY
            };
        }

        // ===== ÇİZİM =====
        function draw() {
            ctx.clearRect(0, 0, overlay.width, overlay.height);

            if (!CONFIG.enabled) return;
            if (!ball.found || !player.found) return;

            // Kale pozisyonlarını güncelle
            if (field.detected) {
                updateGoals();
            }

            // Oyuncudan topa mesafe
            const dx = ball.x - player.x;
            const dy = ball.y - player.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            // Çok uzaksa çizme
            if (dist > 500) return;

            // Hangi kaleye şut atacağız? (topun bulunduğu tarafa göre karşı kale)
            const targetGoal = ball.x < overlay.width / 2 ? goals.right : goals.left;

            // Vurma yönü (oyuncudan topa)
            const dirX = dx / dist;
            const dirY = dy / dist;

            // Vuruş gücü
            const kickPower = 14;

            // === TRAJECTORY SİMÜLASYONU ===
            let simX = ball.x;
            let simY = ball.y;
            let simVX = dirX * kickPower;
            let simVY = dirY * kickPower;

            const points = [{ x: simX, y: simY }];
            const friction = 0.985;
            const bounce = 0.75;

            for (let i = 0; i < 200; i++) {
                simX += simVX;
                simY += simVY;
                simVX *= friction;
                simVY *= friction;

                // Duvar çarpması
                if (simX <= field.left) {
                    simX = field.left;
                    simVX = Math.abs(simVX) * bounce;
                }
                if (simX >= field.right) {
                    simX = field.right;
                    simVX = -Math.abs(simVX) * bounce;
                }
                if (simY <= field.top) {
                    simY = field.top;
                    simVY = Math.abs(simVY) * bounce;
                }
                if (simY >= field.bottom) {
                    simY = field.bottom;
                    simVY = -Math.abs(simVY) * bounce;
                }

                points.push({ x: simX, y: simY });

                if (Math.abs(simVX) < 0.05 && Math.abs(simVY) < 0.05) break;
            }

            // === ÇİZİM (SADECE ÇİZGİLER) ===

            // 1. Topun gideceği yol (yeşil)
            if (points.length > 1) {
                // Glow efekti
                ctx.beginPath();
                ctx.strokeStyle = CONFIG.trajColor + "40";
                ctx.lineWidth = 14;
                ctx.lineCap = "round";
                ctx.lineJoin = "round";
                ctx.moveTo(points[0].x, points[0].y);
                points.forEach(p => ctx.lineTo(p.x, p.y));
                ctx.stroke();

                // Ana çizgi
                ctx.beginPath();
                ctx.strokeStyle = CONFIG.trajColor;
                ctx.lineWidth = 3;
                ctx.setLineDash([10, 5]);
                ctx.moveTo(points[0].x, points[0].y);
                points.forEach(p => ctx.lineTo(p.x, p.y));
                ctx.stroke();
                ctx.setLineDash([]);

                // Bitiş noktası
                const end = points[points.length - 1];
                ctx.beginPath();
                ctx.arc(end.x, end.y, 6, 0, Math.PI * 2);
                ctx.fillStyle = CONFIG.trajColor;
                ctx.fill();
            }

            // 2. Toptan kaleye çizgi (kırmızı - şut yönü)
            if (field.detected) {
                ctx.beginPath();
                ctx.strokeStyle = "#FF000066";
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 5]);
                ctx.moveTo(ball.x, ball.y);
                ctx.lineTo(targetGoal.x, targetGoal.centerY);
                ctx.stroke();
                ctx.setLineDash([]);

                // Kale alanını çiz (dikdörtgen)
                ctx.beginPath();
                ctx.strokeStyle = "#FF0000";
                ctx.lineWidth = 2;
                ctx.moveTo(targetGoal.x, targetGoal.topY);
                ctx.lineTo(targetGoal.x, targetGoal.bottomY);
                ctx.stroke();
            }

        }

        // ===== TOP TAKİP BOTU =====
        let currentKeys = { w: false, a: false, s: false, d: false, x: false };

        function ballChaser() {
            if (!CONFIG.ballChaser) return;
            if (!ball.found || !player.found) return;

            // Topa olan mesafe
            const dx = ball.x - player.x;
            const dy = ball.y - player.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            // Hareket threshold
            const moveThreshold = 10;

            // Topa doğru hareket et
            let moveLeft = false, moveRight = false, moveUp = false, moveDown = false;

            if (dx < -moveThreshold) moveLeft = true;
            else if (dx > moveThreshold) moveRight = true;

            if (dy < -moveThreshold) moveUp = true;
            else if (dy > moveThreshold) moveDown = true;

            // WASD tuşlarını ayarla
            setKey('a', moveLeft);
            setKey('d', moveRight);
            setKey('w', moveUp);
            setKey('s', moveDown);

            // Topa yakınsa X bas (şut at)
            const kickDistance = 50; // Bu mesafede X basılacak
            if (dist < kickDistance) {
                setKey('x', true);
            } else {
                setKey('x', false);
            }
        }

        function setKey(key, pressed) {
            if (currentKeys[key] === pressed) return;
            currentKeys[key] = pressed;

            const event = new KeyboardEvent(pressed ? 'keydown' : 'keyup', {
                key: key,
                code: 'Key' + key.toUpperCase(),
                keyCode: key.charCodeAt(0),
                which: key.charCodeAt(0),
                bubbles: true,
                cancelable: true
            });

            // Canvas'a veya document'a gönder
            if (canvas) {
                canvas.dispatchEvent(event);
            }
            document.dispatchEvent(event);
        }

        function releaseAllKeys() {
            setKey('w', false);
            setKey('a', false);
            setKey('s', false);
            setKey('d', false);
            setKey('x', false);
        }

        // ===== AVATAR FONKSİYONU =====
        let isSettingAvatar = false;

        function setAvatar(emoji) {
            if (isSettingAvatar) return;
            isSettingAvatar = true;

            // Haxball /avatar komutu ile avatar değiştir
            setTimeout(() => {
                const chatInput = document.querySelector('input[data-hook="input"]') || document.querySelector('input');
                if (chatInput) {
                    const oldValue = chatInput.value;
                    chatInput.value = '/avatar ' + emoji;
                    chatInput.dispatchEvent(new Event('input', { bubbles: true }));
                    chatInput.dispatchEvent(new KeyboardEvent('keydown', {
                        key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
                    }));
                }
                setTimeout(() => { isSettingAvatar = false; }, 200);
            }, 50);
        }

        // Başlangıçta bot avatarı ayarla
        setTimeout(() => setAvatar('🤖'), 2000);

        // ===== CHAT FONKSİYONLARI =====
        function sendChat(message) {
            // Chat input'unu bul
            const chatInput = document.querySelector('input[data-hook="input"]');

            if (chatInput) {
                // Input varsa direkt yaz
                chatInput.value = message;
                chatInput.dispatchEvent(new Event('input', { bubbles: true }));

                // Enter bas
                const enterEvent = new KeyboardEvent('keydown', {
                    key: 'Enter',
                    code: 'Enter',
                    keyCode: 13,
                    which: 13,
                    bubbles: true
                });
                chatInput.dispatchEvent(enterEvent);
            } else {
                // Input yoksa Enter ile aç, yaz, gönder
                // 1. Enter bas (chat aç)
                document.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
                }));

                // 2. Biraz bekle, sonra mesajı yaz
                setTimeout(() => {
                    const input = document.querySelector('input');
                    if (input) {
                        input.value = message;
                        input.dispatchEvent(new Event('input', { bubbles: true }));

                        // 3. Enter bas (gönder)
                        setTimeout(() => {
                            input.dispatchEvent(new KeyboardEvent('keydown', {
                                key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
                            }));
                        }, 50);
                    }
                }, 100);
            }
        }

        // Chat komutları - oyun içi mesajları dinle
        let lastChatTime = 0;
        let lastBotMessage = '';
        const CHAT_COOLDOWN = 2000; // 2 saniye cooldown

        function setupChatListener() {
            // Chat mesajlarını dinle (MutationObserver ile)
            const observer = new MutationObserver((mutations) => {
                mutations.forEach((mutation) => {
                    mutation.addedNodes.forEach((node) => {
                        if (node.nodeType === 1 && node.textContent) {
                            const text = node.textContent.toLowerCase();
                            const now = Date.now();

                            // Cooldown kontrolü
                            if (now - lastChatTime < CHAT_COOLDOWN) return;

                            // Kendi mesajlarımızı ve sistem mesajlarını ignore et
                            if (text.includes('🤖') || text.includes('✅') ||
                                text.includes('❌') || text.includes('📊') ||
                                text.includes('📋') || text.includes('🎮') ||
                                text.includes('💬') || text.includes('🔧') ||
                                text.includes('🚨') || text.includes('⚠️') ||
                                text.includes('🆘') || text.includes('📢') ||
                                text.includes('/avatar') || text.includes('avatar') ||
                                text.includes('haxmod') || text.includes('motioon') ||
                                text.includes('github') || text.includes('chaser:') ||
                                text.includes('trajectory') || text.includes('açıldı') ||
                                text.includes('kapandı') || text.includes('manuel') ||
                                text.includes('geliştirici') || text.includes('bilgilendirildi')) {
                                return;
                            }

                            // Sadece ! ile başlayan mesajlara cevap ver
                            if (!text.includes('!')) return;

                            // Komutları kontrol et
                            if (text.includes('!bot') && !text.includes('komutlar') && !text.includes('powered')) {
                                lastChatTime = now;
                                sendChat('🤖 HaxMod Bot v6 by Motioon | 🔴 KIRMIZI takım | !help');
                            }
                            else if (text.includes('!help')) {
                                lastChatTime = now;
                                sendChat('📋 !komutlar yazarak tüm komutları gör! Hızlı: !chaser !traj !fix');
                            }
                            else if (text.includes('!on') && !text.includes('chaser')) {
                                lastChatTime = now;
                                CONFIG.ballChaser = true;
                                updateUI();
                                sendChat('✅ Ball Chaser ON - I will chase the ball now!');
                            }
                            else if (text.includes('!off') && !text.includes('chaser')) {
                                lastChatTime = now;
                                CONFIG.ballChaser = false;
                                releaseAllKeys();
                                updateUI();
                                sendChat('❌ Ball Chaser OFF - Manual mode');
                            }
                            else if (text.includes('!status')) {
                                lastChatTime = now;
                                const mode = CONFIG.ballChaser ? '🟢 AUTO' : '🔴 MANUAL';
                                sendChat(`📊 Mode: ${mode} | I am a bot 🤖`);
                            }
                            else if (text.includes('!hi') || text.includes('!hello')) {
                                lastChatTime = now;
                                setAvatar('👋');
                                const greetings = ['👋 Hello! I am HaxMod Bot!', '🤖 Hi there! Ready to play!', '👋 Hey! Let\'s go!'];
                                sendChat(greetings[Math.floor(Math.random() * greetings.length)]);
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!gg')) {
                                lastChatTime = now;
                                setAvatar('🏆');
                                const ggs = ['🎮 GG! Well played!', '👏 Good game everyone!', '🤝 GG WP!', '🏆 Great game!'];
                                sendChat(ggs[Math.floor(Math.random() * ggs.length)]);
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!ez')) {
                                lastChatTime = now;
                                setAvatar('😎');
                                const ezs = ['😎 EZ PZ!', '🥱 Too easy...', '💪 No challenge!', '😏 Is that all?'];
                                sendChat(ezs[Math.floor(Math.random() * ezs.length)]);
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!sorry') || text.includes('!sry')) {
                                lastChatTime = now;
                                setAvatar('😢');
                                const sorries = ['😅 Sorry! My bad!', '🙏 Oops, sorry!', '😬 My mistake!', '🤦 Sorry about that!'];
                                sendChat(sorries[Math.floor(Math.random() * sorries.length)]);
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!ty') || text.includes('!thanks') || text.includes('!thx')) {
                                lastChatTime = now;
                                setAvatar('😊');
                                const thanks = ['😊 Thanks!', '🙏 Thank you!', '❤️ Thx!', '👍 Appreciated!'];
                                sendChat(thanks[Math.floor(Math.random() * thanks.length)]);
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!np')) {
                                lastChatTime = now;
                                setAvatar('👍');
                                sendChat('👍 No problem!');
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!lol') || text.includes('!haha')) {
                                lastChatTime = now;
                                setAvatar('🤣');
                                const lols = ['😂 LMAO!', '🤣 Hahaha!', '😆 LOL!', '💀 Dead!'];
                                sendChat(lols[Math.floor(Math.random() * lols.length)]);
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!ping')) {
                                lastChatTime = now;
                                setAvatar('🏓');
                                sendChat('🏓 Pong! Bot is alive!');
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!info')) {
                                lastChatTime = now;
                                setAvatar('ℹ️');
                                sendChat('🤖 HaxMod Bot v6 by Motioon | 🔴 KIRMIZI | github.com/motioonofficial');
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!rage') || text.includes('!angry')) {
                                lastChatTime = now;
                                setAvatar('😡');
                                const rages = ['😤 ARGHH!', '🤬 SO ANNOYING!', '💢 COME ON!', '😡 REALLY?!'];
                                sendChat(rages[Math.floor(Math.random() * rages.length)]);
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!nice') || text.includes('!wow')) {
                                lastChatTime = now;
                                setAvatar('🔥');
                                const nices = ['🔥 NICE!', '😱 WOW!', '🌟 Amazing!', '💫 Incredible!'];
                                sendChat(nices[Math.floor(Math.random() * nices.length)]);
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!goal')) {
                                lastChatTime = now;
                                setAvatar('⚽');
                                const goals = ['⚽ GOOOAL!', '🥅 What a shot!', '🎯 SCORED!', '💥 BOOM! Goal!'];
                                sendChat(goals[Math.floor(Math.random() * goals.length)]);
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            // Yeni kontrol komutları
                            else if (text.includes('!traj')) {
                                lastChatTime = now;
                                setAvatar('📐');
                                CONFIG.enabled = !CONFIG.enabled;
                                updateUI();
                                sendChat(CONFIG.enabled ? '📐 Trajectory AÇILDI! Çizgiler görünür.' : '📐 Trajectory KAPANDI!');
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!chaser')) {
                                lastChatTime = now;
                                setAvatar(CONFIG.ballChaser ? '🛑' : '🏃');
                                CONFIG.ballChaser = !CONFIG.ballChaser;
                                if (!CONFIG.ballChaser) releaseAllKeys();
                                updateUI();
                                sendChat(CONFIG.ballChaser ? '🏃 Ball Chaser AÇILDI! Topa koşuyorum!' : '🛑 Ball Chaser KAPANDI! Manuel mod.');
                                setTimeout(() => setAvatar('🤖'), 3000);
                            }
                            else if (text.includes('!fix')) {
                                lastChatTime = now;
                                // 4 kez spam yaparak geliştiriciyi uyar
                                setAvatar('🚨');
                                sendChat('🚨 GELİŞTİRİCİ UYARILIYOR! 🚨');
                                setTimeout(() => { setAvatar('⚠️'); sendChat('⚠️ FIX GEREKİYOR! Geliştirici çağrılıyor... (1/4)'); }, 500);
                                setTimeout(() => { setAvatar('🔧'); sendChat('⚠️ FIX GEREKİYOR! Geliştirici çağrılıyor... (2/4)'); }, 1000);
                                setTimeout(() => { setAvatar('📢'); sendChat('⚠️ FIX GEREKİYOR! Geliştirici çağrılıyor... (3/4)'); }, 1500);
                                setTimeout(() => { setAvatar('🆘'); sendChat('⚠️ FIX GEREKİYOR! Geliştirici çağrılıyor... (4/4)'); }, 2000);
                                setTimeout(() => { setAvatar('✅'); sendChat('✅ Geliştirici bilgilendirildi! Yakında gelecek.'); }, 2500);
                                setTimeout(() => setAvatar('🤖'), 5000);
                            }
                            else if (text.includes('!komutlar') || text.includes('!commands')) {
                                lastChatTime = now;
                                sendChat('🎮 KONTROL: !chaser !traj !on !off !status');
                                setTimeout(() => sendChat('💬 SOSYAL: !hi !gg !ez !sorry !ty !lol !rage !nice'), 500);
                                setTimeout(() => sendChat('🔧 DİĞER: !bot !info !ping !fix !goal'), 1000);
                            }
                        }
                    });
                });
            });

            // Chat container'ı bul ve dinle
            const findChatContainer = () => {
                const chatLog = document.querySelector('[data-hook="log"]') ||
                               document.querySelector('.log') ||
                               document.querySelector('[class*="chat"]');
                if (chatLog) {
                    observer.observe(chatLog, { childList: true, subtree: true });
                    console.log('%c[HaxMod] Chat dinleyici aktif!', 'color: #0f0');

                    // Bot girdiğinde kendini tanıtsın
                    setTimeout(() => {
                        sendChat('🤖 HaxMod Bot v6 aktif! by Motioon | !help yazın');
                    }, 2000);
                    setTimeout(() => {
                        sendChat('🔴 Bot sadece KIRMIZI takımda çalışır!');
                    }, 4000);
                    setTimeout(() => {
                        sendChat('⚽ !chaser = Top takip | !traj = Çizgiler | !fix = Sorun bildir');
                    }, 6000);
                    setTimeout(() => {
                        sendChat('💻 GitHub: github.com/motioonofficial');
                    }, 8000);
                } else {
                    setTimeout(findChatContainer, 1000);
                }
            };
            findChatContainer();
        }

        // Rastgele konuşma (ara sıra)
        let lastRandomChat = 0;
        function randomChat() {
            const now = Date.now();
            if (now - lastRandomChat < 60000) return; // 1 dakika cooldown

            // %5 şansla konuş
            if (Math.random() < 0.05) {
                lastRandomChat = now;
                const messages = [
                    '🤖 Beep boop!',
                    '⚽ Let\'s score!',
                    '🎮 I\'m ready!',
                    '💪 Come on team!',
                    '🔥 Let\'s go!'
                ];
                sendChat(messages[Math.floor(Math.random() * messages.length)]);
            }
        }

        // ===== BAŞLAT =====
        if (document.readyState === "complete") setup();
        else window.addEventListener("load", setup);
    }

    if (isInIframe || !isMainPage || document.querySelector('canvas')) {
        haxModMain();
    }

})();
