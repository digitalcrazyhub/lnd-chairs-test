<?php

use App\Core\Auth;
use App\Core\Database;
use App\Core\Response;
use App\Core\Validator;

$fail = function (string $message, int $status = 422, array $extra = []) {
    return Response::json(array_merge(['ok' => false, 'error' => 'validation_error', 'message' => $message], $extra), $status);
};
$db = static function () {
    return Database::connection();
};
$sessionKey = session_id() ?: '';

// Cross-site and CSRF protection for cookie-authenticated mutations.
$router->add('GET', '/api/csrf', function () {
    if (empty($_SESSION['csrf_token'])) $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    return Response::json(['ok' => true, 'csrf_token' => $_SESSION['csrf_token']]);
});
$validateMutation = function ($request) use ($fail) {
    if (in_array(strtoupper($request->method), ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        $host = $_SERVER['HTTP_HOST'] ?? '';
        if ($origin !== '' && parse_url($origin, PHP_URL_HOST) !== parse_url('http://' . $host, PHP_URL_HOST)) {
            return $fail('Cross-site request blocked.', 403);
        }
        $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        if (!empty($_SESSION['csrf_token']) && !hash_equals((string)$_SESSION['csrf_token'], (string)$token)) {
            return $fail('Invalid CSRF token.', 419);
        }
    }
    return null;
};

$router->add('GET', '/api/search', function ($request) use ($db, $sessionKey) {
    $q = trim((string)($request->query['q'] ?? ''));
    $category = trim((string)($request->query['category'] ?? ''));
    $sql = 'SELECT p.id,p.name,p.slug,p.sku,p.sale_price,p.regular_price,p.status,c.name AS category,c.slug AS category_slug
            FROM products p LEFT JOIN categories c ON c.id=p.category_id
            WHERE p.status="published"';
    $params = [];
    if ($q !== '') { $sql .= ' AND (p.name LIKE ? OR p.sku LIKE ? OR p.description LIKE ?)'; $like = "%$q%"; $params[] = $like; $params[] = $like; $params[] = $like; }
    if ($category !== '') { $sql .= ' AND c.slug=?'; $params[] = $category; }
    $sql .= ' ORDER BY p.is_featured DESC,p.id DESC LIMIT 8';
    $pdo = $db(); $st = $pdo->prepare($sql); $st->execute($params);
    return Response::json(['ok' => true, 'items' => $st->fetchAll()]);
});

$router->add('GET', '/api/products', function ($request) use ($db) {
    $page = max(1, (int)($request->query['page'] ?? 1));
    $limit = min(100, max(1, (int)($request->query['limit'] ?? 24)));
    $offset = ($page - 1) * $limit;
    $where = ['p.status="published"']; $params = [];
    if (!empty($request->query['category'])) { $where[]='c.slug=?'; $params[]=$request->query['category']; }
    if (!empty($request->query['brand'])) { $where[]='b.slug=?'; $params[]=$request->query['brand']; }
    if (!empty($request->query['q'])) { $where[]='(p.name LIKE ? OR p.sku LIKE ?)'; $params[]='%'.$request->query['q'].'%'; $params[]='%'.$request->query['q'].'%'; }
    $whereSql = implode(' AND ', $where);
    $pdo=$db();
    $count=$pdo->prepare("SELECT COUNT(*) FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id WHERE $whereSql");
    $count->execute($params); $total=(int)$count->fetchColumn();
    $st=$pdo->prepare("SELECT p.*,c.name AS category,c.slug AS category_slug,b.name AS brand
        FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id
        WHERE $whereSql ORDER BY p.is_featured DESC,p.id DESC LIMIT $limit OFFSET $offset");
    $st->execute($params);
    return Response::json(['ok'=>true,'items'=>$st->fetchAll(),'pagination'=>['page'=>$page,'limit'=>$limit,'total'=>$total,'pages'=>(int)ceil($total/$limit)]]);
});

$router->add('GET', '/api/products/{id}', function ($request, $params) use ($db) {
    $pdo=$db(); $value=$params['id'];
    $st=$pdo->prepare("SELECT p.*,c.name AS category,c.slug AS category_slug,b.name AS brand FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id WHERE p.status='published' AND (p.id=? OR p.slug=?)");
    $st->execute([(int)$value,$value]); $product=$st->fetch();
    if (!$product) return Response::json(['ok'=>false,'error'=>'not_found','message'=>'Product not found.'],404);
    $vs=$pdo->prepare('SELECT * FROM product_variations WHERE product_id=? AND is_active=1');
    $vs->execute([$product['id']]); $product['variations']=$vs->fetchAll();
    $im=$pdo->prepare('SELECT * FROM product_images WHERE product_id=? ORDER BY sort_order,id');
    $im->execute([$product['id']]); $product['images']=$im->fetchAll();
    return Response::json(['ok'=>true,'product'=>$product]);
});

$router->add('GET', '/api/products/quick-view', function ($request) use ($db) {
    $vid=(int)($request->query['variant_id'] ?? 0);
    $pdo=$db(); $st=$pdo->prepare('SELECT v.*,p.name,p.slug,p.status FROM product_variations v JOIN products p ON p.id=v.product_id WHERE v.id=?');
    $st->execute([$vid]); $variant=$st->fetch();
    if (!$variant) return Response::json(['ok'=>false,'error'=>'not_found','message'=>'Chair details unavailable.'],404);
    return Response::json(['ok'=>true,'product'=>$variant]);
});

$router->add('POST', '/api/products/{slug}/reviews', function ($request,$params) use ($db,$fail,$validateMutation) {
    if ($blocked=$validateMutation($request)) return $blocked;
    $author=trim((string)$request->input('author_name','')); $comment=trim((string)$request->input('comment',''));
    $rating=(int)$request->input('rating',5); $rating=max(1,min(5,$rating));
    if (mb_strlen($author)<2 || mb_strlen($comment)<5) return $fail('Please enter your name and review comment.');
    $pdo=$db(); $st=$pdo->prepare('SELECT id FROM products WHERE slug=?'); $st->execute([$params['slug']]); $product=$st->fetch();
    if (!$product) return $fail('Product not found.',404);
    $st=$pdo->prepare('INSERT INTO reviews(product_id,user_id,author_name,city,rating,comment,status) VALUES(?,?,?,?,?,?,?)');
    $st->execute([$product['id'],Auth::customer()['id']??null,$author,trim((string)$request->input('city','Tamil Nadu')),$rating,$comment,'pending']);
    return Response::json(['ok'=>true,'message'=>'Thank you! Your review has been submitted for moderation.']);
});

$router->add('GET', '/api/categories', function () use ($db) {
    $st=$db()->query('SELECT * FROM categories WHERE is_active=1 ORDER BY sort_order,name');
    return Response::json(['ok'=>true,'items'=>$st->fetchAll()]);
});

$router->add('POST', '/api/newsletter', function ($request) use ($db,$fail,$validateMutation) {
    if ($blocked=$validateMutation($request)) return $blocked;
    $email=trim((string)$request->input('email',''));
    if (!Validator::email($email)) return $fail('Please enter a valid email address.');
    try { $st=$db()->prepare('INSERT IGNORE INTO newsletters(email) VALUES(?)'); $st->execute([$email]); }
    catch (Throwable $e) { return $fail('Could not subscribe at this time.',500); }
    return Response::json(['ok'=>true,'message'=>'Thank you for subscribing!']);
});

$router->add('POST', '/api/wholesale-enquiry', function ($request) use ($db,$fail,$validateMutation) {
    if ($blocked=$validateMutation($request)) return $blocked;
    $name=trim((string)$request->input('contact_name','')); $phone=preg_replace('/\D+/','',(string)$request->input('phone',''));
    if (mb_strlen($name)<2 || strlen($phone)<10) return $fail('Please provide your contact name and 10-digit mobile number.');
    $number='ENQ-'.$db()->query('SELECT YEAR(CURDATE())')->fetchColumn().'-'.str_pad((string)random_int(1,999),3,'0',STR_PAD_LEFT);
    $st=$db()->prepare('INSERT INTO wholesale_enquiries(enquiry_number,contact_name,company_name,phone,email,gstin,quantity,category,delivery_district,delivery_pincode,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
    $st->execute([$number,$name,trim((string)$request->input('company_name','')),$phone,trim((string)$request->input('email','')),trim((string)$request->input('gstin','')),(int)$request->input('quantity',20),trim((string)$request->input('category','All Categories')),trim((string)$request->input('delivery_district','Tamil Nadu')),trim((string)$request->input('delivery_pincode','')),trim((string)$request->input('notes',''))]);
    return Response::json(['ok'=>true,'enquiry_number'=>$number,'message'=>"Thank you {$name}! Wholesale enquiry {$number} has been recorded."]);
});

$router->add('POST', '/api/pincode-check', function ($request) use ($fail) {
    $pincode=trim((string)$request->input('pincode',$request->query['pincode']??''));
    if (!preg_match('/^\d{6}$/',$pincode)) return $fail('Enter a valid 6-digit Indian pincode.');
    $prefix=(int)substr($pincode,0,3);
    if ($prefix<600 || $prefix>643) return $fail('Currently we deliver only within Tamil Nadu serviceable pincodes.');
    return Response::json(['ok'=>true,'serviceable'=>true,'pincode'=>$pincode,'district'=>'Tamil Nadu','zone'=>'Tamil Nadu']);
});

// Customer authentication
$router->add('POST', '/api/auth/register', function ($request) use ($db,$fail,$validateMutation) {
    if ($blocked=$validateMutation($request)) return $blocked;
    $name=trim((string)$request->input('full_name',$request->input('name','')));
    $email=strtolower(trim((string)$request->input('email','')));
    $phone=preg_replace('/\D+/','',(string)$request->input('phone',''));
    $password=(string)$request->input('password','');
    if (mb_strlen($name)<2 || !Validator::email($email) || strlen($phone)<10 || strlen($password)<8)
        return $fail('Please provide a name, valid email, 10-digit mobile number, and 8-character password.');
    $pdo=$db();
    $check=$pdo->prepare('SELECT id FROM users WHERE email=?'); $check->execute([$email]);
    if ($check->fetch()) return $fail('An account with this email already exists.',409);
    $hash=password_hash($password,PASSWORD_DEFAULT);
    $st=$pdo->prepare('INSERT INTO users(full_name,email,phone,password_hash) VALUES(?,?,?,?)');
    $st->execute([$name,$email,$phone,$hash]); $id=(int)$pdo->lastInsertId();
    $customer=['id'=>$id,'full_name'=>$name,'email'=>$email,'phone'=>$phone];
    Auth::loginCustomer($customer);
    return Response::json(['ok'=>true,'customer'=>$customer,'message'=>'Account created successfully.']);
});

$router->add('POST', '/api/auth/login', function ($request) use ($db,$fail,$validateMutation) {
    if ($blocked=$validateMutation($request)) return $blocked;
    $identity=strtolower(trim((string)$request->input('identity',$request->input('email',''))));
    $password=(string)$request->input('password','');
    $pdo=$db();
    $st=$pdo->prepare('SELECT * FROM users WHERE email=? OR phone=? LIMIT 1');
    $st->execute([$identity,$identity]); $user=$st->fetch();
    if (!$user || !password_verify($password,$user['password_hash'])) return $fail('Invalid email/mobile or password.',401);
    $customer=['id'=>(int)$user['id'],'full_name'=>$user['full_name'],'email'=>$user['email'],'phone'=>$user['phone']];
    Auth::loginCustomer($customer);
    return Response::json(['ok'=>true,'customer'=>$customer,'redirect'=>'/account','message'=>'Signed in successfully.']);
});

$router->add('POST', '/api/auth/logout', function ($request) use ($validateMutation) {
    if ($blocked=$validateMutation($request)) return $blocked;
    Auth::logout();
    return Response::json(['ok'=>true,'redirect'=>'/','message'=>'Signed out successfully.']);
});
$router->add('GET', '/api/auth/me', function () {
    $customer=Auth::customer();
    return Response::json($customer ? ['ok'=>true,'customer'=>$customer] : ['ok'=>false,'error'=>'unauthenticated','message'=>'Not signed in.'], $customer ? 200 : 401);
});

$router->add('POST', '/api/auth/forgot-password', function ($request) use ($db,$fail,$validateMutation) {
    if ($blocked=$validateMutation($request)) return $blocked;
    $email=strtolower(trim((string)$request->input('email','')));
    if (!Validator::email($email)) return $fail('Please enter a valid email address.');
    $pdo=$db(); $st=$pdo->prepare('SELECT id FROM users WHERE email=?'); $st->execute([$email]); $user=$st->fetch();
    if ($user) {
        $token=bin2hex(random_bytes(32));
        $hash=hash('sha256',$token);
        $ins=$pdo->prepare('INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES(?,?,DATE_ADD(NOW(),INTERVAL 1 HOUR))');
        $ins->execute([(int)$user['id'],$hash]);
        // Mail delivery is supplied by EmailService/configuration; never expose the token in production.
    }
    return Response::json(['ok'=>true,'message'=>'If an account exists, password reset instructions have been sent.']);
});

$router->add('POST', '/api/auth/reset-password', function ($request) use ($db,$fail,$validateMutation) {
    if ($blocked=$validateMutation($request)) return $blocked;
    $token=(string)$request->input('token',''); $password=(string)$request->input('password','');
    if (strlen($token)!==64 || strlen($password)<8) return $fail('Invalid reset token or password.');
    $pdo=$db(); $hash=hash('sha256',$token);
    $pdo->beginTransaction();
    $st=$pdo->prepare('SELECT user_id FROM password_reset_tokens WHERE token_hash=? AND used_at IS NULL AND expires_at>NOW() FOR UPDATE');
    $st->execute([$hash]); $row=$st->fetch();
    if (!$row) { $pdo->rollBack(); return $fail('The reset link is invalid or expired.',400); }
    $upd=$pdo->prepare('UPDATE users SET password_hash=? WHERE id=?'); $upd->execute([password_hash($password,PASSWORD_DEFAULT),(int)$row['user_id']]);
    $pdo->prepare('UPDATE password_reset_tokens SET used_at=NOW() WHERE token_hash=?')->execute([$hash]);
    $pdo->commit();
    return Response::json(['ok'=>true,'message'=>'Your password has been reset.']);
});

// Cart helpers
$cartForSession = function () use ($db,$sessionKey) {
    $pdo=$db(); $customer=Auth::customer();
    if ($customer) {
        $st=$pdo->prepare('SELECT * FROM carts WHERE user_id=?'); $st->execute([(int)$customer['id']]); $cart=$st->fetch();
        if (!$cart) { $pdo->prepare('INSERT INTO carts(user_id) VALUES(?)')->execute([(int)$customer['id']]); $cart=['id'=>(int)$pdo->lastInsertId(),'coupon_code'=>null]; }
    } else {
        $st=$pdo->prepare('SELECT * FROM carts WHERE session_id=?'); $st->execute([$sessionKey]); $cart=$st->fetch();
        if (!$cart) { $pdo->prepare('INSERT INTO carts(session_id) VALUES(?)')->execute([$sessionKey]); $cart=['id'=>(int)$pdo->lastInsertId(),'coupon_code'=>null]; }
    }
    return $cart;
};
$cartPayload = function () use ($db,$cartForSession) {
    $cart=$cartForSession(); $pdo=$db();
    $st=$pdo->prepare('SELECT ci.quantity AS qty,ci.variation_id,v.sku,v.name AS variation_label,v.price,v.compare_at_price,v.stock_qty,p.id AS product_id,p.name,p.slug,p.regular_price,p.sale_price
        FROM cart_items ci JOIN product_variations v ON v.id=ci.variation_id JOIN products p ON p.id=v.product_id WHERE ci.cart_id=?');
    $st->execute([(int)$cart['id']]); $rows=$st->fetchAll();
    $items=[];$subtotal=0.0;
    foreach($rows as $r){ $price=(float)($r['price']!==null?$r['price']:($r['sale_price']!==null?$r['sale_price']:$r['regular_price'])); $qty=(int)$r['qty']; $line=$price*$qty;$subtotal+=$line;
        $items[]=['variant_id'=>(int)$r['variation_id'],'qty'=>$qty,'quantity'=>$qty,'name'=>$r['name'],'sku'=>$r['sku'],'variant_label'=>$r['variation_label'],'price'=>$price,'line_total'=>$line,'slug'=>$r['slug'],'in_stock'=>(int)$r['stock_qty']>0];
    }
    $discount=0.0;
    if (!empty($cart['coupon_code'])) {
        $co=$pdo->prepare('SELECT * FROM coupons WHERE code=? AND is_active=1'); $co->execute([$cart['coupon_code']]); $coupon=$co->fetch();
        if ($coupon && $subtotal>= (float)$coupon['min_order_amount']) {
            $discount=$coupon['type']==='percent' ? $subtotal*((float)$coupon['value']/100) : (float)$coupon['value'];
            if ($coupon['max_discount']!==null) $discount=min($discount,(float)$coupon['max_discount']);
        }
    }
    $discount=min($discount,$subtotal); $shipping=$subtotal>=5000||$subtotal===0.0?0.0:299.0; $taxIncluded=round(($subtotal-$discount)*18/118,2); $total=round($subtotal-$discount+$shipping,2);
    return ['items'=>$items,'subtotal'=>round($subtotal,2),'discount'=>round($discount,2),'shipping'=>$shipping,'taxIncluded'=>$taxIncluded,'total'=>$total,'coupon_code'=>$cart['coupon_code']];
};

$router->add('GET','/api/cart',function() use ($cartPayload){ return Response::json(['ok'=>true,'cart'=>$cartPayload()]); });
$router->add('POST','/api/cart/items',function($request) use($db,$cartForSession,$cartPayload,$fail,$validateMutation){
    if ($blocked=$validateMutation($request)) return $blocked;
    $vid=(int)$request->input('variation_id',0); $qty=max(1,(int)$request->input('quantity',1)); $pdo=$db();
    $v=$pdo->prepare('SELECT id,stock_qty FROM product_variations WHERE id=? AND is_active=1'); $v->execute([$vid]); $variation=$v->fetch();
    if (!$variation) return $fail('Selected chair variation not found.',404);
    if ((int)$variation['stock_qty']<$qty) return $fail('Only '.$variation['stock_qty'].' unit(s) available.');
    $cart=$cartForSession(); $pdo->beginTransaction();
    $st=$pdo->prepare('INSERT INTO cart_items(cart_id,variation_id,quantity) VALUES(?,?,?) ON DUPLICATE KEY UPDATE quantity=quantity+VALUES(quantity)');
    $st->execute([$cart['id'],$vid,$qty]);
    $pdo->commit();
    return Response::json(['ok'=>true,'cart'=>$cartPayload()]);
});
$router->add('POST','/api/cart/items/update',function($request) use($db,$cartForSession,$cartPayload,$fail,$validateMutation){
    if ($blocked=$validateMutation($request)) return $blocked;
    $vid=(int)$request->input('variation_id',0); $qty=max(0,(int)$request->input('quantity',0)); $cart=$cartForSession(); $pdo=$db();
    if ($qty===0) $pdo->prepare('DELETE FROM cart_items WHERE cart_id=? AND variation_id=?')->execute([$cart['id'],$vid]);
    else {
        $v=$pdo->prepare('SELECT stock_qty FROM product_variations WHERE id=?'); $v->execute([$vid]); $variation=$v->fetch();
        if (!$variation || (int)$variation['stock_qty']<$qty) return $fail('Requested quantity is not available.');
        $pdo->prepare('UPDATE cart_items SET quantity=? WHERE cart_id=? AND variation_id=?')->execute([$qty,$cart['id'],$vid]);
    }
    return Response::json(['ok'=>true,'cart'=>$cartPayload()]);
});
$router->add('POST','/api/cart/items/remove',function($request) use($db,$cartForSession,$cartPayload,$validateMutation){
    if ($blocked=$validateMutation($request)) return $blocked;
    $vid=(int)$request->input('variation_id',0); $cart=$cartForSession();
    $db()->prepare('DELETE FROM cart_items WHERE cart_id=? AND variation_id=?')->execute([$cart['id'],$vid]);
    return Response::json(['ok'=>true,'cart'=>$cartPayload()]);
});
$router->add('POST','/api/cart/items/variant',function($request) use($db,$cartForSession,$cartPayload,$fail,$validateMutation){
    if ($blocked=$validateMutation($request)) return $blocked;
    $old=(int)$request->input('old_variation_id',0); $new=(int)$request->input('new_variation_id',0); $pdo=$db();
    $v=$pdo->prepare('SELECT stock_qty FROM product_variations WHERE id=? AND is_active=1'); $v->execute([$new]); $variation=$v->fetch();
    if (!$variation) return $fail('Selected variation is unavailable.',404);
    $cart=$cartForSession(); $pdo->beginTransaction();
    $oldRow=$pdo->prepare('SELECT quantity FROM cart_items WHERE cart_id=? AND variation_id=?'); $oldRow->execute([$cart['id'],$old]); $qty=(int)(($oldRow->fetch()['quantity'])??1);
    $pdo->prepare('DELETE FROM cart_items WHERE cart_id=? AND variation_id=?')->execute([$cart['id'],$old]);
    $pdo->prepare('INSERT INTO cart_items(cart_id,variation_id,quantity) VALUES(?,?,?) ON DUPLICATE KEY UPDATE quantity=LEAST(quantity+VALUES(quantity),?)')->execute([$cart['id'],$new,min($qty,(int)$variation['stock_qty']), (int)$variation['stock_qty']]);
    $pdo->commit();
    return Response::json(['ok'=>true,'cart'=>$cartPayload()]);
});
$router->add('POST','/api/cart/coupon',function($request) use($db,$cartForSession,$cartPayload,$fail,$validateMutation){
    if ($blocked=$validateMutation($request)) return $blocked;
    $code=strtoupper(trim((string)$request->input('code',''))); $pdo=$db();
    $co=$pdo->prepare('SELECT * FROM coupons WHERE code=? AND is_active=1'); $co->execute([$code]); $coupon=$co->fetch();
    if (!$coupon) return $fail('Coupon code not recognized.');
    $cart=$cartForSession(); $payload=$cartPayload();
    if ((float)$payload['subtotal']<(float)$coupon['min_order_amount']) return $fail('Coupon requires a minimum order amount.');
    $pdo->prepare('UPDATE carts SET coupon_code=? WHERE id=?')->execute([$code,(int)$cart['id']]);
    return Response::json(['ok'=>true,'cart'=>$cartPayload()]);
});
$router->add('POST','/api/cart/coupon/remove',function($request) use($db,$cartForSession,$cartPayload,$validateMutation,$fail){
    if ($blocked=$validateMutation($request)) return $blocked;
    $cart=$cartForSession(); $db()->prepare('UPDATE carts SET coupon_code=NULL WHERE id=?')->execute([(int)$cart['id']]); return Response::json(['ok'=>true,'cart'=>$cartPayload()]);
});

$wishForSession=function() use($db,$sessionKey){
    $pdo=$db(); $customer=Auth::customer();
    if($customer){ $st=$pdo->prepare('SELECT * FROM wishlists WHERE user_id=?');$st->execute([(int)$customer['id']]);$w=$st->fetch();if(!$w){$pdo->prepare('INSERT INTO wishlists(user_id) VALUES(?)')->execute([(int)$customer['id']]);$w=['id'=>(int)$pdo->lastInsertId()];}}
    else{$st=$pdo->prepare('SELECT * FROM wishlists WHERE session_id=?');$st->execute([$sessionKey]);$w=$st->fetch();if(!$w){$pdo->prepare('INSERT INTO wishlists(session_id) VALUES(?)')->execute([$sessionKey]);$w=['id'=>(int)$pdo->lastInsertId()];}}
    return $w;
};
$wishlistPayload=function() use($db,$wishForSession){
    $w=$wishForSession();$st=$db()->prepare('SELECT v.*,p.name,p.slug,p.regular_price,p.sale_price FROM wishlist_items wi JOIN product_variations v ON v.id=wi.variation_id JOIN products p ON p.id=v.product_id WHERE wi.wishlist_id=?');
    $st->execute([(int)$w['id']]);$items=$st->fetchAll();return ['items'=>$items];
};

$router->add('GET','/api/wishlist',function() use($wishlistPayload){return Response::json(['ok'=>true,'wishlist'=>$wishlistPayload(),'items'=>$wishlistPayload()['items']]);});
$router->add('POST','/api/wishlist/toggle',function($request) use($db,$wishForSession,$wishlistPayload,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;
    $vid=(int)$request->input('variation_id',0);$pdo=$db();$check=$pdo->prepare('SELECT id FROM product_variations WHERE id=?');$check->execute([$vid]);if(!$check->fetch())return $fail('Variation not found.',404);
    $w=$wishForSession();$exists=$pdo->prepare('SELECT 1 FROM wishlist_items WHERE wishlist_id=? AND variation_id=?');$exists->execute([(int)$w['id'],$vid]);
    if($exists->fetch())$pdo->prepare('DELETE FROM wishlist_items WHERE wishlist_id=? AND variation_id=?')->execute([(int)$w['id'],$vid]);
    else$pdo->prepare('INSERT INTO wishlist_items(wishlist_id,variation_id) VALUES(?,?)')->execute([(int)$w['id'],$vid]);
    $payload=$wishlistPayload();return Response::json(['ok'=>true,'wishlist'=>$payload,'items'=>$payload['items']]);
});
$router->add('POST','/api/wishlist/move-to-cart',function($request) use($db,$wishForSession,$wishlistPayload,$cartForSession,$cartPayload,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;
    $vid=(int)$request->input('variation_id',0);$pdo=$db();$v=$pdo->prepare('SELECT stock_qty FROM product_variations WHERE id=? AND is_active=1');$v->execute([$vid]);$variation=$v->fetch();if(!$variation||!(int)$variation['stock_qty'])return $fail('Item is currently out of stock.');
    $cart=$cartForSession();$pdo->prepare('INSERT INTO cart_items(cart_id,variation_id,quantity) VALUES(?,?,1) ON DUPLICATE KEY UPDATE quantity=quantity+1')->execute([(int)$cart['id'],$vid]);
    $w=$wishForSession();$pdo->prepare('DELETE FROM wishlist_items WHERE wishlist_id=? AND variation_id=?')->execute([(int)$w['id'],$vid]);
    $payload=$wishlistPayload();return Response::json(['ok'=>true,'cart'=>$cartPayload(),'wishlist'=>$payload,'items'=>$payload['items']]);
});

$router->add('POST','/api/checkout/quote',function($request) use($cartPayload){
    $snap=$cartPayload();$quote=['subtotal'=>$snap['subtotal'],'discount'=>$snap['discount'],'shipping'=>$snap['shipping'],'tax'=>$snap['taxIncluded'],'total'=>$snap['total']];
    return Response::json(['ok'=>true,'quote'=>$quote,'payment_eligibility'=>['razorpay'=>true,'cod'=>true]]);
});

$router->add('POST','/api/checkout/place-order',function($request) use($db,$cartForSession,$cartPayload,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;
    $snap=$cartPayload();if(count($snap['items'])===0)return $fail('Your cart is empty.');
    $pdo=$db();$cart=$cartForSession();
    $pdo->beginTransaction();
    try{
        foreach($snap['items'] as $item){
            $check=$pdo->prepare('SELECT stock_qty FROM product_variations WHERE id=? FOR UPDATE');$check->execute([(int)$item['variant_id']]);$row=$check->fetch();
            if(!$row||(int)$row['stock_qty']<(int)$item['qty'])throw new RuntimeException('Insufficient stock for '.$item['name']);
            $pdo->prepare('UPDATE product_variations SET stock_qty=stock_qty-? WHERE id=?')->execute([(int)$item['qty'],(int)$item['variant_id']]);
            $pdo->prepare('INSERT INTO inventory_transactions(variation_id,change_qty,reason,reference_type) VALUES(?,-?,\'order placement\',\'order\')')->execute([(int)$item['variant_id'],(int)$item['qty']]);
        }
        $customer=Auth::customer();$number='LND-'.date('Y').'-'.str_pad((string)random_int(1,99999),5,'0',STR_PAD_LEFT);
        $method=strtolower((string)$request->input('payment_method','cod'));if(!in_array($method,['cod','razorpay'],true))$method='cod';
        $ins=$pdo->prepare('INSERT INTO orders(order_number,user_id,order_status,payment_status,payment_method,subtotal,discount,shipping,tax_included,total,courier,tracking_code) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
        $ins->execute([$number,$customer['id']??null,'confirmed',$method==='razorpay'?'pending':'pending',$method,$snap['subtotal'],$snap['discount'],$snap['shipping'],$snap['taxIncluded'],$snap['total'],'ANG Direct Tamil Nadu Fleet','TN-FREIGHT-'.random_int(10000,99999)]);
        $orderId=(int)$pdo->lastInsertId();
        foreach($snap['items'] as $item){
            $pdo->prepare('INSERT INTO order_items(order_id,variation_id,name,sku,quantity,unit_price,line_total) VALUES(?,?,?,?,?,?,?)')->execute([$orderId,(int)$item['variant_id'],$item['name'],$item['sku'],(int)$item['qty'],$item['price'],$item['line_total']]);
        }
        $ship=['recipient_name'=>(string)$request->input('ship_name',$request->input('customer_name','Customer')),'phone'=>(string)$request->input('ship_phone',$request->input('customer_phone','')),'address_line1'=>(string)$request->input('ship_line1',''),'address_line2'=>(string)$request->input('ship_line2',''),'city'=>(string)$request->input('ship_city','Chennai'),'district'=>(string)$request->input('ship_district','Chennai'),'state'=>'Tamil Nadu','pincode'=>(string)$request->input('ship_pincode','600060')];
        foreach(['shipping'=>$ship,'billing'=>$ship] as $type=>$address){
            $pdo->prepare('INSERT INTO order_addresses(order_id,address_type,recipient_name,phone,address_line1,address_line2,city,district,state,pincode) VALUES(?,?,?,?,?,?,?,?,?,?)')->execute([$orderId,$type,$address['recipient_name'],$address['phone'],$address['address_line1'],$address['address_line2'],$address['city'],$address['district'],$address['state'],$address['pincode']]);
        }
        $pdo->prepare('DELETE FROM cart_items WHERE cart_id=?')->execute([(int)$cart['id']]);$pdo->prepare('UPDATE carts SET coupon_code=NULL WHERE id=?')->execute([(int)$cart['id']]);
        $pdo->commit();
    }catch(Throwable $e){$pdo->rollBack();return $fail($e->getMessage(),422);}
    $order=['order_number'=>$number,'order_status'=>'confirmed','payment_method'=>$method,'payment_status'=>'pending','subtotal'=>$snap['subtotal'],'discount'=>$snap['discount'],'shipping'=>$snap['shipping'],'tax_included'=>$snap['taxIncluded'],'total'=>$snap['total'],'items'=>$snap['items']];
    return Response::json(['ok'=>true,'order'=>$order,'payment_method'=>$method,'redirect'=>'/orders/'.$number.'/confirmation']);
});

$router->add('GET','/api/orders',function() use($db,$fail){
    $customer=Auth::customer();if(!$customer)return $fail('Authentication required.',401);
    $st=$db()->prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC');$st->execute([(int)$customer['id']]);$orders=$st->fetchAll();return Response::json(['ok'=>true,'orders'=>$orders,'items'=>$orders]);
});

$router->add('GET','/api/orders/{id}',function($request,$params) use($db,$fail){
    $customer=Auth::customer();if(!$customer)return $fail('Authentication required.',401);
    $pdo=$db();$st=$pdo->prepare('SELECT * FROM orders WHERE (id=? OR order_number=?) AND user_id=?');$st->execute([$params['id'],$params['id'],(int)$customer['id']]);$order=$st->fetch();if(!$order)return $fail('Order not found.',404);
    $oi=$pdo->prepare('SELECT * FROM order_items WHERE order_id=?');$oi->execute([(int)$order['id']]);$order['items']=$oi->fetchAll();
    $oa=$pdo->prepare('SELECT * FROM order_addresses WHERE order_id=?');$oa->execute([(int)$order['id']]);$order['addresses']=$oa->fetchAll();
    return Response::json(['ok'=>true,'order'=>$order]);
});
$router->add('GET','/api/orders/track/{order_number}',function($request,$params) use($db,$fail){
    $st=$db()->prepare('SELECT order_number,order_status,courier,tracking_code,created_at FROM orders WHERE order_number=?');$st->execute([$params['order_number']]);$order=$st->fetch();if(!$order)return $fail('Order not found.',404);
    return Response::json(['ok'=>true,'tracking'=>$order]);
});
$router->add('POST','/orders/{order_number}/cancel',function($request,$params) use($db,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;$customer=Auth::customer();if(!$customer)return $fail('Authentication required.',401);
    $st=$db()->prepare("UPDATE orders SET order_status='cancelled' WHERE order_number=? AND user_id=? AND order_status NOT IN ('cancelled','delivered')");$st->execute([$params['order_number'],(int)$customer['id']]);
    return Response::json(['ok'=>true,'message'=>'Order cancelled.']);
});

// Customer account and address management
$router->add('GET','/api/account/profile',function()use($db,$fail){$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$st=$db()->prepare('SELECT id,full_name,email,phone,status,created_at FROM users WHERE id=?');$st->execute([(int)$c['id']]);return Response::json(['ok'=>true,'profile'=>$st->fetch()]);});
$router->add('POST','/api/account/profile',function($request)use($db,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);
    $name=trim((string)$request->input('full_name',$request->input('name','')));$phone=preg_replace('/\D+/','',(string)$request->input('phone',''));
    if(mb_strlen($name)<2)return $fail('Please enter your full name.');
    $db()->prepare('UPDATE users SET full_name=?,phone=? WHERE id=?')->execute([$name,$phone,(int)$c['id']]);$_SESSION['customer']['full_name']=$name;$_SESSION['customer']['phone']=$phone;
    return Response::json(['ok'=>true,'message'=>'Profile updated.']);
});
$router->add('GET','/api/account/addresses',function()use($db,$fail){$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$st=$db()->prepare('SELECT * FROM addresses WHERE user_id=? ORDER BY is_default_shipping DESC,id DESC');$st->execute([(int)$c['id']]);$addresses=$st->fetchAll();return Response::json(['ok'=>true,'addresses'=>$addresses,'items'=>$addresses]);});
$router->add('POST','/api/account/addresses',function($request)use($db,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);
    $required=Validator::required($request->body,['recipient_name','address_line1','pincode']);if($required)return $fail('Please complete the address fields.',422,['errors'=>$required]);
    $st=$db()->prepare('INSERT INTO addresses(user_id,label,recipient_name,phone,address_line1,address_line2,city,district,state,pincode,is_default_shipping,is_default_billing) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
    $st->execute([(int)$c['id'],$request->input('label','Address'),$request->input('recipient_name'),$request->input('phone',''),$request->input('address_line1'),$request->input('address_line2',''),$request->input('city',''),$request->input('district',''),$request->input('state','Tamil Nadu'),$request->input('pincode'),(int)$request->input('is_default_shipping',0),(int)$request->input('is_default_billing',0)]);
    return Response::json(['ok'=>true,'address_id'=>(int)$db()->lastInsertId(),'message'=>'Address saved.']);
});
$router->add('POST','/api/account/addresses/{id}/update',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$pdo=$db();$st=$pdo->prepare('UPDATE addresses SET label=?,recipient_name=?,phone=?,address_line1=?,address_line2=?,city=?,district=?,state=?,pincode=? WHERE id=? AND user_id=?');$st->execute([$request->input('label','Address'),$request->input('recipient_name'),$request->input('phone',''),$request->input('address_line1'),$request->input('address_line2',''),$request->input('city',''),$request->input('district',''),$request->input('state','Tamil Nadu'),$request->input('pincode'),(int)$params['id'],(int)$c['id']]);return Response::json(['ok'=>true,'message'=>'Address updated.']);});
$router->add('POST','/api/account/addresses/{id}/delete',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$db()->prepare('DELETE FROM addresses WHERE id=? AND user_id=?')->execute([(int)$params['id'],(int)$c['id']]);return Response::json(['ok'=>true,'message'=>'Address removed.']);});
$router->add('POST','/api/account/addresses/{id}/default',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$pdo=$db();$pdo->prepare('UPDATE addresses SET is_default_shipping=0,is_default_billing=0 WHERE user_id=?')->execute([(int)$c['id']]);$pdo->prepare('UPDATE addresses SET is_default_shipping=1,is_default_billing=1 WHERE id=? AND user_id=?')->execute([(int)$params['id'],(int)$c['id']]);return Response::json(['ok'=>true,'message'=>'Default address updated.']);});

// Admin authentication and operations
$router->add('POST','/admin/login',function($request)use($db,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;$email=strtolower(trim((string)$request->input('email',$request->input('identity',''))));$password=(string)$request->input('password','');
    $pdo=$db();$st=$pdo->prepare('SELECT au.*,r.name AS role_name FROM admin_users au LEFT JOIN roles r ON r.id=au.role_id WHERE au.email=? AND au.status="active"');$st->execute([$email]);$admin=$st->fetch();
    if(!$admin||!password_verify($password,$admin['password_hash']))return $fail('Invalid admin credentials.',401);
    session_regenerate_id(true);$_SESSION['admin']=['id'=>(int)$admin['id'],'name'=>$admin['name'],'email'=>$admin['email'],'role'=>$admin['role_name']??'Administrator'];
    return Response::json(['ok'=>true,'admin'=>$_SESSION['admin'],'redirect'=>'/admin','message'=>'Admin signed in successfully.']);
});
$router->add('POST','/admin/logout',function($request)use($validateMutation){if($blocked=$validateMutation($request))return $blocked;unset($_SESSION['admin']);session_regenerate_id(true);return Response::json(['ok'=>true,'redirect'=>'/admin/login']);});
$router->add('GET','/api/admin/dashboard',function()use($db,$fail){if(!Auth::admin())return $fail('Admin authentication required.',401);$pdo=$db();$stats=['products'=>(int)$pdo->query('SELECT COUNT(*) FROM products')->fetchColumn(),'orders'=>(int)$pdo->query('SELECT COUNT(*) FROM orders')->fetchColumn(),'customers'=>(int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn(),'revenue'=>(float)$pdo->query('SELECT COALESCE(SUM(total),0) FROM orders')->fetchColumn(),'low_stock'=>(int)$pdo->query('SELECT COUNT(*) FROM product_variations WHERE stock_qty<=5')->fetchColumn()];return Response::json(['ok'=>true,'stats'=>$stats]);});
$router->add('GET','/api/admin/products',function($request)use($db,$fail){if(!Auth::admin())return $fail('Admin authentication required.',401);$st=$db()->query('SELECT p.*,c.name AS category,b.name AS brand FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id ORDER BY p.id DESC');$products=$st->fetchAll();return Response::json(['ok'=>true,'products'=>$products,'items'=>$products]);});
$router->add('POST','/admin/products',function($request)use($db,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);
    $name=trim((string)$request->input('name',''));$slug=trim((string)$request->input('slug',''));if($name==='')return $fail('Product name is required.');
    $slug=$slug!==''?$slug:strtolower(trim(preg_replace('/[^A-Za-z0-9]+/','-', $name),'-'));
    $sku=trim((string)$request->input('sku',''))?:'SKU-'.strtoupper(bin2hex(random_bytes(4)));
    $regular=(float)$request->input('regular_price',$request->input('price',0));$sale=$request->input('sale_price');$sale=$sale===null||$sale===''?null:(float)$sale;
    $st=$db()->prepare('INSERT INTO products(name,slug,sku,short_description,description,regular_price,sale_price,status,is_featured,allow_razorpay,allow_cod) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
    $st->execute([$name,$slug,$sku,$request->input('short_description',''),$request->input('description',''),$regular,$sale,$request->input('status','published')==='draft'?'draft':'published',(int)$request->input('is_featured',0),(int)$request->input('allow_razorpay',1),(int)$request->input('allow_cod',1)]);
    $id=(int)$db()->lastInsertId();$stock=(int)$request->input('stock_qty',0);$vs=$db()->prepare('INSERT INTO product_variations(product_id,sku,name,price,stock_qty,is_active) VALUES(?,?,?,?,?,1)');
    $vs->execute([$id,$sku.'-STD','Standard',$sale??$regular,$stock]);$vid=(int)$db()->lastInsertId();$db()->prepare('INSERT IGNORE INTO inventory(variation_id,quantity) VALUES(?,?)')->execute([$vid,$stock]);
    return Response::json(['ok'=>true,'product_id'=>$id,'message'=>'Product saved successfully.']);
});
$router->add('PUT','/api/admin/products/{id}',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$pdo=$db();$st=$pdo->prepare('UPDATE products SET name=COALESCE(?,name),description=COALESCE(?,description),regular_price=COALESCE(?,regular_price),sale_price=?,status=COALESCE(?,status),is_featured=COALESCE(?,is_featured) WHERE id=?');$st->execute([$request->input('name'),$request->input('description'),$request->input('regular_price'),$request->input('sale_price'),$request->input('status'),$request->input('is_featured'),(int)$params['id']]);return Response::json(['ok'=>true,'message'=>'Product updated.']);});
$router->add('DELETE','/api/admin/products/{id}',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$db()->prepare('UPDATE products SET status="archived" WHERE id=?')->execute([(int)$params['id']]);return Response::json(['ok'=>true,'message'=>'Product deleted.']);});
$router->add('GET','/api/admin/orders',function()use($db,$fail){if(!Auth::admin())return $fail('Admin authentication required.',401);$st=$db()->query('SELECT * FROM orders ORDER BY id DESC');$orders=$st->fetchAll();return Response::json(['ok'=>true,'orders'=>$orders,'items'=>$orders]);});
$router->add('GET','/api/admin/customers',function()use($db,$fail){if(!Auth::admin())return $fail('Admin authentication required.',401);$st=$db()->query('SELECT id,full_name,email,phone,status,created_at FROM users ORDER BY id DESC');$items=$st->fetchAll();return Response::json(['ok'=>true,'customers'=>$items,'items'=>$items]);});
$router->add('GET','/api/admin/inventory',function()use($db,$fail){if(!Auth::admin())return $fail('Admin authentication required.',401);$st=$db()->query('SELECT v.*,p.name,p.sku FROM product_variations v JOIN products p ON p.id=v.product_id ORDER BY v.stock_qty ASC');$items=$st->fetchAll();return Response::json(['ok'=>true,'inventory'=>$items,'items'=>$items]);});
$router->add('GET','/api/admin/reports',function()use($db,$fail){if(!Auth::admin())return $fail('Admin authentication required.',401);$sales=(float)$db()->query('SELECT COALESCE(SUM(total),0) FROM orders')->fetchColumn();$count=(int)$db()->query('SELECT COUNT(*) FROM orders')->fetchColumn();return Response::json(['ok'=>true,'sales'=>['total'=>$sales,'orders'=>$count]]);});
$router->add('POST','/admin/settings',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$pdo=$db();foreach($request->body as $key=>$value){if(is_scalar($value)){$st=$pdo->prepare('INSERT INTO settings(`key`,`value`) VALUES(?,?) ON DUPLICATE KEY UPDATE `value`=VALUES(`value`)');$st->execute([(string)$key,(string)$value]);}}return Response::json(['ok'=>true,'message'=>'Settings saved.']);});

