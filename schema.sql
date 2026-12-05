-- ============================================================================
-- THE STAGE CAFE & CAKE BAR — Complete ERP & POS Schema (v2)
-- Includes: Customers CRM, SMS/WhatsApp Order Notifications, Menu Photos,
--           KOT Routing, Recipe BOM Inventory, and Double-Entry Accounting
-- ============================================================================

CREATE TABLE branches (
    id UUID PRIMARY KEY,
    name VARCHAR(100) NOT NULL DEFAULT 'The Stage Cafe & Cake Bar',
    address TEXT,
    phone VARCHAR(30),
    tax_registration_no VARCHAR(50),
    currency_code VARCHAR(3) DEFAULT 'LKR',
    is_active BOOLEAN DEFAULT TRUE
);

CREATE TABLE users (
    id UUID PRIMARY KEY,
    branch_id UUID REFERENCES branches(id),
    full_name VARCHAR(100) NOT NULL,
    pin_code VARCHAR(10),
    email VARCHAR(150) UNIQUE,
    password_hash TEXT,
    role VARCHAR(30) NOT NULL -- 'OWNER', 'MANAGER', 'CASHIER', 'WAITER', 'CHEF', 'BARISTA', 'PASTRY_CHEF'
);

-- Customer CRM & Loyalty
CREATE TABLE customers (
    id UUID PRIMARY KEY,
    branch_id UUID REFERENCES branches(id),
    full_name VARCHAR(150) NOT NULL,
    phone VARCHAR(20) UNIQUE NOT NULL, -- Normalized Sri Lankan format e.g., 94771234567
    email VARCHAR(150),
    loyalty_points INT DEFAULT 0,
    total_orders INT DEFAULT 0,
    total_spent DECIMAL(12, 2) DEFAULT 0.00,
    notes TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE categories (
    id UUID PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    kitchen_station VARCHAR(50) NOT NULL -- 'COFFEE_BAR', 'CAKE_COUNTER', 'MAIN_KITCHEN'
);

CREATE TABLE menu_items (
    id UUID PRIMARY KEY,
    category_id UUID REFERENCES categories(id),
    sku VARCHAR(50) UNIQUE,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    base_price DECIMAL(10, 2) NOT NULL,
    image_url TEXT,
    tax_rate DECIMAL(5, 2) DEFAULT 0.00,
    is_available BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE item_modifiers (
    id UUID PRIMARY KEY,
    menu_item_id UUID REFERENCES menu_items(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    price_delta DECIMAL(10, 2) DEFAULT 0.00
);

CREATE TABLE raw_materials (
    id UUID PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    base_unit VARCHAR(20) NOT NULL,
    reorder_level DECIMAL(10, 3) DEFAULT 0,
    average_unit_cost DECIMAL(10, 4) DEFAULT 0
);

CREATE TABLE branch_inventory (
    branch_id UUID REFERENCES branches(id),
    raw_material_id UUID REFERENCES raw_materials(id),
    quantity_on_hand DECIMAL(12, 3) DEFAULT 0,
    PRIMARY KEY (branch_id, raw_material_id)
);

CREATE TABLE recipes (
    id UUID PRIMARY KEY,
    menu_item_id UUID REFERENCES menu_items(id) ON DELETE CASCADE,
    raw_material_id UUID REFERENCES raw_materials(id),
    quantity_required DECIMAL(10, 3) NOT NULL
);

CREATE TABLE stock_movements (
    id UUID PRIMARY KEY,
    branch_id UUID REFERENCES branches(id),
    raw_material_id UUID REFERENCES raw_materials(id),
    movement_type VARCHAR(30) NOT NULL,
    quantity_change DECIMAL(12, 3) NOT NULL,
    unit_cost DECIMAL(10, 4),
    reference_id UUID,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE restaurant_tables (
    id UUID PRIMARY KEY,
    branch_id UUID REFERENCES branches(id),
    table_number VARCHAR(20) NOT NULL,
    capacity INT,
    status VARCHAR(20) DEFAULT 'AVAILABLE'
);

CREATE TABLE orders (
    id UUID PRIMARY KEY,
    order_number VARCHAR(30) UNIQUE NOT NULL,
    branch_id UUID REFERENCES branches(id),
    customer_id UUID REFERENCES customers(id) NULL,
    customer_name VARCHAR(150),
    customer_phone VARCHAR(20),
    table_id UUID REFERENCES restaurant_tables(id) NULL,
    waiter_id UUID REFERENCES users(id),
    order_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) DEFAULT 'OPEN',
    subtotal DECIMAL(10, 2) NOT NULL,
    service_charge DECIMAL(10, 2) DEFAULT 0.00,
    tax_total DECIMAL(10, 2) DEFAULT 0.00,
    discount_total DECIMAL(10, 2) DEFAULT 0.00,
    grand_total DECIMAL(10, 2) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE order_items (
    id UUID PRIMARY KEY,
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id UUID REFERENCES menu_items(id),
    quantity INT NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    modifiers_json JSONB,
    kot_status VARCHAR(20) DEFAULT 'PENDING',
    notes TEXT
);

CREATE TABLE payments (
    id UUID PRIMARY KEY,
    order_id UUID REFERENCES orders(id),
    payment_method VARCHAR(30) NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    transaction_ref VARCHAR(100),
    paid_at TIMESTAMP DEFAULT NOW()
);

-- Automated SMS / WhatsApp Notification Logs
CREATE TABLE notification_logs (
    id UUID PRIMARY KEY,
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    customer_id UUID REFERENCES customers(id) NULL,
    channel VARCHAR(20) NOT NULL, -- 'SMS', 'WHATSAPP'
    recipient_phone VARCHAR(20) NOT NULL,
    message_text TEXT NOT NULL,
    provider_status VARCHAR(30) DEFAULT 'QUEUED', -- 'QUEUED', 'SENT', 'FAILED'
    provider_response TEXT,
    sent_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE chart_of_accounts (
    id UUID PRIMARY KEY,
    code VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    account_type VARCHAR(20) NOT NULL
);

CREATE TABLE journal_entries (
    id UUID PRIMARY KEY,
    branch_id UUID REFERENCES branches(id),
    entry_date DATE NOT NULL,
    description TEXT,
    reference_type VARCHAR(30),
    reference_id UUID
);

CREATE TABLE journal_lines (
    id UUID PRIMARY KEY,
    journal_entry_id UUID REFERENCES journal_entries(id) ON DELETE CASCADE,
    account_id UUID REFERENCES chart_of_accounts(id),
    debit DECIMAL(12, 2) DEFAULT 0.00,
    credit DECIMAL(12, 2) DEFAULT 0.00
);

-- ============================================================================
-- PERFORMANCE INDEXES
-- ============================================================================
CREATE INDEX idx_users_branch_pin ON users(branch_id, pin_code);
CREATE INDEX idx_customers_phone ON customers(phone);
CREATE INDEX idx_customers_name ON customers(full_name);
CREATE INDEX idx_menu_items_category_avail ON menu_items(category_id, is_available);
CREATE INDEX idx_tables_branch_status ON restaurant_tables(branch_id, status);
CREATE INDEX idx_orders_branch_status ON orders(branch_id, status);
CREATE INDEX idx_orders_customer_id ON orders(customer_id);
CREATE INDEX idx_orders_table_active ON orders(table_id) WHERE status IN ('OPEN', 'PREPARING', 'SERVED');
CREATE INDEX idx_orders_branch_created_at ON orders(branch_id, created_at DESC);
CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_order_items_kot_pending ON order_items(kot_status) WHERE kot_status IN ('PENDING', 'SENT_TO_KITCHEN', 'COOKING');
CREATE INDEX idx_notification_logs_order ON notification_logs(order_id);
CREATE INDEX idx_stock_movements_branch_mat_date ON stock_movements(branch_id, raw_material_id, created_at DESC);
