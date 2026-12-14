import React from 'react';
import ReactDOM from 'react-dom/client';
import { ClerkProvider } from '@clerk/clerk-react';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';

const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {!clerkPubKey || clerkPubKey.startsWith('replace_') ? (
      <main className="min-h-screen grid place-content-center text-center px-5">
        <h1 className="font-display text-3xl text-gold">Poker Coach</h1>
        <p className="my-4">Sign-in is not configured.</p>
        <p>For local practice, follow the demo instructions in README.md.</p>
      </main>
    ) : (
      <ClerkProvider publishableKey={clerkPubKey}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </ClerkProvider>
    )}
  </React.StrictMode>
);