// Razorpay-compatible payment lifecycle
$router->add('POST','/api/payments/create',function($request)use($db,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;$number=(string)$request->input('order_number','');$pdo=$db();$st=$pdo->prepare('SELECT * FROM orders WHERE order_number=?');$st->execute([$number]);$order=$st->fetch();if(!$order)return $fail('Order not found.',404);
    $key=getenv('RAZORPAY_KEY_ID')?:'';$secret=getenv('RAZORPAY_KEY_SECRET')?:'';if($key===''||$secret==='')return $fail('Razorpay credentials are not configured.',503);
    $providerOrderId='order_'.bin2hex(random_bytes(10));$pdo->prepare('INSERT INTO payments(order_id,provider,provider_order_id,amount,currency,status) VALUES(?,?,?,?,?,?)')->execute([(int)$order['id'],'razorpay',$providerOrderId,(float)$order['total'],'INR','created']);
    return Response::json(['ok'=>true,'razorpay_options'=>['key'=>$key,'amount'=>(int)round((float)$order['total']*100),'currency'=>'INR','name'=>'LND Chairs','order_id'=>$providerOrderId],'verify_url'=>'/api/payments/verify','failed_url'=>'/api/payments/failed','order'=>$order]);
});
$router->add('POST','/api/payments/verify',function($request)use($db,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;$providerOrder=(string)$request->input('razorpay_order_id','');$paymentId=(string)$request->input('razorpay_payment_id','');$signature=(string)$request->input('razorpay_signature','');
    $secret=getenv('RAZORPAY_KEY_SECRET')?:'';$expected=$secret!==''&&$providerOrder!==''&&$paymentId!==''?hash_hmac('sha256',$providerOrder.'|'.$paymentId,$secret):'';
    if($secret===''||$expected===''||!hash_equals($expected,$signature))return $fail('Payment signature verification failed.',400);
    $pdo=$db();$st=$pdo->prepare('SELECT * FROM payments WHERE provider_order_id=?');$st->execute([$providerOrder]);$payment=$st->fetch();if(!$payment)return $fail('Payment record not found.',404);
    $pdo->prepare('UPDATE payments SET provider_payment_id=?,signature=?,status="paid" WHERE id=?')->execute([$paymentId,$signature,(int)$payment['id']]);$pdo->prepare('UPDATE orders SET payment_status="paid" WHERE id=?')->execute([(int)$payment['order_id']]);
    return Response::json(['ok'=>true,'message'=>'Payment verified and marked paid.']);
});
$router->add('POST','/api/payments/failed',function($request)use($db,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;$number=(string)$request->input('order_number','');$pdo=$db();$st=$pdo->prepare('SELECT id FROM orders WHERE order_number=?');$st->execute([$number]);$order=$st->fetch();if($order){$pdo->prepare('UPDATE orders SET payment_status="failed" WHERE id=?')->execute([(int)$order['id']]);}
    return Response::json(['ok'=>true,'message'=>'Payment failure recorded.']);
});
$router->add('POST','/api/payments/webhook',function($request)use($db,$fail){
    $secret=getenv('RAZORPAY_KEY_SECRET')?:'';$raw=file_get_contents('php://input');$received=$_SERVER['HTTP_X_RAZORPAY_SIGNATURE']??'';$expected=$secret!==''?hash_hmac('sha256',$raw,$secret):'';if($secret===''||!hash_equals($expected,$received))return $fail('Invalid webhook signature.',400);
    $payload=json_decode($raw,true)?:[];$paymentEntity=$payload['payload']['payment']['entity']??[];$providerOrder=(string)($paymentEntity['order_id']??'');$providerPayment=(string)($paymentEntity['id']??'');if($providerOrder){$pdo=$db();$st=$pdo->prepare('UPDATE payments SET provider_payment_id=?,status=?,payload=? WHERE provider_order_id=?');$st->execute([$providerPayment,$paymentEntity['status']??'processed',json_encode($payload),$providerOrder]);}
    return Response::json(['ok'=>true]);
});

