import { auth, db, googleProvider } from './firebase-config.js';
import { 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword, 
    signInWithPopup, 
    sendEmailVerification,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { ref, set, get, child } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

document.addEventListener('DOMContentLoaded', () => {
    
    // Elements
    const signupForm = document.getElementById('signupForm');
    const loginForm = document.getElementById('loginForm');
    const googleLoginBtns = document.querySelectorAll('.btn-google');

    // Setup User in Database
    const setupUserDatabase = async (user, isGoogle = false) => {
        const dbRef = ref(db);
        const userSnapshot = await get(child(dbRef, `users/${user.uid}`));
        
        // If user doesn't exist in RTDB, create them
        if (!userSnapshot.exists()) {
            await set(ref(db, 'users/' + user.uid), {
                email: user.email,
                verified: isGoogle ? true : user.emailVerified, // Google accounts are implicitly verified
                mainBTCBalance: 0,
                adBalanceLocked: 0,
                sicksCoins: 0,
                btcWalletAddress: "",
                referralCode: generateReferralCode(),
                createdAt: new Date().toISOString()
            });
        }
    };

    const generateReferralCode = () => {
        return 'REF' + Math.random().toString(36).substring(2, 8).toUpperCase();
    };

    // Signup Logic
    if (signupForm) {
        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('signupEmail').value;
            const password = document.getElementById('signupPassword').value;
            const confirmPassword = document.getElementById('signupConfirmPassword').value;

            if (password !== confirmPassword) {
                window.showToast("Passwords do not match", "error");
                return;
            }

            window.setButtonLoading('signupBtn', true);

            try {
                const userCredential = await createUserWithEmailAndPassword(auth, email, password);
                const user = userCredential.user;

                // Send Verification Email
                await sendEmailVerification(user);
                
                // Initialize user in Database
                await setupUserDatabase(user, false);

                window.showToast("Account created! Please check your email to verify.", "success");
                
                // Switch to login modal
                document.getElementById('signupModal').classList.remove('active');
                document.getElementById('loginModal').classList.add('active');
                
            } catch (error) {
                console.error("Signup Error:", error);
                window.showToast(error.message, "error");
            } finally {
                window.setButtonLoading('signupBtn', false);
            }
        });
    }

    // Login Logic
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('loginEmail').value;
            const password = document.getElementById('loginPassword').value;

            window.setButtonLoading('loginBtn', true);

            try {
                const userCredential = await signInWithEmailAndPassword(auth, email, password);
                const user = userCredential.user;

                if (!user.emailVerified) {
                    window.showToast("Please verify your email before logging in.", "warning");
                    await auth.signOut();
                    return;
                }

                window.showToast("Login successful!", "success");
                
                // Redirect to Dashboard (will create this in Phase 2)
                setTimeout(() => {
                    window.location.href = "dashboard.html";
                }, 1000);

            } catch (error) {
                console.error("Login Error:", error);
                window.showToast("Invalid email or password", "error");
            } finally {
                window.setButtonLoading('loginBtn', false);
            }
        });
    }

    // Google Login Logic
    googleLoginBtns.forEach(btn => {
        btn.addEventListener('click', async () => {
            try {
                const result = await signInWithPopup(auth, googleProvider);
                const user = result.user;
                
                // Initialize user in DB if new
                await setupUserDatabase(user, true);

                window.showToast("Logged in with Google!", "success");
                
                // Redirect
                setTimeout(() => {
                    window.location.href = "dashboard.html";
                }, 1000);

            } catch (error) {
                console.error("Google Auth Error:", error);
                window.showToast(error.message, "error");
            }
        });
    });

    // Auth State Observer (for redirecting if already logged in)
    onAuthStateChanged(auth, (user) => {
        if (user && user.emailVerified) {
            // If user is on index.html and logged in, redirect to dashboard
            if (window.location.pathname.endsWith('index.html') || window.location.pathname === '/') {
                window.location.href = "dashboard.html";
            }
        }
    });

});
