import { auth, db } from './firebase-config.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { ref, onValue } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

document.addEventListener('DOMContentLoaded', () => {

    // Auth Guard
    onAuthStateChanged(auth, (user) => {
        if (!user || !user.emailVerified) {
            // Redirect to landing page if not logged in or not verified
            window.location.href = "index.html";
            return;
        }

        // User is logged in, fetch data
        setupDashboard(user);
    });

    const setupDashboard = (user) => {
        // UI Elements
        const emailDisplay = document.getElementById('userEmailDisplay');
        const avatarDisplay = document.getElementById('userAvatar');
        const sicksBalanceEl = document.getElementById('sicksBalance');
        const mainBtcBalanceEl = document.getElementById('mainBtcBalance');
        const adBtcBalanceEl = document.getElementById('adBtcBalance');
        
        // Mobile Toggle
        const mobileToggle = document.getElementById('mobileToggle');
        const sidebar = document.getElementById('sidebar');

        // Logout Button
        const logoutBtn = document.getElementById('logoutBtn');

        // 1. Set Basic Info
        emailDisplay.textContent = user.email;
        avatarDisplay.textContent = user.email.charAt(0).toUpperCase();

        // 2. Fetch RTDB Data
        const userRef = ref(db, 'users/' + user.uid);
        onValue(userRef, (snapshot) => {
            const data = snapshot.val();
            if (data) {
                // Animate numbers (optional enhancement)
                sicksBalanceEl.textContent = parseFloat(data.sicksCoins || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2});
                mainBtcBalanceEl.textContent = parseFloat(data.mainBTCBalance || 0).toFixed(8);
                adBtcBalanceEl.textContent = parseFloat(data.adBalanceLocked || 0).toFixed(8);
            }
        }, (error) => {
            console.error("Firebase Read Error:", error);
            if(window.showToast) window.showToast("Failed to sync balance.", "error");
        });

        // 3. Setup Logout
        if (logoutBtn) {
            logoutBtn.addEventListener('click', async () => {
                try {
                    await signOut(auth);
                    window.location.href = "index.html";
                } catch (error) {
                    console.error("Logout Error", error);
                }
            });
        }

        // 4. Mobile Sidebar Toggle
        if (mobileToggle && sidebar) {
            mobileToggle.addEventListener('click', () => {
                sidebar.classList.toggle('open');
            });

            // Close sidebar when clicking outside on mobile
            document.addEventListener('click', (e) => {
                if (window.innerWidth <= 992) {
                    if (!sidebar.contains(e.target) && e.target !== mobileToggle && !mobileToggle.contains(e.target)) {
                        sidebar.classList.remove('open');
                    }
                }
            });
        }
    };

});