// Quotations
$router->add('GET','/api/account/quotations',function()use($db,$fail){$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$st=$db()->prepare('SELECT * FROM quotations WHERE user_id=? ORDER BY id DESC');$st->execute([(int)$c['id']]);$items=$st->fetchAll();return Response::json(['ok'=>true,'quotations'=>$items,'items'=>$items]);});
$router->add('GET','/api/account/quotations/{id}',function($request,$params)use($db,$fail){$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$pdo=$db();$st=$pdo->prepare('SELECT * FROM quotations WHERE (id=? OR quote_number=?) AND user_id=?');$st->execute([$params['id'],$params['id'],(int)$c['id']]);$quote=$st->fetch();if(!$quote)return $fail('Quotation not found.',404);$it=$pdo->prepare('SELECT * FROM quotation_items WHERE quotation_id=?');$it->execute([(int)$quote['id']]);$quote['items']=$it->fetchAll();return Response::json(['ok'=>true,'quotation'=>$quote]);});
$router->add('POST','/api/account/quotations/{id}/approve',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$db()->prepare("UPDATE quotations SET status='approved' WHERE (id=? OR quote_number=?) AND user_id=?")->execute([(int)$params['id'],$params['id'],(int)$c['id']]);return Response::json(['ok'=>true,'message'=>'Quotation approved.']);});

