import { initializeApp } from "firebase/app";

const firebaseConfig = {
  apiKey: "AIzaSyBy2NRkdckzp3NflLJjeo9mP5amUES4VKg",
  authDomain: "r-dream-notifications.firebaseapp.com",
  projectId: "r-dream-notifications",
  storageBucket: "r-dream-notifications.firebasestorage.app",
  messagingSenderId: "219195986682",
  appId: "1:219195986682:web:5c41b750174f415c482f43"
};

const app = initializeApp(firebaseConfig);

export { app, firebaseConfig };