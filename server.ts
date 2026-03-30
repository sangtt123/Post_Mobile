import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database('pos.db');
db.pragma('foreign_keys = ON');

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price INTEGER NOT NULL,
    category_id INTEGER,
    image_url TEXT,
    FOREIGN KEY (category_id) REFERENCES categories(id)
  );

  CREATE TABLE IF NOT EXISTS toppings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    total_price INTEGER NOT NULL,
    original_total_price INTEGER,
    manual_discount INTEGER DEFAULT 0,
    manual_discount_type TEXT DEFAULT 'fixed',
    payment_method TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', -- pending, paid, completed
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    price INTEGER NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS order_item_toppings (
    order_item_id INTEGER NOT NULL,
    topping_id INTEGER NOT NULL,
    FOREIGN KEY (order_item_id) REFERENCES order_items(id),
    FOREIGN KEY (topping_id) REFERENCES toppings(id)
  );

  CREATE TABLE IF NOT EXISTS product_toppings (
    product_id INTEGER NOT NULL,
    topping_id INTEGER NOT NULL,
    PRIMARY KEY (product_id, topping_id),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (topping_id) REFERENCES toppings(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS discounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL, -- 'percentage' or 'fixed'
    value INTEGER NOT NULL,
    start_date DATETIME,
    end_date DATETIME,
    is_active INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS product_discounts (
    product_id INTEGER NOT NULL,
    discount_id INTEGER NOT NULL,
    PRIMARY KEY (product_id, discount_id),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (discount_id) REFERENCES discounts(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS topping_discounts (
    topping_id INTEGER NOT NULL,
    discount_id INTEGER NOT NULL,
    PRIMARY KEY (topping_id, discount_id),
    FOREIGN KEY (topping_id) REFERENCES toppings(id) ON DELETE CASCADE,
    FOREIGN KEY (discount_id) REFERENCES discounts(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS admin_info (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    sdt TEXT NOT NULL,
    bank_name TEXT NOT NULL,
    bank_number TEXT NOT NULL
  );
`);

// Migration: Add columns to orders if they don't exist
const tableInfo = db.prepare("PRAGMA table_info(orders)").all() as any[];
const hasOriginalTotalPrice = tableInfo.some(column => column.name === 'original_total_price');
if (!hasOriginalTotalPrice) {
    try {
        db.prepare("ALTER TABLE orders ADD COLUMN original_total_price INTEGER").run();
    } catch (e) {
        console.error("Migration failed (original_total_price): ", e);
    }
}

const hasManualDiscount = tableInfo.some(column => column.name === 'manual_discount');
if (!hasManualDiscount) {
    try {
        db.prepare("ALTER TABLE orders ADD COLUMN manual_discount INTEGER DEFAULT 0").run();
    } catch (e) {
        console.error("Migration failed (manual_discount): ", e);
    }
}

const hasManualDiscountType = tableInfo.some(column => column.name === 'manual_discount_type');
if (!hasManualDiscountType) {
    try {
        db.prepare("ALTER TABLE orders ADD COLUMN manual_discount_type TEXT DEFAULT 'fixed'").run();
    } catch (e) {
        console.error("Migration failed (manual_discount_type): ", e);
    }
}

// Seed initial data if empty
const categoryCount = db.prepare('SELECT count(*) as count FROM categories').get() as { count: number };

if (categoryCount.count === 0) {

    const insertCategory = db.prepare('INSERT INTO categories (name) VALUES (?)');

    insertCategory.run('Trà Sữa');
    insertCategory.run('Latte');
    insertCategory.run('Nc Trái Cây');
    insertCategory.run('Cafe');
    insertCategory.run('Sữa Tươi');
    insertCategory.run('Ăn vặt');
    insertCategory.run('Topping');
    insertCategory.run('Đồng giá');

    const insertProduct = db.prepare(
        'INSERT INTO products (name, price, category_id) VALUES (?, ?, ?)'
    );

    // Trà Sữa
    insertProduct.run('Hồng Trà Sữa M', 20000, 1);
    insertProduct.run('Hồng Trà Sữa L', 24000, 1);

    insertProduct.run('Trà Sữa Truyền Thống M', 15000, 1);
    insertProduct.run('Trà Sữa Truyền Thống L', 18000, 1);

    insertProduct.run('Trà Sữa Hoa Đậu Biếc M', 20000, 1);
    insertProduct.run('Trà Sữa Hoa Đậu Biếc L', 24000, 1);

    insertProduct.run('Trà Sữa Lài Ngọc Hoa M', 19000, 1);
    insertProduct.run('Trà Sữa Lài Ngọc Hoa L', 23000, 1);

    insertProduct.run('Trà Sữa Khoai Môn M', 20000, 1);
    insertProduct.run('Trà Sữa Khoai Môn L', 23000, 1);

    insertProduct.run('Trà Sữa Thái Xanh M', 20000, 1);
    insertProduct.run('Trà Sữa Thái Xanh L', 23000, 1);

    // Latte
    insertProduct.run('Matcha Latte M', 20000, 2);
    insertProduct.run('Matcha Latte L', 23000, 2);

    insertProduct.run('Khoai Môn Latte M', 19000, 2);
    insertProduct.run('Khoai Môn Latte L', 22000, 2);

    insertProduct.run('Dâu Matcha M', 22000, 2);
    insertProduct.run('Dâu Matcha L', 25000, 2);

    insertProduct.run('Matcha Cold Whisk M', 24000, 2);
    insertProduct.run('Matcha Cold Whisk L', 27000, 2);

    insertProduct.run('Matcha Cold Whisk Kem Muối M', 25000, 2);
    insertProduct.run('Matcha Cold Whisk Kem Muối L', 28000, 2);

    // Nước Trái Cây
    insertProduct.run('Trà Tắc', 15000, 3);
    insertProduct.run('Trà Chanh', 15000, 3);
    insertProduct.run('Đào Cam Sả', 19000, 3);

    // Cafe
    insertProduct.run('Cafe Đen', 10000, 4);

    insertProduct.run('Cafe Sữa M', 12000, 4);
    insertProduct.run('Cafe Sữa L', 15000, 4);

    insertProduct.run('Cafe Sữa SG M', 15000, 4);
    insertProduct.run('Cafe Sữa SG L', 18000, 4);

    insertProduct.run('Cafe Muối M', 15000, 4);
    insertProduct.run('Cafe Muối L', 18000, 4);

    insertProduct.run('Cafe Kem Trứng Dừa Nướng M', 23000, 4);
    insertProduct.run('Cafe Kem Trứng Dừa Nướng L', 26000, 4);

    insertProduct.run('Bạc Xỉu', 18000, 4);

    // Sữa Tươi
    insertProduct.run('Sữa Tưới TCDD M', 20000, 5);
    insertProduct.run('Sữa Tưới TCDD L', 24000, 5);

    insertProduct.run('Sữa Tưới TCDD Kem Trứng Dừa Nướng M', 23000, 5);
    insertProduct.run('Sữa Tưới TCDD Kem Trứng Dừa Nướng L', 27000, 5);

    // Ăn vặt
    insertProduct.run('Chân Gà Sốt Thái M', 35000, 6);
    insertProduct.run('Chân Gà Sốt Thái L', 50000, 6);

    insertProduct.run('Mì Trộn Thường', 20000, 6);
    insertProduct.run('Mì Trộn Bò', 27000, 6);
    insertProduct.run('Mì Trộn Gà', 25000, 6);
    insertProduct.run('Ốc Luộc', 30000, 6);

    insertProduct.run('Mì Cay Gà', 39000, 6);
    insertProduct.run('Mì Cay Xúc Xích', 35000, 6);
    insertProduct.run('Mì Cay Bò', 42000, 6);

    insertProduct.run('Trân Châu Đen', 5000, 7);
    insertProduct.run('Trân Châu Trắng', 5000, 7);
    insertProduct.run('Kem Muối', 6000, 7);
    insertProduct.run('Kem Trứng', 6000, 7);
    insertProduct.run('Pudding Dưa Lưới Khoai Môn', 5000, 7);
    insertProduct.run('Kem Trứng Dừa Nướng', 7000, 7);
    insertProduct.run('Khúc Bạch', 7000, 7);
    insertProduct.run('Pudding Trứng', 7000, 7);

    insertProduct.run('Trà Sữa Truyền Thống M', 12000, 8);
    insertProduct.run('Trà Sữa Hoa Đậu Biếc M', 12000, 8);
    insertProduct.run('Trà Sữa Lài Ngọc Hoa M', 12000, 8);
    insertProduct.run('Trà Sữa Thái Xanh M', 12000, 8);
    insertProduct.run('Up Size', 4000, 8);


    // Admin info
    const insertAdminInfo = db.prepare(
        'INSERT INTO admin_info (name, sdt, bank_name, bank_number) VALUES (?, ?, ?, ?)'
    );
    insertAdminInfo.run('Cao Mai Trang', '0855756752', 'VIB', '855756752');

    // TOPPING
    const insertTopping = db.prepare(
        'INSERT INTO toppings (name, price) VALUES (?, ?)'
    );

    const tp1 = insertTopping.run('Trân Châu Đen', 5000).lastInsertRowid;
    const tp2 = insertTopping.run('Trân Châu Trắng', 5000).lastInsertRowid;
    const tp3 = insertTopping.run('Kem Muối', 6000).lastInsertRowid;
    const tp4 = insertTopping.run('Kem Trứng', 6000).lastInsertRowid;
    const tp5 = insertTopping.run('Pudding Dưa Lưới Khoai Môn', 5000).lastInsertRowid;
    const tp6 = insertTopping.run('Kem Trứng Dừa Nướng', 7000).lastInsertRowid;
    const tp7 = insertTopping.run('Khúc Bạch', 7000).lastInsertRowid;
    const tp8 = insertTopping.run('Pudding Trứng', 7000).lastInsertRowid;

    // Link topping cho đồ uống (category 1-5)
    const drinkProducts = db.prepare(
        'SELECT id FROM products WHERE category_id IN (1,2,3,4,5)'
    ).all() as { id: number }[];

    const toppingIds = [tp1, tp2, tp3, tp4, tp5, tp6, tp7, tp8];

    const insertProductTopping = db.prepare(
        'INSERT INTO product_toppings (product_id, topping_id) VALUES (?, ?)'
    );

    for (const p of drinkProducts) {
        for (const tId of toppingIds) {
            insertProductTopping.run(p.id, tId);
        }
    }
}

let activeOrderId: number | null = null;

async function startServer() {
    const app = express();
    const httpServer = createServer(app);
    const io = new Server(httpServer, {
        cors: {
            origin: "*",
            methods: ["GET", "POST"]
        }
    });

    io.on('connection', (socket) => {
        socket.on('draft_update', (data) => {
            socket.broadcast.emit('draft_updated', data);
        });
        socket.on('set_active_order', (orderId) => {
            activeOrderId = orderId;
            socket.broadcast.emit('active_order_changed', orderId);
        });
    });

    app.use(express.json());

    // API Routes
    app.get('/api/menu', (req, res) => {
        const products = db.prepare(`
      SELECT p.*, c.name as category_name,
      (SELECT json_group_array(topping_id) FROM product_toppings WHERE product_id = p.id) as topping_ids,
      (SELECT json_group_array(json_object('id', d.id, 'name', d.name, 'type', d.type, 'value', d.value)) 
       FROM product_discounts pd 
       JOIN discounts d ON pd.discount_id = d.id 
       WHERE pd.product_id = p.id AND d.is_active = 1) as discounts
      FROM products p 
      JOIN categories c ON p.category_id = c.id
    `).all();

        // Parse JSON strings to objects
        const parsedProducts = products.map((p: any) => ({
            ...p,
            topping_ids: JSON.parse(p.topping_ids || '[]'),
            discounts: JSON.parse(p.discounts || '[]')
        }));

        const toppings = db.prepare(`
      SELECT t.*,
      (SELECT json_group_array(json_object('id', d.id, 'name', d.name, 'type', d.type, 'value', d.value)) 
       FROM topping_discounts td 
       JOIN discounts d ON td.discount_id = d.id 
       WHERE td.topping_id = t.id AND d.is_active = 1) as discounts
      FROM toppings t
    `).all();

        const parsedToppings = toppings.map((t: any) => ({
            ...t,
            discounts: JSON.parse(t.discounts || '[]')
        }));

        const categories = db.prepare('SELECT * FROM categories').all();
        const discounts = db.prepare('SELECT * FROM discounts').all();
        res.json({ products: parsedProducts, toppings: parsedToppings, categories, discounts });
    });

    app.post('/api/orders', (req, res) => {
        const { items = [], totalPrice = 0, originalTotalPrice = 0, manualDiscount = 0, manualDiscountType = 'fixed', paymentMethod = 'cash' } = req.body;

        const transaction = db.transaction(() => {
            const info = db.prepare('INSERT INTO orders (total_price, original_total_price, manual_discount, manual_discount_type, payment_method) VALUES (?, ?, ?, ?, ?)').run(totalPrice, originalTotalPrice || totalPrice, manualDiscount, manualDiscountType, paymentMethod);
            const orderId = info.lastInsertRowid;

            for (const item of items) {
                const itemInfo = db.prepare('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)').run(
                    orderId, item.id || 0, item.quantity || 0, item.price || 0
                );
                const orderItemId = itemInfo.lastInsertRowid;

                if (item.toppings) {
                    for (const toppingId of item.toppings) {
                        db.prepare('INSERT INTO order_item_toppings (order_item_id, topping_id) VALUES (?, ?)').run(orderItemId, toppingId);
                    }
                }
            }
            return orderId;
        });

        try {
            const orderId = transaction();
            const newOrder = db.prepare(`
        SELECT o.*, 
        (SELECT json_group_array(json_object(
          'id', oi.id,
          'name', p.name,
          'quantity', oi.quantity,
          'price', oi.price,
          'toppings', (SELECT json_group_array(t.name) FROM order_item_toppings oit JOIN toppings t ON oit.topping_id = t.id WHERE oit.order_item_id = oi.id)
        )) FROM order_items oi JOIN products p ON oi.product_id = p.id WHERE oi.order_id = o.id) as items
        FROM orders o WHERE o.id = ?
      `).get(orderId) as any;

            newOrder.items = JSON.parse(newOrder.items);

            io.emit('new_order', newOrder);
            res.json({ success: true, orderId });
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: 'Failed to create order' });
        }
    });

    app.get('/api/orders', (req, res) => {
        const orders = db.prepare(`
      SELECT o.*, 
      (SELECT json_group_array(json_object(
        'id', oi.id,
        'name', p.name,
        'quantity', oi.quantity,
        'price', oi.price,
        'toppings', (SELECT json_group_array(t.name) FROM order_item_toppings oit JOIN toppings t ON oit.topping_id = t.id WHERE oit.order_item_id = oi.id)
      )) FROM order_items oi JOIN products p ON oi.product_id = p.id WHERE oi.order_id = o.id) as items
      FROM orders o
      ORDER BY o.created_at DESC
    `).all();

        orders.forEach((o: any) => {
            o.items = JSON.parse(o.items);
        });

        res.json({ orders, activeOrderId });
    });

    app.patch('/api/orders/:id/status', (req, res) => {
        const { id } = req.params;
        const { status } = req.body;
        db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id);

        if (status === 'completed' && activeOrderId === Number(id)) {
            activeOrderId = null;
            io.emit('active_order_changed', null);
        }

        io.emit('order_updated', { id: Number(id), status });
        res.json({ success: true });
    });

    app.put('/api/orders/:id', (req, res) => {
        const { id } = req.params;
        const { items = [], totalPrice = 0, originalTotalPrice = 0, manualDiscount = 0, manualDiscountType = 'fixed' } = req.body;

        const transaction = db.transaction(() => {
            // Update total price
            db.prepare('UPDATE orders SET total_price = ?, original_total_price = ?, manual_discount = ?, manual_discount_type = ? WHERE id = ?').run(totalPrice, originalTotalPrice || totalPrice, manualDiscount, manualDiscountType, id);

            // Delete old items and toppings
            const oldItems = db.prepare('SELECT id FROM order_items WHERE order_id = ?').all(id) as { id: number }[];
            for (const item of oldItems) {
                db.prepare('DELETE FROM order_item_toppings WHERE order_item_id = ?').run(item.id);
            }
            db.prepare('DELETE FROM order_items WHERE order_id = ?').run(id);

            // Insert new items
            for (const item of items) {
                const itemInfo = db.prepare('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)').run(
                    id, item.id || 0, item.quantity || 0, item.price || 0
                );
                const orderItemId = itemInfo.lastInsertRowid;

                if (item.toppings) {
                    for (const toppingId of item.toppings) {
                        db.prepare('INSERT INTO order_item_toppings (order_item_id, topping_id) VALUES (?, ?)').run(orderItemId, toppingId);
                    }
                }
            }
        });

        try {
            transaction();
            const updatedOrder = db.prepare(`
        SELECT o.*, 
        (SELECT json_group_array(json_object(
          'id', oi.id,
          'name', p.name,
          'quantity', oi.quantity,
          'price', oi.price,
          'toppings', (SELECT json_group_array(t.name) FROM order_item_toppings oit JOIN toppings t ON oit.topping_id = t.id WHERE oit.order_item_id = oi.id)
        )) FROM order_items oi JOIN products p ON oi.product_id = p.id WHERE oi.order_id = o.id) as items
        FROM orders o WHERE o.id = ?
      `).get(id) as any;

            updatedOrder.items = JSON.parse(updatedOrder.items);

            io.emit('order_updated', { id: Number(id), status: updatedOrder.status, order: updatedOrder });
            res.json({ success: true });
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: 'Failed to update order' });
        }
    });

    app.delete('/api/orders/:id', (req, res) => {
        const { id } = req.params;
        const transaction = db.transaction(() => {
            const items = db.prepare('SELECT id FROM order_items WHERE order_id = ?').all(id) as { id: number }[];
            for (const item of items) {
                db.prepare('DELETE FROM order_item_toppings WHERE order_item_id = ?').run(item.id);
            }
            db.prepare('DELETE FROM order_items WHERE order_id = ?').run(id);
            db.prepare('DELETE FROM orders WHERE id = ?').run(id);
        });

        try {
            transaction();
            if (activeOrderId === Number(id)) {
                activeOrderId = null;
                io.emit('active_order_changed', null);
            }
            io.emit('order_deleted', { id: Number(id) });
            res.json({ success: true });
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: 'Failed to delete order' });
        }
    });

    app.get('/api/revenue', (req, res) => {
        const stats = db.prepare(`
      SELECT 
        SUM(total_price) as total_revenue,
        COUNT(*) as total_orders,
        SUM(CASE WHEN status = 'completed' THEN total_price ELSE 0 END) as completed_revenue
      FROM orders
    `).get();
        res.json(stats);
    });

    app.get('/api/admin/stats', (req, res) => {
        // Daily stats (last 7 days)
        const daily = db.prepare(`
      SELECT date(created_at) as date, SUM(total_price) as revenue
      FROM orders
      WHERE status IN ('paid', 'completed')
      GROUP BY date(created_at)
      ORDER BY date DESC
      LIMIT 30
    `).all();

        // Weekly stats
        const weekly = db.prepare(`
      SELECT strftime('%Y-%W', created_at) as week, SUM(total_price) as revenue
      FROM orders
      WHERE status IN ('paid', 'completed')
      GROUP BY week
      ORDER BY week DESC
      LIMIT 12
    `).all();

        // Monthly stats
        const monthly = db.prepare(`
      SELECT strftime('%Y-%m', created_at) as month, SUM(total_price) as revenue
      FROM orders
      WHERE status IN ('paid', 'completed')
      GROUP BY month
      ORDER BY month DESC
      LIMIT 12
    `).all();

        // Yearly stats
        const yearly = db.prepare(`
      SELECT strftime('%Y', created_at) as year, SUM(total_price) as revenue
      FROM orders
      WHERE status IN ('paid', 'completed')
      GROUP BY year
      ORDER BY year DESC
    `).all();

        res.json({ daily, weekly, monthly, yearly });
    });

    // Admin: Add Product
    app.post('/api/admin/products', (req, res) => {
        const { name = '', price = 0, category_id = 1, topping_ids = [] } = req.body;
        const transaction = db.transaction(() => {
            const info = db.prepare('INSERT INTO products (name, price, category_id) VALUES (?, ?, ?)').run(name, price, category_id);
            const productId = info.lastInsertRowid;

            for (const toppingId of topping_ids) {
                db.prepare('INSERT INTO product_toppings (product_id, topping_id) VALUES (?, ?)').run(productId, toppingId);
            }
            return productId;
        });
        transaction();
        res.json({ success: true });
    });

    // Admin: Update Product
    app.put('/api/admin/products/:id', (req, res) => {
        const { id } = req.params;
        const { name, price, category_id, topping_ids = [] } = req.body;

        const transaction = db.transaction(() => {
            db.prepare('UPDATE products SET name = ?, price = ?, category_id = ? WHERE id = ?').run(name, price, category_id, id);

            // Update toppings
            db.prepare('DELETE FROM product_toppings WHERE product_id = ?').run(id);
            for (const toppingId of topping_ids) {
                db.prepare('INSERT INTO product_toppings (product_id, topping_id) VALUES (?, ?)').run(id, toppingId);
            }
        });
        transaction();
        res.json({ success: true });
    });

    // Admin: Delete Product
    app.delete('/api/admin/products/:id', (req, res) => {
        const { id } = req.params;
        // Check if product is in any orders
        const count = db.prepare('SELECT COUNT(*) as count FROM order_items WHERE product_id = ?').get(id) as { count: number };
        if (count.count > 0) {
            return res.status(400).json({ error: 'Không thể xóa món đã có trong đơn hàng. Hãy ẩn món thay vì xóa.' });
        }
        db.prepare('DELETE FROM products WHERE id = ?').run(id);
        res.json({ success: true });
    });

    // Admin: Add Topping
    app.post('/api/admin/toppings', (req, res) => {
        const { name = '', price = 0 } = req.body;
        db.prepare('INSERT INTO toppings (name, price) VALUES (?, ?)').run(name, price);
        res.json({ success: true });
    });

    // Admin: Delete Topping
    app.delete('/api/admin/toppings/:id', (req, res) => {
        const { id } = req.params;
        // Check if topping is in any orders
        const count = db.prepare('SELECT COUNT(*) as count FROM order_item_toppings WHERE topping_id = ?').get(id) as { count: number };
        if (count.count > 0) {
            return res.status(400).json({ error: 'Không thể xóa topping đã có trong đơn hàng.' });
        }
        db.prepare('DELETE FROM toppings WHERE id = ?').run(id);
        res.json({ success: true });
    });

    // Admin: Update Topping
    app.put('/api/admin/toppings/:id', (req, res) => {
        const { id } = req.params;
        const { name, price } = req.body;
        db.prepare('UPDATE toppings SET name = ?, price = ? WHERE id = ?').run(name, price, id);
        res.json({ success: true });
    });

    // Admin: Discounts
    app.get('/api/admin/discounts', (req, res) => {
        const discounts = db.prepare('SELECT * FROM discounts').all();
        res.json(discounts);
    });

    app.post('/api/admin/discounts', (req, res) => {
        const { name, type, value, is_active = 1 } = req.body;
        db.prepare('INSERT INTO discounts (name, type, value, is_active) VALUES (?, ?, ?, ?)').run(name, type, value, is_active);
        res.json({ success: true });
    });

    app.put('/api/admin/discounts/:id', (req, res) => {
        const { id } = req.params;
        const { name, type, value, is_active } = req.body;
        db.prepare('UPDATE discounts SET name = ?, type = ?, value = ?, is_active = ? WHERE id = ?').run(name, type, value, is_active, id);
        res.json({ success: true });
    });

    app.delete('/api/admin/discounts/:id', (req, res) => {
        const { id } = req.params;
        try {
            // With foreign_keys = ON and ON DELETE CASCADE, this will also clean up
            // product_discounts and topping_discounts
            db.prepare('DELETE FROM discounts WHERE id = ?').run(id);
            res.json({ success: true });
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: 'Lỗi khi xóa chương trình giảm giá' });
        }
    });

    // Admin: Link Discount to Products
    app.post('/api/admin/discounts/:id/products', (req, res) => {
        const { id } = req.params;
        const { product_ids = [] } = req.body;
        const transaction = db.transaction(() => {
            db.prepare('DELETE FROM product_discounts WHERE discount_id = ?').run(id);
            for (const productId of product_ids) {
                db.prepare('INSERT INTO product_discounts (product_id, discount_id) VALUES (?, ?)').run(productId, id);
            }
        });
        transaction();
        res.json({ success: true });
    });

    app.post('/api/admin/discounts/:id/toppings', (req, res) => {
        const { id } = req.params;
        const { topping_ids = [] } = req.body;
        const transaction = db.transaction(() => {
            db.prepare('DELETE FROM topping_discounts WHERE discount_id = ?').run(id);
            for (const toppingId of topping_ids) {
                db.prepare('INSERT INTO topping_discounts (topping_id, discount_id) VALUES (?, ?)').run(toppingId, id);
            }
        });
        transaction();
        res.json({ success: true });
    });

    // Admin: admin info
    app.get('/api/admin/admin_info', (req, res) => {
        const discounts = db.prepare('SELECT * FROM admin_info').all();
        res.json(discounts);
    });

    // Admin: Update admin info
    app.put('/api/admin/admin_info/:id', (req, res) => {
        const { id } = req.params;
        const { name, sdt, bank_name, bank_number } = req.body;
        db.prepare('UPDATE admin_info SET name = ?, sdt = ?, bank_name = ?, bank_number = ? WHERE id = ?').run(name, sdt, bank_name, bank_number, id);
        res.json({ success: true });
    });

    // Vite middleware for development
    if (process.env.NODE_ENV !== 'production') {
        const vite = await createViteServer({
            server: { middlewareMode: true },
            appType: 'spa',
        });
        app.use(vite.middlewares);
    } else {
        app.use(express.static(path.join(__dirname, 'dist')));
        app.get('*', (req, res) => {
            res.sendFile(path.join(__dirname, 'dist', 'index.html'));
        });
    }

    const PORT = 3000;
    httpServer.listen(PORT, '0.0.0.0', () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
}

startServer();