// Compatibility aliases used by the existing HTML forms
$router->add('POST','/login',function($request)use($db,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;$identity=strtolower(trim((string)$request->input('identity',$request->input('email',''))));$password=(string)$request->input('password','');
    $st=$db()->prepare('SELECT * FROM users WHERE email=? OR phone=? LIMIT 1');$st->execute([$identity,$identity]);$user=$st->fetch();
    if(!$user||!password_verify($password,$user['password_hash']))return $fail('Invalid email/mobile or password.',401);
    $customer=['id'=>(int)$user['id'],'full_name'=>$user['full_name'],'email'=>$user['email'],'phone'=>$user['phone']];Auth::loginCustomer($customer);
    return Response::json(['ok'=>true,'customer'=>$customer,'redirect'=>'/account','message'=>'Signed in successfully.']);
});
$router->add('POST','/register',function($request)use($db,$fail,$validateMutation){
    if($blocked=$validateMutation($request))return $blocked;$name=trim((string)$request->input('full_name',''));$email=strtolower(trim((string)$request->input('email','')));$phone=preg_replace('/\D+/','',(string)$request->input('phone',''));$password=(string)$request->input('password','');
    if(mb_strlen($name)<2||!Validator::email($email)||strlen($phone)<10||strlen($password)<8)return $fail('Please complete the registration fields.');
    $pdo=$db();$check=$pdo->prepare('SELECT id FROM users WHERE email=?');$check->execute([$email]);if($check->fetch())return $fail('An account with this email already exists.',409);
    $pdo->prepare('INSERT INTO users(full_name,email,phone,password_hash) VALUES(?,?,?,?)')->execute([$name,$email,$phone,password_hash($password,PASSWORD_DEFAULT)]);$id=(int)$pdo->lastInsertId();$customer=['id'=>$id,'full_name'=>$name,'email'=>$email,'phone'=>$phone];Auth::loginCustomer($customer);
    return Response::json(['ok'=>true,'customer'=>$customer,'redirect'=>'/account','message'=>'Account created successfully.']);
});
$router->add('POST','/logout',function($request)use($validateMutation){if($blocked=$validateMutation($request))return $blocked;Auth::logout();return Response::json(['ok'=>true,'redirect'=>'/','message'=>'Signed out successfully.']);});
$router->add('POST','/account/profile',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$name=trim((string)$request->input('full_name',$request->input('name','')));$phone=preg_replace('/\D+/','',(string)$request->input('phone',''));if(mb_strlen($name)<2)return $fail('Please enter your full name.');$db()->prepare('UPDATE users SET full_name=?,phone=? WHERE id=?')->execute([$name,$phone,(int)$c['id']]);$_SESSION['customer']['full_name']=$name;$_SESSION['customer']['phone']=$phone;return Response::json(['ok'=>true,'message'=>'Profile updated.']);});

