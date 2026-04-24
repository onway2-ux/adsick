import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { ref, get, set, update, onValue } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

document.addEventListener('DOMContentLoaded', () => {

    const API_KEY_WITHDRAW = "07f88252c8dcef919aae73138e1652a50fd705712669e53623e6aa9bdcb1cfa5";
    const MIN_CONVERT_SICKS = 100;
    const BTC_PRICE_USD = 65000; // Mock fixed price for demo purposes (Ideally fetched via API)
    const SICKS_TO_USD = 0.0001; // 1 SICKS = $0.0001

    let currentUser = null;
    let currentSicks = 0;
    let currentBtc = 0;

    const availableSicksEl = document.getElementById('availableSicks');
    const mainBtcBalanceEl = document.getElementById('mainBtcBalance');
    const sidebarBalance = document.getElementById('sicksBalanceSidebar');
    
    const convertForm = document.getElementById('convertForm');
    const convertAmountInput = document.getElementById('convertAmount');
    const previewSicks = document.getElementById('previewSicks');
    const previewBtc = document.getElementById('previewBtc');

    const withdrawForm = document.getElementById('withdrawForm');
    const fpAddressInput = document.getElementById('fpAddress');
    const withdrawAmountInput = document.getElementById('withdrawAmount');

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
                currentSicks = parseFloat(data.sicksCoins || 0);
                currentBtc = parseFloat(data.mainBTCBalance || 0);
                
                availableSicksEl.textContent = currentSicks.toLocaleString(undefined, {minimumFractionDigits: 2});
                if(sidebarBalance) sidebarBalance.textContent = currentSicks.toFixed(2);
                mainBtcBalanceEl.textContent = currentBtc.toFixed(8);

                // Auto-fill withdrawal address if exists
                if(data.btcWalletAddress && !fpAddressInput.value) {
                    fpAddressInput.value = data.btcWalletAddress;
                }
            }
        });
    });

    // --- CONVERSION LOGIC ---

    function calculateBtcValue(sicksAmount) {
        const usdValue = sicksAmount * SICKS_TO_USD;
        return (usdValue / BTC_PRICE_USD).toFixed(8);
    }

    convertAmountInput.addEventListener('input', (e) => {
        const amount = parseFloat(e.target.value) || 0;
        previewSicks.textContent = `${amount} SICKS`;
        previewBtc.textContent = `${calculateBtcValue(amount)} BTC`;
    });

    convertForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const amountToConvert = parseFloat(convertAmountInput.value);

        if (amountToConvert < MIN_CONVERT_SICKS) {
            window.showToast(`Minimum conversion is ${MIN_CONVERT_SICKS} SICKS.`, "error");
            return;
        }
        if (amountToConvert > currentSicks) {
            window.showToast("Insufficient SICKS balance.", "error");
            return;
        }

        window.setButtonLoading('convertBtn', true);

        try {
            const btcToAdd = parseFloat(calculateBtcValue(amountToConvert));
            
            const userRef = ref(db, `users/${currentUser.uid}`);
            
            await update(userRef, {
                sicksCoins: currentSicks - amountToConvert,
                mainBTCBalance: currentBtc + btcToAdd
            });

            // Log tx
            const txRef = ref(db, `transactions/${currentUser.uid}/${Date.now()}`);
            await set(txRef, {
                type: 'Conversion',
                sicksAmount: -amountToConvert,
                btcAmount: btcToAdd,
                timestamp: new Date().toISOString()
            });

            window.showToast(`Successfully converted to ${btcToAdd} BTC!`, "success");
            convertAmountInput.value = '';
            previewSicks.textContent = '0 SICKS';
            previewBtc.textContent = '0.00000000 BTC';

        } catch (error) {
            console.error(error);
            window.showToast("Conversion failed.", "error");
        } finally {
            window.setButtonLoading('convertBtn', false);
        }
    });

    // --- WITHDRAWAL LOGIC ---

    withdrawForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const address = fpAddressInput.value.trim();
        const amountBtc = parseFloat(withdrawAmountInput.value);

        if (amountBtc > currentBtc) {
            window.showToast("Insufficient BTC balance.", "error");
            return;
        }

        window.setButtonLoading('withdrawBtn', true);

        try {
            // Save wallet address for future
            const userRef = ref(db, `users/${currentUser.uid}`);
            await update(userRef, { btcWalletAddress: address });

            // In a fully secure app, this API call should happen on a backend server (Cloud Functions/NodeJS)
            // Making FaucetPay API calls from client-side exposes the API key.
            // But per instructions, we are building a Vanilla JS app with FaucetPay REST API.
            
            // FaucetPay API requires amount in satoshis
            const satoshis = Math.floor(amountBtc * 100000000);

            const formData = new URLSearchParams();
            formData.append('api_key', API_KEY_WITHDRAW);
            formData.append('currency', 'BTC');
            formData.append('to', address);
            formData.append('amount', satoshis);

            const response = await fetch('https://faucetpay.io/api/v1/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: formData.toString()
            });

            const result = await response.json();

            if (result.status === 200) {
                // Deduct balance
                await update(userRef, {
                    mainBTCBalance: currentBtc - amountBtc
                });

                // Log withdrawal
                const txRef = ref(db, `transactions/${currentUser.uid}/${Date.now()}`);
                await set(txRef, {
                    type: 'Withdrawal',
                    amountBtc: -amountBtc,
                    status: 'Completed',
                    faucetPayTxId: result.payout_id || 'Unknown',
                    timestamp: new Date().toISOString()
                });

                window.showToast("Withdrawal successful! Check your FaucetPay account.", "success");
                withdrawAmountInput.value = '';

            } else {
                // Handle API error
                console.error("FaucetPay Error:", result.message);
                window.showToast(`Error: ${result.message}`, "error");
                
                // Log failed attempt
                const txRef = ref(db, `transactions/${currentUser.uid}/${Date.now()}`);
                await set(txRef, {
                    type: 'Withdrawal_Failed',
                    amountBtc: amountBtc,
                    error: result.message,
                    timestamp: new Date().toISOString()
                });
            }

        } catch (error) {
            console.error("Withdrawal Error:", error);
            window.showToast("Network error. Could not reach FaucetPay.", "error");
        } finally {
            window.setButtonLoading('withdrawBtn', false);
        }
    });
});
