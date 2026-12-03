USE lnd_chairs;

INSERT INTO roles(name) VALUES ('Super Administrator'),('Sales Manager'),('Inventory Manager'),('Support') ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO permissions(name) VALUES
('dashboard.view'),('products.manage'),('categories.manage'),('orders.manage'),('customers.manage'),
('inventory.manage'),('payments.manage'),('coupons.manage'),('reports.view'),('settings.manage')
ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.name='Super Administrator';

INSERT INTO admin_users(name,email,password_hash,role_id,status)
SELECT 'LND Administrator','admin@lndchairs.test','$2y$12$/HTZ5GD47kSC53t.uOYg8ercV9qSk.sn9qFlwzpxnQawTHyaNtAO6',r.id,'active'
FROM roles r WHERE r.name='Super Administrator'
ON DUPLICATE KEY UPDATE name=VALUES(name);

INSERT INTO categories(name,slug,is_active,sort_order) VALUES
('Executive Office Chairs','executive-office-chairs',1,1),
('Staff Office Chairs','staff-office-chairs',1,2),
('Ergonomic Work Chairs','ergonomic-work-chairs',1,3),
('High-Back Chairs','high-back-chairs',1,4),
('Customer Waiting Chairs','customer-waiting-chairs',1,5),
('Visitor & Guest Chairs','visitor-guest-chairs',1,6),
('Reception Area Chairs','reception-area-chairs',1,7),
('Conference Room Chairs','conference-room-chairs',1,8),
('Training Room Chairs','training-room-chairs',1,9),
('Cafeteria & Dining Chairs','cafeteria-dining-chairs',1,10),
('Gaming Office Chairs','gaming-office-chairs',1,11)
ON DUPLICATE KEY UPDATE name=VALUES(name);

INSERT INTO brands(name,slug,is_active) VALUES ('LND Chairs','lnd-chairs',1) ON DUPLICATE KEY UPDATE name=VALUES(name);

INSERT INTO coupons(code,type,value,min_order_amount,max_discount,usage_limit,is_active) VALUES
('LND10','percent',10,5000,2000,1000,1),
('WELCOME500','fixed',500,3000,NULL,1000,1)
ON DUPLICATE KEY UPDATE value=VALUES(value);

INSERT INTO shipping_zones(name,pincodes,is_active)
VALUES ('Tamil Nadu','[\"600060\",\"641004\",\"625001\"]',1)
ON DUPLICATE KEY UPDATE name=VALUES(name);

INSERT INTO shipping_rates(zone_id,method_code,name,base_rate,free_above,is_active)
SELECT id,'standard_tn','Standard Tamil Nadu Delivery',299,5000,1 FROM shipping_zones WHERE name='Tamil Nadu';