$router->add('POST','/api/login',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$identity=strtolower(trim((string)$request->input('identity',$request->input('email',''))));$password=(string)$request->input('password','');$st=$db()->prepare('SELECT * FROM users WHERE email=? OR phone=? LIMIT 1');$st->execute([$identity,$identity]);$user=$st->fetch();if(!$user||!password_verify($password,$user['password_hash']))return $fail('Invalid email/mobile or password.',401);$customer=['id'=>(int)$user['id'],'full_name'=>$user['full_name'],'email'=>$user['email'],'phone'=>$user['phone']];Auth::loginCustomer($customer);return Response::json(['ok'=>true,'customer'=>$customer,'redirect'=>'/account','message'=>'Signed in successfully.']);});
$router->add('POST','/api/register',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$name=trim((string)$request->input('full_name',''));$email=strtolower(trim((string)$request->input('email','')));$phone=preg_replace('/\D+/','',(string)$request->input('phone',''));$password=(string)$request->input('password','');if(mb_strlen($name)<2||!Validator::email($email)||strlen($phone)<10||strlen($password)<8)return $fail('Please complete the registration fields.');$pdo=$db();$check=$pdo->prepare('SELECT id FROM users WHERE email=?');$check->execute([$email]);if($check->fetch())return $fail('An account with this email already exists.',409);$pdo->prepare('INSERT INTO users(full_name,email,phone,password_hash) VALUES(?,?,?,?)')->execute([$name,$email,$phone,password_hash($password,PASSWORD_DEFAULT)]);$id=(int)$pdo->lastInsertId();$customer=['id'=>$id,'full_name'=>$name,'email'=>$email,'phone'=>$phone];Auth::loginCustomer($customer);return Response::json(['ok'=>true,'customer'=>$customer,'redirect'=>'/account','message'=>'Account created successfully.']);});
$router->add('POST','/api/logout',function($request)use($validateMutation){if($blocked=$validateMutation($request))return $blocked;Auth::logout();return Response::json(['ok'=>true,'redirect'=>'/','message'=>'Signed out successfully.']);});
$router->add('POST','/api/account/profile',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$name=trim((string)$request->input('full_name',$request->input('name','')));$phone=preg_replace('/\D+/','',(string)$request->input('phone',''));if(mb_strlen($name)<2)return $fail('Please enter your full name.');$db()->prepare('UPDATE users SET full_name=?,phone=? WHERE id=?')->execute([$name,$phone,(int)$c['id']]);$_SESSION['customer']['full_name']=$name;$_SESSION['customer']['phone']=$phone;return Response::json(['ok'=>true,'message'=>'Profile updated.']);});
$router->add('POST','/api/admin/login',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$email=strtolower(trim((string)$request->input('email',$request->input('identity',''))));$password=(string)$request->input('password','');$pdo=$db();$st=$pdo->prepare('SELECT au.*,r.name AS role_name FROM admin_users au LEFT JOIN roles r ON r.id=au.role_id WHERE au.email=? AND au.status="active"');$st->execute([$email]);$admin=$st->fetch();if(!$admin||!password_verify($password,$admin['password_hash']))return $fail('Invalid admin credentials.',401);session_regenerate_id(true);$_SESSION['admin']=['id'=>(int)$admin['id'],'name'=>$admin['name'],'email'=>$admin['email'],'role'=>$admin['role_name']??'Administrator'];return Response::json(['ok'=>true,'admin'=>$_SESSION['admin'],'redirect'=>'/admin','message'=>'Admin signed in successfully.']);});
$router->add('POST','/api/orders/{order_number}/cancel',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$customer=Auth::customer();if(!$customer)return $fail('Authentication required.',401);$db()->prepare("UPDATE orders SET order_status='cancelled' WHERE order_number=? AND user_id=? AND order_status NOT IN ('cancelled','delivered')")->execute([$params['order_number'],(int)$customer['id']]);return Response::json(['ok'=>true,'message'=>'Order cancelled.']);});
$router->add('POST','/api/account/addresses/{id}/update',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$db()->prepare('UPDATE addresses SET recipient_name=?,phone=?,address_line1=?,address_line2=?,city=?,district=?,state=?,pincode=? WHERE id=? AND user_id=?')->execute([$request->input('ship_name',$request->input('recipient_name','')),$request->input('phone',$request->input('ship_phone','')),$request->input('address_line1',$request->input('ship_line1','')),$request->input('address_line2',$request->input('ship_line2','')),$request->input('city',$request->input('ship_city','')),$request->input('district',$request->input('ship_district','')),'Tamil Nadu',$request->input('pincode',$request->input('ship_pincode','')),(int)$params['id'],(int)$c['id']]);return Response::json(['ok'=>true,'message'=>'Address updated.']);});
$router->add('POST','/api/account/addresses/{id}/delete',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$db()->prepare('DELETE FROM addresses WHERE id=? AND user_id=?')->execute([(int)$params['id'],(int)$c['id']]);return Response::json(['ok'=>true,'message'=>'Address removed.']);});
$router->add('POST','/api/account/addresses/{id}/default',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$pdo=$db();$pdo->prepare('UPDATE addresses SET is_default_shipping=0,is_default_billing=0 WHERE user_id=?')->execute([(int)$c['id']]);$pdo->prepare('UPDATE addresses SET is_default_shipping=1,is_default_billing=1 WHERE id=? AND user_id=?')->execute([(int)$params['id'],(int)$c['id']]);return Response::json(['ok'=>true,'message'=>'Default address updated.']);});

