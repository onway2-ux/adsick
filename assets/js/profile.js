import { auth, db } from './firebase-config.js';
import { onAuthStateChanged, updatePassword } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { ref, get, update, onValue, query, orderByChild } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

document.addEventListener('DOMContentLoaded', () => {

    let currentUser = null;

    // UI Elements
    const avatarLg = document.getElementById('profileAvatarLarge');
    const emailDisplay = document.getElementById('profileEmailDisplay');
    const memberSince = document.getElementById('memberSince');
    const ptcViewsCount = document.getElementById('ptcViewsCount');
    const sidebarBalance = document.getElementById('sicksBalanceSidebar');
    
    const walletAddressInput = document.getElementById('walletAddress');
    const updateWalletForm = document.getElementById('updateWalletForm');
    const updatePasswordForm = document.getElementById('updatePasswordForm');
    const txHistoryList = document.getElementById('txHistoryList');

    // Tabs Logic
    const tabs = document.querySelectorAll('.nav-tab');
    const panes = document.querySelectorAll('.tab-pane');
    
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            panes.forEach(p => p.classList.remove('active'));
            
            tab.classList.add('active');
            document.getElementById(tab.getAttribute('data-target')).classList.add('active');
        });
    });

    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            window.location.href = "index.html";
            return;
        }
        currentUser = user;
        
        avatarLg.textContent = user.email.charAt(0).toUpperCase();
        emailDisplay.textContent = user.email;

        // Fetch user data
        const userRef = ref(db, 'users/' + user.uid);
        onValue(userRef, (snapshot) => {
            const data = snapshot.val();
            if (data) {
                if(sidebarBalance) sidebarBalance.textContent = parseFloat(data.sicksCoins || 0).toFixed(2);
                
                // Populate Wallet Address
                if (data.btcWalletAddress && !walletAddressInput.value) {
                    walletAddressInput.value = data.btcWalletAddress;
                }

                // Member Since
                if (data.createdAt) {
                    memberSince.textContent = new Date(data.createdAt).toLocaleDateString();
                } else {
                    memberSince.textContent = "Legacy Account";
                }

                // PTC Views
                if (data.completedAds) {
                    ptcViewsCount.textContent = Object.keys(data.completedAds).length;
                } else {
                    ptcViewsCount.textContent = "0";
                }
            }
        });

        loadTransactionHistory();
    });

    // Update Wallet Address
    updateWalletForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const newAddress = walletAddressInput.value.trim();
        window.setButtonLoading('saveWalletBtn', true);

        try {
            const userRef = ref(db, `users/${currentUser.uid}`);
            await update(userRef, { btcWalletAddress: newAddress });
            window.showToast("Wallet address updated successfully!", "success");
        } catch (error) {
            console.error(error);
            window.showToast("Failed to update wallet.", "error");
        } finally {
            window.setButtonLoading('saveWalletBtn', false);
        }
    });

    // Change Password
    updatePasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const newPass = document.getElementById('newPassword').value;
        const confirmPass = document.getElementById('confirmNewPassword').value;

        if (newPass !== confirmPass) {
            window.showToast("Passwords do not match.", "error");
            return;
        }

        window.setButtonLoading('updatePasswordBtn', true);

        try {
            await updatePassword(currentUser, newPass);
            window.showToast("Password updated successfully!", "success");
            updatePasswordForm.reset();
        } catch (error) {
            console.error(error);
            // Re-authentication might be required for security-sensitive operations
            if (error.code === 'auth/requires-recent-login') {
                window.showToast("Please log out and log back in to change your password.", "warning");
            } else {
                window.showToast(error.message, "error");
            }
        } finally {
            window.setButtonLoading('updatePasswordBtn', false);
        }
    });

    // Load Transaction History
    async function loadTransactionHistory() {
        if (!currentUser) return;
        
        try {
            const txRef = ref(db, `transactions/${currentUser.uid}`);
            const snapshot = await get(txRef);
            
            txHistoryList.innerHTML = '';
            
            if (!snapshot.exists()) {
                txHistoryList.innerHTML = '<div style="text-align: center; padding: 20px;" class="text-muted">No transactions found.</div>';
                return;
            }

            const data = snapshot.val();
            // Convert to array and sort descending by timestamp
            const txArray = Object.keys(data).map(key => ({ id: key, ...data[key] }));
            txArray.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

            txArray.forEach(tx => {
                const li = document.createElement('li');
                li.className = 'tx-item';

                let amountStr = '';
                let amountClass = '';
                let amount = 0;

                // Determine amount format
                if (tx.currency === 'SICKS') amount = tx.amount || tx.sicksAmount;
                else amount = tx.amountBtc || tx.costBtc;

                if (amount > 0) {
                    amountClass = 'tx-positive';
                    amountStr = `+${amount}`;
                } else {
                    amountClass = 'tx-negative';
                    amountStr = `${amount}`;
                }

                // Formatting
                if (tx.currency !== 'SICKS') amountStr = `${parseFloat(amountStr).toFixed(8)} BTC`;
                else amountStr = `${amountStr} SICKS`;

                li.innerHTML = `
                    <div class="tx-info">
                        <span class="tx-title">${tx.type.replace(/_/g, ' ')}</span>
                        <span class="tx-date">${new Date(tx.timestamp).toLocaleString()}</span>
                    </div>
                    <div class="tx-amount ${amountClass}">${amountStr}</div>
                `;
                txHistoryList.appendChild(li);
            });

        } catch (error) {
            console.error("Error loading tx history", error);
            txHistoryList.innerHTML = '<div style="text-align: center; padding: 20px;" class="text-danger">Failed to load history.</div>';
        }
    }
});
