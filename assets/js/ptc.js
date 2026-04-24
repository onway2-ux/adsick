import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { ref, get, set, update, onValue } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

document.addEventListener('DOMContentLoaded', () => {
    let currentUser = null;
    const sidebarBalance = document.getElementById('sicksBalanceSidebar');
    const adsContainer = document.getElementById('adsContainer');

    // PTC Viewer Elements
    const ptcModal = document.getElementById('ptcViewerModal');
    const ptcIframe = document.getElementById('ptcIframe');
    const ptcProgress = document.getElementById('ptcProgress');
    const ptcTimerText = document.getElementById('ptcTimerText');
    const closePtcBtn = document.getElementById('closePtcBtn');
    const ptcCaptchaOverlay = document.getElementById('ptcCaptchaOverlay');
    const ptcVerifyBtn = document.getElementById('ptcVerifyBtn');

    let currentAd = null;
    let ptcInterval = null;

    // Mock Data for Ads (In a real scenario, this comes from admin/ads in DB)
    const availableAds = [
        { id: 'ad1', title: 'Crypto News Portal', desc: 'Read the latest crypto updates.', reward: 5, duration: 10, url: 'https://example.com' },
        { id: 'ad2', title: 'Earn Free BTC', desc: 'Join the best platform today.', reward: 15, duration: 30, url: 'https://example.com' },
        { id: 'ad3', title: 'DeFi Staking', desc: 'Stake your tokens for 20% APY.', reward: 10, duration: 15, url: 'https://example.com' },
        { id: 'ad4', title: 'NFT Marketplace', desc: 'Buy and sell exclusive NFTs.', reward: 8, duration: 10, url: 'https://example.com' }
    ];

    onAuthStateChanged(auth, (user) => {
        if (!user) {
            window.location.href = "index.html";
            return;
        }
        currentUser = user;
        
        // Listen to balance updates
        const userRef = ref(db, 'users/' + user.uid);
        onValue(userRef, (snapshot) => {
            const data = snapshot.val();
            if (data && sidebarBalance) {
                sidebarBalance.textContent = parseFloat(data.sicksCoins || 0).toFixed(2);
            }
        });

        loadAds();
    });

    async function loadAds() {
        // In reality, we'd check `users/${uid}/completedAds` to filter out already viewed ones.
        const completedAdsRef = ref(db, `users/${currentUser.uid}/completedAds`);
        const snapshot = await get(completedAdsRef);
        const completedMap = snapshot.exists() ? snapshot.val() : {};

        adsContainer.innerHTML = '';

        let hasAds = false;

        availableAds.forEach(ad => {
            // Check if ad was completed today (mocking simple completion check)
            if (completedMap[ad.id]) return; 

            hasAds = true;
            const adEl = document.createElement('div');
            adEl.className = 'ad-card';
            adEl.innerHTML = `
                <div class="ad-header">
                    <span><i class="fas fa-clock"></i> ${ad.duration}s</span>
                    <span class="ad-reward">+${ad.reward} SICKS</span>
                </div>
                <div class="ad-body">
                    <div class="ad-title">${ad.title}</div>
                    <div class="ad-desc">${ad.desc}</div>
                </div>
                <div class="ad-footer">
                    <button class="btn btn-primary btn-block view-ad-btn" data-id="${ad.id}">
                        View Ad <i class="fas fa-external-link-alt"></i>
                    </button>
                </div>
            `;
            adsContainer.appendChild(adEl);
        });

        if (!hasAds) {
            adsContainer.innerHTML = `
                <div style="grid-column: 1/-1; text-align: center; padding: 50px; background: var(--surface); border-radius: var(--radius-md);">
                    <i class="fas fa-check-circle fa-3x text-success mb-3"></i>
                    <h3>All caught up!</h3>
                    <p class="text-muted">You have viewed all available ads. Come back later.</p>
                </div>
            `;
        }

        // Attach listeners
        document.querySelectorAll('.view-ad-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const adId = e.currentTarget.getAttribute('data-id');
                openPtcAd(availableAds.find(a => a.id === adId));
            });
        });
    }

    function openPtcAd(ad) {
        currentAd = ad;
        ptcModal.classList.add('active');
        ptcIframe.src = ad.url; // Note: Many sites block iframe embedding (X-Frame-Options). Using example.com for mock.
        
        ptcCaptchaOverlay.style.display = 'none';
        ptcProgress.style.width = '0%';
        ptcTimerText.textContent = `${ad.duration}s`;

        let timeLeft = ad.duration;
        let totalTime = ad.duration;

        if (ptcInterval) clearInterval(ptcInterval);

        ptcInterval = setInterval(() => {
            timeLeft--;
            
            let percentage = ((totalTime - timeLeft) / totalTime) * 100;
            ptcProgress.style.width = `${percentage}%`;
            ptcTimerText.textContent = `${timeLeft}s`;

            if (timeLeft <= 0) {
                clearInterval(ptcInterval);
                ptcTimerText.textContent = 'Done!';
                showPtcCaptcha();
            }
        }, 1000);
    }

    function showPtcCaptcha() {
        ptcCaptchaOverlay.style.display = 'flex';
    }

    ptcVerifyBtn.addEventListener('click', async () => {
        if(!currentAd) return;
        window.setButtonLoading('ptcVerifyBtn', true);

        try {
            const userRef = ref(db, `users/${currentUser.uid}`);
            const snapshot = await get(userRef);
            const userData = snapshot.val();
            
            const currentBalance = parseFloat(userData.sicksCoins || 0);
            
            // Mark ad as completed and add balance
            let updates = {
                sicksCoins: currentBalance + currentAd.reward,
                [`completedAds/${currentAd.id}`]: Date.now()
            };

            await update(userRef, updates);

            // Log tx
            const txRef = ref(db, `transactions/${currentUser.uid}/${Date.now()}`);
            await set(txRef, {
                type: 'PTC Ad',
                adId: currentAd.id,
                amount: currentAd.reward,
                currency: 'SICKS',
                timestamp: new Date().toISOString()
            });

            window.showToast(`Earned ${currentAd.reward} SICKS!`, "success");
            
            closePtcViewer();
            loadAds(); // Refresh ad list

        } catch (error) {
            console.error("PTC Claim Error:", error);
            window.showToast("Failed to credit reward.", "error");
        } finally {
            window.setButtonLoading('ptcVerifyBtn', false);
        }
    });

    closePtcBtn.addEventListener('click', closePtcViewer);

    function closePtcViewer() {
        if (ptcInterval) clearInterval(ptcInterval);
        ptcModal.classList.remove('active');
        ptcIframe.src = "about:blank";
        currentAd = null;
        window.setButtonLoading('ptcVerifyBtn', false);
    }
});
