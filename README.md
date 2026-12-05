# The Stage Cafe & Cake Bar — Complete POS & ERP System (v2)

**The Stage Cafe & Cake Bar** සඳහා සම්පූර්ණ **POS Billing**, **Customer Name & Phone Auto-SMS/WhatsApp Notifications**, **Menu & Photo Manager**, **Kitchen/Bar KDS**, සහ **ERP Inventory & Database** මෙම ZIP ගොනුවේ අඩංගු වේ.

## විශේෂාංග (Features)
1. **Customer Details + Auto SMS / WhatsApp Message:**
   - POS screen එකේ Customer ගේ **Phone Number** සහ **Name** ඇතුළත් කර Order එක දැමූ සැණින් Customer ව CRM database එකට save වී **Order Confirmation Message** එකක් ස්වයංක්‍රීයව යවයි.
   - දැනටමත් register වී ඇති Customer කෙනෙකුගේ Phone Number එක ගැසූ විට ඔහුගේ නම සහ Loyalty Points ඉබේම පෙන්වයි.
   - Kitchen/Bar KDS එකේ **Mark Ready** click කළ විට **"Your order is READY!"** යනුවෙන් දෙවන SMS එකක් ස්වයංක්‍රීයව යවයි.
   - ශ්‍රී ලංකාවේ **Notify.lk** සහ **Text.lk** SMS Gateways සඳහා සෘජු API integration එක (`backend/.env.example`) සහ **WhatsApp 1-Click Message** පහසුකම ඇතුළත් වේ.
2. **Menu & Photo Manager:**
   - කෑම/බීම වර්ග, මිල ගණන් (LKR), සහ ඡායාරූප (Photos) upload කර add/edit/delete කිරීම.
3. **Kitchen / Bar KDS:**
   - `COFFEE_BAR`, `CAKE_COUNTER`, සහ `MAIN_KITCHEN` ලෙස ඇණවුම් වෙන් කර පෙන්වීම.

## Run කරන ආකාරය
1. **Browser Mode (No Install):** `frontend/index.html` file එක double-click කර open කරන්න.
2. **Full Server Mode (Permanent Photo Uploads + Live SMS Gateway):**
   ```bash
   cd backend
   npm install
   cp .env.example .env   # ඔබේ Notify.lk හෝ Text.lk API keys මෙහි දමන්න
   npm start
   ```
   ඉන්පසු `http://localhost:4000` වෙත පිවිසෙන්න.
