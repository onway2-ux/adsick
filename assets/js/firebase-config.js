// Import the functions you need from the SDKs you need
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCOFMWz1u1H6XMRykJ2TJxk8e5b0A5G0bo",
  authDomain: "adsick-b0a39.firebaseapp.com",
  databaseURL: "https://adsick-b0a39-default-rtdb.firebaseio.com",
  projectId: "adsick-b0a39",
  storageBucket: "adsick-b0a39.firebasestorage.app",
  messagingSenderId: "296121755318",
  appId: "1:296121755318:web:dd14988cc782cb0e4fe817"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const googleProvider = new GoogleAuthProvider();

export { app, auth, db, googleProvider };
