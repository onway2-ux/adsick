import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { ref, get, set, update, onValue, push } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

document.addEventListener('DOMContentLoaded', () => {

    let currentUser = null;
    let currentAdBalance = 0;

    const adBalanceDisplay = document.getElementById('adBalanceDisplay');
    const sidebarBalance = document.getElementById('sicksBalanceSidebar');
    
    // Deposit Elements
    const depositForm = document.getElementById('depositForm');
    const depositAmountInput = document.getElementById('depositAmount');
    
    // Create Ad Elements
    const createAdForm = document.getElementById('createAdForm');
    const adDurationSelect = document.getElementById('adDuration');
    const adViewsInput = document.getElementById('adViews');
    const totalCostDisplay = document.getElementById('totalCostDisplay');
    const cpvDisplay = document.getElementById('cpvDisplay');

    // Pricing Model (Cost per view based on duration)
    const PRICING = {
        '10': 0.00000010, // 10 satoshis per 10s view
        '15': 0.00000015,
        '30': 0.00000025
    };

    onAuthStateChanged(auth, (user) => {
        if (!user) {
            window.location.href = "index.html";
            return;
        }
        currentUser = user;
        
        // Listen to balances
        const userRef = ref(db, 'users/' + user.uid);
        onValue(userRef, (snapshot) => {
            const data = snapshot.val();
            if (data) {
                currentAdBalance = parseFloat(data.adBalanceLocked || 0);
                adBalanceDisplay.textContent = currentAdBalance.toFixed(8) + " BTC";
                
                if(sidebarBalance) {
                    sidebarBalance.textContent = parseFloat(data.sicksCoins || 0).toFixed(2);
                }
            }
        });
    });

    // --- DEPOSIT MOCK LOGIC ---
    depositForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const amount = parseFloat(depositAmountInput.value);

        if (amount < 0.00000100) {
            window.showToast("Minimum deposit is 0.00000100 BTC", "error");
            return;
        }

        window.setButtonLoading('depositBtn', true);

        // Mocking the FaucetPay IPN flow.
        // In a real app, clicking deposit would generate an invoice/payment link,
        // and a backend webhook (IPN) would receive the confirmation and update the DB.
        
        setTimeout(async () => {
            try {
                const userRef = ref(db, `users/${currentUser.uid}`);
                
                await update(userRef, {
                    adBalanceLocked: currentAdBalance + amount
                });

                // Log deposit tx
                const txRef = ref(db, `transactions/${currentUser.uid}/${Date.now()}`);
                await set(txRef, {
                    type: 'Deposit_IPN_Mock',
                    amountBtc: amount,
                    status: 'Confirmed',
                    timestamp: new Date().toISOString()
                });

                window.showToast(`Successfully deposited ${amount.toFixed(8)} BTC!`, "success");
                depositAmountInput.value = '';

            } catch(err) {
                console.error(err);
                window.showToast("Deposit mocking failed", "error");
            } finally {
                window.setButtonLoading('depositBtn', false);
            }
        }, 1500); // simulate network delay
    });

    // --- AD CREATION LOGIC ---
    
    function calculateAdCost() {
        const duration = adDurationSelect.value;
        const views = parseInt(adViewsInput.value) || 0;
        
        const cpv = PRICING[duration];
        const total = cpv * views;
        
        cpvDisplay.textContent = cpv.toFixed(8);
        totalCostDisplay.textContent = total.toFixed(8);
        
        return total;
    }

    adDurationSelect.addEventListener('change', calculateAdCost);
    adViewsInput.addEventListener('input', calculateAdCost);

    createAdForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const title = document.getElementById('adTitle').value;
        const url = document.getElementById('adUrl').value;
        const duration = parseInt(adDurationSelect.value);
        const views = parseInt(adViewsInput.value);
        const totalCost = calculateAdCost();

        if (views < 100) {
            window.showToast("Minimum 100 views required.", "warning");
            return;
        }

        if (totalCost > currentAdBalance) {
            window.showToast("Insufficient Ad Balance. Please deposit.", "error");
            return;
        }

        window.setButtonLoading('createAdBtn', true);

        try {
            const userRef = ref(db, `users/${currentUser.uid}`);
            
            // Deduct balance
            await update(userRef, {
                adBalanceLocked: currentAdBalance - totalCost
            });

            // Create Campaign in Admin/Global tree
            const adsRef = ref(db, 'admin/ads');
            const newAdRef = push(adsRef);
            
            await set(newAdRef, {
                ownerUid: currentUser.uid,
                title: title,
                url: url,
                duration: duration,
                targetViews: views,
                viewsCompleted: 0,
                status: 'Active',
                createdAt: new Date().toISOString()
            });

            // Log purchase
            const txRef = ref(db, `transactions/${currentUser.uid}/${Date.now()}`);
            await set(txRef, {
                type: 'Ad_Campaign_Purchase',
                adId: newAdRef.key,
                costBtc: -totalCost,
                timestamp: new Date().toISOString()
            });

            window.showToast("Campaign launched successfully!", "success");
            createAdForm.reset();
            calculateAdCost(); // reset displays

        } catch (error) {
            console.error("Ad creation error:", error);
            window.showToast("Failed to create campaign.", "error");
        } finally {
            window.setButtonLoading('createAdBtn', false);
        }
    });

});
