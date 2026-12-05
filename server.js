const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Static folders for Menu Photos & Frontend UI
const uploadDir = path.join(__dirname, 'public', 'uploads', 'menu');
fs.mkdirSync(uploadDir, { recursive: true });
app.use('/uploads', express.static(path.join(__dirname, 'public', 'uploads')));
app.use('/', express.static(path.join(__dirname, '..', 'frontend')));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `menu-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Only image files allowed'));
    cb(null, true);
  }
});

const DB_FILE = path.join(__dirname, 'local-db.json');

function normalizeSriLankanPhone(rawPhone) {
  if (!rawPhone) return '';
  let digits = String(rawPhone).replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return '94' + digits.slice(1);
  }
  if (digits.length === 9 && digits.startsWith('7')) {
    return '94' + digits;
  }
  return digits;
}

function loadDB() {
  if (!fs.existsSync(DB_FILE)) {
    const initialData = {
      restaurant: {
        name: "The Stage Cafe & Cake Bar",
        currency: "LKR",
        serviceChargeRate: 0.10,
        smsSettings: {
          enabled: true,
          provider: process.env.SMS_PROVIDER || "SIMULATED",
          senderId: "TheStageCafe",
          orderPlacedTemplate: "Hi {name}! Thank you for ordering at The Stage Cafe & Cake Bar. Order #{orderNo} (Total: LKR {total}) is now being prepared. We'll notify you once ready!",
          orderReadyTemplate: "Hi {name}! Your order #{orderNo} at The Stage Cafe & Cake Bar is READY! Enjoy your treat!"
        }
      },
      categories: [
        { id: "cat-coffee", name: "Specialty Coffee", station: "COFFEE_BAR" },
        { id: "cat-cakes", name: "Signature Cakes & Pastries", station: "CAKE_COUNTER" },
        { id: "cat-kitchen", name: "All-Day Brunch & Mains", station: "MAIN_KITCHEN" },
        { id: "cat-iced", name: "Iced Drinks & Frappes", station: "COFFEE_BAR" }
      ],
      menuItems: [
        { id: "item-1", sku: "COF-001", name: "The Stage Signature Cappuccino", categoryId: "cat-coffee", price: 950, description: "Double-shot house roast espresso with velvety steamed milk.", imageUrl: "", isAvailable: true },
        { id: "item-2", sku: "CAK-001", name: "Belgian Chocolate Fudge Cake", categoryId: "cat-cakes", price: 1350, description: "Rich dark chocolate ganache layered sponge slice.", imageUrl: "", isAvailable: true },
        { id: "item-3", sku: "CAK-002", name: "Classic Tiramisu Jar", categoryId: "cat-cakes", price: 1450, description: "Espresso-soaked savoiardi with mascarpone cream.", imageUrl: "", isAvailable: true },
        { id: "item-4", sku: "KIT-001", name: "Crispy Chicken & Waffle Stack", categoryId: "cat-kitchen", price: 2450, description: "Golden Belgian waffle topped with crispy fried chicken & maple glaze.", imageUrl: "", isAvailable: true }
      ],
      customers: [
        { id: "cust-1", fullName: "Kasun Perera", phone: "94771234567", email: "", loyaltyPoints: 45, totalOrders: 3, totalSpent: 4500, createdAt: new Date().toISOString() }
      ],
      inventory: [
        { id: "inv-1", name: "Roasted Arabica Coffee Beans", unit: "g", stock: 8500, reorderLevel: 2000, unitCost: 8.5 },
        { id: "inv-2", name: "Fresh Full Cream Milk", unit: "ml", stock: 18000, reorderLevel: 5000, unitCost: 0.45 },
        { id: "inv-3", name: "Belgian Dark Chocolate", unit: "g", stock: 4200, reorderLevel: 1500, unitCost: 6.2 }
      ],
      orders: [],
      messageLogs: []
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
    return initialData;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function saveDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// ============================================================================
// AUTOMATED SMS / WHATSAPP DISPATCHER (Sri Lanka Gateways + Simulation)
// ============================================================================
async function sendCustomerNotification({ db, order, customerName, customerPhone, type = 'ORDER_PLACED' }) {
  const cleanPhone = normalizeSriLankanPhone(customerPhone);
  if (!cleanPhone) return null;

  const settings = db.restaurant.smsSettings;
  const template = type === 'ORDER_READY' ? settings.orderReadyTemplate : settings.orderPlacedTemplate;
  const displayName = customerName && customerName.trim() ? customerName.trim() : 'Valued Guest';

  const messageText = template
    .replace('{name}', displayName)
    .replace('{orderNo}', order.orderNumber)
    .replace('{total}', Number(order.grandTotal).toLocaleString());

  let status = 'SENT (SIMULATED)';
  let providerResponse = 'Logged in local SMS simulator';

  // Live Sri Lankan SMS Gateway Integration (Notify.lk / Text.lk)
  if (settings.provider === 'NOTIFY_LK' && process.env.NOTIFYLK_API_KEY) {
    try {
      const params = new URLSearchParams({
        user_id: process.env.NOTIFYLK_USER_ID,
        api_key: process.env.NOTIFYLK_API_KEY,
        sender_id: process.env.NOTIFYLK_SENDER_ID || 'TheStageCafe',
        to: cleanPhone,
        message: messageText
      });
      const resp = await fetch(`https://app.notify.lk/api/v1/send?${params.toString()}`);
      const data = await resp.json();
      status = data.status === 'success' ? 'SENT' : 'FAILED';
      providerResponse = JSON.stringify(data);
    } catch (err) {
      status = 'FAILED';
      providerResponse = err.message;
    }
  } else if (settings.provider === 'TEXT_LK' && process.env.TEXTLK_API_TOKEN) {
    try {
      const resp = await fetch('https://app.text.lk/api/v3/sms/send', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.TEXTLK_API_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          recipient: cleanPhone,
          sender_id: process.env.TEXTLK_SENDER_ID || 'TheStageCafe',
          type: 'plain',
          message: messageText
        })
      });
      const data = await resp.json();
      status = data.status === 'success' ? 'SENT' : 'FAILED';
      providerResponse = JSON.stringify(data);
    } catch (err) {
      status = 'FAILED';
      providerResponse = err.message;
    }
  }

  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`;

  const logEntry = {
    id: uuidv4(),
    orderId: order.id,
    orderNumber: order.orderNumber,
    customerName: displayName,
    phone: cleanPhone,
    type,
    messageText,
    status,
    providerResponse,
    whatsappUrl,
    sentAt: new Date().toISOString()
  };

  db.messageLogs.unshift(logEntry);
  return logEntry;
}

// ============================================================================
// BOOTSTRAP & SETTINGS ENDPOINTS
// ============================================================================
app.get('/api/bootstrap', (req, res) => {
  const db = loadDB();
  res.json(db);
});

app.put('/api/settings/sms', (req, res) => {
  const db = loadDB();
  db.restaurant.smsSettings = { ...db.restaurant.smsSettings, ...req.body };
  saveDB(db);
  res.json(db.restaurant.smsSettings);
});

// ============================================================================
// CUSTOMERS CRM ENDPOINTS
// ============================================================================
app.get('/api/customers', (req, res) => {
  const db = loadDB();
  res.json(db.customers);
});

app.post('/api/customers', (req, res) => {
  const db = loadDB();
  const { fullName, phone, email, notes } = req.body;
  const cleanPhone = normalizeSriLankanPhone(phone);
  if (!fullName || !cleanPhone) {
    return res.status(400).json({ error: 'Customer name and valid phone number are required.' });
  }

  let existing = db.customers.find(c => c.phone === cleanPhone);
  if (existing) {
    existing.fullName = fullName;
    if (email !== undefined) existing.email = email;
    if (notes !== undefined) existing.notes = notes;
    saveDB(db);
    return res.json(existing);
  }

  const newCustomer = {
    id: uuidv4(),
    fullName,
    phone: cleanPhone,
    email: email || '',
    notes: notes || '',
    loyaltyPoints: 0,
    totalOrders: 0,
    totalSpent: 0,
    createdAt: new Date().toISOString()
  };
  db.customers.unshift(newCustomer);
  saveDB(db);
  res.status(201).json(newCustomer);
});

// ============================================================================
// MENU & PHOTO MANAGEMENT ENDPOINTS
// ============================================================================
app.post('/api/menu', upload.single('photo'), (req, res) => {
  const db = loadDB();
  const { name, sku, categoryId, price, description } = req.body;
  if (!name || !price || !categoryId) {
    return res.status(400).json({ error: 'Name, categoryId, and price are required.' });
  }

  const newItem = {
    id: uuidv4(),
    sku: sku || `STG-${Math.floor(1000 + Math.random() * 9000)}`,
    name,
    categoryId,
    price: parseFloat(price),
    description: description || '',
    imageUrl: req.file ? `/uploads/menu/${req.file.filename}` : '',
    isAvailable: true
  };
  db.menuItems.push(newItem);
  saveDB(db);
  res.status(201).json(newItem);
});

app.put('/api/menu/:id', upload.single('photo'), (req, res) => {
  const db = loadDB();
  const idx = db.menuItems.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Menu item not found' });

  const existing = db.menuItems[idx];
  const { name, sku, categoryId, price, description } = req.body;
  if (req.file && existing.imageUrl) {
    const oldPath = path.join(__dirname, 'public', existing.imageUrl);
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }

  db.menuItems[idx] = {
    ...existing,
    name: name ?? existing.name,
    sku: sku ?? existing.sku,
    categoryId: categoryId ?? existing.categoryId,
    price: price !== undefined ? parseFloat(price) : existing.price,
    description: description !== undefined ? description : existing.description,
    imageUrl: req.file ? `/uploads/menu/${req.file.filename}` : existing.imageUrl
  };
  saveDB(db);
  res.json(db.menuItems[idx]);
});

app.delete('/api/menu/:id', (req, res) => {
  const db = loadDB();
  const idx = db.menuItems.findIndex(i => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const [removed] = db.menuItems.splice(idx, 1);
  if (removed.imageUrl) {
    const imgPath = path.join(__dirname, 'public', removed.imageUrl);
    if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
  }
  saveDB(db);
  res.json({ deleted: true });
});

// ============================================================================
// POS ORDER CREATION + AUTO CUSTOMER UPSERT + AUTO SMS NOTIFICATION
// ============================================================================
app.post('/api/orders', async (req, res) => {
  const db = loadDB();
  const { orderType, tableNumber, items, paymentMethod, customerName, customerPhone, sendSms } = req.body;

  if (!items || !items.length) {
    return res.status(400).json({ error: 'Order must contain at least one item.' });
  }

  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const serviceCharge = orderType === 'DINE_IN' ? Math.round(subtotal * 0.10) : 0;
  const grandTotal = subtotal + serviceCharge;

  // Auto-save or update Customer in CRM when phone number is entered
  const cleanPhone = normalizeSriLankanPhone(customerPhone);
  let customerRecord = null;
  if (cleanPhone) {
    customerRecord = db.customers.find(c => c.phone === cleanPhone);
    const earnedPoints = Math.floor(grandTotal / 100);
    if (customerRecord) {
      if (customerName && customerName.trim()) customerRecord.fullName = customerName.trim();
      customerRecord.totalOrders += 1;
      customerRecord.totalSpent += grandTotal;
      customerRecord.loyaltyPoints += earnedPoints;
    } else {
      customerRecord = {
        id: uuidv4(),
        fullName: (customerName && customerName.trim()) || 'Walk-in Guest',
        phone: cleanPhone,
        email: '',
        loyaltyPoints: earnedPoints,
        totalOrders: 1,
        totalSpent: grandTotal,
        createdAt: new Date().toISOString()
      };
      db.customers.unshift(customerRecord);
    }
  }

  const order = {
    id: uuidv4(),
    orderNumber: `STG-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${String(db.orders.length + 1).padStart(4, '0')}`,
    orderType: orderType || 'DINE_IN',
    tableNumber: tableNumber || 'TAKEAWAY',
    customerId: customerRecord ? customerRecord.id : null,
    customerName: customerRecord ? customerRecord.fullName : (customerName || 'Walk-in Guest'),
    customerPhone: cleanPhone,
    items,
    subtotal,
    serviceCharge,
    grandTotal,
    paymentMethod: paymentMethod || 'CASH',
    status: 'PREPARING',
    createdAt: new Date().toISOString()
  };

  db.orders.unshift(order);

  // Send Automated Order Confirmation Message if Phone Provided
  let notification = null;
  if (cleanPhone && sendSms !== false) {
    notification = await sendCustomerNotification({
      db,
      order,
      customerName: order.customerName,
      customerPhone: cleanPhone,
      type: 'ORDER_PLACED'
    });
  }

  saveDB(db);
  res.status(201).json({ order, customer: customerRecord, notification });
});

// Mark Order Ready in KDS & Auto-Send "Order Ready" SMS to Customer
app.patch('/api/orders/:id/complete', async (req, res) => {
  const db = loadDB();
  const order = db.orders.find(o => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  order.status = 'COMPLETED';
  let notification = null;
  if (order.customerPhone) {
    notification = await sendCustomerNotification({
      db,
      order,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      type: 'ORDER_READY'
    });
  }
  saveDB(db);
  res.json({ order, notification });
});

// Inventory Update Endpoint
app.post('/api/inventory/restock', (req, res) => {
  const db = loadDB();
  const { id, addQty } = req.body;
  const item = db.inventory.find(i => i.id === id);
  if (!item) return res.status(404).json({ error: 'Material not found' });
  item.stock += Number(addQty || 0);
  saveDB(db);
  res.json(item);
});

app.listen(PORT, () => {
  console.log(`The Stage Cafe & Cake Bar Complete ERP & POS running on http://localhost:${PORT}`);
});