$router->add('POST','/api/admin/logout',function($request)use($validateMutation){if($blocked=$validateMutation($request))return $blocked;unset($_SESSION['admin']);session_regenerate_id(true);return Response::json(['ok'=>true,'redirect'=>'/admin/login']);});
$router->add('POST','/api/admin/products/bulk',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$action=(string)$request->input('bulk_action','');$ids=array_map('intval',(array)$request->input('product_ids',[]));if(!$ids)return $fail('Select at least one product.');$pdo=$db();$in=str_repeat('?,',count($ids)-1).'?';if($action==='delete')$st=$pdo->prepare("UPDATE products SET status='archived' WHERE id IN ($in)");elseif($action==='publish')$st=$pdo->prepare("UPDATE products SET status='published' WHERE id IN ($in)");else$st=$pdo->prepare("UPDATE products SET status='draft' WHERE id IN ($in)");$st->execute($ids);return Response::json(['ok'=>true,'message'=>'Bulk action completed.']);});
$router->add('POST','/api/admin/imports/commit',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$rows=(array)$request->input('rows',[]);$pdo=$db();$count=0;foreach($rows as $row){if(!is_array($row)||empty($row['name']))continue;$name=(string)$row['name'];$slug=strtolower(trim(preg_replace('/[^A-Za-z0-9]+/','-',$name),'-'));$sku=(string)($row['sku']??'SKU-'.strtoupper(bin2hex(random_bytes(4))));$st=$pdo->prepare('INSERT IGNORE INTO products(name,slug,sku,regular_price,sale_price,status) VALUES(?,?,?,?,?,\"published\")');$st->execute([$name,$slug,$sku,(float)($row['price']??$row['regular_price']??0),(float)($row['sale_price']??0)]);$count+=$st->rowCount();}return Response::json(['ok'=>true,'imported'=>$count,'message'=>'CSV import completed.']);});
$router->add('POST','/api/admin/settings',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);foreach($request->body as$key=>$value){if(is_scalar($value)){ $st=$db()->prepare('INSERT INTO settings(`key`,`value`) VALUES(?,?) ON DUPLICATE KEY UPDATE `value`=VALUES(`value`)');$st->execute([(string)$key,(string)$value]);}}return Response::json(['ok'=>true,'message'=>'Settings saved.']);});
$router->add('POST','/api/admin/orders/{order_number}/status',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$status=(string)$request->input('order_status',$request->input('status','confirmed'));$db()->prepare('UPDATE orders SET order_status=? WHERE order_number=?')->execute([$status,$params['order_number']]);return Response::json(['ok'=>true,'message'=>'Order status updated.']);});
$router->add('POST','/api/admin/quotations/{quote_number}/status',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$status=(string)$request->input('status',$request->input('quote_status','draft'));$db()->prepare('UPDATE quotations SET status=? WHERE quote_number=?')->execute([$status,$params['quote_number']]);return Response::json(['ok'=>true,'message'=>'Quotation status updated.']);});

