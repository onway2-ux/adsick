import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { ref, get, query, limitToLast } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

// Hardcoded admin emails for demo purposes. In production, use Firebase Custom Claims.
const ADMIN_EMAILS = ['admin@adsick.com', 'test@adsick.com']; 

document.addEventListener('DOMContentLoaded', () => {

    const totalUsersEl = document.getElementById('adminTotalUsers');
    const totalAdsEl = document.getElementById('adminTotalAds');
    const txBody = document.getElementById('adminTxBody');

    onAuthStateChanged(auth, async (user) => {
        if (!user || !ADMIN_EMAILS.includes(user.email)) {
            // Not an admin
            document.body.innerHTML = `<div style="text-align:center; padding:100px; color:white;"><h1>403 Forbidden</h1><p>You do not have admin access.</p><a href="dashboard.html" style="color:var(--accent)">Go Back</a></div>`;
            return;
        }

        loadAdminData();
    });

    async function loadAdminData() {
        try {
            // Load Users Count
            const usersRef = ref(db, 'users');
            const usersSnap = await get(usersRef);
            if (usersSnap.exists()) {
                totalUsersEl.textContent = Object.keys(usersSnap.val()).length;
            }

            // Load Ads Count
            const adsRef = ref(db, 'admin/ads');
            const adsSnap = await get(adsRef);
            if (adsSnap.exists()) {
                totalAdsEl.textContent = Object.keys(adsSnap.val()).length;
            }

            // Load Recent Global Transactions
            // Note: Since transactions are structured `transactions/{uid}/{timestamp}`, 
            // a global query requires a different data structure in NoSQL for efficiency, 
            // but for this demo, we'll fetch all and sort.
            
            const txRef = ref(db, 'transactions');
            const txSnap = await get(txRef);
            
            let allTx = [];
            if (txSnap.exists()) {
                const data = txSnap.val();
                for (let uid in data) {
                    for (let ts in data[uid]) {
                        allTx.push(data[uid][ts]);
                    }
                }
            }

            // Sort by timestamp descending
            allTx.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
            
            // Render top 10
            txBody.innerHTML = '';
            allTx.slice(0, 10).forEach(tx => {
                const tr = document.createElement('tr');
                
                let amountStr = '';
                if (tx.currency === 'SICKS') amountStr = `${tx.amount} SICKS`;
                else if (tx.amountBtc) amountStr = `${tx.amountBtc.toFixed(8)} BTC`;
                else if (tx.costBtc) amountStr = `${tx.costBtc.toFixed(8)} BTC`;

                let statusBadge = `<span class="badge badge-success">Completed</span>`;
                if (tx.type.includes('Failed')) statusBadge = `<span class="badge badge-warning">Failed</span>`;

                tr.innerHTML = `
                    <td><strong>${tx.type.replace(/_/g, ' ')}</strong></td>
                    <td>${amountStr}</td>
                    <td>${statusBadge}</td>
                    <td>${new Date(tx.timestamp).toLocaleString()}</td>
                `;
                txBody.appendChild(tr);
            });

            if (allTx.length === 0) {
                txBody.innerHTML = `<tr><td colspan="4" class="text-center text-muted">No transactions found.</td></tr>`;
            }

        } catch (error) {
            console.error("Admin Load Error", error);
        }
    }
});
