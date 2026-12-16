import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDMnvicnWKMMedAlGPNBdVRMLSORRshiVw",
  authDomain: "msronghangenterprise.firebaseapp.com",
  projectId: "msronghangenterprise",
  storageBucket: "msronghangenterprise.firebasestorage.app",
  messagingSenderId: "463708027352",
  appId: "1:463708027352:web:e0234236a9ef3b775b9aad",
  measurementId: "G-1R9GRX1LV3"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