$router->add('POST','/account/addresses/{id}/update',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$db()->prepare('UPDATE addresses SET recipient_name=?,phone=?,address_line1=?,address_line2=?,city=?,district=?,state=?,pincode=? WHERE id=? AND user_id=?')->execute([$request->input('ship_name',$request->input('recipient_name','')),$request->input('phone',$request->input('ship_phone','')),$request->input('address_line1',$request->input('ship_line1','')),$request->input('address_line2',$request->input('ship_line2','')),$request->input('city',$request->input('ship_city','')),$request->input('district',$request->input('ship_district','')),'Tamil Nadu',$request->input('pincode',$request->input('ship_pincode','')),(int)$params['id'],(int)$c['id']]);return Response::json(['ok'=>true,'message'=>'Address updated.']);});
$router->add('POST','/account/addresses/{id}/delete',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$db()->prepare('DELETE FROM addresses WHERE id=? AND user_id=?')->execute([(int)$params['id'],(int)$c['id']]);return Response::json(['ok'=>true,'message'=>'Address removed.']);});
$router->add('POST','/account/addresses/{id}/default',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;$c=Auth::customer();if(!$c)return $fail('Authentication required.',401);$pdo=$db();$pdo->prepare('UPDATE addresses SET is_default_shipping=0,is_default_billing=0 WHERE user_id=?')->execute([(int)$c['id']]);$pdo->prepare('UPDATE addresses SET is_default_shipping=1,is_default_billing=1 WHERE id=? AND user_id=?')->execute([(int)$params['id'],(int)$c['id']]);return Response::json(['ok'=>true,'message'=>'Default address updated.']);});

