const host = typeof window !== 'undefined' ? window.location.hostname : '';
const port = typeof window !== 'undefined' ? window.location.port : '';

export const IS_LOCAL_PREVIEW = host === 'localhost' || host === '127.0.0.1';

/* `vite` / `vite preview` serve the static bundle without Netlify Functions,
   so the app keeps the visible booking flow working (clearly labelled) and
   skips the live-count fetch instead of logging a 404. */
export const IS_STATIC_PREVIEW = IS_LOCAL_PREVIEW && (port === '5173' || port === '4173');

export const API_URL = '/api/register';
export const PAYMENT_API_URL = '/api/payment-confirm';

export const UPI_ID = import.meta.env.VITE_UPI_ID || '8951191450-3@ybl';
export const UPI_NAME = import.meta.env.VITE_UPI_NAME || 'NOVERSE';
export const WHATSAPP_NUMBER = (import.meta.env.VITE_WHATSAPP_NUMBER || '918951191450').replace(/\D/g, '');
