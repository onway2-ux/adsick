import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { ref, get, set, update, onValue } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

document.addEventListener('DOMContentLoaded', () => {

    const FAUCET_REWARD = 10; // 10 SICKS
    const COOLDOWN_MINUTES = 5;
    let currentUser = null;
    let timerInterval = null;

    const claimBtn = document.getElementById('claimBtn');
    const timerDisplay = document.getElementById('timerDisplay');
    const captchaCheck = document.getElementById('captchaCheck');
    const sidebarBalance = document.getElementById('sicksBalanceSidebar');

    onAuthStateChanged(auth, (user) => {
        if (!user) {
            window.location.href = "index.html";
            return;
        }
        currentUser = user;
        
        // Listen to balance updates for sidebar
        const userRef = ref(db, 'users/' + user.uid);
        onValue(userRef, (snapshot) => {
            const data = snapshot.val();
            if (data && sidebarBalance) {
                sidebarBalance.textContent = parseFloat(data.sicksCoins || 0).toFixed(2);
            }
        });

        checkFaucetStatus();
    });

    async function checkFaucetStatus() {
        const lastClaimRef = ref(db, `users/${currentUser.uid}/lastFaucetClaim`);
        const snapshot = await get(lastClaimRef);
        
        if (snapshot.exists()) {
            const lastClaimTime = snapshot.val();
            const now = Date.now();
            const timeDiff = now - lastClaimTime;
            const cooldownMs = COOLDOWN_MINUTES * 60 * 1000;

            if (timeDiff < cooldownMs) {
                // Still in cooldown
                startTimer(cooldownMs - timeDiff);
            } else {
                showClaimButton();
            }
        } else {
            showClaimButton();
        }
    }

    function showClaimButton() {
        claimBtn.style.display = 'inline-flex';
        timerDisplay.style.display = 'none';
        claimBtn.disabled = false;
        captchaCheck.checked = false;
    }

    function startTimer(remainingMs) {
        claimBtn.style.display = 'none';
        timerDisplay.style.display = 'inline-block';
        
        let timeLeft = Math.floor(remainingMs / 1000);

        if(timerInterval) clearInterval(timerInterval);

        const updateTimer = () => {
            const minutes = Math.floor(timeLeft / 60);
            const seconds = timeLeft % 60;
            timerDisplay.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
            
            if (timeLeft <= 0) {
                clearInterval(timerInterval);
                showClaimButton();
            }
            timeLeft--;
        };

        updateTimer();
        timerInterval = setInterval(updateTimer, 1000);
    }

    claimBtn.addEventListener('click', async () => {
        if (!captchaCheck.checked) {
            window.showToast("Please complete the captcha", "warning");
            return;
        }

        window.setButtonLoading('claimBtn', true);

        try {
            // Re-verify cooldown on server side (simulated here with a read before write)
            const userRef = ref(db, `users/${currentUser.uid}`);
            const snapshot = await get(userRef);
            const userData = snapshot.val();
            
            const now = Date.now();
            const lastClaimTime = userData.lastFaucetClaim || 0;
            const timeDiff = now - lastClaimTime;
            const cooldownMs = COOLDOWN_MINUTES * 60 * 1000;

            if (timeDiff < cooldownMs) {
                window.showToast("Cooldown active. Please wait.", "error");
                checkFaucetStatus();
                return;
            }

            // Update Balance and Timestamp atomically via update()
            const currentBalance = parseFloat(userData.sicksCoins || 0);
            
            await update(userRef, {
                sicksCoins: currentBalance + FAUCET_REWARD,
                lastFaucetClaim: now
            });

            // Log transaction
            const txRef = ref(db, `transactions/${currentUser.uid}/${now}`);
            await set(txRef, {
                type: 'Faucet Claim',
                amount: FAUCET_REWARD,
                currency: 'SICKS',
                timestamp: new Date().toISOString()
            });

            window.showToast(`Success! You claimed ${FAUCET_REWARD} SICKS.`, "success");
            checkFaucetStatus();

        } catch (error) {
            console.error("Claim Error:", error);
            window.showToast("An error occurred during claim.", "error");
            window.setButtonLoading('claimBtn', false);
        }
    });
});