$router->add('POST','/admin/products/bulk',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$action=(string)$request->input('bulk_action','');$ids=array_map('intval',(array)$request->input('product_ids',[]));if(!$ids)return $fail('Select at least one product.');$pdo=$db();$in=str_repeat('?,',count($ids)-1).'?';if($action==='delete')$st=$pdo->prepare("UPDATE products SET status='archived' WHERE id IN ($in)");elseif($action==='publish')$st=$pdo->prepare("UPDATE products SET status='published' WHERE id IN ($in)");else$st=$pdo->prepare("UPDATE products SET status='draft' WHERE id IN ($in)");$st->execute($ids);return Response::json(['ok'=>true,'message'=>'Bulk action completed.']);});
$router->add('POST','/admin/imports/commit',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$rows=(array)$request->input('rows',[]);$pdo=$db();$count=0;foreach($rows as$row){if(!is_array($row)||empty($row['name']))continue;$name=(string)$row['name'];$slug=strtolower(trim(preg_replace('/[^A-Za-z0-9]+/','-',$name),'-'));$sku=(string)($row['sku']??'SKU-'.strtoupper(bin2hex(random_bytes(4))));$st=$pdo->prepare('INSERT IGNORE INTO products(name,slug,sku,regular_price,sale_price,status) VALUES(?,?,?,?,?,\"published\")');$st->execute([$name,$slug,$sku,(float)($row['price']??$row['regular_price']??0),(float)($row['sale_price']??0)]);$count+=$st->rowCount();}return Response::json(['ok'=>true,'imported'=>$count,'message'=>'CSV import completed.']);});
$router->add('POST','/admin/orders/{order_number}/status',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$status=(string)$request->input('order_status',$request->input('status','confirmed'));$db()->prepare('UPDATE orders SET order_status=? WHERE order_number=?')->execute([$status,$params['order_number']]);return Response::json(['ok'=>true,'message'=>'Order status updated.']);});
$router->add('POST','/admin/quotations/{quote_number}/status',function($request,$params)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$status=(string)$request->input('status',$request->input('quote_status','draft'));$db()->prepare('UPDATE quotations SET status=? WHERE quote_number=?')->execute([$status,$params['quote_number']]);return Response::json(['ok'=>true,'message'=>'Quotation status updated.']);});
$router->add('POST','/admin/resources/save',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);$resource=(string)$request->input('resource','unknown');$value=json_encode($request->body);$db()->prepare('INSERT INTO settings(`key`,`value`) VALUES(?,?) ON DUPLICATE KEY UPDATE `value`=VALUES(`value`)')->execute(['admin.resource.'.$resource,$value]);return Response::json(['ok'=>true,'message'=>'Resource saved.']);});
$router->add('POST','/admin/action',function($request)use($db,$fail,$validateMutation){if($blocked=$validateMutation($request))return $blocked;if(!Auth::admin())return $fail('Admin authentication required.',401);return Response::json(['ok'=>true,'message'=>'Action completed.']);});
