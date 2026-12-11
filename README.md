# ShopNexa GH — Online Store & Admin Dashboard

*Shop Smart. Pay Easy. Receive Fast.*

Full-stack e-commerce storefront for Ghana with Firebase Firestore/Auth, private Admin Dashboard (photo upload, inventory & starter item controls, live orders, editable WhatsApp & Help Gmail, extra staff admin access, CSV/JSON exports), and server-side Paystack Ghana (`GHS`) checkout and payout withdrawals.

---

## Quick Local Run

1. Install **Node.js 20+** (from https://nodejs.org).
2. Unzip this folder, open a terminal inside it, and run:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` and add your Paystack secret key (from Paystack Dashboard -> Settings -> API Keys & Webhooks):
   ```env
   PAYSTACK_SECRET_KEY=sk_live_your_key_here
   APP_URL=https://your-live-domain.com
   ```
4. Start locally:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## Deploy Online (Recommended: Render or Railway)

Because ShopNexa GH includes a secure Node.js backend for Paystack payments and admin payout withdrawals, deploy it as a **Node.js Web Service** on **Render** (https://render.com) or **Railway** (https://railway.app):

1. Upload this unzipped folder to a private **GitHub** repository.
2. Create a new **Web Service** in Render or Railway connected to your repo:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `NODE_ENV=production npx tsx server.ts`
3. Add these **Environment Variables** in your hosting dashboard:
   - `NODE_ENV` = `production`
   - `PAYSTACK_SECRET_KEY` = your Paystack `sk_live_...` (or `sk_test_...` for testing)
   - `APP_URL` = your live HTTPS URL (e.g. `https://shopnexagh.com`)
4. **Authorize your new domain in Firebase** (so Google Sign-In works on your live URL):
   - Open [Firebase Console](https://console.firebase.google.com) -> project `mercurial-bee-6g33w`
   - Go to **Authentication -> Settings -> Authorized domains**
   - Click **Add domain** and enter your live domain (e.g. `shopnexagh.onrender.com` or `shopnexagh.com`).

---

## Optional Firebase Setup

- **Email/Password & Mobile SMS Login:** Open Firebase Console -> **Authentication -> Sign-in method** and enable **Email/Password** and **Phone**. (Google / Gmail login works out of the box.)
- **Admin Access:** Primary owner is `kusimaxwell419@gmail.com`. Sign in on the **Admin** page, then use **Settings & Team** to add extra staff admin Gmail accounts anytime.
- **Security Rules:** Review `firestore.rules` in Firebase Console -> **Firestore Database -> Rules** before running large public campaigns.
